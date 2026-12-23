// Дальняя копия тела: люди — самая тяжёлая вещь в кадре (около 28 тыс. треугольников на человека и столько же ещё раз в тень),
// а в десяти метрах палец и веко меньше пикселя. Вершины сливаются по клеткам, привязка к костям сохраняется, материал прежний.
import * as THREE from 'three';

type Attr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
const raw = (a: Attr) => { const q = a as THREE.InterleavedBufferAttribute, b = a as THREE.BufferAttribute; return q.isInterleavedBufferAttribute ? { arr: q.data.array, step: q.data.stride, off: q.offset } : { arr: b.array, step: b.itemSize, off: 0 }; };

/** Копия сетки, где вершины одной клетки (cell — в единицах самой сетки) стали одной. Место и кости у клетки общие, поэтому на шве
 *  развёртки щели нет; uv по разные стороны шва остаются разными, поэтому и пятна через всю текстуру нет */
export function farBody(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const P = g.attributes.position, uv = g.attributes.uv, n = P.count, idx = g.index, total = idx ? idx.count : n, at = (i: number) => idx ? idx.getX(i) : i;
  const cells = new Map<string, number>(), sum: number[] = [], cellOf = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), k = `${Math.floor(x / cell + 0.37)},${Math.floor(y / cell + 0.37)},${Math.floor(z / cell + 0.37)}`;   // сдвиг: середина тела (x = 0) — не граница клеток, иначе шов расходится от погрешности
    let c = cells.get(k); if (c === undefined) { c = cells.size; cells.set(k, c); sum.push(0, 0, 0, 0); } cellOf[v] = c; sum[c * 4] += x; sum[c * 4 + 1] += y; sum[c * 4 + 2] += z; sum[c * 4 + 3]++;
  }
  // главная вершина клетки — ближняя к её середине: у неё берём место и кости (усреднять номера костей нельзя)
  const main = new Int32Array(cells.size).fill(-1), best = new Float64Array(cells.size).fill(Infinity);
  for (let v = 0; v < n; v++) { const c = cellOf[v], m = sum[c * 4 + 3], d = (P.getX(v) - sum[c * 4] / m) ** 2 + (P.getY(v) - sum[c * 4 + 1] / m) ** 2 + (P.getZ(v) - sum[c * 4 + 2] / m) ** 2; if (d < best[c]) { best[c] = d; main[c] = v; } }
  const ids = new Map<string, number>(), from: number[] = [], vid = new Int32Array(n);
  for (let v = 0; v < n; v++) { const k = `${cellOf[v]}${uv ? `|${Math.floor(uv.getX(v) * 8)},${Math.floor(uv.getY(v) * 8)}` : ''}`; let id = ids.get(k); if (id === undefined) { id = from.length; ids.set(k, id); from.push(v); } vid[v] = id; }
  const out: number[] = [], seen = new Set<string>();
  for (let t = 0; t + 2 < total; t += 3) {
    const a = at(t), b = at(t + 1), c = at(t + 2), ca = cellOf[a], cb = cellOf[b], cc = cellOf[c]; if (ca === cb || cb === cc || ca === cc) continue;
    const m = Math.min(ca, cb, cc), k = m === ca ? `${ca},${cb},${cc}` : m === cb ? `${cb},${cc},${ca}` : `${cc},${ca},${cb}`; if (seen.has(k)) continue; seen.add(k); out.push(vid[a], vid[b], vid[c]);
  }
  const r = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, Attr][]) {
    const { arr, step, off } = raw(a), s = a.itemSize, to = new (arr.constructor as Float32ArrayConstructor)(from.length * s), shared = name === 'position' || name === 'skinIndex' || name === 'skinWeight';
    from.forEach((v, i) => { const q = shared ? main[cellOf[v]] : v; for (let j = 0; j < s; j++) to[i * s + j] = arr[q * step + off + j]; });
    r.setAttribute(name, new THREE.BufferAttribute(to, s, a.normalized));
  }
  r.setIndex(out); return r;
}

/** С какого расстояния какая копия, м: до NEAR — полная, до FAR — клетка 2 см, дальше — 4,5 см */
const NEAR = 9, FAR = 24, CELL = [0.02, 0.045], kept = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry[]>();
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
function levels(g: THREE.BufferGeometry, scale: number) {
  let l = kept.get(g); if (l) return l; const [a, b] = CELL.map(c => farBody(g, c / scale));
  l = [g, tris(a) < tris(g) * 0.8 ? a : g, tris(b) < tris(g) * 0.8 ? b : g]; kept.set(g, l); return l;
}
/** Ступень для расстояния d; now — какая стоит сейчас: у границы метр запаса, чтобы не щёлкало туда-сюда */
export const bodyLevel = (d: number, now: number) => d > FAR + (now === 2 ? -1.5 : 0) ? 2 : d > NEAR + (now > 0 ? -1 : 0) ? 1 : 0;
/** Все сетки персонажа на костях меняют детальность вместе */
export function bodyLods(root: THREE.Object3D) {
  const ms: [THREE.SkinnedMesh, THREE.BufferGeometry, number][] = []; let now = 0;
  root.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && tris(m.geometry) > 150 && !Object.keys(m.geometry.morphAttributes).length) ms.push([m, m.geometry, m.skeleton.boneInverses[0]?.getMaxScaleOnAxis() || 1]); });   // сжатые модели хранят размер в матрицах привязки
  return (d: number) => { const l = bodyLevel(d, now); if (l === now) return; now = l; for (const [m, g, s] of ms) m.geometry = l ? levels(g, s)[l] : g; };
}
