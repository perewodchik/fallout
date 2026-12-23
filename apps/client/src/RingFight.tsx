// Яма, «Железный ринг» (Z06): «Молот» Ладыги стоит в своём углу и выезжает на бой с «Метёлкой» отряда.
// Кто победил, решает сервер (ProgressQuests.ts, ring): запись ring_fight = win | lost | thrown живёт 22 с. Здесь только вид:
// съезд к центру, удары на 5, 10 и 15-й секунде (под слова зазывалы), падение проигравшего, разъезд.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PLATEAU, PLATEAU_X0, YAMA_MOLOT } from '@db/shared';
import { flagOn, net } from './net';
import { Built, type Kit } from './PlateauKit';
import { sfx } from './sfx';
import { YamaCrowd } from './MarketFolk';

/** Гусеницы, клёпаный корпус, кувалда на правой руке, клешня на левой. Лицом к +z */
function makeMolot(k: Kit) {
  for (const x of [-0.55, 0.55]) { k.box('dark', x, 0.3, 0, 0.34, 0.6, 1.4); k.box('steel', x, 0.3, 0.72, 0.3, 0.42, 0.06); }
  k.box('rust', 0, 1.1, 0, 1.2, 0.95, 1); k.box('red', 0, 1.25, 0.51, 0.8, 0.5, 0.04); k.box('steel', 0, 0.68, 0, 1.25, 0.1, 1.05);
  k.box('steel', 0, 1.75, 0, 0.5, 0.36, 0.46); k.box('goldN', 0, 1.79, 0.235, 0.32, 0.07, 0.02); k.box('dark', 0, 1.99, -0.1, 0.06, 0.25, 0.06);
  k.box('steel', -0.78, 1.05, 0.15, 0.18, 0.8, 0.18); k.box('dark', -0.86, 0.62, 0.3, 0.06, 0.26, 0.3); k.box('dark', -0.7, 0.62, 0.3, 0.06, 0.26, 0.3);
  for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) k.box('dark', x, 1.58, z, 0.08, 0.04, 0.08);
}
/** Рука с кувалдой: ось — плечо */
function makeMolotArm(k: Kit) { k.box('steel', 0, 0, 0.25, 0.2, 0.2, 0.9); k.box('rust', 0, 0, 0.85, 0.46, 0.46, 0.66); k.box('dark', 0, 0, 1.19, 0.5, 0.5, 0.04); }
/** «Метёлка»: довоенный уборщик Выставки — круглый корпус в эмали, купол, антенна, мачта под руку */
function makeBroom(k: Kit) {
  k.cyl('dark', 0, 0.16, 0, 0.66, 0.2, 0.66, 24); k.cyl('white', 0, 0.48, 0, 0.62, 0.46, 0.62, 28); k.cyl('teal', 0, 0.74, 0, 0.63, 0.07, 0.63, 28);
  k.sphere('steel', 0, 0.76, 0, 0.4, true); k.box('goldN', 0, 0.94, 0.33, 0.3, 0.08, 0.04); k.cyl('dark', -0.2, 1.35, -0.15, 0.015, 0.6, 0.015, 6); k.sphere('redN', -0.2, 1.67, -0.15, 0.05);
  k.box('rust', 0.5, 0.82, 0, 0.16, 0.5, 0.2);
}
const makeSaw = (k: Kit) => { k.box('steel', 0, 0, 0.35, 0.1, 0.1, 0.8); k.cyl('steel', 0, 0, 0.85, 0.32, 0.03, 0.32, 20, [0, 0, Math.PI / 2]); k.box('dark', 0, 0, 0.62, 0.16, 0.2, 0.2); };
const makeSledge = (k: Kit) => { k.box('steel', 0, 0, 0.4, 0.09, 0.09, 1); k.box('dark', 0, 0, 0.95, 0.24, 0.42, 0.24); };

