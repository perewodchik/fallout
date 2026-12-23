// Убежище 12 «Опекун» (уровень 12, x 4000–4216): вид. Помещения, мебель, точки E и люди — packages/shared/src/vaults/v12.ts, механики — legends/M13.ts на сервере.
// Лицо — слишком чисто: свежая краска, нарисованное небо, ни пылинки. Изнанка за фасадами — бетон, трубы и стойки с запасными жителями.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BEDS12, DOORS12, GATES12, NPCS, ROOMS12, SPARES12, TAGS12, TREES12, V12, V12_BOXES, V12_DWELLERS, VAULT_ENTRANCES, ceil12, levelAt, setV12, type Box, type Npc, type Room12 } from '@db/shared';
import { net } from './net';
import { Build, MP, Poster, Static, Stencil, tube, type Mat, type V3 } from './Vault';
import { PAL } from './style/palette';
import { basicMat, stdMat } from './style/materials';
import { pbr } from './pbr';
import { on } from './Points';
import { pic } from './Vault163';
import { Inst, SNpc, type P } from './Surface';
import { VaultSign } from './VaultSign';
import { parkTree } from './PlateauPark';
import { lampOf } from './lights';
import { EarthBank } from './VaultsExtra';

const noRay = () => {}, H = Math.PI / 2, PI = Math.PI, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
const flag = (k: string) => !!net.quest.flags[k], S = V12.street, DOOR = 2.5, SKY0 = 6.2;

// ——— отделка: у каждого помещения свои стены, пол и потолок; стена между ними одна и общая ———
interface Look { up: Mat; low: Mat; dado: number; floor: Mat; ceil: Mat }
const K = (up: Mat, low: Mat, dado: number, floor: Mat, ceil: Mat = 'limeNew'): Look => ({ up, low, dado, floor, ceil });
const LAB = K('white', 'mintNew', 1.2, 'kafel', 'white'), RAW = K('concrete', 'concrete', 0.4, 'concrete', 'concrete');
const LOOKS: Record<string, Look> = {
  lock: K('white', 'mintNew', 1.4, 'kafel', 'white'), recept: K('limeNew', 'mintNew', 1.2, 'marble'), linen: K('white', 'white', 0.4, 'kafel', 'white'), back: RAW,
  repin: K('homeLime', 'mintNew', 1, 'woodNew'), shop: K('limeNew', 'roofBNew', 1, 'checker'), school: K('limeNew', 'homeMint', 1.2, 'marble'), flat: RAW, lift: K('white', 'mintNew', 1.2, 'kafel', 'white'),
  bar: K('homeLime', 'teal', 1.1, 'checker'), clinic: K('white', 'mintNew', 1.6, 'kafel', 'white'), piano: K('homeLime', 'wine', 1, 'woodNew'), post: K('limeNew', 'roofBNew', 1.2, 'marble'),
  lift2: LAB, lab: LAB, exam: K('white', 'white', 0.3, 'white', 'white'), model: K('white', 'white', 0.4, 'kafel', 'white'), arch: K('white', 'navy', 1, 'kafel', 'white'), zero: K('white', 'wine', 1, 'kafel', 'white'), atelier: K('kafel', 'kafel', 1, 'kafel', 'white'), staff: K('homeLime', 'mintNew', 1, 'checker'),
  hall3: K('white', 'homeMint', 1.2, 'kafel', 'white'), vera: K('white', 'white', 0.3, 'white', 'white'), shed: K('homeLime', 'homeMint', 1.2, 'woodNew', 'white'), garden: K('white', 'homeMint', 1.4, 'concrete', 'white'),
};
const LINERS = new Set(ROOMS12.filter(r => r.id !== 'street').map(r => r.id));
const topOf = (w: Box) => { const X = w.w >= w.d, L = X ? w.w : w.d, n = Math.max(1, Math.round(L)); let h = 0; for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * (L - 0.7); for (const s of [-0.7, 0.7]) { const x = w.x + (X ? a : s), z = w.z + (X ? s : a), r = ROOMS12.find(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1); if (r) h = Math.max(h, r.id === 'street' ? SKY0 + 0.3 : r.h); } } return h || 4; };
/** Накладка стены со стороны комнаты: верх, крашеный низ, плинтус и карниз */
function liner(b: Build, r: Room12, side: 'n' | 's' | 'w' | 'e', a0: number, a1: number, y0 = 0) {
  const l = LOOKS[r.id], X = side === 'n' || side === 's', at = side === 'n' ? r.z0 + 0.25 : side === 's' ? r.z1 - 0.25 : side === 'w' ? r.x0 + 0.25 : r.x1 - 0.25, inn = side === 'n' || side === 'w' ? 1 : -1, len = a1 - a0, mid = (a0 + a1) / 2; if (len < 0.05) return;
  const put = (m: Mat, y: number, h: number, t: number) => b.box(m, X ? mid : at + inn * t / 2, y, X ? at + inn * t / 2 : mid, X ? len : t, h, X ? t : len);
  if (y0 < l.dado) { put(l.low, l.dado / 2, l.dado, 0.05); put(l.up, (l.dado + r.h) / 2, r.h - l.dado, 0.035); if (l !== RAW) { put('white', l.dado + 0.03, 0.06, 0.07); put('white', 0.07, 0.14, 0.075); } } else put(l.up, (y0 + r.h) / 2, r.h - y0, 0.035);
  if (l !== RAW) put('white', r.h - 0.07, 0.14, 0.09);
}
function shell(b: Build) {
  for (const w of V12_BOXES) if (w.kind === 'wall') { const h = topOf(w); b.box('concrete', w.x, h / 2, w.z, w.w - (w.w > w.d ? 0 : 0.06), h, w.d - (w.d >= w.w ? 0 : 0.06)); }
  for (const r of ROOMS12) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, l = LOOKS[r.id];
    if (LINERS.has(r.id)) for (const side of ['n', 's', 'w', 'e'] as const) {
      const X = side === 'n' || side === 's', at = side === 'n' ? r.z0 : side === 's' ? r.z1 : side === 'w' ? r.x0 : r.x1, lo = (X ? r.x0 : r.z0) + 0.25, hi = (X ? r.x1 : r.z1) - 0.25; let from = lo;
      for (const [c, g] of [...DOORS12.filter(d => d[3] === (X ? 'x' : 'z') && (X ? d[1] : d[0]) === at).map(d => [X ? d[0] : d[1], d[2]]).filter(([c]) => c > lo && c < hi).sort((p, q) => p[0] - q[0]), [hi, 0]]) { liner(b, r, side, from, c - g / 2); if (g) liner(b, r, side, c - g / 2, c + g / 2, DOOR + 0.2); from = c + g / 2; }
    }
    if (l) { b.box(l.floor, cx, -0.05, cz, r.x1 - r.x0, 0.1, r.z1 - r.z0, undefined, l.floor === 'white' ? 4 : 1.4); if (r.id !== 'garden') b.box(l.ceil, cx, r.h + 0.08, cz, r.x1 - r.x0, 0.16, r.z1 - r.z0, undefined, 3); }
    if (l && !['vera', 'garden', 'flat', 'back'].includes(r.id)) { const n = Math.max(1, Math.round((r.x1 - r.x0) / 5)), m = Math.max(1, Math.round((r.z1 - r.z0) / 5)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) tube(b, r.x0 + (i + 0.5) * (r.x1 - r.x0) / n, r.h, r.z0 + (j + 0.5) * (r.z1 - r.z0) / m, 1.4, r.x1 - r.x0 >= r.z1 - r.z0, r.x0 > 4115 ? 'cold' : 'lamp'); }
  }
  for (const [x, z, w, a] of DOORS12) {   // проём: перемычка, белая скруглённая рама, порог
    const X = a === 'x', h = topOf({ x, z, w: X ? w : 0.5, d: X ? 0.5 : w, h: 1 } as Box), B = (m: Mat, k: number, y: number, l: number, hh: number, d: number) => b.box(m, x + (X ? k : 0), y, z + (X ? 0 : k), X ? l : d, hh, X ? d : l), raw = z < -21.9 && x < 4100, m: Mat = raw ? 'rust' : 'white';
    if (h > DOOR + 0.2) B('concrete', 0, (h + DOOR + 0.2) / 2, w, h - DOOR - 0.2, 0.44);
    for (const k of [-1, 1]) B(m, k * (w / 2 - 0.05), DOOR / 2, 0.16, DOOR, 0.68); B(m, 0, DOOR + 0.08, w + 0.24, 0.24, 0.68); B(raw ? 'rust' : 'steelRound', 0, 0.01, w - 0.1, 0.03, 0.6);
  }
}

