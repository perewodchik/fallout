// Рельеф пустоши: холмы, ложбины, сухое русло, ямы на дорогах, валуны. Считается один раз при загрузке из постоянных чисел —
// сервер и клиент получают одно и то же. Всё, что построено (поселения, точки заданий, база), стоит на ровных площадках y = 0.
// Описание — docs/systems/wasteland.md; вид — apps/client/src/Wasteland.tsx
import { WORLD, addWild, type Box } from './world.ts';
import { GROUND, terrainAt } from './ground.ts';
import { IZDELIE } from './legends/izdelie.ts';
import { SURF, ROAD, SURF_SPAWN, OVERLOOK, RIVER } from './surface.ts';
import { PATHS, PAVED, PLACES } from './places.ts';
import { PADS, KUPOL } from './legends/m12.ts';
import { BANK } from './legends/h2.ts';
import { H3_AT, HATCH9 } from './legends/h3.ts';
import { ZENIT } from './legends/m10.ts';
import { DAM } from './legends/m14.ts';
import { PARKING, RAMPS } from './vehicles.ts';
import { INTERACT, NPCS } from './mission.ts';
import { BASE, BASE_CX, BASE_CZ, CELL } from './building.ts';
import { ROAD_SIGNS, STATION } from './anchors.ts';
import { CAMPFIRES } from './campfire.ts';
import { RAD_SPOTS } from './rad.ts';
import { EFIR_VAN } from './legends/efir.ts';
import { MAILBOXES, SIREN_MASTS, TRAFFIC_POS } from './routine.ts';

