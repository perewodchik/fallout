// Убежище 163 «Сладкий Сон» (уровень 8, x 2800–2900): вид. Стены, точки E и мебель — packages/shared/src/vaults/v163.ts, механики — Dream163.ts на сервере.
// Лестница из подвала клуба, приёмная под санаторий, зал на 64 капсулы с нарисованным небом, пультовая и капсула Кречета за решёткой,
// с юга генераторная, медпост «Нянек», лаборатория и серверная с «сердцем сна», с севера комнаты персонала, комната отдыха и склад.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GRATE163, PODS163, ROOMS163, V163, V163_BOXES, ceil163, levelAt, setV163, type Box, type Pod163 } from '@db/shared';
import { net } from './net';
import { lampOf } from './lights';
import { VaultSign } from './VaultSign';
import { PAL } from './style/palette';
import { Build, M, MP, Static, Stencil, Poster, doorway, tube, wall, wallsIn, type Mat, type Style } from './Vault';
import { on } from './Points';
import { useVaultsState } from './VaultsExtra';

const noRay = () => {}, H = Math.PI / 2, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
export function pic(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const CLEAN: Style = { h: 4.2, low: 'teal', up: 'cream', rib: 3, dado: 1.2, door: 2.6 };
const TECH: Style = { h: 4.2, low: 'green', up: 'tech', rib: 2.4, dado: 1, door: 2.6 };
const styleAt = (x: number, z: number): Style => z > 13 ? TECH : CLEAN;

type Rect = [number, number, number, number, Mat];
const FLOOR: Record<string, Mat> = { gen: 'floorTech', med: 'kafel', lab: 'kafel', heart: 'floorTech', mess: 'checker', store: 'concrete' };
const RECTS: Rect[] = [
  [2802, 2810, -4, 4, 'concrete'], [2810, 2826, -8, 8, 'checker'], [2826, 2866, -13, 13, 'tile'], [2866, 2880, -7, 7, 'floorTech'], [2880, 2887, -4, 4, 'black'],
  [2826, 2866, 13, 17, 'tile'], [2826, 2866, -17, -13, 'tile'], ...ROOMS163.map((r): Rect => [r.x0, r.x1, r.z0, r.z1, FLOOR[r.id] ?? 'wood']),
];
const DOORS: [number, number, number, 'x' | 'z'][] = [[2810, 0, 3, 'z'], [2826, 0, 3.6, 'z'], [2866, 0, 3, 'z'], [2880, 0, 3, 'z'], [2846, -13, 2.4, 'x'], [2846, 13, 2.4, 'x'], ...ROOMS163.map((r): [number, number, number, 'x'] => [r.door, r.south ? 17 : -17, 1.8, 'x'])];
const TUBES: [number, number, Mat][] = [[2806, 0, 'lamp'], [2814, 0, 'lamp'], [2821, 0, 'lamp'], ...[2832, 2846, 2860].flatMap((x): [number, number, Mat][] => [[x, 15, 'cold'], [x, -15, 'lamp']]), ...ROOMS163.map((r): [number, number, Mat] => [r.door, (r.z0 + r.z1) / 2, r.south ? 'cold' : 'lamp']), [2870, 3.4, 'cold'], [2876, 3.4, 'cold']];
const overH = (x: number, z: number) => Math.max(ceil163(x + 0.7, z), ceil163(x - 0.7, z), ceil163(x, z + 0.7), ceil163(x, z - 0.7));

/** Куда обращено изголовье: капсулы стоят ногами к проходу */
const footOf = (p: Pod163) => p.z === -10.2 || p.z === 5 ? 1 : -1;
function pod(b: Build, p: Pod163) {
  const o = on(b, p.x, p.z, footOf(p) > 0 ? 0 : Math.PI);   // z+ — ноги
  o.box('cream', 0, 0.3, 0, 1.12, 0.6, 2.2).box('teal', 0, 0.16, 0, 1.18, 0.14, 2.26).box('steel', 0, 0.62, 0, 1.14, 0.05, 2.22);
  o.box('cream', 0, 0.85, -1.02, 1.1, 0.5, 0.18).box('black', 0, 0.95, -0.92, 0.5, 0.18, 0.02).box(p.dark ? 'red' : p.free ? 'amber' : 'grow', 0, 0.95, -0.905, p.dark ? 0.08 : 0.42, 0.04, 0.01);
  for (const s of [-1, 1]) o.cyl('copper', s * 0.5, 0.62, 0, 0.025, 2, [H, 0, 0]);
  o.cyl('black', 0.35, 0.04, -1.35, 0.04, 0.6, [H, 0, 0.3]);
  if (p.dark) { o.box('black', 0, 0.68, 0.05, 0.86, 0.04, 1.8); return; }
  o.box('white', 0, 0.7, 0.05, 0.84, 0.1, 1.84).box('cloth', 0, 0.79, -0.68, 0.5, 0.1, 0.3);
  if (!p.free) {   // спящий под простынёй: голова, плечи, ноги
    const fem = hash(p.n, 3) > 0.5; o.ball('skin', 0, 0.9, -0.66, 0.12); o.ball(fem ? 'wood' : 'dark', 0, 0.93, -0.72, 0.125);
    o.cyl('white', 0, 0.84, -0.2, 0.2, 0.7, [H, 0, 0], 0.17).cyl('white', 0, 0.82, 0.45, 0.17, 0.75, [H, 0, 0], 0.11); o.box('teal', 0, 0.86, 0.15, 0.74, 0.05, 0.14);
    for (const s of [-0.12, 0.12]) o.box(['red', 'teal', 'wood', 'yellow'][p.n % 4] as Mat, s, 0.03, 1.45 + hash(p.n, s) * 0.1, 0.1, 0.06, 0.26, [0, (hash(p.n, 5) - 0.5) * 0.7, 0]);   // тапочки ждут
  }
}
function furniture(b: Build, f: Box) {
  const { x, z, w, d, h } = f, top = (m: Mat) => b.box(m, x, h - 0.03, z, w + 0.06, 0.06, d + 0.06);
  switch (f.kind) {
    case 'capsule': return;
    case 'desk': b.box('wood', x, (h - 0.06) / 2, z, w - 0.1, h - 0.06, d - 0.1); top('cream'); break;
    case 'bench2': b.box('teal', x, h * 0.6, z, w, 0.3, d); b.box('teal', x + (w < d ? Math.sign(x - 2846) * 0.3 : 0), h + 0.2, z + (w > d ? Math.sign(z) * 0.36 : 0), w > d ? w : 0.16, 0.5, w > d ? 0.16 : d); for (const k of [-0.45, 0.45]) b.box('rib', x + (w > d ? k * w : 0), 0.12, z + (w > d ? 0 : k * d), 0.08, 0.24, 0.08); break;
    case 'tub': b.cyl('orange', x, h * 0.3, z, w * 0.36, h * 0.6, undefined, w * 0.46); b.cyl('wood', x, h, z, 0.05, 1.2); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.box('leaf', x + Math.sin(a) * 0.42, h + 0.62 - (i % 2) * 0.1, z + Math.cos(a) * 0.42, 0.16, 0.02, 0.95, [0.5, a, 0]); } break;
    case 'board': b.box('wood', x, h / 2 + 0.3, z, w, h - 0.6, d); b.box('felt', x, h / 2 + 0.3, z + (z < 0 ? d / 2 + 0.01 : -d / 2 - 0.01), w - 0.16, h - 0.76, 0.02); break;
    case 'locker': b.box('blue', x, h / 2, z, w, h, d); b.box('rib', x, h - 0.08, z, w + 0.03, 0.08, d + 0.03); if (w > d) b.box('dark', x, h / 2, z + (z < 2000 && z > 0 ? -1 : 1) * (d / 2 + 0.005), 0.03, h - 0.3, 0.01); break;
    case 'bed': b.box('rib', x, 0.28, z, w, 0.1, d); b.box('white', x, 0.42, z, w - 0.06, 0.18, d - 0.06); b.box('cloth', x, 0.56, z - d * 0.36, w - 0.3, 0.1, 0.36); b.box('teal', x, 0.52, z + d * 0.16, w - 0.02, 0.06, d * 0.55); break;
    case 'crate': b.box('crateBox', x, h / 2, z, w, h, d); if (h > 1.2) b.box('crateBox', x + 0.2, h + 0.3, z, w * 0.6, 0.6, d * 0.7, [0, 0.2, 0]); break;
    case 'console': { b.box('teal', x, h / 2, z, w, h, d); b.box('cream', x, h + 0.03, z + 0.06, w + 0.08, 0.08, d + 0.05, [0.12, 0, 0]); for (let i = 0; i < 26; i++) b.cyl((['red', 'amber', 'copper', 'grow', 'yellow'] as Mat[])[i % 5], x - w / 2 + 0.3 + i * (w - 0.6) / 25, h + 0.1, z + 0.1 + (i % 3) * 0.14, 0.03, 0.05); b.cyl('steel', x, h + 0.25, z + 0.3, 0.012, 0.4); b.sphere('dark', x, h + 0.48, z + 0.3, 0.055); break; }
    case 'terminal': b.box('tech', x, h * 0.35, z, w, h * 0.7, d); b.box('cream', x, h * 0.82, z, w * 0.8, h * 0.36, d * 0.7); b.box('black', x, h * 0.84, z - d * 0.36, w * 0.6, h * 0.24, 0.02); b.box('grow', x, h * 0.84, z - d * 0.375, w * 0.5, 0.03, 0.01); break;
    case 'safe': b.box('dark', x, h / 2, z, w, h, d); b.cyl('steel', x, h * 0.6, z - d / 2 - 0.03, 0.2, 0.05, [H, 0, 0], 0.2, 20); break;
    case 'valve': b.box('tech', x, h / 2, z, w, h, d); b.box('hazard', x, h + 0.02, z, w, 0.06, d); break;   // лампа узла — Nodes
    case 'turbine': b.box('rib', x, 0.25, z, w, 0.5, d); b.cyl('green', x, 1.05, z, 0.75, w * 0.9, [0, 0, H], 0.75, 24); for (let i = 0; i < 5; i++) b.torus('dark', x - w * 0.36 + i * w * 0.18, 1.05, z, 0.77, 0.03, [0, H, 0]); b.cyl('red', x + w * 0.5, 1.05, z, 0.3, 0.16, [0, 0, H]); break;
    case 'tank': b.cyl('pipe', x, h / 2, z, w / 2, h, undefined, w / 2, 24); for (const y of [0.4, 1.3, 2.2]) b.torus('rust', x, y, z, w / 2 + 0.02, 0.04, [H, 0, 0]); break;
    case 'frame': b.box('steel', x, 0.1, z, w, 0.2, d); b.box('rib', x - w / 2 + 0.06, h / 2, z, 0.1, h, d); b.box('amber', x - w / 2 + 0.13, h - 0.3, z, 0.02, 0.1, d * 0.6); break;   // зарядка «Нянек»
    case 'server': b.box('dark', x, h / 2, z, w, h, d); for (let i = 0; i < 5; i++) { const s = Math.sign(2861 - x); b.box('rib', x + s * (w / 2 + 0.01), h / 2, z - d / 2 + 0.7 + i * 1.4, 0.02, h - 0.2, 1.26); for (let k = 0; k < 6; k++) b.box(hash(i, k) > 0.6 ? 'amber' : 'grow', x + s * (w / 2 + 0.03), 0.4 + k * 0.32, z - d / 2 + 0.4 + i * 1.4 + hash(k, i) * 0.6, 0.01, 0.03, 0.14); } break;
    case 'core': b.cyl('rib', x, 0.25, z, 1, 0.5, undefined, 0.9, 24); b.cyl('rib', x, h + 0.35, z, 0.7, 0.9, undefined, 0.9, 24); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.cyl('copper', x + Math.sin(a) * 0.95, h / 2 + 0.1, z + Math.cos(a) * 0.95, 0.04, h); } break;
    default: b.box('tech', x, h / 2, z, w, h, d);
  }
}
function make163(b: Build) {
  for (const w of wallsIn(w => levelAt(w.x) === 8)) wall(b, w, { ...styleAt(w.x, w.z), h: overH(w.x, w.z) });
  for (const [x, z, w, a] of DOORS) doorway(b, x, z, w, a, { ...styleAt(x, z), h: overH(x, z) });
  for (const [x0, x1, z0, z1, m] of RECTS) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = ceil163(cx, cz); b.box(m, cx, -0.05, cz, x1 - x0 + 0.5, 0.1, z1 - z0 + 0.5, undefined, m === 'wood' ? 1.4 : 1.2); if (h < 6) b.box('ceil', cx, h + 0.08, cz, x1 - x0 + 0.5, 0.16, z1 - z0 + 0.5); }
  for (const f of V163_BOXES) if (levelAt(f.x) === 8 && f.kind !== 'wall') furniture(b, f);
  for (const p of PODS163) pod(b, p);
  for (const [x, z, m] of TUBES) tube(b, x, ceil163(x, z) - 0.1, z, 1.4, true, m);
  decor(b);
}
function decor(b: Build) {
  const P = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, r?: [number, number, number]) => b.box(m, x, y, z, w, h, d, r);
  for (let i = 0; i < 12; i++) P('concrete', 2802.6 + i * 0.12, 0.14 + (11 - i) * 0.3, 2.6 - i * 0.02, 0.34, 0.28, 2.2);   // ступени наверх, в клуб
  for (const s of [1.4, 3.6]) b.cyl('steel', 2803.4, 2.3, s, 0.03, 3.4, [0, 0, 0.9]);
  // приёмная: ковёр-солнце, чемоданы, колокольчик и журнал на стойке
  b.cyl('yellow', 2818, 0.008, 0, 1.6, 0.012, undefined, 1.6, 40); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; P('orange', 2818 + Math.sin(a) * 2.5, 0.008, Math.cos(a) * 2.5, 0.22, 0.012, 1.2, [0, a, 0]); }
  [[2811.2, 5.4, 0.3], [2811.4, 6.2, -0.2], [2812.1, 5.9, 0.9], [2823.6, -7.2, 0.1], [2823, -6.7, 0.7]].forEach(([x, z, r], i) => { P((['wood', 'red', 'blue'] as Mat[])[i % 3], x, 0.28, z, 0.75, 0.52, 0.26, [0, r, 0]); P('copper', x, 0.57, z, 0.22, 0.05, 0.05, [0, r, 0]); });
  b.cyl('gold', 2817, 1.16, -5.7, 0.07, 0.07, undefined, 0.02); P('white', 2818.2, 1.13, -5.8, 0.5, 0.03, 0.36); P('teal', 2819.6, 1.3, -6.1, 0.4, 0.36, 0.3);
  // зал: дорожка посередине, балки под небом, медные магистрали вдоль рядов
  P('teal', 2846, 0.006, 0, 39, 0.012, 2.6); for (const s of [-1.35, 1.35]) P('yellow', 2846, 0.008, s, 39, 0.012, 0.08);
  for (const x of [2832, 2839, 2846, 2853, 2860]) { P('cream', x, 6.36, 0, 0.36, 0.28, 25.6); for (const z of [-7.6, 0, 7.6]) { b.cyl('steel', x, 5.9, z, 0.02, 0.8); b.cyl('cream', x, 5.4, z, 0.5, 0.26, undefined, 0.16, 24); b.cyl('lamp', x, 5.29, z, 0.4, 0.04, undefined, 0.4, 24); } }
  for (const z of [-11.6, -3.6, 3.6, 11.6]) { b.pipe('copper', 2828, z, 2864, z, 0.09, 0.05); b.pipe('black', 2828, z + 0.14, 2864, z + 0.14, 0.06, 0.035, false); }
  // пультовая: кресло, кружка, папки; сиротливый плед на спинке
  const c = on(b, 2873, -3.4, Math.PI); c.cyl('rib', 0, 0.25, 0, 0.05, 0.5).box('wine', 0, 0.5, 0, 0.56, 0.1, 0.54).box('wine', 0, 0.9, -0.26, 0.56, 0.7, 0.1).box('teal', 0.05, 1.1, -0.2, 0.5, 0.36, 0.04, [0.1, 0, 0]);
  b.cyl('white', 2876.4, 1.22, -5.5, 0.045, 0.1); for (let i = 0; i < 7; i++) P((['red', 'cream', 'blue'] as Mat[])[i % 3], 2873.4 + i * 0.09, 2.3, 6.2, 0.07, 0.34, 0.26);
  b.pipe('red', 2867, 5.9, 2880, 5.9, 4.6, 0.1); b.pipe('copper', 2867, -6.4, 2880, -6.4, 4.5, 0.07);
  // капсула Кречета: одна, в темноте
  const k = on(b, 2884.2, 0, -H); k.box('dark', 0, 0.35, 0, 1.4, 0.7, 2.3).box('red', 0, 0.72, 0, 1.42, 0.05, 2.32).box('black', 0, 1.2, -1.25, 1.4, 1.6, 0.2).box('red', 0, 1.6, -1.14, 0.7, 0.06, 0.02).box('white', 0, 0.8, 0.1, 0.9, 0.12, 1.9).ball('skin', 0, 1, -0.62, 0.12).ball('white', 0, 1.03, -0.68, 0.125).cyl('white', 0, 0.94, -0.1, 0.2, 0.8, [H, 0, 0], 0.16).box('red', 0.2, 0.99, -0.2, 0.06, 0.16, 0.16);
  for (const s of [-1.4, 1.4]) b.pipe('red', 2881, s * 2, 2886.6, s * 2, 3.4, 0.08);
  // генераторная и коридоры: кабели, лужа масла; лаборатория: банки, кресло с ремнями; комната отдыха: радиола, домино
  P('black', 2831, 0.005, 23.6, 2, 0.008, 1.2, [0, 0.4, 0]); b.pipe('yellow', 2827, 25.6, 2837, 25.6, 3.4, 0.08); b.pipe('black', 2828, 20, 2828, 25, 3.2, 0.06, false); b.pipe('copper', 2827, 16.6, 2865, 16.6, 3.8, 0.06); b.pipe('pipe', 2827, -16.6, 2865, -16.6, 3.8, 0.06);
  for (let i = 0; i < 8; i++) { const x = 2847.2, z = 20 + i * 0.42; b.cyl('glass', x, 1.64, z, 0.1, 0.28); b.cyl(i % 2 ? 'amber' : 'grow', x, 1.58, z, 0.07, 0.12); }
  P('wine', 2852.6, 0.75, 21.6, 0.9, 0.1, 1.2); P('wine', 2852.6, 1.15, 22.2, 0.9, 0.8, 0.1); for (const s of [-0.36, 0.36]) P('wood', 2852.6 + s, 0.95, 21.5, 0.1, 0.08, 0.6); b.cyl('steel', 2852.6, 2, 22.5, 0.03, 1.6); b.torus('copper', 2852.6, 1.75, 21.9, 0.2, 0.02, [H, 0, 0]);
  for (let i = 0; i < 9; i++) P('white', 2848.3 + hash(i, 1) * 1.4, 0.785, -21.8 + hash(i, 2) * 0.8, 0.1, 0.02, 0.05, [0, hash(i, 3) * 3, 0]); P('wood', 2849, 1.1, -24.6, 0.9, 0.36, 0.4); b.cyl('amber', 2848.8, 1.12, -24.38, 0.06, 0.02, [H, 0, 0]); for (const [x, z] of [[2848, -20.2], [2850, -20.2], [2849.6, -22.6]]) { b.cyl('wood', x, 0.24, z, 0.04, 0.48); b.cyl('teal', x, 0.5, z, 0.2, 0.06); }
  // следы смены: халат на крюке, чашка с остывшим чаем, журнал снов с ручкой, тапочки
  P('steel', 2822.6, 1.72, -7.7, 0.5, 0.05, 0.05); P('white', 2822.6, 1.2, -7.64, 0.46, 0.96, 0.1); for (const s of [-1, 1]) P('white', 2822.6 + s * 0.27, 1.36, -7.64, 0.1, 0.62, 0.09, [0, 0, s * 0.08]); P('red', 2822.72, 1.42, -7.585, 0.1, 0.03, 0.01); P('red', 2822.72, 1.42, -7.585, 0.03, 0.1, 0.01);
  b.cyl('white', 2816.3, 1.16, -5.75, 0.04, 0.09, undefined, 0.048, 16); b.cyl('rust', 2816.3, 1.19, -5.75, 0.038, 0.01, undefined, 0.038, 16); b.cyl('white', 2816.3, 1.112, -5.75, 0.08, 0.012, undefined, 0.09, 18); b.cyl('blue', 2818.42, 1.16, -5.75, 0.007, 0.16, [H, 0, 0.5]);
  for (const x of [2826, 2832, 2838]) { P('wine', x + 3, 0.008, -21, 1.6, 0.012, 2.4); P('cream', x + 2.4, 0.9, -24.4, 0.2, 0.28, 0.02); P('lamp', x + 2.7, 0.9, -24.5, 0.1, 0.16, 0.1); }
}