const HITS = [5, 10, 15], W = (x: number) => PLATEAU_X0 + x, Y = PLATEAU.yama;
const HOME = [W(YAMA_MOLOT[0]), YAMA_MOLOT[1]] as const, GATE = [W(Y.x - 8), Y.z] as const, MID = [W(Y.x + 2), Y.z] as const, GAP = 1.35;
const mix = THREE.MathUtils.lerp, ease = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);
/** Замах и удар вокруг момента h: 0 — рука опущена, 1 — занесена */
const swing = (t: number) => { let k = 0; for (const h of HITS) if (t > h - 1.1 && t < h + 0.8) k = t < h ? ease(h - 1.1, h - 0.25, t) * (1 - ease(h - 0.18, h, t)) : 0; return k; };
const jolt = (t: number) => { let k = 0; for (const h of HITS) if (t >= h && t < h + 0.6) k = (1 - (t - h) / 0.6) ** 2; return k; };

export function RingFight() {
  const molot = useRef<THREE.Group>(null!), arm = useRef<THREE.Group>(null!), broom = useRef<THREE.Group>(null!), hand = useRef<THREE.Group>(null!), flash = useRef<THREE.Mesh>(null!);
  const saw = useRef<THREE.Group>(null!), sledge = useRef<THREE.Group>(null!);
  const st = useRef({ kind: '', t: 0, hit: 0 });
  const spark = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  useFrame((_, dt) => {
    const now = String(net.legends.flags.ring_fight || ''), s = st.current;
    if (now && !s.kind) { s.kind = now; s.t = 0; s.hit = 0; }
    if (s.kind) { s.t += dt; if (s.t > 22) s.kind = now ? s.kind : ''; }
    const on = !!s.kind, t = on ? Math.min(s.t, 22) : 0, m = molot.current, b = broom.current;
    const go = on ? ease(0.4, 3.6, t) * (1 - ease(18.6, 21.8, t)) : 0, j = on ? jolt(t) : 0, sw = on ? swing(t) : 0;
    const beaten = on ? ease(15, 15.7, t) * (1 - ease(17.8, 18.6, t)) : 0, win = s.kind === 'win';
    m.position.set(mix(HOME[0], MID[0] + GAP, go) + (win ? j * 0.35 : 0), 0, mix(HOME[1], MID[1], go));
    m.rotation.set(0, mix(YAMA_MOLOT[2], -Math.PI / 2, Math.min(1, go * 1.6)), win ? beaten * 1.25 : 0, 'YXZ');
    arm.current.rotation.x = -sw * 1.9 + j * 0.3;
    b.visible = on;
    if (on) {
      const roll = flagOn('z06_rcard') && t > 8.9 && t < 10.4 ? ease(8.9, 10.3, t) : 0;   // «Акробат»: кувырок под удар
      b.position.set(mix(GATE[0], MID[0] - GAP, go) - (win ? 0 : j * 0.4), Math.sin(roll * Math.PI) * 0.9, mix(GATE[1], MID[1], go));
      b.rotation.set(roll * Math.PI * 2, Math.PI / 2, win ? 0 : beaten * 1.35, 'YXZ'); hand.current.rotation.x = -sw * 1.6 + j * 0.25;
      saw.current.visible = !(sledge.current.visible = flagOn('z06_rhammer'));
      while (s.hit < HITS.length && t >= HITS[s.hit]) {
        const d = Math.hypot(net.me.x - MID[0], net.me.z - MID[1]); if (d < 45) { sfx('metalHit', d, 0, 1, 0.7); sfx(s.hit === 2 ? 'fall' : 'clank', d, 0, 0.8, 0.8); } s.hit++;
      }
    }
    flash.current.visible = j > 0.02; spark.opacity = j * 0.9; flash.current.scale.setScalar(0.3 + (1 - j) * 0.7);
  });
  return <group name="ring-fight"><YamaCrowd />
    <group ref={molot} position={[HOME[0], 0, HOME[1]]} rotation-y={YAMA_MOLOT[2]}><Built make={makeMolot} /><group ref={arm} position={[0.78, 1.35, 0]}><Built make={makeMolotArm} /></group></group>
    <group ref={broom} visible={false}><Built make={makeBroom} /><group ref={hand} position={[0.5, 1.02, 0]}>
      <group ref={saw}><Built make={makeSaw} /></group><group ref={sledge} visible={false}><Built make={makeSledge} /></group></group></group>
    <mesh ref={flash} position={[MID[0], 1.3, MID[1]]} material={spark} visible={false} raycast={() => {}}><icosahedronGeometry args={[0.55, 1]} /></mesh>
  </group>;
}
