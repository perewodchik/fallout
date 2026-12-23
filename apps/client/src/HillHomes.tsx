// Дома Солнечных Холмов внутри: мебель, перегородки, дом №17 в два этажа с чердаком и лестница водонапорной башни. Данные — packages/shared/src/hillhomes.ts.
import { GARAGE17, WORLD, HOUSES, HOUSE_HALF, DOORWAYS, FURN, H17, H17_ATTIC, H17_FLOOR2, HOME_FURN, HOME_WALLS, TOWER, YAW, type Box, type Furn } from '@db/shared';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { Static, type Build, type Mat } from './Vault';
import { net } from './net';
import { Local } from './Points';
import { at } from './Soundscape';

const slab = (b: Build, s: Box) => b.box('wood', s.x, (s.h + s.y!) / 2, s.z, s.w, s.h - s.y!, s.d);
function furn(b: Build, f: Furn) {
  const [w, d, h] = FURN[f.k], o = new Local(b, f.x, f.y + 0.03, f.z, YAW[f.dir]), k = f.k;
  const legs = (t: number) => { for (const x of [-1, 1]) for (const z of [-1, 1]) o.box('wood', x * (w / 2 - 0.06), t / 2, z * (d / 2 - 0.06), 0.06, t, 0.06); };
  const front = (n: number, y0: number, y1: number, cols = 1, m: Mat = 'wood') => { o.box('dark', 0, (y0 + y1) / 2, d / 2 + 0.002, w - 0.04, y1 - y0, 0.006); for (let c = 0; c < cols; c++) for (let i = 0; i < n; i++) { const dh = (y1 - y0) / n, x = (c + 0.5) * w / cols - w / 2, y = y0 + (i + 0.5) * dh; o.box(m, x, y, d / 2 + 0.008, w / cols - 0.05, dh - 0.03, 0.022).box('steel', x, y + dh * 0.2, d / 2 + 0.03, 0.12, 0.025, 0.025); } };
  if (k === 'bed1' || k === 'bed2') { o.box('wood', 0, 0.2, 0, w, 0.25, d).box('cream', 0, 0.42, 0, w - 0.08, 0.2, d - 0.1).box('burlap', 0, 0.45, d * 0.15, w, 0.2, d * 0.65).box('wood', 0, 0.55, -d / 2 + 0.04, w, 1.05, 0.07); for (const x of k === 'bed2' ? [-0.4, 0.4] : [0]) o.box('cream', x, 0.57, -d / 2 + 0.32, 0.6, 0.12, 0.36); }
  else if (k === 'sofa' || k === 'armchair') { o.box('green', 0, 0.28, 0, w, 0.36, d).box('green', 0, 0.62, -d / 2 + 0.12, w, 0.6, 0.22); for (const x of [-1, 1]) o.box('green', x * (w / 2 - 0.09), 0.46, 0, 0.18, 0.4, d); }
  else if (k === 'table' || k === 'coffee' || k === 'desk' || k === 'bench' || k === 'sewing') { legs(h); o.box('wood', 0, h, 0, w, 0.05, d); if (k === 'desk') o.box('wood', w / 2 - 0.25, h / 2, 0, 0.4, h - 0.1, d - 0.1).cyl('cream', -0.3, h + 0.07, 0, 0.04, 0.1); if (k === 'table') o.cyl('cream', 0.3, h + 0.04, 0.1, 0.12, 0.02).cyl('cream', -0.3, h + 0.04, -0.1, 0.12, 0.02); if (k === 'bench') o.box('red', -0.5, h + 0.12, 0, 0.4, 0.18, 0.2).box('steel', 0.5, h + 0.1, 0.1, 0.18, 0.15, 0.25); if (k === 'sewing') o.box('black', 0, h + 0.16, 0, 0.36, 0.1, 0.12).box('black', 0.14, h + 0.08, 0, 0.08, 0.16, 0.12); }
  else if (k === 'chair') { legs(0.45); o.box('wood', 0, 0.46, 0, w, 0.04, d).box('wood', 0, 0.72, -d / 2 + 0.03, w, 0.4, 0.04); }
  else if (k === 'bookcase') { o.box('wood', 0, h / 2, -d / 2 + 0.02, w, h, 0.04); for (const x of [-1, 1]) o.box('wood', x * (w / 2 - 0.02), h / 2, 0, 0.04, h, d); for (let i = 0; i < 6; i++) { o.box('wood', 0, 0.04 + i * 0.385, 0, w, 0.04, d); if (i < 5) for (let q = 0; q < 9; q++) if ((q * 7 + i * 5 + f.id) % 6) o.box((['red', 'green', 'cream', 'dark'] as const)[(q + i * 3 + f.id) % 4], -w / 2 + 0.12 + q * 0.115, 0.18 + i * 0.385, 0, 0.08, 0.24, 0.2); } }
  else if (k === 'shelf') { o.box('wood', 0, 1.65, 0, w, 0.04, d); for (let q = 0; q < 5; q++) o.cyl(q % 2 ? 'red' : 'steel', -0.45 + q * 0.22, 1.74, 0, 0.05, 0.14); }
  else if (k === 'bath') { o.box('cream', 0, 0.12, 0, w, 0.2, d); for (const x of [-1, 1]) o.box('cream', x * (w / 2 - 0.04), 0.36, 0, 0.08, 0.5, d); for (const z of [-1, 1]) o.box('cream', 0, 0.36, z * (d / 2 - 0.04), w, 0.5, 0.08); }
  else if (k === 'toilet') o.cyl('cream', 0, 0.2, 0.08, 0.15, 0.4, undefined, 0.2).box('cream', 0, 0.55, -0.22, 0.4, 0.45, 0.18);
  else if (k === 'basin') o.cyl('cream', 0, 0.38, 0, 0.08, 0.76).box('cream', 0, 0.8, 0, w, 0.14, d);
  else if (k === 'couch') { legs(0.5); o.box('cream', 0, 0.6, 0, w, 0.18, d); }
  else if (k === 'tv') o.box('wood', 0, 0.3, 0, w, 0.55, d).box('wood', 0, 0.86, 0, 0.8, 0.55, 0.45).box('black', -0.08, 0.88, 0.235, 0.54, 0.4, 0.02);
  else if (k === 'fireplace') { for (const x of [-1, 1]) o.box('concrete', x * 0.6, 0.6, 0, 0.4, 1.2, d); o.box('concrete', 0, 1.02, 0, 0.9, 0.36, d).box('black', 0, 0.45, -0.1, 0.8, 0.85, 0.2).box('wood', 0, 1.25, 0.04, w + 0.15, 0.08, d + 0.08); }
  else if (k === 'piano') { o.box('wood', 0, 0.6, -0.12, w, 1.2, 0.38).box('wood', 0, 0.68, 0.18, w, 0.06, 0.26).box('cream', 0, 0.72, 0.2, w - 0.12, 0.02, 0.18); for (let q = 0; q < 24; q++) if (q % 7 !== 2 && q % 7 !== 6) o.box('black', -0.62 + q * 0.054, 0.74, 0.16, 0.02, 0.02, 0.1); }
  else if (k === 'gramophone') o.box('wood', 0, 0.36, 0, w, 0.7, d).cyl('black', 0, 0.74, 0, 0.18, 0.02).cyl('yellow', 0.1, 1, -0.1, 0.03, 0.42, [0.5, 0, 0], 0.2);
  else if (k === 'chest' || k === 'trunk') { o.box('wood', 0, h * 0.36, 0, w, h * 0.7, d).box('wood', 0, h * 0.84, 0, w + 0.03, h * 0.24, d + 0.03); for (const x of [-0.35, 0.35]) o.box('steel', x * w, h * 0.5, 0, 0.06, h + 0.01, d + 0.05); o.box('yellow', 0, h * 0.66, d / 2 + 0.03, 0.12, 0.14, 0.03); }
  else if (k === 'crates' || k === 'boxes' || k === 'toys') { o.box(k === 'crates' ? 'green' : 'crateBox', -w * 0.22, h * 0.26, 0, w * 0.54, h * 0.5, d).box(k === 'toys' ? 'red' : 'crateBox', w * 0.28, h * 0.22, 0, w * 0.42, h * 0.42, d * 0.8).box(k === 'crates' ? 'green' : 'crateBox', -w * 0.12, h * 0.74, 0, w * 0.5, h * 0.44, d * 0.7); }
  else if (k === 'rug') o.box('red', 0, 0.006, 0, w, 0.012, d).box('cream', 0, 0.008, 0, w - 0.3, 0.013, d - 0.3).box('red', 0, 0.01, 0, w - 0.45, 0.014, d - 0.45);
  else if (k === 'lamp') o.cyl('dark', 0, 0.02, 0, 0.15, 0.04).cyl('steel', 0, 0.75, 0, 0.015, 1.5).cyl('amber', 0, 1.55, 0, 0.2, 0.26, undefined, 0.12);
  else if (k === 'hang') { const top = f.y === H17.f3 ? 2.2 : 2.9; o.cyl('dark', 0, top - 0.2, 0, 0.01, 0.5).cyl('amber', 0, top - 0.5, 0, 0.16, 0.16, undefined, 0.06); }
  else if (k === 'plant') { o.cyl('concrete', 0, 0.16, 0, 0.14, 0.32, undefined, 0.18); for (let q = 0; q < 6; q++) o.box('green', Math.sin(q) * 0.1, 0.6, Math.cos(q) * 0.1, 0.07, 0.6, 0.02, [0.35, q, 0]); }
  else if (k === 'picture' || k === 'poster' || k === 'calendar' || k === 'mirror' || k === 'clock') o.box(k === 'poster' || k === 'calendar' ? 'cream' : 'wood', 0, 1.65, 0, w, k === 'mirror' ? 0.8 : w * 0.75, 0.03).box(k === 'mirror' ? 'steel' : k === 'picture' ? 'green' : 'cream', 0, 1.65, 0.02, w - 0.1, (k === 'mirror' ? 0.8 : w * 0.75) - 0.1, 0.01);
  else if (k === 'coats') { o.box('wood', 0, 1.7, 0, w, 0.1, 0.03); for (const x of [-0.3, 0.15]) o.box(x < 0 ? 'green' : 'burlap', x, 1.25, 0.08, 0.36, 0.85, 0.12); }
  else if (k === 'rubble') for (let q = 0; q < 22; q++) { const s = 0.12 + (q * 37 % 10) / 28; o.box(q % 4 ? 'concrete' : 'wood', Math.sin(q * 2.4) * 0.7, s * 0.3, Math.cos(q * 1.7) * 0.6, s * (q % 4 ? 1 : 3), s * 0.6, s, [q, q * 2, 0]); }
  else {   // шкафы, кухня, сейф: корпус, дверцы, столешница
    const m = k === 'fridge' || k === 'stove' || k === 'cabinet' || k === 'sink' ? 'cream' : k === 'locker' || k === 'safe' ? 'steel' : 'wood'; o.box(m, 0, h / 2, 0, w, h, d);
    if (k === 'stove') { o.box('black', 0, 0.45, d / 2 + 0.01, w - 0.15, 0.45, 0.02); for (const x of [-0.17, 0.17]) for (const z of [-0.15, 0.15]) o.cyl('black', x, h + 0.01, z, 0.1, 0.02); }
    else if (k === 'fridge') o.box('steel', -w / 2 + 0.1, 1.2, d / 2 + 0.03, 0.03, 0.35, 0.04).box('dark', 0, 0.75, d / 2 + 0.005, w, 0.015, 0.01);
    else front(k === 'dresser' ? 3 : k === 'nightstand' ? 2 : 1, 0.08, h - 0.05, ['wardrobe', 'counter', 'sink', 'cabinet', 'locker'].includes(k) ? 2 : 1, m);
    if (k === 'counter' || k === 'sink') o.box('wood', 0, h, 0, w + 0.02, 0.05, d + 0.03); if (k === 'sink') o.box('steel', 0, h + 0.015, 0, 0.5, 0.04, 0.4).cyl('steel', 0, h + 0.15, -0.2, 0.015, 0.28);
  }
}
/** Вертикальная лестница: две тетивы и перекладины */
function ladder(b: Build, x: number, z: number, y0: number, y1: number, alongX: boolean) {
  for (const s of [-0.24, 0.24]) b.box('steel', x + (alongX ? s : 0), (y0 + y1) / 2, z + (alongX ? 0 : s), 0.05, y1 - y0, 0.05);
  for (let y = y0 + 0.25; y < y1 - 0.1; y += 0.35) b.cyl('steel', x, y, z, 0.018, 0.48, alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]);
}
function make(b: Build) {
  for (const f of HOME_FURN) furn(b, f);
  // перегородки: штукатурка до потолка, плинтус, над проёмами — стена, по бокам — косяки
  for (const w of HOME_WALLS) { const x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2, W = Math.max(0.14, w.x1 - w.x0), D = Math.max(0.14, w.z1 - w.z0); b.box('homeLime', x, (w.y + w.h) / 2, z, W, w.h - w.y, D).box('wood', x, w.y + 0.1, z, W + (D > W ? 0.05 : 0), 0.14, D + (D > W ? 0 : 0.05)); }
  // внутри домов — штукатурка поверх уличной обшивки: стена одна на обе стороны (Surface.tsx), без неё комнаты выглядели двором
  for (const h of HOUSES) if (h.n !== 17) {
    const I = HOUSE_HALF - 0.2, m: Mat = h.n % 3 ? 'homeLime' : 'homeMint', door = h.door === 'n' ? -1 : 1, H = 3.2;
    for (const s of [-1, 1]) b.box(m, h.x + s * (I - 0.005), H / 2, h.z, 0.01, H, I * 2).box('wood', h.x + s * (I - 0.015), 0.1, h.z, 0.03, 0.16, I * 2);
    b.box(m, h.x, H / 2, h.z - door * (I - 0.005), I * 2, H, 0.01).box('wood', h.x, 0.1, h.z - door * (I - 0.015), I * 2, 0.16, 0.03);
    for (const s of [-1, 1]) b.box(m, h.x + s * (I + 1.04) / 2, H / 2, h.z + door * (I - 0.005), I - 1.04, H, 0.01).box('wood', h.x + s * (I + 1.04) / 2, 0.1, h.z + door * (I - 0.015), I - 1.04, 0.16, 0.03);
  }
  for (const d of DOORWAYS) {
    const top = d.y + 2.15, B = (m: Mat, a: number, y: number, w: number, h: number, t: number) => b.box(m, d.x + (d.X ? a : 0), y, d.z + (d.X ? 0 : a), d.X ? w : t, h, d.X ? t : w);
    B('homeLime', 0, (top + d.h) / 2, d.w, d.h - top, 0.14); B('wood', 0, top, d.w + 0.2, 0.1, 0.2); for (const s of [-1, 1]) B('wood', s * (d.w / 2 + 0.01), d.y + 1.07, 0.1, 2.14, 0.2);
  }
  // №17: полы, лестница с перилами, крыша, окна
  for (const s of [...H17_FLOOR2, ...H17_ATTIC]) slab(b, s);
  const { x, z, hx, hz, f2, f3, ridge, stair: S } = H17, st = (S.x1 - S.x0) / S.n, cz = z + (S.z0 + S.z1) / 2;
  for (let i = 0; i < S.n; i++) { const h = (i + 1) * f2 / S.n; b.box('wood', x + S.x0 + (i + 0.5) * st, h - 0.03, cz, st + 0.04, 0.06, S.z1 - S.z0).box('dark', x + S.x0 + i * st + 0.02, h - f2 / S.n / 2, cz, 0.03, f2 / S.n, S.z1 - S.z0); }
  for (let q = 0; q <= 8; q++) b.box('wood', x + S.x0 + (S.x1 - S.x0) * q / 8, f2 + 0.5, z + S.z0 - 0.1, 0.05, 1, 0.05);
  b.box('wood', x + (S.x0 + S.x1) / 2, f2 + 1, z + S.z0 - 0.1, S.x1 - S.x0, 0.07, 0.08).box('wood', x + S.x0 - 0.05, f2 + 1, cz, 0.08, 0.07, 1.4);
  const run = hz + 0.6, rise = ridge - f3, a = Math.atan2(rise, run);
  for (const s of [-1, 1]) {
    b.box('wood', x, f3 + rise / 2 + 0.1, z + s * run / 2, hx * 2 + 0.9, 0.1, Math.hypot(rise, run) + 0.05, [s * a, 0, 0]);
    for (let i = 0; i < 12; i++) { const h = rise * (i + 0.5) / 12; b.box('wood', x + s * hx, f3 + h, z, 0.14, rise / 12 + 0.01, 2 * run * (1 - (i + 0.5) / 12)); }
    for (const y of [1.75, 4.7]) for (const u of [-4, 4]) for (const o of [0.215, -0.215]) { const wz = z + s * (hz + o); if (s > 0 && u < 0 && o < 0) continue; b.box('cream', x + u, y, wz, 1.6, 1.35, 0.04).box('glass', x + u, y, wz + s * Math.sign(o) * 0.02, 1.4, 1.15, 0.03).box('cream', x + u, y, wz + s * Math.sign(o) * 0.04, 0.06, 1.15, 0.03); }
  }
  b.box('wood', x, 0.05, z - hz - 1, 3, 0.1, 1.7).box('wood', x, 2.75, z - hz - 1, 3, 0.08, 1.7);
  for (const s of [-1, 1]) b.box('wood', x + s * 1.35, 1.36, z - hz - 1.7, 0.1, 2.72, 0.1);
  ladder(b, x + 4.82, H17.ladder[1], f2, f3 + 0.9, false);
  // тайник Веры под скатом и башня: лестница, настил, перила, вентиль
  new Local(b, x - 5.4, f3, z + 1, Math.PI / 2).box('crateBox', 0, 0.2, 0, 0.7, 0.4, 0.45).box('burlap', 0.1, 0.44, 0, 0.5, 0.1, 0.4);
  const T = TOWER; b.box('wood', T.x, T.top - 0.08, T.z, T.half * 2, 0.15, T.half * 2); ladder(b, T.x, T.rung - 0.04, 0, T.top + 1, true);
  for (const y of [0.5, 1]) { for (const s of [-1, 1]) b.box('steel', T.x + s * T.half, T.top + y, T.z, 0.05, 0.05, T.half * 2).box('steel', T.x + s * 1.5, T.top + y, T.z + T.half, 2, 0.05, 0.05); b.box('steel', T.x, T.top + y, T.z - T.half, T.half * 2, 0.05, 0.05); }
  b.cyl('steel', T.x + 1.6, T.top / 2, T.z + 1.75, 0.07, T.top).torus('red', T.x + 1.6, 1.15, T.z + 1.9, 0.18, 0.025).box('cream', T.x - 1.4, T.top + 1, T.z, 0.2, 0.5, 0.4);
}
/** Один огонёк на все дома: горит в той лампе, что ближе к игроку */
const LAMPS = HOME_FURN.filter(f => f.k === 'lamp' || f.k === 'hang').map(f => [f.x, f.y + (f.k === 'lamp' ? 1.7 : f.y === H17.f3 ? 1.6 : 2.2), f.z, f.y] as const);
function Glow() {
  const l = useRef<THREE.PointLight>(null!), at = useRef<(typeof LAMPS)[number] | null>(null);
  useFrame((_, dt) => {
    const m = net.me; let best: (typeof LAMPS)[number] | null = null, bd = 7; for (const q of LAMPS) { const d = Math.hypot(m.x - q[0], m.z - q[2]) + (Math.abs(m.y - q[3]) > 2 ? 20 : 0); if (d < bd) { bd = d; best = q; } }
    const same = best === at.current, k = 1 - Math.exp(-dt * 8); l.current.intensity += ((same && best ? 9 : 0) - l.current.intensity) * k;
    if (!same && l.current.intensity < 0.4) { at.current = best; if (best) l.current.position.set(best[0], best[1], best[2]); }
  });
  return <pointLight ref={l} color="#ffc888" intensity={0} distance={9} decay={1.7} />;
}
// ——— гараж дома №17 ———
const G = GARAGE17, gx = (G.x0 + G.x1) / 2, gz = (G.z0 + G.z1) / 2;
function makeGarage(b: Build) {
  const wall = (x: number, z: number, w: number, d: number, inX: number, inZ: number) => { b.box('teal', x + (w < d ? inX * -0.06 : 0), G.h / 2, z + (w < d ? 0 : inZ * -0.06), w < d ? 0.12 : w, G.h, w < d ? d : 0.12).box('cream', x + (w < d ? inX * 0.06 : 0), G.h / 2, z + (w < d ? 0 : inZ * 0.06), w < d ? 0.12 : w, G.h, w < d ? d : 0.12); };
  const g0 = G.gate.x - G.gate.w / 2, g1 = G.gate.x + G.gate.w / 2;
  wall(G.x1, gz, 0.24, G.z1 - G.z0 + 0.24, -1, 0); wall(gx, G.z1, G.x1 - G.x0, 0.24, 0, -1); wall((G.x0 + g0) / 2, G.z0, g0 - G.x0, 0.24, 0, 1); wall((G.x1 + g1) / 2, G.z0, G.x1 - g1, 0.24, 0, 1);
  b.box('teal', G.gate.x, (G.gate.h + 3.5) / 2, G.z0 - 0.03, G.gate.w + 0.1, 3.5 - G.gate.h, 0.18).box('wood', gx, 3.54, G.z0 - 0.04, G.x1 - G.x0 + 0.5, 0.08, 0.3); for (const s of [g0, g1]) b.box('wood', s, G.gate.h / 2, G.z0 - 0.02, 0.14, G.gate.h, 0.34); b.box('wood', G.gate.x, G.gate.h + 0.05, G.z0 - 0.02, G.gate.w + 0.2, 0.12, 0.34);
  b.box('slab', gx, 0.02, gz, G.x1 - G.x0, 0.06, G.z1 - G.z0).box('slab', G.gate.x, 0.0, G.z0 - 1.2, G.gate.w + 0.6, 0.05, 2.4).box('dark', G.gate.x - 0.2, 0.052, 109.4, 0.9, 0.006, 1.3);   // пол, въезд, масляное пятно
  b.box('rust', gx, G.h + 0.08, gz, G.x1 - G.x0 + 0.5, 0.14, G.z1 - G.z0 + 0.5); for (let i = 0; i < 4; i++) b.box('wood', gx, G.h - 0.09, G.z0 + 1 + i * 1.6, G.x1 - G.x0, 0.18, 0.12);
  for (const s of [g0 + 0.1, g1 - 0.1]) b.box('steel', s, G.gate.h - 0.02, G.z0 + 1.5, 0.06, 0.06, 2.8);   // направляющие под потолком
  b.box('tech', G.gate.x, G.gate.h + 0.1, 108.1, 0.4, 0.24, 0.5).box('steel', G.gate.x, G.gate.h + 0.06, 106.6, 0.06, 0.05, 2.6);   // мотор
  for (const z of [107, 110]) b.box('dark', gx, G.h - 0.22, z, 1.3, 0.07, 0.16).box('lamp', gx, G.h - 0.27, z, 1.2, 0.04, 0.1);
  // стеллаж у задней стены, щит с инструментом, канистры, покрышки, календарь
  for (const y of [0.1, 0.75, 1.4, 1.88]) b.box('wood', 499, y, 111.7, 3.4, 0.05, 0.42); for (const x of [497.35, 499, 500.65]) b.box('steel', x, 0.95, 111.7, 0.05, 1.9, 0.42);
  for (let i = 0; i < 17; i++) { const r = Math.floor(i / 6), w = 0.22 + (i * 7 % 5) * 0.05, h = 0.16 + (i * 3 % 4) * 0.07; b.box((['red', 'crateBox', 'green', 'steel', 'copper', 'cream'] as Mat[])[i % 6], 497.65 + (i % 6) * 0.54, 0.14 + r * 0.65 + h / 2, 111.68, w, h, 0.28); }
  b.box('wood', 501.12, 1.6, 110, 0.04, 1, 1.5); for (let i = 0; i < 7; i++) b.box(i % 3 ? 'steel' : 'red', 501.08, 1.62 + (i % 2) * 0.1, 109.42 + i * 0.2, 0.03, 0.34 + (i % 3) * 0.1, 0.05).box('steel', 501.08, 1.82, 109.42 + i * 0.2, 0.03, 0.06, 0.13);
  for (let i = 0; i < 3; i++) b.torus('black', 500.9, 0.14 + i * 0.22, 111, 0.26, 0.1, [Math.PI / 2, 0, 0]); for (const z of [106, 106.4]) b.box('red', 501, 0.27, z, 0.2, 0.42, 0.32).cyl('red', 501, 0.52, z, 0.03, 0.1);
  b.box('cream', 497.02, 1.7, 110.6, 0.02, 0.6, 0.44).box('red', 497.035, 1.88, 110.6, 0.01, 0.22, 0.42);
  // кабель из дома к мотору и щиток с рубильником на кухне
  b.box('dark', 496.98, 2.5, 108.9, 0.03, 0.03, 1.6).box('dark', 498, 2.72, 108.1, 2, 0.03, 0.03); b.box('steel', 496.27, 1.45, 109.65, 0.1, 0.62, 0.44).box('hazard', 496.21, 1.12, 109.65, 0.02, 0.06, 0.44).box('dark', 496.28, 2.4, 109.65, 0.04, 1.3, 0.04).box('cream', 496.21, 1.68, 109.65, 0.02, 0.1, 0.36);
}
const SLATS = 5, SH = G.gate.h / SLATS;
const makeSlat = (b: Build) => { b.box('cream', 0, 0, 0, G.gate.w - 0.06, SH - 0.015, 0.07).box('wood', 0, SH / 2 - 0.05, -0.04, G.gate.w - 0.06, 0.05, 0.03); for (const x of [-1.2, -0.4, 0.4, 1.2]) b.box('teal', x, -0.02, -0.037, 0.66, SH - 0.2, 0.02); for (const x of [-1.6, 1.6]) b.box('steel', x, 0, 0.04, 0.08, 0.1, 0.05); };
const makeLever = (b: Build) => { b.box('steel', -0.12, 0.1, 0, 0.03, 0.26, 0.04).box('red', -0.13, 0.25, 0, 0.05, 0.1, 0.07); };
/** Ворота: пять секций уезжают вверх и под потолок */
function GarageGate() {
  const slats = useRef<(THREE.Group | null)[]>([]), lever = useRef<THREE.Group>(null!), k = useRef(-1);
  useFrame((_, dt) => {
    const want = WORLD.garage ? 1 : 0; if (k.current < 0) k.current = want; else if (k.current !== want) { if (want && k.current === 0) { at('clank', G.gate.x, G.z0, 0.9); at('steam', G.gate.x, G.z0, 0.4); } k.current = want > k.current ? Math.min(want, k.current + dt / 2.6) : Math.max(want, k.current - dt / 2.6); if (k.current === 1) at('metalHit', G.gate.x, G.z0, 0.7); }
    const e = k.current * k.current * (3 - 2 * k.current); slats.current.forEach((g, i) => { if (!g) return; const s = (i + 0.5) * SH + e * (G.gate.h + 0.05), over = Math.max(0, s - G.gate.h), bend = Math.min(1, over / SH); g.position.set(G.gate.x, Math.min(s, G.gate.h + 0.02), G.z0 + over); g.rotation.x = bend * Math.PI / 2; });
    lever.current.rotation.z = -0.5 + e * 2.2;
  });
  return <>{Array.from({ length: SLATS }, (_, i) => <group key={i} ref={g => { slats.current[i] = g; }}><Static make={makeSlat} /></group>)}<group ref={lever} position={[496.24, 1.4, 109.65]}><Static make={makeLever} /></group></>;
}
export const HillHomes = () => <><Static make={make} /><Static make={makeGarage} /><GarageGate /><Glow /></>;