// ——— мебель ———
function furniture(b: Build, f: Box) {
  const { x, z, w, d, h } = f, X = w >= d, k = f.kind as string, put = (m: Mat, y: number, hh: number, o = 0) => b.box(m, x, y, z, w + o, hh, d + o);
  const doors = (m: Mat, n: number, face: number) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n - 0.5; b.box(m, x + (X ? a * w : face * (w / 2 + 0.012)), h / 2, z + (X ? face * (d / 2 + 0.012) : a * d), X ? w / n - 0.05 : 0.025, h - 0.2, X ? 0.025 : d / n - 0.05); b.cyl('gold', x + (X ? (a + 0.36 / n) * w : face * (w / 2 + 0.05)), h * 0.52, z + (X ? face * (d / 2 + 0.05) : (a + 0.36 / n) * d), 0.018, 0.2); } };
  const legs = (m: Mat, top: number) => { for (const a of [-1, 1]) for (const c of [-1, 1]) b.cyl(m, x + a * (w / 2 - 0.09), top / 2, z + c * (d / 2 - 0.09), 0.025, top, undefined, 0.035, 10); };
  switch (k) {
    case 'frame': for (const s of [-1, 1]) b.box('white', x + s * (w / 2 - 0.1), h / 2, z, 0.2, h, d); put('white', h + 0.06, 0.16); b.box('mintNew', x, h / 2, z + Math.sign(z) * 0.4, w - 0.4, h - 0.2, 0.08); for (let i = 0; i < 6; i++) b.cyl('cold', x - w / 2 + 0.24, 0.4 + i * 0.36, z, 0.03, d * 0.7, [H, 0, 0]); break;
    case 'locker': put('mintNew', h / 2, h); put('white', h, 0.06, 0.05); doors('mintNew', Math.max(1, Math.round((X ? w : d) / 0.6)), X ? (z > 0 ? -1 : 1) : (x > (ROOMS12.find(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)!.x0 + ROOMS12.find(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)!.x1) / 2 ? -1 : 1)); break;
    case 'counter': {
      const face = z < 0 ? 1 : -1, hot = x < 4030 ? 'mintNew' : z < 0 ? 'red' : x < 4050 ? 'teal' : 'roofBNew'; b.box(hot as Mat, x, h / 2, z, w, h - 0.08, d - 0.1); b.box('white', x, h - 0.02, z, w + 0.1, 0.07, d + 0.1); b.box('steelRound', x, 0.1, z + face * (d / 2 - 0.02), w, 0.18, 0.03); for (let i = 1; i < w * 1.4; i++) b.box('white', x - w / 2 + i / 1.4, h / 2, z + face * (d / 2 - 0.03), 0.04, h - 0.3, 0.03);
      if (x === 4040) for (let i = 0; i < 9; i++) b.cyl('glass', x - 3.6 + i * 0.9, h + 0.09, z - 0.15, 0.04, 0.14, undefined, 0.05); if (x === 4040) for (let i = 0; i < 6; i++) { const sx = x - 3.4 + i * 1.36; b.cyl('steelRound', sx, 0.35, z - 0.85, 0.03, 0.7); b.cyl('steelRound', sx, 0.02, z - 0.85, 0.2, 0.04); b.cyl('red', sx, 0.72, z - 0.85, 0.2, 0.09); }
      if (x === 4080 && z > 0) { for (let i = 0; i < 5; i++) b.box('white', x - 2 + 0.02, h + 0.03 + i * 0.012, z - 0.1 + hash(i, 1) * 0.03, 0.3, 0.01, 0.2, [0, hash(i, 2) * 0.4, 0]); b.cyl('wood', x + 0.4, h + 0.08, z, 0.03, 0.14); b.cyl('dark', x + 0.8, h + 0.02, z, 0.09, 0.03); }
      if (x === 4050) { b.box('cream', x + 1.6, h + 0.18, z, 0.6, 0.34, 0.5); b.box('gold', x + 1.6, h + 0.38, z, 0.62, 0.05, 0.52); b.cyl('gold', x - 1, h + 0.05, z + 0.2, 0.07, 0.05); b.sphere('gold', x - 1, h + 0.09, z + 0.2, 0.05); } break;
    }
    case 'shelf': { const n = X ? w : d; b.box('white', x, h / 2, z, X ? w : 0.05, h, X ? 0.05 : d); for (let r = 0; r < 5; r++) { const y = 0.1 + r * 0.6; put('white', y, 0.05); for (let i = 0; i < n / 0.5 - 1; i++) { const a = -n / 2 + 0.45 + i * 0.5, px = x + (X ? a : 0), pz = z + (X ? 0 : a), into = x < 4022 ? 1 : -1; if (x > 4030) { b.box((['navy', 'wine', 'mintNew', 'teal'] as Mat[])[i % 4], px, y + 0.18, pz, X ? 0.4 : 0.28, 0.3, X ? 0.28 : 0.4); continue; }
        if (r > 1) { b.cyl('white', px, y + 0.08, pz, 0.07, 0.12); b.sphere('skin', px, y + 0.27, pz, 0.12); b.sphere((['wood', 'dark', 'sand', 'rust'] as Mat[])[(i + r) % 4], px - into * 0.03, y + 0.31, pz, 0.125); for (const s of [-1, 1]) b.sphere('black', px + into * 0.108, y + 0.28, pz + s * 0.04, 0.014); } else b.box((i + r) % 3 ? 'limeNew' : 'mintNew', px, y + 0.13, pz, X ? 0.42 : 0.6, 0.2, X ? 0.6 : 0.42); } } break; }
    case 'desk': b.box('woodNew', x, h - 0.03, z, w, 0.06, d); if (h > 0.6 && Math.max(w, d) > 1.3) { for (const s of [-1, 1]) b.box('white', x + (X ? s * (w / 2 - 0.25) : 0), (h - 0.06) / 2, z + (X ? 0 : s * (d / 2 - 0.25)), X ? 0.42 : w - 0.1, h - 0.06, X ? d - 0.1 : 0.42); } else legs('steelRound', h - 0.05); break;
    case 'bed': b.box('white', x, 0.3, z, w, 0.12, d); b.box('limeNew', x, 0.44, z, w - 0.06, 0.18, d - 0.06); b.box(x > 4170 ? 'burlap' : 'mintNew', x + (X ? w * 0.12 : 0), 0.54, z + (X ? 0 : d * 0.12), X ? w * 0.7 : w - 0.02, 0.05, X ? d - 0.02 : d * 0.7); b.box('white', x - (X ? w * 0.36 : 0), 0.58, z - (X ? 0 : d * 0.36), X ? 0.36 : w - 0.3, 0.1, X ? d - 0.3 : 0.36); for (const s of [-1, 1]) b.box('white', x + (X ? s * w / 2 : 0), s < 0 ? 0.5 : 0.38, z + (X ? 0 : s * d / 2), X ? 0.06 : w, s < 0 ? 1 : 0.7, X ? d : 0.06); legs('steelRound', 0.26); break;
    case 'stove': put('white', h / 2, h); b.box('black', x + w / 2 + 0.01, 0.42, z, 0.02, 0.4, d * 0.7); for (const a of [-0.22, 0.22]) for (const c of [-0.28, 0.28]) b.torus('dark', x + a, h + 0.02, z + c, 0.12, 0.018, [H, 0, 0]); b.cyl('mintNew', x - 0.2, h + 0.14, z + 0.28, 0.12, 0.2); break;
    case 'goods': { put('white', 0.06, 0.12); for (let r = 0; r < 4; r++) { const y = 0.14 + r * 0.6; put('white', y, 0.04); const L = (X ? w : d), n = Math.floor(L / 0.34); for (let i = 0; i < n; i++) { const a = -L / 2 + 0.2 + i * 0.34, m = (['roofRNew', 'mintNew', 'orange', 'teal'] as Mat[])[(r + (i >> 2)) % 4]; b.box(m === 'roofRNew' ? 'red' : m, x + (X ? a : 0), y + 0.2, z + (X ? 0 : a), X ? 0.28 : 0.4, 0.34, X ? 0.4 : 0.28); } } b.box('white', x, h / 2, z + (X ? -d / 2 + 0.03 : 0), X ? w : 0.05, h, X ? 0.05 : d); break; }
    case 'board': b.box('woodNew', x, 1.7, z, w, 1.7, 0.1); for (const s of [-1, 1]) b.cyl('steelRound', x + s * (w / 2 - 0.3), 0.45, z, 0.03, 0.9); break;
    case 'pupil': b.box('woodNew', x, h, z, w, 0.05, d, [0.06, 0, 0]); for (const s of [-1, 1]) b.box('mintNew', x + s * (w / 2 - 0.08), h / 2, z, 0.05, h, d - 0.1); b.box('white', x - 0.2, h + 0.04, z, 0.28, 0.012, 0.2); b.box('white', x + 0.3, h + 0.04, z, 0.28, 0.012, 0.2); break;
    case 'prop9': for (const s of [-1, 1]) b.box('wood', x, 1.3, z + s * 0.7, 0.12, 3, 0.12, [s * 0.35, 0, 0]); b.box('wood', x, 0.1, z, w, 0.2, d); b.box('burlap', x + 0.1, 0.26, z + 0.4, 0.4, 0.2, 0.6); break;
    case 'console': { const s = X ? (z < 0 || z === 20.8 ? (z < 0 ? 1 : -1) : -1) : x < 4186 && x > 4180 ? 1 : 1; put('white', h * 0.38, h * 0.76); b.box('steelRound', x + (X ? 0 : s * 0.06), h * 0.84, z + (X ? s * 0.06 : 0), w, 0.06, d, X ? [s * 0.4, 0, 0] : [0, 0, -s * 0.4]); for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9 - 0.5) * (X ? w : d) * 0.86; b.box(i % 4 === 1 ? 'red' : i % 3 ? 'lampG' : 'amber', x + (X ? a : s * 0.1), h * 0.88, z + (X ? s * 0.1 : a), 0.06, 0.05, 0.06); } b.box('dark', x - (X ? 0 : s * 0.3 * w), h + 0.16, z - (X ? s * 0.3 * d : 0), X ? w * 0.7 : 0.06, 0.5, X ? 0.06 : d * 0.7); b.box('lampG', x - (X ? 0 : s * (0.3 * w - 0.035)), h + 0.18, z - (X ? s * (0.3 * d - 0.035) : 0), X ? w * 0.6 : 0.01, 0.03, X ? 0.01 : d * 0.6); break; }
    case 'server': put('dark', h / 2, h); for (let i = 0; i < 10; i++) for (const s of [-1, 1]) b.box(i % 3 ? 'lampG' : 'amber', x + (X ? (i % 5 - 2) * w * 0.17 : s * (w / 2 + 0.006)), 0.5 + (i % 5) * 0.32, z + (X ? s * (d / 2 + 0.006) : (i >> 1) % 5 * d * 0.17 - d * 0.34), X ? 0.16 : 0.012, 0.03, X ? 0.012 : 0.16); put(z < -22 ? 'rust' : 'white', h, 0.06, 0.04); break;
    case 'crate': b.box(z < -22 ? 'crateBox' : 'woodNew', x, h / 2, z, w, h, d); for (const y of [0.1, h - 0.1]) put('wood', y, 0.1, 0.04); break;
    case 'spare': {   // чехол на стойке: сквозь плёнку видно человека
      b.cyl('steelRound', x, 1, z, 0.03, 2.1); b.box('steelRound', x, 0.03, z, 0.6, 0.06, 0.5); b.box('steelRound', x, 2.06, z, 0.7, 0.04, 0.04); const o = on(b, x, z, (hash(x, 1) - 0.5) * 0.5);
      // чехол непрозрачный: видны плечи, голова под тканью и носки ботинок
      const g = new THREE.LatheGeometry(([[0.3, 0.16], [0.33, 0.5], [0.31, 1], [0.34, 1.32], [0.27, 1.46], [0.13, 1.54], [0.15, 1.66], [0.13, 1.8], [0.05, 1.88], [0, 1.89]] as [number, number][]).map(([r, y]) => new THREE.Vector2(r, y)), 18); g.scale(1, 1, 0.72); b.add('burlap', g, [x, 0, z + 0.05], [0, (hash(x, 1) - 0.5) * 0.5, 0]);
      for (const s of [-1, 1]) o.box('leather', s * 0.12, 0.12, 0.16, 0.1, 0.08, 0.26); o.ring('rust', 0, 1.53, 0.05, 0.13, 0.014, [H, 0, 0]); o.box('cream', 0.2, 1.36, 0.36, 0.16, 0.1, 0.01, [0, 0, 0.2]); break; }
    case 'fountain': {
      b.cyl('white', x, 0.22, z, 2.5, 0.44, undefined, 2.42, 40); b.torus('white', x, 0.46, z, 2.36, 0.12, [H, 0, 0]); b.cyl('water', x, 0.47, z, 2.26, 0.03, undefined, 2.26, 40); b.cyl('white', x, 0.75, z, 0.34, 1, undefined, 0.2, 20); b.cyl('white', x, 1.3, z, 0.24, 0.18, undefined, 1, 30); b.torus('white', x, 1.4, z, 0.98, 0.05, [H, 0, 0]); b.cyl('water', x, 1.38, z, 0.94, 0.02, undefined, 0.94, 30);
      // Атомчик наверху держит зонтик
      b.cyl('gold', x, 1.75, z, 0.09, 0.7); b.sphere('gold', x, 2.3, z, 0.26); for (const r of [0.5, -0.5, H]) b.torus('gold', x, 2.3, z, 0.52, 0.025, [r, r * 0.7, 0]); b.cyl('gold', x + 0.42, 2.6, z, 0.015, 0.9); b.add('roofRNew', new THREE.ConeGeometry(0.62, 0.3, 16, 1, true), [x + 0.42, 3.1, z]); break; }
    case 'stage': {   // раковина эстрады с часами
      b.box('woodNew', x - 0.6, 0.16, z, 2.8, 0.32, 9.4); b.box('white', x - 2.02, 0.17, z, 0.05, 0.34, 9.4);
      for (let i = 0; i < 6; i++) { const r = 4.5 - i * 0.42, g = new THREE.CylinderGeometry(r, r, 0.42, 40, 1, true, 0, PI), m: Mat = i % 2 ? 'mintNew' : 'limeNew'; b.add(m, g, [x - 1.2 + i * 0.34, 0.3, z], [0, 0, H]); b.torus('white', x - 1.4 + i * 0.34, 0.3, z, r, 0.06, [0, H, 0], PI); }
      b.box('white', x + 0.55, 1.7, z, 0.1, 3.2, 5); for (let i = 0; i < 11; i++) b.cyl('lamp', x - 1.95, 0.4, z - 4.4 + i * 0.88, 0.05, 0.07); b.cyl('white', x - 1.3, 5.25, z, 0.86, 0.2, [0, 0, H], 0.86, 32); b.torus('gold', x - 1.42, 5.25, z, 0.86, 0.05, [0, H, 0]); break; }
    case 'tree': b.box('white', x, 0.2, z, 1.4, 0.4, 1.4); b.box('soil', x, 0.4, z, 1.2, 0.03, 1.2); break;
    case 'bench2': for (const s of [-0.14, 0, 0.14]) b.box('woodNew', x + (X ? 0 : s * 1.4), h - 0.03, z + (X ? s * 1.4 : 0), X ? w : 0.16, 0.05, X ? 0.16 : d); for (const s of [-0.4, 0.4]) b.box('white', x + (X ? s * w : 0), h / 2, z + (X ? 0 : s * d), X ? 0.08 : w - 0.1, h, X ? d - 0.1 : 0.08); { const s = X ? (z < 0 ? -1 : 1) : 1; for (const y of [0.72, 0.9]) b.box('woodNew', x + (X ? 0 : s * w / 2), y, z + (X ? s * d / 2 : 0), X ? w : 0.05, 0.12, X ? 0.05 : d); for (const q of [-0.4, 0.4]) b.box('white', x + (X ? q * w : s * w / 2), 0.66, z + (X ? s * d / 2 : q * d), 0.05, 0.6, 0.05); } break;
    case 'booth': b.cyl('white', x, 0.22, z, 0.72, 0.44, undefined, 0.68, 28); for (let i = 0; i < 8; i += 2) b.add('red', new THREE.CylinderGeometry(0.705, 0.73, 0.4, 6, 1, true, i / 8 * PI * 2, PI / 4), [x, 0.22, z]); b.cyl('white', x, 1.6, z - 0.62, 0.035, 2.4); b.add('roofRNew', new THREE.ConeGeometry(0.9, 0.35, 20, 1, true), [x, 2.9, z - 0.2]); break;
    case 'tumba': b.cyl('limeNew', x, 1.2, z, 0.5, 2.4, undefined, 0.5, 28); b.cyl('mintNew', x, 0.1, z, 0.58, 0.2, undefined, 0.58, 28); b.cyl('mintNew', x, 2.44, z, 0.66, 0.1, undefined, 0.6, 28); b.sphere('gold', x, 2.66, z, 0.14); break;
    case 'camera': b.cyl('white', x, 1.6, z, 0.05, 3.2); b.box('white', x, 0.08, z, 0.5, 0.16, 0.5); b.box('mintNew', x, 1.2, z - 0.12, 0.5, 0.34, 0.1); break;
    case 'sand': for (const s of [-1, 1]) { b.box('red', x, 0.17, z + s * (d / 2 - 0.06), w, 0.34, 0.12); b.box('red', x + s * (w / 2 - 0.06), 0.17, z, 0.12, 0.34, d); } b.box('beach', x, 0.13, z, w - 0.2, 0.24, d - 0.2); for (let i = 0; i < 3; i++) b.cyl('beach', x - 0.6 + i * 0.5, 0.33, z + 0.4, 0.16, 0.18, undefined, 0.11); b.cyl('roofBNew', x + 0.8, 0.34, z - 0.5, 0.11, 0.18, undefined, 0.14); break;
    case 'bars': for (const s of [-1, 0, 1]) b.cyl(s ? 'red' : 'roofBNew', x + s * w / 2, h / 2, z, 0.04, h); for (let i = 0; i < 6; i++) b.cyl('orange', x, 0.4 + i * 0.35, z, 0.022, w, [0, 0, H]); break;
    case 'barback': put('woodNew', h / 2, h - 0.02, -0.3); for (const y of [0.9, 1.4, 1.9]) { put('white', y, 0.05); for (let i = 0; i < 22; i++) b.cyl('white', x - w / 2 + 0.3 + i * 0.44, y + 0.15, z - 0.05, 0.06, 0.24, undefined, 0.035, 10); } b.box('glass', x, 1.6, z + 0.1, w, 1.4, 0.02); break;
    case 'round': b.cyl('white', x, h - 0.03, z, w / 2, 0.06, undefined, w / 2, 28); b.torus('steelRound', x, h - 0.03, z, w / 2, 0.03, [H, 0, 0]); b.cyl('steelRound', x, h / 2, z, 0.05, h); b.cyl('steelRound', x, 0.03, z, 0.32, 0.05); break;
    case 'milk': b.box('white', x, h / 2, z, w, h, d); b.box('teal', x - w / 2 - 0.01, 1.2, z, 0.03, 1, d - 0.2); b.cyl('steelRound', x - w / 2 - 0.12, 0.95, z, 0.03, 0.24); b.box('steelRound', x - w / 2 - 0.12, 0.6, z, 0.26, 0.04, 0.5); break;
    case 'chair12': b.box('white', x, 0.25, z, 0.7, 0.5, 0.9); b.box('mintNew', x, 0.6, z - 0.1, 0.72, 0.16, 1.1); b.box('mintNew', x, 0.98, z + 0.62, 0.72, 0.9, 0.16, [0.4, 0, 0]); b.torus('steelRound', x, 1.5, z + 0.62, 0.3, 0.035, [H, 0, 0]); for (let i = 0; i < 8; i++) b.cyl('copper', x + Math.sin(i * PI / 4) * 0.3, 1.5, z + 0.62 + Math.cos(i * PI / 4) * 0.3, 0.02, 0.12); b.cyl('steelRound', x + 0.55, 1.05, z + 0.85, 0.04, 2.1); b.cyl('steelRound', x + 0.28, 2.08, z + 0.72, 0.03, 0.6, [0, 0.4, H]); for (const s of [-1, 1]) b.box('leather', x + s * 0.36, 0.78, z - 0.1, 0.1, 0.05, 0.5); break;
    case 'piano': b.box('black', x, 0.62, z + 0.12, w, 1.24, 0.5); b.box('black', x, 0.7, z - 0.2, w, 0.12, 0.42); b.box('white', x, 0.77, z - 0.26, w - 0.2, 0.02, 0.22); for (let i = 0; i < 24; i++) if (![2, 6].includes(i % 7)) b.box('black', x - w / 2 + 0.16 + i * 0.058, 0.79, z - 0.21, 0.025, 0.02, 0.12); for (const s of [-1, 1]) b.box('black', x + s * (w / 2 - 0.06), 0.34, z - 0.3, 0.1, 0.68, 0.1); b.box('white', x, 1.03, z - 0.16, 0.5, 0.34, 0.01, [-0.2, 0, 0]); break;
    case 'pigeon': put('woodNew', h / 2, h, -0.1); for (let i = 0; i <= 14; i++) b.box('white', x - w / 2 + i * w / 14, h / 2, z - 0.04, 0.03, h, d); for (let i = 0; i <= 6; i++) put('white', i * h / 6, 0.03); for (let i = 0; i < 40; i++) b.box('cream', x - w / 2 + (Math.floor(hash(i, 1) * 14) + 0.5) * w / 14, (Math.floor(hash(i, 2) * 6) + 0.2) * h / 6, z - 0.14, 0.36, 0.06, 0.2); break;
    case 'mailbox': b.box('red', x, 0.75, z, 0.7, 0.9, 0.7); b.cyl('red', x, 1.2, z, 0.35, 0.7, [H, 0, 0], 0.35, 20); b.box('black', x - 0.36, 1.05, z, 0.02, 0.05, 0.4); b.box('dark', x, 0.15, z, 0.5, 0.3, 0.5); break;
    case 'glass12': b.box('white', x, 0.45, z, w, 0.9, d + 0.1); b.box('glass', x, 1.8, z, w, 1.8, 0.05); for (let i = 0; i <= 4; i++) b.box('steelRound', x - w / 2 + i * w / 4, 1.8, z, 0.07, 1.8, 0.1); b.box('steelRound', x, 2.7, z, w, 0.08, 0.12); break;
    case 'tapes': for (let r = 0; r < 5; r++) { const y = 0.1 + r * 0.54; put('steelRound', y, 0.03); for (let i = 0; i < 11; i++) for (const s of [-1, 1]) { const pz = z - d / 2 + 0.24 + i * 0.45; b.cyl((['cream', 'teal', 'dark'] as Mat[])[(i + r) % 3], x + s * 0.22, y + 0.21, pz, 0.18, 0.05, [H, 0.12, 0], 0.18, 18); b.cyl('black', x + s * 0.22, y + 0.21, pz, 0.05, 0.06, [H, 0.12, 0]); } } for (const s of [-1, 1]) for (const q of [-1, 1]) b.box('steelRound', x + q * 0.42, h / 2, z + s * (d / 2 - 0.02), 0.05, h, 0.05); break;
    case 'terminal': b.box('white', x, 0.45, z, w, 0.9, d); b.box('cream', x + 0.1, 1.15, z, 0.5, 0.5, 0.7); b.box('black', x - 0.16, 1.17, z, 0.02, 0.36, 0.54); b.box('lampG', x - 0.175, 1.22, z, 0.01, 0.03, 0.4); b.box('dark', x - 0.3, 0.93, z, 0.24, 0.05, 0.6); break;
    case 'safe': put('navy', h / 2, h); b.box('steelRound', x - w / 2 - 0.02, h / 2, z, 0.04, h - 0.1, d - 0.1); b.torus('gold', x - w / 2 - 0.08, 0.7, z, 0.18, 0.025, [0, H, 0]); b.box('gold', x - w / 2 - 0.05, 1.08, z, 0.03, 0.1, 0.24); break;
    case 'cradle': {   // станок-колыбель: отсюда ушёл Клод — захваты разжаты, кабели оборваны
      b.cyl('white', x, 0.2, z, 0.7, 0.4, undefined, 0.62, 28); for (const s of [-1, 1]) { b.box('steelRound', x + s * 0.62, 1.3, z, 0.1, 2.2, 0.2); b.torus('orange', x + s * 0.4, 1.2, z + 0.1, 0.22, 0.04, [0, s * 0.8, 0], PI * 1.2); } b.box('white', x, 2.4, z, 1.5, 0.2, 0.6); for (let i = 0; i < 5; i++) b.cyl('dark', x - 0.4 + i * 0.2, 1.95 - hash(i, 3) * 0.2, z + 0.1, 0.02, 0.6 + hash(i, 4) * 0.4, [0.3 * (hash(i, 5) - 0.5), 0, 0.5 * (hash(i, 6) - 0.5)]); b.box('amber', x, 2.42, z + 0.31, 0.5, 0.05, 0.02); break; }
    case 'slab12': b.box('steelRound', x, h - 0.04, z, w, 0.08, d); legs('steelRound', h - 0.06); {   // недособранный житель: корпус, рука, лицо рядом
      const o = on(b, x, z, 0), y = h; o.box('cloth', 0, y + 0.12, 0.05, 0.46, 0.22, 0.7).cyl('steelRound', 0, y + 0.12, -0.42, 0.05, 0.16, [H, 0, 0]); if (x > 4130) o.ball('skin', 0, y + 0.14, -0.62, 0.13); else o.ball('steelRound', 0, y + 0.14, -0.62, 0.12).ball('amber', 0.05, y + 0.2, -0.7, 0.03); for (const s of x < 4135 ? [-1, 1] : [-1]) o.cyl('skin', s * 0.34, y + 0.08, 0.1, 0.05, 0.62, [H, 0, 0], 0.045); for (const s of x > 4132 ? [-1, 1] : []) o.cyl('steelRound', s * 0.13, y + 0.1, 0.76, 0.05, 0.7, [H, 0, 0], 0.07); o.cyl('white', 0, 2.6, 0, 0.3, 0.08, undefined, 0.34, 24).cyl('cold', 0, 2.55, 0, 0.26, 0.03).cyl('steelRound', 0, 3, 0, 0.03, 0.8); } break;
    case 'parts': for (let r = 0; r < 4; r++) { const y = 0.1 + r * 0.62; put('white', y, 0.05); for (let i = 0; i < 22; i++) { const px = x - w / 2 + 0.4 + i * 0.53; if (r === 3) { b.sphere('skin', px, y + 0.17, z, 0.12); } else if (r === 2) { b.cyl('skin', px, y + 0.26, z, 0.045, 0.46, [0.1, 0, 0], 0.055); b.box('skin', px, y + 0.52, z, 0.08, 0.1, 0.04); } else if (r === 1) b.box(i % 3 ? 'white' : 'mintNew', px, y + 0.16, z, 0.42, 0.28, 0.5); else b.cyl('steelRound', px, y + 0.24, z, 0.06, 0.44, undefined, 0.08); } } for (const s of [-1, 0, 1]) b.box('white', x + s * w / 2 * 0.99, h / 2, z, 0.06, h, d); break;
    case 'fridge': b.box('mintNew', x, h / 2, z, w, h, d); b.box('white', x - w / 2 - 0.02, h * 0.36, z, 0.04, h * 0.66, d - 0.04); b.box('white', x - w / 2 - 0.02, h * 0.85, z, 0.04, h * 0.26, d - 0.04); b.cyl('steelRound', x - w / 2 - 0.08, h * 0.55, z + 0.36, 0.018, 0.34); b.box('cream', x - w / 2 - 0.045, h * 0.5, z - 0.1, 0.01, 0.3, 0.22, [0.1, 0, 0]); break;
    case 'eye': b.box('white', x, h / 2, z, w, h, d); b.box('steelRound', x, 1.1, z + d / 2, w, 0.06, 0.2); b.torus('gold', x, 1.6, z + d / 2 + 0.02, 0.4, 0.05); break;
    case 'fan': b.box('steelRound', x, h / 2, z, w - 0.2, h, d); b.torus('dark', x - 0.36, 1.1, z, 0.42, 0.04, [0, H, 0]); for (let i = 0; i < 4; i++) b.box('steelRound', x - 0.34, 1.1, z, 0.02, 0.76, 0.16, [i * PI / 4, 0, 0]); b.box('lampG', x - 0.36, 0.3, z - 0.3, 0.02, 0.05, 0.1); break;
    case 'tools': b.box('woodNew', x - 0.35, h / 2, z, 0.06, h, d); put('woodNew', 0.9, 0.06); for (let i = 0; i < 8; i++) { const pz = z - 2.1 + i * 0.6; b.cyl('wood', x - 0.22, 1.5, pz, 0.018, 1.2); b.box('steelRound', x - 0.22, 2.05, pz, 0.03, 0.26, i % 2 ? 0.2 : 0.3); } for (let i = 0; i < 6; i++) b.cyl('roofRNew', x + 0.1, 1.05, z - 2 + i * 0.75, 0.1, 0.22, undefined, 0.14); break;
    case 'grave': { b.box('white', x, h / 2 - 0.04, z, w, h - 0.08, d); b.box('soil', x, h - 0.05, z, w - 0.24, 0.06, d - 0.24); const n = Math.round(w * d * 1.7); for (let i = 0; i < n; i++) b.sprout(x + (hash(i, x) - 0.5) * (w - 0.6), h - 0.03, z + (hash(z, i) - 0.5) * (d - 0.6), 0.45 + hash(i, 7) * 0.5, i % 3 ? undefined : (['red', 'yellow', 'white'] as Mat[])[i % 9 / 3 | 0], 5); break; }
    case 'node': { const s = x < V12.core[0] ? 1 : -1; b.box('white', x, h / 2, z, w - 0.2, h, d); b.box('steelRound', x + s * 0.62, 1.2, z, 0.06, 1.5, 1.2); b.box('hazard', x + s * 0.66, 0.36, z, 0.03, 0.12, 1.2); b.cyl('dark', x + s * 0.7, 1.15, z, 0.09, 0.12, [0, 0, H]); for (const y of [0.4, 2.7]) b.torus('steelRound', x, y, z, 0.86, 0.05, [H, 0, 0]); b.pipe('pipe', x, z, x, z + (z > 0 ? 3 : -3), 2.6, 0.12); break; }
    case 'stand': b.box('steelRound', x, 0.5, z, 0.3, 1, 0.3); b.box('steelRound', x, 1.05, z, w, 0.1, d); for (const s of [-1, 1]) { b.torus('gold', x - 0.24, 1.14, z + s * 0.32, 0.12, 0.022, [0, H, 0]); b.box('amber', x - 0.26, 1.02, z + s * 0.32, 0.02, 0.04, 0.2); } break;
    case 'core': {   // стеклянная колонна с деревом; под ней отсек, где стоит Ядро
      b.cyl('white', x, 0.5, z, 2.2, 1, undefined, 2, 44); b.torus('gold', x, 1.02, z, 2, 0.06, [H, 0, 0]); b.cyl('soil', x, 1.02, z, 1.85, 0.06, undefined, 1.85, 40); b.cyl('white', x, 6.5, z, 2, 0.5, undefined, 2.3, 44); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.39; b.cyl('steelRound', x + Math.sin(a) * 1.94, 3.7, z + Math.cos(a) * 1.94, 0.045, 5.4); }
      b.cyl('white', x, 9.2, z, 0.5, 5, undefined, 0.7, 24); for (let i = 0; i < 4; i++) { const a = i * H + PI / 4; b.cyl('pipe', x + Math.sin(a) * 1.5, 7.6, z + Math.cos(a) * 1.5, 0.16, 2.6, [0.5 * Math.cos(a), 0, -0.5 * Math.sin(a)]); } b.box('dark', x, 0.6, z + 2.02, 1.3, 0.9, 0.4); b.box('white', x, 1.08, z + 2.1, 1.5, 0.08, 0.4); break; }
    case 'tub': case 'sofa': break;   // модели Poly Haven — Models
    default: put('white', h / 2, h);
  }
}