type P = [number, number];
const sst = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
import { noise2 } from './noise.ts';
export { noise2 };
export const wildRng = (seed: number) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export function lineDist(l: P[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], dx = l[i][0] - ax, dz = l[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return best;
}

/** Асфальт: шоссе и улица пригорода (линия, ширина) */
export const ASPHALT: { line: P[]; w: number }[] = [{ line: [[771, 1008], ...ROAD, [500, -266]], w: 9 }, { line: [[418, 95], [460, 95.5], [513, 95]], w: 7 }, ...PAVED.map(line => ({ line, w: 6.4 }))];
/** Сухие русла: линия, ширина, глубина */
export const GULLIES: { line: P[]; w: number; d: number }[] = [
  { line: [[392, 52], [412, 34], [430, 14], [452, -8], [470, -18], [488, -22]], w: 8, d: 2.6 },
  { line: [[716, 160], [708, 128], [700, 100], [684, 80], [668, 66]], w: 8, d: 2.4 },
  { line: [[562, 92], [586, 80], [604, 66], [622, 62]], w: 6, d: 1.9 },
  { line: [[430, 170], [446, 200], [438, 236], [462, 262], [452, 296]], w: 9, d: 2.8 },
  { line: [[860, 110], [880, 150], [872, 196], [900, 230], [924, 236]], w: 9, d: 2.8 },
  { line: [[760, 420], [800, 470], [796, 520], [830, 560], [838, 610]], w: 10, d: 3 },
  { line: [[452, 474], [470, 520], [458, 570], [430, 610]], w: 9, d: 2.6 },   // огибает форт «Арсенал-9» с запада
  { line: [[1040, 330], [1070, 380], [1060, 430], [1090, 480]], w: 8, d: 2.4 },
  { line: [[1120, 110], [1150, 160], [1140, 220], [1172, 270]], w: 9, d: 2.8 },
  { line: [[300, 780], [350, 800], [380, 860], [370, 920]], w: 10, d: 3 },
  { line: [[940, 860], [1000, 870], [1030, 910], [1080, 930]], w: 9, d: 2.6 },
  { line: [[1180, 660], [1210, 710], [1190, 750]], w: 8, d: 2.4 },
];

/** Мизансцены: ровная площадка на своей высоте. Вид — Wasteland.tsx */
export type SceneKind = 'stop' | 'jam' | 'chimneys' | 'fence' | 'tractor' | 'grave' | 'pipes' | 'pylon';
export interface WildScene { kind: SceneKind; x: number; z: number; yaw: number; r: number }
export const SCENES: WildScene[] = [   // yaw — только по осям: у коробок столкновений нет поворота
  { kind: 'stop', x: 499, z: 8, yaw: Math.PI / 2, r: 5 }, { kind: 'jam', x: 503, z: -18, yaw: 0, r: 0 }, { kind: 'chimneys', x: 408, z: 60, yaw: 0, r: 10 },
  { kind: 'fence', x: 644, z: 86, yaw: 0, r: 8 }, { kind: 'tractor', x: 742, z: 138, yaw: Math.PI / 2, r: 5 }, { kind: 'grave', x: 556, z: 68, yaw: 0, r: 3 },
  { kind: 'pipes', x: 598, z: 74, yaw: 0, r: 6 }, { kind: 'pylon', x: 436, z: 36, yaw: Math.PI / 2, r: 6 }, { kind: 'fence', x: 398, z: -24, yaw: Math.PI / 2, r: 8 }, { kind: 'chimneys', x: 742, z: 180, yaw: Math.PI, r: 9 },
  // юг и восток большой долины: чтобы между поселениями было на что посмотреть из машины
  { kind: 'stop', x: 543.4, z: 300, yaw: Math.PI / 2, r: 5 }, { kind: 'stop', x: 1010, z: 635, yaw: 0, r: 5 }, { kind: 'stop', x: 1150, z: 43, yaw: 0, r: 5 }, { kind: 'stop', x: 694, z: 838, yaw: Math.PI / 2, r: 5 },
  { kind: 'jam', x: 589, z: 560, yaw: 0, r: 0 }, { kind: 'jam', x: 571, z: 412, yaw: 0, r: 0 }, { kind: 'jam', x: 1428, z: 320, yaw: 0, r: 0 },
  { kind: 'chimneys', x: 460, z: 226, yaw: 0, r: 10 }, { kind: 'chimneys', x: 690, z: 226, yaw: Math.PI, r: 9 }, { kind: 'chimneys', x: 1060, z: 520, yaw: 0, r: 10 }, { kind: 'chimneys', x: 566, z: 724, yaw: 0, r: 10 }, { kind: 'chimneys', x: 1200, z: 440, yaw: 0, r: 10 }, { kind: 'chimneys', x: 1000, z: 720, yaw: Math.PI, r: 9 }, { kind: 'chimneys', x: 800, z: 930, yaw: 0, r: 10 },
  { kind: 'fence', x: 700, z: 276, yaw: 0, r: 8 }, { kind: 'fence', x: 1100, z: 260, yaw: Math.PI / 2, r: 8 }, { kind: 'fence', x: 470, z: 580, yaw: 0, r: 8 }, { kind: 'fence', x: 760, z: 600, yaw: 0, r: 8 }, { kind: 'fence', x: 1180, z: 840, yaw: 0, r: 8 }, { kind: 'fence', x: 1390, z: 520, yaw: Math.PI / 2, r: 8 }, { kind: 'fence', x: 300, z: 440, yaw: 0, r: 8 },
  { kind: 'tractor', x: 418, z: 416, yaw: Math.PI / 2, r: 5 }, { kind: 'tractor', x: 1180, z: 560, yaw: 0, r: 5 }, { kind: 'tractor', x: 700, z: 560, yaw: Math.PI / 2, r: 5 }, { kind: 'tractor', x: 420, z: 640, yaw: 0, r: 5 }, { kind: 'tractor', x: 1240, z: 680, yaw: Math.PI / 2, r: 5 }, { kind: 'tractor', x: 880, z: 320, yaw: 0, r: 5 },
  { kind: 'grave', x: 600, z: 286, yaw: 0, r: 3 }, { kind: 'grave', x: 520, z: 560, yaw: 0, r: 3 }, { kind: 'grave', x: 866, z: 258, yaw: 0, r: 3 }, { kind: 'grave', x: 1346, z: 440, yaw: 0, r: 3 }, { kind: 'grave', x: 796, z: 866, yaw: 0, r: 3 }, { kind: 'grave', x: 1300, z: 940, yaw: 0, r: 3 },
  { kind: 'pipes', x: 716, z: 170, yaw: 0, r: 6 }, { kind: 'pipes', x: 740, z: 720, yaw: 0, r: 6 }, { kind: 'pipes', x: 1120, z: 340, yaw: 0, r: 6 }, { kind: 'pipes', x: 1020, z: 940, yaw: 0, r: 6 }, { kind: 'pipes', x: 1220, z: 230, yaw: 0, r: 6 }, { kind: 'pipes', x: 560, z: 900, yaw: 0, r: 6 },
  { kind: 'pylon', x: 500, z: 480, yaw: Math.PI / 2, r: 6 }, { kind: 'pylon', x: 900, z: 120, yaw: 0, r: 6 }, { kind: 'pylon', x: 1430, z: 620, yaw: 0, r: 6 }, { kind: 'pylon', x: 900, z: 700, yaw: 0, r: 6 }, { kind: 'pylon', x: 1220, z: 900, yaw: 0, r: 6 }, { kind: 'pylon', x: 1300, z: 180, yaw: 0, r: 6 },
];
/** Точка в осях мизансцены (вправо, вперёд) → мир */
export const scenePoint = (s: WildScene, a: number, b: number): P => { const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw); return [s.x + cs * a + sn * b, s.z - sn * a + cs * b]; };

