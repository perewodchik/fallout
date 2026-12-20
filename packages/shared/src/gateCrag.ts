// Скала над Убежищем 67: одна сетка высот на вид и на столкновения.
// Вид — apps/client/src/VaultGate.tsx (cragGeo), столкновения — GATE_ROCKS в surface.ts (полосы коробок по этой же сетке).
// Оси свои: штольня на x = 500, порог на z = 161,4; на место ставит сдвиг GATE67 (anchors.ts).
import { noise2 } from './noise.ts';
import type { Box } from './world.ts';

export const CRAG = { X: 500, Z0: 161.4, Z1: 169.2, W: 7.8, H: 5.9, W2: 5, x0: 479, z0: 158.4, st: 0.55, nx: 77, nz: 66 };

/** Высота скалы в узле сетки (свои оси); меньше нуля — скалы нет */
export function cragHeight(x: number, z: number): number {
  const { X, Z0, Z1, H, W2 } = CRAG;
  const fbm = (x: number, z: number) => noise2(x, z) * 0.55 + noise2(x * 2.1 + 7, z * 2.1) * 0.28 + noise2(x * 4.3, z * 4.3 + 5) * 0.17;
  const n = (fbm(x / 7, z / 7) - 0.5) * 7;
  // внутрь пятна скалы; спереди она ниже и круче, к середине растёт
  const ax = Math.abs(x - X), d = (z > 174 ? Math.min(9.5 - Math.hypot(Math.max(0, ax - 7.1), Math.max(0, z - 182.1)), 16.6 - ax) : Math.min(16.6 - ax, z - (161.6 + Math.max(0, ax - 11) * 0.9))) + n * 0.45;
  let h = d <= 0 ? -1.2 : 4.6 * Math.min(1, d / 1.1) + Math.min(9.5, Math.max(0, d - 1.6) * 1.15) + n * 0.5;
  if (h > 0) { const s = 1.7, k = h / s, f = k - Math.floor(k); h = (Math.floor(k) + Math.min(1, f * f * 2.2)) * s * 0.8 + h * 0.2; }   // уступы пластов
  const over = Math.abs(x - X) < W2 && z > Z0 + 0.3 && z < Z1 + 1.5; if (over) h = Math.max(h, H + 0.75 + (z - Z0) * 0.12);
  if (Math.abs(x - X) < W2 && z <= Z0 + 0.3) h = -1.2;
  return h;
}

/** Узлы сетки: высоты (для вида и для коробок) */
export function cragGrid(): number[] {
  const { x0, z0, st, nx, nz } = CRAG, raw: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) raw.push(cragHeight(x0 + i * st, z0 + j * st));
  return raw;
}

/**
 * Коробки столкновений скалы: сетку режем полосами по z шагом в полклетки, в каждой полосе — отрезки по x, где скала выше пояса
 * (высота между узлами — как у сетки вида, по билинейной). Одинаковые отрезки соседних полос сливаем.
 * Штольню (|x − X| < W/2 + 0,3 до двери и за ней) не трогаем: её стенки — отдельные коробки в GATE_ROCKS.
 * dx, dz — сдвиг в мир (GATE67 − свои оси).
 */
export function cragBoxes(dx: number, dz: number): Box[] {
  const { X, Z1, W, x0, z0, st, nx, nz } = CRAG, raw = cragGrid(), Wn = nx + 1, s = st / 2;
  const at = (x: number, z: number) => {
    const fi = (x - x0) / st, fj = (z - z0) / st, i = Math.min(nx - 1, Math.max(0, Math.floor(fi))), j = Math.min(nz - 1, Math.max(0, Math.floor(fj))), u = fi - i, v = fj - j;
    const a = raw[j * Wn + i], b = raw[j * Wn + i + 1], c = raw[(j + 1) * Wn + i], e = raw[(j + 1) * Wn + i + 1];
    // клетка без скалы (все узлы под землёй) в вид не идёт
    if (a < 0 && b < 0 && c < 0 && e < 0) return -1;
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v;
  };
  const rows: { z0: number; z1: number; runs: [number, number, number][] }[] = [];
  for (let z = z0; z < z0 + nz * st - 1e-6; z += s) {
    const zc = z + s / 2, runs: [number, number, number][] = []; let start = -1, top = 0;
    for (let k = 0; k <= nx * 2; k++) {
      const x = x0 + k * s + s / 2, h = k < nx * 2 ? at(x, zc) : -1;
      const tunnel = Math.abs(x - X) < W / 2 + 0.3 && zc < Z1 + 1.5;
      const solid = h > 0.6 && !tunnel;
      if (solid) { if (start < 0) { start = x - s / 2; top = 0; } top = Math.max(top, h); }
      else if (start >= 0) { runs.push([start, x - s / 2, top]); start = -1; }
    }
    rows.push({ z0: z, z1: z + s, runs });
  }
  // слить полосы: тот же отрезок по x в соседней полосе — продолжение коробки
  const out: { x0: number; x1: number; z0: number; z1: number; h: number }[] = [], open: typeof out = [];
  for (const r of rows) {
    const next: typeof out = [];
    for (const [a, b, h] of r.runs) {
      const o = open.find(o => Math.abs(o.x0 - a) < 1e-6 && Math.abs(o.x1 - b) < 1e-6 && Math.abs(o.z1 - r.z0) < 1e-6);
      if (o) { o.z1 = r.z1; o.h = Math.max(o.h, h); next.push(o); } else { const n = { x0: a, x1: b, z0: r.z0, z1: r.z1, h }; out.push(n); next.push(n); }
    }
    open.length = 0; open.push(...next);
  }
  return out.map(o => ({ x: dx + (o.x0 + o.x1) / 2, z: dz + (o.z0 + o.z1) / 2, w: o.x1 - o.x0, d: o.z1 - o.z0, h: Math.max(1.2, o.h), kind: 'rock' as const }));
}