// ——— Улица Счастья ———
/** Дома-фасады: x0, x1, сторона, краска, вывеска, цвет скатов, «второй этаж» нарисован */
const HOUSES: [number, number, -1 | 1, Mat, string, Mat, boolean][] = [
  [4030.3, 4044, -1, 'limeNew', 'РЕПИНЫ · № 1', 'roofRNew', false], [4044, 4056, -1, 'mintNew', 'ЛАВКА «ВСЁ ЕСТЬ»', 'roofBNew', true], [4056, 4072, -1, 'homeLime', 'ШКОЛА', 'roofRNew', false], [4072, 4084, -1, 'limeNew', 'ДОМ № 9', 'roofBNew', true], [4084, 4096, -1, 'white', 'СЛУЖБА ЗАБОТЫ', 'roofRNew', false], [4096, 4109.7, -1, 'mintNew', '', 'roofRNew', true],
  [4030.3, 4048, 1, 'mintNew', 'МОЛОЧНЫЙ БАР', 'roofRNew', true], [4048, 4062, 1, 'white', 'КЛИНИКА «УХОД»', 'roofBNew', false], [4062, 4074, 1, 'limeNew', 'А. ВЕТОШКИН · № 6', 'roofRNew', true], [4074, 4086, 1, 'mintNew', 'ПОЧТА', 'roofBNew', false], [4086, 4109.7, 1, 'limeNew', '', 'roofRNew', true],
];
function street(b: Build) {
  for (const [x0, x1, s, m0, , roof, tall] of HOUSES) {
    const m = m0, z = s * 12.75, inn = -s, top = tall ? 5.3 : 3.5, face = (mm: Mat, x: number, y: number, w: number, h: number, o: number, t = 0.06) => b.box(mm, x, y, z + inn * o, w, h, t), gaps = DOORS12.filter(q => q[1] === s * 13 && q[0] > x0 && q[0] < x1).map(q => [q[0], q[2]]);
    let from = x0; for (const [c, g] of [...gaps, [x1, 0]]) { const a = from, e = c - g / 2; if (e - a > 0.1) { face(m, (a + e) / 2, top / 2, e - a, top, 0.03); face('white', (a + e) / 2, 0.2, e - a, 0.4, 0.05, 0.1);
      const n = Math.floor((e - a) / 2.8), st = (e - a) / Math.max(1, n); for (let i = 0; i < n; i++) win(a + (i + 0.5) * st, 1.7); } if (g) face(m, c, (top + DOOR + 0.2) / 2, g, top - DOOR - 0.2, 0.03); from = c + g / 2; }
    function win(x: number, y: number) { face('white', x, y, 1.4, 1.5, 0.08, 0.1); face('pane', x, y, 1.2, 1.3, 0.12, 0.05); face('white', x, y, 0.05, 1.3, 0.16, 0.05); face('white', x, y + 0.1, 1.2, 0.05, 0.16, 0.05); for (const q of [-1, 1]) face(s < 0 ? 'homeMint' : 'teal', x + q * 0.9, y, 0.34, 1.5, 0.07, 0.06); face('white', x, y - 0.86, 1.3, 0.22, 0.24, 0.3); for (let k = 0; k < 5; k++) b.sprout(x - 0.5 + k * 0.25, y - 0.76, z + inn * 0.24, 0.24, (['red', 'yellow', 'white'] as Mat[])[(k + Math.round(x)) % 3], 4); }
    if (tall) for (let i = 0, n = Math.floor((x1 - x0) / 3.2), st = (x1 - x0) / n; i < n; i++) win(x0 + (i + 0.5) * st, 4.3);
    // скат над улицей, карниз, угловые доски, труба
    const L = x1 - x0 - 0.1, cx = (x0 + x1) / 2; b.box(roof, cx, top + 0.42, z + inn * 0.42, L, 0.1, 1.35, [-s * 0.66, 0, 0], 1.2); b.box('white', cx, top + 0.02, z + inn * 0.9, L, 0.14, 0.1); b.box('white', cx, top - 0.03, z + inn * 0.48, L, 0.05, 0.9); for (const q of [x0 + 0.1, x1 - 0.1]) face('white', q, top / 2, 0.2, top, 0.09, 0.08);
    for (const [c, g] of gaps) { b.box('white', c, 0.07, z + inn * 0.7, g + 1, 0.14, 1.2); b.box(roof, c, DOOR + 0.5, z + inn * 0.7, g + 1.1, 0.08, 1.3, [-s * 0.3, 0, 0], 1.2); for (const q of [-1, 1]) b.cyl('white', c + q * (g / 2 + 0.4), 1.3, z + inn * 1.15, 0.05, 2.5); }
  }
  // стены над крышами и торцы Улицы покрашены под горизонт
  for (const s of [-1, 1]) b.box('mintNew', 4070, 4.9, s * 12.73, 79.4, 3.1, 0.04); for (const [x, q] of [[4030.27, 1], [4109.73, -1]]) { for (const [z, w] of q > 0 ? [[-7.1, 11.2], [7.1, 11.2]] : [[0, 25.4]]) { b.box('mintNew', x, 3.2, z, 0.05, 6.4, w); b.box('white', x + q * 0.03, 0.5, z, 0.05, 1, w); } if (q > 0) b.box('mintNew', x, 4.55, 0, 0.05, 3.7, 3); }
  // мостовая, бордюры, клумбы вдоль домов, фонари
  for (const s of [-1, 1]) { b.box('white', 4070, 0.05, s * 9.9, 79, 0.1, 0.16); b.box('white', 4070, 0.05, s * 5.6, 79, 0.1, 0.16); }
  for (const x of [4042, 4056, 4084, 4098]) for (const s of [-1, 1]) { b.cyl('white', x, 1.7, s * 5.1, 0.05, 3.4); b.cyl('white', x, 0.1, s * 5.1, 0.16, 0.2); b.sphere('lamp', x, 3.55, s * 5.1, 0.24); b.cyl('white', x, 3.32, s * 5.1, 0.18, 0.06); }
  for (let i = 0; i < 34; i++) { const x = 4033 + i * 2.25; for (const s of [-1, 1]) if (!DOORS12.some(q => q[1] === s * 13 && Math.abs(q[0] - x) < 1.9)) { b.box('soil', x, 0.05, s * 12.1, 1.9, 0.12, 0.6); for (let k = 0; k < 4; k++) b.sprout(x - 0.7 + k * 0.46, 0.1, s * 12.1, 0.36, (['red', 'white', 'yellow'] as Mat[])[(i + k) % 3], 4); } }
}
/** Нарисованное небо: свод из панелей. День по часам долины; одна панель не работает уже много лет. После «Лент и имён» на небе имена */
function Sky12() {
  const geo = useMemo(() => { const g = new THREE.PlaneGeometry(1, 1, 1, 24), p = g.attributes.position, L = S.x1 - S.x0; for (let i = 0; i < p.count; i++) { const v = p.getY(i) * 2, x = p.getX(i) * L + (S.x0 + S.x1) / 2; p.setXYZ(i, x, SKY0 + 3.8 * Math.sqrt(Math.max(0, 1 - v * v)), v * 12.8); } g.computeVertexNormals(); return g; }, []);
  const [day, names] = useMemo(() => {
    const seams = (g: CanvasRenderingContext2D) => { g.strokeStyle = 'rgba(60,90,120,.22)'; g.lineWidth = 2; for (let x = 0; x <= 2048; x += 102.4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 768); g.stroke(); } for (let y = 0; y <= 768; y += 96) { g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); } g.fillStyle = PAL.navy; g.fillRect(1331.2, 192, 102.4, 96); };
    return [pic(2048, 768, g => { const a = g.createLinearGradient(0, 0, 0, 768); a.addColorStop(0, PAL.lampCold); a.addColorStop(0.5, PAL.skyPaint); a.addColorStop(1, PAL.lampCold); g.fillStyle = a; g.fillRect(0, 0, 2048, 768);
      for (let i = 0; i < 13; i++) { const x = (i % 6) * 340 + 90 + (i > 5 ? 170 : 0), y = i > 5 ? 520 : 210; for (let k = 0; k < 9; k++) { const q = g.createRadialGradient(x + (k - 4) * 22, y - (k % 3) * 16, 4, x + (k - 4) * 22, y - (k % 3) * 16, 46); q.addColorStop(0, 'rgba(255,255,250,.75)'); q.addColorStop(1, 'rgba(255,255,250,0)'); g.fillStyle = q; g.fillRect(x - 160, y - 110, 320, 200); } } seams(g); }),
    pic(2048, 768, g => { g.fillStyle = PAL.skyNight; g.fillRect(0, 0, 2048, 768); g.fillStyle = PAL.lampSoft; g.textAlign = 'center'; const F = ['Репина А.', 'Незабудов В.', 'Ладушкин Б.', 'Ладушкина Н.', 'Сдобный Л.', 'Вейс Р. М.', 'Ветошкин А.', 'Конвертова З.', 'Синицына Г.', 'Лужин П.', 'Зебров Е.', 'Грядкин С.', 'Лаврушин О.', 'Лаврушина М.', 'Весна']; for (let i = 0; i < 212; i++) { g.font = `500 21px ${FONT}`; g.fillText(`${F[i % 15]} ${2091 + (i * 37) % 186}`, 75 + (i % 14) * 146, 40 + Math.floor(i / 14) * 47); } seams(g); })];
  }, []);
  const mat = useMemo(() => stdMat({ color: PAL.navy, emissive: PAL.lampCold, emissiveMap: day, emissiveIntensity: 0.8, roughness: 0.9, side: THREE.DoubleSide }), [day]);
  useFrame((_, dt) => { const h = net.worldTimeNow() / 60 % 24, sun = THREE.MathUtils.smoothstep(h, 6, 7.2) * (1 - THREE.MathUtils.smoothstep(h, 20.4, 22)), off = flag('m13_off'), nm = flag('m13_reform') || net.quest.flags.m13_end === ('reform' as never), want = off ? 0.02 : nm ? 0.75 : 0.1 + sun * 0.72, map = nm && !off ? names : day; if (mat.emissiveMap !== map) mat.emissiveMap = map; mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, want, 1.2, dt); });
  const ends = useMemo(() => { const s = new THREE.Shape(); s.moveTo(-12.8, 0); for (let i = 0; i <= 24; i++) { const v = -1 + i / 12; s.lineTo(v * 12.8, 3.8 * Math.sqrt(Math.max(0, 1 - v * v))); } return new THREE.ShapeGeometry(s); }, []);
  return <><mesh geometry={geo} material={mat} raycast={noRay} />{[S.x0 + 0.26, S.x1 - 0.26].map((x, i) => <mesh key={x} geometry={ends} position={[x, SKY0, 0]} rotation-y={i ? -H : H} raycast={noRay}><meshStandardMaterial color={PAL.cream} roughness={0.9} /></mesh>)}</>;
}
function Ground12() {
  const m = useMemo(() => ({ turf: pbr('sand_01', 1.4, { proj: true, color: PAL.lawn, wear: false }), pave: pbr('terrazzo_tiles', 2, { proj: true, color: PAL.lampSky, soft: 0.4, wear: false }), plaza: pbr('herringbone_brick', 1.6, { proj: true, color: PAL.lampSoft, soft: 0.35, wear: false }) }), []);
  return <><mesh position={[4070, -0.05, 0]} material={m.pave} receiveShadow><boxGeometry args={[80, 0.1, 26]} /></mesh>
    {[-1, 1].map(s => <mesh key={s} position={[4070, 0.02, s * 7.75]} material={m.turf} receiveShadow><boxGeometry args={[79, 0.05, 4.2]} /></mesh>)}
    <mesh position={[4070, 0.012, 0]} rotation-x={-H} material={m.plaza} receiveShadow><circleGeometry args={[5.4, 48]} /></mesh><mesh position={[4102, 0.012, 0]} rotation-x={-H} material={m.plaza} receiveShadow><planeGeometry args={[9, 11]} /></mesh></>;
}
const treeAt: [number, number, number, number][] = [...TREES12.map(([x, z], i): [number, number, number, number] => [x, 0.38, z, 0.92 + (i % 3) * 0.05]), [V12.core[0], 1.02, V12.core[1], 1]];
const Trees12 = () => { const o = useMemo(() => parkTree(treeAt), []); return <primitive object={o} />; };

