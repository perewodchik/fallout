// Форт «Арсенал-9», части сборки: стены с ходом поверху, бастионы, лестницы, коробка здания с окнами и полной крышей, мебель.
// Размеры — packages/shared/src/legends/arsenal.ts. Сами здания и двор собирает Fort.tsx
import * as THREE from 'three';
import { BASTION, BASTIONS, FORT_GATE_BAGS, GATE_BUTTRESSES, FORT_HEDGEHOGS, FORT_TEETH, RAMPARTS, buttressAlong, FORT, FORT_HUTS, FORT_PARAPETS, FORT_STAIRS, GATE_HOUSE, GATE_ROOM, terrainAt } from '@db/shared';
import type { Build, Mat, V3 } from './Vault';
import { makeApc, makeTruck } from './fortVehicles';

const H = Math.PI / 2, WH = FORT.wall, T = FORT.walk, { x0, x1, z0, z1, gate } = FORT, G = GATE_HOUSE;
export type Hut = Omit<(typeof FORT_HUTS)[number], 'door'> & { door: 'n' | 's' | 'w' | 'e' };
export const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Пролёт стены: тело, цоколь, контрфорсы, швы плит, бойницы, край настила */
function rampart(b: Build, ax: number, az: number, bx: number, bz: number, out: number) {
  const X = az === bz, len = Math.abs(X ? bx - ax : bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
  const B = (m: Mat, a: number, y: number, o: number, l: number, h: number, t: number, r?: number) => b.box(m, cx + (X ? a : o * out), y, cz + (X ? o * out : a), X ? l : t, h, X ? t : l, r ? (X ? [r * out, 0, 0] : [0, 0, -r * out]) : undefined);
  B('concrete', 0, WH / 2 - 0.05, 0, len, WH - 0.1, T); B('slab', 0, 0.45, 0, len, 0.9, T + 0.3); B('dark', 0, 0.94, 0, len, 0.08, T + 0.2); B('steel', 0, WH - 0.3, T / 2 + 0.03, len, 0.16, 0.08); B('slab', 0, WH - 0.04, 0, len, 0.08, T - 0.04);
  for (const a of buttressAlong(len)) {
    B('concrete', a, 1.7, T / 2 + 0.25, 0.9, 3.4, 0.5); B('concrete', a, 3.5, T / 2 + 0.1, 0.9, 0.6, 0.45, -0.7); B('rust', a + 2.5, 2.4, T / 2 + 0.006, 0.3, 3, 0.01);
    for (const k of [1.2, 3.8]) B('dark', a + k, 2.4, T / 2 + 0.005, 0.03, 3.1, 0.02); B('black', a + 2.5, 2.9, T / 2 + 0.01, 1.2, 0.18, 0.04); B('steel', a + 2.5, 3.04, T / 2 + 0.06, 1.4, 0.07, 0.14);
  }
  for (let a = -len / 2 + 1.5; a < len / 2 - 1; a += 3) B('yellow', a, WH + 0.006, -T / 2 + 0.2, 1.6, 0.008, 0.1);
}
/** Зубцы и колючая проволока по наружному краю */
function parapets(b: Build) {
  for (const p of FORT_PARAPETS) {
    const X = p.w > p.d, l = X ? p.w : p.d, y = p.y!; b.box('concrete', p.x, y + 0.55, p.z, p.w, 1.1, p.d).box('slab', p.x, y + 1.13, p.z, X ? l : 0.56, 0.08, X ? 0.56 : l);
    for (let a = -l / 2 + 0.8; a <= l / 2 - 0.7; a += 2.3) b.box('concrete', p.x + (X ? a : 0), y + 1.42, p.z + (X ? 0 : a), X ? 1.2 : 0.4, 0.56, X ? 0.4 : 1.2).box('steel', p.x + (X ? a : 0), y + 1.73, p.z + (X ? 0 : a), X ? 1.26 : 0.48, 0.06, X ? 0.48 : 1.26);
    for (let a = -l / 2 + 0.4; a < l / 2; a += 0.6) b.torus('steel', p.x + (X ? a : 0), y + 1.98, p.z + (X ? 0 : a), 0.23, 0.011, X ? [0, H, 0] : [0, 0, 0]);
    for (const k of [1.8, 2.15]) b.box('steel', p.x, y + k, p.z, X ? l : 0.014, 0.014, X ? 0.014 : l);
  }
}
export const searchlight = (b: Build, x: number, y: number, z: number, yaw: number) => {
  const s = Math.sin(yaw), c = Math.cos(yaw); b.cyl('dark', x, y + 0.35, z, 0.07, 0.7).box('steel', x, y + 0.72, z, 0.7, 0.06, 0.12, [0, yaw, 0]).cyl('dark', x, y + 0.98, z, 0.28, 0.42, [H, yaw, 0], 0.32, 20).cyl('lamp', x + s * 0.23, y + 0.98, z + c * 0.23, 0.28, 0.03, [H, yaw, 0], 0.28, 20).torus('steel', x + s * 0.24, y + 0.98, z + c * 0.24, 0.3, 0.02, [0, yaw, 0]);
};
export const bags = (b: Build, x: number, z: number, n: number, X: boolean, y = 0, rows = 4) => { for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) { const a = (i - (n - 1) / 2 + (r % 2) * 0.5) * 0.62; b.box('burlap', x + (X ? a : 0), y + 0.14 + r * 0.26, z + (X ? 0 : a), X ? 0.64 : 0.46, 0.27, X ? 0.46 : 0.64, [0, (hash(r, i + x) - 0.5) * 0.16, 0]); } };
/** Станковый пулемёт на треноге */
const gun = (b: Build, x: number, y: number, z: number, yaw: number) => {
  const s = Math.sin(yaw), c = Math.cos(yaw), P = (f: number, u: number): V3 => [x + s * f, y + u, z + c * f];
  for (const k of [0, 2.1, -2.1]) b.cyl('dark', x + Math.sin(yaw + k) * 0.25, y + 0.42, z + Math.cos(yaw + k) * 0.25, 0.025, 0.95, [-0.55, yaw + k, 0]);
  b.box('dark', ...P(0, 0.95), 0.16, 0.2, 0.7, [0, yaw, 0]).cyl('steel', ...P(0.75, 0.97), 0.03, 0.9, [H, yaw, 0]).cyl('dark', ...P(0.55, 0.97), 0.05, 0.4, [H, yaw, 0]).box('green', x + c * 0.2, y + 0.88, z - s * 0.2, 0.2, 0.26, 0.34, [0, yaw, 0]).box('steel', ...P(0.3, 1.05), 0.8, 0.5, 0.03, [0, yaw, 0]);
};
const ewe = (b: Build, x: number, z: number) => { for (const r of [[0.6, 0, 0.78], [-0.6, 0.9, 0.78], [0, 1.6, 0.78]] as V3[]) b.box('rust', x, terrainAt(x, z) + 0.6, z, 0.14, 1.9, 0.14, r); };

