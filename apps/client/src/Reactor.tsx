// Реакторный уровень: санпропускник, зал с бассейном активной зоны, турбины, теплообменники, вентили охлаждения и грузовой подъёмник на пост охраны.
import { jobK, wheelTurn } from './char/work';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RIDES, WORLD, type Box } from '@db/shared';
import { net } from './net';
import { lampOf } from './lights';
import { Inst, type P } from './Surface';
import { Build, L3, LiftDoors, M, MP, Poster, Screen, Static, Stencil, Beacon, doorway, tube, wall, wallsIn, type Mat, type Style, type V3 } from './Vault';

const noRay = () => {};
const H = 8, RX = (): Style => ({ ...L3, h: H, low: 'green', up: 'tech', rib: 3.5, dado: 1.5 });
/** Центр активной зоны */
const CX = 94, CZ = 29.5;
const VALVES: Record<string, { x: number; z: number; face: number }> = { valve_w: { x: 81, z: 29.2, face: Math.PI / 2 }, valve_s: { x: 94, z: 40.2, face: Math.PI }, valve_e: { x: 107, z: 31.6, face: -Math.PI / 2 } };

function makeHall(b: Build) {
  const s = RX();
  for (const w of wallsIn(w => w.x > 78 && w.x < 110 && w.z > 17.4 && w.z < 41.4)) if (!(w.z === 17.5 && w.w < 6)) wall(b, w, s);   // стена с санпропускником общая
  doorway(b, CX, 17.5, 3, 'x', s); doorway(b, 104, 41, 3, 'x', s, 0.5, 2.9);
  b.box('tile', CX, -0.05, 29.25, 28.4, 0.1, 23.8, undefined, 1.2); for (const [x, z, w, d] of [[CX, CZ, 9.2, 9.2], [84, 29.2, 4.4, 18], [105.2, 24.4, 4, 8.4], [104, 39.2, 4, 3.4]]) b.box('floorTech', x, 0.004, z, w, 0.01, d, undefined, 1.4); b.box('ceil', CX, H + 0.08, 29.25, 28.4, 0.16, 23.8);
  // фермы под потолком и рельс мостового крана с крюком
  for (const z of [20, 24.5, 34.5, 39]) { b.box('rib', CX, H - 0.18, z, 28, 0.2, 0.24); b.box('rib', CX, H - 1.0, z, 28, 0.14, 0.2); for (let i = 0; i < 14; i++) b.box('rib', 81 + i * 2, H - 0.6, z, 0.1, 1.1, 0.1, [0, 0, i % 2 ? 0.95 : -0.95]); for (const x of [83, 105]) tube(b, x, H - 1.08, z, 1.6); tube(b, CX, H - 1.08, z, 1.6, true, 'cold'); }
  for (const x of [82.2, 105.8]) { b.box('rail', x, 6.3, 29.25, 0.3, 0.34, 23); for (const z of [19, 24, 29, 34, 39.6]) b.box('rib', x + (x < 94 ? -0.9 : 0.9), 6.05, z, 1.9, 0.2, 0.26); }
  b.box('rail', CX, 6.62, 36.2, 24, 0.4, 0.5); b.box('hazard', CX, 6.62, 35.94, 24, 0.22, 0.02); b.box('dark', 90.4, 6.3, 36.2, 1.4, 0.5, 1.0); b.cyl('black', 90.4, 5.3, 36.2, 0.03, 1.7); b.box('rail', 90.4, 4.4, 36.2, 0.4, 0.34, 0.24); b.torus('steel', 90.4, 4.08, 36.2, 0.16, 0.045, [0, 0, 0.6], 4.6);
  // бассейн: бетонный борт, облицовка, поручни
  for (const [dx, dz, w, d] of [[0, -2.75, 6, 0.5], [0, 2.75, 6, 0.5], [-2.75, 0, 0.5, 5], [2.75, 0, 0.5, 5]]) { b.box('slab', CX + dx, 0.5, CZ + dz, w, 1.0, d); b.box('hazard', CX + dx, 1.02, CZ + dz, w, 0.05, d); b.box('steel', CX + dx * 1.005, 0.14, CZ + dz * 1.005, w + 0.02, 0.28, d + 0.02); }
  for (const k of [-1, 1]) for (const y of [1.4, 1.75]) { b.pipe('rail', CX - 2.9, CZ + k * 2.9, CX + 2.9, CZ + k * 2.9, y, 0.028, false); b.pipe('rail', CX + k * 2.9, CZ - 2.9, CX + k * 2.9, CZ + 2.9, y, 0.028, false); }
  for (const a of [-2.9, -1.45, 0, 1.45, 2.9]) for (const k of [-1, 1]) { b.cyl('rail', CX + a, 1.4, CZ + k * 2.9, 0.028, 0.75); b.cyl('rail', CX + k * 2.9, 1.4, CZ + a, 0.028, 0.75); }
  b.torus('yellow', CX, 0.015, CZ, 4.7, 0.06, [Math.PI / 2, 0, 0]);
  // корпус реактора: стойки, крышка с болтами, приводы стержней
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; b.box('rib', CX + Math.sin(a) * 1.5, 2.6, CZ + Math.cos(a) * 1.5, 0.2, 4.6, 0.24, [0, a, 0]); }
  b.cyl('pipe', CX, 4.95, CZ, 1.72, 0.5, undefined, 1.72, 32); b.cyl('rib', CX, 5.32, CZ, 1.6, 0.26, undefined, 1.35, 32); b.cyl('pipe', CX, 5.75, CZ, 1.25, 0.62, undefined, 0.7, 28); b.torus('hazard', CX, 4.95, CZ, 1.74, 0.05, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9; b.cyl('dark', CX + Math.sin(a) * 1.5, 5.25, CZ + Math.cos(a) * 1.5, 0.06, 0.16, undefined, 0.06, 6); }
  for (let i = 0; i < 7; i++) { const a = i * Math.PI / 3, r = i === 6 ? 0 : 0.52; b.cyl('copper', CX + Math.sin(a) * r, 6.9, CZ + Math.cos(a) * r, 0.07, 2.2); b.box('dark', CX + Math.sin(a) * r, 6.35, CZ + Math.cos(a) * r, 0.22, 0.3, 0.22); }
  for (const y of [1.9, 3.3]) b.torus('steel', CX, y, CZ, 1.42, 0.09, [Math.PI / 2, 0, 0]);
  // турбогенераторы: станина, ступенчатый кожух, генератор, паропроводы
  for (const z of [24, 34.4]) {
    b.box('slab', 84, 0.16, z, 3, 0.32, 6.4); b.box('hazard', 85.45, 0.33, z, 0.12, 0.03, 6.4); const R: V3 = [Math.PI / 2, 0, 0];
    for (const [dz, l, r, m] of [[-2.3, 1.3, 0.72, 'pipe'], [-1.2, 1.1, 0.95, 'tech'], [0.1, 1.5, 1.16, 'tech'], [1.95, 1.7, 0.9, 'green'], [2.95, 0.3, 0.5, 'dark']] as [number, number, number, Mat][]) b.cyl(m, 84, 1.45, z + dz, r, l, R, r, 28);
    for (const [dz, r] of [[-2.95, 0.76], [-1.7, 0.99], [-0.65, 1.2], [0.85, 1.2], [1.12, 0.96], [2.78, 0.95]]) b.torus('rib', 84, 1.45, z + dz, r, 0.06);
    for (let i = 0; i < 6; i++) b.box('rib', 84 + Math.sin(i * Math.PI / 3) * 0.92, 1.45 + Math.cos(i * Math.PI / 3) * 0.92, z + 1.95, 0.08, 0.1, 1.6, [0, 0, -i * Math.PI / 3]);
    for (const dz of [-1.9, 0.1, 2]) b.box('rib', 84, 0.52, z + dz, 1.7, 0.5, 0.35);
    b.cyl('copper', 84, 4.6, z - 0.1, 0.24, 4.3); b.cyl('copper', 84, 4.6, z - 1.4, 0.16, 4.6); b.torus('steel', 84, 2.75, z - 0.1, 0.3, 0.05, [Math.PI / 2, 0, 0]);
    b.box('tech', 85.15, 1.15, z + 1.95, 0.24, 0.6, 0.8); for (const k of [-0.2, 0.2]) b.cyl('white', 85.29, 1.25, z + 1.95 + k, 0.13, 0.02, [0, 0, Math.PI / 2], 0.13, 20); b.box('amber', 85.28, 0.98, z + 1.95, 0.02, 0.06, 0.4);
  }
  // теплообменники: вертикальные ёмкости с поясами, лесенка, обвязка
  for (const z of [22.2, 26.6]) {
    b.cyl('slab', 105.2, 0.2, z, 1.35, 0.4, undefined, 1.3, 28); b.cyl('pipe', 105.2, 2.5, z, 1.14, 4.2, undefined, 1.14, 32); b.add('pipe', new THREE.SphereGeometry(1.14, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), [105.2, 4.6, z]);
    for (const y of [0.7, 1.9, 3.1, 4.4]) b.torus(y === 1.9 ? 'hazard' : 'rib', 105.2, y, z, 1.16, 0.045, [Math.PI / 2, 0, 0]);
    for (const k of [-0.22, 0.22]) b.box('rail', 104.02, 2.4, z + k, 0.05, 4.4, 0.05); for (let y = 0.4; y < 4.5; y += 0.34) b.box('rail', 104.02, y, z, 0.04, 0.035, 0.44);
    b.cyl('copper', 105.2, 6.5, z, 0.17, 3); b.cyl('pipe', 105.2, 1.0, z + 1.5, 0.15, 0.8, [Math.PI / 2, 0, 0]); b.cyl('white', 104.1, 1.5, z + 0.6, 0.13, 0.05, [0, 0, Math.PI / 2], 0.13, 20);
  }
  // трубопроводы по стенам и над головой
  for (const [m, y, r] of [['pipe', 4.6, 0.22], ['copper', 4.1, 0.12], ['red', 3.75, 0.07]] as [Mat, number, number][]) { b.pipe(m, 80.6, 18, 80.6, 40.6, y, r); b.pipe(m, 107.4, 18, 107.4, 40.6, y, r); }
  b.pipe('pipe', 84, 29.5, 92.2, 29.5, 5.2, 0.2); b.pipe('pipe', 95.8, 29.5, 105.2, 29.5, 5.5, 0.2); b.pipe('copper', 80.6, 40.5, 102, 40.5, 3.6, 0.14); b.pipe('copper', 80.6, 40.5, 102, 40.5, 3.2, 0.08);
  // щит управления: наклонный пульт с тумблерами, за ним мнемосхема
  b.box('tech', 87, 0.46, 18.5, 4.4, 0.92, 0.7); b.box('dark', 87, 0.96, 18.72, 4.5, 0.05, 0.64, [0.24, 0, 0]); b.box('tech', 87, 2.3, 17.86, 4.6, 1.9, 0.16); b.box('rib', 87, 3.32, 17.9, 4.7, 0.14, 0.24); b.box('hazard', 87, 0.1, 18.86, 4.4, 0.18, 0.02);
  for (let i = 0; i < 44; i++) b.box(i % 9 === 0 ? 'red' : i % 5 === 0 ? 'amber' : i % 3 === 0 ? 'yellow' : 'white', 84.95 + (i % 22) * 0.195, 1.02 - (i > 21 ? 0.055 : 0), 18.68 + (i > 21 ? 0.22 : 0), 0.06, 0.05, 0.06);
  // ящики-укрытия
  for (const c of WORLD.boxes.filter(c => c.kind === 'crate' && c.x > 79 && c.x < 109 && c.z > 17)) { b.box(c.w > 1.5 ? 'green' : 'red', c.x, c.h / 2, c.z, c.w, c.h, c.d); for (const y of [0.06, c.h - 0.05]) b.box('rib', c.x, y, c.z, c.w + 0.05, 0.1, c.d + 0.05); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('rib', c.x + sx * (c.w / 2 - 0.03), c.h / 2, c.z + sz * (c.d / 2 - 0.03), 0.1, c.h, 0.1); b.box('yellow', c.x, c.h * 0.6, c.z, c.w + 0.012, 0.1, c.d + 0.012); }
  // вентильные узлы: коллектор из трёх труб; само колесо крутится (Valve)
  for (const v of Object.values(VALVES)) {
    const sn = Math.sin(v.face), c = Math.cos(v.face), wide = v.face === Math.PI ? 1.3 : 0.65;
    const at = (m: Mat, y: number, f: number, w: number, h: number, d: number) => b.box(m, v.x + sn * f, y, v.z + c * f, Math.abs(c) * w + Math.abs(sn) * d, h, Math.abs(c) * d + Math.abs(sn) * w);
    at('slab', 0.12, 0, wide * 2 + 0.2, 0.24, 0.9); at('hazard', 0.25, 0.42, wide * 2, 0.04, 0.06);
    for (const k of [-1, 0, 1]) b.cyl(k ? 'copper' : 'pipe', v.x + c * k * wide * 0.7, 1.9, v.z - sn * k * wide * 0.7, k ? 0.1 : 0.17, 3.4);
    for (const y of [0.55, 1.75]) if (v.face === Math.PI) b.pipe('pipe', v.x - wide, v.z, v.x + wide, v.z, y, 0.14, false); else b.pipe('pipe', v.x, v.z - wide, v.x, v.z + wide, y, 0.14, false);
  }
  cab(b, 104, 42.5, 3.2, 3);
}
/** Кабина подъёмника или лифта: рифлёный пол, ролеты по стенам, поручни, лампа. z — середина, вход с севера */
export function cab(b: Build, x: number, z: number, w: number, d: number, h = 2.9) {
  b.box('steel', x, 0.01, z, w, 0.05, d, undefined, 0.8);
  for (const s of [-1, 1]) { b.box('shutter', x + s * (w / 2 - 0.02), h / 2, z, 0.06, h, d); b.pipe('rail', x + s * (w / 2 - 0.14), z - d / 2 + 0.2, x + s * (w / 2 - 0.14), z + d / 2 - 0.2, 1.0, 0.03, false); }
  b.box('shutter', x, h / 2, z + d / 2 - 0.02, w, h, 0.06); b.box('rib', x, h + 0.05, z, w + 0.1, 0.1, d + 0.1); b.box('lamp', x, h - 0.02, z, w * 0.45, 0.04, d * 0.35); b.box('hazard', x, 0.045, z - d / 2 + 0.1, w, 0.02, 0.22);
}
function makeLock(b: Build) {
  const s: Style = { ...L3, low: 'blue', up: 'cream' };
  for (const w of wallsIn(w => w.x > 87 && w.x < 101 && w.z > 11.6 && w.z < 17.4)) wall(b, w, s);
  // облицовка поверх общих стен тоннеля и зала
  for (const z of [11.77, 17.23]) { const f = z < 14 ? 0.02 : -0.02; for (const x of [90.1, 97.9]) { b.box('cream', x, 2.1, z, 4.6, 4.2, 0.03); b.box('blue', x, 0.6, z + f, 4.6, 1.2, 0.03); b.box('yellow', x, 1.24, z + f * 1.3, 4.6, 0.07, 0.03); } b.box('cream', CX, 3.52, z, 3.3, 1.3, 0.03); }
  b.box('checker', CX, -0.05, 14.5, 12, 0.1, 5.6, undefined, 0.9); b.box('ceil', CX, 4.28, 14.5, 12.2, 0.16, 6); for (const x of [91, 94, 97]) tube(b, x, 4.19, 14.5, 1.4, false, 'cold');
  // шкафы с защитными костюмами, скамья
  b.box('tech', 88.6, 1.05, 14.6, 0.7, 2.1, 3.6); for (let i = 0; i < 4; i++) { const z = 13.25 + i * 0.9; b.box('yellow', 88.97, 1.08, z, 0.03, 1.9, 0.82); b.box('black', 88.99, 1.62, z, 0.02, 0.3, 0.46); b.box('rib', 89.0, 1.0, z + 0.3, 0.05, 0.2, 0.04); }
  b.box('wood', 91.2, 0.47, 14.6, 0.5, 0.06, 2.2); for (const z of [13.8, 15.4]) b.box('rib', 91.2, 0.22, z, 0.4, 0.44, 0.06);
  // душевые кабины: матовые перегородки, лейки, трапы
  for (const z of [13.2, 15.6]) { b.box('rib', 98.6, 2.1, z, 2.2, 0.06, 0.16); b.box('rib', 97.5, 1.05, z, 0.06, 2.1, 0.16); b.box('glass', 98.6, 1.1, z, 2.1, 1.9, 0.08); }
  for (const z of [12.4, 14.4, 16.5]) { b.pipe('copper', 98.5, z, 99.7, z, 2.6, 0.035, false); b.cyl('steel', 98.5, 2.52, z, 0.16, 0.1, undefined, 0.05, 20); b.box('grate', 98.5, 0.012, z, 0.9, 0.024, 0.9, undefined, 0.5); b.torus('red', 99.68, 1.3, z, 0.09, 0.02, [0, Math.PI / 2, 0]); b.cyl('copper', 99.7, 1.9, z, 0.035, 1.4); }
  for (const k of [-1, 1]) b.box('yellow', CX + k * 1.6, 0.006, 14.5, 0.08, 0.012, 5.4);
}