// ——— мелочь моделями Poly Haven ———
const SOFAS: P[] = [[4017, 6.6, PI, 1], [4147, 12, PI, 1]], LOUNGE: P[] = [[4019.8, 5.8, -2.4, 1], [4042.4, -18.2, -1, 1], [4144.6, 10.2, 1.4, 1]], POTS: P[] = [[4172.8, 3.3, 0, 1.3], [4172.8, -3.3, 2, 1.3], [4121, 2.4, 1, 1.2], [4121, -2.4, 2, 1.2], [4016, -6.6, 0, 1.6], [4183, -3.2, 0, 1.4], [4183, 3.2, 1, 1.4]];
const SCHOOL: P[] = [4060, 4064, 4068].flatMap(x => [-18, -15.6].map((z): P => [x, z + 0.75, PI, 0.92])), DINING: P[] = [[4034.4, 14.4, 0], [4045.6, 14.4, 0], [4041.6, -14.8, PI], [4068, 19.9, 0], [4134.6, -9.8, PI], [4181.4, -13.6, PI]], TVS: P[] = [[4134.6, -10.9, 0, 0.8, 0.76]], VASES: P[] = [[4041.6, -16, 0, 0.6, 0.76], [4034.4, 15.4, 0, 0.5, 0.76], [4045.6, 15.4, 0, 0.5, 0.76], [4147, 9.6, 0, 0.6, 0.5]];
const CAMS: P[] = [[4070, 7.2, PI, 1.5, 3.05], [4037, -12.3, 0.6, 1.3, 3], [4090, -12.3, -0.4, 1.3, 3], [4100, 12.3, PI, 1.3, 3], [4129, -1.5, 0.8, 1.3, 2.9], [4157, 1.5, PI, 1.3, 2.9]], FLOWERS: P[] = BEDS12.flatMap(([x, z, w, d], i) => Array.from({ length: 4 }, (_, k): P => [x + (hash(i, k) - 0.5) * (w - 1), z + (hash(k, i + 3) - 0.5) * (d - 1), k * 2, 1.3, 0.42])), CLOCKS: P[] = [[4014.4, 3, H, 1.4, 2.6], [4064, -21.68, 0, 1.3, 2.9]];
const Models = () => <><Inst name="sofa_02" list={SOFAS} /><Inst name="mid_century_lounge_chair" list={LOUNGE} /><Inst name="potted_plant_02" list={POTS} /><Inst name="SchoolChair_01" list={SCHOOL} /><Inst name="dining_chair_02" list={DINING} /><Inst name="Television_01" list={TVS} /><Inst name="ceramic_vase_01" list={VASES} /><Inst name="security_camera_01" list={CAMS} /><Inst name="flower_gazania" list={FLOWERS} /><Inst name="wall_clock" list={CLOCKS} /></>;

