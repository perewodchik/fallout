// Пещера за гермодверью Убежища 67: свод из одной формулы.
// Вид — apps/client/src/Level.tsx (Cave), столкновения — caveBoxes() в world.ts. Раньше стены пещеры были четырьмя коробками
// «на глаз» по ширине 6,7 м, а свод к выходу сужается до 2,9 м: в сужение (z от −22,5 до −26,4) входили на пару метров.
import type { Box } from './world.ts';

export const CAVE = { z0: -11.6, step: 0.5, rows: 34, cols: 40 } as const;
const sst = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Точка свода: k — ряд вдоль пещеры (z), i — шаг по дуге (0 — правая стена у пола, cols — левая). [x, y, z] */
export function cavePoint(k: number, i: number): [number, number, number] {
  const z = CAVE.z0 - k * CAVE.step, a = Math.PI * i / CAVE.cols, t = sst(22.5, 26.4, -z), w = 6.7 + (2.9 - 6.7) * t, h = 5.9 + (4.2 - 5.9) * t;
  const n = (1 - t * 0.75) * (0.34 * Math.sin(z * 1.3 + a * 5) * Math.cos(a * 9 + z * 0.7) + 0.2 * Math.sin(z * 3.1 - a * 13) + 0.09 * Math.sin(z * 7 + a * 11)), sq = 1 / Math.max(Math.abs(Math.cos(a)) ** 1.0, Math.abs(Math.sin(a)) ** 0.7, 0.75);
  return [Math.cos(a) * sq * (w + n), Math.max(0, Math.sin(a) * Math.min(1.08, sq) * (h + n)) - 0.05, z];
}

/** Стены пещеры коробками: полосы вдоль z по шагу ряда, внутренний край — ближайшая к оси точка свода в поясе тела (0,1–1,9 м)
 *  на этом ряду и соседнем (ряд — отрезок между двумя кольцами). Одинаковые соседние полосы сливаются. */
export function caveBoxes(): Box[] {
  const inner = (k: number, side: 1 | -1) => {
    let m = Infinity;
    for (const kk of [k, k + 1]) for (let i = 0; i <= CAVE.cols; i++) {
      const [x, y] = cavePoint(kk, i); if (Math.sign(x) !== side || y < 0.1 || y > 1.9) continue; m = Math.min(m, Math.abs(x));
    }
    return Math.round((m - 0.05) * 10) / 10;   // 5 см внутрь: тело упирается в камень, а не в воздух перед ним
  };
  const out: Box[] = [];
  for (const side of [1, -1] as const) {
    let run: { k0: number; k1: number; x: number } | null = null;
    const flush = () => { if (!run) return; const z0 = CAVE.z0 - run.k0 * CAVE.step, z1 = CAVE.z0 - (run.k1 + 1) * CAVE.step; out.push({ x: side * (run.x + 0.7), z: (z0 + z1) / 2, w: 1.4, d: z0 - z1, h: 6, kind: 'rock' }); run = null; };
    for (let k = 0; k < CAVE.rows; k++) { const x = inner(k, side); if (run && run.x === x) run.k1 = k; else { flush(); run = { k0: k, k1: k, x }; } }
    flush();
  }
  return out;
}
