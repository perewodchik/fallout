// Комбинезон: ткань и накладные детали. Основа — тело (раскраска в character.ts); здесь — ткань отстаёт от тела и ложится складками,
// а ворот, карманы с клапанами, ремень с подсумками, наколенники и налокотники — настоящая объёмная геометрия,
// вырезанная из сетки тела и приподнятая над ней: она гнётся вместе с телом без отдельной разметки костей.
import * as THREE from 'three';
import type { Sex } from '@db/shared';

/** Вершины: ткань приподнята над телом — мускулы не «просвечивают» сквозь комбинезон. P — место в «мужских» координатах */
export const CLOTH_VERTEX = /* glsl */`
  { vec3 P = vec3(position.x / uNorm.x, position.y / uNorm.y, position.z); float ax = abs(P.x), arm = smoothstep(0.17, 0.23, ax);
    float leg = smoothstep(0.29, 0.40, P.y) * (1.0 - smoothstep(0.80, 0.95, P.y)), body = smoothstep(0.80, 0.95, P.y) * (1.0 - smoothstep(1.42, 1.52, P.y)) * (1.0 - arm);
    float sleeve = arm * (1.0 - smoothstep(0.60, 0.69, ax));
    float puff = leg * (0.008 + 0.005 * smoothstep(0.50, 0.32, P.y)) + body * (0.004 + 0.007 * exp(-pow((P.y - 1.10) / 0.07, 2.0))) + sleeve * 0.0075;
    float w = sin(P.y * 61.0 + P.x * 23.0 + sin(P.z * 41.0) * 1.7) * leg + sin(ax * 74.0 + P.y * 31.0) * sleeve + sin(P.y * 52.0 + P.x * 17.0) * body * 0.6;
    transformed += objectNormal * (puff + w * 0.0016) * (1.0 - uGhoul) * (1.0 - uAndroid); }
`;
/** Высота ткани для света: складки у суставов, швы, строчка по краю карманов (м) */
export const CLOTH_BUMP = /* glsl */`
float clothH(vec3 P) {
  // сколько метров ткани в одном пикселе: что мельче пикселя, в рельеф не идёт — иначе свет на бегущем герое рябил и «менялся» с каждым шагом
  float px = max(length(dFdx(P)), length(dFdy(P))), fold = 1.0 - smoothstep(0.004, 0.012, px), fine = 1.0 - smoothstep(0.0004, 0.0012, px);
  float ax = abs(P.x), arm = smoothstep(0.17, 0.22, ax);
  float knee = exp(-pow((P.y - 0.50) / 0.07, 2.0)), hip = exp(-pow((P.y - 0.90) / 0.06, 2.0)), ankle = exp(-pow((P.y - 0.33) / 0.05, 2.0)), waist = exp(-pow((P.y - 1.10) / 0.05, 2.0));
  float elbow = exp(-pow((ax - 0.45) / 0.06, 2.0)), pit = exp(-pow((ax - 0.21) / 0.04, 2.0)), wrist = exp(-pow((ax - 0.63) / 0.04, 2.0));
  float nz = n3(P * vec3(9.0, 9.0, 14.0));
  float legs = sin((P.y * 1.0 + abs(P.z) * 0.35 + nz * 0.05) * 170.0) * (knee * 0.9 + ankle * 1.1 + hip * 0.6) + sin((P.y * 0.55 + P.z * 0.6 + ax + nz * 0.06) * 95.0) * 0.35;
  float torso = sin((P.y + ax * 0.5 * sign(P.z) + nz * 0.05) * 130.0) * waist * 0.9 + sin((P.y * 0.7 - ax * 0.9 + nz * 0.07) * 85.0) * 0.25;
  float sl = sin((ax + P.z * 0.4 + nz * 0.04) * 185.0) * (elbow * 0.9 + pit * 0.7 + wrist * 0.9) + sin((ax * 0.6 + P.y + nz * 0.05) * 95.0) * 0.3;
  float h = mix(mix(legs, torso, smoothstep(0.92, 1.0, P.y)), sl, arm) * 0.00085 * fold;
  // швы: по бокам штанин и рукавов, кокетка на груди и спине
  float seam = 1.0 - smoothstep(0.0, 0.0022, abs(P.y - (1.425 - ax * 0.10))) ; h -= seam * (1.0 - arm) * 0.0012 * (1.0 - smoothstep(0.001, 0.004, px));
  float side = (1.0 - smoothstep(0.0, 0.002, abs(P.z + 0.012))) * step(P.y, 0.98) * step(0.1, ax); h -= side * 0.0010 * (1.0 - smoothstep(0.001, 0.004, px));
  return h + (n3(P * 420.0) - 0.5) * 0.00016 * fine;   // сама ткань
}
vec3 clothN(vec3 pos, vec3 N, float h) {
  vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * N - g);
}
`;

