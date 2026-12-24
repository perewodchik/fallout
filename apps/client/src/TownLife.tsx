// Жизнь поселений: дома с окнами и скатными крышами вместо глухих коробок, дворы, рынки, площадки, стоянки.
// Где что стоит и кто живёт — packages/shared/src/legends/townlife.ts; дом строит house() из Dream163.tsx
import { Q } from './quality';
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HUTS, ROOMS, THINGS, floorAt, levelAt, terrainAt, type Box, type Hut, type Thing, TOWN_PROPS } from '@db/shared';
import { Build, MP, Static, type Mat } from './Vault';
import { on, type Local } from './Points';
import { house } from './Dream163';
import { Inst, Sign, type P } from './Surface';
import { MarketFolk } from './MarketFolk';

const H = Math.PI / 2, FAR = 230;
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
const pick = <T,>(l: T[], k: number) => l[Math.floor(Math.abs(k)) % l.length];

// ——— дома ———
const STYLE: Record<string, [wall: Mat, roof: string]> = {
  k_luka: ['lime', '#2f6a74'], k_mitrich: ['wood', '#a8442e'], k_senka: ['mint', '#8a8a86'], k_south1: ['wood', '#2f6a74'], k_elder: ['lime', '#a8442e'], k_south3: ['cream', '#8a8a86'], k_barn: ['wood', '#8a8a86'],
  g_clinic: ['cream', '#a8442e'], g_bar: ['rust', '#c98a2a'], g_gaika: ['teal', '#8a8a86'], h_house: ['lime', '#c98a2a'],
  iz_sheriff: ['cream', '#2f6a74'], iz_chapel: ['lime', '#a8442e'], iz_workshop: ['rust', '#c98a2a'], iz_shop: ['mint', '#a8442e'], iz_school: ['cream', '#a8442e'], iz_post: ['blue', '#8a8a86'],
  // малые места (SPOT_HUTS): строит Spots.tsx вместе с остальным местом
  s_cabin1: ['mint', '#a8442e'], s_cabin2: ['cream', '#2f6a74'], s_cabin3: ['blue', '#a8442e'], s_club: ['lime', '#2f6a74'], s_dispatch: ['cream', '#8a8a86'], s_farmhouse: ['wood', '#a8442e'],
  s_weather: ['teal', '#8a8a86'], s_kassa: ['cream', '#c98a2a'], s_chapel: ['wood', '#8a8a86'], s_booth: ['wood', '#8a8a86'],
};
/** Дом нарисован здесь — старые стены-коробки и плоская крыша не нужны */
export const houseOf = (h: { id: string }) => h.id in STYLE;
const BUILT = HUTS.filter(houseOf);
/** Брошенный дом малого места: тот же набор, что в посёлках, но окна заколочены и клумб нет */
export const spotHouse = (b: Build, id: string) => { const h = HUTS.find(q => q.id === id)!; house(b, { id, name: '', x: h.x, z: h.z, w: h.w, d: h.d, door: h.door, h: h.h, roof: STYLE[id][1] }, STYLE[id][0], 'wood', true); };
/** Медпункт и бар на Горе Мусора — кафель: его можно отмыть, доски нет */
const TILED = new Set(['g_clinic', 'g_bar']);
export const builtHut = (b: Box) => BUILT.some(h => b.kind === h.kind && b.h <= h.h && Math.abs(b.x - h.x) <= h.w / 2 + 0.4 && Math.abs(b.z - h.z) <= h.d / 2 + 0.4);
/** Дома без хозяев: печь, полка и половик, чтобы внутри не было голо */
const LIVED = new Set(['k_luka', 'k_mitrich', 'k_senka', 'k_south1', 'k_south3', 'h_house']);
function room(b: Build, h: Hut) {
  const R = ROOMS[h.id], s = R?.[5] ?? 1, w = (h.door === 'w' ? h.d : h.w) / 2 - 0.3, d = (h.door === 'w' ? h.w : h.d) / 2 - 0.3, o = on(b, h.x, h.z, h.door === 'w' ? -H : h.door === 'n' ? Math.PI : 0), v = Math.round(h.x);
  o.box(pick<Mat>(['wine', 'emerald', 'blue'], v), 0, 0.045, 0, 2.6, 0.02, 1.8).box('gold', 0, 0.05, 0, 2.2, 0.02, 0.08);
  const px = s * (w - 0.6); o.box('lime', px, 1.1, -d + 0.6, 1.1, 2.2, 1.1).box('black', px, 0.7, -d + 1.16, 0.4, 0.34, 0.02).box('amber', px, 0.62, -d + 1.165, 0.24, 0.1, 0.02).cyl('steel', px, 2.5, -d + 0.6, 0.18, 0.7).cyl('steel', px - 0.2, 2.26, -d + 0.8, 0.14, 0.14);
  const sx = -s * 1.33; o.box('wood', sx, 1.36, -d + 0.2, 1.12, 0.05, 0.3).box('wood', sx, 1.71, -d + 0.2, 1.12, 0.04, 0.3);   // полка в простенке между окнами
  for (let i = 0; i < 12; i++) o.box(pick<Mat>(['red', 'lime', 'yellow', 'teal'], hash(i, v) * 4), sx - 0.45 + (i % 6) * 0.18, 1.5 + Math.floor(i / 6) * 0.35, -d + 0.2, 0.12, 0.22, 0.2);
  if (!R) return;
  // кровать с лоскутным одеялом, стол с ужином, лампа под потолком
  const bx = s * (w - 0.55), tx = -s * (w - 0.75); o.box('wood', bx, 0.25, 1.5, 1, 0.3, 2).box('cream', bx, 0.46, 1.5, 0.92, 0.14, 1.92).box('wood', bx, 0.6, 0.52, 1, 0.9, 0.07).box('lime', bx, 0.58, 0.82, 0.66, 0.12, 0.4);
  for (let i = 0; i < 12; i++) o.box(pick<Mat>(CLOTH, hash(i, v + 3) * 8), bx - 0.31 + (i % 3) * 0.31, 0.55, 1.3 + Math.floor(i / 3) * 0.29, 0.31, 0.05, 0.29);
  o.box('wood', tx, 0.76, 0.5, 1, 0.06, 1.5); for (const a of [-0.42, 0.42]) for (const c of [-0.66, 0.66]) o.box('wood', tx + a, 0.37, 0.5 + c, 0.08, 0.74, 0.08);
  o.cyl('lime', tx, 0.8, 0.2, 0.14, 0.03).cyl('red', tx + 0.1, 0.86, 0.6, 0.05, 0.12).cyl('steel', tx - 0.15, 0.9, 0.85, 0.11, 0.2).cyl('lime', tx + s * 0.75, 0.24, 0.5, 0.19, 0.48);
  o.cyl('dark', 0, h.h - 0.25, 0, 0.012, 0.5).cyl('orange', 0, h.h - 0.55, 0, 0.24, 0.16, undefined, 0.08).ball('lamp', 0, h.h - 0.64, 0, 0.07);
}