/** Большие воронки посёлков: [x, z, радиус, глубина]. В «Изделии» бомба лежит на дне чаши */
export const CRATERS: [number, number, number, number][] = [[...IZDELIE.bomb, 6.4, IZDELIE.pit]];
/** Ямы в асфальте: x, z, радиус, глубина */
export const HOLES: [number, number, number, number][] = (() => {
  const r = wildRng(67), out: [number, number, number, number][] = [];
  for (const { line, w } of ASPHALT) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let t = 3 + r() * 4; t < len - 2; t += 3.5 + r() * 8) { const big = r() < 0.22, o = (r() - 0.5) * (w - 1.5); out.push([ax + (bx - ax) * t / len + nx * o, az + (bz - az) * t / len + nz * o, big ? 1.7 + r() * 1.2 : 0.8 + r() * 0.8, big ? 0.2 + r() * 0.12 : 0.09 + r() * 0.07]); }
  }
  return out;
})();

const FAR = 24;
/** До ближайшего построенного места, м (сетка 3 м); дальше 24 м — просто «далеко» */
const CONTENT = (() => {
  const rect: [number, number, number, number][] = WORLD.boxes.filter(b => b.x > 250 && b.kind !== 'bound' && b.kind !== 'water').map(b => [b.x, b.z, b.w / 2, b.d / 2]);
  const add = (x: number, z: number, r: number) => { if (x > 250) rect.push([x, z, r, r]); };
  for (const i of INTERACT) add(i.x, i.z, 1.5); for (const n of NPCS) add(n.x, n.z, 1.5); for (const f of CAMPFIRES) add(f.x, f.z, 4); for (const s of RAD_SPOTS) add(s.x, s.z, 2);
  for (const m of MAILBOXES) add(m.x, m.z, 1); for (const [x, z] of SIREN_MASTS) add(x, z, 1.5); for (const p of PARKING) add(p.x, p.z, 4);
  // обстановка без столкновений, которую рисует клиент (кусты, вагонетка, навесы, стоянки событий)
  for (const [x, z, r] of [[366, 547, 4], [352, 584, 6], [307, 586, 3], [1254, 51, 4], [508, -251, 3], [805, 369, 6], [379, 590, 4], [529, 43, 4], [557, 51, 3], [375, -255, 4], [617, 58, 3], [1261, 42, 3]]) add(x, z, r);
  // у трамплина — укатанная полоса: разгон и приземление
  for (const r of RAMPS) { const along = Math.abs(Math.cos(r.yaw)) > 0.5; rect.push([r.x, r.z, along ? 4 : 25, along ? 25 : 4]); }
  for (const [x, z] of SURF_SPAWN) add(x, z, 2); add(...OVERLOOK, 4); add(...(TRAFFIC_POS as P), 2);
  rect.push([BASE_CX, BASE_CZ, BASE.size * CELL / 2 + 1, BASE.size * CELL / 2 + 1], [STATION.x + 0.5, STATION.z, 5.5, 9]);
  for (const [x, z] of ROAD_SIGNS) add(x, z, 2); rect.push([DAM.x, DAM.z - 2, 20, 14], [...DAM.camp, 9, 8], [ZENIT.x - 4, ZENIT.z + 3, 13, 20], [KUPOL.x - 3, KUPOL.z, 14, 13], [BANK.x + 2, BANK.z, 15, 12], [HATCH9.x + 2, HATCH9.z - 1, 7, 6], [...H3_AT.post, 3, 3], [...H3_AT.horn, 2, 2], ...PADS.map((p): [number, number, number, number] => [p.x, p.z, 7, 7]));   // двор ГЭС и лагерь ровные
  const C = 3, nx = Math.ceil((SURF.x1 - SURF.x0) / C) + 2, nz = Math.ceil((SURF.z1 - SURF.z0) / C) + 2, d = new Float32Array(nx * nz);
  // каждая постройка метит только клетки вокруг себя: дальше FAR расстояние никому не нужно
  const near = new Float32Array(nx * nz).fill(FAR);
  for (const [a, b, w, h] of rect) for (let j = Math.max(0, Math.floor((b - h - FAR - SURF.z0) / C)); j < nz && SURF.z0 + j * C < b + h + FAR; j++) for (let i = Math.max(0, Math.floor((a - w - FAR - SURF.x0) / C)); i < nx && SURF.x0 + i * C < a + w + FAR; i++) {
    const dx = Math.max(0, Math.abs(a - SURF.x0 - i * C) - w), dz = Math.max(0, Math.abs(b - SURF.z0 - j * C) - h), q = Math.hypot(dx, dz), k = j * nx + i; if (q < near[k]) near[k] = q;
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = SURF.x0 + i * C, z = SURF.z0 + j * C; let m = Math.min(FAR, z - RIVER.z1 - 4, near[j * nx + i]);
    // середина поселения ровная, край — неровный; стены держат себя сами
    for (const p of PLACES) m = Math.min(m, Math.hypot(p.x - x, p.z - z) - p.r * (0.55 + 0.3 * noise2(x / 14, z / 14))); d[j * nx + i] = Math.max(0, m);
  }
  return { C, nx, nz, d };
})();
export function contentDist(x: number, z: number): number {
  const { C, nx, nz, d } = CONTENT, fx = Math.max(0, Math.min(nx - 1.001, (x - SURF.x0) / C)), fz = Math.max(0, Math.min(nz - 1.001, (z - SURF.z0) / C)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
  return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + nx] * (1 - u) + d[k + nx + 1] * u) * v;
}
/** Расстояние до края асфальта и до колеи грунтовки (меньше нуля — на ней) */
export const asphaltDist = lineField(ASPHALT.map(a => ({ line: a.line, half: a.w / 2 })));
export const trackDist = lineField(PATHS.map(line => ({ line, half: 2.2 })));
/** Колеи, по которым ездят по расписанию (фургон «Эфира»): ни валунов, ни кустов */
const routeDist = lineField([EFIR_VAN.road].map(line => ({ line, half: 2.2 })));
/** Расстояние до края ближайшей линии: отрезки разложены по клеткам, дальше FAR — просто «далеко» */
function lineField(lines: { line: P[]; half: number }[]) {
  const G = 24, cells = new Map<number, [number, number, number, number, number][]>(), key = (i: number, j: number) => i * 4096 + j;
  for (const { line, half } of lines) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], R = FAR + half, seg: [number, number, number, number, number] = [ax, az, bx - ax, bz - az, half];
    for (let a = Math.floor((Math.min(ax, bx) - R) / G); a <= (Math.max(ax, bx) + R) / G; a++) for (let b = Math.floor((Math.min(az, bz) - R) / G); b <= (Math.max(az, bz) + R) / G; b++) {
      if (lineDist([line[i - 1], line[i]], (a + 0.5) * G, (b + 0.5) * G) > R + G * 0.71) continue; const k = key(a, b + 1000); (cells.get(k) ?? cells.set(k, []).get(k)!).push(seg);
    }
  }
  return (x: number, z: number) => {
    let best = FAR; const list = cells.get(key(Math.floor(x / G), Math.floor(z / G) + 1000)); if (!list) return best;
    for (const [ax, az, dx, dz, half] of list) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - half; if (d < best) best = d; }
    return best;
  };
}

