// Неподвижные лестницы мира: по ним поднимаются ногами, плавно. Список пополняют места (hillhomes.ts, rustford.ts), читает building.ts stairsAt.
import type { Box } from './world.ts';

/** axis — вдоль чего подъём; a — высота у меньшей координаты, b — у большей */
export interface Stair { x0: number; x1: number; z0: number; z1: number; axis: 'x' | 'z'; a: number; b: number }
export const STAIRS: Stair[] = [];
export const rampY = (r: Stair, x: number, z: number) => r.a + (r.b - r.a) * (r.axis === 'x' ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0));
/** Запомнить лестницу и вернуть то, что под ступенями: сбоку в неё не войти */
export function ramp(r: Stair): Box[] {
  STAIRS.push(r); const out: Box[] = [], n = Math.max(10, Math.ceil(Math.abs(r.b - r.a) / 0.15)), X = r.axis === 'x', l = X ? r.x1 - r.x0 : r.z1 - r.z0;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, h = r.a + (r.b - r.a) * (r.b > r.a ? t0 : t1) - 0.45; if (h < 0.04 + Math.min(r.a, r.b)) continue;   // ниже полуметра на ступень просто заходят ногой; всё, что выше, — сплошное
    const c = (X ? r.x0 : r.z0) + (t0 + t1) / 2 * l, w = l / n + 0.01; out.push(X ? { x: c, z: (r.z0 + r.z1) / 2, w, d: r.z1 - r.z0, h, kind: 'prop' } : { x: (r.x0 + r.x1) / 2, z: c, w: r.x1 - r.x0, d: w, h, kind: 'prop' });
  }
  return out;
}