// ——— предметы ———
type Draw = (o: Local, v: number, x: number, z: number) => void;
const CLOTH: Mat[] = ['cloth', 'lime', 'red', 'teal', 'yellow', 'mint', 'wine', 'blue'];
const legs = (o: Local, w: number, d: number, h: number, m: Mat = 'wood', t = 0.08) => { for (const a of [-1, 1]) for (const c of [-1, 1]) o.box(m, a * w, h / 2, c * d, t, h, t); return o; };
/** Жильё из контейнера: окна в рамах, навес, дверь, труба */
function shack(o: Local, v: number, y = 0, x = 0) {
  const m = pick<Mat>(['teal', 'orange', 'blue', 'rust'], v);
  o.box(m, x, y + 1.35, 0, 6, 2.6, 2.4).box('dark', x, y + 0.06, 0, 6.04, 0.12, 2.44).box('dark', x, y + 2.66, 0, 6.1, 0.08, 2.5);
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) o.box(m, x - 2.8 + i * 0.51, y + 1.35, s * 1.22, 0.14, 2.4, 0.06);
  o.box('wood', x - 1.6, y + 1.05, 1.27, 0.95, 2.05, 0.06).box('gold', x - 1.28, y + 1.05, 1.32, 0.06, 0.14, 0.05);
  for (const a of [0.4, 1.9]) o.box('lime', x + a, y + 1.55, 1.27, 1.1, 0.95, 0.06).box(hash(v, a + y) > 0.4 ? 'amber' : 'black', x + a, y + 1.55, 1.31, 0.92, 0.78, 0.02).box('lime', x + a, y + 1.55, 1.33, 0.05, 0.78, 0.02).box('wood', x + a, y + 1, 1.4, 1.2, 0.18, 0.24).box('leaf', x + a, y + 1.14, 1.4, 1.1, 0.12, 0.16);
  o.box(pick<Mat>(['red', 'lime', 'yellow', 'mint'], v + 1), x, y + 2.5, 1.75, 5.4, 0.05, 1.2, [0.22, 0, 0]).cyl('steel', x + 2.4, y + 3.2, -0.6, 0.09, 1.2).cyl('steel', x + 2.4, y + 3.85, -0.6, 0.15, 0.08);
}
/** Куча хлама: пласты, балки, телевизоры, холодильники, колёса */
/** Куча хлама. Куски держим в 0.42 размера: у края они торчали за коробку столкновений, и в кучу можно было войти */
function heap(o: Local, w: number, d: number, h: number, s: number) {
  const C: Mat[] = ['rust', 'crateBox', 'teal', 'tech', 'orange', 'dark', 'cream', 'green', 'rust', 'shutter', 'red'];
  o.cyl('soil', 0, h * 0.2, 0, Math.min(w, d) * 0.5, h * 0.4, undefined, Math.min(w, d) * 0.34, 12);
  const n = Math.round(w * d * h * 0.9);
  for (let i = 0; i < n; i++) {
    const a = hash(i, s) * 6.28, r = Math.sqrt(hash(i, s + 1)), x = Math.cos(a) * r * w * 0.42, z = Math.sin(a) * r * d * 0.42, top = h * Math.pow(1 - r, 0.8), y = top * (0.35 + hash(i, s + 2) * 0.65), k = hash(i, s + 3), m = C[Math.floor(hash(i, s + 4) * C.length)];
    const q: [number, number, number] = [(hash(i, s + 5) - 0.5) * 1.2, a, (hash(i, s + 6) - 0.5) * 1.2];
    if (k < 0.14) o.ring('black', x, y + 0.2, z, 0.36, 0.13, q);
    else if (k < 0.28) o.cyl(m, x, y + 0.3, z, 0.3, 0.85, q, 0.3, 14);
    else if (k < 0.36) o.box('steel', x, y + 0.5, z, 0.1, 2 + k * 3, 0.1, q);
    else if (k < 0.44) o.box('tech', x, y + 0.3, z, 0.6, 0.5, 0.45, q).box('black', x, y + 0.3, z, 0.46, 0.36, 0.47, q);
    else if (k < 0.5) o.box('lime', x, y + 0.5, z, 0.7, 1.5, 0.65, q);
    else o.box(m, x, y + 0.15, z, 0.5 + k, 0.2 + hash(i, s + 7) * 0.5, 0.4 + hash(i, s + 8) * 0.9, q);
  }
}
const DRAW: Record<string, Draw> = {
  laundry: (o, _v, x) => {
    for (const s of [-1, 1]) o.box('wood', s * 2, 1.05, 0, 0.1, 2.1, 0.1).box('wood', s * 2, 2.05, 0, 0.08, 0.08, 0.7);
    // бельё раздвигаешь плечом: мягкое, коробки у него нет (стойки — коробками в shared)
    for (const z of [-0.28, 0.28]) { o.cyl('dark', 0, 2, z, 0.01, 4, [0, 0, H]); o.softly(o => { for (let i = 0; i < 5; i++) { const w = 0.4 + hash(i, x) * 0.35, h = 0.6 + hash(i, x + z) * 0.5; o.box(CLOTH[Math.floor(hash(i + z * 9, x) * 8)], -1.6 + i * 0.8, 1.98 - h / 2, z, w, h, 0.02, [(hash(i, z) - 0.5) * 0.25, 0, 0]); } }); }
  },
  wood: o => { for (let y = 0; y < 5; y++) for (let i = 0; i < 8 - (y % 2); i++) o.cyl('wood', -0.85 + i * 0.24 + (y % 2) * 0.12, 0.13 + y * 0.2, 0, 0.11, 0.6, [H, 0, 0], 0.11, 8); for (const s of [-1, 1]) o.box('wood', s * 1.02, 0.6, 0, 0.08, 1.2, 0.5); o.box('rib', 0, 1.2, 0.05, 2.3, 0.04, 0.9, [0.12, 0, 0]); },
  bench: o => { o.box('wood', 0, 0.45, 0, 1.8, 0.07, 0.4).box('wood', 0, 0.8, -0.2, 1.8, 0.2, 0.05, [-0.12, 0, 0]); for (const s of [-0.75, 0.75]) o.box('dark', s, 0.22, 0, 0.07, 0.44, 0.36).box('dark', s, 0.65, -0.2, 0.06, 0.5, 0.05); },
  hay: (o, _v, x) => { o.cyl('sand', 0, 0.7, 0, 1.15, 1.4, undefined, 0.95, 20).ball('sand', 0, 1.35, 0, 0.94).cyl('wood', 0, 1.6, 0, 0.05, 1.9); for (let i = 0; i < 24; i++) o.box('yellow', Math.cos(i) * (0.9 + hash(i, x) * 0.5), 0.05 + hash(i, 2) * 1.2, Math.sin(i) * (0.9 + hash(i, x) * 0.4), 0.02, 0.5, 0.02, [hash(i, 3) - 0.5, i, 0.7]); },
  coop: o => { legs(o, 0.95, 0.6, 0.5); o.box('wood', 0, 0.95, 0, 2.1, 0.9, 1.3).box('black', -0.4, 0.8, 0.66, 0.42, 0.5, 0.02).box('wood', -0.4, 0.28, 1.05, 0.4, 0.04, 1, [0.6, 0, 0]).box('roofR', 0, 1.55, 0.36, 2.4, 0.06, 0.95, [0.45, 0, 0]).box('roofR', 0, 1.55, -0.36, 2.4, 0.06, 0.95, [-0.45, 0, 0]).box('lime', 0.5, 1, 0.66, 0.6, 0.4, 0.02).box('black', 0.5, 1, 0.67, 0.5, 0.3, 0.02); },
  hens: (o, _v, x) => {
    for (let i = 0; i < 5; i++) {
      const a = hash(i, x) * 6.3, r = 0.6 + hash(i, x + 1) * 1.6, px = Math.cos(a) * r, pz = Math.sin(a) * r, m = pick<Mat>(['lime', 'orange', 'wood'], i);
      o.ball(m, px, 0.24, pz, 0.14).ball(m, px, 0.28, pz - 0.1, 0.1).ball(m, px, 0.42, pz + 0.12, 0.07).box('red', px, 0.5, pz + 0.12, 0.02, 0.06, 0.08).box('yellow', px, 0.41, pz + 0.21, 0.03, 0.02, 0.06);
      for (const s of [-0.04, 0.04]) o.cyl('yellow', px + s, 0.07, pz, 0.008, 0.14);
    }
  },
  cart: o => {
    o.box('wood', 0, 0.75, 0, 2.2, 0.08, 1.1);
    for (const s of [-1, 1]) { o.box('wood', 0, 0.95, s * 0.55, 2.2, 0.34, 0.05).ring('wood', 0.3, 0.46, s * 0.68, 0.42, 0.045); for (let i = 0; i < 4; i++) o.box('wood', 0.3, 0.46, s * 0.68, 0.04, 0.84, 0.04, [0, 0, i * 0.785]); o.box('wood', -1.7, 0.62, s * 0.4, 1.4, 0.07, 0.07, [0, 0, 0.16]); }
    for (let i = 0; i < 9; i++) o.ball(i % 3 ? 'orange' : 'leaf', -0.8 + (i % 5) * 0.38, 0.95 + (i > 4 ? 0.16 : 0), i > 4 ? -0.12 : 0.18, 0.18);
  },
  apple: (o, _v, x) => {
    // корни и слегка изогнутый сужающийся ствол
    o.cyl('wood', 0, 0.16, 0, 0.26, 0.34, [0, 0, 0], 0.19);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + hash(k, x) * 0.5; o.cyl('wood', Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2, 0.08, 0.36, [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], 0.04); }
    o.cyl('wood', 0.02, 0.72, 0, 0.18, 0.96, [0.04, 0, -0.05], 0.14).cyl('wood', 0.05, 1.48, 0.03, 0.14, 0.78, [-0.04, 0, 0.06], 0.11);
    // 5 основных скелетных ветвей и вторичные побеги в крону
    const boughs = [0.2, 1.45, 2.75, 4.05, 5.3];
    boughs.forEach((a, i) => {
      const ca = Math.cos(a + hash(i, x) * 0.3), sa = Math.sin(a + hash(i, x) * 0.3), len = 1.05 + hash(i, x + 7) * 0.3;
      o.cyl('wood', ca * 0.42, 2.02 + (i % 2) * 0.14, sa * 0.42, 0.075, len, [sa * 0.78, 0, -ca * 0.78], 0.035);
      o.cyl('wood', ca * 0.85, 2.52 + (i % 2) * 0.16, sa * 0.85, 0.04, 0.75, [sa * 0.55, 0, -ca * 0.55], 0.018);
    });
    // листва — отдельной сеткой AppleLeaves: тысячи листьев вместо шаров
    // яблоки в кроне (прижаты к листве, не висят в воздухе) и пара упавших у корней
    for (let i = 0; i < 15; i++) {
      const a = i * 2.1 + hash(i, x + 9) * 0.4, r = 0.85 + hash(i, x + 5) * 0.52, y = 2.35 + hash(i, x + 2) * 0.95;
      o.ball(i % 5 === 0 ? 'orange' : 'red', Math.cos(a) * r, y, Math.sin(a) * r, 0.062);
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + x; o.ball('red', Math.cos(a) * (0.55 + hash(i, x) * 0.7), 0.05, Math.sin(a) * (0.55 + hash(i, x) * 0.7), 0.055); }
  },
  tank: o => {
    legs(o, 0.9, 0.9, 4, 'wood', 0.16); for (const y of [1.3, 2.7]) for (const s of [-1, 1]) o.box('wood', 0, y, s * 0.9, 1.9, 0.1, 0.08).box('wood', s * 0.9, y, 0, 0.08, 0.1, 1.9);
    o.box('wood', 0, 4.05, 0, 2.5, 0.12, 2.5).cyl('rust', 0, 5, 0, 1.1, 1.8, undefined, 1.1, 24).cyl('rib', 0, 6.15, 0, 1.25, 0.5, undefined, 0.05, 24).ring('dark', 0, 4.6, 0, 1.12, 0.03, [H, 0, 0]).ring('dark', 0, 5.4, 0, 1.12, 0.03, [H, 0, 0]).cyl('steel', 0.4, 2.1, 1, 0.05, 4.2).cyl('steel', 0.4, 0.5, 1.15, 0.04, 0.35, [H, 0, 0]);
    for (let y = 0.3; y < 4; y += 0.35) o.box('wood', -0.4, y, 1, 0.5, 0.05, 0.05);
  },
  outhouse: o => { o.box('wood', 0, 1.05, 0, 1.1, 2.1, 1.1).box('wood', 0, 1, 0.57, 0.8, 1.8, 0.04).ball('black', 0, 1.55, 0.58, 0.07).box('roofB', 0, 2.2, 0, 1.4, 0.07, 1.4, [0.15, 0, 0]).box('steel', 0.32, 1, 0.6, 0.04, 0.16, 0.03); },
  table: (o, v, x) => {
    o.box('wood', 0, 0.74, 0, 2.4, 0.07, 0.9).box(v ? 'wine' : 'cloth', 0, 0.785, 0, 1.6, 0.01, 0.92); for (const s of [-0.95, 0.95]) o.box('wood', s, 0.37, 0, 0.1, 0.74, 0.7);
    for (const s of [-1, 1]) { o.box('wood', 0, 0.42, s * 0.72, 2.2, 0.06, 0.28); for (const k of [-0.9, 0.9]) o.box('wood', k, 0.2, s * 0.72, 0.08, 0.4, 0.24); }
    for (let i = 0; i < 5; i++) o.cyl(pick<Mat>(['lime', 'copper', 'teal'], i), -0.9 + i * 0.44, 0.83, (hash(i, x) - 0.5) * 0.5, 0.06 + (i % 2) * 0.05, i % 2 ? 0.03 : 0.12);
  },
  bed: (o, v, x) => {
    o.box('wood', 0, 0.14, 0, 3, 0.28, 1.1).box('soil', 0, 0.28, 0, 2.9, 0.04, 1);
    for (let i = 0; i < 16; i++) { const px = -1.3 + (i % 8) * 0.37, pz = i < 8 ? -0.24 : 0.24; if (v) { o.cyl('leaf', px, 0.42, pz, 0.012, 0.28).cyl(pick<Mat>(['red', 'yellow', 'cream', 'orange'], hash(i, x) * 4), px, 0.57, pz, 0.075, 0.02, [0.3, 0, 0.2]).cyl('yellow', px, 0.582, pz, 0.025, 0.02, [0.3, 0, 0.2]); for (const s of [-1, 1]) o.box('leaf', px + s * 0.05, 0.4, pz, 0.12, 0.006, 0.05, [0, i, s * 0.5]); } else for (let k = 0; k < 6; k++) { const a = k * 1.05 + i, l = 0.15 + hash(i, x) * 0.05; o.box(k % 2 ? 'leaf' : 'pine', px + Math.sin(a) * 0.06, 0.34, pz + Math.cos(a) * 0.06, 0.12, 0.008, l, [-0.75, a, 0]); } }
  },
  sunflowers: (o, _v, x) => { for (let i = 0; i < 7; i++) { const px = -1.2 + i * 0.4, h = 1.4 + hash(i, x) * 0.7, pz = (hash(i, x + 1) - 0.5) * 0.4; o.cyl('leaf', px, h / 2, pz, 0.025, h).cyl('yellow', px, h, pz + 0.05, 0.21, 0.04, [H - 0.3, 0, 0]).cyl('soil', px, h, pz + 0.075, 0.1, 0.04, [H - 0.3, 0, 0]).box('leaf', px + 0.12, h * 0.55, pz, 0.26, 0.02, 0.14, [0, 0, 0.4]); } },
  /** Луговые цветы: кустик листьев, стебли разной высоты и плоские венчики, а не шарики на палочках */
  flowers: (o, _v, x) => {
    for (let i = 0; i < 30; i++) {
      const a = hash(i, x) * 6.3, r = Math.sqrt(hash(i, x + 1)) * 2.4, px = Math.cos(a) * r, pz = Math.sin(a) * r, h = 0.22 + hash(i, 3) * 0.26, m = pick<Mat>(['yellow', 'lime', 'red', 'blue', 'white'], i);
      o.box('leaf', px, 0.05, pz, 0.16, 0.1, 0.12, [0, a, 0]).cyl('leaf', px, h / 2, pz, 0.008, h, [0.12 * Math.cos(a), 0, 0.12 * Math.sin(a)], 0.008, 5);
      o.cyl(m, px + Math.sin(a) * h * 0.06, h, pz + Math.cos(a) * h * 0.06, 0.05 + (i % 3) * 0.012, 0.012, [0.3, a, 0], undefined, 8).cyl('amber', px + Math.sin(a) * h * 0.06, h + 0.008, pz + Math.cos(a) * h * 0.06, 0.016, 0.012, [0.3, a, 0], undefined, 6);
    }
  },
  picket: o => { for (let i = 0; i < 9; i++) o.box('lime', -1.6 + i * 0.4, 0.42, 0, 0.12, 0.84 - (i % 2) * 0.08, 0.04); for (const y of [0.28, 0.62]) o.box('lime', 0, y, -0.04, 3.4, 0.07, 0.04); },
  pole: (o, _v, x) => { o.cyl('wood', 0, 2.5, 0, 0.1, 5).box('wood', 0, 4.6, 0, 1.2, 0.08, 0.08).cyl('dark', 0.5, 4.36, 0, 0.02, 0.4).cyl('teal', 0.5, 4.14, 0, 0.26, 0.16, undefined, 0.08).ball('lamp', 0.5, 4.04, 0, 0.1).box('lime', 0, 1.6, 0.105, 0.34, 0.44, 0.01, [0, 0, (hash(x, 1) - 0.5) * 0.2]); },
  scare: o => {
    o.cyl('wood', 0, 1, 0, 0.05, 2).cyl('wood', 0, 1.4, 0, 0.04, 1.7, [0, 0, H]).box('blue', 0, 1.2, 0, 0.6, 0.8, 0.26).box('blue', -0.55, 1.4, 0, 0.55, 0.2, 0.2).box('blue', 0.55, 1.4, 0, 0.55, 0.2, 0.2).cyl('rib', 0, 1.82, 0, 0.17, 0.36, undefined, 0.2);
    o.box('black', -0.07, 1.86, 0.185, 0.05, 0.05, 0.02).box('black', 0.07, 1.86, 0.185, 0.05, 0.05, 0.02).cyl('blue', 0, 2.05, 0, 0.26, 0.1).box('black', 0, 2, 0.24, 0.36, 0.03, 0.2); for (let i = 0; i < 3; i++) o.ball('gold', 0, 1.5 - i * 0.2, 0.14, 0.03);
  },
  trough: o => { o.box('wood', 0, 0.3, 0, 1.8, 0.5, 0.6).box('blue', 0, 0.54, 0, 1.6, 0.03, 0.44).cyl('rust', 1.1, 0.6, 0, 0.06, 1.2).cyl('rust', 0.9, 1.15, 0, 0.04, 0.5, [0, 0, H]); },
  swing: o => { for (const s of [-1, 1]) for (const k of [-1, 1]) o.cyl('red', s * 1.4, 1.1, k * 0.4, 0.05, 2.35, [-k * 0.35, 0, 0]); o.cyl('red', 0, 2.2, 0, 0.05, 3, [0, 0, H]); for (const x of [-0.6, 0.6]) { o.box('wood', x, 0.5, 0.1, 0.5, 0.05, 0.24); for (const k of [-0.2, 0.2]) o.cyl('steel', x + k, 1.35, 0.05, 0.012, 1.7, [0.06, 0, 0]); } },
  booth: o => { o.box('red', 0, 1.15, -0.45, 1, 2.3, 0.08).box('red', 0, 2.28, 0, 1.1, 0.14, 1.1).box('cream', 0, 2.28, 0.56, 0.8, 0.1, 0.02).box('black', 0, 1.4, -0.36, 0.36, 0.5, 0.14).cyl('steel', 0, 1.45, -0.28, 0.1, 0.02, [H, 0, 0]); for (const s of [-1, 1]) o.box('red', s * 0.48, 0.5, 0, 0.06, 1, 1).box('glass', s * 0.48, 1.6, 0, 0.02, 1.2, 0.9).box('red', s * 0.48, 1.15, 0.46, 0.08, 2.3, 0.08); },
  bones: (o, _v, x) => { for (let i = 0; i < 4; i++) o.cyl('lime', (hash(i, x) - 0.5) * 1.4, 0.04, (hash(i, x + 1) - 0.5) * 1.2, 0.03, 0.5, [H, i, 0]); o.ball('lime', 0.5, 0.14, 0.2, 0.15).cyl('lime', 0.7, 0.3, 0.2, 0.03, 0.4, [0, 0, -0.8], 0.01).cyl('lime', 0.3, 0.3, 0.2, 0.03, 0.4, [0, 0, 0.8], 0.01); },
  /** Рамочный улей на подставке: дно с летковой доской, корпус, магазин, крышка с кирпичом от ветра */
  hive2: (o, v) => {
    const body = pick<Mat>(['yellow', 'mint', 'lime', 'blue'], v), top = pick<Mat>(['lime', 'yellow', 'mint'], v + 1);
    legs(o, 0.27, 0.22, 0.22).box('wood', 0, 0.245, 0, 0.66, 0.05, 0.56).box('wood', 0, 0.29, 0.03, 0.58, 0.04, 0.58).box('wood', 0, 0.28, 0.37, 0.46, 0.02, 0.14, [0.18, 0, 0]);
    o.box(body, 0, 0.47, 0, 0.56, 0.32, 0.5).box('black', 0, 0.33, 0.251, 0.34, 0.025, 0.004).box('dark', 0, 0.632, 0, 0.564, 0.008, 0.504).box(top, 0, 0.735, 0, 0.56, 0.2, 0.5);
    for (const s of [-1, 1]) o.box('dark', s * 0.281, 0.52, 0, 0.004, 0.035, 0.15).box('dark', s * 0.281, 0.76, 0, 0.004, 0.03, 0.13);
    o.box('roofR', 0, 0.87, 0, 0.64, 0.06, 0.58).box('roofR', 0, 0.83, 0, 0.62, 0.03, 0.56).box('rust', 0.1 - (v % 2) * 0.2, 0.93, -0.06, 0.22, 0.065, 0.11);
    for (let i = 0; i < 4; i++) o.box('amber', -0.12 + i * 0.08 + (i % 2) * 0.02, 0.3, 0.33 + (i % 3) * 0.04, 0.018, 0.012, 0.03);
  },
  press: o => { legs(o, 0.36, 0.36, 0.4); o.cyl('steel', 0, 0.8, 0, 0.45, 0.8, undefined, 0.45, 24).ring('dark', 0, 1.2, 0, 0.45, 0.025, [H, 0, 0]).box('steel', 0, 1.24, 0, 0.9, 0.06, 0.08).cyl('steel', 0.3, 1.36, 0, 0.02, 0.24).ball('wood', 0.3, 1.5, 0, 0.05).cyl('gold', 0, 0.5, 0.52, 0.05, 0.2, [H, 0, 0]).cyl('copper', 0, 0.16, 0.6, 0.18, 0.3).cyl('gold', 0, 0.32, 0.6, 0.16, 0.01); },
  barrels: (o, _v, x) => { const C: Mat[] = ['blue', 'rust', 'green', 'red']; [[-0.36, -0.3], [0.36, -0.28], [0, 0.36]].forEach(([a, c], i) => { o.cyl(pick(C, hash(i, x) * 4), a, 0.45, c, 0.31, 0.9, undefined, 0.31, 18); for (const y of [0.3, 0.6]) o.ring('dark', a, y, c, 0.315, 0.015, [H, 0, 0]); }); },
  still: o => { o.box('concrete', 0, 0.2, 0, 1.4, 0.4, 0.9).cyl('copper', -0.3, 0.85, 0, 0.4, 0.9, undefined, 0.34, 20).ball('copper', -0.3, 1.32, 0, 0.32).cyl('copper', 0.1, 1.55, 0, 0.04, 0.9, [0, 0, 1.2]).cyl('wood', 0.5, 0.75, 0, 0.24, 0.7).ring('copper', 0.5, 0.95, 0, 0.2, 0.02, [H, 0, 0]).cyl('glass', 0.5, 0.5, 0.4, 0.09, 0.3); },
  shack: (o, v) => shack(o, v),
  stack: (o, v) => {
    shack(o, v); shack(o, v + 1, 2.7, 0); o.box('wood', 0, 2.74, 1.9, 5.8, 0.08, 1); for (const a of [-2.8, 0, 2.8]) o.box('steel', a, 3.2, 2.36, 0.05, 0.9, 0.05).box('steel', a, 1.36, 2.36, 0.07, 2.7, 0.07);
    o.box('steel', 0, 3.62, 2.36, 5.7, 0.05, 0.05); for (let i = 0; i < 8; i++) o.box('steel', 2.6, 0.3 + i * 0.33, 2.5, 0.5, 0.04, 0.04);
  },
  heap: (o, v, x) => heap(o, 5, 4, 2.8, x + v), heapBig: (o, v, x) => heap(o, 9.4, 7.4, 6.4, x + v),
  crane: o => {
    o.box('concrete', 0, 0.3, 0, 2.4, 0.6, 2.4);
    for (let y = 0.6; y < 12; y += 1.2) { for (const a of [-0.5, 0.5]) for (const c of [-0.5, 0.5]) o.box('orange', a, y + 0.6, c, 0.12, 1.2, 0.12); for (const s of [-0.5, 0.5]) o.box('orange', 0, y + 0.6, s, 0.07, 1.5, 0.07, [0, 0, 0.7]).box('orange', s, y + 0.6, 0, 0.07, 1.5, 0.07, [0.7, 0, 0]); }
    o.box('yellow', 0, 12.8, 0.4, 1.7, 1.5, 1.9).box('glass', 0, 12.9, 1.38, 1.4, 0.9, 0.05).box('dark', 0, 13.65, 0.3, 2, 0.1, 2.3);
    for (const s of [-0.4, 0.4]) o.box('orange', s, 14.3, -5, 0.14, 0.14, 12.5, [0.06, 0, 0]).box('orange', s, 14.1, 3.6, 0.14, 0.14, 4.5);
    for (let i = 0; i < 12; i++) o.box('orange', 0, 14.1 + i * 0.05, -i, 0.07, 0.07, 1.2, [0, i % 2 ? 0.7 : -0.7, 0]);
    // противовес, трос и тяжёлая шайба электромагнита с медной обмоткой, цепями и прилипшим ломом
    o.box('concrete', 0, 13.6, 5.2, 1.5, 1.3, 1.1).cyl('dark', 0, 10.6, -10.6, 0.03, 7.6).box('yellow', 0, 6.6, -10.6, 0.46, 0.48, 0.46);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3;
      o.cyl('steel', Math.cos(a) * 0.42, 5.85, -10.6 + Math.sin(a) * 0.42, 0.02, 1.15, [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], 0.02, 6);
    }
    o.cyl('dark', 0, 5.22, -10.6, 1.05, 0.34, undefined, 1.05, 18).ring('hazard', 0, 5.22, -10.6, 1.06, 0.08, [H, 0, 0]).ring('copper', 0, 5.38, -10.6, 0.72, 0.09, [H, 0, 0]);
    o.box('rust', 0.25, 4.78, -10.6, 1.35, 0.56, 0.95, [0.18, 0.4, 0.14]).box('teal', -0.4, 4.7, -10.4, 0.7, 0.4, 0.5, [-0.2, 0.7, 0.1]).ball('red', 0, 14.9, -11, 0.14);
  },
  /** Гидравлический пресс Горы Мусора: тяжёлая станина, цилиндр, пульт и брикеты спрессованного металла */
  scrapPress: o => {
    o.box('concrete', 0, 0.12, 0, 2.8, 0.24, 2.2);
    o.box('rust', 0, 0.58, 0, 2.2, 0.68, 1.5).box('dark', 0, 0.95, 0, 1.8, 0.08, 1.1);
    for (const sx of [-1.02, 1.02]) o.box('rib', sx, 1.4, 0, 0.24, 2.3, 1.2).box('hazard', sx, 1.4, 0.62, 0.22, 0.28, 0.04);
    o.box('rib', 0, 2.48, 0, 2.4, 0.3, 1.3).cyl('steel', 0, 1.98, 0, 0.26, 0.8, undefined, 0.26, 14).cyl('orange', 0, 2.86, 0, 0.34, 0.55, undefined, 0.34, 14);
    o.box('steel', 0, 1.52, 0, 1.55, 0.16, 0.96);
    // смятый тюк металлолома прямо под прессом и два готовых брикета сбоку
    o.box('teal', 0, 1.2, 0, 1.15, 0.44, 0.85, [0, 0.06, 0]).box('rust', 0.12, 1.24, 0.08, 0.75, 0.38, 0.62, [0, -0.14, 0]);
    o.box('rust', -1.05, 0.48, 0.9, 0.58, 0.46, 0.54, [0, 0.18, 0]).box('orange', -0.45, 0.46, 0.92, 0.52, 0.44, 0.52, [0, -0.1, 0]);
    // пульт управления с рычагами
    o.box('tech', 1.22, 0.68, 0.72, 0.36, 1.1, 0.42).box('red', 1.22, 1.28, 0.72, 0.12, 0.08, 0.12).cyl('steel', 1.12, 1.38, 0.72, 0.02, 0.28, [0.25, 0, 0], 0.02, 6);
  },
  /** Лавка второго ряда рынка Горы: прилавок на ящиках, навес на четырёх жердях, товар по виду (v): скобянка, тряпьё, посуда, овощи */
  lavka: (o, v, x) => {
    const cloth: Mat = pick<Mat>(['burlap', 'wine', 'teal', 'green'], v); for (const s of [-1.3, 0, 1.3]) o.box('crateBox', s, 0.43, 0, 0.9, 0.86, 0.8);
    o.box('wood', 0, 0.92, 0, 3.6, 0.07, 1.15).box(cloth, 0, 0.72, 0.585, 3.5, 0.46, 0.02);
    for (const s of [-1.72, 1.72]) o.cyl('wood', s, 1.15, 0.72, 0.045, 2.3).cyl('wood', s, 1.3, -1.6, 0.045, 2.6);
    for (let i = 0; i < 6; i++) o.box(i % 2 ? cloth : 'burlap', -1.55 + i * 0.62, 2.47 - (i % 2) * 0.01, -0.42, 0.63, 0.035, 2.75, [0.13, 0, 0]);
    for (let i = 0; i < 9; i++) o.box(i % 2 ? 'cream' : (['copper', 'red', 'teal', 'mint'] as Mat[])[v], -1.65 + i * 0.4125, 2.2, 0.955, 0.41, 0.24, 0.025);   // подзор: по цвету лавку узнают издалека
    const r = (i: number) => hash(i, x);
    if (v === 0) {   // скобянка: лотки гвоздей, инструмент на верёвке, петли и шестерни
      for (let i = 0; i < 4; i++) { o.box('crateBox', -1.4 + i * 0.5, 1.02, 0.25, 0.44, 0.13, 0.5); for (let k = 0; k < 7; k++) o.box(k % 3 ? 'steel' : 'rust', -1.4 + i * 0.5 + (r(k + i * 9) - 0.5) * 0.3, 1.1, 0.25 + (r(k + i * 7) - 0.5) * 0.34, 0.12, 0.02, 0.02, [0, r(k) * 6, 0]); }
      for (let i = 0; i < 4; i++) o.ring(i % 2 ? 'rust' : 'steel', 0.72 + (i % 2) * 0.42, 0.98 + (i > 1 ? 0.05 : 0), 0.1 + (i > 1 ? 0.24 : 0), 0.13, 0.035, [H, 0, 0]);
      o.box('dark', 0, 2.1, -1.56, 3.4, 0.02, 0.02); for (let i = 0; i < 7; i++) o.box(i % 3 ? 'steel' : 'rust', -1.4 + i * 0.46, 1.88 - (i % 2) * 0.05, -1.56, 0.05, 0.44, 0.03).box('wood', -1.4 + i * 0.46, 1.62, -1.56, 0.06, 0.16, 0.04);
    } else if (v === 1) {   // тряпьё: стопки на прилавке, пальто на перекладине
      const C: Mat[] = ['blue', 'burlap', 'wine', 'green', 'cloth']; for (let i = 0; i < 5; i++) for (let k = 0; k < 3 + (i % 2); k++) o.box(C[(i + k) % 5], -1.4 + i * 0.68, 0.99 + k * 0.075, 0.1, 0.5, 0.07, 0.4, [0, (r(i * 5 + k) - 0.5) * 0.2, 0]);
      o.cyl('wood', 0, 2.05, -1.56, 0.025, 3.4, [0, 0, H]); o.softly(q => { for (let i = 0; i < 5; i++) q.box(C[(i * 2 + 1) % 5], -1.25 + i * 0.62, 1.5, -1.5, 0.44, 0.95, 0.12).box(C[(i * 2 + 1) % 5], -1.25 + i * 0.62, 1.68, -1.5, 0.66, 0.5, 0.1); });
    } else if (v === 2) {   // посуда: чашки, миски, чайники, бутылки
      for (let i = 0; i < 9; i++) o.cyl(pick<Mat>(['cream', 'teal', 'mint', 'white'], i), -1.5 + i * 0.37, 1.0, 0.34, 0.045, 0.09, undefined, 0.055, 12); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) o.cyl(k % 2 ? 'cream' : 'teal', -1.35 + i * 0.5, 0.98 + k * 0.035, -0.02, 0.1, 0.03, undefined, 0.17, 18);
      for (let i = 0; i < 2; i++) o.ball(i ? 'red' : 'steel', 0.85 + i * 0.5, 1.07, -0.02, 0.13).cyl('dark', 0.85 + i * 0.5, 1.21, -0.02, 0.03, 0.04).cyl('steel', 1.02 + i * 0.5, 1.1, -0.02, 0.02, 0.18, [0, 0, -0.9]); for (let i = 0; i < 6; i++) o.cyl(i % 2 ? 'bronze' : 'glass', -1.5 + i * 0.22, 1.09, -0.38, 0.045, 0.26, undefined, 0.025, 10);
    } else {   // овощи: репа и лук в ящиках, весы, пучки зелени
      for (let i = 0; i < 4; i++) { o.box('crateBox', -1.35 + i * 0.62, 1.04, 0.15, 0.56, 0.18, 0.62); for (let k = 0; k < 8; k++) o.ball(i % 2 ? 'copper' : k % 3 ? 'cream' : 'wine', -1.52 + i * 0.62 + (k % 4) * 0.115, 1.15 + (k > 3 ? 0.03 : 0), 0.02 + Math.floor(k / 4) * 0.24, 0.075); }
      o.box('steel', 1.3, 1.0, 0.1, 0.36, 0.1, 0.3).cyl('steel', 1.3, 1.12, 0.1, 0.04, 0.12).cyl('copper', 1.3, 1.19, 0.1, 0.1, 0.03, undefined, 0.2, 18); o.box('dark', 0, 2.1, -1.56, 3.4, 0.02, 0.02); for (let i = 0; i < 6; i++) o.cyl('leaf', -1.4 + i * 0.55, 1.93, -1.56, 0.02, 0.32, undefined, 0.09, 8);
    }
    o.cyl('dark', 0, 2.24, 0.1, 0.008, 0.36).ball('lamp', 0, 2.05, 0.1, 0.06);
  },
  noodle: o => {
    o.box('wood', 0, 0.5, 0.2, 4, 1, 0.7).box('steel', 0, 1.03, 0.2, 4.1, 0.06, 0.8); for (const s of [-1.9, 1.9]) o.box('wood', s, 1.3, -0.8, 0.1, 2.6, 0.1).box('wood', s, 1.3, 0.6, 0.1, 2.6, 0.1);
    for (let i = 0; i < 8; i++) o.box(i % 2 ? 'red' : 'lime', -1.84 + i * 0.525, 2.65, 0.1, 0.52, 0.05, 2.3, [0.16, 0, 0]).cyl(i % 2 ? 'red' : 'lime', -1.84 + i * 0.525, 2.44, 1.22, 0.26, 0.02, [H, 0, 0]);
    o.cyl('dark', -1.1, 1.3, 0.1, 0.34, 0.46, undefined, 0.36, 20).cyl('cream', -1.1, 1.5, 0.1, 0.3, 0.02).cyl('steel', -0.2, 1.22, 0.1, 0.26, 0.3);
    for (let i = 0; i < 5; i++) o.cyl(pick<Mat>(['lime', 'red', 'teal'], i), 0.5 + (i % 3) * 0.3, 1.11 + (i > 2 ? 0.1 : 0), 0.2, 0.13, 0.09, undefined, 0.08);
    for (const a of [-1.2, 0, 1.2]) o.cyl('steel', a, 0.35, 1.15, 0.03, 0.7).cyl('red', a, 0.72, 1.15, 0.2, 0.06).ball('amber', a, 2.2, 0.9, 0.1);
  },
  pipes: o => { for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - y; i++) o.cyl('pipe', 0, 0.17 + y * 0.29, -0.5 + i * 0.34 + y * 0.17, 0.165, 4, [0, 0, H]).cyl('black', 2.005, 0.17 + y * 0.29, -0.5 + i * 0.34 + y * 0.17, 0.13, 0.01, [0, 0, H]); for (const s of [-1.4, 1.4]) o.box('wood', s, 0.5, 0.75, 0.1, 1, 0.1); },
  crates: (o, _v, x) => { ([[-0.6, 0.4, 0, 1.1, 0.8, 1], [0.6, 0.4, 0.1, 1, 0.8, 1.1], [-0.1, 1.15, 0, 1.1, 0.7, 0.9]] as const).forEach(([a, y, c, w, h, d], i) => { o.box('crateBox', a, y, c, w, h, d, [0, (hash(i, x) - 0.5) * 0.1, 0]); for (const k of [-0.34, 0.34]) o.box('wood', a, y + k * h, c + d / 2 + 0.05, w, 0.1, 0.03); }); },
  tyrebed: (o, _v, x) => { for (let y = 0; y < 2; y++) o.ring('black', 0, 0.12 + y * 0.22, 0, 0.42, 0.14, [H, 0, 0]); o.cyl('soil', 0, 0.36, 0, 0.36, 0.08); for (let i = 0; i < 8; i++) { const a = i * 0.8, r = i ? 0.24 : 0; o.cyl('leaf', Math.cos(a) * r, 0.5, Math.sin(a) * r, 0.012, 0.3).ball(pick<Mat>(['red', 'yellow', 'lime'], hash(i, x) * 3), Math.cos(a) * r, 0.66, Math.sin(a) * r, 0.07); } },
  robot: o => { o.box('tech', 0, 0.45, 0, 0.7, 0.8, 0.5, [0, 0, 0.3]).ball('tech', 0.36, 1, 0.1, 0.26).box('black', 0.4, 1.02, 0.33, 0.3, 0.1, 0.04).cyl('steel', -0.6, 0.2, 0.3, 0.06, 0.8, [H, 0.4, 0]).cyl('steel', 0.7, 0.15, -0.2, 0.06, 0.7, [0, 0, H]).box('lime', 0, 0.02, 0.9, 0.5, 0.02, 0.34, [0, 0.3, 0]); },
  sofaSet: o => { o.box('wine', 0, 0.3, 0, 2, 0.5, 0.8).box('wine', 0, 0.75, -0.34, 2, 0.6, 0.2).box('wine', -0.95, 0.5, 0, 0.2, 0.6, 0.8).box('wine', 0.95, 0.5, 0, 0.2, 0.6, 0.8).box('mint', 0.4, 0.66, -0.1, 0.4, 0.34, 0.14, [-0.4, 0, 0.2]).box('crateBox', 0, 0.2, 1, 0.8, 0.4, 0.5).cyl('copper', 0.1, 0.46, 1, 0.06, 0.1).cyl('teal', -0.2, 0.5, 1.05, 0.04, 0.2); },
  plaza: o => { o.cyl('asphaltY', 0, 0.02, 0, 7.6, 0.03, undefined, 7.6, 48).cyl('sand', 0, 0.03, 0, 5.8, 0.03, undefined, 5.8, 48); for (let i = 0; i < 12; i++) o.box('slab', Math.cos(i * 0.5236) * 4.2, 0.045, Math.sin(i * 0.5236) * 4.2, 3, 0.012, 0.16, [0, -i * 0.5236, 0]); },
  busstop: o => { for (const s of [-1.8, 1.8]) for (const k of [-0.6, 0.6]) o.box('teal', s, 1.15, k, 0.1, 2.3, 0.1); o.box('teal', 0, 2.38, 0.1, 4.3, 0.1, 1.8, [0.06, 0, 0]).box('glass', 0, 1.3, -0.6, 3.6, 1.6, 0.04).box('wood', 0, 0.45, -0.3, 3, 0.07, 0.4).box('dark', -1.2, 0.22, -0.3, 0.08, 0.44, 0.34).box('dark', 1.2, 0.22, -0.3, 0.08, 0.44, 0.34).box('lime', 1.2, 1.5, -0.56, 0.8, 1, 0.02); },
  flag: (o, v) => { o.cyl('steel', 0, 3, 0, 0.05, 6).ball('gold', 0, 6.05, 0, 0.1).cyl('concrete', 0, 0.1, 0, 0.4, 0.2); for (let i = 0; i < 4; i++) o.box(v ? 'teal' : 'orange', 0.25 + i * 0.45, 5.3, Math.sin(i) * 0.1, 0.48, 1, 0.02, [0, Math.cos(i) * 0.3, 0]); o.cyl('lime', 0.9, 5.3, 0.12, 0.28, 0.02, [H, 0, 0]); },
  slide: o => { for (let i = 0; i < 5; i++) o.box('steel', -1.5 + i * 0.07, 0.25 + i * 0.28, 0, 0.1, 0.04, 0.6); for (const s of [-0.32, 0.32]) o.box('yellow', -1.36, 0.95, s, 0.06, 2, 0.06, [0, 0, -0.16]).box('yellow', 0.15, 0.9, s, 2.9, 0.2, 0.05, [0, 0, -0.5]); o.box('steel', -1.05, 1.5, 0, 0.6, 0.06, 0.64).box('steel', 0.2, 0.84, 0, 2.8, 0.04, 0.6, [0, 0, -0.5]); },
  hopscotch: o => { for (let i = 0; i < 7; i++) for (const x of i % 2 ? [-0.3, 0.3] : [0]) for (const s of [-1, 1]) o.box('lime', x, 0.025, -1.8 + i * 0.6 + s * 0.28, 0.58, 0.01, 0.04).box('lime', x + s * 0.28, 0.025, -1.8 + i * 0.6, 0.04, 0.01, 0.58); o.cyl('red', 0, 0.03, 2.6, 0.5, 0.012, undefined, 0.5, 24).box('rust', 0.3, 0.05, -0.6, 0.12, 0.05, 0.12); },
  board: (o, _v, x) => { for (const s of [-1.1, 1.1]) o.box('wood', s, 1, 0, 0.1, 2, 0.1); o.box('wood', 0, 1.35, 0, 2.3, 1.1, 0.06).box('roofR', 0, 2.06, 0.05, 2.7, 0.06, 0.6, [0.2, 0, 0]); for (let i = 0; i < 6; i++) o.box(pick<Mat>(['lime', 'cream', 'yellow', 'mint'], hash(i, x) * 4), -0.8 + (i % 3) * 0.75, 1.6 - Math.floor(i / 3) * 0.5, 0.04, 0.5, 0.4, 0.01, [0, 0, (hash(i, x) - 0.5) * 0.16]); },
  tent: o => { for (const s of [-1, 1]) o.box('green', 0, 1.02, s * 0.78, 3.9, 0.05, 2.5, [s * 0.92, 0, 0]); o.box('green', -1.9, 0.9, 0, 0.04, 1.7, 1.5); o.box('wood', 0, 0.25, 0.6, 2, 0.1, 0.7).box('burlap', 0, 0.36, 0.6, 1.9, 0.12, 0.66).cyl('wood', 1.95, 1, 0, 0.04, 2).cyl('wood', -1.95, 1, 0, 0.04, 2); },
  target: o => { o.box('wood', 0, 0.9, -0.04, 0.1, 1.8, 0.08).cyl('lime', 0, 1.35, 0, 0.45, 0.05, [H, 0, 0], 0.45, 24).cyl('red', 0, 1.35, 0.01, 0.32, 0.05, [H, 0, 0], 0.32, 24).cyl('lime', 0, 1.35, 0.02, 0.2, 0.05, [H, 0, 0]).cyl('red', 0, 1.35, 0.03, 0.08, 0.05, [H, 0, 0]); for (let i = 0; i < 4; i++) o.ball('black', hash(i, 5) * 0.5 - 0.25, 1.15 + hash(i, 6) * 0.4, 0.06, 0.015); },
  truck: o => {
    o.box('green', 0, 1.4, 2, 2.2, 1.5, 1.7).box('glass', 0, 1.7, 2.87, 1.9, 0.6, 0.04).box('green', 0, 0.95, 0.2, 2, 0.2, 5.9).box('green', 0, 0.95, 3, 2, 0.6, 0.2).box('wood', 0, 1.2, -1.2, 2.3, 0.1, 3.8);
    for (const s of [-1, 1]) { o.box('wood', s * 1.12, 1.5, -1.2, 0.06, 0.6, 3.8).ball('amber', s * 0.7, 1, 3.1, 0.12); for (const z of [2, -0.6, -2.1]) o.cyl('black', s * 1, 0.5, z, 0.5, 0.36, [0, 0, H], 0.5, 22).cyl('steel', s * 1.19, 0.5, z, 0.2, 0.02, [0, 0, H]); }
    for (let i = 0; i < 4; i++) o.box('burlap', 0, 2.5 + Math.sin(i * 1.05) * 0.16, -2.6 + i * 0.95, 2.3, 0.06, 1); for (const z of [-3, 0.6]) for (const s of [-1.1, 1.1]) o.cyl('steel', s, 2, z, 0.03, 1.2);
  },
  parade: o => { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) o.box('yellow', s * (5 + i * 1.1), 0.06, 0, 0.1, 0.012, 9); for (const s of [-4.5, 4.5]) o.box('yellow', 0, 0.06, s, 17, 0.012, 0.1); },
  // ——— амбар Сухого Ключа: половина полок пустая — «налог» Колесу ———
  larder: (o, v, x) => {
    for (const s of [-1.45, 0, 1.45]) for (const c of [-0.24, 0.24]) o.box('wood', s, 1.1, c, 0.08, 2.2, 0.08);
    for (let y = 0; y < 4; y++) { o.box('wood', 0, 0.2 + y * 0.62, 0, 3, 0.05, 0.56); if ((y + v) % 2) { for (let i = 0; i < 9; i++) if (hash(i, y + x) > 0.25) o.cyl(pick<Mat>(['glass', 'copper', 'cream'], hash(y, i) * 3), -1.25 + i * 0.31, 0.225 + y * 0.62 + 0.1, (hash(i, y) - 0.5) * 0.2, 0.075, 0.2, undefined, 0.07, 10); }
      else if (y < 3) o.box('burlap', -0.9 + hash(y, x) * 1.6, 0.225 + y * 0.62 + 0.03, 0.02, 0.5, 0.06, 0.34, [0, 0.2, 0]); }
  },
  sacks: (o, _v, x) => { ([[-0.42, 0.2, 0.15], [0.42, 0.2, 0.1], [0, 0.2, -0.32], [-0.2, 0.58, 0], [0.32, 0.58, -0.1], [0.05, 0.94, -0.04]] as const).forEach(([a, y, c], i) => { o.box('burlap', a, y, c, 0.74, 0.36, 0.5, [0, (hash(i, x) - 0.5) * 0.5, 0]); o.ball('burlap', a + 0.38, y + 0.02, c, 0.09); }); },
  scales: o => { o.box('wood', 0, 0.4, 0, 0.7, 0.8, 0.5); o.cyl('steel', 0, 1, 0, 0.03, 0.44).box('copper', 0, 1.2, 0, 0.7, 0.03, 0.03); for (const s of [-1, 1]) { o.cyl('dark', s * 0.33, 1.08, 0, 0.006, 0.24); o.cyl('copper', s * 0.33, 0.95, 0, 0.09, 0.03, undefined, 0.14, 16); } o.cyl('dark', 0.33, 1.0, 0, 0.05, 0.08); },
  // ——— «Колесо» ———
  bunkBed: (o, v, x) => { for (const s of [-0.95, 0.95]) for (const c of [-0.4, 0.4]) o.cyl('rust', s, 0.88, c, 0.03, 1.76); for (const [i, y] of [0.42, 1.24].entries()) { o.box('rust', 0, y, 0, 1.9, 0.05, 0.82).box('burlap', 0, y + 0.08, 0, 1.84, 0.12, 0.76).box(pick<Mat>(['green', 'red', 'blue'], v + i), 0.25, y + 0.16, 0, 1.2, 0.05, 0.8, [0, (hash(i, x) - 0.5) * 0.12, 0]).box('cream', -0.72, y + 0.18, 0, 0.34, 0.1, 0.5); } o.box('dark', 0.6, 0.12, 0.2, 0.4, 0.22, 0.3); },
  potStove: o => { o.cyl('dark', 0, 0.06, 0, 0.34, 0.12, undefined, 0.3).cyl('rust', 0, 0.5, 0, 0.3, 0.78, undefined, 0.26, 18).cyl('dark', 0, 0.92, 0, 0.32, 0.06).cyl('rust', 0, 1.86, -0.1, 0.07, 1.86).box('amber', -0.29, 0.42, 0, 0.03, 0.14, 0.22).box('dark', -0.31, 0.52, 0, 0.03, 0.05, 0.28); for (const y of [0.3, 0.7]) o.ring('dark', 0, y, 0, 0.29, 0.015, [H, 0, 0]); o.cyl('steel', 0.02, 1.03, 0.04, 0.12, 0.16); },
  cards: (o, _v, x) => { o.ring('black', 0, 0.16, 0, 0.36, 0.15, [H, 0, 0]).ring('black', 0, 0.42, 0, 0.36, 0.15, [H, 0, 0]).cyl('wood', 0, 0.62, 0, 0.55, 0.05, undefined, 0.55, 20); for (let i = 0; i < 9; i++) o.box(i % 3 ? 'cream' : 'red', (hash(i, x) - 0.5) * 0.7, 0.65 + i * 0.001, (hash(x, i) - 0.5) * 0.7, 0.07, 0.004, 0.1, [0, hash(i, 3) * 6, 0]); o.cyl('glass', 0.3, 0.75, 0.2, 0.035, 0.22).cyl('gold', -0.2, 0.655, 0.3, 0.04, 0.02).cyl('gold', -0.12, 0.655, 0.34, 0.04, 0.02); },
  workbench: o => {
    o.box('wood', 0, 0.94, 0, 2.6, 0.08, 0.75); for (const s of [-1.2, 1.2]) for (const c of [-0.3, 0.3]) o.box('rust', s, 0.45, c, 0.08, 0.9, 0.08); o.box('rust', 0, 0.3, 0, 2.4, 0.04, 0.6);
    o.box('steel', -0.95, 1.07, 0.18, 0.2, 0.18, 0.26).cyl('steel', -0.95, 1.08, 0.38, 0.02, 0.24, [H, 0, 0]);   // тиски
    o.box('deck', 0, 1.6, -0.34, 2.5, 1, 0.04); for (let i = 0; i < 8; i++) { const a = -1.05 + i * 0.3; o.box(i % 3 ? 'steel' : 'red', a, 1.62 + (i % 2) * 0.1, -0.3, 0.05, 0.34 + (i % 3) * 0.1, 0.03, [0, 0, (i % 2 ? 1 : -1) * 0.08]); }
    o.box('red', 0.5, 1.09, 0.1, 0.5, 0.22, 0.26).cyl('dark', 0.98, 1.08, 0.1, 0.07, 0.2).ring('steel', -0.3, 1.0, 0.1, 0.16, 0.03, [H, 0, 0]);
  },
  hoist: o => {   // тренога с цепью и снятым мотором
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; o.cyl('rust', Math.sin(a) * 0.42, 1.12, Math.cos(a) * 0.42, 0.035, 2.36, [-Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36]); }
    o.ball('dark', 0, 2.2, 0, 0.09); for (let i = 0; i < 10; i++) o.ring('steel', 0, 2.1 - i * 0.09, 0, 0.03, 0.01, [0, i % 2 ? H : 0, 0]);
    o.box('steel', 0, 0.95, 0, 0.62, 0.4, 0.4).box('rust', 0, 1.18, 0, 0.5, 0.08, 0.3); for (let i = 0; i < 4; i++) o.cyl('dark', -0.21 + i * 0.14, 1.24, 0, 0.04, 0.08).cyl('rust', -0.21 + i * 0.14, 0.92, 0.26, 0.03, 0.16, [H, 0, 0]); o.cyl('dark', 0.36, 0.95, 0, 0.13, 0.08, [0, 0, H]); o.box('black', 0, 0.012, 0, 0.9, 0.012, 0.7);
  },
  rag: (o, v, x) => {   // шест логова «Колеса»: покрышка у земли, колпак и рваная тряпка
    o.cyl('rust', 0, 2.2, 0, 0.045, 4.4).ring('black', 0, 0.13, 0, 0.3, 0.13, [H, 0, 0]).cyl('steel', 0, 4.42, 0, 0.17, 0.05, [0, 0, 0.2]);
    for (let i = 0; i < 4; i++) o.box(v % 2 ? 'red' : 'orange', 0.2 + i * 0.27, 3.95 - i * 0.05, Math.sin(i * 1.3 + x) * 0.05, 0.28, 0.72 - i * 0.12 - hash(i, x) * 0.1, 0.02, [0, Math.sin(i + x) * 0.25, -0.12]);
  },
  tyreRow: (o, _v, x) => { for (let i = 0; i < 5; i++) o.ring('black', -1.9 + i * 0.95, -0.12, 0, 0.32, 0.12, [0, (hash(i, x) - 0.5) * 0.4, 0]); },   // вкопаны наполовину: торчат на 0,3 м, перешагнуть можно
  tyrePile: (o, v, x) => { for (let y = 0; y < 5 - v; y++) o.ring('black', -0.3 + (hash(y, x) - 0.5) * 0.1, 0.14 + y * 0.26, -0.25, 0.34, 0.14, [H, 0, 0]); for (let y = 0; y < 3; y++) o.ring('black', 0.34, 0.14 + y * 0.26, 0.3 + (hash(x, y) - 0.5) * 0.08, 0.32, 0.13, [H, 0, 0]); o.cyl('steel', 0.34, 0.76, 0.3, 0.2, 0.1); },
  bigWheel: o => {   // колесо карьерного самосвала на раме: по нему и зовётся лагерь
    const Y = 4; o.ring('black', 0, Y, 0, 2.95, 0.5).ring('dark', 0, Y, 0, 2.42, 0.16).ring('rust', 0, Y, 0, 1.1, 0.12); o.cyl('rust', 0, Y, 0, 0.55, 0.8, [H, 0, 0], 0.55, 20).cyl('gold', 0, Y, 0, 0.2, 0.9, [H, 0, 0], 0.2, 14);
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; o.box('black', Math.cos(a) * 3.42, Y + Math.sin(a) * 3.42, 0, 0.2, 0.42, 0.8, [0, 0, a]); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; o.box('rust', Math.cos(a) * 1.5, Y + Math.sin(a) * 1.5, 0, 1.9, 0.2, 0.14, [0, 0, a]); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; o.ball(i % 2 ? 'lamp' : 'amber', Math.cos(a) * 2.42, Y + Math.sin(a) * 2.42, 0.2, 0.09); }
    for (const s of [-1, 1]) for (const c of [-0.62, 0.62]) o.box('rust', s * 1.25, 2, c, 0.18, 4.7, 0.14, [0, 0, s * 0.55]);
    o.box('concrete', 0, 0.15, 0, 5, 0.5, 1.5); o.box('rust', 0, Y, 0.72, 0.4, 0.4, 0.1).box('rust', 0, Y, -0.72, 0.4, 0.4, 0.1);
  },
  sandbags: o => { for (let y = 0; y < 3; y++) for (let i = 0; i < 5 - (y % 2); i++) o.box('burlap', -1.2 + i * 0.6 + (y % 2) * 0.3, 0.15 + y * 0.28, 0, 0.6, 0.28, 0.5, [0, (hash(y, i) - 0.5) * 0.2, 0]); },
  lean: o => { o.box('burlap', 0, 1, 0, 3, 0.04, 2.7, [0.75, 0, 0]); for (const s of [-1.4, 1.4]) o.cyl('wood', s, 0.95, 0.9, 0.04, 1.9); o.box('blue', 0, 0.1, 0.2, 2, 0.14, 0.8).box('cream', -0.8, 0.22, 0.2, 0.4, 0.12, 0.6); },
  firepit: o => { for (let i = 0; i < 9; i++) o.ball('concrete', Math.cos(i * 0.7) * 0.55, 0.08, Math.sin(i * 0.7) * 0.55, 0.15); for (let i = 0; i < 4; i++) o.cyl('wood', 0, 0.16, 0, 0.06, 0.8, [1.2, i * 0.8, 0]); o.ball('amber', 0, 0.12, 0, 0.12).cyl('dark', 0.1, 0.62, 0, 0.16, 0.2); for (const s of [-0.6, 0.6]) o.cyl('steel', s, 0.45, 0, 0.02, 0.9); o.cyl('steel', 0, 0.88, 0, 0.015, 1.3, [0, 0, H]); },
  poems: (o, _v, x) => { o.box('rust', 0, 0.95, 0, 2.6, 1.5, 0.06, [-0.1, 0, 0]); for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) o.box('lime', -0.95 + k * 0.45, 1.4 - i * 0.28, 0 + i * 0.028 - 0.005, 0.2 + hash(i, k + x) * 0.2, 0.06, 0.01, [-0.1, 0, (hash(k, i) - 0.5) * 0.1]); for (const s of [-1, 1]) o.box('wood', s * 1.2, 0.5, -0.12, 0.1, 1, 0.1); },
  flagRag: o => { o.cyl('rust', 0, 2, 0, 0.05, 4).box('red', 0.5, 3.4, 0, 0.9, 0.9, 0.02, [0, 0.3, 0.1]).ball('lime', 0, 4.1, 0, 0.16); },
  chimes: o => { for (const s of [-0.9, 0.9]) o.box('wood', s, 1.1, 0, 0.09, 2.2, 0.09); o.box('wood', 0, 2.2, 0, 2.1, 0.09, 0.09); for (let i = 0; i < 9; i++) o.cyl('dark', -0.75 + i * 0.19, 2.02, 0, 0.005, 0.3).cyl(pick<Mat>(['copper', 'steel', 'glass'], i), -0.75 + i * 0.19, 1.65 - (i % 3) * 0.08, 0, 0.025, 0.4); },
};

