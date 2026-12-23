// Детализация фигур по размеру: общий закон для всех сборщиков (Build в Vault.tsx, Kit в PlateauKit.tsx, кит холмов).
import * as THREE from 'three';

/** Сегменты по размеру: мелкую фигуру (шарик лампы, кольцо, винт) с 18×12 никто не разглядит, а треугольников у неё как у большой.
 *  Число сегментов растёт с корнем из радиуса и не превышает того, что просил автор. Всё, что собирает Build, проходит здесь. */
const segs = (want: number, r: number, k: number, min: number) => Math.max(min, Math.min(want, Math.round(min + k * Math.sqrt(Math.max(0, r)))));
export function adaptSegments(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = (g as any).parameters; if (!p) return g;
  let out: THREE.BufferGeometry | null = null;
  if (g.type === 'SphereGeometry') { const w = segs(p.widthSegments, p.radius, 14, 6), h = Math.max(4, Math.min(p.heightSegments, Math.round(w * 0.62))); if (w < p.widthSegments || h < p.heightSegments) out = new THREE.SphereGeometry(p.radius, w, h, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength); }
  else if (g.type === 'TorusGeometry') { const t = segs(p.tubularSegments, p.radius, 26, 10), r = segs(p.radialSegments, p.tube, 14, 4); if (t < p.tubularSegments || r < p.radialSegments) out = new THREE.TorusGeometry(p.radius, p.tube, r, t, p.arc); }
  else if (g.type === 'CylinderGeometry') { const n = segs(p.radialSegments, Math.max(p.radiusTop, p.radiusBottom), 20, 6); if (n < p.radialSegments) out = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, n, p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength); }
  if (!out) return g;
  // фигуру уже растянули или повернули (geometry.scale — булка, холмик одеяла): parameters об этом не знают, и пересборка вернула бы ровный шар
  g.computeBoundingBox(); out.computeBoundingBox(); const a = g.boundingBox!, b = out.boundingBox!, tol = 0.12 * b.max.distanceTo(b.min);
  if (a.max.distanceTo(b.max) > tol || a.min.distanceTo(b.min) > tol) { out.dispose(); return g; }
  g.dispose(); return out;
}

/** Дальняя копия сетки: вершины стягиваются в ячейки по cell метров (кластеризация), выродившиеся треугольники уходят.
 *  Для того, что видно издалека целиком: остов машины в 80 м от игрока — силуэт и пятна ржавчины, не винты.
 *  С текстурой (uv) шов развёртки не сшивается: вершины по разные стороны шва остаются разными; keepUv = false — материал без текстуры, швы не нужны. */
