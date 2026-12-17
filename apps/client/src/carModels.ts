// Модели машин пустоши — собираются кодом (своих готовых CC0-моделей в нужном стиле нет): кузов — оболочка из сечений вдоль машины,
// с настоящими колёсными арками и салоном-ванной; рядом хром, стёкла, сиденья, фары. Оси: вперёд −z, вправо +x, земля y = 0.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CarType } from '@db/shared';

type Key = 'paint' | 'chrome' | 'dark' | 'glass' | 'head' | 'tail' | 'seat' | 'rust' | 'wood';
export interface CarModel { parts: Map<Key, THREE.BufferGeometry>; wheels: { x: number; y: number; f: number; r: number; w: number; steer: boolean }[]; wheel: { tyre: THREE.BufferGeometry; metal: THREE.BufferGeometry }; exhaust: [number, number, number][]; engine: [number, number, number]; helm: [number, number, number, number] }

const sm = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
class Kit {
  list = new Map<Key, THREE.BufferGeometry[]>();
  add(key: Key, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) {
    const n = g.index ? g.toNonIndexed() : g.clone(); for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(a)) n.deleteAttribute(a);
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    const k = typeof s === 'number' ? [s, s, s] : s; n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(k[0], k[1], k[2])));
    (this.list.get(key) ?? this.list.set(key, []).get(key)!).push(n); return this;
  }
  /** Деталь и её зеркальная пара слева */
  both(key: Key, g: () => THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) { this.add(key, g(), x, y, z, rx, ry, rz, s); this.add(key, g(), -x, y, z, rx, -ry, -rz, s); return this; }
  /** Труба по точкам [x, y, вперёд] */
  tube(key: Key, pts: [number, number, number][], r = 0.028, mirror = false, curve = false) {
    const go = (k: number) => { const v = pts.map(p => new THREE.Vector3(p[0] * k, p[1], -p[2])); if (curve) this.add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), v.length * 6, r, 8)); else for (let i = 0; i < v.length - 1; i++) { const d = v[i + 1].clone().sub(v[i]), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, 8), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q), c = v[i].clone().add(v[i + 1]).multiplyScalar(0.5); this.add(key, g, c.x, c.y, c.z, e.x, e.y, e.z); this.add(key, new THREE.SphereGeometry(r, 6, 5), v[i].x, v[i].y, v[i].z); } };
    go(1); if (mirror) go(-1); return this;
  }
  done() { return new Map([...this.list].map(([k, l]) => [k, mergeGeometries(l)!] as const)); }
}
const rbox = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const cyl = (r: number, h: number, n = 20, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n);