function height(x: number, z: number, road: number, track: number): number {
  const c = contentDist(x, z), m = sst(c, 2, 19); if (m <= 0) return 0;
  const swell = Math.pow(noise2(x / 46 + 3, z / 46), 1.5) * 9.5, mid = (noise2(x / 17, z / 17 + 9) - 0.5) * 2.6, small = (noise2(x / 6.5 + 5, z / 6.5) - 0.5) * 0.75 + (noise2(x / 2.7, z / 2.7) - 0.5) * 0.22;
  let h = (swell + mid) * m + small * sst(c, 1, 8);
  for (const g of GULLIES) { const d = lineDist(g.line, x, z) + (noise2(x / 9, z / 9) - 0.5) * 5; if (d < g.w) h -= (g.d + h * 0.6) * (1 - sst(d, g.w * 0.2, g.w)) * m; }
  // дорога режет холмы, но и сама идёт волнами; грунтовка — почти по рельефу
  const low = swell * 0.42 * m, kr = 1 - sst(road, 0.5, 13), kt = 1 - sst(track, 1, 10);
  h += (swell * 0.6 * m + small * 0.25 * sst(c, 1, 8) - h) * kt; h += (low - h) * kr;
  return h;
}

(function build() {
  const G = GROUND; G.x0 = SURF.x0; G.z0 = SURF.z0; G.nx = SURF.x1 - SURF.x0 + 1; G.nz = SURF.z1 - SURF.z0 + 1; const h = new Float32Array(G.nx * G.nz), rough = new Uint8Array(G.nx * G.nz);
  for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) {
    const x = G.x0 + i, z = G.z0 + j, rd = asphaltDist(x, z), tr = trackDist(x, z), edge = Math.min(i, j, G.nx - 1 - i, G.nz - 1 - j);
    h[j * G.nx + i] = Math.min(height(x, z, rd, tr), 4 + edge * 0.4);   // у невидимой границы — ниже её верха
    rough[j * G.nx + i] = Math.round(255 * Math.min(sst(rd, -0.5, 1.5), 0.35 + 0.65 * sst(Math.min(tr, contentDist(x, z) - 1), 0, 4)));
  }
  G.h = h; G.rough = rough;
  for (const s of SCENES) { if (!s.r) continue; const y = terrainAt(s.x, s.z), R = s.r + 7; for (let x = Math.floor(s.x - R); x <= s.x + R; x++) for (let z = Math.floor(s.z - R); z <= s.z + R; z++) { const i = x - G.x0, j = z - G.z0; if (i < 0 || j < 0 || i >= G.nx || j >= G.nz || contentDist(x, z) < 1) continue; const k = (1 - sst(Math.hypot(x - s.x, z - s.z), s.r, R)) * sst(asphaltDist(x, z), 0, 2); h[j * G.nx + i] += (y - h[j * G.nx + i]) * k; } }
  // круче ~32° не бывает: обрывы осыпаются
  const lim = 0.62, W = G.nx; for (let n = 0; n < 2; n++) { for (let k = W + 1; k < h.length; k++) h[k] = Math.min(h[k], h[k - 1] + lim, h[k - W] + lim); for (let k = h.length - W - 2; k >= 0; k--) h[k] = Math.min(h[k], h[k + 1] + lim, h[k + W] + lim); }
  for (const [x, z, r, d] of [...HOLES, ...CRATERS]) for (let a = Math.floor(x - r); a <= x + r + 1; a++) for (let b = Math.floor(z - r); b <= z + r + 1; b++) { const i = a - G.x0, j = b - G.z0; if (i < 0 || j < 0 || i >= G.nx || j >= G.nz) continue; h[j * G.nx + i] -= d * (1 - sst(Math.hypot(a - x, b - z), r * 0.3, r + 0.25)); }
  for (let k = 0; k < h.length; k++) { h[k] = Math.round(h[k] * 1000) / 1000; G.max = Math.max(G.max, h[k]); }
})();