// ——— изнанка, шлюз, лаборатория, Сад ———
function decor(b: Build) {
  // шлюз: дверь-шестерня изнутри
  b.cyl('white', 4002.36, 2, 0, 1.8, 0.24, [0, 0, H], 1.8, 40); b.torus('gold', 4002.5, 2, 0, 1.7, 0.08, [0, H, 0]); b.cyl('mintNew', 4002.52, 2, 0, 0.6, 0.1, [0, 0, H], 0.6, 28); for (let i = 0; i < 12; i++) { const a = i * PI / 6; b.box('white', 4002.36, 2 + Math.sin(a) * 1.9, Math.cos(a) * 1.9, 0.24, 0.34, 0.34, [a, 0, 0]); } b.box('mintNew', 4008, 0.008, 0, 9, 0.02, 2.2);
  // служебный ход: трубы, кабели, пыль по углам, лампы в решётках
  b.pipe('rust', 4016.4, -22.6, 4095.6, -22.6, 2.45, 0.12); b.pipe('copper', 4016.4, -22.5, 4095.6, -22.5, 2.12, 0.05); b.pipe('pipe', 4016.4, -25.6, 4095.6, -25.6, 2.6, 0.09);
  for (let x = 4020; x < 4095; x += 7.5) { b.box('dark', x, 2.74, -24, 0.7, 0.08, 0.24); b.box('amber', x, 2.69, -24, 0.5, 0.03, 0.1); } for (let i = 0; i < 26; i++) { const x = 4017 + hash(i, 1) * 78; b.box((['rust', 'wood', 'burlap'] as Mat[])[i % 3], x, 0.03, -25.4 + (i % 2) * 2.8, 0.2 + hash(i, 2) * 0.3, 0.05, 0.16, [0, i, 0]); b.stain(4017 + hash(i, 5) * 78, 0.012, -24 + (hash(i, 6) - 0.5) * 2, 0.3 + hash(i, 7) * 0.5); }
  // дом № 9: с Улицы — фасад, внутри — доски и подпорки
  for (let i = 0; i < 9; i++) b.box('wood', 4073 + i * 1.25, 1.75, -13.4, 0.16, 3.4, 0.1); for (const y of [0.6, 1.8, 3]) b.box('wood', 4078, y, -13.5, 11, 0.14, 0.08); b.box('amber', 4078, 3.5, -17, 0.12, 0.06, 0.12); b.cyl('dark', 4078, 3.55, -17, 0.02, 0.1);
  // школа и дом: ковёр, зарубки; лавка: весы
  b.box('carpetR', 4038, 0.012, -17.4, 4, 0.02, 3); for (let i = 0; i < 9; i++) b.box('rust', 4038.92, 0.85 + i * 0.07, -13.68, 0.14, 0.012, 0.03); b.box('carpetB', 4068, 0.012, 17.4, 6, 0.02, 3.4);
  // лаборатория: цветная линия на полу ведёт от лифта к экзамену, как в больнице; в тамбуре Сада — та же, зелёная
  b.box('red', 4141, 0.006, 0.9, 34, 0.012, 0.09).box('gold', 4141, 0.006, 0.75, 34, 0.012, 0.09).box('mintNew', 4141, 0.006, 0.6, 34, 0.012, 0.09); b.box('mintNew', 4178, 0.006, 0, 11.4, 0.012, 1.7);
  // лифты
  for (const [x, z, r] of [[4090, -21.6, 0], [4120.4, 0, H], [4166.6, 1.6, -H], [4172.4, 0, H]] as [number, number, number][]) { const o = on(b, x, z, r); o.box('steelRound', 0, 1.2, 0, 2, 2.4, 0.1).box('white', 0, 2.5, 0.02, 2.4, 0.2, 0.2); for (const s of [-1, 1]) o.box('white', s * 1.1, 1.2, 0.02, 0.2, 2.4, 0.2); o.box('dark', 0, 1.2, 0.055, 0.03, 2.3, 0.01).box('lampG', 0, 2.5, 0.13, 0.4, 0.07, 0.01); }
  // камера Веры: лампы повсюду, ни одной тени
  for (let i = 0; i < 16; i++) { const col = i % 4, row = i >> 2; b.cyl('white', 4173.7 + col * 2.9, 3.95, -14.6 + row * 3.1, 0.62, 0.1, undefined, 0.62, 28); b.cyl('cold', 4173.7 + col * 2.9, 3.89, -14.6 + row * 3.1, 0.55, 0.04, undefined, 0.55, 28); } for (let i = 0; i < 24; i++) b.box('dark', 4172.31, 1.2 + (i % 4) * 0.16, -12.4 + (i >> 2) * 0.5, 0.012, 0.1, 0.025, [0.1 * (hash(i, 1) - 0.5), 0, 0]);
  // Сад: дорожки, трубы по стенам, рёбра купола и лампы роста
  b.box('kafel', 4199, 0.012, 0, 29, 0.02, 3.2); b.box('kafel', 4199, 0.014, 0, 3.4, 0.02, 21); for (const s of [-1, 1]) b.box('kafel', 4199, 0.013, s * 5.6, 27, 0.02, 1.8);
  for (let i = 0; i < 7; i++) { const x = 4186 + i * 4.35; for (const s of [-1, 1]) b.box('white', x, 5, s * 14.6, 0.3, 10, 0.3); b.add('white', new THREE.TorusGeometry(14.4, 0.13, 8, 40, PI), [x, 6, 0], [0, H, 0]); } for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { b.box('white', 4190 + i * 4.6, 5.2, s * 8.6, 2.2, 0.12, 0.5); b.box('grow', 4190 + i * 4.6, 5.12, s * 8.6, 2, 0.05, 0.3); for (const q of [-0.8, 0.8]) b.cyl('steelRound', 4190 + i * 4.6 + q, 8.4, s * 8.6, 0.012, 6.4); }
  for (const s of [-1, 1]) { b.pipe('pipe', 4185, s * 14.4, 4213, s * 14.4, 3.2, 0.16); b.pipe('copper', 4185, s * 14.4, 4213, s * 14.4, 3.7, 0.08); }
  // бирки у грядок
  for (const t of TAGS12) if (t.x > 4185) { b.cyl('steelRound', t.x, 0.3, t.z, 0.012, 0.6); b.box('gold', t.x, 0.62, t.z, 0.2, 0.12, 0.01, [-0.3, t.x > 4207 ? H : t.z > 0 ? PI : 0, 0]); }
}
const makeShell = (b: Build) => { b.fresh = true; shell(b); }, makeFurn = (b: Build) => { b.fresh = true; for (const f of V12_BOXES) if (f.kind !== 'wall') furniture(b, f); }, makeStreet = (b: Build) => { b.fresh = true; street(b); }, makeDecor = (b: Build) => { b.fresh = true; decor(b); };