/** Колесо вентиля: крутится и остаётся открытым; лампа над ним зеленеет */
function Valve({ id }: { id: string }) {
  const v = VALVES[id], wheel = useRef<THREE.Group>(null!), k = useRef(0), red = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b02a1c', metalness: 0.4, roughness: 0.45 }), []), lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#301010', emissive: '#ff3018', emissiveIntensity: 2 }), []);
  useFrame((_, dt) => { const open = net.quest.flags[id] || net.quest.flags.cargo; const j = jobK(id); if (open) k.current += (4.8 - k.current) * Math.min(1, dt * 6); else if (j) k.current = wheelTurn(j); else k.current += (0 - k.current) * Math.min(1, dt * 2); wheel.current.rotation.z = k.current; lamp.emissive.set(open ? '#38ff70' : '#ff3018'); });
  return (
    <group position={[v.x, 0, v.z]} rotation-y={v.face}>
      <group ref={wheel} position={[0, 1.2, 0.5]}>
        <mesh material={red} raycast={noRay} castShadow><torusGeometry args={[0.36, 0.04, 10, 32]} /></mesh>{[0, 1, 2].map(i => <mesh key={i} rotation-z={i * Math.PI / 3} material={red} raycast={noRay}><boxGeometry args={[0.7, 0.05, 0.04]} /></mesh>)}
        <mesh rotation-x={Math.PI / 2} material={red} raycast={noRay}><cylinderGeometry args={[0.07, 0.07, 0.12, 12]} /></mesh>
      </group>
      <mesh position={[0, 1.2, 0.24]} rotation-x={Math.PI / 2} material={red} raycast={noRay}><cylinderGeometry args={[0.05, 0.09, 0.5, 12]} /></mesh>
      <mesh position={[0, 2.25, 0.24]} material={lamp} raycast={noRay}><sphereGeometry args={[0.09, 14, 10]} /></mesh>
    </group>
  );
}
/** Активная зона: светящиеся сборки в воде. Перегрузка — всё краснеет и пульсирует; открытые вентили — вода бурлит сильнее */
function Core({ b }: { b: Box }) {
  const water = useRef<THREE.Mesh>(null!), bs = useRef<THREE.Group>(null!);
  const [glow, pool] = useMemo(() => [new THREE.MeshStandardMaterial({ color: '#0a2030', emissive: '#4fd6ff', emissiveIntensity: 1.8 }), new THREE.MeshStandardMaterial({ color: '#0c3850', emissive: '#1ea8e0', emissiveIntensity: 0.9, transparent: true, opacity: 0.88, roughness: 0.08, metalness: 0.2 })], []);
  const bubbles = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ a: i * 2.4, r: 1.65 + (i % 5) * 0.16, s: 0.6 + (i % 4) * 0.2, o: i / 22 })), []);
  useFrame(({ clock }) => {
    const hot = !!net.quest.flags.reactor, t = clock.elapsedTime, on = net.quest.flags.cargo ? 1 : 0.4;
    glow.emissive.set(hot ? '#ff4a20' : '#4fd6ff'); glow.emissiveIntensity = hot ? 2 + Math.sin(t * 9) : 1.5 + on * 0.6 + Math.sin(t * 1.5) * 0.2; pool.emissive.set(hot ? '#d03a10' : '#1ea8e0'); water.current.position.y = 0.82 + Math.sin(t * 1.7) * 0.015;
    const light = lampOf('reactor'); if (light) { light.color.set(hot ? '#ff5530' : '#5fd8ff'); light.intensity = hot ? (Math.sin(t * 6) > 0 ? 60 : 18) : 34; }
    bs.current.children.forEach((m, i) => { const p = bubbles[i], k = (t * p.s * on + p.o) % 1; m.position.set(Math.sin(p.a) * p.r, 0.84 + k * 0.02, Math.cos(p.a) * p.r); m.scale.setScalar(Math.sin(k * Math.PI) * 0.09 + 0.001); });
  });
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh ref={water} rotation-x={-Math.PI / 2} material={pool} raycast={noRay}><planeGeometry args={[5.1, 5.1]} /></mesh>
      {Array.from({ length: 7 }, (_, i) => { const a = i * Math.PI / 3, r = i === 6 ? 0 : 0.78; return <mesh key={i} position={[Math.sin(a) * r, 2.8, Math.cos(a) * r]} material={glow} raycast={noRay}><cylinderGeometry args={[0.27, 0.27, 4, 6]} /></mesh>; })}
      <mesh position-y={2.8} material={MP().glass} raycast={noRay}><cylinderGeometry args={[1.32, 1.32, 4.1, 32, 1, true]} /></mesh>
      <group ref={bs}>{bubbles.map((_, i) => <mesh key={i} raycast={noRay}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial color="#bff2ff" transparent opacity={0.5} /></mesh>)}</group>
    </group>
  );
}
/** Табло над подъёмником: красное «НЕТ ПИТАНИЯ», после трёх вентилей — зелёное */
export function CargoSign({ pos, rot = 0, to }: { pos: V3; rot?: number; to: string }) {
  const off = useRef<THREE.Group>(null!), on = useRef<THREE.Group>(null!);
  useFrame(() => { const f = !!net.quest.flags.cargo; on.current.visible = f; off.current.visible = !f; });
  return (
    <group position={pos} rotation-y={rot}>
      <mesh material={MP().dark} raycast={noRay}><boxGeometry args={[3, 0.5, 0.1]} /></mesh>
      <group ref={off}><Stencil text="ПОДЪЁМНИК · НЕТ ПИТАНИЯ" pos={[0, 0, 0.06]} rot={[0, 0, 0]} w={2.8} h={0.38} color="#ff5a3a" /></group>
      <group ref={on}><Stencil text={to} pos={[0, 0, 0.06]} rot={[0, 0, 0]} w={2.8} h={0.38} color="#5cf08a" /></group>
    </group>
  );
}