/** Валун: вид растянут под коробку столкновений. v — форма (0–2) */
export interface Rock { x: number; z: number; y: number; w: number; d: number; h: number; ry: number; v: number }
export const ROCKS: Rock[] = (() => {
  const r = wildRng(1961), out: Rock[] = []; let guard = 0, groups = 0;
  while (groups < 440 && guard++ < 24000) {
    const cx = SURF.x0 + 6 + r() * (SURF.x1 - SURF.x0 - 12), cz = RIVER.z1 + 16 + r() * (SURF.z1 - RIVER.z1 - 20); if (contentDist(cx, cz) < 7 || noise2(cx / 46 + 3, cz / 46) < 0.3 + r() * 0.2) continue;
    groups++; const n = 2 + Math.floor(r() * 5), dir = r() * Math.PI;
    for (let i = 0; i < n; i++) {
      const t = (i - n / 2) * (2 + r() * 2), x = cx + Math.cos(dir) * t + (r() - 0.5) * 3, z = cz + Math.sin(dir) * t + (r() - 0.5) * 3, k = i ? 0.6 + r() * 1.1 : 1.4 + r() * 1.5, w = k * (1.3 + r() * 0.5), d = k * (1 + r() * 0.5), h = k * (0.75 + r() * 0.55), big = Math.max(w, d) / 2;
      if (x < SURF.x0 + 3 || x > SURF.x1 - 3 || z > SURF.z1 - 3 || contentDist(x, z) < big + 2.5 || asphaltDist(x, z) < big + 1.5 || trackDist(x, z) < big + 1.5 || routeDist(x, z) < big + 1.5 || SCENES.some(s => Math.hypot(s.x - x, s.z - z) < s.r + big + 1) || out.some(o => Math.hypot(o.x - x, o.z - z) < (Math.max(o.w, o.d) / 2 + big) * 0.75)) continue;
      out.push({ x, z, y: terrainAt(x, z), w, d, h, ry: (r() - 0.5) * 0.24 + (r() < 0.5 ? Math.PI : 0), v: Math.floor(r() * 3) });
    }
  }
  return out;
})();

