// Сон Убежища 163: целый лагерь «Утро» (уровень 9, x 3000–3100). Вечное 15 июня, чистые краски, озеро, лес, который повторяется.
// Что где стоит — packages/shared/src/vaults/v163.ts. У настоящих деревьев и кустов есть тень, у повторов нет: по ней их и различают.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BERRIES, DREAM, FAKE_TREES, HOUSES163, INTERACT, NPCS, REAL_TREES, V163_BOXES, ISO_DOOR, levelAt, type House163 } from '@db/shared';
import { flagOn, net } from './net';
import { Build, M, MP, Static, type Mat } from './Vault';
import { on } from './Points';
import { SNpc, Sign } from './Surface';
import { pic } from './Vault163';
import { useVaultsState } from './VaultsExtra';

const noRay = () => {}, H = Math.PI / 2;
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
const flag = (k: string) => !!net.quest.flags[k];

// ——— дома ———
export const ROOF: Record<string, Mat> = { '#a8442e': 'roofR', '#2f6a74': 'roofB', '#c98a2a': 'orange', '#e8e4d8': 'lime', '#8a8a86': 'rib' };
/** Дом с настоящими окнами и двускатной крышей; wall — краска стен. Так же построена студия «Волны». empty — дом брошен: часть окон заколочена, клумб нет */
export function house(b: Build, h: House163, wall?: Mat, floor: Mat = 'wood', empty = false) {
  const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, z0 = h.z - h.d / 2, z1 = h.z + h.d / 2, t = 0.3, W: Mat = wall ?? (h.id === 'club' || h.id === 'canteen' ? 'lime' : h.id === 'med' || h.id === 'iso' ? 'white' : 'mint');
  const side = (s: 'n' | 's' | 'e' | 'w') => {
    const X = s === 'n' || s === 's', a0 = X ? x0 : z0, a1 = X ? x1 : z1, fix = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1, out = s === 'n' || s === 'w' ? -1 : 1, mid = (a0 + a1) / 2;
    const bx = (m: Mat, a: number, y: number, l: number, hh: number, o = 0, d = t) => b.box(m, X ? a : fix + o * out, y, X ? fix + o * out : a, X ? l : d, hh, X ? d : l);
    const door = h.door === s, segs: [number, number][] = door ? [[a0 - t / 2, mid - 1], [mid + 1, a1 + t / 2]] : [[a0 - t / 2, a1 + t / 2]];
    if (door) { bx(W, mid, (h.h + 2.3) / 2, 2, h.h - 2.3); for (const k of [-1.05, 1.05]) bx('lime', mid + k, 1.2, 0.14, 2.4, 0, t + 0.12); bx('lime', mid, 2.36, 2.3, 0.16, 0, t + 0.12); }
    for (const [c0, c1] of segs) {
      const l = c1 - c0, n = h.id === 'iso' ? (l > 4 ? 1 : 0) : Math.floor(l / 2.6);
      if (!n) { bx(W, (c0 + c1) / 2, h.h / 2, l, h.h); } else {
        const step = l / n; bx(W, (c0 + c1) / 2, 0.5, l, 1); bx(W, (c0 + c1) / 2, (h.h + 2.2) / 2, l, h.h - 2.2);
        for (let i = 0; i <= n; i++) { const w = i === 0 || i === n ? step / 2 - 0.65 : step - 1.3; if (w > 0.02) bx(W, i === 0 ? c0 + w / 2 : i === n ? c1 - w / 2 : c0 + i * step, 1.6, w, 1.2); }
        for (let i = 0; i < n; i++) { const c = c0 + (i + 0.5) * step; bx('glass', c, 1.6, 1.3, 1.2, 0, 0.04); bx('lime', c, 1.6, 0.06, 1.2, 0, 0.08); bx('lime', c, 1.0, 1.5, 0.09, 0.1, 0.2); bx('lime', c, 2.2, 1.5, 0.12, 0.08, 0.12); for (const k of [-0.7, 0.7]) bx('lime', c + k, 1.6, 0.1, 1.3, 0.08, 0.1); if (empty && hash(c, fix) < 0.4) for (const [k, w] of [[1.28, 1.7], [1.62, 1.56], [1.95, 1.66]]) bx('wood', c + (k - 1.6) * 0.12, k, w, 0.17, 0.19, 0.05); }
      }
      bx('roofB', (c0 + c1) / 2, 0.14, l, 0.28, 0.02, t + 0.06);
    }
  };
  (['n', 's', 'e', 'w'] as const).forEach(side);
  b.box(floor, h.x, 0.01, h.z, h.w, 0.03, h.d); b.box('lime', h.x, h.h + 0.05, h.z, h.w + 0.3, 0.1, h.d + 0.3);
  // двускатная крыша: конёк вдоль длинной стороны, фронтоны дощатые
  const along = h.w >= h.d, L = (along ? h.w : h.d) + 1.1, S = (along ? h.d : h.w) / 2 + 0.6, up = S * 0.5, k = Math.atan2(up, S), len = Math.hypot(S, up), m = ROOF[h.roof] ?? 'roofR';
  for (const s of [-1, 1]) if (along) b.box(m, h.x, h.h + 0.1 + up / 2, h.z + s * S / 2, L, 0.12, len, [s * k, 0, 0], 1.2); else b.box(m, h.x + s * S / 2, h.h + 0.1 + up / 2, h.z, L, 0.12, len, [s * k, H, 0], 1.2);   // повёрнут, а не уложен поперёк: волны профлиста и шифера идут вниз по скату
  for (const s of [-1, 1]) { const tri = new THREE.Shape([new THREE.Vector2(-S + 0.45, 0), new THREE.Vector2(S - 0.45, 0), new THREE.Vector2(0, up - 0.22)]), g = new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }); b.add('lime', g, along ? [h.x + s * (h.w / 2), h.h + 0.1, h.z] : [h.x, h.h + 0.1, h.z + s * (h.d / 2) - 0.06], along ? [0, H, 0] : [0, 0, 0]); }
  // крыльцо и клумба у двери
  const dx = h.door === 'e' ? x1 + 0.9 : h.door === 'w' ? x0 - 0.9 : h.x, dz = h.door === 's' ? z1 + 0.9 : h.door === 'n' ? z0 - 0.9 : h.z, X = h.door === 'n' || h.door === 's'; b.box('wood', dx, 0.03, dz, X ? 2.6 : 1.6, 0.06, X ? 1.6 : 2.6);
  if (!empty) for (const s of [-1, 1]) { const fx = dx + (X ? s * 2.2 : 0), fz = dz + (X ? 0 : s * 2.2); b.box('lime', fx, 0.1, fz, X ? 1.6 : 0.7, 0.2, X ? 0.7 : 1.6); b.box('soil', fx, 0.2, fz, X ? 1.5 : 0.6, 0.04, X ? 0.6 : 1.5); for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.3, px = fx + (X ? a : (hash(i, h.x) - 0.5) * 0.4), pz = fz + (X ? (hash(i, h.z) - 0.5) * 0.4 : a); b.cyl('leaf', px, 0.33, pz, 0.015, 0.24); b.sphere((['red', 'yellow', 'white'] as Mat[])[i % 3], px, 0.47, pz, 0.07); } }
}
function furniture(b: Build) {
  for (const f of V163_BOXES) {
    if (levelAt(f.x) !== 9) continue; const { x, z, w, d, h } = f, put = (m: Mat, y: number, hh: number, o = 0) => b.box(m, x, y, z, w + o, hh, d + o);
    switch (f.kind) {
      case 'bed': put('lime', 0.28, 0.1); put('white', 0.42, 0.18, -0.06); b.box('cloth', x, 0.56, z - d * 0.34, w - 0.3, 0.1, 0.36); b.box((['teal', 'red', 'yellow', 'mint'] as Mat[])[Math.abs(Math.round(x)) % 4], x, 0.53, z + d * 0.16, w - 0.02, 0.06, d * 0.56); for (const s of [-1, 1]) { for (const k of [-1, 1]) b.cyl('lime', x + k * w * 0.48, 0.45, z + s * d / 2, 0.03, 0.9); for (const y of [0.5, 0.86]) b.cyl('lime', x, y, z + s * d / 2, 0.025, w, [0, 0, H]); for (const k of [-0.25, 0, 0.25]) b.cyl('lime', x + k * w, 0.68, z + s * d / 2, 0.015, 0.36); } break;
      case 'desk': if (h > 0.9 || w < 1.1) put('lime', (h - 0.05) / 2, h - 0.05, -0.08); else for (const a of [-1, 1]) for (const c of [-1, 1]) b.box('wood', x + a * (w / 2 - 0.1), (h - 0.05) / 2, z + c * (d / 2 - 0.1), 0.08, h - 0.05, 0.08); put('wood', h - 0.03, 0.06, 0.04); break;
      case 'bench': case 'bench2': if (x < 3030 && z > 20) { put('wood', h / 2, h); break; } put('wood', h, 0.08); for (const k of [-0.42, 0.42]) b.box('lime', x + (w > d ? k * w : 0), h / 2, z + (w > d ? 0 : k * d), w > d ? 0.1 : w - 0.1, h, w > d ? d - 0.1 : 0.1); break;
      case 'locker': put('mint', h / 2, h); put('lime', h, 0.06, 0.04); break;
      case 'safe': put('wood', 0.3, 0.6); b.box('red', x, 0.72, z, 0.5, 0.24, 0.34); b.box('gold', x - 0.26, 0.72, z, 0.02, 0.1, 0.1); break;
      case 'board': put('wood', 1.4, 2); b.box('white', x, 1.4, z - 0.12, w - 0.3, 1.7, 0.02); break;
      case 'tank': b.cyl('steel', x, 0.6, z, 0.55, 0.9, undefined, 0.6, 24); b.cyl('red', x, 1.06, z, 0.5, 0.02, undefined, 0.5, 24); b.cyl('steel', x + 0.3, 1.3, z, 0.02, 0.7, [0, 0, -0.5]); break;
    }
  }
}
/** Двор: линейка с флагом, трибуна, ворота-солнце, пирс, вышка, лодки, кострище, качели, дорожки */
function yard(b: Build) {
  const path = (x0: number, z0: number, x1: number, z1: number, w = 2.4) => { const l = Math.hypot(x1 - x0, z1 - z0); b.box('beach', (x0 + x1) / 2, 0.006, (z0 + z1) / 2, w, 0.02, l + w * 0.5, [0, Math.atan2(x1 - x0, z1 - z0), 0]); for (const s of [-1, 1]) for (let i = 0; i * 1.6 < l; i++) { const k = i * 1.6 / l, nx = (z1 - z0) / l, nz = -(x1 - x0) / l; b.box('lime', x0 + (x1 - x0) * k + nx * s * w * 0.54, 0.06, z0 + (z1 - z0) * k + nz * s * w * 0.54, 0.16, 0.14, 0.3, [0, Math.atan2(x1 - x0, z1 - z0) + 0.5, 0]); } };
  path(3050, 40, 3050, 20); path(3050, 5, 3050, -5); path(3034, 12, 3042, 12); path(3034, -1, 3066, -1); path(3066, 12, 3058, 12); path(3041, 27, 3048, 24); path(3052, 24, 3060, 27); path(3038, -1, 3038, -24); path(3062, -1, 3062, -22); path(3032, -16, 3038, -16); path(3068, -16, 3062, -16); path(3038, -21.5, 3062, -21.5); path(3050, -22, 3050, -28); path(3086, -12.4, 3086, -6); path(3086, -6, 3063, -6);
  b.box('asphaltY', 3050, 0.012, 12, 18, 0.02, 14); for (const s of [-1, 1]) b.box('lime', 3050, 0.024, 12 + s * 6.6, 17.4, 0.01, 0.14); for (let i = 0; i < 7; i++) b.box('lime', 3044 + i * 2, 0.024, 16.4, 0.5, 0.01, 0.1);
  b.cyl('lime', 3050, 0.2, 10, 0.8, 0.4, undefined, 0.7, 24); b.cyl('white', 3050, 4, 10, 0.06, 8); b.sphere('gold', 3050, 8.05, 10, 0.14); b.box('red', 3050, 0.22, 5.6, 4, 0.44, 1.2); b.box('lime', 3050, 0.46, 5.6, 4.1, 0.04, 1.3);
  for (const x of [3042, 3058]) { b.cyl('wood', x, 2.5, 4, 0.09, 5); for (const a of [0.5, -2.4]) b.add('steel', new THREE.CylinderGeometry(0.42, 0.1, 0.6, 20, 1, true), [x + Math.sin(a) * 0.4, 4.7, 4 + Math.cos(a) * 0.4], [H, a, 0]); }
  // ворота: арка с солнцем
  for (const s of [-1, 1]) { const x = 3050 + s * 3.6; b.box('lime', x, 1.7, 33, 0.8, 3.4, 0.8); b.box('red', x, 3.48, 33, 1, 0.16, 1); b.sphere('lime', x, 3.8, 33, 0.24); }
  b.torus('red', 3050, 3.3, 33, 3.5, 0.09, undefined, Math.PI); b.add('yellow', new THREE.CylinderGeometry(0.95, 0.95, 0.14, 36, 1, false, -H, Math.PI), [3050, 4.5, 33], [H, 0, 0]); for (let i = 0; i < 9; i++) { const a = (i + 0.5) / 9 * Math.PI; b.box(i % 2 ? 'yellow' : 'orange', 3050 + Math.cos(a) * 1.9, 4.5 + Math.sin(a) * 1.9, 33, 1.1, 0.14, 0.1, [0, 0, a]); }
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) b.box('lime', 3050 + s * (4.6 + i * 0.7), 0.6, 33, 0.1, 1.2, 0.05).box('lime', 3050 + s * (4.6 + i * 0.7), 0.8, 33, 0.7, 0.07, 0.04);
  // пирс и пляж
  b.box('beach', 3050, 0.002, -25.8, 74, 0.02, 6.4); for (let i = 0; i < 31; i++) b.box('wood', 3050, 0.07, -27.6 - i * 0.5, 4.6, 0.08, 0.44); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) b.cyl('wood', 3050 + s * 2.2, 0.15, -28.4 - i * 2.4, 0.1, 0.9);
  const t: [number, number] = [3064, -26.6]; for (const a of [-0.8, 0.8]) for (const c of [-0.8, 0.8]) b.cyl('lime', t[0] + a, 1.4, t[1] + c, 0.07, 2.8); b.box('red', t[0], 2.8, t[1], 2, 0.12, 2); b.box('lime', t[0], 4.2, t[1], 2.2, 0.1, 2.2); for (const a of [-0.9, 0.9]) for (const c of [-0.9, 0.9]) b.cyl('lime', t[0] + a, 3.5, t[1] + c, 0.04, 1.4); for (const a of [-0.95, 0.95]) b.box('red', t[0] + a, 3.4, t[1], 0.05, 0.4, 2); for (let i = 0; i < 7; i++) b.box('wood', t[0], 0.4 + i * 0.36, t[1] + 1.1, 0.6, 0.05, 0.05);
  b.torus('red', 3064.6, 1.7, -25.55, 0.3, 0.08); b.box('wood', 3064, 4.35, -26.2, 0.5, 0.16, 0.5); for (let i = 0; i < 9; i++) b.box('wood', 3064 + (hash(i, 1) - 0.5) * 0.5, 4.4, -26.2 + (hash(i, 2) - 0.5) * 0.5, 0.4, 0.02, 0.02, [0, i, 0.2]);
  const boat = (x: number, z: number, yaw: number, m: Mat) => { const o = on(b, x, z, yaw); for (const s of [-1, 1]) o.box(m, s * 0.5, 0.3, 0, 0.07, 0.44, 2.2, [0, 0, -s * 0.25]); o.box('wood', 0, 0.12, 0, 0.9, 0.06, 2.1).box(m, 0, 0.3, 1.12, 0.8, 0.4, 0.07).box(m, 0, 0.3, -1.12, 0.8, 0.4, 0.07).box('wood', 0, 0.4, 0.2, 1, 0.05, 0.26).box('wood', 0.4, 0.56, 0, 0.05, 0.05, 2.1, [0.05, 0.2, 0]); };
  boat(3040.6, -26.8, 0, 'teal'); boat(3033, -26.4, H, 'red'); boat(3035.6, -26.4, H, 'mint'); for (const x of [3031.4, 3036.6]) b.cyl('wood', x, 1.2, -27.6, 0.06, 2.4); b.box('roofB', 3034, 2.4, -26.6, 6, 0.08, 2.8, [0.12, 0, 0]);
  // кострище, качели, теннисный стол, дупло
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.sphere('concrete', 3064 + Math.sin(a) * 0.95, 0.08, 27 + Math.cos(a) * 0.95, 0.2); }
  b.cyl('soil', 3064, 0.02, 27, 0.85, 0.04); for (const x of [3080.6, 3083.4]) b.cyl('red', x, 1.2, 22, 0.05, 2.4); b.cyl('red', 3082, 2.4, 22, 0.05, 2.9, [0, 0, H]);
  b.box('emerald', 3018, 0.74, 22, 2.8, 0.05, 1.5); b.box('white', 3018, 0.85, 22, 0.02, 0.18, 1.6); for (const x of [-1.2, 1.2]) b.box('lime', 3018 + x, 0.36, 22, 0.08, 0.72, 1.3);
  b.cyl('birch', 3060, 1.7, -1, 0.5, 3.4, undefined, 0.36, 14); b.cyl('black', 3060.4, 1.3, -1.2, 0.16, 0.2, [0, 0, H]);
  // столовая: посуда; клуб: баян, шахматы, красный фонарь, занавес; медпункт: весы; вожатская: горн на гвозде — отдельно
  for (const x of [3044, 3056]) for (const z of [-10.6, -7.6]) for (let i = 0; i < 5; i++) { b.cyl('white', x - 2.4 + i * 1.2, 0.79, z + (i % 2 ? 0.2 : -0.2), 0.13, 0.02); b.cyl('glass', x - 2 + i * 1.2, 0.84, z, 0.04, 0.12); b.cyl('red', x - 2 + i * 1.2, 0.82, z, 0.035, 0.07); } for (const x of [3044, 3056]) for (const z of [-11.6, -9.6, -8.6, -6.6]) b.box('wood', x, 0.42, z, 5.6, 0.06, 0.3);
  for (let i = 0; i < 4; i++) b.cyl('steel', 3046 + i * 1.6, 1.14, -13.7, 0.28, 0.3, undefined, 0.3, 20); b.box('wood', 3052.6, 1.08, -13.6, 0.5, 0.12, 0.3); b.box('wine', 3026.7, 2, 24.4, 0.1, 3.6, 1.4).box('wine', 3026.7, 2, 29.6, 0.1, 3.6, 1.4).box('gold', 3026.8, 3.7, 27, 0.1, 0.2, 7);
  b.box('checker', 3038.8, 0.79, 23.2, 0.6, 0.03, 0.6, undefined, 0.3); for (let i = 0; i < 8; i++) b.cyl(i % 2 ? 'white' : 'dark', 3038.6 + (i % 4) * 0.14, 0.84, 23 + Math.floor(i / 4) * 0.34, 0.025, 0.09); b.cyl('red', 3038.8, 1.15, 31, 0.1, 0.3); b.box('steel', 3038.4, 0.96, 31, 0.4, 0.08, 0.3); b.box('steel', 3039.1, 0.96, 31, 0.4, 0.08, 0.3);
  b.box('white', 3076.6, 0.86, -13, 0.4, 0.08, 0.3); b.box('red', 3071, 2.06, -19.2, 0.3, 0.08, 0.08).box('red', 3071, 2.06, -19.2, 0.08, 0.08, 0.3); b.cyl('steel', 3084.2, 0.5, -11, 0.4, 1, undefined, 0.4, 18); b.cyl('glass', 3084.2, 0.98, -11, 0.36, 0.02);
}
/** Настоящие деревья, кусты с ягодами — с тенью; повторы собраны отдельно и тени не дают */
function tree(b: Build, x: number, z: number, s = 1, birch = false) {
  b.cyl(birch ? 'birch' : 'wood', x, 1.8 * s, z, 0.24 * s, 3.6 * s, undefined, 0.16 * s);
  if (birch) for (const [a, y, c, r] of [[0, 4.4, 0, 1.5], [0.8, 3.8, 0.4, 1], [-0.7, 3.7, -0.5, 1.1], [0.1, 5.3, 0.1, 1]]) b.add('crown', new THREE.IcosahedronGeometry(r * s, 2), [x + a * s, y * s, z + c * s]); else for (let i = 0; i < 4; i++) b.add('pine', new THREE.ConeGeometry((1.9 - i * 0.4) * s, 1.9 * s, 12), [x, (2 + i * 1.15) * s, z]);
}
const bush = (b: Build, x: number, z: number, m: Mat | null) => { for (const [a, c, r] of [[0, 0, 0.6], [0.45, 0.2, 0.42], [-0.4, 0.25, 0.45], [0.1, -0.4, 0.4]]) b.add('crown', new THREE.IcosahedronGeometry(r, 1), [x + a, 0.4, z + c]); if (m) for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.55 + hash(i, 1) * 0.15; b.sphere(m, x + Math.sin(a) * r, 0.35 + hash(i, 2) * 0.5, z + Math.cos(a) * r, 0.05); } };
const BERRY: Mat[] = ['red', 'blue', 'yellow'];
const WOODS: [number, number, number, boolean][] = []; for (let i = 0; i < 90; i++) { const side = i % 3, k = hash(i, 11), x = side === 0 ? 3006 + hash(i, 12) * 88 : side === 1 ? 2998 - hash(i, 13) * 18 : 3101 + hash(i, 13) * 18, z = side === 0 ? 47 + hash(i, 14) * 18 : -24 + k * 84; for (let t = 0; t < 3; t++) WOODS.push([x + t * 2.6, z + (t % 2) * 1.4, 0.9 + hash(i, 15) * 0.6, i % 2 === 0]); }
const makeReal = (b: Build) => { b.fresh = true; HOUSES163.forEach(h => house(b, h)); furniture(b); yard(b); REAL_TREES.forEach(([x, z], i) => tree(b, x, z, 1.1, i % 2 === 0)); BERRIES.forEach(([x, z], i) => bush(b, x, z, BERRY[i])); for (const [a, y, c, r] of [[0, 4.4, 0, 1.9], [1, 3.8, 0.5, 1.2], [-1, 3.9, -0.6, 1.3]]) b.add('crown', new THREE.IcosahedronGeometry(r, 2), [3060 + a, y, -1 + c]); };
const makeFake = (b: Build) => { b.fresh = true; FAKE_TREES.forEach(([x, z], i) => tree(b, x, z, 1.1, i % 2 === 0)); for (const [x, z, s, q] of WOODS) tree(b, x, z, s, q); BERRIES.forEach(([x, z], i) => [[4, 1], [-3.4, 2.2]].forEach(([a, c]) => { if (levelAt(x + a) === 9 && z + c < 43) bush(b, x + a, z + c, BERRY[i]); })); for (let i = 0; i < 160; i++) { const x = 3006 + hash(i, 1) * 88, z = -20 + hash(i, 2) * 64; if (HOUSES163.some(h => Math.abs(h.x - x) < h.w / 2 + 1.5 && Math.abs(h.z - z) < h.d / 2 + 1.5) || Math.abs(x - 3050) < 10 && z < 22) continue; for (let k = 0; k < 4; k++) b.box('leaf', x + hash(i, k) * 0.4, 0.12, z + hash(k, i) * 0.4, 0.03, 0.26, 0.03, [0.2 * (k - 1.5), k, 0.15 * (k - 1)]); } };
function Fakes() {
  const ms = useMemo(() => { const b = new Build(); makeFake(b); const l = b.meshes(); l.forEach(m => { m.castShadow = false; }); return l; }, []); useEffect(() => () => ms.forEach(m => m.geometry.dispose()), [ms]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}

// ——— земля, озеро, край ———
function Ground() {
  const grass = useMemo(() => { const t = pic(512, 512, g => { g.fillStyle = '#6f9a48'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { g.fillStyle = ['rgba(84,128,52,.5)', 'rgba(140,176,86,.4)', 'rgba(60,100,40,.4)', 'rgba(180,190,110,.25)'][i % 4]; g.fillRect(hash(i, 1) * 512, hash(i, 2) * 512, 1 + hash(i, 3) * 2, 3 + hash(i, 4) * 6); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); return t; }, []);
  const water = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#3f93ab', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86 }), []), w = useRef<THREE.Mesh>(null!), geo = useMemo(() => new THREE.PlaneGeometry(300, 90, 80, 28).rotateX(-H), []);
  useFrame(({ clock }) => { const t = clock.elapsedTime, p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.5 + t * 1.1) * 0.025 + Math.cos(p.getZ(i) * 0.7 + t * 0.8) * 0.025); p.needsUpdate = true; geo.computeVertexNormals(); });
  return <><mesh rotation-x={-H} position={[3050, -0.01, 80]} receiveShadow raycast={noRay}><planeGeometry args={[320, 218]} /><meshStandardMaterial map={grass} roughness={1} /></mesh><mesh ref={w} geometry={geo} material={water} position={[3050, 0.03, -74]} receiveShadow raycast={noRay} /><mesh rotation-x={-H} position={[3050, -1.6, -74]} raycast={noRay}><planeGeometry args={[320, 92]} /><meshStandardMaterial color="#2a5a5c" /></mesh></>;
}
/** За забором воздух рябит, как телевизор без сигнала */
function Edge() {
  const mat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 u; uniform float t; float h(vec2 p){ p = fract(p * vec2(.1031,.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); } void main(){ float n = h(floor(u * vec2(420., 90.)) + floor(t * 14.) * 7.3), b = smoothstep(.4, .5, fract(u.y * 5. - t * .3)) * .25; gl_FragColor = vec4(vec3(.78 + n * .22), (n * .34 + b * .2) * smoothstep(1., .25, u.y)); }' }), []);
  useFrame(({ clock }) => { mat.uniforms.t.value = clock.elapsedTime; }); const e = DREAM.edge, cz = (e.z0 + e.z1) / 2, dz = e.z1 - e.z0, dx = e.x1 - e.x0;
  return <>{([[e.x0, cz, H, dz], [e.x1, cz, H, dz], [DREAM.cx, e.z1, 0, dx], [DREAM.cx, e.z0, 0, dx]] as const).map(([x, z, r, w], i) => <mesh key={i} position={[x, 4, z]} rotation-y={r} material={mat} raycast={noRay} userData={{ passable: true }}><planeGeometry args={[w, 8]} /></mesh>)}</>;
}

// ——— живое ———
function Flag() {
  const geo = useMemo(() => new THREE.PlaneGeometry(1.8, 1.1, 14, 4).translate(0.9, 0, 0), []), base = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo]);
  const map = useMemo(() => pic(360, 220, g => { g.fillStyle = '#b83226'; g.fillRect(0, 0, 360, 220); g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(180, 130, 46, Math.PI, 0); g.fill(); g.lineWidth = 8; g.strokeStyle = '#f2c94c'; for (let i = 1; i < 8; i++) { const a = Math.PI * i / 8; g.beginPath(); g.moveTo(180 - Math.cos(a) * 58, 130 - Math.sin(a) * 58); g.lineTo(180 - Math.cos(a) * 84, 130 - Math.sin(a) * 84); g.stroke(); } g.font = '700 34px Oswald, Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#f2c94c'; g.fillText('УТРО', 180, 182); }), []);
  useFrame(({ clock }) => { const p = geo.attributes.position, t = clock.elapsedTime; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(base[i * 3] * 4 - t * 5) * 0.09 * base[i * 3]); p.needsUpdate = true; });
  return <mesh geometry={geo} position={[3050.06, 7.2, 10]} castShadow raycast={noRay}><meshStandardMaterial map={map} side={THREE.DoubleSide} roughness={0.9} /></mesh>;
}
/** Ворона: каждые 40 секунд одна и та же дуга над линейкой */
function Crow() {
  const g = useRef<THREE.Group>(null!), l = useRef<THREE.Mesh>(null!), r = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => { const k = clock.elapsedTime % 40 / 9; g.current.visible = k < 1; if (k >= 1) return; const a = k * Math.PI; g.current.position.set(3020 + k * 60, 9 + Math.sin(a) * 4, 18 - Math.sin(a) * 14); g.current.rotation.y = H + Math.cos(a) * 0.5; const f = Math.sin(clock.elapsedTime * 13) * 0.7; l.current.rotation.z = f; r.current.rotation.z = -f; });
  return <group ref={g}><mesh material={MP().black} raycast={noRay} scale={[0.5, 0.5, 1.6]}><sphereGeometry args={[0.16, 10, 8]} /></mesh>{[l, r].map((x, i) => <group key={i} rotation-y={i ? Math.PI : 0}><mesh ref={x} material={MP().black} raycast={noRay}><boxGeometry args={[1, 0.02, 0.26]} /></mesh></group>)}</group>;
}
/** Кубик: стоит там, где его точка E; пока не дошёл до Ромы — полупрозрачный */
function Kubik() {
  const g = useRef<THREE.Group>(null!), tail = useRef<THREE.Mesh>(null!), pos = useRef<[number, number] | null>(null), mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c79a5c', roughness: 1, transparent: true }), []), dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 1 }), []);
  useFrame(({ clock }, dt) => {
    const f = net.quest.flags, home = !!f.v163_found_9 || !!f.v163_imp_9, it = INTERACT.find(i => i.id === 'vault_163_d_dog')!, roma = home ? INTERACT.find(i => i.id === 'talk_v163_g9') : null, t: [number, number] = roma ? [roma.x + 0.9, roma.z + 0.5] : [it.x, it.z]; pos.current ??= t; const p = pos.current, dx = t[0] - p[0], dz = t[1] - p[1], d = Math.hypot(dx, dz), run = d > 0.2;
    g.current.visible = !f.v163_empty && (home || !!f.v163_do_9); if (run) { const k = Math.min(1, dt * 5 / d); p[0] += dx * k; p[1] += dz * k; g.current.rotation.y = Math.atan2(dx, dz); } g.current.position.set(p[0], run ? Math.abs(Math.sin(clock.elapsedTime * 12)) * 0.12 : 0, p[1]);
    tail.current.rotation.z = Math.sin(clock.elapsedTime * (home ? 16 : 7)) * 0.6; mat.opacity = home ? 1 : 0.45 + (Math.sin(clock.elapsedTime * 17) > 0.6 ? 0.35 : 0);
  });
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, m = mat) => <mesh position={[x, y, z]} material={m} castShadow raycast={noRay}><boxGeometry args={[w, h, d]} /></mesh>;
  return <group ref={g} visible={false}>{P(0, 0.42, 0, 0.26, 0.28, 0.62)}{P(0, 0.62, 0.36, 0.24, 0.24, 0.24)}{P(0, 0.56, 0.52, 0.12, 0.1, 0.14)}{P(0, 0.59, 0.6, 0.06, 0.05, 0.03, dark)}{P(-0.11, 0.76, 0.34, 0.07, 0.14, 0.05, dark)}{P(0.11, 0.76, 0.34, 0.07, 0.14, 0.05, dark)}{[-0.09, 0.09].flatMap(x => [-0.22, 0.22].map(z => <mesh key={`${x}${z}`} position={[x, 0.15, z]} material={mat} raycast={noRay}><boxGeometry args={[0.08, 0.3, 0.08]} /></mesh>))}<mesh ref={tail} position={[0, 0.66, -0.36]} rotation-x={-0.6} material={mat} raycast={noRay}><boxGeometry args={[0.07, 0.34, 0.07]} /></mesh></group>;
}
/** Мелочи, которые можно взять: пропадают вместе со своей точкой E */
function Thing({ show, at, make }: { show: () => boolean; at: [number, number, number]; make: (b: Build) => void }) { const g = useRef<THREE.Group>(null!); useFrame(() => { g.current.visible = show(); }); return <group ref={g} position={at} visible={show()}><Static make={make} /></group>; }   // видимость с первого кадра: дверь изолятора не мелькает до засова
const paperB = (b: Build) => { b.box('white', 0, 0, 0, 0.26, 0.015, 0.36, [0, 0.4, 0]); for (let i = 0; i < 4; i++) b.box('dark', 0, 0.01, -0.1 + i * 0.07, 0.18, 0.004, 0.01, [0, 0.4, 0]); };
const hornB = (b: Build) => { b.add('gold', new THREE.CylinderGeometry(0.14, 0.03, 0.4, 18, 1, true), [0, -0.1, 0.1], [0, 0, 0]); b.cyl('gold', 0, 0.2, 0.1, 0.025, 0.3); b.torus('gold', 0.08, 0.1, 0.1, 0.08, 0.02); b.box('red', -0.08, 0, 0.1, 0.1, 0.24, 0.01); };
const flowersB = (b: Build) => { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.2 + hash(i, 1) * 1.3; b.cyl('leaf', Math.sin(a) * r, 0.18, Math.cos(a) * r, 0.012, 0.36); b.sphere((['white', 'blue', 'yellow'] as Mat[])[i % 3], Math.sin(a) * r, 0.38, Math.cos(a) * r, 0.06); } };
const woodB = (b: Build) => { for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; b.cyl('wood', Math.sin(a) * 0.35, 0.4, Math.cos(a) * 0.35, 0.07, 1.1, [0.5 * Math.cos(a), 0, -0.5 * Math.sin(a)]); } };
const bayanB = (b: Build) => { for (const x of [-0.22, 0.22]) b.box('red', 0, 0, x, 0.2, 0.36, 0.1); for (let i = 0; i < 7; i++) b.box(i % 2 ? 'dark' : 'lime', 0, 0, -0.15 + i * 0.05, 0.18, 0.33, 0.05); for (let i = 0; i < 6; i++) b.box('white', 0.08, 0.13 - i * 0.05, 0.28, 0.1, 0.03, 0.03); };
const doorB = (b: Build) => { b.box('rib', 0, 1.15, 0, 2, 2.3, 0.12); b.box('steel', 0.2, 1.1, 0.12, 2, 0.14, 0.08); };
function Things() {
  const leafAt: [number, number, number][] = [[3030.6, 0.04, 24.6], [3040.7, 0.46, -25.6], [3076.5, 0.95, -13.1], [3074.3, 0.62, 10.4], [3060.5, 1.3, -1.25]];
  return <>
    {leafAt.map((p, i) => <Thing key={i} at={p} make={paperB} show={() => !flag(`v163_leaf${i}`) && (i < 4 || flag('v163_leaf_last'))} />)}
    <Thing at={[3024.4, 1.8, -12.2]} make={hornB} show={() => !flag('v163_fire_bugle')} /><Thing at={[3031.34, 1.12, 27]} make={bayanB} show={() => !flag('v163_empty')} /><Thing at={[3018, 0, 40]} make={flowersB} show={() => true} /><Thing at={[3064, 0, 27]} make={woodB} show={() => flag('v163_fire_wood')} /><Thing at={[ISO_DOOR.x, 0, ISO_DOOR.z]} make={doorB} show={() => flag('v163_iso_shut')} />
  </>;
}
/** Огонь в изоляторе и прощальный костёр */
function Fire({ at, show, s = 1 }: { at: [number, number, number][]; show: () => boolean; s?: number }) {
  const g = useRef<THREE.Group>(null!), mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff9a3a', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }), []);
  useFrame(({ clock }) => { g.current.visible = show(); if (g.current.visible) g.current.children.forEach((c, i) => { const t = clock.elapsedTime * 7 + i * 2.1; c.scale.set(s * (0.9 + Math.sin(t) * 0.15), s * (1 + Math.sin(t * 1.3) * 0.25), s); }); });
  return <group ref={g} visible={false}>{at.map((p, i) => <mesh key={i} position={p} material={mat} raycast={noRay}><coneGeometry args={[0.4, 1.4, 9]} /></mesh>)}</group>;
}
/** Календарь, стенгазета, вывеска меню */
function Papers() {
  const v = useVaultsState(), feed = v?.v163.wallboardFeed ?? [], gal = !!net.quest.flags.v163_imp_10, key = feed.map(f => f.text).join('|') + gal;
  const cal = useMemo(() => pic(256, 320, g => { g.fillStyle = '#f7f1e0'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#b5362c'; g.fillRect(0, 0, 256, 74); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 44px Oswald, Bahnschrift, sans-serif'; g.fillText('ИЮНЬ', 128, 54); g.fillStyle = '#222'; g.font = '700 170px Oswald, Bahnschrift, sans-serif'; g.fillText('15', 128, 250); }), []);
  const wall = useMemo(() => pic(1024, 360, g => { g.fillStyle = '#f4ecd6'; g.fillRect(0, 0, 1024, 360); g.fillStyle = '#b5362c'; g.textAlign = 'center'; g.font = '700 56px Oswald, Bahnschrift, sans-serif'; g.fillText(`НАША СМЕНА   № ${gal ? 2 : 1}`, 512, 62); g.fillStyle = '#23505a'; g.font = '500 30px Roboto Condensed, sans-serif'; g.textAlign = 'left'; (feed.length ? feed.slice(-5).map(f => `${f.who}: ${f.text}`) : ['Сегодня, 15 июня, в столовой яблочный компот.', 'Вечером танцы. Белый танец объявляет баянист.', 'Кто нашёл заколку Луговых, отдайте девочкам.']).forEach((t, i) => g.fillText(t.slice(0, 64), 40, 122 + i * 44)); if (gal) { g.fillStyle = '#e0782a'; g.beginPath(); g.moveTo(860, 330); g.lineTo(910, 190); g.lineTo(960, 330); g.fill(); g.fillStyle = '#3a4fb0'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(790 + i * 36, 330, 10, 0, 7); g.fill(); } } }), [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <><mesh position={[3041.6, 1.8, -5.17]} rotation-y={Math.PI} raycast={noRay}><planeGeometry args={[0.5, 0.62]} /><meshStandardMaterial map={cal} roughness={0.9} /></mesh><mesh position={[3033, 1.45, 31.56]} rotation-y={Math.PI} raycast={noRay}><planeGeometry args={[4.6, 1.62]} /><meshStandardMaterial map={wall} roughness={0.9} /></mesh></>;
}
function ColliderBoxes() {
  const ms = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    return [...V163_BOXES.filter(b => levelAt(b.x) === 9 && b.kind !== 'water' && b.kind !== 'tree').map(b => add(b.x, b.h / 2, b.z, b.w, b.h, b.d)), ...HOUSES163.flatMap(h => [add(h.x, h.h + 0.1, h.z, h.w + 1, 0.2, h.d + 1)]), add(3050, -0.1, 0, 200, 0.2, 200)];
  }, []);
  return <group name="colliders163d">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
const STAFF_IDS = ['palych', 'klava', 'stepan', 'ada'];
function People() {
  const list = useMemo(() => NPCS.filter(n => n.look && levelAt(n.x) === 9), []);
  return <>{list.map(n => <One key={n.id} id={n.id} />)}</>;
}
/** Житель сна; у «Дежурного» — красная повязка на рукаве */
function One({ id }: { id: string }) {
  const n = NPCS.find(x => x.id === id)!, g = useRef<THREE.Group>(null!), band = useRef<THREE.Mesh | null>(null), staff = STAFF_IDS.includes(id.slice(5));
  useFrame(() => {
    g.current.visible = !n.gone || !flagOn(n.gone); if (!staff) return;
    if (!band.current) { const arm = g.current.getObjectByName('upperarm_l'); if (!arm) return; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.11, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#d01c12', emissive: '#7a0c06', emissiveIntensity: 0.6, side: THREE.DoubleSide })), k = arm.getWorldScale(new THREE.Vector3()).x || 1; m.scale.setScalar(1 / k); m.position.set(0, 0.14 / k, 0); m.raycast = noRay; arm.add(m); band.current = m; }
    band.current.visible = flag(`v163_duty_${id.slice(5)}`);
  });
  return <group ref={g}><SNpc n={n} /></group>;
}

/** Весь сон (внутри OnLevel 9) */
export function Dream163() {
  return <group name="dream163">
    <Ground /><Static make={makeReal} /><Fakes /><ColliderBoxes /><Edge /><Flag /><Crow /><Kubik /><Things /><Papers />
    <Fire at={[[3084, 0.8, -18], [3088, 0.9, -15], [3086, 0.7, -17.4]]} show={() => flag('v163_iso_fire')} s={1.3} /><Fire at={[[3064, 0.9, 27], [3064.25, 0.7, 27.2], [3063.8, 0.7, 26.8]]} show={() => flag('v163_freed')} s={1.4} />
    {HOUSES163.map(h => { const o = h.id === 'iso' ? 0.3 : 0.35, d = h.door, p: [number, number, number] = d === 's' ? [h.x, 2.85, h.z + h.d / 2 + o] : d === 'n' ? [h.x, 2.85, h.z - h.d / 2 - o] : [h.x + (d === 'e' ? 1 : -1) * (h.w / 2 + o), 2.85, h.z]; return <Sign key={h.id} text={h.name} pos={p} rot={d === 's' ? 0 : d === 'n' ? Math.PI : d === 'e' ? H : -H} w={2.6} color="#b5362c" bg="#f4ecd6" />; })}
    <Sign text="ЛАГЕРЬ «УТРО»" sub="добро пожаловать" pos={[3050, 3.75, 33.12]} w={4.4} color="#b5362c" bg="#f4ecd6" /><Sign text="ДОБРОГО УТРА!" sub="выход за ворота закрыт до конца смены" pos={[3050, 3.75, 32.88]} rot={Math.PI} w={4.4} color="#b5362c" bg="#f4ecd6" />
    <People />
  </group>;
}
