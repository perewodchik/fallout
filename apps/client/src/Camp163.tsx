// Развалины лагеря «Утро» — вход в Убежище 163: ворота с солнцем, линейка с флагштоком и расколотый купол,
// под которым стоят пульт и четыре капсулы сна. Столкновения — VAULT_ENTRANCES['163'].boxes, точки «E» — VAULT_INTERACT
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMP163, terrainAt } from '@db/shared';
import { Build, Static, type Mat } from './Vault';
import { Sign } from './Surface';
import { on } from './Points';

const H = Math.PI / 2, { x: X, z: Z, r: R, pods } = CAMP163;
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
/** Точка на куполе: азимут от севера, высота 0–90° */
const dome = (az: number, el: number, r = R): [number, number, number] => [X + Math.sin(az) * Math.cos(el) * r, 0.2 + Math.sin(el) * r, Z - Math.cos(az) * Math.cos(el) * r];

function shell(b: Build) {
  b.cyl('concrete', X, 0.02, Z, R + 1.1, 0.36, undefined, R + 0.7, 40).cyl('tile', X, 0.205, Z, R - 0.3, 0.02, undefined, R - 0.3, 40);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.box('teal', X + Math.sin(a) * 1.7, 0.22, Z + Math.cos(a) * 1.7, 0.14, 0.012, 1.5, [0, a, 0]); }   // солнце на полу
  b.cyl('yellow', X, 0.222, Z, 0.85, 0.012, undefined, 0.85, 32);
  // меридианы: позади целые, спереди обломаны
  const N = 16; for (let i = 0; i < N; i++) {
    const az = i / N * Math.PI * 2, front = Math.cos(az) < -0.15, top = front ? 0.25 + hash(i, 1) * 0.5 : H; if (front && Math.abs(Math.sin(az)) < 0.5) continue;   // проём на юг
    const pts = Array.from({ length: 12 }, (_, k) => new THREE.Vector3(...dome(az, top * k / 11))); b.add('cream', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.11, 8), [0, 0, 0]);
    if (front) for (let k = 0; k < 3; k++) { const p = pts[11]; b.cyl('rust', p.x + k * 0.05 - 0.05, p.y + 0.2, p.z, 0.015, 0.5, [0.4 * k, 0, 0.3 - k * 0.3]); }
  }
  for (const el of [0.42, 0.84, 1.2]) { const r = Math.cos(el) * R; b.add('cream', new THREE.TorusGeometry(r, 0.07, 8, 40, Math.PI * 1.05), [X, 0.2 + Math.sin(el) * R, Z], [-H, 0, -0.08]); }
  // панели обшивки: сзади почти все, ближе к пролому — с дырами
  const el = [0, 0.42, 0.84, 1.2, 1.5]; for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
    const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, mid = Math.cos((a0 + a1) / 2); if (mid < -0.1 || hash(i, k + 5) < (mid < 0.35 ? 0.45 : 0.12)) continue;
    const g = new THREE.SphereGeometry(R - 0.03, 5, 4, -a1 - H, a1 - a0, H - el[k + 1], el[k + 1] - el[k]), m: Mat = k === 0 ? 'teal' : k === 3 ? 'glass' : 'cream';
    b.add(m, g, [X, 0.2, Z], [0, 0, 0]); b.add(m, flip(new THREE.SphereGeometry(R - 0.09, 5, 4, -a1 - H, a1 - a0, H - el[k + 1], el[k + 1] - el[k])), [X, 0.2, Z], [0, 0, 0]);
  }
  for (let i = 0; i < 18; i++) { const a = 1.9 + hash(i, 2) * 2.5, r = R + 0.4 + hash(i, 3) * 2.6, s = 0.2 + hash(i, 4) * 0.5, x = X + Math.sin(a) * r, z = Z - Math.cos(a) * r; if (Math.abs(x - X) < 2.4) continue; b.box(i % 3 ? 'cream' : 'concrete', x, terrainAt(x, z) + 0.08, z, s * 1.6, 0.1 + s * 0.2, s, [hash(i, 5) * 0.4, i, 0.2]); }
}
/** Стенка изнутри: та же сфера вывернутая */
function flip(g: THREE.BufferGeometry) { const i = g.index!; for (let k = 0; k < i.count; k += 3) { const t = i.getX(k); i.setX(k, i.getX(k + 2)); i.setX(k + 2, t); } const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); return g; }

