// Добыча у дорог: остовы, кучи хлама, стоянки, армейские ящики, лагеря рейдеров и логова гулей. Где стоят и что дают —
// packages/shared/src/salvage.ts. Обобранное место пустеет: сняты детали, раскидана куча, открыта крышка.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ALL_DIGS, digFlag, digHulk, digPoint, levelAt, terrainAt, type Dig } from '@db/shared';
import { net } from './net';
import { Build, Static, type Mat } from './Vault';
import { on } from './Points';
import { HULK, wreckGeo } from './Places';
import { pic } from './Vault163';
import { WC_ALL } from './wcWhere';

const H = Math.PI / 2, noRay = () => {}, hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
/** Предмет на земле в осях места: a — вправо, b — к дороге */
const at = (b: Build, d: Dig, a: number, c: number, yaw = 0) => { const [x, z] = digPoint(d, a, c); return on(b, x, z, d.yaw + yaw); };
const PAINT = ['#6a3c24', '#4f6a64', '#7a4a2c', '#8a6a3a'];
const geo: Record<string, THREE.BufferGeometry | null> = {}, hulks: THREE.Material[] = [];
const hulk = (v: number) => hulks[v] ??= (() => { const m = HULK.clone(); m.onBeforeCompile = HULK.onBeforeCompile; m.color.set(PAINT[v]); return m; })();
const body = (d: Dig) => { const t = digHulk(d); return geo[t] ??= wreckGeo(t); };