interface Shell { f0: number; f1: number; /** полуширина, верх, линия самого широкого места, низ, острота углов */ W: (f: number) => number; T: (f: number) => number; B: (f: number) => number; Y: (f: number) => number; e: (f: number) => number; tubs?: { f0: number; f1: number; floor: number; wall: number }[]; cuts?: number[] }
/** Оболочка кузова из сечений: верх — сверхэллипс, бока чуть подвёрнуты книзу, «ванны» — салон и кузов пикапа */
function shell(o: Shell) {
  const M = 20, fs: number[] = []; const N = 84; for (let i = 0; i <= N; i++) fs.push(o.f0 + (o.f1 - o.f0) * i / N);
  for (const t of o.tubs ?? []) fs.push(t.f0 - 0.004, t.f0 + 0.004, t.f1 - 0.004, t.f1 + 0.004); for (const c of o.cuts ?? []) fs.push(c - 0.004, c + 0.004); fs.sort((a, b) => a - b);
  const pos: number[] = [], idx: number[] = [], row = (M + 3) * 2 - 1;
  for (const f of fs) {
    const W = o.W(f), T = o.T(f), B = o.B(f), Y = Math.min(o.Y(f), B - 0.02), e = 2 / o.e(f), half: [number, number][] = [], tub = o.tubs?.find(t => f > t.f0 && f < t.f1);
    for (let i = 0; i <= M; i++) {
      if (i <= 13) { const a = i / 13 * Math.PI / 2; half.push([W * Math.sin(a) ** e, B + (T - B) * Math.cos(a) ** e]); }
      else { const k = (i - 13) / (M - 13); half.push([W * (1 - 0.07 * k * k), B + (Y - B) * k]); }
    }
    half.push([W - 0.05, Y + 0.02], [W - 0.1, Y + 0.12]);
    if (tub) { const w = W - tub.wall; for (let i = 0; i <= 13; i++) if (half[i][0] < w) { const last = half[i + 1][0] >= w; half[i] = last ? [w, tub.floor] : [half[i][0], tub.floor]; } const j = half.findIndex(p => p[0] >= w && p[1] > tub.floor); if (j > 0) half[j] = [Math.max(w + 0.004, Math.min(half[j][0], w + 0.02)), Math.max(half[j][1], T - 0.06)]; }
    for (let i = half.length - 1; i > 0; i--) pos.push(-half[i][0], half[i][1], -f); for (const p of half) pos.push(p[0], p[1], -f);
  }
  for (let r = 0; r < fs.length - 1; r++) for (let i = 0; i < row - 1; i++) { const a = r * row + i, b = a + row; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  for (const [r, flip] of [[0, true], [fs.length - 1, false]] as const) for (let i = 1; i < row - 1; i++) { const a = r * row; flip ? idx.push(a, a + i + 1, a + i) : idx.push(a, a + i, a + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const c = toCreasedNormals(g, 0.7); return c;
}
/** Колёсная арка: над колесом низ борта поднимается дугой */
const arch = (base: number, ws: { f: number; y: number; r: number }[], k = 1.16) => (f: number) => { let y = base; for (const w of ws) { const d = Math.abs(f - w.f), R = w.r * k; if (d < R) y = Math.max(y, w.y + Math.sqrt(R * R - d * d)); } return y; };
/** Панель стекла или стойка: четыре точки [x, y, вперёд] */
function quad(a: number[], b: number[], c: number[], d: number[], bulge = 0) {
  const n = 6, pos: number[] = [], idx: number[] = []; const P = (p: number[]) => new THREE.Vector3(p[0], p[1], -p[2]), [A, B, C, D] = [P(a), P(b), P(c), P(d)], nrm = B.clone().sub(A).cross(D.clone().sub(A)).normalize();
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = i / n, v = j / n, p = A.clone().lerp(B, u).lerp(D.clone().lerp(C, u), v).addScaledVector(nrm, bulge * 16 * u * (1 - u) * v * (1 - v)); pos.push(p.x, p.y, p.z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Крыша: скруглённая плита, чуть выпуклая */
function roof(w: number, l: number, h: number, crown = 0.05, r = 0.07) { const g = rbox(w, h, l, r).toNonIndexed(), s = new THREE.BoxGeometry(w, h, l, 14, 2, 14), p = s.attributes.position; g.dispose(); for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const u = x / (w / 2), v = z / (l / 2), k = Math.max(0, Math.abs(u) ** 5 + Math.abs(v) ** 5); if (y > 0) y -= k * h * 0.8; y += crown * (1 - u * u) * (1 - v * v * 0.6); const c = 1 - 0.05 * Math.abs(u * v) ** 3; p.setXYZ(i, x * c, y, z * c); } s.computeVertexNormals(); return toCreasedNormals(s, 0.8); }
function seats(k: Kit, x: number, y: number, f: number, w: number, back = 0.5) { k.add('seat', rbox(w, 0.16, 0.5, 0.06), x, y, -f); k.add('seat', rbox(w, back, 0.14, 0.06), x, y + back / 2 + 0.02, -f + 0.29, 0.2); for (let i = -1; i <= 1; i += 0.5) k.add('dark', rbox(0.012, 0.012, 0.46, 0.005), x + i * w * 0.4, y + 0.082, -f); }

function wheel(r: number, w: number, style: 'steel' | 'cap' | 'mud') {
  const tyre: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [], ri = r * (style === 'mud' ? 0.52 : 0.64), P = (x: number, y: number) => new THREE.Vector2(x, y);
  const prof = [P(ri, -w * 0.42), P(ri + 0.02, -w * 0.48), P(r * 0.86, -w * 0.52), P(r * 0.965, -w * 0.43), P(r, -w * 0.3), P(r, w * 0.3), P(r * 0.965, w * 0.43), P(r * 0.86, w * 0.52), P(ri + 0.02, w * 0.48), P(ri, w * 0.42)];
  const lathe = (p: THREE.Vector2[], n = 40) => toCreasedNormals(new THREE.LatheGeometry(p, n), 0.5).rotateZ(Math.PI / 2);
  tyre.push(lathe(prof)); const n = style === 'mud' ? 26 : 52;   // протектор
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? 0.5 : 0)) / n * Math.PI * 2, b = new THREE.BoxGeometry(w * (style === 'mud' ? 0.46 : 0.4), style === 'mud' ? 0.05 : 0.018, r * Math.PI * 2 / n * 0.55).toNonIndexed(); b.rotateY(s * 0.35); b.translate(s * w * 0.23, r + (style === 'mud' ? 0.012 : 0.001), 0); b.rotateX(a); tyre.push(b); }
  metal.push(lathe([P(ri, -w * 0.44), P(ri + 0.018, -w * 0.47), P(ri - 0.03, -w * 0.3), P(ri - 0.045, w * 0.22), P(ri - 0.02, w * 0.4), P(ri + 0.018, w * 0.49), P(ri - 0.005, w * 0.5)], 32));
  metal.push(lathe(style === 'cap' ? [P(ri - 0.02, w * 0.28), P(ri * 0.8, w * 0.36), P(ri * 0.55, w * 0.4), P(ri * 0.35, w * 0.52), P(0.001, w * 0.58)] : [P(ri - 0.03, w * 0.18), P(ri * 0.7, w * 0.3), P(ri * 0.42, w * 0.2), P(ri * 0.36, w * 0.38), P(0.001, w * 0.42)], 28));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, b = new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6).toNonIndexed(); b.rotateZ(Math.PI / 2); b.translate(w * (style === 'cap' ? 0.5 : 0.27), Math.cos(a) * ri * 0.5, Math.sin(a) * ri * 0.5); metal.push(b); }
  const j = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map(g => { const q = g.index ? g.toNonIndexed() : g; if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); return q; }))!;
  return { tyre: j(tyre), metal: j(metal) };
}