/** Столбы с проводами: вдоль шоссе и через степь. fallen — лежит, провод оборван */
export interface Pole { x: number; z: number; y: number; lean: number; dir: number; fallen: boolean; line: number }
export const POLES: Pole[] = (() => {
  const r = wildRng(404), out: Pole[] = [];
  const lines: P[][] = [[[772, 970], [738, 893], [723, 867], [712, 838], [696, 794], [654, 694], [616, 606], [596, 516], [584, 428], [568, 336], [557, 268], [546, 204], [537, 164], [527, 128], [522, 78], [519, 30], [514, -18], [511, -256]], [[372, 78], [400, 40], [440, 22], [496, 30]], [[530, 30], [580, 56], [640, 58], [700, 70], [726, 90], [740, 120], [760, 164]], [[560, 300], [620, 290], [760, 262], [900, 250], [960, 300]], [[616, 600], [700, 628], [800, 638], [900, 628], [1000, 614], [1100, 598], [1200, 584], [1262, 568]], [[540, 282], [496, 288], [434, 314], [404, 380], [394, 470], [388, 530]], [[760, 34], [860, 36], [960, 34]], [[1120, 40], [1200, 44], [1262, 46]], [[1440, 200], [1444, 290], [1440, 340]], [[1104, 620], [1102, 700], [1110, 800], [1124, 870]], [[702, 800], [770, 800], [830, 784]]];
  lines.forEach((l, li) => { for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 24)), dir = Math.atan2(bx - ax, bz - az);
    for (let k = i > 1 ? 1 : 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (contentDist(x, z) < 1.6 || asphaltDist(x, z) < 1 || trackDist(x, z) < 1 || ROCKS.some(o => Math.hypot(o.x - x, o.z - z) < 2.5) || SCENES.some(s => Math.hypot(s.x - x, s.z - z) < s.r)) continue; out.push({ x, z, y: terrainAt(x, z), lean: (r() - 0.5) * 0.22, dir, fallen: r() < 0.13, line: li }); } } });
  return out;
})();