export function clusterSimplify(g: THREE.BufferGeometry, cell: number, keepUv = true): THREE.BufferGeometry {
  const p = g.attributes.position, uv = keepUv ? (g.attributes.uv as THREE.BufferAttribute | undefined) : undefined, idx = g.index, n = idx ? idx.count : p.count, at = (i: number) => (idx ? idx.getX(i) : i);
  const ids = new Map<string, number>(), sum: number[] = [], suv: number[] = [], col = g.attributes.color as THREE.BufferAttribute | undefined, scol: number[] = [], cnt: number[] = [], vid = new Int32Array(p.count).fill(-1);
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v), y = p.getY(v), z = p.getZ(v), u = uv ? uv.getX(v) : 0, w = uv ? uv.getY(v) : 0;
    const k = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}${uv ? `|${Math.floor(u * 8)},${Math.floor(w * 8)}` : ''}`;
    let id = ids.get(k); if (id === undefined) { id = cnt.length; ids.set(k, id); sum.push(0, 0, 0); scol.push(0, 0, 0); suv.push(0, 0); cnt.push(0); }
    sum[id * 3] += x; sum[id * 3 + 1] += y; sum[id * 3 + 2] += z; suv[id * 2] += u; suv[id * 2 + 1] += w; if (col) { scol[id * 3] += col.getX(v); scol[id * 3 + 1] += col.getY(v); scol[id * 3 + 2] += col.getZ(v); } cnt[id]++; vid[v] = id;
  }
  const out: number[] = [], seen = new Set<string>();
  for (let t = 0; t + 2 < n; t += 3) {
    const a = vid[at(t)], b = vid[at(t + 1)], c = vid[at(t + 2)]; if (a === b || b === c || a === c) continue;
    const m = Math.min(a, b, c), k = m === a ? `${a},${b},${c}` : m === b ? `${b},${c},${a}` : `${c},${a},${b}`; if (seen.has(k)) continue; seen.add(k); out.push(a, b, c);
  }
  const pos = new Float32Array(cnt.length * 3), tex = new Float32Array(cnt.length * 2);
  for (let i = 0; i < cnt.length; i++) { for (let j = 0; j < 3; j++) pos[i * 3 + j] = sum[i * 3 + j] / cnt[i]; tex[i * 2] = suv[i * 2] / cnt[i]; tex[i * 2 + 1] = suv[i * 2 + 1] / cnt[i]; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (uv) r.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  if (col) { const c = new Float32Array(cnt.length * 3); for (let i = 0; i < c.length; i++) c[i] = scol[i] / cnt[Math.floor(i / 3)]; r.setAttribute('color', new THREE.BufferAttribute(c, 3)); }   // цвет по вершинам (кроны) — средний по ячейке
  r.setIndex(out); r.computeVertexNormals(); return r;
}
/** Модели в файлах сжаты (KHR_mesh_quantization): позиции — целые 16 бит с масштабом в узле. Перед запеканием матрицы и упрощением — в обычные числа,
 *  иначе applyMatrix4 обрежет всё, что вышло за ±1. */
export function toFloat(g: THREE.BufferGeometry) {
  for (const [k, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    if (a.array instanceof Float32Array && !(a as any).isInterleavedBufferAttribute) continue;
    const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** Лестница детализации для модели: полная, затем упрощения, пока треугольников больше, чем нужно на таком удалении.
 *  size — поперечник модели, м; уровни: до near — полная, до near·3 — ячейка size/28, дальше — size/12. */
export function lodChain(g: THREE.BufferGeometry, size: number) {
  const mid = clusterSimplify(g, size / 28), low = clusterSimplify(g, size / 12);
  return [g, tris(mid) < tris(g) * 0.8 ? mid : g, tris(low) < tris(g) * 0.8 ? low : g];
}

const radiusOf = (g: THREE.BufferGeometry) => { if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere!.radius; };
/** Порядок кусков для слитой сетки: крупное первым, мелочь последней — тогда вдали хватает начала сетки (см. trimFar) */
export const bySize = (gs: THREE.BufferGeometry[]) => gs.map((g, i) => [radiusOf(g), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(e => e[1]);
/** С какого радиуса деталь видна на расстоянии d: тот же порог, что у отсечения мелочи в cull.ts, — меньше пары пикселей */
export const seenFrom = (d: number) => d * (0.006 + 0.014 * Math.min(1, d / 520) ** 2);
const camAt = new THREE.Vector3(), boxW = new THREE.Box3();
/** Слитая сетка вдали рисует только видимое. Отсечение (cull.ts) смотрит на сетку целиком, и болты с хомутами далёкого форта рисовались
 *  вместе со стенами: на Холмах — полмиллиона треугольников. Куски gs — в порядке bySize. Лишних вызовов отрисовки нет: короче сам вызов. */
export function trimFar(m: THREE.Mesh, gs: THREE.BufferGeometry[]) {
  if (gs.length < 8) return;
  const glows = () => { const q = m.material as THREE.MeshStandardMaterial; return !!q.emissive && q.emissiveIntensity > 0.3 && q.emissive.r + q.emissive.g + q.emissive.b > 0.2; };   // огни видно издалека; материал могут подменить после сборки
  const r = gs.map(radiusOf), end: number[] = []; let n = 0; for (const g of gs) end.push(n += g.index ? g.index.count : g.attributes.position.count);
  const set = (p: THREE.Vector3) => {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const min = glows() ? 0 : seenFrom(boxW.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld).distanceToPoint(p));
    let a = 0, b = r.length; while (a < b) { const k = (a + b) >> 1; if (r[k] >= min) a = k + 1; else b = k; }
    m.geometry.setDrawRange(0, a === r.length ? Infinity : a ? end[a - 1] : 0);
  };
  m.onBeforeRender = (_r, _s, camera) => set(camAt.setFromMatrixPosition(camera.matrixWorld));
  m.userData.trim = set;   // замеру скорости (tools/world-check/perf.mts): там кадр не рисуется
}

/** Докуда от игрока достаёт тень солнца: её камера — квадрат ±46 м (Game.tsx SunFollow), до угла ~65 м */
export const SUN_SHADOW_REACH = 66;
/** Одинаковые модели россыпью: каждый экземпляр рисуется с той детализацией, что нужна на его расстоянии.
 *  levels[k] — геометрии одного уровня (по одной на часть модели), far[k] — до скольких метров уровень k. Дальше последнего — не рисуется.
 *  update() раскладывает экземпляры по уровням; звать раз в четверть секунды. */
export class LodInstances {
  group = new THREE.Group(); private key = ''; private at: THREE.Vector3[];
  private meshes: THREE.InstancedMesh[][];
  constructor(levels: THREE.BufferGeometry[][], mats: THREE.Material[], private m: THREE.Matrix4[], private far: number[], private colors?: THREE.Color[], shadow = true) {
    this.at = m.map(x => new THREE.Vector3().setFromMatrixPosition(x));
    // тень — только у уровней, что начинаются ближе края тени солнца: экземпляры одной сетки тень рисует все разом, и дальнее кольцо
    // (за 60–500 м) раньше целиком шло в проход тени, хотя его тень за краем карты теней и не видна
    this.meshes = levels.map((parts, k) => parts.map((g, i) => { const im = new THREE.InstancedMesh(g, mats[i], m.length); im.count = 0; im.visible = false; im.castShadow = shadow && (k === 0 || far[k - 1] < SUN_SHADOW_REACH); im.receiveShadow = true; this.group.add(im); return im; }));
  }
  update(x: number, z: number) {
    const lvl = this.at.map(p => { const d = Math.hypot(p.x - x, p.z - z); const k = this.far.findIndex(f => d < f); return k; });
    const key = lvl.join(','); if (key === this.key) return; this.key = key;
    this.meshes.forEach((parts, k) => parts.forEach(im => {
      let n = 0; lvl.forEach((l, i) => { if (l === k) { im.setMatrixAt(n, this.m[i]); if (this.colors) im.setColorAt(n, this.colors[i]); n++; } });
      im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; if (n) im.computeBoundingSphere();
    }));
  }
}
