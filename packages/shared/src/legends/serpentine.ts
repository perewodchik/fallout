// Въезд «ВЪЕЗД» в город «Прогресс» со стороны долины: обрыв Восточного плато, Серпантин по его стене, эстакада от КПП
// и путь машины от шлагбаума наверх (и обратно). Раньше форма обрыва жила только в клиенте (ZavtraCity.tsx) — теперь отсюда
// её берут и вид, и сервер: машина едет по тем же плечам, что нарисованы (баги #107, #076; docs/locations/progress-audit/vezd.md).
// Мировые метры долины: обрыв за границей долины x 1480, наверху — не город (он в своём секторе x 2400+), а его панорама.

export const SERP_TOP = 38, CLIFF_FOOT = 1481, CLIFF_FACE = 16;
export const sst = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Обрыв сходит на нет к северу и югу (отроги) */
export const taper = (z: number) => sst(z, 150, 235) * (1 - sst(z, 485, 565));
export const foot = (z: number) => CLIFF_FOOT + 3 + 2.5 * Math.sin(z / 23) + 1.5 * Math.sin(z / 9.7 + 1) + (1 - taper(z)) * 80;
const prof = (s: number) => s - Math.sin(6 * Math.PI * s) / (6 * Math.PI) * 0.6;
/** Высота скалы без шума: по ней ставим дороги, опоры и дома */
export const cliffBase = (x: number, z: number) => { const d = x - foot(z); if (d <= 0) return -1.5; return -1.5 + (SERP_TOP * taper(z) + 1.5) * prof(Math.min(1, d / CLIFF_FACE)); };
/** Где на высоте y стоит лицо обрыва */
export function xAt(y: number, z: number) {
  const top = SERP_TOP * taper(z), f = (y + 1.5) / (top + 1.5); if (f >= 1) return foot(z) + CLIFF_FACE;
  let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (prof(m) < f) a = m; else b = m; }
  return foot(z) + a * CLIFF_FACE;
}
export const edgeX = (z: number) => foot(z) + CLIFF_FACE;

/** Серпантин по стене: четыре плеча [z0, y0, z1, y1], три разворота-бастиона (развороты разнесены по z, чтобы не нависали друг над другом). Ширина полотна и вынос плеча у разворота */
export const SERP_LEGS: [number, number, number, number][] = [[352, 6, 422, 14], [422, 14, 358, 22], [358, 22, 408, 30], [408, 30, 372, SERP_TOP]];
export const SERP_W = 5, SERP_OUT = 5.4;
/** Зазор от расчётного лица скалы наружу (−x), чтобы рельефный шум скалы не вылезал на проезжую часть (#182) */
export const SERP_FACE_CLEAR = -0.7;
/** Верхние ворота Серпантина на склоне долины (z). Не путать с SERP_GATE_Z в plateau.ts — головой Серпантина на плато:
 *  раньше обе звались SERP_GATE_Z, index.ts отдавал эту, и ворота «ВНИЗ, В ДОЛИНУ» на плато рисовались на 224 м южнее своих коробок */
export const SERP_TOP_GATE_Z = 368;
/** Середина полотна плеча leg на высоте z (у разворота плечо уходит наружу, потом прижимается к скале) */
export function serpLaneX(leg: number, z: number) {
  const [z0, y0, z1, y1] = SERP_LEGS[leg], y = y0 + (y1 - y0) * (z - z0) / (z1 - z0), off = leg > 0 ? SERP_OUT * (1 - sst(Math.abs(z - z0), 14, 30)) : 0;
  return xAt(y, z) + SERP_FACE_CLEAR - off - SERP_W / 2;
}
/** Площадка у подножия, куда выходит эстакада: x от / до, высота */
export const serpFoot = () => { const x1 = xAt(6, 352) + SERP_FACE_CLEAR; return { x0: x1 - SERP_W, x1, y: 6, z: 352 }; };
/** Эстакада от ворот Арки до подножия: начинается на земле сразу за воротами (#107 «дорога должна соединяться с землёй») */
export const SERP_RAMP = { x0: 1448.5, z0: 349, z1: 355, y0: 0 };
/** Высота полотна эстакады */
export const rampTop = (x: number) => { const f = serpFoot(); return Math.max(0, Math.min(f.y, (x - SERP_RAMP.x0) / (f.x0 - SERP_RAMP.x0) * f.y)); };