export function Reactor() {
  const core = useMemo(() => WORLD.boxes.find(b => b.kind === 'reactor')!, []);
  const p = useMemo(() => ({
    ext: [[92.1, 17.95, 0], [107.6, 34, -Math.PI / 2]] as P[], cam: [[80.5, 18, 0.8, 1.2, 5.4], [107.5, 40.5, -2.4, 1.2, 5.4]] as P[], power: [[98.4, 17.78, 0, 1.8, 1.5], [99.6, 17.78, 0, 1.8, 1.5], [107.72, 37.6, -Math.PI / 2, 1.8, 1.5]] as P[],
    chair: [[86.2, 20.1, 2.9], [88.1, 20.2, 3.6]] as P[], tool: [[89, 37.4, 0.4, 1, 1.0], [101.2, 38.6, 1]] as P[], shelf: [[86.5, 40.4, Math.PI], [88.6, 40.4, Math.PI]] as P[], truck: [[106.6, 39.8, -2.2]] as P[], gen: [[97.4, 39.6, 3]] as P[], box: [[99, 37, 0.2, 1, 0.9], [99.9, 36.9, 1, 1, 0.9], [106.5, 35.7, 0.4], [106.3, 36.4, 1.4]] as P[], alarm: [[91.9, 17.78, 0, 2, 1.7], [101.9, 40.72, Math.PI, 2, 1.7]] as P[], cart: [[90.2, 24.6, 1.2]] as P[],
    lamps: [[80.28, 29, Math.PI / 2, 1.8, 3.1], [107.72, 29.2, -Math.PI / 2, 1.8, 3.1], [90, 40.72, Math.PI, 1.8, 2.9], [98, 40.72, Math.PI, 1.8, 2.9]] as P[],
  }), []);
  return (
    <>
      <Static make={makeHall} top={H} /><Static make={makeLock} top={4.2} />
      <Core b={core} />{Object.keys(VALVES).map(id => <Valve key={id} id={id} />)}
      <LiftDoors x={104} z={41.3} axis="x" wide={1.5} h={2.86} on={['cargo3', 'cargo1']} open={(t, id) => id === 'cargo3' ? t < 0.35 : t > RIDES.cargo1.in} />
      <CargoSign pos={[104, 3.3, 40.66]} rot={Math.PI} to="ПОДЪЁМНИК ↑ УРОВЕНЬ 1" />
      <Inst name="korean_fire_extinguisher_01" list={p.ext} /><Inst name="security_camera_01" list={p.cam} /><Inst name="power_box_01" list={p.power} /><Inst name="SchoolChair_01" list={p.chair} /><Inst name="metal_toolbox" list={p.tool} /><Inst name="steel_frame_shelves_03" list={p.shelf} /><Inst name="hand_truck" list={p.truck} /><Inst name="portable_generator" list={p.gen} /><Inst name="cardboard_box_01" list={p.box} /><Inst name="fire_alarm" list={p.alarm} /><Inst name="industrial_storage_cart" list={p.cart} /><Inst name="industrial_wall_lamp" list={p.lamps} />
      {[-1.45, 0, 1.45].map((k, i) => <Screen key={k} pos={[87 + k, 2.35, 17.96]} w={1.25} h={0.95} kind={i} color={i === 1 ? '#7fe3ff' : '#ffb84a'} />)}
      <Poster pos={[80.28, 2.4, 21]} rot={Math.PI / 2} kind={3} s={1.4} /><Poster pos={[107.72, 2.4, 33.8]} rot={-Math.PI / 2} kind={1} s={1.3} /><Poster pos={[92, 2.2, 40.7]} rot={Math.PI} kind={2} s={1.3} /><Poster pos={[91.2, 2.4, 11.84]} kind={0} s={1.1} /><Poster pos={[96.9, 2.2, 17.15]} rot={Math.PI} kind={3} s={1.1} />
      <Stencil text="К РЕАКТОРУ" pos={[94, 0.03, 13]} rot={[-Math.PI / 2, 0, Math.PI]} w={2.4} h={0.5} /><Stencil text="ВЫХОД · ТЕХТОННЕЛИ" pos={[94, 0.03, 19]} w={3} h={0.5} /><Stencil text="ПОДЪЁМНИК · УРОВЕНЬ 1" pos={[104, 0.03, 39.4]} rot={[-Math.PI / 2, 0, Math.PI]} w={3} h={0.5} />
      <Stencil text="НЕ КУПАТЬСЯ" pos={[94, 0.62, 26.48]} rot={[0, Math.PI, 0]} w={2.6} h={0.5} color="#b5261a" /><Stencil text="НЕ КУПАТЬСЯ" pos={[94, 0.62, 32.52]} rot={[0, 0, 0]} w={2.6} h={0.5} color="#b5261a" />
      <Beacon pos={[94, 4.0, 17.8]} /><Beacon pos={[101.8, 3.9, 40.7]} rot={Math.PI} /><Beacon pos={[80.3, 4.2, 32]} rot={Math.PI / 2} />
    </>
  );
}
