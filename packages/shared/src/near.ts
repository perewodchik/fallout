// Сетка преград: кто рядом с точкой. Без неё каждый шаг машины, врага и игрока перебирал бы все стены карты (их тысячи).
// Список строится один раз на массив: world.ts при любой перемене (дверь, стройка) создаёт новый.
import type { Box } from './world.ts';

const C = 16;
/** Запас: дальше от точки искать не нужно (машина 2,65 м, толчок меньше метра) */
export const NEAR = 5;
const key = (i: number, j: number) => i * 65536 + j, NONE: Box[] = [];
const cache = new WeakMap<Box[], { n: number; cells: Map<number, Box[]> }>();
/** Преграды, до которых от точки не больше NEAR метров (и немного лишних), в том же порядке, что в списке */
export function nearBoxes(boxes: Box[], x: number, z: number): Box[] {
  if (boxes.length < 64) return boxes;
  let g = cache.get(boxes);
  if (!g || g.n !== boxes.length) {
    g = { n: boxes.length, cells: new Map() };
    for (const b of boxes) {
      const i1 = Math.floor((b.x + b.w / 2 + NEAR) / C), j1 = Math.floor((b.z + b.d / 2 + NEAR) / C);
      for (let i = Math.floor((b.x - b.w / 2 - NEAR) / C); i <= i1; i++) for (let j = Math.floor((b.z - b.d / 2 - NEAR) / C); j <= j1; j++) { const k = key(i, j), l = g.cells.get(k); if (l) l.push(b); else g.cells.set(k, [b]); }
    }
    cache.set(boxes, g);
  }
  return g.cells.get(key(Math.floor(x / C), Math.floor(z / C))) ?? NONE;
}