function inside(b: Build) {
  pods.forEach(([x, z, yaw], i) => {
    const o = on(b, x, z, yaw);   // ложе капсулы: корпус, матрас, подушка, изголовье с приборами, шланги к пульту
    o.box('cream', 0, 0.48, 0, 1.1, 0.5, 2.3).box('teal', 0, 0.3, 0, 1.16, 0.16, 2.36).box('steel', 0, 0.75, 0, 1.14, 0.06, 2.34).box('white', 0, 0.8, 0.05, 0.8, 0.1, 1.9).box('cloth', 0, 0.9, -0.75, 0.6, 0.12, 0.36);
    for (const s of [-1, 1]) o.cyl('copper', s * 0.56, 0.62, 0, 0.035, 2.2, [H, 0, 0]); o.box('cream', 0, 1.05, -1.25, 0.9, 1.5, 0.22).box('black', 0, 1.45, -1.13, 0.6, 0.36, 0.02).box(i === 3 ? 'amber' : 'grow', 0, 1.45, -1.115, 0.5, 0.05, 0.01).cyl('red', -0.3, 1.12, -1.12, 0.04, 0.03, [H, 0, 0]).cyl('yellow', 0.3, 1.12, -1.12, 0.04, 0.03, [H, 0, 0]);
    b.add('black', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.3, z), new THREE.Vector3((x + X) / 2, 0.24, (z + Z) / 2 + 0.4), new THREE.Vector3(X, 0.3, Z + 2.2)]), 16, 0.05, 6), [0, 0, 0]);
  });
  const c = on(b, X, Z + 2.6);   // пульт: стоит лицом к входу
  c.box('teal', 0, 0.6, 0, 2.6, 0.8, 0.8).box('cream', 0, 1.06, 0.1, 2.7, 0.1, 0.9, [0.25, 0, 0]).box('cream', 0, 1.5, -0.3, 2.4, 0.9, 0.24);
  for (let i = 0; i < 4; i++) c.box('dark', -0.87 + i * 0.58, 1.55, -0.17, 0.5, 0.4, 0.03).box(i === 2 ? 'amber' : 'grow', -0.87 + i * 0.58, 1.55, -0.15, 0.42, 0.32, 0.02); for (let i = 0; i < 9; i++) c.cyl(i % 3 ? 'copper' : 'red', -1 + i * 0.25, 1.14, 0.2, 0.035, 0.05);
  c.cyl('steel', 0.9, 1.35, 0.2, 0.012, 0.5).ball('dark', 0.9, 1.62, 0.2, 0.05);   // микрофон в лагерь
}
function yard(b: Build) {
  const G = (x: number, z: number) => terrainAt(x, z), gz = Z + 11;
  for (let i = 0; i < 10; i++) { const z = Z + 7 + i * 0.62; b.box('concrete', X + hash(i, 8) * 0.1, G(X, z) + 0.02, z, 2.2, 0.06, 0.54, [0, hash(i, 9) * 0.06, 0]); }
  for (const s of [-1, 1]) { const x = X + s * 3.4, y = G(x, gz); b.box('concrete', x, y + 0.3, gz, 0.9, 0.7, 0.9).box('cream', x, y + 1.9, gz, 0.46, 2.8, 0.46).box('red', x, y + 3.36, gz, 0.6, 0.14, 0.6).sphere('cream', x, y + 3.62, gz, 0.2); }
  const y0 = G(X, gz); b.add('rust', new THREE.TorusGeometry(3.4, 0.07, 8, 40, Math.PI), [X, y0 + 3.2, gz]); b.add('rust', new THREE.TorusGeometry(2.75, 0.05, 8, 40, Math.PI), [X, y0 + 3.2, gz]);
  b.add('yellow', new THREE.CylinderGeometry(0.8, 0.8, 0.1, 32, 1, false, -H, Math.PI), [X, y0 + 4.35, gz], [H, 0, 0]); for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI; b.box(i % 2 ? 'yellow' : 'red', X + Math.cos(a) * 1.75, y0 + 4.35 + Math.sin(a) * 1.75, gz, 1.5, 0.09, 0.06, [0, 0, a]); }
  b.box('red', X, y0 + 4, gz, 6.4, 0.66, 0.12);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { if (hash(i, s) < 0.2) continue; const x = X + s * (4.3 + i * 0.5), y = G(x, gz); b.box('cream', x, y + 0.55, gz, 0.13, 1.1, 0.05, [0, 0, (hash(i, s + 2) - 0.5) * 0.3]); if (i % 4 === 0) b.box('wood', x, y + 0.6, gz - 0.06, 2, 0.08, 0.05); }   // штакетник
  const fx = X - 5.4, fz = Z + 8.2, fy = G(fx, fz); b.cyl('concrete', fx, fy + 0.15, fz, 0.9, 0.3, undefined, 0.8, 8).cyl('white', fx, fy + 4, fz, 0.05, 7.6).sphere('gold', fx, fy + 7.85, fz, 0.1).box('red', fx + 0.75, fy + 6.9, fz, 1.4, 0.8, 0.02, [0, 0.2, -0.12]);   // линейка
  const px = X + 5.4, pz = Z + 8, py = G(px, pz), p = on(b, px, pz); p.box('concrete', 0, py + 0.6, 0, 1.1, 1.2, 1.1).box('cream', -0.13, py + 1.6, 0, 0.2, 0.85, 0.2).box('cream', 0.13, py + 1.6, 0, 0.2, 0.85, 0.2).box('cream', 0, py + 2.35, 0, 0.5, 0.75, 0.28).ball('cream', 0, py + 2.95, 0, 0.19).cyl('cream', 0.33, py + 2.75, 0.2, 0.07, 0.7, [0.9, 0, 0.4]).cyl('copper', 0.12, py + 3.05, 0.5, 0.03, 0.6, [1.25, 0, 0]).cyl('copper', 0.12, py + 3.14, 0.82, 0.12, 0.16, [1.25, 0, 0], 0.04).box('red', 0, py + 2.66, 0.15, 0.3, 0.2, 0.04);   // горнист
  for (const [x, z] of [[X - 3.6, Z + 8.6], [X + 3.2, Z + 8.8]]) { const y = G(x, z), o = on(b, x, z); o.box('wood', 0, y + 0.46, 0, 1.7, 0.07, 0.42).box('wood', 0, y + 0.8, -0.24, 1.7, 0.3, 0.05); for (const s of [-0.7, 0.7]) o.box('rust', s, y + 0.23, 0, 0.07, 0.46, 0.4); }
}
/** Колпаки капсул дышат светом; у открытой — поднят: в неё и ложатся */
function Lids({ stress, dead }: { stress: number; dead: boolean }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: stress >= 2 ? '#ffb09c' : '#bfeaf5', emissive: stress >= 2 ? '#c2452e' : '#2f93b8', transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }), [stress]), t = useRef(0);
  useFrame((_, dt) => { t.current += dt; mat.emissiveIntensity = dead ? 0.03 : 0.35 + Math.sin(t.current * (1.2 + stress)) * 0.2; });
  const geo = useMemo(() => new THREE.CylinderGeometry(0.52, 0.52, 2.2, 24, 1, false, -H, Math.PI).rotateX(H).rotateZ(Math.PI), []);
  return <>{pods.map(([x, z, yaw], i) => <group key={i} position={[x, 0.78, z]} rotation-y={yaw}><group position={[0.52, 0, 0]} rotation-z={i === 3 ? -1.25 : 0}><mesh geometry={geo} material={mat} position={[-0.52, 0, 0]} /></group></group>)}</>;
}
const make = (b: Build) => { shell(b); inside(b); yard(b); };

export function Camp163({ dreamersCount, stress, outcome }: { dreamersCount: number; stress: number; outcome: string }) {
  const y = terrainAt(X, Z + 11);
  return <>
    <Static make={make} /><Lids stress={stress} dead={outcome === 'collapsed'} />
    <Sign text="ЛАГЕРЬ «УТРО»" sub={outcome === 'freed' ? 'смена закрыта · все дома' : dreamersCount > 0 ? `сейчас отдыхают: ${dreamersCount}` : 'купол сна · Убежище 163'} pos={[X, y + 4, Z + 11.1]} w={4.6} color="#fff0cf" bg="#8f2f27" />
  </>;
}