function rest(b: Build, d: Dig) {
  if (d.kind === 'car') { at(b, d, 2.1, -1.4, 0.4).cyl('black', 0, 0.1, 0, 0.34, 0.2, undefined, 0.34, 18).cyl('rust', 0, 0.11, 0, 0.2, 0.22); at(b, d, -1.9, 1.8, 1).box('rust', 0, 0.06, 0, 1.1, 0.05, 0.7, [0.08, 0, 0.05]); for (let i = 0; i < 5; i++) at(b, d, 1.4 + hash(i, d.v) * 1.2, 1.6 + hash(d.v, i) * 1.6, i).box('rust', 0, 0.02, 0, 0.18, 0.03, 0.06); }
  else if (d.kind === 'trash') {
    const o = at(b, d, 0, 0); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.35 + hash(i, d.v) * 0.85, y = Math.max(0.08, 0.62 - r * 0.45); o.box((['rust', 'wood', 'dark', 'burlap', 'concrete'] as Mat[])[i % 5], Math.cos(a) * r, y, Math.sin(a) * r, 0.3 + hash(i, 1) * 0.5, 0.12 + hash(i, 2) * 0.3, 0.25 + hash(i, 3) * 0.5, [(hash(i, 4) - 0.5) * 0.9, a, (hash(i, 5) - 0.5) * 0.9]); }
    o.cyl('rust', 0.75, 0.3, -0.5, 0.28, 0.85, [H, 0.5, 0], 0.28, 18).cyl('black', -0.8, 0.22, 0.35, 0.33, 0.18, [0.5, 0, 0.3], 0.33, 18).box('wood', -0.2, 0.6, -0.4, 0.1, 1.7, 0.16, [0.5, 0, 0.7]);
  } else if (d.kind === 'stay') {
    const o = at(b, d, 0, 0); o.box('burlap', 1.1, 0.06, -0.5, 0.8, 0.1, 1.9, [0, 0.3, 0]).cyl('burlap', 1.28, 0.16, -1.3, 0.12, 0.7, [0, 0.3, H]); for (let i = 0; i < 8; i++) o.ball('concrete', -0.9 + Math.cos(i * 0.785) * 0.42, 0.06, -0.6 + Math.sin(i * 0.785) * 0.42, 0.1); for (let i = 0; i < 3; i++) o.cyl('black', -0.9, 0.08, -0.6, 0.04, 0.6, [H, i * 1.1, 0]);
    for (let i = 0; i < 4; i++) o.cyl('cream', 0.9 + (hash(i, d.v) - 0.5) * 0.5, 0.13, -0.5 + (hash(d.v, i) - 0.5) * 1.1, 0.022, 0.42, [H, i, 0]); o.ball('cream', 1.2, 0.2, -1.2, 0.11);
  } else if (d.kind === 'army') { const o = at(b, d, 0, 0); o.box('green', 0, 0.28, 0, 1.1, 0.5, 0.66).box('dark', 0, 0.28, 0, 1.12, 0.05, 0.68); for (const s of [-1, 1]) o.box('dark', s * 0.42, 0.28, 0, 0.05, 0.52, 0.7).box('steel', s * 0.57, 0.36, 0, 0.04, 0.05, 0.26); o.box('cream', 0, 0.38, 0.335, 0.5, 0.12, 0.01); }
  else if (d.kind === 'camp') {
    for (const s of [-1, 1]) { const t = at(b, d, s * 4.6, -2, s * 0.35); t.box('burlap', -0.62, 0.78, 0, 0.05, 2, 2.6, [0, 0, -0.68]).box('burlap', 0.62, 0.78, 0, 0.05, 2, 2.6, [0, 0, 0.68]).box('green', 0, 0.08, 0.2, 0.8, 0.12, 1.9); for (const z of [-1.3, 1.3]) t.cyl('wood', 0, 0.8, z, 0.035, 1.65); t.cyl('wood', 0, 1.56, 0, 0.03, 2.8, [H, 0, 0]); }
    const f = at(b, d, 0, 0); for (let i = 0; i < 9; i++) f.ball('concrete', Math.cos(i * 0.698) * 0.6, 0.08, Math.sin(i * 0.698) * 0.6, 0.14); for (let i = 0; i < 5; i++) f.cyl('black', 0, 0.14, 0, 0.06, 0.9, [1.25, i * 1.256, 0]);
    for (const a of [0.9, 2.6, 4.4]) at(b, d, Math.cos(a) * 1.9, Math.sin(a) * 1.9, -a).cyl('wood', 0, 0.2, 0, 0.2, 1.3, [H, 0, 0], 0.2, 14);
    for (const s of [-1, 1]) { const g = at(b, d, s * 3, 5.6, s * 0.2); for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - (y % 2); i++) g.box('burlap', -0.8 + i * 0.55 + (y % 2) * 0.27, 0.15 + y * 0.28, 0, 0.56, 0.28, 0.46, [0, (hash(y, i) - 0.5) * 0.2, 0]); for (let i = 0; i < 4; i++) at(b, d, s * (4.4 + i * 0.55), 5.2 - i * 0.5, 0).cyl('wood', 0, 0.6, 0, 0.05, 1.6, [0.7, 0, s * 0.3], 0.01, 8); }
    const p = at(b, d, 2.1, -4.6); p.cyl('wood', 0, 2, 0, 0.06, 4).box('wine', 0.62, 3.35, 0, 1.2, 0.8, 0.02, [0, 0, -0.06]).ball('cream', 0, 4.08, 0, 0.16); const c = at(b, d, 0, -5); c.box('dark', 0, 0.36, 0, 1.2, 0.62, 0.76).box('rust', 0, 0.36, 0, 1.24, 0.08, 0.8); for (const s of [-1, 1]) c.box('rust', s * 0.45, 0.36, 0, 0.07, 0.66, 0.8);
    at(b, d, -2.2, -5, 0.3).box('wood', 0, 0.3, 0, 0.7, 0.6, 0.7).box('wood', 0.1, 0.85, 0, 0.5, 0.45, 0.5, [0, 0.4, 0]); at(b, d, -1.3, -5.4).cyl('rust', 0, 0.45, 0, 0.3, 0.9, undefined, 0.3, 18);
  } else {
    const w = at(b, d, -3.6, -2.6, 0.5); w.box('rust', 0, 0.6, 0, 1.7, 1.1, 1.2, [0.1, 0, 0.12]).box('rust', 0.2, 1.2, 0, 2, 0.06, 1.6, [0.2, 0.2, -0.15]); at(b, d, 3.8, -1.4, -0.4).box('concrete', 0, 0.45, 0, 1.5, 0.9, 0.5, [0.2, 0, 0.1]).box('concrete', -0.3, 0.2, 0.7, 0.9, 0.4, 0.6, [0, 0.6, 0]);
    const n = at(b, d, 0, -5); for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 0.75 + hash(i, d.v) * 0.25; n.box(i % 3 ? 'burlap' : 'dark', Math.cos(a) * r, 0.12, Math.sin(a) * r, 0.5, 0.2, 0.34, [0, -a, (hash(i, 7) - 0.5) * 0.4]); } n.cyl('burlap', 0, 0.05, 0, 0.75, 0.1, undefined, 0.75, 20);
    for (let i = 0; i < 12; i++) { const k = at(b, d, (hash(i, d.v) - 0.5) * 6, (hash(d.v, i) - 0.6) * 6, i); k.cyl('cream', 0, 0.03, 0, 0.024, 0.42, [H, 0, 0]); if (i % 4 === 0) k.ball('cream', 0.3, 0.1, 0, 0.11); }
  }
}
/** То, что забирают: исчезает, когда место обобрано */
function goods(b: Build, d: Dig) {
  if (d.kind === 'car') { for (const s of [-1, 1]) at(b, d, s * 0.82, 1.3).cyl('black', 0, 0.3, 0, 0.34, 0.2, [0, 0, H], 0.34, 18).cyl('steel', 0, 0.3, 0, 0.17, 0.22, [0, 0, H]); at(b, d, 1.9, 0.4).box('red', 0, 0.1, 0, 0.4, 0.2, 0.22); }
  else if (d.kind === 'trash') at(b, d, 0.1, 0.3).box('wood', 0, 0.72, 0, 0.5, 0.34, 0.4, [0.2, 0.5, 0.1]).box('teal', -0.4, 0.62, 0.3, 0.36, 0.26, 0.28, [0.1, 0.2, 0.3]).cyl('copper', 0.4, 0.66, 0.2, 0.06, 0.5, [0.4, 0, 1.2]);
  else if (d.kind === 'stay') at(b, d, 0, 0).box('green', 0, 0.26, 0, 0.42, 0.5, 0.28, [-0.15, 0, 0]).box('green', 0, 0.2, 0.17, 0.3, 0.24, 0.1).cyl('burlap', 0, 0.55, -0.02, 0.09, 0.5, [0, 0, H]).box('dark', 0.1, 0.46, 0.13, 0.04, 0.14, 0.03);
  else if (d.kind === 'army') at(b, d, 0, 0).box('green', 0, 0.57, 0, 1.14, 0.1, 0.7).box('steel', 0, 0.5, 0.36, 0.1, 0.14, 0.03);
  else if (d.kind === 'camp') at(b, d, 0, -5).box('dark', 0, 0.72, 0, 1.22, 0.12, 0.78).box('steel', 0, 0.62, 0.41, 0.14, 0.18, 0.04);
  else at(b, d, 0, -5).box('wine', 0.1, 0.22, 0.1, 0.5, 0.26, 0.34, [0, 0.4, 0]).cyl('steel', -0.3, 0.18, -0.2, 0.09, 0.22).box('wood', -0.2, 0.2, 0.35, 0.3, 0.2, 0.22, [0, 1, 0]);
}
/** Открытая крышка: у ящиков после вскрытия */
function lid(b: Build, d: Dig) {
  if (d.kind === 'army') at(b, d, 0, 0).box('green', 0, 0.85, -0.4, 1.14, 0.1, 0.7, [-1.35, 0, 0]).box('black', 0, 0.52, 0, 0.98, 0.02, 0.54); else if (d.kind === 'camp') at(b, d, 0, -5).box('dark', 0, 1.02, -0.46, 1.22, 0.12, 0.78, [-1.35, 0, 0]).box('black', 0, 0.68, 0, 1.08, 0.02, 0.64);
  else if (d.kind === 'trash') for (let i = 0; i < 5; i++) at(b, d, 0.9 + hash(i, 3), 0.9 + hash(i, 5), i).box('wood', 0, 0.04, 0, 0.4, 0.06, 0.14);
}
const FLAME = new THREE.MeshBasicMaterial({ color: '#ff9a3a', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), SMOKE = () => smoke ??= new THREE.SpriteMaterial({ color: '#6a655e', map: pic(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.5)'); q.addColorStop(0.5, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), transparent: true, opacity: 0.55, depthWrite: false });
let smoke: THREE.SpriteMaterial | undefined;
const CONE = new THREE.ConeGeometry(0.2, 0.8, 9, 1, true).translate(0, 0.4, 0);
/** Костёр лагеря: огонь виден ночью, дым — издалека */
function Fire({ d }: { d: Dig }) {
  const g = useRef<THREE.Group>(null!), s = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => { const t = clock.elapsedTime + d.v * 3; g.current.children.forEach((f, i) => { f.scale.set(1, 0.75 + 0.35 * Math.sin(t * (9 + i * 2.3) + i), 1); f.rotation.y = t * (i + 1); }); s.current.children.forEach((p, i) => { const k = (t * 0.07 + i / 7) % 1; p.position.set(k * k * 5 + Math.sin(t + i) * 0.2, 0.8 + k * 15, k * 2); p.scale.setScalar(0.9 + k * 4.5); p.visible = k < 0.93; }); });
  return <group position={[d.x, terrainAt(d.x, d.z) + 0.1, d.z]}><group ref={g}>{[[0, 0], [0.2, 0.1], [-0.17, 0.13], [0.02, -0.2]].map(([x, z], i) => <mesh key={i} position={[x, 0, z]} geometry={CONE} material={FLAME} raycast={noRay} />)}</group><group ref={s}>{[0, 1, 2, 3, 4, 5, 6].map(i => <sprite key={i} material={SMOKE()} raycast={noRay} />)}</group></group>;
}
function Place({ d }: { d: Dig }) {
  const full = useRef<THREE.Group>(null!), open = useRef<THREE.Group>(null!), car = useMemo(() => d.kind === 'car' ? body(d) : null, [d]);
  const [a, b, c] = useMemo(() => [rest, goods, lid].map(f => (q: Build) => f(q, d)), [d]);
  useFrame(() => { const dug = !!net.quest.flags[digFlag(d.id)]; full.current.visible = !dug; open.current.visible = dug; });
  return <><Static make={a} /><group ref={full}><Static make={b} /></group><group ref={open}><Static make={c} /></group>{car && <mesh geometry={car} material={hulk(d.v)} position={[d.x, terrainAt(d.x, d.z) - 0.14, d.z]} rotation={[0.02, d.yaw, 0.05]} castShadow receiveShadow />}{d.kind === 'camp' && <Fire d={d} />}</>;
}
/** Рисуем только то, что ближе двухсот метров */
export function Salvage() {
  const [near, set] = useState<string[]>(() => WC_ALL() ? ALL_DIGS.map(d => d.id) : []), t = useRef(0);
  useFrame((_, dt) => {
    if (WC_ALL() || (t.current -= dt) > 0) return; t.current = 0.5; const here = levelAt(net.me.x) === 4;
    const now = here ? ALL_DIGS.filter(d => Math.hypot(d.x - net.me.x, d.z - net.me.z) < (near.includes(d.id) ? 215 : 195)).map(d => d.id) : []; if (now.join() !== near.join()) set(now);
  });
  return <group name="salvage">{ALL_DIGS.filter(d => near.includes(d.id)).map(d => <Place key={d.id} d={d} />)}</group>;
}