const sm = THREE.MathUtils.smoothstep;
/** Прямоугольная накладка: толщина h с округлым краем; отрицательная — спрятана под тканью */
const pad = (u: number, v: number, hu: number, hv: number, h: number, edge = 0.006) => { const d = Math.max(Math.abs(u) - hu, Math.abs(v) - hv); return -0.004 + (h + 0.004) * (1 - sm(d, -edge, edge * 0.4)); };
/** Толщина накладных деталей в точке тела (м); ≤ 0 — детали нет */
function thickness(x: number, y: number, z: number, nx: number, nz: number) {
  const ax = Math.abs(x); let h = -0.004;
  if (ax < 0.19) {
    if (z > 0.02 && nz > 0.2) {   // нагрудные карманы и клапаны над ними
      h = Math.max(h, pad(ax - 0.087, y - 1.268, 0.04, 0.044, 0.0075), pad(ax - 0.087, y - 1.312, 0.043, 0.013, 0.0125));
    }
    if (y > 1.47 && ax < 0.125) { const top = 1.548 - 0.022 * sm(z, 0.02, 0.07) * (1 - sm(ax, 0, 0.05)); const lo = top - 0.029 + 0.33 * ax, hi = top + 0.014; if (hi > lo) h = Math.max(h, pad(0, y - (lo + hi) / 2, 1, (hi - lo) / 2, 0.0095, 0.006)); }   // ворот-стойка
  }
  if (ax < 0.24 && y > 0.97 && y < 1.08) {   // ремень и подсумки на нём
    h = Math.max(h, pad(0, y - 1.025, 1, 0.023, 0.0105, 0.005));
    for (const u of [0.088, -0.02]) if (nx !== 0 && ax > 0.09) h = Math.max(h, pad(z - u + 0.03, y - 1.018, 0.03, 0.034, 0.026, 0.008));
  }
  if (y < 0.95 && y > 0.3 && ax < 0.3) {
    if (Math.abs(nx) > 0.6 && Math.sign(nx) === Math.sign(x) && ax > 0.1) h = Math.max(h, pad(z - 0.005, y - 0.735, 0.05, 0.066, 0.014, 0.008), pad(z - 0.005, y - 0.795, 0.053, 0.018, 0.0195));   // карманы на бёдрах
    if (nz > 0.25) h = Math.max(h, pad(ax - 0.115, y - 0.505, 0.047, 0.062, 0.0135, 0.016));   // наколенники
  }
  if (ax > 0.38 && ax < 0.53 && nz < -0.1) h = Math.max(h, pad(ax - 0.45, y - 1.44, 0.042, 0.04, 0.009, 0.013));   // налокотники
  return h;
}
const cache = new Map<Sex, THREE.BufferGeometry>();
/** Накладки комбинезона: куски сетки тела в этих местах, измельчённые и приподнятые; веса костей — от тела */
export function suitShell(sex: Sex, body: THREE.SkinnedMesh, norm: THREE.Vector2) {
  const had = cache.get(sex); if (had) return had;
  const g = body.geometry, P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, idx = g.index!;
  interface Vtx { p: THREE.Vector3; n: THREE.Vector3; w: Map<number, number>; h: number }
  const val = (v: Vtx) => { v.h = thickness(v.p.x / norm.x, v.p.y / norm.y, v.p.z, v.n.x, v.n.z); return v; };
  const take = (i: number): Vtx => { const w = new Map<number, number>(); for (let k = 0; k < 4; k++) { const s = SW.getComponent(i, k); if (s > 0) w.set(SI.getComponent(i, k), (w.get(SI.getComponent(i, k)) ?? 0) + s); } return val({ p: new THREE.Vector3().fromBufferAttribute(P, i), n: new THREE.Vector3().fromBufferAttribute(N, i).normalize(), w, h: 0 }); };
  const mid = (a: Vtx, b: Vtx): Vtx => { const w = new Map<number, number>(); for (const m of [a.w, b.w]) for (const [k, s] of m) w.set(k, (w.get(k) ?? 0) + s / 2); return val({ p: a.p.clone().add(b.p).multiplyScalar(0.5), n: a.n.clone().add(b.n).normalize(), w, h: 0 }); };
  let tris: [Vtx, Vtx, Vtx][] = [];
  const near = (t: Vtx[]) => { for (let i = 0; i <= 4; i++) for (let j = 0; i + j <= 4; j++) { const k = 4 - i - j, q = (f: 'x' | 'y' | 'z', s: 'p' | 'n') => (t[0][s][f] * i + t[1][s][f] * j + t[2][s][f] * k) / 4; if (thickness(q('x', 'p') / norm.x, q('y', 'p') / norm.y, q('z', 'p'), q('x', 'n'), q('z', 'n')) > 0) return true; } return false; };
  for (let i = 0; i < idx.count; i += 3) { const t = [take(idx.getX(i)), take(idx.getX(i + 1)), take(idx.getX(i + 2))] as [Vtx, Vtx, Vtx]; if (near(t)) tris.push(t); }
  for (let lv = 0; lv < 2; lv++) tris = tris.flatMap(([a, b, c]): [Vtx, Vtx, Vtx][] => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]; });
  tris = tris.filter(t => t.some(v => v.h > -0.003));
  const ids = new Map<string, number>(), pos: number[] = [], raw: number[] = [], si: number[] = [], sw: number[] = [], index: number[] = [], edge: number[] = [];
  for (const t of tris) for (const v of t) {
    const key = `${v.p.x.toFixed(4)}|${v.p.y.toFixed(4)}|${v.p.z.toFixed(4)}`; let id = ids.get(key);
    if (id === undefined) {
      id = pos.length / 3; ids.set(key, id); const q = v.p.clone().addScaledVector(v.n, v.h); pos.push(q.x, q.y, q.z); raw.push(v.p.x, v.p.y, v.p.z); edge.push(v.h);
      const top = [...v.w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, x) => a + x[1], 0) || 1; for (let k = 0; k < 4; k++) { si.push(top[k]?.[0] ?? 0); sw.push((top[k]?.[1] ?? 0) / s); }
    }
    index.push(id);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('aBind', new THREE.Float32BufferAttribute(raw, 3)); out.setAttribute('aRise', new THREE.Float32BufferAttribute(edge, 1));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); out.setIndex(index); out.computeVertexNormals();
  cache.set(sex, out); return out;
}
/** Материал накладок: та же ткань чуть темнее, ремень и подсумки — кожа, накладки на суставы — грубая ткань, ворот — с окантовкой */
export function shellMaterial(u: { uSuit: THREE.IUniform; uTrim: THREE.IUniform; uDirt: THREE.IUniform; uNorm: THREE.IUniform }, noise: string) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.86 }); mat.name = 'suit-shell';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec3 aBind; attribute float aRise; varying vec3 vB; varying float vRise;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = aBind; vRise = aRise;');
    sh.fragmentShader = `varying vec3 vB; varying float vRise; uniform vec3 uSuit; uniform vec3 uTrim; uniform float uDirt; uniform vec2 uNorm;\n${noise}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 P = vec3(vB.x / uNorm.x, vB.y / uNorm.y, vB.z); float ax = abs(P.x), n = n3(P * 38.0), nB = n3(P * 6.0);
  float belt = step(0.965, P.y) * (1.0 - step(1.085, P.y)) * (1.0 - step(0.25, ax)), coll = step(1.47, P.y) * (1.0 - step(0.13, ax)), padz = max(step(P.y, 0.60) , step(0.36, ax));
  float flap = max(step(1.3005, P.y) * (1.0 - step(1.33, P.y)) * (1.0 - step(0.19, ax)), step(0.778, P.y) * (1.0 - step(0.82, P.y)));
  vec3 cloth = uSuit * (0.9 + 0.1 * n); cloth = mix(cloth, cloth * vec3(0.78, 0.70, 0.58), uDirt * smoothstep(0.35, 0.75, nB));
  vec3 col = cloth * 0.94; col = mix(col, cloth * 1.06, flap);
  col = mix(col, uTrim * (0.82 + 0.1 * n), coll); col = mix(col, vec3(0.085, 0.05, 0.028) * (0.75 + 0.5 * n), belt); col = mix(col, uSuit * 0.42 + vec3(0.02), padz * (1.0 - belt) * (1.0 - coll));
  float btn = flap * (1.0 - smoothstep(0.0035, 0.0045, length(vec2(ax < 0.19 && P.y > 1.0 ? ax - 0.087 : P.z - 0.005, P.y - (P.y > 1.0 ? 1.308 : 0.789)))));
  float buck = belt * step(0.0, P.z) * (1.0 - smoothstep(0.026, 0.029, ax)) * step(1.004, P.y) * (1.0 - step(1.046, P.y));
  col = mix(col, vec3(0.6, 0.48, 0.2), max(btn, buck)); col *= mix(0.55, 1.0, smoothstep(-0.001, 0.005, vRise));   // тень у края накладки
  diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.5, belt); roughnessFactor = mix(roughnessFactor, 0.35, max(btn, buck));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = max(btn, buck) * 0.8;');
  };
  mat.customProgramCacheKey = () => 'suitshell'; return mat;
}