/** Небо на потолке и утро на стенах: краска двухсотлетней давности, местами облезла */
function Murals() {
  const sky = useMemo(() => pic(1024, 640, g => { const l = g.createLinearGradient(0, 0, 1024, 0); l.addColorStop(0, '#6fa7c6'); l.addColorStop(1, '#a9c9cf'); g.fillStyle = l; g.fillRect(0, 0, 1024, 640); for (let i = 0; i < 46; i++) { const x = hash(i, 1) * 1024, y = hash(i, 2) * 640; for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(245,240,225,.28)'; g.beginPath(); g.ellipse(x + (k - 3) * 22, y + hash(i, k) * 14, 34, 16, 0, 0, 7); g.fill(); } }
    // потёки начинаются у балок (они поперёк зала) и рвутся неровным краем; рядом отстала краска — видна светлая грунтовка с тёмной кромкой
    for (let i = 0; i < 34; i++) { const bx = [153, 332, 512, 691, 870][i % 5] + (hash(i, 6) - 0.5) * 16, y = hash(i, 7) * 640, side = hash(i, 8) > 0.5 ? 1 : -1, len = 24 + hash(i, 9) * 74, wd = 8 + hash(i, 10) * 26; const l2 = g.createLinearGradient(bx, 0, bx + side * len, 0); l2.addColorStop(0, 'rgba(96,74,50,.5)'); l2.addColorStop(1, 'rgba(96,74,50,0)'); g.fillStyle = l2; g.beginPath(); g.moveTo(bx, y - wd / 2); for (let k = 1; k <= 7; k++) g.lineTo(bx + side * len * k / 7, y - wd / 2 * (1 - k / 9) + (hash(i, k) - 0.5) * 11); for (let k = 7; k >= 0; k--) g.lineTo(bx + side * len * k / 7, y + wd / 2 * (1 - k / 9) + (hash(k, i) - 0.5) * 11); g.fill(); }
    for (let i = 0; i < 22; i++) { const x = hash(i, 11) * 1024, y = hash(i, 12) * 640, q = 7 + hash(i, 13) * 20; g.beginPath(); for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283, q2 = q * (0.55 + hash(i * 13 + k, 14) * 0.8); g.lineTo(x + Math.cos(a) * q2 * 1.5, y + Math.sin(a) * q2); } g.closePath(); g.fillStyle = 'rgba(214,204,178,.75)'; g.fill(); g.strokeStyle = 'rgba(70,58,44,.5)'; g.lineWidth = 2; g.stroke(); }
    }), []);
  const lake = useMemo(() => pic(1024, 300, g => { const l = g.createLinearGradient(0, 0, 0, 300); l.addColorStop(0, '#f1c56c'); l.addColorStop(0.5, '#f6e3b0'); l.addColorStop(0.52, '#3f88a2'); l.addColorStop(1, '#2a6076'); g.fillStyle = l; g.fillRect(0, 0, 1024, 300); g.fillStyle = '#fff1b8'; g.beginPath(); g.arc(512, 152, 74, Math.PI, 0); g.fill(); g.strokeStyle = '#f7d98a'; g.lineWidth = 10; for (let i = 1; i < 12; i++) { const a = Math.PI * i / 12; g.beginPath(); g.moveTo(512 - Math.cos(a) * 90, 152 - Math.sin(a) * 90); g.lineTo(512 - Math.cos(a) * 136, 152 - Math.sin(a) * 136); g.stroke(); }
    g.fillStyle = '#2f5a3a'; for (let i = 0; i < 40; i++) { const x = i * 27, h = 30 + hash(i, 1) * 46; if (Math.abs(x - 512) < 170) continue; g.beginPath(); g.moveTo(x - 15, 156); g.lineTo(x, 156 - h); g.lineTo(x + 15, 156); g.fill(); } g.fillStyle = '#f5ecd2'; g.textAlign = 'center'; g.font = `700 66px ${FONT}`; g.fillText('ДОБРОЕ УТРО!', 512, 252); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(120,112,96,${hash(i, 2) * 0.35})`; g.fillRect(hash(i, 3) * 1024, hash(i, 4) * 300, 4 + hash(i, 5) * 30, 2 + hash(i, 6) * 9); } }), []);
  return <><mesh position={[2846, 6.5, 0]} rotation-x={H} raycast={noRay}><planeGeometry args={[40, 26]} /><meshStandardMaterial map={sky} roughness={1} emissive="#ffffff" emissiveMap={sky} emissiveIntensity={0.22} /></mesh>
    <mesh position={[2865.7, 4.6, 0]} rotation-y={-H} raycast={noRay}><planeGeometry args={[11, 3.2]} /><meshStandardMaterial map={lake} roughness={0.9} emissive="#ffffff" emissiveMap={lake} emissiveIntensity={0.16} /></mesh></>;
}
/** Номера на капсулах — одна картинка на все 64 */
function Numbers() {
  const m = useMemo(() => {
    const map = pic(1024, 512, g => { g.textAlign = 'center'; g.textBaseline = 'middle'; for (const p of PODS163) { const i = p.n - 1, x = (i % 8) * 128, y = Math.floor(i / 8) * 64; g.fillStyle = p.dark ? '#3a3632' : '#efe6cf'; g.fillRect(x, y, 128, 64); g.fillStyle = p.dark ? '#a24a38' : '#23505a'; g.font = `700 50px ${FONT}`; g.fillText(String(p.n), x + 64, y + 34); } });
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
    PODS163.forEach((p, k) => { const s = footOf(p), z = p.z + s * 1.135, w = 0.24, h = 0.12, y = 0.4, u = ((p.n - 1) % 8) / 8, v = 1 - Math.floor((p.n - 1) / 8) / 8; for (const [a, c] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { pos.push(p.x + a * w * s, y + c * h, z); uv.push(u + (a + 1) / 16, v - (1 - c) / 16); nor.push(0, 0, s); } const o = k * 4; idx.push(o, o + 2, o + 1, o, o + 3, o + 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.7 })); mesh.raycast = noRay; return mesh;
  }, []);
  return <primitive object={m} />;
}
/** Стеклянные колпаки: дышат светом. Свободные подняты, пока в них не лёг игрок; закрытие смены открывает все */
function Lids() {
  const v = useVaultsState(), mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#bfeaf5', emissive: '#2f93b8', transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }), []), dim = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a5254', transparent: true, opacity: 0.6, roughness: 0.5, side: THREE.DoubleSide, depthWrite: false }), []);
  const geo = useMemo(() => new THREE.CylinderGeometry(0.5, 0.5, 2, 20, 1, false, -H, Math.PI).rotateX(H).rotateZ(Math.PI).translate(-0.5, 0, 0), []);
  const a = useRef<THREE.InstancedMesh>(null!), b = useRef<THREE.InstancedMesh>(null!), key = useRef(''), lit = PODS163.filter(p => !p.dark), dark = PODS163.filter(p => p.dark);
  useFrame(({ clock }) => {
    const f = net.quest.flags, gone = !!f.v163_collapsed; mat.emissiveIntensity = gone ? 0.02 : f.v163_glitch ? (Math.sin(clock.elapsedTime * 23) > 0.4 ? 0.6 : 0.05) : 0.35 + Math.sin(clock.elapsedTime * 1.2) * 0.18;
    const busy = new Set((v?.v163.dreamers ?? []).map(d => d.capsule)), k = [...busy].join() + !!f.v163_freed; if (k === key.current || !a.current || !b.current) return; key.current = k;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), put = (im: THREE.InstancedMesh, p: Pod163, i: number, open: boolean) => { q.setFromEuler(new THREE.Euler(0, 0, open ? -1.2 : 0)); im.setMatrixAt(i, m.compose(new THREE.Vector3(p.x + 0.5, 0.64, p.z), q, one)); };
    lit.forEach((p, i) => put(a.current, p, i, p.free ? !busy.has(p.n) : !!f.v163_freed)); dark.forEach((p, i) => put(b.current, p, i, false)); a.current.instanceMatrix.needsUpdate = b.current.instanceMatrix.needsUpdate = true;
  });
  return <><instancedMesh ref={a} args={[geo, mat, lit.length]} raycast={noRay} frustumCulled={false} /><instancedMesh ref={b} args={[geo, dim, dark.length]} raycast={noRay} frustumCulled={false} /></>;
}
/** «Нянька»: фартук, чепец, добрая лампа вместо лица. Одна встречает у входа, две ходят между рядами и поправляют подушки */
function Nanny({ path, wait }: { path: [number, number][]; wait: number }) {
  const g = useRef<THREE.Group>(null!), head = useRef<THREE.Group>(null!), st = useRef({ i: 0, t: wait }), make = useMemo(() => (b: Build) => {
    b.cyl('rib', 0, 0.12, 0, 0.34, 0.24, undefined, 0.3, 20); b.cyl('white', 0, 0.72, 0, 0.36, 1, undefined, 0.24, 20); b.box('teal', 0, 0.75, 0.26, 0.36, 0.7, 0.1, [-0.1, 0, 0]); b.box('red', 0, 0.98, 0.3, 0.16, 0.05, 0.03); b.box('red', 0, 0.98, 0.3, 0.05, 0.16, 0.03);
    for (const s of [-1, 1]) { b.cyl('steel', s * 0.32, 0.95, 0.12, 0.035, 0.55, [0.7, 0, s * 0.2]); b.sphere('white', s * 0.36, 0.76, 0.34, 0.07); }
  }, []), top = useMemo(() => (b: Build) => { b.sphere('white', 0, 0, 0, 0.22); b.cyl('white', 0, 0.16, -0.04, 0.2, 0.12, undefined, 0.24, 20); b.box('red', 0, 0.17, 0.2, 0.08, 0.03, 0.02); b.box('red', 0, 0.17, 0.2, 0.03, 0.08, 0.02); b.cyl('lamp', 0, 0, 0.19, 0.1, 0.06, [H, 0, 0]); }, []);
  useFrame(({ clock }, dt) => {
    const s = st.current, o = g.current; head.current.position.y = 1.42 + Math.sin(clock.elapsedTime * 1.7) * 0.015; head.current.rotation.y = Math.sin(clock.elapsedTime * 0.6 + path[0][1]) * 0.4; if (path.length < 2) { o.rotation.y = -H; return; }
    if (s.t > 0) { s.t -= dt; return; } const [x, z] = path[(s.i + 1) % path.length], dx = x - o.position.x, dz = z - o.position.z, d = Math.hypot(dx, dz); if (d < 0.1) { s.i = (s.i + 1) % path.length; s.t = 2.5; return; }
    const k = Math.min(d, dt * 0.7) / d; o.position.x += dx * k; o.position.z += dz * k; let a = Math.atan2(dx, dz) - o.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); o.rotation.y += a * Math.min(1, dt * 4);
  });
  // ходит, как житель: у жителей коробок нет, проверка мира их не режет
  return <group ref={g} position={[path[0][0], 0, path[0][1]]} userData={{ passable: true }}><Static make={make} /><group ref={head}><Static make={top} /></group></group>;
}
/** Мониторы пульта: номер смены, дата и сколько спят; «сердце сна»; лампы узлов; решётка Кречета */
function Monitors() {
  const v = useVaultsState(), n = v?.v163.dreamers.length ?? 0, f = v?.flags, out = String(f?.v163_outcome ?? 'none'), glitch = !!f?.v163_glitch, duty = v?.v163.dutyName ?? '', key = `${n}${out}${glitch}${duty}`;
  const map = useMemo(() => pic(1280, 360, g => {
    g.fillStyle = '#0a1210'; g.fillRect(0, 0, 1280, 360); const box = (i: number, a: string, b: string, c: string, col = '#8fe0c8') => { const x = 14 + i * 316; g.fillStyle = '#10221e'; g.fillRect(x, 14, 300, 332); g.fillStyle = col; g.textAlign = 'center'; g.font = `500 28px ${FONT}`; g.fillText(a, x + 150, 70); g.font = `700 ${b.length > 8 ? 44 : 84}px ${FONT}`; g.fillText(b, x + 150, 190); g.font = `500 26px ${FONT}`; g.fillText(c, x + 150, 290); };
    if (out === 'collapsed') { for (let i = 0; i < 4; i++) box(i, '', '—', 'НЕТ СИГНАЛА', '#566'); return; }
    box(0, 'СМЕНА НОМЕР', '31417', 'день: 15 июня'); box(1, 'СПЯТ', String((out === 'freed' ? 0 : 52) + n), out === 'freed' ? 'смена закрыта' : 'из 64 заселённых'); box(2, 'ДЕЖУРНЫЙ', duty ? duty.toUpperCase() : 'НЕТ', duty ? 'повязка на нём' : 'повязка снята', duty ? '#ff9a7a' : '#8fe0c8'); box(3, 'ПИТАНИЕ', glitch ? 'СБОЙ' : 'НОРМА', glitch ? 'три узла в генераторной' : 'сон устойчив', glitch ? '#ff6a4a' : '#8fe0c8');
    g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < 360; y += 4) g.fillRect(0, y, 1280, 2);
  }), [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <><mesh position={[2873, 2.7, -6.66]} raycast={noRay}><planeGeometry args={[8.6, 2.4]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={1.1} roughness={0.3} /></mesh><mesh position={[2873, 2.7, -6.72]} material={MP().dark} raycast={noRay}><boxGeometry args={[8.9, 2.7, 0.1]} /></mesh></>;
}
function Heart() {
  const s = useRef<THREE.Mesh>(null!), r = useRef<THREE.Group>(null!), mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a2208', emissive: '#ffb84a', emissiveIntensity: 2, roughness: 0.3 }), []);
  useFrame(({ clock }, dt) => { const dead = !!net.quest.flags.v163_collapsed, t = clock.elapsedTime, beat = Math.max(0, Math.sin(t * 2.4)) ** 6 + 0.6 * Math.max(0, Math.sin(t * 2.4 - 0.7)) ** 6; mat.emissiveIntensity = dead ? 0 : 1.2 + beat * 1.8; s.current.scale.setScalar(dead ? 0.8 : 1 + beat * 0.05); if (!dead) r.current.rotation.y += dt * 0.5; });
  return <group position={[2861, 1.9, 22]}><mesh ref={s} material={mat} raycast={noRay}><sphereGeometry args={[0.62, 28, 20]} /></mesh><group ref={r}>{[0, 1, 2].map(i => <mesh key={i} rotation={[i * 1.05, i * 0.7, 0]} material={MP().copper} raycast={noRay}><torusGeometry args={[0.8, 0.02, 8, 40]} /></mesh>)}</group></group>;
}
function Nodes() {
  const at: [number, number, number][] = [[2828, 1.65, 19], [2832, 1.65, 25.2], [2836.4, 1.65, 19.4]], mats = useMemo(() => at.map(() => new THREE.MeshStandardMaterial({ color: '#123', emissive: '#3aff8a', emissiveIntensity: 2 })), []);   // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }) => mats.forEach((m, i) => { const bad = !!net.quest.flags[`v163_node${i}`]; m.emissive.set(bad ? '#ff3a20' : '#3aff8a'); m.emissiveIntensity = bad ? (Math.sin(clock.elapsedTime * 9 + i) > 0 ? 3 : 0.2) : 1.6; }));
  return <>{at.map((p, i) => <mesh key={i} position={p} material={mats[i]} raycast={noRay}><sphereGeometry args={[0.13, 14, 10]} /></mesh>)}{['А', 'Б', 'В'].map((t, i) => <Stencil key={t} text={t} pos={[at[i][0], 1, i === 1 ? 24.73 : at[i][2] + 0.47]} rot={[0, i === 1 ? Math.PI : 0, 0]} w={0.5} h={0.5} />)}</>;
}
function Grate() {
  const g = useRef<THREE.Group>(null!); useFrame(() => { g.current.visible = !net.quest.flags.v163_grate; });
  return <group ref={g}>{Array.from({ length: 11 }, (_, i) => <mesh key={i} position={[GRATE163.x, 1.3, -1.4 + i * 0.28]} material={MP().steel} raycast={noRay}><cylinderGeometry args={[0.03, 0.03, 2.6, 8]} /></mesh>)}{[0.5, 1.4, 2.3].map(y => <mesh key={y} position={[GRATE163.x, y, 0]} material={MP().rib} raycast={noRay}><boxGeometry args={[0.08, 0.08, 3]} /></mesh>)}</group>;
}
/** Сбой: лампы зала мигают; сон разбит — едва тлеют */
function Flicker() {
  useFrame(({ clock }) => { const f = net.quest.flags, t = clock.elapsedTime; ['h163a', 'h163b', 'h163c', 'h163d'].forEach((n, i) => { const l = lampOf(n); if (!l) return; l.intensity = f.v163_collapsed ? 4 : f.v163_glitch ? (hash(Math.floor(t * 11), i) > 0.6 ? 16 : 2) : 20; l.color.set(f.v163_glitch ? '#ff8a6a' : '#e8f2ff'); }); });
  return null;
}
function Colliders163() {
  const ms = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    const out = V163_BOXES.filter(b => levelAt(b.x) === 8).map(b => add(b.x, Math.min(b.h, 7) / 2, b.z, b.w, Math.min(b.h, 7), b.d));
    for (const [x0, x1, z0, z1] of RECTS) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; out.push(add(cx, ceil163(cx, cz) + 0.1, cz, x1 - x0 + 0.5, 0.2, z1 - z0 + 0.5), add(cx, -0.1, cz, x1 - x0 + 0.5, 0.2, z1 - z0 + 0.5)); }
    return out;
  }, []);
  return <group name="colliders163">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}

/** Всё Убежище 163 наяву (внутри OnLevel 8) */
export function Vault163() {
  return <group name="vault163">
    <Static make={make163} top={4.2} /><Colliders163 /><Murals /><Numbers /><Lids /><Monitors /><Heart /><Nodes /><Grate /><Flicker />
    <Nanny path={[[2829, 0]]} wait={0} /><Nanny path={[[2829, -7.6], [2863, -7.6]]} wait={1} /><Nanny path={[[2863, 7.6], [2829, 7.6]]} wait={3} />
    <VaultSign text="ЛАГЕРЬ «УТРО»" pos={[2818, 2.9, -7.75]} rot={0} w={4.6} h={0.8} bg={PAL.rustDark} ink={PAL.cream} /><VaultSign text="ТИШЕ! ИДЁТ СОН" pos={[2825.75, 3.2, 0]} rot={-H} w={3.4} h={0.5} bg={PAL.rustDark} ink={PAL.cream} />
    <VaultSign text="НАВЕРХ, В КЛУБ" pos={[2809.75, 3.1, 0]} rot={-H} w={2.6} h={0.42} bg={PAL.rustDark} ink={PAL.cream} /><VaultSign text="ПУЛЬТОВАЯ" pos={[2865.75, 2.95, 0]} rot={-H} w={2.4} h={0.4} bg={PAL.rustDark} ink={PAL.cream} />
    <VaultSign text="ГЕНЕРАТОРНАЯ · МЕДПОСТ · ЛАБОРАТОРИЯ" pos={[2846, 3.1, 12.75]} rot={Math.PI} w={5.6} h={0.5} bg={PAL.rustDark} ink={PAL.cream} /><VaultSign text="ПЕРСОНАЛ · СКЛАД" pos={[2846, 3.1, -12.75]} rot={0} w={3.2} h={0.5} bg={PAL.rustDark} ink={PAL.cream} />
    {ROOMS163.map(r => <VaultSign key={r.id} text={r.name.toUpperCase()} pos={[r.door, 2.95, r.south ? 16.75 : -16.75]} rot={r.south ? Math.PI : 0} w={2.3} h={0.38} bg={PAL.rustDark} ink={PAL.cream} />)}
    <Poster pos={[2813, 2.1, 7.7]} rot={Math.PI} kind={0} s={1.2} /><Poster pos={[2822, 2.1, 7.7]} rot={Math.PI} kind={1} s={1.2} /><Poster pos={[2842, 2.1, -12.7]} kind={1} /><Poster pos={[2850, 2.1, 12.7]} rot={Math.PI} kind={0} />
  </group>;
}
/** Решётка, засов и места людей — в такт флагам, на любом уровне */
export function Flags163() { useFrame(() => setV163(net.quest.flags)); void V163; return null; }
