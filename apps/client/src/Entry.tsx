// Z01 «Входной билет» в мире: решётка старого коллектора и прожектор на стене, банки на верёвке, люк за депо, бочка, в которой приезжают стволы.
// Места и столкновения — packages/shared/src/legends/entry.ts; когда светит луч, решает сервер (флаг zn_beam, legends/Entry.ts)
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { KEG_UP, PIPE_CANS, PIPE_HATCH, PIPE_IN, PIPE_LAMP, inPlateau } from '@db/shared';
import { flagOn, net } from './net';
import { Built, W, type Kit } from './PlateauKit';
import { Sign } from './Surface';
import { PAL } from './style/palette';

const LAMP_Y = 9.7, AWAY: [number, number] = [84, 128];
/** Решётка на устье: пять прутьев и рама; Пятак отгибает её вбок */
const makeGrate = (k: Kit) => { const X = W(PIPE_IN[0]), z = PIPE_IN[1] + 0.55; for (let i = -3; i <= 3; i++) k.cyl('rust', X + i * 0.42, 1.6, z, 0.035, 3.1 - Math.abs(i) * 0.28, 0.035, 8); for (const y of [0.7, 1.6, 2.5]) k.box('rust', X, y, z, 2.9, 0.06, 0.05); };
const makeBent = (k: Kit) => { const X = W(PIPE_IN[0]), z = PIPE_IN[1] + 0.55; for (const i of [-3, -2, 2, 3]) k.cyl('rust', X + i * 0.42, 1.6, z, 0.035, 3.1 - Math.abs(i) * 0.28, 0.035, 8); for (const s of [-1, 1]) k.box('rust', X + s * 1.1, 1.6, z, 0.7, 0.06, 0.05); k.box('rust', X + 2.6, 0.06, z - 0.6, 1.5, 0.05, 1.1, 0.4); };
function makeFixed(k: Kit) {
  // банки на верёвке между двумя кольями
  const [cx, cz] = PIPE_CANS, X = W(cx), z = cz - 0.5; for (const s of [-1, 1]) k.cyl('planks', X + s * 1.15, 0.6, z, 0.05, 1.2, 0.05, 8);
  for (let i = 0; i <= 6; i++) { const u = i / 6 * 2 - 1, y = 0.98 - (1 - u * u) * 0.14; k.box('dark', X + u * 1.12, y + 0.05, z, 0.38, 0.012, 0.012); if (i && i < 6) k.cyl(i % 2 ? 'steel' : 'rust', X + u * 1.12, y - 0.1, z, 0.055, 0.14, 0.055, 12); }
  // люк коллектора за депо: кольцо, крышка сдвинута
  const [hx, hz] = PIPE_HATCH, H = W(hx); k.cyl('concrete', H, 0.05, hz, 0.85, 0.1, 0.9, 24); k.cyl('black', H, 0.105, hz, 0.62, 0.01, 0.62, 24); k.cyl('rust', H + 0.95, 0.09, hz - 0.3, 0.64, 0.06, 0.64, 24); k.box('dark', H + 0.95, 0.13, hz - 0.3, 0.3, 0.03, 0.05);
  // пустая бочка на поддоне: дно с ручкой откинуто, рядом кружки
  const [bx, bz] = KEG_UP, B = W(bx); k.box('planks', B, 0.06, bz, 1.3, 0.12, 1.2); k.cyl('mustard', B, 0.66, bz, 0.5, 1.08, 0.5, 24); for (const y of [0.28, 0.66, 1.04]) k.cyl('steel', B, y, bz, 0.515, 0.05, 0.515, 24);
  k.cyl('dark', B, 1.205, bz, 0.44, 0.012, 0.44, 24); k.box('steel', B, 0.32, bz - 0.51, 0.36, 0.22, 0.03); for (const s of [0, 1]) k.cyl('white', B - 0.2 + s * 0.22, 1.27, bz + 0.12, 0.05, 0.12, 0.05, 12);
  // прожектор на гребне стены: стойка и скоба (сам корпус поворачивается)
  const [lx, lz] = PIPE_LAMP, L = W(lx); k.cyl('steel', L, 9.25, lz, 0.09, 0.6, 0.14, 12); k.box('dark', L, 9.07, lz, 0.6, 0.1, 0.6);
}
const makeHead = (k: Kit) => { k.cyl('dark', 0, 0, 0, 0.3, 0.6, 0.36, 20, [Math.PI / 2, 0, 0]); k.cyl('steel', 0, 0, 0.3, 0.4, 0.06, 0.4, 20, [Math.PI / 2, 0, 0]); k.cyl('lampN', 0, 0, 0.335, 0.34, 0.02, 0.34, 20, [Math.PI / 2, 0, 0]); };

/** Луч: голова прожектора поворачивается от трубы в сторону, на земле пятно света */
function Beam() {
  const head = useRef<THREE.Group>(null!), spot = useRef<THREE.Mesh>(null!), cone = useRef<THREE.Mesh>(null!), light = useRef<THREE.PointLight>(null!), u = useRef(1);
  const M = useMemo(() => new THREE.MeshBasicMaterial({ color: PAL.lampCold, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), []);
  const P = useMemo(() => new THREE.MeshBasicMaterial({ color: PAL.lampCold, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), []);
  const geo = useMemo(() => { const g = new THREE.CylinderGeometry(0.34, 2.6, 1, 28, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5); return g; }, []);
  useFrame(({ clock }, dt) => {
    u.current = THREE.MathUtils.damp(u.current, flagOn('zn_beam') ? 0 : 1, 2.6, dt);
    const s = Math.sin(clock.elapsedTime * 0.7) * u.current * 3, x = THREE.MathUtils.lerp(PIPE_IN[0], AWAY[0], u.current) + s, z = THREE.MathUtils.lerp(PIPE_IN[1] - 0.8, AWAY[1], u.current);
    const dx = x - PIPE_LAMP[0], dz = z - PIPE_LAMP[1], len = Math.hypot(dx, dz, LAMP_Y);
    head.current.rotation.set(Math.atan2(LAMP_Y, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ'); cone.current.scale.set(1, 1, len); spot.current.position.set(W(x), 0.06, z); light.current.position.set(W(x), 2.2, z);
  });
  return <>
    <group ref={head} position={[W(PIPE_LAMP[0]), LAMP_Y, PIPE_LAMP[1]]}><Built make={makeHead} /><mesh ref={cone} geometry={geo} material={M} raycast={() => {}} /></group>
    <mesh ref={spot} rotation-x={-Math.PI / 2} material={P} raycast={() => {}}><circleGeometry args={[2.7, 32]} /></mesh>
    <pointLight ref={light} color={PAL.lampCold} intensity={14} distance={9} decay={1.6} />
  </>;
}

export function EntryScene() {
  const [f, setF] = useState({ pipe: false, near: false }), next = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.3;
    const pipe = !!flagOn('z01_pipe'), near = inPlateau(net.me.x) && Math.hypot(net.me.x - W(PIPE_IN[0]), net.me.z - PIPE_IN[1]) < 90; if (pipe !== f.pipe || near !== f.near) setF({ pipe, near });
  });
  return <group name="entry">
    <Built make={makeFixed} />{f.pipe ? <Built key="b" make={makeBent} /> : <Built key="g" make={makeGrate} />}{f.near && <Beam />}
    <Sign text="ПУСТАЯ ТАРА" sub="квас · вернуть за Арку" pos={[W(KEG_UP[0]), 1.95, KEG_UP[1] + 2.75]} rot={Math.PI} w={1.6} color={PAL.cream} bg={PAL.rust} />
  </group>;
}
