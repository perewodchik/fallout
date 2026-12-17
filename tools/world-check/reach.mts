// Куда игрок может дойти: заливка по сетке 0.5 м от точек, где игрок точно бывает (точки E, люди, входы).
// Нужна, чтобы не ругаться на стены за краем карты и на склоны гор, к которым не подойти.
import type { Box } from './analyze.mts';

const S = 0.5, X0 = -500, Z0 = -500, NX = Math.ceil((3400 - X0) / S), NZ = Math.ceil((1300 - Z0) / S), R = 0.3;

/** zoneOf — этаж мира по x: между этажами пешком не попасть (только лифтом, сценой). keep — где зона кончается без стен (край сна). */
export function reachMap(allBoxes: Box[], seeds: [number, number][], zoneOf: (x: number) => number = () => 0, keep: (x: number, z: number) => boolean = () => true) {
  const boxes = allBoxes.filter(b => b.kind !== 'door' && !b.slab && (b.y ?? 0) < 1.7 && b.h > 0.3);
  const C = 8, G = new Map<number, Box[]>(), k2 = (i: number, j: number) => i * 4099 + j;
  for (const b of boxes) for (let i = Math.floor((b.x - b.w / 2 - R) / C); i <= Math.floor((b.x + b.w / 2 + R) / C); i++) for (let j = Math.floor((b.z - b.d / 2 - R) / C); j <= Math.floor((b.z + b.d / 2 + R) / C); j++) { const k = k2(i, j); (G.get(k) ?? G.set(k, []).get(k)!).push(b); }
  const free = (x: number, z: number) => !(G.get(k2(Math.floor(x / C), Math.floor(z / C))) ?? []).some(b => Math.abs(x - b.x) < b.w / 2 + R && Math.abs(z - b.z) < b.d / 2 + R);
  const seen = new Uint8Array(NX * NZ), q = new Int32Array(NX * NZ); let h = 0, t = 0;
  const ZX = new Int8Array(NX); for (let i = 0; i < NX; i++) ZX[i] = zoneOf(X0 + i * S);
  const push = (i: number, j: number, from = -1) => {
    if (i < 0 || j < 0 || i >= NX || j >= NZ || (from >= 0 && ZX[i] !== ZX[from % NX])) return;
    const n = j * NX + i; if (seen[n]) return; seen[n] = 1;
    const x = X0 + i * S, z = Z0 + j * S; if (free(x, z) && keep(x, z)) { seen[n] = 2; q[t++] = n; }
  };
  for (const [x, z] of seeds) { const i = Math.round((x - X0) / S), j = Math.round((z - Z0) / S); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) push(i + a, j + c); }
  while (h < t) { const n = q[h++], i = n % NX, j = (n - i) / NX; push(i + 1, j, n); push(i - 1, j, n); push(i, j + 1, n); push(i, j - 1, n); }
  /** Есть ли достижимая клетка в радиусе r от точки */
  const near = (x: number, z: number, r = 0.7) => {
    const i0 = Math.floor((x - r - X0) / S), i1 = Math.ceil((x + r - X0) / S), j0 = Math.floor((z - r - Z0) / S), j1 = Math.ceil((z + r - Z0) / S);
    for (let j = Math.max(0, j0); j <= Math.min(NZ - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NX - 1, i1); i++) if (seen[j * NX + i] === 2) return true;
    return false;
  };
  return { near, cells: t, area: t * S * S };
}
