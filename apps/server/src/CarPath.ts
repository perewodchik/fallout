// Дорога для машины под управлением Клода: A* по сетке поверхности. По шоссе и дорогам дешевле, вплотную к стенам — дороже.
// Едет сама машина той же физикой, что у игроков (shared/vehicles.ts); здесь — куда рулить.
import { CAR_STOP, PATHS, RAMPS, RIVER, ROAD, SURF, WORLD, carLocal, carSpeed, slopeAt, type CarInput, type CarState } from '@db/shared';

const CELL = 2, X0 = SURF.x0 + 3, Z0 = RIVER.z1 + 10, W = Math.floor((SURF.x1 - 3 - X0) / CELL), H = Math.floor((SURF.z1 - 3 - Z0) / CELL);
const CLEAR = 1.7;      // м от центра машины до препятствия: полуширина и запас
type P = [number, number];
const at = (i: number): P => [X0 + (i % W + 0.5) * CELL, Z0 + (Math.floor(i / W) + 0.5) * CELL];
const cell = (x: number, z: number) => { const a = Math.max(0, Math.min(W - 1, Math.floor((x - X0) / CELL))), b = Math.max(0, Math.min(H - 1, Math.floor((z - Z0) / CELL))); return b * W + a; };

const lines: P[][] = [ROAD, ...PATHS];
let road: Uint8Array | null = null;
/** Клетки дорог: считаем один раз */
function roads() {
  if (road) return road; road = new Uint8Array(W * H);
  for (const l of lines) for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], n = Math.ceil(Math.hypot(bx - ax, bz - az)); for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (x > X0 && z > Z0) road[cell(x, z)] = 1; } }
  return road;
}
/** 2 — не проехать, 1 — впритык. Считается на каждую поездку: база и машины меняются */
function field(extra: { x: number; z: number; r: number }[]) {
  const f = new Uint8Array(W * H);
  const mark = (x: number, z: number, w: number, d: number) => {
    for (const [m, v] of [[CLEAR + 1.6, 1], [CLEAR, 2]] as const) {
      const a0 = Math.max(0, Math.floor((x - w / 2 - m - X0) / CELL)), a1 = Math.min(W - 1, Math.floor((x + w / 2 + m - X0) / CELL)), b0 = Math.max(0, Math.floor((z - d / 2 - m - Z0) / CELL)), b1 = Math.min(H - 1, Math.floor((z + d / 2 + m - Z0) / CELL));
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const [cx, cz] = at(b * W + a); if (Math.abs(cx - x) < w / 2 + m && Math.abs(cz - z) < d / 2 + m) f[b * W + a] = Math.max(f[b * W + a], v); }
    }
  };
  for (const b of [...WORLD.boxes, ...CAR_STOP]) if (b.x > X0 - 40 && !b.slab && b.h > 0.06 && !(b.y && b.y > 2)) mark(b.x, b.z, b.w, b.d);
  for (const r of RAMPS) mark(r.x, r.z, Math.max(r.w, r.l), Math.max(r.w, r.l));
  // крутые склоны — в объезд, если можно
  for (let i = 0; i < f.length; i++) { if (f[i]) continue; const [sx, sz] = slopeAt(...at(i)); if (Math.hypot(sx, sz) > 0.38) f[i] = 1; }
  for (const e of extra) mark(e.x, e.z, e.r * 2, e.r * 2);
  return f;
}
/** Ближайшая к точке свободная клетка */
function free(f: Uint8Array, x: number, z: number, max = 24): number {
  let best = -1, bd = max; for (let i = 0; i < f.length; i++) { if (f[i] === 2) continue; const [a, b] = at(i), d = Math.hypot(a - x, b - z) + (f[i] ? 1 : 0); if (d < bd) { bd = d; best = i; } } return best;
}
/** Путь от машины до места: точки через каждые ~2 м. null — не проехать */
export function carPath(x: number, z: number, tx: number, tz: number, extra: { x: number; z: number; r: number }[] = []): P[] | null {
  const f = field(extra), rd = roads(), from = free(f, x, z, 8), reach = new Uint8Array(W * H); if (from < 0) return null;
  // цель — ближайшая клетка, до которой вообще можно доехать (двор поселения бывает огорожен)
  const q = [from]; reach[from] = 1; let goal = from, gd = Infinity;
  for (let h = 0; h < q.length; h++) { const i = q[h], a = i % W, b = Math.floor(i / W), [cx, cz] = at(i), d = Math.hypot(cx - tx, cz - tz) + (f[i] ? 1.5 : 0); if (d < gd) { gd = d; goal = i; }
    for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const na = a + da, nb = b + db, n = nb * W + na; if (na < 0 || nb < 0 || na >= W || nb >= H || reach[n] || f[n] === 2) continue; reach[n] = 1; q.push(n); } }
  const g = new Float64Array(W * H).fill(Infinity), prev = new Int32Array(W * H).fill(-1), [gx, gz] = at(goal), done = new Uint8Array(W * H);
  // двоичная куча: [оценка, клетка]
  const heap: [number, number][] = []; const push = (e: [number, number]) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  g[from] = 0; push([0, from]);
  while (heap.length) {
    const i = pop()[1]; if (i === goal) break; if (done[i]) continue; done[i] = 1; const a = i % W, b = Math.floor(i / W);
    for (let db = -1; db <= 1; db++) for (let da = -1; da <= 1; da++) {
      const na = a + da, nb = b + db, n = nb * W + na; if (!da && !db || na < 0 || nb < 0 || na >= W || nb >= H || f[n] === 2) continue;
      if (da && db && (f[b * W + na] === 2 || f[nb * W + a] === 2)) continue;
      const c = g[i] + Math.hypot(da, db) * (f[n] ? 4 : rd[n] ? 0.6 : 1); if (c < g[n]) { g[n] = c; prev[n] = i; const [cx, cz] = at(n); push([c + Math.hypot(cx - gx, cz - gz) / CELL * 0.6, n]); }
    }
  }
  const out: P[] = []; for (let i = goal; i >= 0; i = prev[i]) out.push(at(i)); out.reverse();
  // сгладить лесенку сетки
  return out.map((p, i) => { const a = out[Math.max(0, i - 2)], b = out[Math.min(out.length - 1, i + 2)]; return i && i < out.length - 1 ? [(a[0] + p[0] + b[0]) / 3, (a[1] + p[1] + b[1]) / 3] : p; });
}