/** Провисшие гирлянды между соседними столбами */
function garlands(b: Build, list: Thing[]) {
  const p = list.filter(t => t[0] === 'pole'), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < p.length; i++) for (let k = i + 1; k < p.length; k++) {
    const [, x0, z0] = p[i], [, x1, z1] = p[k], l = Math.hypot(x1 - x0, z1 - z0); if (l > 22) continue;
    const n = Math.round(l / 1.1); let prev = new THREE.Vector3(x0, 4.6, z0);
    for (let q = 1; q <= n; q++) {
      const f = q / n, cur = new THREE.Vector3(x0 + (x1 - x0) * f, 4.6 - Math.sin(f * Math.PI) * l * 0.045, z0 + (z1 - z0) * f), d = cur.clone().sub(prev), g = new THREE.BoxGeometry(0.02, d.length(), 0.02);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); b.add('black', g, [(prev.x + cur.x) / 2, (prev.y + cur.y) / 2, (prev.z + cur.z) / 2]);
      if (q < n) b.add(q % 3 ? 'amber' : 'lamp', new THREE.SphereGeometry(0.06, 8, 6), [cur.x, cur.y - 0.08, cur.z]); prev = cur;
    }
  }
}
const make = (town: string) => (b: Build) => {
  b.dusty = true;
  for (const h of BUILT) if (h.town === town) { house(b, { id: h.id, name: '', x: h.x, z: h.z, w: h.w, d: h.d, door: h.door, h: h.h, roof: STYLE[h.id][1] }, STYLE[h.id][0], TILED.has(h.id) ? 'kafelGrime' : undefined); if (LIVED.has(h.id)) room(b, h); }
  for (const [k, x, z, r = 0, v = 0] of THINGS[town]) DRAW[k](on(b, x, z, r), v, x, z);
  garlands(b, THINGS[town]);
};
const PROPS = TOWN_PROPS;
/** Вывески: текст, место, поворот, ширина, подпись; posts — отдельно стоящий щит на двух столбах, а не табличка на стене */
const SIGNS: Record<string, [string, [number, number, number], number, number, string?, 'posts'?][]> = {
  wheel: [['БАРАК', [342, 2.5, -18.82], 0, 1.8, 'ноги вытирать об новеньких'], ['МАСТЕРСКАЯ', [346, 2.5, 18.82], Math.PI, 2.4, 'чужое чиним, своё ломаем']],
  klyuch: [['АМБАР', [287, 3.4, 543.6], 0, 2.2]],
  gora: [['ЛАПША', [1318.6, 3.15, 67.7], Math.PI, 2.6, 'не спрашивай с чем'], ['СВЕЖИЙ ХЛАМ', [1337.6, 2.3, 46.2], 0, 2.6, 'берёшь одно, уносишь два']],
  hutor: [['ТИХО', [1277, 1.25, 612.6], Math.PI, 1.4, 'пчёлы работают', 'posts']],
  izdelie: [['ОСТАНОВКА «УТРО»', [739, 2.7, 14.4], 0, 3, 'автобус будет. когда-нибудь'], ['ШКОЛА', [750, 2.75, -39.9], 0, 2.2, 'вход со сменной обувью']],
  arsenal: [], zhgut: [], hmyr: [], harbor: [],
};
const POST = new THREE.MeshStandardMaterial({ color: '#5a4430', roughness: 0.92 });
/** Два столба и доска позади щита: вывеска стоит на земле, а не висит в воздухе */
function SignPosts({ at: [x, y, z], ry, w }: { at: [number, number, number]; ry: number; w: number }) {
  const g = terrainAt(x, z), h = w * 220 / 1024, top = y + h / 2 + 0.05;
  return <group position={[x, 0, z]} rotation-y={ry}>
    {[-1, 1].map(k => <mesh key={k} position={[k * (w / 2 - 0.08), (g + top) / 2, -0.06]} material={POST} castShadow><boxGeometry args={[0.09, top - g + 0.1, 0.09]} /></mesh>)}
    <mesh position={[0, y, -0.025]} material={POST} castShadow><boxGeometry args={[w + 0.08, h + 0.08, 0.04]} /></mesh>
  </group>;
}
function Near({ list, children }: { list: Thing[]; children: ReactNode }) {
  const g = useRef<THREE.Group>(null!), { camera } = useThree(), [cx, cz] = useMemo(() => [list.reduce((s, t) => s + t[1], 0) / list.length, list.reduce((s, t) => s + t[2], 0) / list.length], [list]);
  useFrame(() => { g.current.visible = levelAt(camera.position.x) === 4 && Math.hypot(camera.position.x - cx, camera.position.z - cz) < FAR; });
  return <group ref={g}>{children}</group>;
}
/** Ветка с листьями: рисунок на прозрачном листе */
function sprigTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; let n = 5; const r = () => hash(n++, 3.7);
  const leaf = (x: number, y: number, a: number, l: number) => {
    g.save(); g.translate(x, y); g.rotate(a); const h = 78 + r() * 26; g.fillStyle = `hsl(${h} ${34 + r() * 16}% ${24 + r() * 16}%)`;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -l * 0.42, l, 0); g.quadraticCurveTo(l * 0.45, l * 0.42, 0, 0); g.fill();
    g.strokeStyle = `hsl(${h - 8} 34% 46%)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(2, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore();
  };
  g.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const a = k * 0.7 + r() * 0.4, len = 66 + r() * 40; g.strokeStyle = '#4a3a26'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len); g.stroke();
    for (let i = 1; i <= 6; i++) for (const s of [-1, 1]) leaf(128 + Math.cos(a) * len * i / 6, 128 + Math.sin(a) * len * i / 6, a + s * (0.6 + r() * 0.6), 24 + r() * 12);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Крона: ветки с листьями вокруг скелетных ветвей; свет ложится как на объём, а не на каждый листок */
function crownGeo() {
  const out: THREE.BufferGeometry[] = [], at = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), mid = new THREE.Vector3(0, 2.75, 0);
  for (let i = 0; i < 170; i++) {
    const f = (k: number) => hash(i, k * 1.3 + 0.7), lobe = i % 6, a = [0.2, 1.45, 2.75, 4.05, 5.3, 0][lobe], far = lobe === 5 ? 0 : 0.85, rad = lobe === 5 ? 0.85 : 0.72;
    const u = f(1) * 6.283, v = Math.acos(2 * f(2) - 1), k = rad * Math.cbrt(0.25 + f(3) * 0.75);
    at.set(Math.cos(a) * far + Math.sin(v) * Math.cos(u) * k, (lobe === 5 ? 3.45 : 2.75 + (lobe % 2) * 0.22) + Math.cos(v) * k * 0.78, Math.sin(a) * far + Math.sin(v) * Math.sin(u) * k);
    const w = 0.62 + f(4) * 0.34, g = new THREE.PlaneGeometry(w, w).applyQuaternion(q.setFromEuler(e.set(f(5) * 6.28, f(6) * 6.28, f(7) * 6.28))).translate(at.x, at.y, at.z);
    const p = g.attributes.position, nr = g.attributes.normal, d = new THREE.Vector3(), shade = new Float32Array(p.count * 3), s = 0.62 + 0.38 * Math.min(1, at.distanceTo(mid) / 1.5);   // внутри кроны темнее
    for (let j = 0; j < p.count; j++) { d.set(p.getX(j), p.getY(j), p.getZ(j)).sub(mid).normalize(); nr.setXYZ(j, d.x, d.y * 0.8 + 0.25, d.z); shade.fill(s * (0.9 + f(8) * 0.2), j * 3, j * 3 + 3); }
    g.setAttribute('color', new THREE.BufferAttribute(shade, 3)); out.push(g);
  }
  return mergeGeometries(out)!;
}
/** Листва у самой камеры тает точками (узор — по листу, не по экрану: см. client-тест «шейдеры игры…»): иначе одна ветка закрывает треть кадра. Тень остаётся */
const NEAR_FADE = 'if (fract(dot(floor(vMapUv * 96.), vec2(.7548776662, .56984029))) > smoothstep(.8, 2.2, length(vViewPosition))) discard;';
let leafKit: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } | null = null;
function leaves() {
  if (leafKit) return leafKit;
  const mat = new THREE.MeshStandardMaterial({ map: sprigTex(), vertexColors: true, alphaTest: 0.4, alphaToCoverage: Q.shadows, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.7 });
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n  ' + NEAR_FADE); };   // изнанка листа освещена так же, как лицо
  mat.customProgramCacheKey = () => 'apple-leaves'; return leafKit = { geo: crownGeo(), mat };
}
function AppleLeaves({ list }: { list: Thing[] }) {
  const mesh = useMemo(() => {
    const t = list.filter(i => i[0] === 'apple'); if (!t.length) return null; const { geo, mat } = leaves(), im = new THREE.InstancedMesh(geo, mat, t.length), m = new THREE.Matrix4();
    t.forEach(([, x, z], i) => { const s = 0.94 + hash(x, z) * 0.14; im.setMatrixAt(i, m.compose(new THREE.Vector3(x, floorAt(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hash(z, x) * 0.5 - 0.25, 0)), new THREE.Vector3(s, s, s))); });
    im.castShadow = im.receiveShadow = true; im.raycast = () => {}; im.computeBoundingSphere(); return im;
  }, [list]);
  return mesh && <primitive object={mesh} />;
}
/** Жужжащие пчёлы вокруг ульев Хутора Пасечника (1 InstancedMesh) */
function HutorBees() {
  const hives = useMemo(() => THINGS.hutor.filter(t => t[0] === 'hive2').map(([, x, z]) => [x, z] as const), []);
  const count = hives.length * 6;
  const ref = useRef<THREE.InstancedMesh>(null!);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) }), []);
  useFrame(({ clock }) => {
    const im = ref.current; if (!im) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const [hx, hz] = hives[i % hives.length], ph = i * 1.73;
      const a = t * (2.2 + (i % 3) * 0.6) + ph, r = 0.42 + Math.sin(t * 1.9 + ph) * 0.22;
      tmp.p.set(hx + Math.cos(a) * r, 0.75 + Math.sin(t * 4.2 + ph) * 0.25 + (i % 2) * 0.2, hz + Math.sin(a) * r);
      tmp.m.compose(tmp.p, tmp.q, tmp.s);
      im.setMatrixAt(i, tmp.m);
    }
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, count]} material={MP().amber} raycast={() => {}}>
    <boxGeometry args={[0.045, 0.032, 0.06]} />
  </instancedMesh>;
}
const TOWN_MAKE = Object.keys(THINGS).map(id => ({ id, make: make(id) }));
export function TownLife() {
  return <group name="townlife">{TOWN_MAKE.map(({ id, make }) => <Near key={id} list={THINGS[id]}><Static make={make} /><AppleLeaves list={THINGS[id]} />
    {id === 'hutor' && <HutorBees />}{id === 'gora' && <MarketFolk />}
    {PROPS[id].map(([n, l]) => <Inst key={n} name={n} list={l} />)}
    {SIGNS[id].map(([text, at, ry, w, sub, posts], i) => <group key={i}><Sign text={text} pos={at} rot={ry} w={w} sub={sub} />{posts && <SignPosts at={at} ry={ry} w={w} />}</group>)}</Near>)}</group>;
}