function farmer(): CarModel {
  const k = new Kit(), R = 0.39, ws = [{ f: 1.5, y: R, r: R }, { f: -1.5, y: R, r: R }];
  k.add('paint', shell({ f0: -2.44, f1: 2.42, W: f => 0.9 + 0.075 * Math.max(...ws.map(w => 1 - sm(0.3, 0.75, Math.abs(f - w.f)))) - 0.16 * sm(1.95, 2.42, f) ** 2, T: f => f > 0.86 ? 1.17 - 0.1 * sm(1.6, 2.42, f) : f > -0.62 ? 1.12 : 1.06, B: f => f > 0.86 ? 0.8 : 0.86, Y: arch(0.42, ws), e: f => f > 0.86 ? 3.2 : 7,
    tubs: [{ f0: -0.5, f1: 0.8, floor: 0.5, wall: 0.1 }, { f0: -2.36, f1: -0.68, floor: 0.72, wall: 0.07 }], cuts: [0.86, -0.62] }));
  // кабина: стойки, крыша, стёкла
  const b = 1.12, t = 1.84, A = [0.82, b, 0.74], At = [0.7, t, 0.42], C = [0.82, b, -0.5], Ct = [0.72, t, -0.46];
  k.tube('paint', [A, At] as any, 0.035, true).tube('paint', [C, Ct] as any, 0.05, true).tube('paint', [[0.83, b, 0.36], [0.715, t, 0.28]], 0.018, true); k.add('paint', roof(1.56, 1.12, 0.12, 0.07), 0, 1.89, 0.03);
  k.tube('chrome', [[-0.8, b + 0.01, 0.76], [0.8, b + 0.01, 0.76]], 0.014);
  k.add('glass', quad([-0.79, b, 0.75], [0.79, b, 0.75], [0.68, t, 0.43], [-0.68, t, 0.43], 0.05)).add('glass', quad([0.6, b + 0.06, -0.5], [-0.6, b + 0.06, -0.5], [-0.55, t - 0.06, -0.47], [0.55, t - 0.06, -0.47], 0.01)); k.add('paint', rbox(1.66, 0.1, 0.06), 0, b, 0.52);
  k.both('paint', () => rbox(0.2, 0.7, 0.05), 0.68, 1.48, 0.49);
  // нос: решётка, фары, бампер; дверные швы, ручки, подножка
  for (let i = 0; i < 5; i++) k.add('chrome', rbox(1.06 - i * 0.03, 0.035, 0.05, 0.015), 0, 0.96 - i * 0.075, -2.42 - i * 0.004); k.add('dark', rbox(1.1, 0.42, 0.04), 0, 0.8, -2.39);
  k.both('chrome', () => new THREE.TorusGeometry(0.125, 0.026, 10, 24), 0.66, 0.84, -2.36).both('head', () => new THREE.SphereGeometry(0.12, 16, 8, 0, 6.29, 0, 1.2), 0.66, 0.84, -2.3, -Math.PI / 2);
  k.add('chrome', rbox(1.84, 0.15, 0.09, 0.045), 0, 0.5, -2.52).both('chrome', () => rbox(0.07, 0.26, 0.13, 0.03), 0.42, 0.52, -2.54).add('rust', rbox(1.8, 0.13, 0.08, 0.03), 0, 0.5, 2.5);
  k.add('chrome', rbox(0.05, 0.03, 0.75, 0.012), 0, 1.2, -1.45); k.add('chrome', new THREE.ConeGeometry(0.03, 0.14, 8), 0, 1.16, -2.28, -1.3);
  k.both('dark', () => rbox(0.012, 0.62, 0.012, 0.004), 0.904, 0.78, -0.72).both('dark', () => rbox(0.012, 0.62, 0.012, 0.004), 0.904, 0.78, 0.42).both('chrome', () => rbox(0.03, 0.03, 0.15, 0.012), 0.915, 0.98, 0.28).both('rust', () => rbox(0.2, 0.04, 1.5, 0.015), 0.93, 0.4, -0.12).both('chrome', () => rbox(0.012, 0.03, 1.1, 0.006), 0.93, 1.0, -1.45);
  k.both('chrome', () => rbox(0.14, 0.1, 0.03, 0.03), 1.02, 1.28, -0.66, 0, -0.2).tube('chrome', [[0.88, 1.14, 0.68], [0.98, 1.26, 0.66]], 0.01, true);
  // кузов: доски, борта со стойками, задний борт, груз
  for (let i = 0; i < 7; i++) k.add('wood', rbox(0.2, 0.025, 1.64, 0.006), -0.66 + i * 0.22, 0.735, 1.52);
  k.both('wood', () => rbox(0.03, 0.12, 1.7, 0.01), 0.84, 1.2, 1.52).both('wood', () => rbox(0.03, 0.1, 1.7, 0.01), 0.84, 1.38, 1.52); for (const z of [0.78, 1.52, 2.28]) k.both('rust', () => rbox(0.05, 0.42, 0.05, 0.01), 0.86, 1.22, z);
  // лавки вдоль бортов
  k.both('wood', () => rbox(0.3, 0.04, 1.5, 0.01), 0.66, 1.17, 1.52); for (const z of [0.88, 2.16]) k.both('rust', () => rbox(0.26, 0.4, 0.04, 0.008), 0.67, 0.95, z);
  k.add('rust', rbox(0.34, 0.42, 0.2, 0.03), 0, 0.96, 0.8).add('dark', rbox(0.16, 0.04, 0.06), 0, 1.19, 0.8); k.both('tail', () => cyl(0.065, 0.04, 16), 0.8, 0.82, 2.46, Math.PI / 2);
  seats(k, 0, 0.82, 0.02, 1.36, 0.52); k.add('dark', rbox(1.5, 0.2, 0.2, 0.05), 0, 1.04, -0.66).add('chrome', cyl(0.07, 0.02, 20), -0.42, 1.07, -0.55, 1.35); k.add('dark', rbox(1.5, 0.12, 4.3), 0, 0.43, 0).add('dark', rbox(1.6, 0.16, 1.2), 0, 0.4, -0.15);
  k.tube('chrome', [[0.74, 1.14, 1.0], [0.75, 2.1, 0.85]], 0.006);   // антенна
  k.tube('rust', [[0.5, 0.34, 0.6], [0.6, 0.32, -1.6], [0.66, 0.34, -2.56]], 0.035);
  return { parts: k.done(), wheels: ws.flatMap(w => [-1, 1].map(s => ({ x: s * 0.84, y: R, f: w.f, r: R, w: 0.22, steer: w.f > 0 }))), wheel: wheel(R, 0.22, 'steel'), exhaust: [[0.66, 0.34, -2.6]], engine: [0, 1.15, 1.7], helm: [-0.42, 1.12, 0.42, 0.5] };
}