/** Руль и газ: целится в точку пути впереди, сбрасывает ход перед поворотом и у цели */
export function steer(s: CarState, path: P[], i0: number): { i: number; input: CarInput; left: number } {
  const v = carSpeed(s); let i = i0, bd = Infinity;
  for (let k = i0; k < Math.min(path.length, i0 + 12); k++) { const d = Math.hypot(path[k][0] - s.x, path[k][1] - s.z); if (d < bd) { bd = d; i = k; } }
  const look = Math.min(path.length - 1, i + 2 + Math.round(Math.max(0, v) * 0.25)), far = Math.min(path.length - 1, i + 4 + Math.round(Math.max(0, v) * 0.9));
  const [r, f] = carLocal(s, ...path[look]), [r2, f2] = carLocal(s, ...path[far]), ang = Math.atan2(r, f), turn = Math.abs(Math.atan2(r2, f2)), left = (path.length - 1 - i) * CELL;
  const want = Math.min(15, 15 / (1 + turn * 3.2), 2.5 + left * 0.45);
  return { i, left, input: { mx: Math.max(-1, Math.min(1, ang * 2.2)), mz: v < want - 0.5 ? -1 : v > want + 1.5 ? 1 : v < want ? -0.4 : 0, jump: false, sprint: false } };
}