/** Купол Сада */
function Dome() {
  const m = useMemo(() => stdMat({ color: PAL.lampCold, emissive: PAL.lampCold, emissiveIntensity: 0.25, roughness: 0.6, side: THREE.DoubleSide }), []);
  useFrame(() => { m.emissiveIntensity = flag('m13_off') ? 0.02 : 0.25; });
  return <><mesh position={[4199, 6, 0]} rotation={[0, 0, H]} material={m} raycast={noRay}><cylinderGeometry args={[14.6, 14.6, 29.6, 48, 1, true, 0, PI]} /></mesh>{[4184.3, 4213.7].map(x => <mesh key={x} position={[x, 6, 0]} rotation-y={H} material={m} raycast={noRay}><circleGeometry args={[14.7, 48, 0, PI]} /></mesh>)}</>;
}
/** Двери, которые открывает ход дела */
function Gate({ i }: { i: number }) {
  const g = GATES12[i], ref = useRef<THREE.Group>(null!), X = g.box.w >= g.box.d, L = X ? g.box.w : g.box.d;
  const make = useMemo(() => (b: Build) => { b.fresh = true; const o = on(b, g.box.x, g.box.z, X ? 0 : H), rust = g.flag === 'v12_repin_back'; o.box(rust ? 'rust' : 'white', 0, 1.25, 0, L, 2.5, 0.16); for (const s of [-1, 1]) { o.box(rust ? 'wood' : 'mintNew', 0, 1.25, s * 0.09, L - 0.3, 2.1, 0.03); o.box('steelRound', L * 0.32, 1.1, s * 0.13, 0.1, 0.3, 0.06); if (!rust) o.box(g.flag === 'm13_vera' ? 'red' : 'amber', 0, 2.2, s * 0.11, 0.3, 0.06, 0.02); } if (L > 1.9) o.box('dark', 0, 1.25, 0.11, 0.03, 2.4, 0.01).box('dark', 0, 1.25, -0.11, 0.03, 2.4, 0.01); }, [g, X, L]);
  useFrame(() => { ref.current.visible = !flag(g.flag); });
  return <group ref={ref}><Static make={make} /></group>;
}
/** Часы на эстраде показывают час долины; глаз Опекуна в экзаменационной и лампы узлов живут от флагов */
function Live() {
  const hm = useRef<THREE.Mesh>(null!), mm = useRef<THREE.Mesh>(null!), eye = useRef<THREE.Group>(null!), shield = useRef<THREE.Mesh>(null!), core = useRef<THREE.Group>(null!);
  const mats = useMemo(() => ({ iris: stdMat({ color: PAL.rustDark, emissive: PAL.amber, emissiveIntensity: 2 }), shield: stdMat({ color: PAL.lampCold, emissive: PAL.neonTeal, emissiveIntensity: 0.5, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), glass: stdMat({ color: PAL.lampCold, transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }), core: stdMat({ color: PAL.lawn, emissive: PAL.radGreen, emissiveIntensity: 1.6 }) }), []);
  const nodes = useMemo(() => Object.entries(V12.nodes).map(([k, [x, z]]) => ({ k, x: x + (x < V12.core[0] ? -0.66 : 0.66), z, m: stdMat({ color: PAL.rustDark, emissive: PAL.danger, emissiveIntensity: 1.5 }) })), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, w = net.worldTimeNow(), f = net.quest.flags; hm.current.rotation.x = -(w / 720 % 1) * PI * 2; mm.current.rotation.x = -(w / 60 % 1) * PI * 2;
    const dx = net.me.x - 4164.6, dz = net.me.z + 1.75; eye.current.rotation.set(0, Math.max(-0.7, Math.min(0.7, Math.atan2(dx, Math.max(0.3, dz)))), 0); mats.iris.emissive.set(f.m13_exam ? PAL.neonTeal : PAL.amber); mats.iris.emissiveIntensity = Math.sin(t * 0.7) > 0.985 ? 0.1 : 2;
    for (const n of nodes) { const off = !!f[`m13_off_${n.k}`], on1 = !!f[`m13_on_${n.k}`]; n.m.emissive.set(off ? PAL.neonTeal : on1 ? PAL.amber : PAL.danger); n.m.emissiveIntensity = f.m13_off ? 0 : f.m13_nodes && !off ? 1 + Math.abs(Math.sin(t * (on1 ? 9 : 3))) * 2 : 0.8; }
    shield.current.visible = !!f.m13_vera && !f.m13_open; mats.shield.opacity = 0.1 + Math.sin(t * 2) * 0.03; core.current.visible = !f.m13_core; mats.core.emissiveIntensity = 1.2 + Math.sin(t * 1.6) * 0.5; core.current.rotation.y = t * 0.4;
    const l = lampOf('core12'); if (l) l.intensity = f.m13_core ? 2 : 14 + Math.sin(t * 1.6) * 3;
  });
  return <><group position={[4107.38, 5.25, 0]} rotation-z={0}><mesh rotation-y={-H} raycast={noRay}><circleGeometry args={[0.8, 36]} /><meshStandardMaterial color={PAL.cream} emissive={PAL.lampSoft} emissiveIntensity={0.5} /></mesh>
      {[hm, mm].map((r, i) => <mesh key={i} ref={r} position-x={-0.02 - i * 0.01} raycast={noRay}><boxGeometry args={[0.012, i ? 1.2 : 0.8, i ? 0.04 : 0.07]} /><meshStandardMaterial color={PAL.rustDark} /></mesh>)}</group>
    <group ref={eye} position={[4164.6, 1.6, -1.8]}><mesh raycast={noRay}><sphereGeometry args={[0.34, 28, 20]} /><meshStandardMaterial color={PAL.cream} roughness={0.2} /></mesh><mesh position-z={0.3} material={mats.iris} raycast={noRay}><sphereGeometry args={[0.13, 20, 14]} /></mesh></group>
    {nodes.map(n => <mesh key={n.k} position={[n.x, 2.3, n.z]} material={n.m} raycast={noRay}><boxGeometry args={[0.08, 0.26, 0.9]} /></mesh>)}
    <mesh position={[V12.core[0], 3.7, V12.core[1]]} material={mats.glass} raycast={noRay}><cylinderGeometry args={[1.92, 1.92, 5.3, 44, 1, true]} /></mesh>
    <mesh ref={shield} position={[V12.core[0], 1, V12.core[1]]} material={mats.shield} raycast={noRay}><sphereGeometry args={[4, 36, 20, 0, PI * 2, 0, H]} /></mesh>
    <group ref={core} position={[V12.core[0], 0.72, 2.24]}><mesh material={mats.core} raycast={noRay}><icosahedronGeometry args={[0.2, 1]} /></mesh>{[0, 1].map(i => <mesh key={i} rotation={[H, i * 0.9, 0]} material={MP().gold} raycast={noRay}><torusGeometry args={[0.28, 0.018, 8, 28]} /></mesh>)}</group></>;
}
/** Школьная доска, тумба с афишами, правила, надпись на холодильнике */
function Pictures12() {
  const [board, rules, poster] = useMemo(() => [
    pic(1024, 340, g => { g.fillStyle = PAL.chalkboard; g.fillRect(0, 0, 1024, 340); g.fillStyle = PAL.lampCold; g.font = `500 44px ${FONT}`; g.fillText('Урок 29 214. Что такое дождь', 40, 66); g.font = `400 32px ${FONT}`; ['1. Дождь — это вода с неба.', '2. Небо — это потолок.', '3. Дождя не бывает.'].forEach((s, i) => g.fillText(s, 40, 140 + i * 56)); g.strokeStyle = PAL.lampCold; g.lineWidth = 4; for (let i = 0; i < 14; i++) { const x = 690 + (i % 7) * 40, y = 170 + (i > 6 ? 70 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 10, y + 40); g.stroke(); } g.beginPath(); g.ellipse(810, 110, 130, 40, 0, 0, 7); g.stroke(); }),
    pic(640, 800, g => { g.fillStyle = PAL.lampSky; g.fillRect(0, 0, 640, 800); g.strokeStyle = PAL.coral; g.lineWidth = 12; g.strokeRect(20, 20, 600, 760); g.fillStyle = PAL.navy; g.textAlign = 'center'; g.font = `700 54px ${FONT}`; g.fillText('ДОРОГИЕ ГОСТИ!', 320, 110); g.font = `500 40px ${FONT}`; ['Мы не бегаем.', 'Мы не достаём оружие.', 'Мы не шумим.', 'После 22:00 мы под крышей.'].forEach((s, i) => g.fillText(s, 320, 230 + i * 92)); g.fillStyle = PAL.coral; g.font = `700 40px ${FONT}`; g.fillText('Три замечания — и вам помогут', 320, 640); g.font = `400 30px ${FONT}`; g.fillText('Опекун', 320, 720); }),
    pic(512, 720, g => { g.fillStyle = PAL.navy; g.fillRect(0, 0, 512, 720); g.fillStyle = PAL.lampSoft; g.textAlign = 'center'; g.font = `700 70px ${FONT}`; g.fillText('ВАЛЬС', 256, 130); g.font = `500 36px ${FONT}`; g.fillText('каждый вечер · 19:00', 256, 200); g.fillText('дирижёр А. Ветошкин', 256, 610); g.lineWidth = 8; g.strokeStyle = PAL.lampSoft; g.beginPath(); g.arc(256, 380, 110, 0, 7); g.stroke(); g.beginPath(); g.moveTo(256, 380); g.lineTo(256, 300); g.moveTo(256, 380); g.lineTo(310, 400); g.stroke(); })], []);
  const I = ({ map, pos, rot, w, h }: { map: THREE.Texture; pos: V3; rot: number; w: number; h: number }) => <mesh position={pos} rotation-y={rot} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} emissive={PAL.cream} emissiveMap={map} emissiveIntensity={0.15} roughness={0.85} /></mesh>;
  return <><I map={board} pos={[4064, 1.7, -21.54]} rot={0} w={4.7} h={1.5} /><I map={rules} pos={[4028.4, 1.9, 7.68]} rot={PI} w={1.5} h={1.9} /><I map={rules} pos={[4030.32, 1.9, 4.4]} rot={H} w={1.5} h={1.9} />
    {[0, 1, 2].map(i => { const a = i * 2.1 + 0.4; return <I key={i} map={i === 1 ? rules : poster} pos={[4036.4 + Math.sin(a) * 0.52, 1.3, 4.6 + Math.cos(a) * 0.52]} rot={a} w={0.72} h={1} />; })}</>;
}
/** «Сотрудник месяца»: двадцать портретов одного и того же глаза вдоль лаборатории, рамки ровные. И правила тамбура Сада */
const MONTHS = ['Январь', 'Март', 'Июнь', 'Сентябрь', 'Ноябрь'];
function Portraits12() {
  const [heroes, still] = useMemo(() => [
    MONTHS.map((m, i) => pic(256, 340, g => { g.fillStyle = PAL.cream; g.fillRect(0, 0, 256, 340); g.strokeStyle = PAL.mustard; g.lineWidth = 12; g.strokeRect(10, 10, 236, 320); g.fillStyle = PAL.navy; g.textAlign = 'center'; g.font = `700 24px ${FONT}`; g.fillText('СОТРУДНИК МЕСЯЦА', 128, 52); g.beginPath(); g.arc(128, 152, 66, 0, 7); g.fillStyle = PAL.concrete; g.fill(); g.beginPath(); g.arc(128, 152, 26, 0, 7); g.fillStyle = PAL.amber; g.fill(); g.beginPath(); g.arc(128 + (i - 2) * 5, 152, 10, 0, 7); g.fillStyle = PAL.rustDark; g.fill(); g.fillStyle = PAL.navy; g.font = `600 30px ${FONT}`; g.fillText('ОПЕКУН', 128, 262); g.font = `400 22px ${FONT}`; g.fillText(`${m} ${2101 + i * 43}`, 128, 298); })),
    pic(700, 440, g => { g.fillStyle = PAL.cream; g.fillRect(0, 0, 700, 440); g.strokeStyle = PAL.hedge; g.lineWidth = 14; g.strokeRect(14, 14, 672, 412); g.fillStyle = PAL.hedge; g.textAlign = 'center'; g.font = `700 56px ${FONT}`; g.fillText('ПЕРЕД ВХОДОМ В САД', 350, 96); g.font = `400 34px ${FONT}`; ['Вытрите ноги.', 'Говорите тише.', 'Не называйте грядки по именам:', 'они откликаются.'].forEach((s, i) => g.fillText(s, 350, 176 + i * 58)); }),
  ], []);
  const P = ({ map, pos, rot, w, h }: { map: THREE.Texture; pos: V3; rot: number; w: number; h: number }) => <mesh position={pos} rotation-y={rot} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={0.8} /></mesh>;
  return <>{Array.from({ length: 20 }, (_, i) => { const n = i % 2, x = 4127.6 + (i >> 1) * 3.4; return DOORS12.some(q => q[1] === (n ? 2 : -2) && Math.abs(q[0] - x) < 1.3) ? null : <P key={i} map={heroes[i % 5]} pos={[x, 1.95, n ? 1.7 : -1.7]} rot={n ? PI : 0} w={0.5} h={0.66} />; })}
    <P map={still} pos={[4183.7, 2.1, 2.6]} rot={-H} w={1.7} h={1.07} /><Poster pos={[4174.2, 2.1, 3.7]} rot={PI} kind={2} s={1.3} /><Poster pos={[4174.2, 2.1, -3.7]} rot={0} kind={0} s={1.3} /></>;
}
function Colliders12() {
  const ms = useMemo(() => {
    const mat = basicMat({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    return [...V12_BOXES.map(b => { const h = Math.min(b.h, b.kind === 'wall' ? 10 : b.h); return add(b.x, h / 2, b.z, b.w, h, b.d); }), ...ROOMS12.map(r => add((r.x0 + r.x1) / 2, ceil12((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) + (r.id === 'street' ? -1 : 0.1), (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.2, r.z1 - r.z0)), add(4108, -0.1, 0, 220, 0.2, 60), ...DOORS12.map(([x, z, w, a]) => add(x, (DOOR + 0.2 + 10) / 2, z, a === 'x' ? w : 0.5, 10 - DOOR - 0.2, a === 'x' ? 0.5 : w))];
  }, []);
  return <group name="colliders12">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
function Person({ n }: { n: Npc }) {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { const f = net.quest.flags; g.current.visible = (!n.show || !!f[n.show]) && (!n.gone || !f[n.gone]); });
  return <group ref={g}><SNpc n={n} /></group>;
}
const PEOPLE = new Set(V12_DWELLERS.map(d => d.id));
const NUM = ROOMS12.filter(r => ['model', 'arch', 'zero', 'atelier', 'staff'].includes(r.id));
/** Всё Убежище 12 (внутри OnLevel 12) */
export function Vault12() {
  const people = useMemo(() => NPCS.filter(n => PEOPLE.has(n.id) && levelAt(n.x) === 12), []), sign = { bg: PAL.cream, ink: PAL.navy, edge: PAL.coral };
  return <group name="vault12">
    <Static make={makeShell} /><Static make={makeStreet} /><Static make={makeFurn} /><Static make={makeDecor} /><Ground12 /><Sky12 /><Dome /><Trees12 /><Models /><Live /><Pictures12 /><Portraits12 /><Colliders12 />
    {GATES12.map((g, i) => <Gate key={g.flag} i={i} />)}{people.map(n => <Person key={n.id} n={n} />)}
    {HOUSES.filter(h => h[4]).map(([x0, x1, s, , text]) => { const d = DOORS12.find(q => q[1] === s * 13 && q[0] > x0 && q[0] < x1), x = d ? d[0] : (x0 + x1) / 2; return <VaultSign key={text} text={text} pos={[x, 3.24, s * 12.7]} rot={s < 0 ? 0 : PI} w={Math.min(4.4, 0.24 * text.length + 0.8)} h={0.42} {...sign} />; })}
    <VaultSign text="УЛИЦА СЧАСТЬЯ" pos={[4029.7, 3.3, 0]} rot={-H} w={3.6} h={0.5} {...sign} /><VaultSign text="УБЕЖИЩЕ 12 · ВСЕ НА МЕСТЕ" pos={[4013.7, 3.6, 0]} rot={-H} w={4.6} h={0.5} {...sign} /><VaultSign text="БЕЛЬЁ" pos={[4022, 3, -7.7]} w={1.4} h={0.32} {...sign} /><VaultSign text="ПОТЕРЬ: 0" pos={[4030.3, 5, 0]} rot={H} w={4} h={0.8} {...sign} />
    {NUM.map(r => { const n = r.z0 < -2.1, d = DOORS12.find(q => q[1] === (n ? -2 : 2) && q[0] > r.x0 && q[0] < r.x1)!; return <VaultSign key={r.id} text={r.name.toUpperCase()} pos={[d[0], 2.98, n ? -1.72 : 1.72]} rot={n ? 0 : PI} w={2.4} h={0.32} {...sign} />; })}
    <VaultSign text="САД · ТИШЕ, ОНИ СПЯТ" pos={[4183.7, 3.2, 0]} rot={-H} w={3.6} h={0.42} {...sign} /><VaultSign text="ЭКЗАМЕН" pos={[4159.7, 2.98, 0]} rot={-H} w={1.7} h={0.32} {...sign} />
    <Poster pos={[4020, 2, 7.68]} rot={PI} kind={0} s={1.3} /><Poster pos={[4010.4, 2.2, 4.68]} rot={PI} kind={2} s={1.3} /><Stencil text="ЖИТЕЛЯМ НЕ ВХОДИТЬ" pos={[4060, 1.7, -22.32]} rot={[0, PI, 0]} w={3} h={0.4} color={PAL.rust} /><Stencil text="ЗАПАСНЫЕ 1–11" pos={[4040, 1.7, -25.68]} rot={[0, 0, 0]} w={2.2} h={0.34} color={PAL.mustard} />
  </group>;
}
export function Flags12() { useFrame(() => { setV12(net.quest.flags); }); return null; }

// ——— снаружи: белый портал в холме. Семьдесят лет песка, а он белый: Опекун моет его каждое утро ———
const E12 = { x: V12.door.x, z: V12.door.z - 1 }, HILL12 = VAULT_ENTRANCES['12'].boxes.slice(0, 3), SHRUBS: P[] = [-5.4, -4.2, 5.6, 6.8].map((k, i) => [E12.x + k, E12.z + 5.6 + (i % 2) * 0.4, i, 1.1]), ROCKS12: P[] = [[E12.x - 7.4, E12.z + 1.4, 0.4, 0.8], [E12.x + 7.8, E12.z + 0.8, 2, 0.9], [E12.x + 4.6, E12.z - 6, 3, 0.8]];
const portal = (b: Build) => {
  b.fresh = true; const o = on(b, E12.x, E12.z, 0);
  o.box('limeNew', 0, 2.6, 0.9, 7.4, 5.2, 2.2).box('white', 0, 5.3, 1.1, 8.2, 0.3, 3).box('mintNew', 0, 4.95, 2.05, 7.4, 0.3, 0.1);
  for (const s of [-1, 1]) o.box('white', s * 3.3, 2.5, 2.1, 0.7, 5, 0.6).cyl('white', s * 3.3, 5.75, 1.9, 0.06, 0.8).ball('lamp', s * 3.3, 6.3, 1.9, 0.26);
  o.ring('gold', 0, 2.15, 2.06, 1.95, 0.1); o.box('white', 0, 0.06, 4, 5, 0.12, 4.4); for (let i = 0; i < 9; i++) o.box('white', 0, 0.03, 7 + i * 1.1, 2.4, 0.06, 0.9);
  b.cyl('white', 1240.2, 0.3, -166.2, 0.24, 0.6).cyl('white', 1240.2, 2, -166.2, 0.07, 3.6).torus('gold', 1240.2, 3.6, -166.2, 0.2, 0.03, [H, 0, 0]).sphere('lamp', 1240.2, 3.95, -166.2, 0.26);   // фонарь и клумбы: их тоже моют
  for (const x of [1236.4, 1251.6]) { b.box('white', x, 0.26, -163.4, 2.4, 0.56, 1).box('soil', x, 0.56, -163.4, 2.16, 0.06, 0.78); for (let i = 0; i < 9; i++) b.sprout(x - 0.92 + i * 0.23, 0.58, -163.4 + (i % 3 - 1) * 0.22, 0.34, i % 2 ? 'red' : 'gold', 5); }
  o.box('white', 4.4, 0.6, 3.1, 0.5, 1.2, 0.4).box('mintNew', 4.4, 1.3, 3.2, 0.7, 0.5, 0.3, [-0.5, 0, 0]); for (let i = 0; i < 6; i++) o.box('gold', 4.18 + (i % 3) * 0.22, 1.38 + (i > 2 ? -0.1 : 0.06), 3.34 + (i > 2 ? 0.05 : -0.03), 0.16, 0.03, 0.1, [-0.5 + H, 0, 0]);
};
const leaf12 = (b: Build) => { b.fresh = true; const o = on(b, E12.x, E12.z, 0); o.cyl('white', 0, 2.15, 2.12, 1.86, 0.3, [H, 0, 0], 1.86, 40).ring('mintNew', 0, 2.15, 2.28, 1.4, 0.08).cyl('gold', 0, 2.15, 2.3, 0.42, 0.12, [H, 0, 0], 0.42, 28); for (let i = 0; i < 12; i++) { const a = i * PI / 6; o.box('white', Math.cos(a) * 1.9, 2.15 + Math.sin(a) * 1.9, 2.1, 0.32, 0.3, 0.28, [0, 0, a]); } };
export function Surface12() {
  const door = useRef<THREE.Group>(null!), rock = useMemo(() => pbr('gravelly_sand', 3, { proj: true, color: PAL.sand }), []);
  useFrame((_, dt) => { door.current.position.x = THREE.MathUtils.damp(door.current.position.x, flag('m13_door') ? 2.7 : 0, 1.4, dt); door.current.visible = door.current.position.x < 2.6; });
  return <><EarthBank boxes={HILL12} mat={rock} /><Static make={portal} /><group ref={door}><Static make={leaf12} /></group>
    <mesh position={[E12.x, 2.15, E12.z + 2.03]} raycast={noRay}><circleGeometry args={[1.84, 40]} /><meshStandardMaterial color={PAL.lampCold} emissive={PAL.lampCold} emissiveIntensity={0.9} /></mesh>
    <Inst name="shrub_02" list={SHRUBS} /><Inst name="namaqualand_boulder_05" list={ROCKS12} />
    <VaultSign text="УБЕЖИЩЕ 12" pos={[E12.x, 4.5, E12.z + 2.02]} w={3.2} h={0.5} bg={PAL.cream} ink={PAL.navy} edge={PAL.coral} /><VaultSign text="ДОБРО ПОЖАЛОВАТЬ ДОМОЙ" pos={[E12.x, 5.3, E12.z + 2.5]} w={4.6} h={0.26} bg={PAL.cream} ink={PAL.coral} edge={PAL.coral} /></>;
}