function kometa(): CarModel {
  const k = new Kit(), R = 0.36, ws = [{ f: 1.6, y: R, r: R }, { f: -1.45, y: R, r: R }];
  k.add('paint', shell({ f0: -2.62, f1: 2.6, W: f => 0.95 - 0.1 * sm(2.1, 2.6, f) ** 2 - 0.07 * sm(-2, -2.62, f), T: f => f > 0.95 ? 0.97 - 0.1 * sm(1.3, 2.6, f) : f > -1.5 ? 0.93 : 0.93 - 0.06 * sm(-1.55, -2.62, f), B: f => f > 0.95 ? 0.7 : 0.72, Y: arch(0.26, ws, 1.1), e: f => 4.2,
    tubs: [{ f0: -1.42, f1: 0.82, floor: 0.3, wall: 0.1 }] }));
  // выпуклые крылья: гребень от фары до плавника
  for (const s of [1, -1]) {
    const g = shell({ f0: -2.66, f1: 2.64, W: f => 0.13 * (1 - 0.5 * sm(1, -1, f) + 0.2 * sm(-1.2, -2.6, f)), T: f => 0.95 - 0.09 * sm(2.0, 2.64, f) + (f < 0.4 ? 0.3 * sm(-0.7, -2.5, f) ** 1.5 : 0) - 0.04 * sm(0.9, 0.2, f), B: () => 0.74, Y: () => 0.66, e: () => 2.6 });
    k.add('paint', g, s * 0.82, 0, 0);
  }
  const b = 0.95, t = 1.5; k.tube('chrome', [[0.8, b, 0.92], [0.62, t, 0.42]], 0.024, true).tube('chrome', [[0.8, b, -1.46], [0.62, t, -1.2]], 0.03, true).tube('paint', [[0.82, b, -0.4], [0.655, t, -0.4]], 0.022, true);
  k.add('paint', roof(1.36, 1.76, 0.1, 0.05), 0, t + 0.03, 0.39).tube('chrome', [[0.67, t - 0.01, 0.42], [0.67, t - 0.01, -1.22]], 0.012, true);
  k.add('glass', quad([-0.8, b, 0.93], [0.8, b, 0.93], [0.61, t, 0.43], [-0.61, t, 0.43], 0.09)).add('glass', quad([0.78, b, -1.47], [-0.78, b, -1.47], [-0.6, t, -1.21], [0.6, t, -1.21], 0.07));
  k.add('chrome', rbox(1.66, 0.025, 0.05, 0.01), 0, b, -0.93).add('chrome', rbox(1.62, 0.025, 0.05, 0.01), 0, b, 1.47);
  // нос: «ухмылка» с решёткой, парные фары, бампер-пули, ракета на капоте
  k.add('dark', rbox(1.3, 0.22, 0.06, 0.05), 0, 0.62, -2.59); for (let i = 0; i < 15; i++) k.add('chrome', rbox(0.018, 0.2, 0.05, 0.006), -0.6 + i * 0.0857, 0.62, -2.62); k.add('chrome', rbox(1.36, 0.03, 0.08, 0.012), 0, 0.74, -2.61).add('chrome', rbox(1.36, 0.03, 0.08, 0.012), 0, 0.5, -2.61);
  for (const x of [0.83]) k.both('chrome', () => new THREE.TorusGeometry(0.1, 0.022, 10, 24), x, 0.8, -2.65).both('head', () => new THREE.SphereGeometry(0.098, 16, 8, 0, 6.29, 0, 1.2), x, 0.8, -2.6, -Math.PI / 2);
  for (const z of [-2.7, 2.68]) { k.add('chrome', rbox(1.86, 0.13, 0.11, 0.055), 0, 0.4, z); k.both('chrome', () => new THREE.SphereGeometry(0.1, 14, 10), 0.48, 0.44, z * 1.015, 0, 0, 0, [1, 1, 1.5]); }
  k.add('chrome', new THREE.ConeGeometry(0.035, 0.34, 10), 0, 1.03, -1.95, -Math.PI / 2 + 0.05).both('chrome', () => rbox(0.1, 0.008, 0.12, 0.003), 0.05, 1.03, -1.82, 0, -0.5);
  // молдинг вдоль борта, ручки, плавники с соплами-фонарями, решётка реактора на багажнике
  k.both('chrome', () => rbox(0.016, 0.035, 4.3, 0.006), 0.965, 0.63, -0.1).both('chrome', () => rbox(0.016, 0.03, 1.5, 0.006), 0.955, 0.8, 1.7, 0.12).both('dark', () => rbox(0.01, 0.56, 0.012, 0.004), 0.955, 0.6, -0.86).both('dark', () => rbox(0.01, 0.56, 0.012, 0.004), 0.955, 0.6, 0.2).both('chrome', () => rbox(0.026, 0.026, 0.14, 0.01), 0.965, 0.82, 0.06);
  k.both('chrome', () => cyl(0.115, 0.12, 20, 0.09), 0.82, 0.83, 2.68, Math.PI / 2).both('tail', () => cyl(0.085, 0.13, 18, 0.06), 0.82, 0.83, 2.7, Math.PI / 2).both('tail', () => new THREE.ConeGeometry(0.04, 0.16, 10), 0.82, 1.08, 2.68, Math.PI / 2);
  for (let i = 0; i < 6; i++) k.add('chrome', rbox(0.62, 0.02, 0.035, 0.008), 0, 0.935 - i * 0.006, 1.75 + i * 0.11);
  seats(k, 0, 0.5, 0.04, 1.42, 0.46); seats(k, 0, 0.5, -1.0, 1.42, 0.44); k.add('dark', rbox(1.6, 0.16, 0.2, 0.06), 0, 0.9, -0.8).add('chrome', rbox(0.5, 0.05, 0.02, 0.01), -0.4, 0.93, -0.69, -0.3); k.add('dark', rbox(1.5, 0.1, 4.6), 0, 0.28, 0).add('dark', rbox(1.56, 0.16, 2.1), 0, 0.2, 0.2);
  k.both('chrome', () => new THREE.SphereGeometry(0.06, 12, 8), 1.0, 1.02, -0.82, 0, 0, 0, [1.2, 0.8, 1]);
  return { parts: k.done(), wheels: ws.flatMap(w => [-1, 1].map(s => ({ x: s * 0.8, y: R, f: w.f, r: R, w: 0.2, steer: w.f > 0 }))), wheel: wheel(R, 0.2, 'cap'), exhaust: [[-0.82, 0.83, -2.78], [0.82, 0.83, -2.78]], engine: [0, 0.95, 1.8], helm: [-0.4, 0.98, 0.42, 0.45] };
}