/** Сухие деревья: стоят по ложбинам */
export interface Tree { x: number; z: number; y: number; s: number; ry: number; v: number }
export const TREES: Tree[] = (() => {
  const r = wildRng(77), out: Tree[] = []; let guard = 0;
  while (out.length < 560 && guard++ < 40000) {
    const x = SURF.x0 + 5 + r() * (SURF.x1 - SURF.x0 - 10), z = RIVER.z1 + 14 + r() * (SURF.z1 - RIVER.z1 - 18); if (contentDist(x, z) < 4 || asphaltDist(x, z) < 3 || trackDist(x, z) < 2 || routeDist(x, z) < 2 || noise2(x / 30 + 40, z / 30) < 0.45 || Math.hypot((terrainAt(x + 2, z) - terrainAt(x - 2, z)) / 4, (terrainAt(x, z + 2) - terrainAt(x, z - 2)) / 4) > 0.4) continue;
    if (ROCKS.some(o => Math.hypot(o.x - x, o.z - z) < 3) || POLES.some(o => Math.hypot(o.x - x, o.z - z) < 4) || SCENES.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 2) || out.some(o => Math.hypot(o.x - x, o.z - z) < 3)) continue;
    out.push({ x, z, y: terrainAt(x, z), s: 0.75 + r() * 0.7, ry: r() * 6.28, v: Math.floor(r() * 3) });
  }
  return out;
})();

