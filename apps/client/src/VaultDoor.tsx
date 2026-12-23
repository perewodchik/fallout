// Гермодверь уровня 1: круглая пробка в круглом портале. Портал закрывает углы квадратного проёма, фланец двери прижат к нему снаружи — щелей нет.
// Открытие: дверь выезжает наружу, потом, проворачиваясь, откатывается влево по рельсу в пещере.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DOOR_HOLE, S } from '@db/shared';
import { net } from './net';
import { Static, Stencil, M, MP, type Build } from './Vault';

const noRay = () => {};
const R = DOOR_HOLE.r, Y = DOOR_HOLE.y, ROLL = 7.6, ss = THREE.MathUtils.smoothstep;
/** Видимая часть окружности над полом: углы от центра, при которых точка радиуса r выше пола */
const above = (a: number, r: number, gap = 0) => Y + Math.sin(a) * r > gap;

export function makePortal(b: Build) {
  // плита с круглым отверстием во всю толщину стены
  const sh = new THREE.Shape([new THREE.Vector2(-3.95, -0.75), new THREE.Vector2(3.95, -0.75), new THREE.Vector2(3.95, 7), new THREE.Vector2(-3.95, 7)]), hole = new THREE.Path(); hole.absarc(0, Y, R, 0, Math.PI * 2, true); sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.62, bevelEnabled: false, curveSegments: 48 }), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) / 2, t.getY(i) / 2);
  b.add('slab', g, [0, 0, -11.56]);
  // стальная обойма проёма и резиновый уплотнитель
  b.add('rib', new THREE.CylinderGeometry(R + 0.01, R + 0.01, 0.74, 72, 1, true).scale(-1, 1, 1), [0, Y, -11.25], [Math.PI / 2, 0, 0]);
  b.torus('black', 0, Y, -11.5, R + 0.02, 0.05); b.add('rib', new THREE.RingGeometry(R, R + 0.34, 72), [0, Y, -10.92]); b.add('hazard', new THREE.RingGeometry(R + 0.34, R + 0.5, 72), [0, Y, -10.925]); b.torus('steel', 0, Y, -10.9, R + 0.06, 0.07);
  // болты обоймы и гидравлические ригели по кругу
  for (let i = 0; i < 36; i++) { const a = i * Math.PI / 18 + 0.05; if (above(a, R, 0.2)) b.cyl('steel', Math.cos(a) * (R + 0.2), Y + Math.sin(a) * (R + 0.2), -10.89, 0.055, 0.07, [Math.PI / 2, 0, 0], 0.055, 6); }
  for (const a of [0.12, 0.62, 1.12, 2.02, 2.52, 3.02]) { const x = Math.cos(a), y = Math.sin(a), z: [number, number, number] = [0, 0, a - Math.PI / 2]; b.box('tech', x * (R + 0.62), Y + y * (R + 0.62), -10.78, 0.42, 0.6, 0.36, z); b.cyl('copper', x * (R + 0.3), Y + y * (R + 0.3), -10.76, 0.09, 0.5, z); b.box('hazard', x * (R + 0.62), Y + y * (R + 0.62), -10.59, 0.36, 0.14, 0.02, z); }
  // порог: рельс-жёлоб, куда садится нижний край двери
  b.box('steel', 0, 0.012, -11.2, 4.1, 0.03, 1.3, undefined, 0.8); b.box('black', -3.8, 0.02, -12.05, 12.4, 0.02, 0.46); for (const z of [-12.34, -11.76]) b.box('rib', -3.8, 0.05, z, 12.6, 0.1, 0.12); for (let x = -9.6; x < 2.2; x += 0.55) b.box('rib', x, 0.032, -12.05, 0.14, 0.03, 0.46);
}
export function makePlug(b: Build) {
  // пробка входит в проём почти без зазора; фланец шире проёма на 35 см и прижат к порталу снаружи
  const q: [number, number, number] = [Math.PI / 2, 0, 0]; b.cyl('tech', 0, 0, 0.1, R - 0.02, 0.5, q, R - 0.02, 72); b.cyl('tech', 0, 0, -0.3, R + 0.35, 0.28, q, R + 0.35, 72);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; b.box('rib', Math.cos(a) * (R + 0.42), Math.sin(a) * (R + 0.42), -0.3, 0.34, 0.6, 0.28, [0, 0, a]); }
  // наружная сторона: рёбра жёсткости и номер
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.box('rib', Math.cos(a) * 1.9, Math.sin(a) * 1.9, -0.5, 2.8, 0.26, 0.16, [0, 0, a]); } b.torus('rib', 0, 0, -0.46, R + 0.1, 0.12); b.cyl('yellow', 0, 0, -0.5, 1.0, 0.2, q, 1.0, 48);
  b.torus('rib', 0, 0, 0.36, R - 0.32, 0.12); b.torus('rib', 0, 0, 0.36, 1.5, 0.11); b.add('tech', new THREE.RingGeometry(1.5, R - 0.35, 72), [0, 0, 0.356]);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a); b.box('rib', c * 2.26, n * 2.26, 0.4, 1.46, 0.2, 0.14, [0, 0, a]); b.cyl('steel', c * (R - 0.32), n * (R - 0.32), 0.49, 0.11, 0.1, q, 0.11, 6); b.cyl('dark', c * 1.5, n * 1.5, 0.47, 0.07, 0.08, q, 0.07, 6); }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; b.cyl('copper', Math.cos(a) * 2.26, Math.sin(a) * 2.26, 0.46, 0.06, 1.3, [0, 0, a + Math.PI / 2]); }
  b.cyl('yellow', 0, 0, 0.37, 1.4, 0.07, q, 1.36, 56); b.torus('dark', 0, 0, 0.41, 1.22, 0.025);
}
export function VaultDoor() {
  const g = useRef<THREE.Group>(null!), lamps = useRef<THREE.Group>(null!), k = useRef(-1);
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#301008', emissive: '#ff2a12', emissiveIntensity: 2 }), []);
  useFrame(({ clock }, dt) => {
    const shut = !!net.quest.done;   // оба ушли в пещеру — дверь закатывается за спиной (об этом говорит и экран победы)
    const target = shut ? 0 : net.quest.stage >= S.exit ? 1 : net.door; k.current = k.current < 0 ? target : k.current + (target - k.current) * Math.min(1, dt * (shut ? 1.4 : 4));
    const v = k.current, out = ss(v, 0, 0.22), roll = ss(v, 0.18, 1);
    g.current.position.set(-roll * ROLL, Y, -11.3 - out * 0.75); g.current.rotation.z = roll * ROLL / R;
    const moving = net.quest.stage === S.door && net.door > 0.01; lamp.emissive.set(v > 0.97 ? '#38ff70' : '#ff2a12'); lamp.emissiveIntensity = moving && Math.sin(clock.elapsedTime * 8) < 0 ? 0.1 : 2.2;
  });
  return (
    <>
      <Static make={makePortal} top={7} />
      <group ref={g} position={[0, Y, -11.3]}><Static make={makePlug} /><Stencil text="67" pos={[0, 0, 0.42]} rot={[0, 0, 0]} w={2.2} h={1.5} color="#1b1404" /><Stencil text="67" pos={[0, 0, -0.61]} rot={[0, Math.PI, 0]} w={1.6} h={1.1} color="#1b1404" /></group>
      <group ref={lamps}>{[-1, 1].map(s => <group key={s} position={[s * 3.35, 6.35, -10.8]}><mesh material={MP().dark} raycast={noRay}><boxGeometry args={[0.44, 0.44, 0.2]} /></mesh><mesh position-z={0.12} material={lamp} raycast={noRay}><sphereGeometry args={[0.16, 16, 12]} /></mesh></group>)}</group>
    </>
  );
}