/** Автобус № 7: помятый, окна через одно забиты досками, двери нет, на крыше чужие чемоданы */
function bus(): CarModel {
  const k = new Kit(), R = 0.46, ws = [{ f: 2.25, y: R, r: R }, { f: -1.95, y: R, r: R }], b = 1.42, t = 2.34, X = 1.13;
  k.add('paint', shell({ f0: -3.92, f1: 3.9, W: f => 1.17 - 0.16 * sm(3.3, 3.9, f) ** 2 - 0.1 * sm(-3.5, -3.92, f) ** 2, T: () => b, B: () => 1.05, Y: arch(0.42, ws, 1.12), e: () => 9, tubs: [{ f0: -3.78, f1: 3.62, floor: 0.6, wall: 0.07 }] }));
  // крыша: горбом, с вмятиной и люком
  k.add('paint', roof(2.3, 7.5, 0.2, 0.1, 0.1), 0, t + 0.08, 0.05).add('rust', rbox(0.8, 0.07, 0.8, 0.02), 0.1, t + 0.26, 0.9, 0.05, 0.12);
  // стойки и стёкла: целые, битые и забитые досками
  const F = [3.15, 2.2, 1.2, 0.2, -0.8, -1.8, -2.8, -3.7];
  F.forEach(f => k.both('paint', () => rbox(0.07, t - b + 0.1, 0.13, 0.02), X, (t + b) / 2, -f)); k.both('chrome', () => rbox(0.02, 0.035, 7.1, 0.008), X + 0.035, b + 0.01, 0.05);
  for (let i = 0; i < F.length - 1; i++) for (const s of [-1, 1]) {
    if (s > 0 && i === 0) continue; const m = (F[i] + F[i + 1]) / 2, l = F[i] - F[i + 1] - 0.14, kind = (i * 3 + (s > 0 ? 1 : 0)) % 5;
    if (kind === 1) for (const [y, a] of [[1.62, 0.04], [1.87, -0.06], [2.12, 0.02]]) k.add('wood', rbox(0.04, 0.2, l + 0.16, 0.01), s * (X + 0.03), y, -m, a);
    else if (kind === 4) { k.add('glass', quad([s * X, b, m - l / 2], [s * X, b, m + l / 2], [s * X, b + 0.34, m + l / 2], [s * X, b + 0.1, m - l / 2])); }
    else k.add('glass', quad([s * X, b, m - l / 2], [s * X, b, m + l / 2], [s * X, t, m + l / 2], [s * X, t, m - l / 2]));
  }
  // лобовое: две половины, правая в трещинах и заклеена; зад — окно и решётка мотора
  k.add('glass', quad([-1, b, 3.78], [-0.04, b, 3.84], [-0.04, t, 3.6], [-0.96, t, 3.54], 0.02)).add('glass', quad([0.04, b, 3.84], [1, b, 3.78], [0.96, t, 3.54], [0.04, t, 3.6], 0.02));
  k.tube('paint', [[0, b, 3.85], [0, t, 3.61]], 0.04).tube('paint', [[1.04, b, 3.76], [1.0, t, 3.52]], 0.06, true).tube('rust', [[0.35, b + 0.1, 3.86], [0.75, t - 0.15, 3.66]], 0.014).tube('rust', [[0.8, b + 0.2, 3.84], [0.3, t - 0.2, 3.67]], 0.014);
  k.add('paint', rbox(2.06, 0.34, 0.16, 0.05), 0, t + 0.02, -3.52).add('dark', rbox(1.7, 0.27, 0.05, 0.02), 0, t + 0.03, -3.63);
  k.add('paint', rbox(2.1, 0.12, 0.1, 0.03), 0, t, 3.74).add('glass', quad([0.9, b, -3.8], [-0.9, b, -3.8], [-0.88, t, -3.74], [0.88, t, -3.74])); for (let i = 0; i < 6; i++) k.add('dark', rbox(1.3, 0.035, 0.04, 0.01), 0, 0.72 + i * 0.08, 3.93);
  // морда: одна фара цела, вторая выбита; решётка; бампер висит на проволоке
  k.add('dark', rbox(1.1, 0.34, 0.06, 0.04), 0, 0.92, -3.9); for (let i = 0; i < 5; i++) k.add('chrome', rbox(1.14 - i * 0.04, 0.028, 0.05, 0.01), i === 3 ? 0.06 : 0, 1.05 - i * 0.065, -3.94, 0, 0, i === 3 ? 0.07 : 0);
  k.both('chrome', () => new THREE.TorusGeometry(0.14, 0.028, 10, 24), 0.8, 0.95, -3.84).add('head', new THREE.SphereGeometry(0.13, 16, 8, 0, 6.29, 0, 1.2), -0.8, 0.95, -3.79, -Math.PI / 2).add('dark', cyl(0.13, 0.03, 16), 0.8, 0.95, -3.84, Math.PI / 2);
  k.add('rust', rbox(2.2, 0.2, 0.1, 0.04), 0, 0.5, -3.98, 0, 0, 0.055).add('rust', rbox(2.16, 0.18, 0.1, 0.04), 0, 0.52, 3.98).both('tail', () => cyl(0.07, 0.04, 16), 0.9, 1.0, 3.91, Math.PI / 2);
  // дверной проём без двери: тёмная ниша, ступенька, одна створка болтается
  k.add('dark', rbox(0.03, 0.98, 0.82, 0.01), 1.175, 0.95, -2.95 + 0.27).add('dark', rbox(0.5, 0.04, 0.8, 0.01), 1.0, 0.44, -2.68).add('rust', rbox(0.34, 0.05, 0.74, 0.01), 1.2, 0.36, -2.68).tube('chrome', [[1.12, 0.9, 3.12], [1.2, 1.6, 3.12], [1.12, 2.2, 3.12]], 0.016, false, true);
  k.add('paint', rbox(0.04, 1.72, 0.36, 0.015), 1.31, 1.36, -2.16, 0, 0.5, 0.03).add('glass', rbox(0.045, 0.6, 0.24, 0.01), 1.315, 1.8, -2.16, 0, 0.5, 0.03);
  // заплаты из чужой жести, полоса, дыры от пуль
  for (const [s, f, y, w, h, a] of [[-1, 0.9, 0.95, 0.9, 0.5, 0.06], [1, -0.4, 0.92, 0.7, 0.56, -0.08], [-1, -3.1, 0.98, 0.6, 0.5, -0.1], [1, -3.2, 0.95, 0.5, 0.6, 0.05]]) { k.add('rust', rbox(0.02, h, w, 0.006), s * 1.175, y, -f, a); for (const u of [-1, 1]) for (const v of [-1, 1]) k.add('chrome', new THREE.SphereGeometry(0.014, 6, 4), s * 1.187, y + v * h * 0.42, -f + u * w * 0.44); }
  for (let i = 0; i < 9; i++) k.add('dark', cyl(0.022, 0.012, 8), (i % 2 ? 1 : -1) * 1.172, 0.75 + (i * 37 % 10) * 0.055, 1.2 - i * 0.16, 0, 0, Math.PI / 2);
  // багаж на крыше: решётка, чемоданы, матрас, запаска
  const y = t + 0.3; k.both('rust', () => rbox(0.03, 0.03, 3.6, 0.01), 0.85, y + 0.12, 1.5); for (const z of [-0.2, 1, 2.2, 3.2]) k.add('rust', rbox(1.72, 0.025, 0.03, 0.01), 0, y, z).both('rust', () => rbox(0.03, 0.24, 0.03, 0.01), 0.85, y, z);
  k.add('seat', rbox(0.8, 0.26, 0.55, 0.05), -0.36, y + 0.15, 0.35, 0, 0.15).add('wood', rbox(0.66, 0.34, 0.5, 0.03), 0.42, y + 0.2, 0.5, 0, -0.2).add('seat', rbox(0.6, 0.2, 0.42, 0.05), -0.4, y + 0.38, 0.4, 0, -0.3).add('rust', rbox(1.2, 0.18, 1.5, 0.08), 0.05, y + 0.12, 1.9, 0.03, 0.06);
  k.add('dark', new THREE.TorusGeometry(0.34, 0.12, 10, 22), 0.1, y + 0.3, 2.0, Math.PI / 2); for (const z of [0.25, 1.6, 2.3]) k.tube('wood', [[-0.85, y + 0.1, -z], [-0.3, y + 0.5, -z - 0.02], [0.4, y + 0.44, -z], [0.85, y + 0.1, -z]], 0.012, false, true);
  // салон: диваны парами, поручень, приборная доска, кассовый ящик
  seats(k, -0.62, 1.04, 2.28, 0.6, 0.6); for (const [x, f] of [[0.72, 1.15], [-0.72, 0.8], [0.72, -0.25], [-0.72, -0.6], [0.72, -1.65], [-0.72, -2.0]]) { seats(k, x, 1.04, f, 0.72, 0.56); k.add('rust', rbox(0.6, 0.36, 0.06, 0.01), x, 0.78, -f); }
  seats(k, 0, 1.04, -3.1, 2, 0.6); k.both('chrome', () => cyl(0.016, 6.2, 8), 0.4, t - 0.14, 0.4, Math.PI / 2); for (const f of [1.75, -0.9]) k.add('chrome', cyl(0.016, t - 0.7, 8), 0.36, (t + 0.6) / 2, -f);
  k.add('dark', rbox(2, 0.3, 0.34, 0.06), 0, 1.28, -3.42).add('chrome', rbox(0.5, 0.1, 0.02, 0.01), -0.62, 1.4, -3.24, -0.4).add('rust', rbox(0.26, 0.34, 0.26, 0.02), 0.1, 1.2, -2.95).add('dark', rbox(2, 0.14, 7.2), 0, 0.46, 0);
  k.both('chrome', () => rbox(0.03, 0.34, 0.18, 0.02), 1.34, 1.9, -3.72, 0, 0.3).tube('chrome', [[1.04, 2.2, 3.6], [1.34, 2.1, 3.72]], 0.012, true).tube('rust', [[-0.7, 0.36, -2.2], [-0.8, 0.34, -4.05]], 0.05);
  return { parts: k.done(), wheels: ws.flatMap(w => [-1, 1].map(s => ({ x: s * 1.0, y: R, f: w.f, r: R, w: 0.28, steer: w.f > 0 }))), wheel: wheel(R, 0.28, 'steel'), exhaust: [[-0.8, 0.34, -4.1]], engine: [0, 1.1, -3.6], helm: [-0.62, 1.5, 2.92, 0.9] };
}