/** Столкновения мизансцен в её осях: [вправо, вперёд, ширина, глубина, высота] */
const SCENE_BOXES: Record<SceneKind, [number, number, number, number, number][]> = {
  stop: [[0, -1.15, 4.9, 0.25, 2.8], [-2.34, -0.1, 0.25, 2.15, 2.8], [2.3, 1.6, 0.2, 0.2, 2.8], [-2.95, 1.78, 0.15, 0.15, 2.8], [-1.85, 1.45, 0.45, 0.45, 0.8]],
  jam: [[-2, 0, 1.9, 4.6, 1.4], [2.2, 6.5, 1.9, 4.6, 1.4], [-1.7, 13, 1.9, 4.6, 1.4]],
  chimneys: [[0, 0, 1.5, 1.2, 4.6], [6, 4, 1.4, 1.1, 3.4], [-3.5, -3.3, 0.3, 0.3, 2.2], [3.5, 3.5, 0.3, 0.3, 1.5]],   // + обгорелые столбы двора (Wasteland.tsx Chimneys)
  fence: [[-6, 0, 2.9, 0.3, 2.4], [-3, 0, 2.9, 0.3, 2.4], [0, 0, 2.9, 0.3, 2.4], [6, 0, 2.9, 0.3, 2.4]],
  tractor: [[0, 0, 2.2, 4.2, 1.9]], grave: [[0, -1.3, 0.3, 0.3, 1.7]], pipes: [[0, 0, 1.6, 1.6, 1.5], [1.9, 0.4, 1.6, 1.6, 1.5], [-2.6, 2.4, 1.6, 1.6, 1.5]], pylon: [[0, 0, 3.7, 0.5, 3], [0, 5.9, 3.1, 9.8, 2.4], [0, 14.3, 6.4, 7.2, 1.3]],   // ноги с косынками крест-накрест (между ними не пройти), лежащий ствол, траверсы
};
export const WILD_BOXES: Box[] = [
  // Валун в плане на высоте пояса — скруглённый квадрат (вид растянут в 1.06 раза, Wasteland.tsx rockGeo): по осям камень
  // выходит на 0,46–0,49 своей ширины, по диагонали — на 0,50–0,53 (замер срезов трёх форм на 0,3–0,7 высоты).
  // Две коробки крестом оставляли на углах выемку: на камне в 4 м по углу входили на 0,4 м. Третья коробка-квадрат ±0,37
  // закрывает угол ступенькой (опорная по диагонали 0,52); одна коробка по габариту давала невидимые углы.
  ...ROCKS.flatMap((o): Box[] => {
    const c = Math.abs(Math.cos(o.ry)), s = Math.abs(Math.sin(o.ry)), a = o.w * 0.53, b = o.d * 0.53, A = Math.hypot(a * c, b * s), B = Math.hypot(a * s, b * c), h = o.y + o.h * 0.9;
    return [{ x: o.x, z: o.z, w: A * 1.84, d: B, h, kind: 'rock' }, { x: o.x, z: o.z, w: A, d: B * 1.84, h, kind: 'rock' }, { x: o.x, z: o.z, w: A * 1.48, d: B * 1.48, h, kind: 'rock' }];
  }),
  ...POLES.filter(p => !p.fallen).map((p): Box => ({ x: p.x, z: p.z, w: 0.34, d: 0.34, h: p.y + 7, kind: 'pillar' })),
  ...TREES.map((t): Box => ({ x: t.x, z: t.z, w: 0.3, d: 0.3, h: t.y + 2.6 * t.s, kind: 'pillar' })),
  // стул у могилы стоит в осях мира, а не мизансцены (Wasteland.tsx Grave, Stay): коробка по сиденью, как у стульев в modelProps
  ...SCENES.filter(s => s.kind === 'grave').map((s): Box => ({ x: s.x + 1.7, z: s.z + 0.3, w: 0.62, d: 0.56, h: terrainAt(s.x + 1.7, s.z + 0.3) + 0.45, kind: 'prop' })),
  // мачты сирен гражданской обороны (вид — Surface.tsx)
  ...SIREN_MASTS.map(([x, z]): Box => ({ x, z, w: 0.4, d: 0.4, h: terrainAt(x, z) + 9, kind: 'pillar' })),
  ...SCENES.flatMap(s => SCENE_BOXES[s.kind].map(([a, b, w, d, h]): Box => { const [x, z] = scenePoint(s, a, b), turn = Math.abs(Math.sin(s.yaw)) > 0.5; return { x, z, w: turn ? d : w, d: turn ? w : d, h: terrainAt(x, z) + h, kind: 'pillar' }; })),
];
const WILD = new Set<Box>(WILD_BOXES);
/** Камни, столбы, деревья и мизансцены рисует Wasteland.tsx */
export const isWildBox = (b: Box) => WILD.has(b);
/** Коробки, что лежат по рельефу, а не на ровной площадке (разброс долины в salvage.ts): для проверок «построенное стоит на ровном» */
export const markWildBoxes = (bs: Box[]) => { for (const b of bs) WILD.add(b); };
addWild(WILD_BOXES);
