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
  if (!out) return g; g.dispose(); return out;
}

/** Дальняя копия сетки: вершины стягиваются в ячейки по cell метров (кластеризация), выродившиеся треугольники уходят.
 *  Для того, что видно издалека целиком: остов машины в 80 м от игрока — силуэт и пятна ржавчины, не винты. */
export function clusterSimplify(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count, at = (i: number) => (idx ? idx.getX(i) : i);
  const ids = new Map<string, number>(), sum: number[] = [], cnt: number[] = [], vid = new Int32Array(p.count).fill(-1);
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v), y = p.getY(v), z = p.getZ(v), k = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    let id = ids.get(k); if (id === undefined) { id = cnt.length; ids.set(k, id); sum.push(0, 0, 0); cnt.push(0); }
    sum[id * 3] += x; sum[id * 3 + 1] += y; sum[id * 3 + 2] += z; cnt[id]++; vid[v] = id;
  }
  const out: number[] = [], seen = new Set<string>();
  for (let t = 0; t + 2 < n; t += 3) {
    const a = vid[at(t)], b = vid[at(t + 1)], c = vid[at(t + 2)]; if (a === b || b === c || a === c) continue;
    const m = Math.min(a, b, c), k = m === a ? `${a},${b},${c}` : m === b ? `${b},${c},${a}` : `${c},${a},${b}`; if (seen.has(k)) continue; seen.add(k); out.push(a, b, c);
  }
  const pos = new Float32Array(cnt.length * 3); for (let i = 0; i < cnt.length; i++) for (let j = 0; j < 3; j++) pos[i * 3 + j] = sum[i * 3 + j] / cnt[i];
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setIndex(out); r.computeVertexNormals(); return r;
}