type P3 = [number, number, number];
/** Ломаная пути машины от КПП до верхних ворот: [x, y, z, скорость м/с] */
export function serpPath(): [number, number, number, number][] {
  const out: [number, number, number, number][] = [], f = serpFoot(), zc = (SERP_RAMP.z0 + SERP_RAMP.z1) / 2, fx = (f.x0 + f.x1) / 2;
  out.push([1443.6, 0, 350, 7], [1447, 0, 350.6, 9], [SERP_RAMP.x0 + 1.5, 0.15, zc, 11]);
  for (let i = 1; i <= 6; i++) { const x = SERP_RAMP.x0 + 1.5 + (f.x0 - SERP_RAMP.x0 - 1.5) * i / 6; out.push([x, rampTop(x), zc, 15]); }
  out.push([fx - 0.6, f.y, zc + 0.6, 7], [fx, f.y, zc + 3, 8]);
  SERP_LEGS.forEach(([z0, y0, z1, y1], leg) => {
    const n = 16, dir = Math.sign(z1 - z0);
    for (let i = 1; i <= n; i++) {
      const z = z0 + (z1 - z0) * i / n, y = y0 + (y1 - y0) * i / n, edge = Math.min(i, n - i);
      if (leg === 0 && z < zc + 4) continue;
      out.push([serpLaneX(leg, z), y, z, edge < 2 ? 9 : edge < 4 ? 15 : 22]);
    }
    // разворот: полукруг с внутренней полосы этого плеча на внешнюю следующего
    if (leg < SERP_LEGS.length - 1) {
      const xi = serpLaneX(leg, z1), xo = serpLaneX(leg + 1, z1), mx = (xi + xo) / 2, r = (xi - xo) / 2;
      for (let k = 1; k < 6; k++) { const a = Math.PI * k / 6; out.push([mx + r * Math.cos(a), y1, z1 + dir * r * 1.15 * Math.sin(a), 7]); }
    }
  });
  // наверху: площадка и верхние ворота, дальше — затемнение и улица Сто первого
  const gx = edgeX(SERP_TOP_GATE_Z) + 4;
  out.push([serpLaneX(3, 372) + 1, SERP_TOP, SERP_TOP_GATE_Z + 1.5, 8], [gx - 4, SERP_TOP, SERP_TOP_GATE_Z, 9], [gx - 0.6, SERP_TOP, SERP_TOP_GATE_Z, 10]);   // дальше x 1505 — уже другой уровень мира (levelAt)
  return out;
}

/** Сцена въезда: шлагбаум поднимается, ворота расходятся, машина едет по эстакаде и Серпантину до верхних ворот.
 *  Вниз — наоборот: машина появляется у верхних ворот, спускается и встаёт у КПП носом в долину */
export type SerpDir = 'up' | 'down';
/** Секунды: шлагбаум и ворота открываются перед стартом; затемнение в конце (наверху) или в начале (вниз) */
export const SERP_OPEN = 1.6, SERP_FADE = 1.4;
const PATH = serpPath();
/** Время прохода каждой точки при скорости из пути (средняя по отрезку) */
function timeline(pts: [number, number, number, number][]) {
  const ts = [0]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); ts.push(ts[i - 1] + l / ((a[3] + b[3]) / 2)); }
  return ts;
}
const UP_PTS = PATH, UP_T = timeline(UP_PTS);
/** Вниз: тот же путь задом наперёд, а внизу — от ворот к месту стоянки носом на запад */
const DOWN_PTS: [number, number, number, number][] = [...PATH.slice().reverse().slice(0, -1), [1440, 0, 350, 6], [1435.5, 0, 350, 3], [1434, 0, 350, 1]];
const DOWN_T = timeline(DOWN_PTS);
/** Длина сцены, с (без затемнения) */
export const serpDriveTime = (dir: SerpDir) => dir === 'up' ? SERP_OPEN + UP_T[UP_T.length - 1] : DOWN_T[DOWN_T.length - 1];
export interface SerpPose { x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number; done: boolean }
/** Где машина через t с после начала сцены. from — где стояла машина у шлагбаума (вверх) */
export function serpDriveAt(dir: SerpDir, t: number, from?: [number, number]): SerpPose {
  const up = dir === 'up', pts = up ? (from ? [[from[0], 0, from[1], 3] as [number, number, number, number], ...UP_PTS.slice(1)] : UP_PTS) : DOWN_PTS, ts = up && from ? timeline(pts) : up ? UP_T : DOWN_T;
  const tt = up ? t - SERP_OPEN : t, end = ts[ts.length - 1];
  if (tt <= 0) { const a = pts[0], b = pts[1]; return { x: a[0], y: a[1], z: a[2], yaw: Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])), vx: 0, vy: 0, vz: 0, done: false }; }
  const k = Math.min(tt, end); let i = 1; while (i < ts.length - 1 && ts[i] < k) i++;
  const a = pts[i - 1], b = pts[i], f = (k - ts[i - 1]) / Math.max(1e-6, ts[i] - ts[i - 1]), dt = Math.max(1e-6, ts[i] - ts[i - 1]);
  // курс сглажен: смотрим на точку чуть впереди, чтобы на развороте машина поворачивала, а не дёргалась
  const c = pts[Math.min(pts.length - 1, i + 1)], hx = (b[0] - a[0]) * (1 - f) + (c[0] - b[0]) * f, hz = (b[2] - a[2]) * (1 - f) + (c[2] - b[2]) * f;
  const moving = tt < end;
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, yaw: Math.atan2(-(hx || b[0] - a[0]), -(hz || b[2] - a[2])),
    vx: moving ? (b[0] - a[0]) / dt : 0, vy: moving ? (b[1] - a[1]) / dt : 0, vz: moving ? (b[2] - a[2]) / dt : 0, done: tt >= end };
}
/** Насколько открыты шлагбаум и ворота Арки (0…1): вверх — в начале сцены (с учётом точки старта from, чтобы не закрылись раньше машины, #181), вниз — когда машина подъезжает к Арке */
export function serpGateOpen(dir: SerpDir, t: number, from?: [number, number]): number {
  if (dir === 'up') { const pass = serpDriveAt('up', t, from); return t < SERP_OPEN ? sst(t, 0, SERP_OPEN * 0.8) : pass.x < 1466 || t < SERP_OPEN + 4.5 ? 1 : 1 - sst(pass.x, 1466, 1473); }
  const p = serpDriveAt('down', t), d = p.x - 1446;
  return p.done ? 0 : d > 24 ? 0 : d > -6 ? sst(24 - d, 0, 8) : 1 - sst(-d, 6, 10);
}
export type { P3 };