export function stairs(b: Build, s: (typeof FORT_STAIRS)[number]) {
  const X = s.axis === 'x', l = X ? s.x1 - s.x0 : s.z1 - s.z0, w = X ? s.z1 - s.z0 : s.x1 - s.x0, cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, rise = s.b - s.a, n = Math.round(Math.abs(rise) / 0.22), up = Math.sign(rise), solid = Math.max(s.a, s.b) > 4.1;
  for (let i = 0; i < n; i++) {
    const a = -l / 2 + (i + 0.5) / n * l, y = s.a + rise * (i + 0.5) / n, d = l / n, e = a - up * d / 2;
    b.box(solid ? 'concrete' : 'grate', cx + (X ? a : 0), solid ? y / 2 : y - 0.05, cz + (X ? 0 : a), X ? d : w, solid ? y : 0.08, X ? w : d).box('yellow', cx + (X ? e : 0), y + 0.003, cz + (X ? 0 : e), X ? 0.04 : w, 0.012, X ? w : 0.04);
  }
  const k = Math.atan2(rise, l), L = Math.hypot(rise, l), rot: V3 = X ? [0, 0, k] : [-k, 0, 0];
  for (const e of solid ? [X ? (cz < FORT.z ? 1 : -1) : cx < FORT.x ? 1 : -1] : [-1, 1]) {
    const o = e * (w / 2 - 0.05), P = (m: Mat, dy: number, t: number) => b.box(m, cx + (X ? 0 : o), (s.a + s.b) / 2 + dy, cz + (X ? o : 0), X ? L : t, t, X ? t : L, rot);
    P('steel', 1, 0.06); P('steel', 0.55, 0.04); if (!solid) P('dark', -0.1, 0.16); for (let i = 0; i <= 5; i++) { const a = -l / 2 + i / 5 * l; b.box('steel', cx + (X ? a : o), s.a + rise * i / 5 + 0.5, cz + (X ? o : a), 0.05, 1, 0.05); }
  }
}
export function makeWalls(b: Build) {
  for (const [ax, az, bx, bz, o] of RAMPARTS) rampart(b, ax, az, bx, bz, o); parapets(b);
  for (const [x, z] of BASTIONS) {
    const sx = Math.sign(x - FORT.x), sz = Math.sign(z - FORT.z), S = BASTION;
    b.box('concrete', x, WH / 2, z, S, WH, S).box('slab', x, 0.6, z, S + 0.4, 1.2, S + 0.4).box('dark', x, 1.24, z, S + 0.24, 0.1, S + 0.24).box('slab', x, WH + 0.01, z, S - 0.1, 0.06, S - 0.1).box('steel', x, WH - 0.3, z, S + 0.12, 0.2, S + 0.12);
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('steel', x + cx * (S / 2), WH / 2, z + cz * (S / 2), 0.3, WH, 0.3).box('steel', x + cx * (S / 2 - 0.3), WH + 1.5, z + cz * (S / 2 - 0.3), 0.16, 2.8, 0.16);
    b.box('steel', x, WH + 3, z, S + 0.5, 0.14, S + 0.5).box('rust', x, WH + 3.12, z, S + 0.2, 0.1, S + 0.2).cyl('green', x, WH + 3.5, z, S * 0.62, 0.7, [0, H / 2, 0], S * 0.22, 4).cyl('dark', x, WH + 4.6, z, 0.05, 1.6).box('lamp', x, WH + 2.84, z, 1.4, 0.06, 0.2); for (const k of [-0.25, 0.25]) b.box('dark', x + k * S, WH + 2.86, z, 0.14, 0.2, S);
    searchlight(b, x + sx * 2.4, WH, z + sz * 2.4, Math.atan2(sx, sz)); gun(b, x + sx * 2.7, WH, z - sz, sx > 0 ? H : -H); bags(b, x - sx * 1.8, z + sz * 2.8, 4, true, WH, 3); b.box('green', x - sx * 2.6, WH + 0.25, z - sz * 2.7, 0.9, 0.5, 0.5);
  }
  for (const s of FORT_STAIRS) if (Math.max(s.a, s.b) > 4.1) stairs(b, s);
  // надвратная башня: два сплошных основания, комната с бойницами, створки, герса, прожекторы
  for (const s of [-1, 1]) {
    const z = gate.z + s * 7; b.box('concrete', G.x, WH / 2, z, G.w, WH, 6).box('slab', G.x, 0.6, z, G.w + 0.4, 1.2, 6.2).box('dark', G.x, 1.24, z, G.w + 0.24, 0.1, 6.1);
    for (const e of [-1, 1]) b.box('steel', G.x + e * G.w / 2, WH / 2 + 0.3, z - s * 2.95, 0.34, WH + 0.6, 0.34).box('hazard', G.x + e * (G.w / 2 + 0.02), 1.9, z - s * 2.6, 0.04, 2.6, 0.5);
    b.box('steel', G.x - 6.2, 2, gate.z + s * 3.86, 4, 3.9, 0.22).box('hazard', G.x - 6.2, 1, gate.z + s * 3.74, 3.9, 0.4, 0.02); for (const y of [0.5, 2, 3.5]) b.box('dark', G.x - 6.2, y, gate.z + s * 3.71, 4, 0.18, 0.1); for (const k of [-1.9, 0, 1.9]) b.box('dark', G.x - 6.2 + k, 2, gate.z + s * 3.72, 0.16, 3.9, 0.1);
  }
  for (const [x, z] of GATE_BUTTRESSES) b.box('concrete', x, WH / 2 - 0.2, z, 0.5, WH - 0.4, 1);   // контрфорсы башен: место и коробка — arsenal.ts
  b.box('concrete', G.x, WH - 0.25, gate.z, G.w, 0.5, 8).box('steel', G.x + G.w / 2 + 0.05, WH - 0.1, gate.z, 0.2, 0.9, 8.4).box('slab', G.x, WH + 0.01, gate.z, G.w - 0.4, 0.04, 19.6); for (let i = 0; i < 4; i++) b.box('dark', G.x - 2.4 + i * 1.6, WH - 0.6, gate.z, 0.24, 0.22, 8); for (const k of [-2, 2]) b.box('lamp', G.x, WH - 0.55, gate.z + k, 3, 0.06, 0.2);
  for (const r of GATE_ROOM) b.box('concrete', r.x, (r.y! + r.h) / 2, r.z, r.w, r.h - r.y!, r.d);
  for (const e of [-1, 1]) { const x = G.x + e * (G.w / 2 - 0.2); b.box('steel', x, WH + 1.24, gate.z, 0.5, 0.08, 20).box('steel', x, WH + 2.18, gate.z, 0.5, 0.08, 20); for (let i = 0; i <= 8; i++) b.box('concrete', x, WH + 1.7, G.z0 + 0.2 + i * 2.45, 0.4, 1, 0.5); }
  b.box('concrete', G.x, G.top + 0.15, gate.z, G.w + 0.8, 0.3, 20.8).box('steel', G.x, G.top + 0.36, gate.z, G.w + 0.4, 0.12, 20.4); for (const z of [G.z0 + 1, G.z1 - 1]) { searchlight(b, G.x + 2.8, G.top + 0.4, z, H); b.cyl('steel', G.x - 2.5, G.top + 2.4, z, 0.04, 4); } b.cyl('steel', G.x - 1, G.top + 1.2, gate.z, 0.7, 0.1, [0, 0, 1.1], 0.5, 20).cyl('dark', G.x - 1, G.top + 0.8, gate.z, 0.08, 0.8);
  for (const z of [gate.z - 5.4, gate.z + 5.4]) gun(b, G.x + 2.5, WH, z, H);
  b.box('wood', G.x - 2.8, WH + 0.78, gate.z - 6, 1, 0.07, 2).box('steel', G.x - 2.8, WH + 0.4, gate.z - 6, 0.8, 0.76, 1.8).box('green', G.x - 2.8, WH + 1, gate.z - 6.5, 0.5, 0.36, 0.6).box('amber', G.x - 2.53, WH + 1.04, gate.z - 6.5, 0.02, 0.1, 0.4);
  b.cyl('rust', G.x + 2.2, WH + 0.7, gate.z, 0.36, 2.4, [H, 0, 0], 0.36, 18).torus('steel', G.x + 2.2, WH + 0.7, gate.z + 1.5, 0.5, 0.04); for (const k of [-1.4, 1.4]) b.box('dark', G.x + 2.2, WH + 0.5, gate.z + k, 0.5, 1, 0.2); for (const z of [-5, 0, 5]) b.box('lamp', G.x, G.top - 0.1, gate.z + z, 0.2, 0.06, 1.6);
  for (let i = 0; i < 13; i++) b.box('steel', G.x + 3.6, WH - 0.75, gate.z - 3.7 + i * 0.62, 0.1, 0.8, 0.1); b.box('steel', G.x + 3.6, WH - 0.6, gate.z, 0.12, 0.1, 7.8);
  // подъезд: бетонные зубы, ежи, мешки с пулемётами внутри ворот
  for (const [x, z] of FORT_TEETH) { const y = terrainAt(x, z); b.cyl('concrete', x, y + 0.55, z, 0.76, 1.5, [0, H / 2, 0], 0.3, 4).box('slab', x, y + 0.03, z, 1.5, 0.3, 1.5).torus('rust', x, y + 1.32, z, 0.09, 0.02, [0, x, 0], Math.PI); } for (const [x, z] of FORT_HEDGEHOGS) ewe(b, x, z);
  for (const [x, z] of FORT_GATE_BAGS) { bags(b, x, z, 5, false); gun(b, x - 1, 0, z, H); }
  // плац, флагшток, водяной бак с генератором, ящики, техника
  for (let x = 485; x < 526; x += 4) for (let z = 625; z < 670; z += 4) b.box('slab', x + 2, 0.012, z + 2, 3.95, 0.024, 3.95); b.box('yellow', 504, 0.03, 636, 42, 0.01, 0.16); for (const z of [631.4, 640.6]) b.box('cream', 504, 0.03, z, 42, 0.01, 0.1);
  b.box('concrete', 505, 0.3, 642, 2.6, 0.6, 2.6).box('slab', 505, 0.62, 642, 2.2, 0.08, 2.2).cyl('steel', 505, 6, 642, 0.07, 10.8).sphere('copper', 505, 11.5, 642, 0.15);
  b.cyl('green', 523.6, 3.6, 615, 1.7, 2.6, undefined, 1.7, 28).cyl('steel', 523.6, 5, 615, 1.75, 0.2, undefined, 0.5, 28); for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('steel', 523.6 + a * 1.3, 1.15, 615 + c * 1.3, 0.16, 2.3, 0.16); for (const y of [2.5, 3.6, 4.7]) b.torus('dark', 523.6, y, 615, 1.71, 0.03, [H, 0, 0]);
  b.box('steel', 523.6, 2.3, 615, 3.2, 0.14, 3.2).cyl('copper', 523.6, 1.1, 615, 0.12, 2.2).box('green', 523.6, 0.7, 615, 1.6, 1.1, 1.2).box('black', 523.6, 0.8, 615.62, 1.2, 0.5, 0.03);
  for (const [x, z] of [[487.6, 669.4], [489, 669.8], [488.2, 671.2], [498.8, 626.4], [523.6, 620.4]]) { b.box('green', x, 0.5, z, 1.2, 1, 1.2); for (const y of [0.06, 0.94]) b.box('steel', x, y, z, 1.26, 0.1, 1.26); for (const s of [-1, 1]) b.box('steel', x + s * 0.3, 0.5, z, 0.08, 0.9, 1.24); }
  makeApc(b, 517, 659.5, H); makeTruck(b, 474, 658.4, H);
}
/** Здание: стены с проёмом и окнами, цоколь, карниз, полная крыша на балках, парапет, пол и потолок внутри */
export function house(b: Build, h: Hut, o: { mat: Mat; inner: Mat; floor: Mat; win?: number; winY?: number; dh?: number; /** наличник двери */ trim?: Mat; /** глухие стены без окон: 'n', 'ns'… (за хранилищем окно не нужно) */ blind?: string; /** двускатная крыша из гофролиста вместо плоской с парапетом */ gable?: Mat }) {
  const hx0 = h.x - h.w / 2, hx1 = h.x + h.w / 2, hz0 = h.z - h.d / 2, hz1 = h.z + h.d / 2, dw = h.dw, dh = o.dh ?? 2.6, wy = o.winY ?? 2, t = 0.36;
  for (const s of ['n', 's', 'w', 'e'] as const) {
    const X = s === 'n' || s === 's', at = s === 'n' ? hz0 : s === 's' ? hz1 : s === 'w' ? hx0 : hx1, l = (X ? h.w : h.d) + t, c0 = X ? h.x : h.z, e = s === 'n' || s === 'w' ? -1 : 1, door = h.door === s;
    const P = (m: Mat, a: number, y: number, off: number, w: number, hh: number, d: number) => b.box(m, X ? c0 + a : at + off * e, y, X ? at + off * e : c0 + a, X ? w : d, hh, X ? d : w);
    const holes: [number, number, number, number][] = []; if (door) holes.push([-dw / 2, dw / 2, 0, dh]);
    if (o.win && !o.blind?.includes(s)) { const n = Math.max(1, Math.round(l / o.win)); for (let i = 0; i < n; i++) { const a = -l / 2 + (i + 0.5) * l / n; if (!door || wy - 0.6 > dh || Math.abs(a) > dw / 2 + 1.1) holes.push([a - 0.75, a + 0.75, wy - 0.5, wy + 0.5]); } }
    // стена собрана столбцами между краями проёмов: окно может стоять и над дверью
    const put = (a0: number, a1: number, y0: number, y1: number) => { if (a1 - a0 < 0.02 || y1 - y0 < 0.02) return; P(o.mat, (a0 + a1) / 2, (y0 + y1) / 2, t / 4, a1 - a0, y1 - y0, t / 2); P(o.inner, (a0 + a1) / 2, (y0 + y1) / 2, -t / 4, a1 - a0, y1 - y0, t / 2); };
    const cuts = [...new Set([-l / 2, l / 2, ...holes.flatMap(q => [q[0], q[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < cuts.length; i++) { const p = cuts[i - 1], q = cuts[i], m = (p + q) / 2; let y = 0; for (const c of holes.filter(c => c[0] < m && m < c[1]).sort((u, v) => u[2] - v[2])) { put(p, q, y, c[2]); y = c[3]; } put(p, q, y, h.h); }
    for (const [p, q, y0, y1] of holes) if (y0) {
      const m = (p + q) / 2; P('glass', m, wy, 0, q - p, 1, 0.03); for (let i = 0; i < 4; i++) P('dark', p + (i + 0.5) * (q - p) / 4, wy, 0.1, 0.035, 1, 0.035); P('steelRound', m, y0 - 0.04, 0.08, q - p + 0.2, 0.08, 0.5); P('steelRound', m, y1 + 0.04, 0.08, q - p + 0.2, 0.08, 0.5);   // отлив и перемычка — гладкий лист: рифлёнка только под ноги
    } else { for (const k of [-1, 1]) P(o.trim ?? 'hazard', k * (dw / 2 + 0.1), dh / 2, 0, 0.2, dh, 0.5); P('steelRound', 0, dh + 0.12, 0, dw + 0.4, 0.24, 0.54); P('lamp', 0, dh + 0.46, 0.28, Math.min(2, dw * 0.5), 0.1, 0.1); P('steelRound', 0, dh + 0.6, 0.6, dw + 1, 0.08, 1.2); }
    const strip = (m: Mat, y: number, off: number, hh: number, d: number) => { if (!door) return P(m, 0, y, off, l, hh, d); const w = l / 2 - dw / 2 - 0.2; for (const k of [-1, 1]) P(m, k * (dw / 2 + 0.2 + w / 2), y, off, w, hh, d); };
    strip('slab', 0.35, t / 2 + 0.04, 0.7, 0.1); strip('dark', 0.74, t / 2 + 0.05, 0.08, 0.08); strip('dark', 0.1, -t / 2 - 0.015, 0.2, 0.03); P('steelRound', 0, h.h - 0.2, t / 2 + 0.05, l, 0.22, 0.12);
    const n = Math.max(1, Math.round(l / 6)); for (let i = 0; i <= n; i++) { const q = -l / 2 + 0.2 + i * (l - 0.4) / n; if ((!door || Math.abs(q) > dw / 2 + 0.5) && !holes.some(c => c[2] && q + 0.25 > c[0] && q - 0.25 < c[1])) P('concrete', q, h.h / 2, t / 2 + 0.1, 0.5, h.h, 0.22); }
  }
  b.box(o.floor, h.x, 0.03, h.z, h.w - 0.3, 0.06, h.d - 0.3).box('ceil', h.x, h.h + 0.02, h.z, h.w, 0.04, h.d).box('concrete', h.x, h.h + 0.2, h.z, h.w + 1, 0.32, h.d + 1).box('dark', h.x, h.h + 0.38, h.z, h.w + 0.5, 0.06, h.d + 0.5);
  const along = h.w >= h.d, n = Math.round((along ? h.w : h.d) / 4); for (let i = 1; i < n; i++) { const a = -0.5 + i / n; b.box('steelRound', h.x + (along ? a * h.w : 0), h.h - 0.14, h.z + (along ? 0 : a * h.d), along ? 0.18 : h.w - 0.3, 0.28, along ? h.d - 0.3 : 0.18); }
  if (o.gable) { gable(b, h, o.gable, o.mat); return; }
  for (const s of [-1, 1]) b.box('concrete', h.x + s * (h.w / 2 + 0.35), h.h + 0.56, h.z, 0.2, 0.5, h.d + 0.9).box('concrete', h.x, h.h + 0.56, h.z + s * (h.d / 2 + 0.35), h.w + 0.9, 0.5, 0.2);
  b.box('tech', h.x - h.w * 0.4, h.h + 0.85, h.z + h.d * 0.36, 1.6, 0.9, 1.2).cyl('dark', h.x - h.w * 0.4, h.h + 1.32, h.z + h.d * 0.36, 0.4, 0.06).cyl('steel', h.x + h.w * 0.42, h.h + 1.1, h.z - h.d * 0.36, 0.16, 1.4).cyl('steel', h.x + h.w * 0.42, h.h + 1.85, h.z - h.d * 0.36, 0.26, 0.12);
}
/** Гофролист лицом вверх: волна поперёк длины len (рёбра бегут вдоль ширины w, то есть вниз по скату). UV — в метрах */
export function corrugated(len: number, w: number, amp = 0.035) {
  const n = Math.max(2, Math.round(len / 0.06)), g = new THREE.PlaneGeometry(len, w, n, 1); g.rotateX(-H);
  const p = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { p.setY(i, Math.sin(p.getX(i) / 0.18 * Math.PI) * amp); uv.setXY(i, p.getX(i), p.getZ(i)); }
  g.computeVertexNormals(); return g;
}
/** Двускатная крыша над коробкой дома: конёк вдоль длинной стороны, свес 0.5 м, фронтоны в цвет стен, конёк, водостоки и трубы */
function gable(b: Build, h: Hut, roof: Mat, wall: Mat) {
  const along = h.w >= h.d, L = (along ? h.w : h.d) + 0.9, half = (along ? h.d : h.w) / 2 + 0.55, a = 0.32, rise = half * Math.tan(a), y0 = h.h + 0.38, slope = half / Math.cos(a);
  const place = (g: THREE.BufferGeometry) => { if (!along) g.rotateY(H); return g; };
  for (const s of [-1, 1]) {
    // скат: s = +1 — к +z (или к +x, если конёк вдоль z)
    const g = corrugated(L, slope); g.rotateX(s * a); g.translate(0, y0 + rise / 2, s * half / 2); b.add(roof, place(g), [h.x, 0, h.z]);
    const u = new THREE.BoxGeometry(L, 0.05, slope); u.rotateX(s * a); u.translate(0, y0 + rise / 2 - 0.06, s * half / 2); b.add('dark', place(u), [h.x, 0, h.z]);
    // водосток по краю ската и труба на углу
    const gz = s * (half + 0.05), gy = y0 - 0.05; b.add('steel', place(new THREE.BoxGeometry(L, 0.12, 0.14).translate(0, gy, gz)), [h.x, 0, h.z]);
    const px = (L / 2 - 0.4) * (s > 0 ? 1 : -1), pz = s * ((along ? h.d : h.w) / 2 + 0.22); b.add('steel', place(new THREE.CylinderGeometry(0.06, 0.06, h.h + 0.3, 8).translate(px, (h.h + 0.3) / 2, pz)), [h.x, 0, h.z]);
  }
  b.add('steel', place(new THREE.BoxGeometry(L + 0.1, 0.14, 0.36).translate(0, y0 + rise + 0.02, 0)), [h.x, 0, h.z]);
  // фронтоны: треугольник под скатами, на нём слуховое окно
  const sh = new THREE.Shape([new THREE.Vector2(-half + 0.42, 0), new THREE.Vector2(half - 0.42, 0), new THREE.Vector2(0, (half - 0.42) * Math.tan(a))]);
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }); g.translate(0, 0, -0.15); g.rotateY(H); g.translate(s * ((along ? h.w : h.d) / 2), y0 - 0.01, 0);
    const uv = g.attributes.uv as THREE.BufferAttribute, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i), p.getY(i));
    b.add(wall, place(g), [h.x, 0, h.z]);
    b.add('dark', place(new THREE.BoxGeometry(0.05, 0.5, 0.8).translate(s * ((along ? h.w : h.d) / 2 + 0.16), y0 + rise * 0.35, 0)), [h.x, 0, h.z]);
    for (let i = 0; i < 4; i++) b.add('steel', place(new THREE.BoxGeometry(0.06, 0.04, 0.8).translate(s * ((along ? h.w : h.d) / 2 + 0.19), y0 + rise * 0.35 - 0.18 + i * 0.12, 0)), [h.x, 0, h.z]);
  }
}
export const GOODS: Mat[] = ['green', 'crateBox', 'rust', 'teal', 'copper', 'cream', 'red', 'steel'];
/** Стеллаж с железом: X — вдоль оси x */
export function shelf(b: Build, x: number, y: number, z: number, l: number, X: boolean, rows = 4, h = 2.2) {
  const B = (m: Mat, a: number, yy: number, w: number, hh: number, d: number, c = 0) => b.box(m, x + (X ? a : c), y + yy, z + (X ? c : a), X ? w : d, hh, X ? d : w), n = Math.max(1, Math.round(l / 2));
  for (let i = 0; i <= n; i++) for (const c of [-0.32, 0.32]) B('steel', -l / 2 + i * l / n, h / 2, 0.06, h, 0.06, c);
  for (let r = 0; r < rows; r++) { const yy = 0.12 + r * h / rows; B('steel', 0, yy, l, 0.04, 0.72); for (let a = -l / 2 + 0.35; a < l / 2 - 0.2; a += 0.62) { const k = hash(a + x, r + z); if (k < 0.16) continue; const hh = 0.16 + k * 0.22; B(GOODS[Math.floor(hash(r + a, x) * 8)], a, yy + 0.02 + hh / 2, 0.3 + k * 0.22, hh, 0.36 + k * 0.16); } }
}
export const table = (b: Build, x: number, z: number, w: number, d: number, h = 0.8, y = 0) => { b.box('wood', x, y + h - 0.04, z, w, 0.08, d); for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('dark', x + a * (w / 2 - 0.1), y + h / 2 - 0.04, z + c * (d / 2 - 0.1), 0.07, h - 0.08, 0.07); };
export const bench = (b: Build, x: number, z: number, w: number, y = 0) => { b.box('wood', x, y + 0.45, z, w, 0.06, 0.34); for (const s of [-1, 1]) b.box('dark', x + s * (w / 2 - 0.15), y + 0.21, z, 0.06, 0.42, 0.3); };
export const bunk = (b: Build, x: number, z: number, head: number) => {
  for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('steel', x + a * 0.47, 0.88, z + c * 1.02, 0.06, 1.76, 0.06);
  for (const y of [0.42, 1.36]) b.box('steel', x, y, z, 1, 0.06, 2.08).box('green', x, y + 0.11, z, 0.92, 0.16, 1.95).box('cream', x, y + 0.23, z + head * 0.76, 0.62, 0.1, 0.36).box('burlap', x, y + 0.2, z - head * 0.5, 0.94, 0.05, 0.8);
  b.box('steel', x + 0.48, 0.9, z - head * 0.6, 0.03, 1.1, 0.03).box('crateBox', x, 0.18, z - head * 0.6, 0.7, 0.32, 0.5);
};
export const domeGeo = (r: number, k: number) => { const g = new THREE.SphereGeometry(r, 40, 14, 0, Math.PI * 2, 0, H); g.scale(1, k, 1); return g; };
export const ribGeo = (r: number, k: number) => { const g = new THREE.TorusGeometry(r, 0.1, 6, 22, H); g.scale(1, k, 1); return g; };
