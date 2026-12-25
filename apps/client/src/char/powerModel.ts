// Силовая броня: своя модель. Подходящей CC0-брони под наш скелет не нашлось (Poly Pizza, Quaternius, Kenney, OpenGameArt — 24.12.2026).
// Каждая пластина — гнутый лист с толщиной и скруглённой кромкой: поверхность по сечениям (ring), лист на ней (plate), отбортовка (rim), заклёпки (rivets).
// Всё задано в позе привязки (руки в стороны), метры; левая сторона как есть, правая — зеркально. Материал и посадка на кости — power.ts
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SuitKind } from '@db/shared';

export type V = [number, number, number];
/** Кости в позе привязки — от них отсчитаны координаты деталей */
export const BIND: Record<string, V> = { Head: [0, 1.6, -0.017], spine_03: [0, 1.311, 0.007], spine_02: [0, 1.178, 0.004], pelvis: [0, 0.949, -0.043],
  upperarm_l: [0.212, 1.455, -0.065], lowerarm_l: [0.463, 1.455, -0.073], hand_l: [0.706, 1.456, -0.065], thigh_l: [0.114, 0.971, -0.036], calf_l: [0.114, 0.542, -0.036], foot_l: [0.114, 0.086, -0.088] };
export type Tone = 'paint' | 'under' | 'trim' | 'steel' | 'dark' | 'rubber' | 'cloth' | 'glow' | 'cell';
/** g — сетка с атрибутом edge: 1 у кромки листа (там краска сбита до металла), 0 в середине, -1 на изнанке (темно) */
export interface Part { bone: string; g: THREE.BufferGeometry; tone: Tone }