function sand(): CarModel {
  const k = new Kit(), F = { f: 1.25, r: 0.36 }, B = { f: -1.25, r: 0.46 };
  k.add('paint', shell({ f0: -0.95, f1: 1.75, W: f => 0.62 - 0.3 * sm(0.7, 1.75, f), T: f => f > 0.55 ? 0.86 - 0.26 * sm(0.6, 1.75, f) : 0.78, B: () => 0.52, Y: () => 0.32, e: () => 3.5, tubs: [{ f0: -0.88, f1: 0.5, floor: 0.36, wall: 0.06 }] }));
  // трубчатая рама: дуги, крыша, защита, распорки
  const D: [number, number, number][] = [[0.66, 0.46, 0.62], [0.6, 1.62, 0.12], [0.6, 1.68, -0.5], [0.64, 0.6, -1.3]]; k.tube('rust', D, 0.03, true).tube('rust', [[0.6, 1.64, -0.48], [0.64, 0.42, -0.55], [0.66, 0.46, 0.62]], 0.03, true);
  for (const [y, f, w] of [[1.62, 0.12, 0.6], [1.68, -0.5, 0.6], [0.6, -1.3, 0.64], [0.9, -0.52, 0.62]]) k.tube('rust', [[-w, y, f], [w, y, f]], 0.028); k.tube('rust', [[-0.6, 1.64, 0.12], [0.6, 1.68, -0.5]], 0.02).tube('rust', [[0.6, 1.64, 0.12], [-0.6, 1.68, -0.5]], 0.02);
  k.tube('rust', [[0.3, 0.42, 1.7], [0.42, 0.36, 2.0], [0.42, 0.74, 2.02]], 0.026, true).tube('rust', [[-0.42, 0.74, 2.02], [0.42, 0.74, 2.02]], 0.026).tube('rust', [[-0.42, 0.4, 2.0], [0.42, 0.4, 2.0]], 0.026);
  // стрелковая площадка: настил, поручень, запаска, канистры
  k.add('rust', rbox(0.9, 0.04, 0.62, 0.01), 0, 0.72, 0.98).tube('rust', [[0.46, 0.72, -0.72], [0.46, 1.62, -0.72], [-0.46, 1.62, -0.72], [-0.46, 0.72, -0.72]], 0.026).tube('rust', [[0.46, 0.72, -1.28], [0.46, 1.5, -1.28], [0.46, 1.5, -0.72]], 0.022, true);
  k.add('wood', rbox(0.5, 0.42, 0.24, 0.02), 0, 0.95, 0.8).add('seat', rbox(0.46, 0.05, 0.26, 0.02), 0, 1.17, 0.8);   // ящик стрелка: между стрельбой сидит спиной к водителю
  k.add('paint', rbox(0.3, 0.36, 0.14, 0.03), 0.74, 0.8, 0.62, 0, 0, 0).add('dark', rbox(0.24, 0.02, 0.16, 0.01), 0.74, 0.9, 0.62);
  // двигатель-оппозит позади, воздухозаборники, трубы веером
  k.add('dark', rbox(0.5, 0.32, 0.5, 0.05), 0, 0.52, 1.35).both('rust', () => cyl(0.12, 0.26, 14), 0.34, 0.5, 1.3, 0, 0, Math.PI / 2); for (let i = 0; i < 5; i++) k.both('chrome', () => cyl(0.14, 0.012, 16), 0.26 + i * 0.045, 0.5, 1.3, 0, 0, Math.PI / 2); k.both('chrome', () => cyl(0.06, 0.16, 14, 0.04), 0.12, 0.76, 1.42).add('chrome', cyl(0.15, 0.03, 18), 0, 0.52, 1.63, Math.PI / 2);
  for (const x of [0.22, 0.34]) k.tube('chrome', [[x, 0.42, -1.4], [x + 0.06, 0.5, -1.72], [x * 0.8, 0.92, -1.82], [x * 0.7, 1.2, -1.95]], 0.032, true, true);
  // подвеска: рычаги и пружины; фары на дуге и на носу; глушилки от песка — «череп» краба на капоте
  for (const w of [F, B]) { k.tube('rust', [[0.3, 0.42, w.f + 0.16], [0.78, w.r, w.f]], 0.024, true).tube('rust', [[0.3, 0.42, w.f - 0.16], [0.78, w.r, w.f]], 0.024, true); const c = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const u = i / 59, a = u * 6 * Math.PI * 2; return new THREE.Vector3(0.68 - u * 0.22 + Math.cos(a) * 0.05, w.r + 0.02 + u * 0.46, -w.f + Math.sin(a) * 0.05); })); const g = new THREE.TubeGeometry(c, 160, 0.012, 5); k.add('chrome', g).add('chrome', g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1))); }
  for (const x of [-0.42, -0.14, 0.14, 0.42]) k.add('dark', cyl(0.09, 0.08, 18, 0.07), x, 1.74, -0.16, Math.PI / 2).add('head', cyl(0.078, 0.02, 18), x, 1.74, -0.205, Math.PI / 2); k.both('dark', () => cyl(0.1, 0.1, 18, 0.06), 0.26, 0.74, -1.72, Math.PI / 2).both('head', () => cyl(0.086, 0.02, 18), 0.26, 0.74, -1.775, Math.PI / 2).both('tail', () => cyl(0.04, 0.03, 12), 0.5, 0.66, 1.34, Math.PI / 2);
  k.add('dark', rbox(1.1, 0.16, 1.2), 0, 0.26, -0.2); seats(k, -0.31, 0.5, 0.02, 0.5, 0.62); seats(k, 0.31, 0.5, 0.02, 0.5, 0.62); k.add('dark', rbox(1.04, 0.14, 0.1, 0.03), 0, 0.82, -0.5);
  return { parts: k.done(), wheels: [F, B].flatMap(w => [-1, 1].map(s => ({ x: s * 0.84, y: w.r, f: w.f, r: w.r, w: w === B ? 0.32 : 0.24, steer: w === F }))), wheel: wheel(0.46, 0.32, 'mud'), exhaust: [[0.2, 1.22, -2], [-0.2, 1.22, -2]], engine: [0, 0.8, -1.35], helm: [-0.34, 0.95, 0.4, 0.45] };
}
const cache = new Map<CarType, CarModel>(), MAKE = { farmer, kometa, sand, bus };
export const carModel = (t: CarType) => cache.get(t) ?? cache.set(t, MAKE[t]()).get(t)!;
