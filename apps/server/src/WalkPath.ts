// Обход препятствий пешком: A* по метровой сетке вокруг идущего. Клетки проверяются тем же pushOut, что держит тело, —
// где путь нашёлся, там он и пройдёт. Дальнюю цель берём кусками по AHEAD метров.
import { WORLD, carObstacles, pushFromCar, pushOut, slopeAt, floorAt } from '@db/shared';

const R = 0.35, AHEAD = 70, LIMIT = 9000;
type P = [number, number];
/** Вытолкнуть из машин: иначе спутники проходят сквозь кузов */
export function offCars(n: { x: number; z: number; y?: number }, r = R) { let hit = false; for (const c of carObstacles) if (Math.abs(c.x - n.x) < 5 && Math.abs(c.z - n.z) < 5) hit = pushFromCar(n, c, c.def, r, c.v) || hit; return hit; }
/** Свободно ли стоять в точке */
export function standable(x: number, z: number, r = R) { const n = { x, z, y: floorAt(x, z) }; if (offCars(n, r)) return false; pushOut(n, WORLD.boxes, r); return Math.abs(n.x - x) + Math.abs(n.z - z) < 0.03; }

/** Путь от точки до цели (или до ближайшего места, куда можно подойти). near — сколько метров до цели не хватило; path пуст — идти некуда */
export function walkPath(x: number, z: number, tx: number, tz: number): { path: P[]; near: number; whole: boolean } {
  const all = Math.hypot(tx - x, tz - z), whole = all <= AHEAD; if (!whole) { tx = x + (tx - x) / all * AHEAD; tz = z + (tz - z) / all * AHEAD; }
  const K = 4096, key = (i: number, j: number) => (i + K / 2) * K + j + K / 2, cost = new Map<number, number>(), g = new Map<number, number>([[key(0, 0), 0]]), prev = new Map<number, number>(), done = new Set<number>();
  const price = (i: number, j: number) => { const k = key(i, j); let c = cost.get(k); if (c === undefined) { const cx = x + i, cz = z + j; c = i || j ? standable(cx, cz) ? standable(cx, cz, 0.75) ? 1 : 1.5 : 0 : 1; if (c) { const [sx, sz] = slopeAt(cx, cz); c += Math.min(4, Math.hypot(sx, sz) * 3); } cost.set(k, c); } return c; };
  const heap: [number, number, number][] = [], push = (e: [number, number, number]) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const h = (i: number, j: number) => Math.hypot(x + i - tx, z + j - tz); let best: [number, number] = [0, 0], bd = h(0, 0), n = 0; push([bd * 1.3, 0, 0]);
  while (heap.length && n++ < LIMIT) {
    const [, i, j] = pop(), k = key(i, j); if (done.has(k)) continue; done.add(k); const d = h(i, j); if (d < bd) { bd = d; best = [i, j]; } if (d < 0.75) break;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const c = price(i + a, j + b); if (!c || a && b && (!price(i + a, j) || !price(i, j + b))) continue;
      const q = key(i + a, j + b), v = g.get(k)! + Math.hypot(a, b) * c; if (v < (g.get(q) ?? Infinity)) { g.set(q, v); prev.set(q, k); push([v + h(i + a, j + b) * 1.3, i + a, j + b]); } }
  }
  const path: P[] = []; for (let k: number | undefined = key(...best); k !== undefined; k = prev.get(k)) path.push([x + Math.floor(k / K) - K / 2, z + k % K - K / 2]); path.reverse(); path.shift();
  // спрямить: пропускаем точки, между которыми свободно
  const free = (a: P, b: P) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / 0.5); for (let i = 1; i < m; i++) if (!standable(a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m, 0.45)) return false; return true; };
  const out: P[] = []; let at: P = [x, z]; for (let i = 0; i < path.length;) { let j = i; while (j + 1 < path.length && j - i < 10 && free(at, path[j + 1])) j++; out.push(path[j]); at = path[j]; i = j + 1; }
  return { path: out, near: bd, whole };
}