const H = Math.PI / 2, D = Math.PI / 180, v3 = (p: V) => new THREE.Vector3(...p);
/** Точка поверхности: u — поперёк листа, v — вдоль, обе 0..1 */
type Surf = (u: number, v: number) => THREE.Vector3;
/** Сечение: высота, полуширина, полуглубина, сдвиг вперёд */
type Sec = [y: number, rx: number, rz: number, cz?: number];
/** Поверхность вокруг оси y по сечениям, угол 0 — вперёд (+z), 90° — в сторону +x. q < 1 — сечение ближе к скруглённому прямоугольнику */
function ring(secs: Sec[], a0 = 0, a1 = 360, q = 1): Surf {
  const n = secs.length - 1, at = (k: number, i: number) => secs[Math.min(n, Math.max(0, i))][k] ?? 0;
  const mix = (k: number, v: number) => { const x = Math.min(n - 1e-6, Math.max(0, v * n)), i = Math.floor(x), t = x - i, a = at(k, i - 1), b = at(k, i), c = at(k, i + 1), d = at(k, i + 2); return n < 2 ? b + (c - b) * t : 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
  const pw = (s: number) => Math.sign(s) * Math.abs(s) ** q;
  return (u, v) => { const a = (a0 + (a1 - a0) * u) * D; return new THREE.Vector3(pw(Math.sin(a)) * Math.max(0.001, mix(1, v)), mix(0, v), pw(Math.cos(a)) * Math.max(0.001, mix(2, v)) + mix(3, v)); };
}
/** Кусок поверхности: из него делают накладки, щели и полосы, точно лежащие на основе */
const sub = (s: Surf, u0: number, u1: number, v0: number, v1: number): Surf => (u, v) => s(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v);
const normal = (s: Surf, u: number, v: number) => { const e = 1e-3, a = s(Math.min(1, u + e), v).sub(s(Math.max(0, u - e), v)), b = s(u, Math.min(1, v + e)).sub(s(u, Math.max(0, v - e))); return a.cross(b).normalize(); };
/** Детальность: 1 — вблизи, 0.55 — от девяти метров, 0.25 — от двадцати четырёх. Издали лист режется реже, а заклёпок нет вовсе */
let Q = 1; const seg = (n: number, min: number) => Math.max(Math.min(n, min), Math.round(n * Q));
interface PlateOpt { nu?: number; nv?: number; /** толщина */ t?: number; /** на сколько лист поднят над основой */ up?: number; /** ширина скругления кромки, доля листа */ b?: number; /** выпуклость, м */ bump?: (u: number, v: number) => number; /** замкнут по кругу */ round?: boolean; /** концы сходятся в точку: кромки там нет */ shut?: boolean }
/** Гнутый лист: лицо со скруглённой кромкой и изнанка. У накладки изнанки нет — она прижата к основе, у трубы — только полоса у открытых краёв, глубже её закрывает тело */
function plate(s: Surf, { nu = 12, nv = 6, t = 0.012, up = 0, b = 0.05, bump, round, shut }: PlateOpt = {}): THREE.BufferGeometry {
  nu = seg(nu, round ? 10 : 3); nv = seg(nv, shut ? 5 : 1);
  const axis = (n: number, w: number) => { const l = [0]; for (let i = 0; i <= n; i++) l.push(w + (1 - 2 * w) * i / n); l.push(1); return l; };
  const us = round ? Array.from({ length: nu + 1 }, (_, i) => i / nu) : axis(nu, b), vs = axis(nv, b), pos: number[] = [], edge: number[] = [], ix: number[] = [], W = us.length;
  for (const face of [1, 0]) for (const [j, v] of vs.entries()) for (const [i, u] of us.entries()) {
    const e = j === 0 || j === vs.length - 1 || (!round && (i === 0 || i === W - 1)), p = s(u, v).addScaledVector(normal(s, u, v), up + (face && !e ? t + (bump?.(u, v) ?? 0) : up ? -up * 0.98 : 0));
    pos.push(p.x, p.y, p.z); edge.push(face ? (shut ? 0 : e ? 1 : ((j === 1 || j === vs.length - 2) && nv > 2) || (!round && (i === 1 || i === W - 2)) ? 0.75 : 0) : -1);
  }
  const N = W * vs.length;
  for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, c = a + W; ix.push(a, a + 1, c, a + 1, c + 1, c); if (!up && (!round || j < 2 || j > vs.length - 4)) ix.push(N + a, N + c, N + a + 1, N + a + 1, N + c, N + c + 1); }
  // у накладки (up) стенка по кромке до основы
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(ix);
  if (up) { const wall: number[] = [], w = (a: number, c: number) => wall.push(a, N + a, c, c, N + a, N + c), h = vs.length; for (let i = 0; i < W - 1; i++) { w(i + 1, i); w((h - 1) * W + i, (h - 1) * W + i + 1); } if (!round) for (let j = 0; j < h - 1; j++) { w(j * W, (j + 1) * W); w((j + 1) * W + W - 1, j * W + W - 1); } g.setIndex([...ix, ...wall]); }
  g.computeVertexNormals();
  if (round) { const m = g.attributes.normal; for (let j = 0; j < vs.length * 2; j++) { const a = j * W, c = a + W - 1, q = new THREE.Vector3(m.getX(a) + m.getX(c), m.getY(a) + m.getY(c), m.getZ(a) + m.getZ(c)).normalize(); m.setXYZ(a, q.x, q.y, q.z); m.setXYZ(c, q.x, q.y, q.z); } }
  return g;
}
const curve = (pts: THREE.Vector3[], r: number, closed: boolean, n: number, rad = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), seg(n, 5), r, Q < 1 ? 3 : rad, closed);
/** Отбортовка — валик по кромке: 'all' кругом, 'low' нижняя (v = 0), 'top' верхняя */
function rim(s: Surf, r: number, where: 'all' | 'low' | 'top' = 'all', up = 0, round = false) {
  const p = (u: number, v: number) => s(u, v).addScaledVector(normal(s, u, v), up), k = 14, line = (f: (t: number) => THREE.Vector3, n = k) => Array.from({ length: n }, (_, i) => f(i / n));
  if (where !== 'all') { const v = where === 'low' ? 0 : 1, l = line(t => p(t, v)); if (!round) l.push(p(1, v)); return curve(l, r, round, round ? 28 : 16); }
  return curve([...line(t => p(t, 0)), ...line(t => p(1, t), 6), ...line(t => p(1 - t, 1)), ...line(t => p(0, 1 - t), 6)], r, true, 40, 4);
}
const rod = (a: V, c: V, r: number, r2 = r, n = 12) => { const A = v3(a), d = v3(c).sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), seg(n, 5)); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const m = A.addScaledVector(d, 0.5); return g.translate(m.x, m.y, m.z); };
const lathe = (pts: [r: number, y: number][], n = 20) => toCreasedNormals(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg(n, 7)), 0.7);
/** Гофра сустава: резиновая гармошка снизу вверх */
const bellows = (r: number, y0: number, y1: number, n: number, around = 18) => new THREE.LatheGeometry(Array.from({ length: n * 2 + 1 }, (_, i) => new THREE.Vector2(i % 2 ? r : r * 0.86, y0 + (y1 - y0) * i / (n * 2))), seg(around, 8));
/** Лента вдоль линии: ширина w по x, высота h */
function strap(pts: V[], w: number, h: number) {
  const c = new THREE.CatmullRomCurve3(pts.map(v3)), n = 18, pos: number[] = [], ix: number[] = [], prof: [number, number][] = [[-w / 2, 0], [-w / 2, h * 0.7], [-w * 0.3, h], [w * 0.3, h], [w / 2, h * 0.7], [w / 2, 0]];
  for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n), t = c.getTangent(i / n), up = new THREE.Vector3(1, 0, 0).cross(t).normalize(); for (const [x, y] of prof) pos.push(p.x + x, p.y + up.y * y, p.z + up.z * y); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k, b = a + 6; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  for (let k = 1; k < 5; k++) { ix.push(0, k + 1, k); ix.push(n * 6, n * 6 + k, n * 6 + k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return toCreasedNormals(g, 0.5);
}

export function parts(kind: SuitKind, quality = 1): Part[] {
  Q = quality;
  const out: Part[] = [], heavy = kind === 'molot';
  const add = (bone: string, tone: Tone, g: THREE.BufferGeometry, p: V = [0, 0, 0], rot: V = [0, 0, 0], s: V = [1, 1, 1]) => { out.push({ bone, tone, g: g.applyMatrix4(new THREE.Matrix4().compose(v3(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), v3(s))) }); };
  /** На обе стороны: правая — отражение левой */
  const both = (bone: string, tone: Tone, g: THREE.BufferGeometry, p: V = [0, 0, 0], rot: V = [0, 0, 0], s: V = [1, 1, 1]) => {
    add(`${bone}_l`, tone, g, p, rot, s); const m = g.clone(); m.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
    if (m.index) { const i = m.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } } else for (const a of Object.values(m.attributes) as THREE.BufferAttribute[]) for (let k = 0; k < a.count; k += 3) for (let c = 0; c < a.itemSize; c++) { const x = a.getComponent(k, c); a.setComponent(k, c, a.getComponent(k + 1, c)); a.setComponent(k + 1, c, x); }
    out.push({ bone: `${bone}_r`, tone, g: m });
  };
  /** Заклёпки на поверхности */
  const studs = (s: Surf, at: [number, number][], up = 0, r = 0.0075) => { const gs = (Q < 1 ? [] : at).map(([u, v]) => { const g = new THREE.SphereGeometry(r, 6, 2, 0, Math.PI * 2, 0, H); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal(s, u, v))); const p = s(u, v).addScaledVector(normal(s, u, v), up); return g.translate(p.x, p.y, p.z); }); return gs; };
  const rivets = (bone: string, s: Surf, at: [number, number][], up = 0, r?: number, p?: V, rot?: V) => { for (const g of studs(s, at, up, r)) (/_$/.test(bone) ? both(bone.slice(0, -1), 'steel', g, p, rot) : add(bone, 'steel', g, p, rot)); };
  const keel = (h: number, w = 0.12) => (u: number, _v: number) => h * Math.exp(-(((u - 0.5) / w) ** 2));

  // ——— кираса ———
  const torso = ring([[1.185, 0.172, 0.142, 0], [1.245, 0.2, 0.165, 0.004], [1.33, 0.23, 0.186, 0.008], [1.41, 0.24, 0.188, 0.004], [1.475, 0.215, 0.168, -0.004], [1.52, 0.165, 0.14, -0.01], [1.545, 0.14, 0.128, -0.012]], -180, 180, 0.84);
  add('spine_03', 'under', plate(torso, { nu: 30, nv: 9, t: 0.008, round: true, b: 0.02 })); add('spine_03', 'dark', rim(torso, 0.009, 'low', 0.003, true));
  // нагрудник: один лист с килем, отогнутый понизу, как капот грузовика
  const breast = sub(torso, 0.27, 0.73, 0.4, 0.86);
  add('spine_03', 'paint', plate(breast, { nu: 18, nv: 8, t: 0.026, up: 0.011, b: 0.035, bump: (u, v) => keel(0.014, 0.1)(u, v) + 0.006 * (1 - v) * Math.sin(Math.PI * u) }));
  add('spine_03', 'trim', rim(breast, 0.009, 'low', 0.012)); add('spine_03', 'steel', rim(breast, 0.007, 'top', 0.01));
  rivets('spine_03', breast, [[0.07, 0.12], [0.07, 0.5], [0.07, 0.88], [0.93, 0.12], [0.93, 0.5], [0.93, 0.88], [0.3, 0.92], [0.7, 0.92]], 0.032, 0.009);
  // боковые стяжки кирасы
  for (const u of [0.235, 0.765]) for (const v of [0.4, 0.58]) { add('spine_03', 'dark', plate(sub(torso, u - 0.035, u + 0.035, v - 0.035, v + 0.035), { nu: 4, nv: 2, t: 0.012, up: 0.008, b: 0.12 })); rivets('spine_03', torso, [[u - 0.022, v], [u + 0.022, v]], 0.02, 0.006); }
  if (heavy) {
    // радиатор под нагрудником: рамка, соты и хромовые рёбра
    const gr = sub(torso, 0.395, 0.605, 0.04, 0.36); add('spine_03', 'dark', plate(gr, { nu: 8, nv: 4, t: 0.006, up: 0.018, b: 0.04 })); add('spine_03', 'steel', rim(gr, 0.0085, 'all', 0.026));
    for (let i = 0; i < 7; i++) add('spine_03', 'steel', plate(sub(gr, 0.1 + i * 0.12, 0.155 + i * 0.12, 0.08, 0.92), { nu: 1, nv: 3, t: 0.012, up: 0.024, b: 0.2 }));
    // знак Ордена на груди: купол и меч
    const em = sub(breast, 0.64, 0.86, 0.36, 0.8), pt = (u: number, v: number) => em(u, v).addScaledVector(normal(em, u, v), 0.037);
    add('spine_03', 'trim', curve(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return pt(0.5 - Math.cos(a) * 0.36, 0.34 + Math.sin(a) * 0.42); }), 0.0042, false, 16, 5)); add('spine_03', 'trim', curve([pt(0.12, 0.34), pt(0.5, 0.34), pt(0.88, 0.34)], 0.0042, false, 6, 5)); add('spine_03', 'trim', curve([pt(0.5, 0.02), pt(0.5, 0.5), pt(0.5, 0.98)], 0.0036, false, 6, 5));
  } else {
    // «Витязь»: круглое зерцало и три ряда пластин под ним
    const c = torso(0.5, 0.56), m = lathe([[0.092, 0], [0.092, 0.012], [0.084, 0.02], [0.074, 0.016], [0.07, 0.02], [0.03, 0.032], [0.026, 0.04], [0.012, 0.044], [0, 0.045]].map(([r, y]) => [r, y] as [number, number]), 32); add('spine_03', 'steel', m, [c.x, c.y + 0.01, c.z + 0.052], [H - 0.02, 0, 0]);
    add('spine_03', 'trim', new THREE.TorusGeometry(0.092, 0.008, 8, 32), [c.x, c.y + 0.01, c.z + 0.058], [-0.02, 0, 0]); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; add('spine_03', 'dark', new THREE.SphereGeometry(0.0065, 7, 5), [c.x + Math.cos(a) * 0.05, c.y + 0.01 + Math.sin(a) * 0.05, c.z + 0.08]); }
    for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const u = 0.385 + i * 0.033 + (k ? 0.0165 : 0), q = sub(torso, u - 0.0155, u + 0.0155, 0.02 + k * 0.12, 0.17 + k * 0.12); add('spine_03', 'steel', plate(q, { nu: 2, nv: 2, t: 0.007, up: 0.007 + (1 - k) * 0.004, b: 0.14 })); }
  }
  // заплата на боку: прихвачена болтами
  const patch = sub(torso, 0.15, 0.215, 0.3, 0.52); add('spine_03', 'steel', plate(patch, { nu: 3, nv: 3, t: 0.005, up: 0.011, b: 0.06 })); rivets('spine_03', patch, [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]], 0.016, 0.006);
  // ворот: стоячий, спереди ниже — видно лицо шлема
  const collar: Surf = (u, v) => { const a = (-180 + 360 * u) * D, f = 0.5 + 0.5 * Math.cos(a), r = 0.158 + 0.012 * v; return new THREE.Vector3(Math.sin(a) * r, 1.51 + v * (0.095 - 0.055 * f * f), Math.cos(a) * r * 1.0 - 0.006); };
  add('spine_03', 'paint', plate(collar, { nu: 32, nv: 3, t: 0.012, round: true, b: 0.08 })); add('spine_03', heavy ? 'steel' : 'trim', rim(collar, 0.0095, 'top', 0.006, true));
  rivets('spine_03', collar, [0.3, 0.4, 0.6, 0.7].map(u => [u, 0.45]), 0.012, 0.007); add('spine_03', 'rubber', bellows(0.118, 1.52, 1.6, 3), [0, 0, -0.008]);
  // ——— живот: три находящих друг на друга кольца, под ними гармошка ———
  add('spine_02', 'rubber', bellows(0.15, 1.0, 1.21, 6, 24), [0, 0, -0.004], [0, 0, 0], [1.04, 1, 0.86]);
  for (let i = 0; i < 3; i++) { const y = 1.03 + i * 0.054, l = ring([[y, 0.18 - i * 0.003, 0.148 - i * 0.002], [y + 0.035, 0.174 - i * 0.003, 0.142], [y + 0.066, 0.16, 0.13]], -180, 180, 0.88); add('spine_02', 'under', plate(l, { nu: 24, nv: 2, t: 0.008, round: true, b: 0.12 })); rivets('spine_02', l, [0.25, 0.42, 0.58, 0.75].map(u => [u, 0.3]), 0.009, 0.006); }
  // ——— ранец: корпус, баки, ячейка в клетке, выхлоп, рым для кран-балки ———
  const pack = ring([[1.165, 0.02, 0.01, -0.225], [1.17, 0.125, 0.05, -0.23], [1.2, 0.15, 0.076, -0.236], [1.32, 0.158, 0.09, -0.24], [1.44, 0.155, 0.086, -0.238], [1.505, 0.135, 0.066, -0.23], [1.525, 0.09, 0.04, -0.224], [1.528, 0.01, 0.01, -0.22]], -180, 180, 0.5);
  add('spine_03', 'paint', plate(pack, { nu: 28, nv: 10, t: 0.002, round: true, shut: true, b: 0.004 }));
  for (const v of [0.34, 0.7]) add('spine_03', 'dark', plate(sub(pack, 0, 1, v - 0.012, v + 0.012), { nu: 32, nv: 1, t: 0.006, up: 0.004, round: true, b: 0.2 }));
  for (const s of [-1, 1]) {
    add('spine_03', 'paint', lathe([[0.012, 1.185], [0.036, 1.19], [0.05, 1.21], [0.054, 1.235], [0.054, 1.44], [0.05, 1.465], [0.036, 1.485], [0.012, 1.49]], 20), [s * 0.188, 0, -0.262]); add('spine_03', 'steel', lathe([[0.014, 1.485], [0.018, 1.5], [0.018, 1.515], [0.008, 1.52]], 10), [s * 0.188, 0, -0.262]);
    for (const y of [1.255, 1.42]) add('spine_03', 'trim', lathe([[0.0545, y - 0.01], [0.059, y - 0.008], [0.059, y + 0.008], [0.0545, y + 0.01]], 20), [s * 0.188, 0, -0.262]);
    add('spine_03', 'steel', rod([s * 0.082, 1.49, -0.262], [s * 0.1, 1.6, -0.3], 0.024, 0.021, 14)); add('spine_03', 'dark', rod([s * 0.1, 1.597, -0.299], [s * 0.103, 1.625, -0.309], 0.028, 0.028, 14)); add('spine_03', 'rubber', curve([[s * 0.188, 1.5, -0.262], [s * 0.2, 1.545, -0.2], [s * 0.165, 1.54, -0.13], [s * 0.12, 1.5, -0.1]].map(p => v3(p as V)), 0.011, false, 16, 7));
    add('spine_03', 'dark', rod([s * 0.056, 1.225, -0.352], [s * 0.056, 1.42, -0.352], 0.006, 0.006, 7));
  }
  add('spine_03', 'dark', lathe([[0.03, 1.2], [0.07, 1.203], [0.074, 1.225], [0.05, 1.235]], 18), [0, 0, -0.325]); add('spine_03', 'dark', lathe([[0.05, 1.41], [0.074, 1.42], [0.07, 1.442], [0.03, 1.446]], 18), [0, 0, -0.325]); add('spine_03', 'cell', new THREE.CylinderGeometry(0.036, 0.036, 0.18, 16), [0, 1.322, -0.33]); add('spine_03', 'steel', new THREE.TorusGeometry(0.039, 0.006, 6, 18), [0, 1.322, -0.33], [H, 0, 0]);
  add('spine_03', 'steel', new THREE.TorusGeometry(0.034, 0.009, 8, 18), [0, 1.552, -0.226]);

  // ——— шлем ———
  if (heavy) {
    // «Молот»: каска водолаза с козырьком и сплошной смотровой щелью, щека с жалюзи
    const hd = ring([[1.565, 0.116, 0.124, 0.006], [1.6, 0.136, 0.147, 0.012], [1.655, 0.144, 0.157, 0.013], [1.71, 0.145, 0.157, 0.01], [1.765, 0.137, 0.147, 0.004], [1.812, 0.113, 0.121, 0], [1.843, 0.072, 0.078, -0.002], [1.856, 0.026, 0.028, -0.003], [1.858, 0.002, 0.002, -0.003]], -180, 180, 0.9);
    add('Head', 'paint', plate(hd, { nu: 30, nv: 14, t: 0.004, round: true, shut: true, b: 0.01 })); add('Head', 'dark', rim(hd, 0.009, 'low', 0.002, true));
    const slit = sub(hd, 0.34, 0.66, 0.335, 0.41); add('Head', 'dark', plate(sub(hd, 0.31, 0.69, 0.3, 0.45), { nu: 18, nv: 2, t: 0.004, up: 0.004, b: 0.03 })); add('Head', 'glow', plate(slit, { nu: 16, nv: 1, t: 0.003, up: 0.007, b: 0.06 }));
    const brow = sub(hd, 0.3, 0.7, 0.425, 0.6); add('Head', 'paint', plate(brow, { nu: 20, nv: 4, t: 0.013, up: 0.008, b: 0.06, bump: (u, v) => 0.026 * (1 - v) ** 2 * Math.sin(Math.PI * u) ** 0.6 })); rivets('Head', brow, [[0.06, 0.45], [0.94, 0.45], [0.25, 0.78], [0.75, 0.78]], 0.02, 0.006);
    const jaw = sub(hd, 0.315, 0.685, 0.03, 0.31); add('Head', 'paint', plate(jaw, { nu: 18, nv: 5, t: 0.013, up: 0.007, b: 0.05, bump: (u, v) => keel(0.022, 0.16)(u, v) * (0.5 + 0.5 * v) })); add('Head', 'steel', rim(jaw, 0.006, 'top', 0.014));
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const c = 0.5 + s * 0.22; add('Head', 'dark', plate(sub(jaw, c - 0.1, c + 0.1, 0.24 + k * 0.2, 0.33 + k * 0.2), { nu: 4, nv: 1, t: 0.003, up: 0.024, b: 0.12 })); }
    add('Head', 'steel', lathe([[0, 0.024], [0.016, 0.024], [0.02, 0.018], [0.022, 0], [0.026, -0.004]].reverse() as [number, number][], 16), [0, 1.608, 0.188], [H, 0, 0]);
    // гребень от козырька до затылка
    add('Head', 'trim', strap([0.63, 0.78, 0.92].map(v => { const p = hd(0.5, v); return [0, p.y, p.z] as V; }).concat([0.92, 0.75, 0.55].map(v => { const p = hd(0, v); return [0, p.y, p.z] as V; })), 0.03, 0.014));
    for (const s of [-1, 1]) { add('Head', 'dark', rod([s * 0.135, 1.675, 0.0], [s * 0.158, 1.675, 0.0], 0.042, 0.042, 20)); add('Head', 'steel', rod([s * 0.156, 1.675, 0.0], [s * 0.168, 1.675, 0.0], 0.034, 0.028, 20)); add('Head', 'trim', rod([s * 0.166, 1.675, 0], [s * 0.173, 1.675, 0], 0.012, 0.01, 10)); }
    add('Head', 'steel', rod([-0.162, 1.69, -0.012], [-0.17, 1.93, -0.05], 0.0045, 0.002, 6)); add('Head', 'steel', new THREE.SphereGeometry(0.006, 8, 6), [-0.17, 1.932, -0.05]);
    // фара справа над козырьком
    add('Head', 'dark', rod([0.118, 1.772, 0.055], [0.118, 1.772, 0.115], 0.024, 0.031, 16)); add('Head', 'steel', new THREE.TorusGeometry(0.031, 0.005, 6, 18), [0.118, 1.772, 0.115]); add('Head', 'glow', rod([0.118, 1.772, 0.112], [0.118, 1.772, 0.118], 0.028, 0.026, 16)); add('Head', 'steel', rod([0.118, 1.745, 0.075], [0.108, 1.725, 0.07], 0.01, 0.014, 8));
  } else {
    // «Витязь»: шишак с навершием, наносник, наушники и бармица
    const hd = ring([[1.585, 0.13, 0.138, 0.008], [1.64, 0.144, 0.155, 0.011], [1.7, 0.148, 0.158, 0.01], [1.755, 0.139, 0.148, 0.007], [1.805, 0.113, 0.12, 0.005], [1.845, 0.075, 0.08, 0.004], [1.875, 0.036, 0.038, 0.004], [1.905, 0.014, 0.014, 0.004], [1.95, 0.007, 0.007, 0.004], [1.965, 0.002, 0.002, 0.004]], -180, 180, 0.95);
    add('Head', 'paint', plate(hd, { nu: 36, nv: 16, t: 0.004, round: true, shut: true, b: 0.01, bump: (u, v) => v > 0.38 && v < 0.75 ? 0.0035 * Math.abs(Math.sin(u * Math.PI * 12)) * Math.sin((v - 0.38) / 0.37 * Math.PI) : 0 }));
    add('Head', 'trim', plate(sub(hd, 0, 1, 0.31, 0.38), { nu: 36, nv: 1, t: 0.006, up: 0.006, round: true, b: 0.15 })); rivets('Head', hd, Array.from({ length: 12 }, (_, i) => [i / 12 + 0.04, 0.345]), 0.012, 0.006); add('Head', 'steel', lathe([[0.02, 1.888], [0.022, 1.9], [0.012, 1.91]], 14), [0, 0, 0.004]);
    add('Head', 'dark', plate(sub(hd, 0.33, 0.67, 0.18, 0.31), { nu: 16, nv: 2, t: 0.004, up: 0.004, b: 0.03 })); for (const c of [0.425, 0.575]) add('Head', 'glow', plate(sub(hd, c - 0.05, c + 0.05, 0.215, 0.27), { nu: 6, nv: 1, t: 0.003, up: 0.007, b: 0.08 }));
    const nose = sub(hd, 0.484, 0.516, 0.04, 0.4); add('Head', 'steel', plate(nose, { nu: 3, nv: 6, t: 0.012, up: 0.012, b: 0.1 }));
    const jaw = sub(hd, 0.36, 0.64, 0.0, 0.17); add('Head', 'steel', plate(jaw, { nu: 14, nv: 3, t: 0.012, up: 0.005, b: 0.06, bump: keel(0.014, 0.18) })); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) add('Head', 'dark', plate(sub(jaw, 0.5 + s * (0.16 + k * 0.08) - 0.018, 0.5 + s * (0.16 + k * 0.08) + 0.018, 0.25, 0.75), { nu: 1, nv: 2, t: 0.003, up: 0.018, b: 0.2 }));
    for (const s of [-1, 1]) { const p = hd(0.5 + s * 0.24, 0.24); add('Head', 'trim', lathe([[0.04, 0], [0.04, 0.012], [0.03, 0.02], [0.012, 0.024], [0, 0.03]], 18), [p.x, p.y, p.z], [0, 0, -s * H]); }
    for (let i = 0; i < 3; i++) { const y = 1.6 - i * 0.032, l = ring([[y - 0.034, 0.162 + i * 0.012, 0.165 + i * 0.012], [y, 0.15 + i * 0.012, 0.153 + i * 0.012]], 78, 282); add('Head', i === 2 ? 'trim' : 'steel', plate(l, { nu: 16, nv: 1, t: 0.006, b: 0.06 })); }
  }
  // ——— таз: пояс, пряжка, щитки спереди, сзади и по бокам ———
  const belt = ring([[0.965, 0.188, 0.152, -0.02], [1.0, 0.192, 0.156, -0.018], [1.035, 0.184, 0.148, -0.014]], -180, 180, 0.86); add('pelvis', 'dark', plate(belt, { nu: 32, nv: 2, t: 0.008, round: true, b: 0.1 })); add('pelvis', 'steel', rim(belt, 0.006, 'top', 0.005, true)); add('pelvis', 'steel', rim(belt, 0.006, 'low', 0.005, true));
  add('pelvis', heavy ? 'trim' : 'steel', plate(sub(belt, 0.45, 0.55, 0.05, 0.95), { nu: 4, nv: 3, t: 0.012, up: 0.008, b: 0.12, bump: keel(0.006, 0.3) }));
  const hem = ring([[0.82, 0.205, 0.17, -0.02], [0.9, 0.2, 0.165, -0.02], [0.985, 0.186, 0.152, -0.018]], -180, 180, 0.86);
  for (const [a, b, v0] of [[0.435, 0.565, 0.1], [-0.09, 0.09, 0.05]] as const) { const q = sub((u, v) => hem(((u % 1) + 1) % 1, v), a, b, v0, 1); add('pelvis', 'paint', plate(q, { nu: 8, nv: 5, t: 0.012, up: 0.002, b: 0.07, bump: keel(0.008, 0.2) })); add('pelvis', heavy ? 'steel' : 'trim', rim(q, 0.006, 'low', 0.008)); }
  for (const s of [-1, 1]) { const q = sub(ring([[0.805, 0.236, 0.15, -0.03], [0.88, 0.232, 0.148, -0.028], [0.99, 0.2, 0.14, -0.02]], -180, 180, 0.8), 0.5 + s * 0.25 - 0.075, 0.5 + s * 0.25 + 0.075, 0, 1); add('pelvis', 'paint', plate(q, { nu: 8, nv: 6, t: 0.012, up: 0.002, b: 0.06, bump: (_, v) => 0.006 * Math.sin(v * Math.PI) })); add('pelvis', 'trim', rim(q, 0.0065, 'low', 0.008)); rivets('pelvis', q, [[0.15, 0.88], [0.85, 0.88], [0.15, 0.14], [0.85, 0.14]], 0.014, 0.007); }
  // подсумок на ремне и тряпица — это уже люди
  for (const [k, w] of [[0.355, 0.03], [0.645, 0.03]] as const) { const q = sub(belt, k - w, k + w, -0.1, 1); add('pelvis', 'cloth', plate((u, v) => q(u, Math.max(0, v)).add(new THREE.Vector3(0, v < 0.2 ? -0.02 : 0, 0)), { nu: 4, nv: 4, t: 0.034, up: 0.008, b: 0.16 })); }
  // ——— бедро ———
  both('thigh', 'rubber', bellows(0.088, 0.8, 0.94, 5), [0.116, 0, -0.03]); both('thigh', 'rubber', bellows(0.082, 0.545, 0.66, 4), [0.116, 0, -0.033]);
  const th = ring([[0.62, 0.094, 0.1], [0.655, 0.102, 0.11], [0.74, 0.11, 0.12], [0.83, 0.111, 0.122], [0.89, 0.102, 0.112]], -180, 180, 0.92), TH: V = [0.12, 0, -0.03];
  both('thigh', 'under', plate(th, { nu: 22, nv: 4, t: 0.008, round: true, b: 0.04 }), TH); both('thigh', 'dark', rim(th, 0.0075, 'low', 0.004, true), TH);
  const cu = sub(th, 0.44, 0.83, 0.1, 0.93); both('thigh', 'paint', plate(cu, { nu: 12, nv: 6, t: 0.01, up: 0.0115, b: 0.05, bump: (u, v) => 0.012 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) }), TH); both('thigh', 'steel', rim(cu, 0.0055, 'low', 0.012), TH); rivets('thigh_', cu, [[0.09, 0.12], [0.91, 0.12], [0.09, 0.88], [0.91, 0.88]], 0.0215, 0.0075, TH);
  // ——— колено, голень ———
  const kn = ring([[0.455, 0.092, 0.1], [0.5, 0.1, 0.112], [0.55, 0.1, 0.118], [0.6, 0.094, 0.108], [0.635, 0.088, 0.098]], -82, 82, 0.95), KN: V = [0.116, 0, -0.034];
  both('calf', 'paint', plate(kn, { nu: 12, nv: 8, t: 0.012, b: 0.05, bump: (u, v) => 0.024 * Math.exp(-(((u - 0.5) / 0.2) ** 2)) * Math.sin(v * Math.PI) ** 1.5 }), KN); both('calf', 'trim', rim(kn, 0.007, 'all', 0.004), KN);
  for (const s of [-1, 1]) { both('calf', 'steel', rod([0.116 + s * 0.078, 0.542, -0.036], [0.116 + s * 0.112, 0.542, -0.036], 0.044, 0.038, 18)); both('calf', 'dark', rod([0.116 + s * 0.11, 0.542, -0.036], [0.116 + s * 0.118, 0.542, -0.036], 0.018, 0.016, 8)); }
  const gv = ring([[0.125, 0.1, 0.112], [0.16, 0.092, 0.102], [0.24, 0.096, 0.108], [0.35, 0.108, 0.122], [0.43, 0.107, 0.118], [0.475, 0.098, 0.106]], -180, 180, 0.9), GV: V = [0.118, 0, -0.044];
  both('calf', 'under', plate(gv, { nu: 22, nv: 7, t: 0.008, round: true, b: 0.025 }), GV); both('calf', 'steel', rim(gv, 0.008, 'low', 0.004, true), GV); both('calf', 'dark', rim(gv, 0.0075, 'top', 0.004, true), GV);
  const sh = sub(gv, 0.36, 0.64, 0.1, 0.94); both('calf', 'paint', plate(sh, { nu: 10, nv: 7, t: 0.011, up: 0.0115, b: 0.05, bump: keel(0.016, 0.2) }), GV); rivets('calf_', sh, [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]], 0.0225, 0.007, GV); for (const v of [0.28, 0.38]) both('calf', 'dark', plate(sub(sh, 0.2, 0.8, v, v + 0.035), { nu: 8, nv: 1, t: 0.003, up: 0.031, b: 0.12, bump: keel(0.01, 0.3) }), GV);
  // поршни за икрой
  for (const s of [-1, 1]) { const x = 0.118 + s * 0.052; both('calf', 'dark', rod([x, 0.3, -0.178], [x, 0.44, -0.172], 0.017, 0.017, 12)); both('calf', 'steel', rod([x, 0.155, -0.165], [x, 0.31, -0.178], 0.0095, 0.0095, 10)); both('calf', 'steel', rod([x, 0.436, -0.172], [x, 0.462, -0.15], 0.012, 0.012, 8)); both('calf', 'steel', rod([x - 0.012, 0.152, -0.163], [x + 0.012, 0.152, -0.163], 0.016, 0.016, 10)); }
  // ——— ботинок: голенище-гармошка, литой нос, протектор ———
  both('foot', 'rubber', bellows(0.09, 0.07, 0.17, 4), [0.116, 0, -0.062]);
  const bt = ring([[-0.157, 0.002, 0.002, -0.062], [-0.155, 0.03, 0.022, -0.062], [-0.148, 0.062, 0.05, -0.064], [-0.12, 0.08, 0.066, -0.07], [-0.05, 0.086, 0.076, -0.078], [0.03, 0.09, 0.068, -0.07], [0.11, 0.093, 0.053, -0.057], [0.16, 0.082, 0.042, -0.047], [0.182, 0.05, 0.026, -0.04], [0.187, 0.01, 0.008, -0.038]], -180, 180, 0.72), BT: V = [0.118, 0.014, 0];
  both('foot', 'paint', plate(bt, { nu: 20, nv: 10, t: 0.003, round: true, shut: true, b: 0.008 }), BT, [H, 0, 0]); const toe = sub(bt, 0, 1, 0.7, 1); both('foot', 'steel', plate(toe, { nu: 24, nv: 4, t: 0.006, up: 0.0055, round: true, shut: true, b: 0.05 }), BT, [H, 0, 0]);
  const sole = new THREE.Shape(); sole.moveTo(-0.07, -0.16); sole.quadraticCurveTo(0, -0.185, 0.07, -0.16); sole.bezierCurveTo(0.095, -0.08, 0.09, 0, 0.104, 0.1); sole.quadraticCurveTo(0.1, 0.2, 0, 0.206); sole.quadraticCurveTo(-0.1, 0.2, -0.104, 0.1); sole.bezierCurveTo(-0.09, 0, -0.095, -0.08, -0.07, -0.16);
  const sg = new THREE.ExtrudeGeometry(sole, { depth: 0.036, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 6 }); both('foot', 'rubber', sg, [0.118, 0.031, 0], [H, 0, 0]);
  // ——— плечо: три находящих листа ———
  const k = heavy ? 1 : 0.9, AR: V = [0.232, 1.462, -0.062], AX: V = [0, 0, -H];
  const cap = ring([[-0.098, 0.004, 0.004], [-0.092, 0.05, 0.055], [-0.066, 0.1, 0.112], [-0.02, 0.138 * k, 0.15 * k], [0.03, 0.155 * k, 0.166 * k], [0.075, 0.158 * k, 0.168 * k]], -200, 20, 0.96);
  both('upperarm', 'paint', plate(cap, { nu: 18, nv: 8, t: 0.012, b: 0.025 }), AR, AX); both('upperarm', heavy ? 'steel' : 'trim', rim(cap, 0.008, 'top', 0.006), AR, AX); rivets('upperarm_', cap, [0.12, 0.31, 0.5, 0.69, 0.88].map(u => [u, 0.88]), 0.012, 0.0085, AR, AX);
  for (let i = 0; i < 2; i++) { const y = 0.062 + i * 0.044, r = (0.149 - i * 0.012) * k, l = ring([[y, r * 0.97, r * 1.04], [y + 0.03, r, r * 1.07], [y + 0.056, r * 1.01, r * 1.08]], -190, 10, 0.96); both('upperarm', 'under', plate(l, { nu: 18, nv: 2, t: 0.009, b: 0.05 }), AR, AX); if (i) both('upperarm', 'trim', rim(l, 0.0075, 'top', 0.005), AR, AX); }
  if (heavy) { const p = (u: number, v: number, up: number) => { const q = cap(u, v).addScaledVector(normal(cap, u, v), up); return q; }; both('upperarm', 'steel', curve([p(0.38, 0.62, 0.01), p(0.4, 0.62, 0.04), p(0.5, 0.62, 0.045), p(0.6, 0.62, 0.04), p(0.62, 0.62, 0.01)], 0.0075, false, 16, 7), AR, AX); }
  // рукав-гармошка, локоть с чашкой
  both('upperarm', 'rubber', bellows(0.072, 0.02, 0.215, 7), AR, AX); both('lowerarm', 'dark', rod([0.463, 1.455, -0.148], [0.463, 1.455, 0.004], 0.05, 0.05, 18)); for (const z of [-0.156, 0.004]) both('lowerarm', 'steel', rod([0.463, 1.455, z], [0.463, 1.455, z + 0.008], 0.034, 0.034, 14));
  const el = ring([[-0.055, 0.062, 0.07], [-0.015, 0.078, 0.082], [0.03, 0.08, 0.084], [0.06, 0.074, 0.08]], -165, -15); both('lowerarm', 'paint', plate(el, { nu: 10, nv: 4, t: 0.01, b: 0.06, bump: (u, v) => 0.016 * Math.exp(-(((u - 0.5) / 0.22) ** 2)) * Math.sin(v * Math.PI) }), [0.463, 1.455, -0.072], AX);
  // ——— предплечье: наруч с раструбом, накладка и поршень ———
  const va = ring([[-0.085, 0.066, 0.07], [-0.055, 0.082, 0.086], [0, 0.087, 0.092], [0.05, 0.078, 0.083], [0.082, 0.073, 0.078], [0.115, 0.086, 0.09]], -180, 180, 0.92), VA: V = [0.588, 1.455, -0.07];
  both('lowerarm', 'under', plate(va, { nu: 20, nv: 7, t: 0.007, round: true, b: 0.03 }), VA, AX); both('lowerarm', 'trim', rim(va, 0.0075, 'top', 0.004, true), VA, AX); both('lowerarm', 'dark', rim(va, 0.0065, 'low', 0.003, true), VA, AX);
  const vp = sub(va, 0.12, 0.38, 0.14, 0.82); both('lowerarm', 'paint', plate(vp, { nu: 8, nv: 5, t: 0.009, up: 0.0105, b: 0.06, bump: keel(0.008, 0.25) }), VA, AX); rivets('lowerarm_', vp, [[0.12, 0.1], [0.88, 0.1], [0.12, 0.9], [0.88, 0.9]], 0.0195, 0.0065, VA, AX);
  // повязка Ордена на левом рукаве — тряпка, а не железо
  add('upperarm_l', 'cloth', plate(ring([[0.165, 0.079, 0.079], [0.185, 0.082, 0.082], [0.21, 0.078, 0.078]], -180, 180), { nu: 18, nv: 2, t: 0.004, round: true, b: 0.1 }), AR, AX);
  // ——— кисть: щиток и пластины пальцев ———
  const hn = ring([[-0.045, 0.034, 0.05], [0, 0.036, 0.054], [0.04, 0.034, 0.052]], -160, -20, 0.8), HN: V = [0.758, 1.45, -0.062]; both('hand', 'paint', plate(hn, { nu: 8, nv: 3, t: 0.01, b: 0.08 }), HN, AX); both('hand', 'steel', rim(hn, 0.005, 'top', 0.006), HN, AX);
  for (let i = 0; i < 4; i++) both('hand', 'steel', rod([0.795, 1.482, -0.1 + i * 0.025], [0.812, 1.48, -0.1 + i * 0.025], 0.0105, 0.009, 8));
  return out;
}
