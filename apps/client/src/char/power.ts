// Силовая броня: жёсткие пластины на костях персонажа. Форма задана в позе привязки (руки в стороны), поэтому броня
// ходит, целится и садится теми же анимациями, что и человек. Внутри — сам персонаж в комбинезоне: он виден в щелях суставов.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { POWER, type SuitKind } from '@db/shared';

type V = [number, number, number];
/** Кости в позе привязки — от них отсчитаны координаты деталей */
const BIND: Record<string, V> = { Head: [0, 1.6, -0.017], spine_03: [0, 1.311, 0.007], spine_02: [0, 1.178, 0.004], pelvis: [0, 0.949, -0.043],
  upperarm_l: [0.212, 1.455, -0.065], lowerarm_l: [0.463, 1.455, -0.073], hand_l: [0.706, 1.456, -0.065], thigh_l: [0.114, 0.971, -0.036], calf_l: [0.114, 0.542, -0.036], foot_l: [0.114, 0.086, -0.088] };
const C = { paint: 0, trim: 1, steel: 2, dark: 3, glow: 4, cell: 5 } as const; type Tone = keyof typeof C;
interface Part { bone: string; g: THREE.BufferGeometry; tone: Tone }

const box = (w: number, h: number, d: number, r = 0.02, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
const cyl = (r0: number, r1: number, h: number, seg = 20) => new THREE.CylinderGeometry(r1, r0, h, seg);
const lathe = (pts: [number, number][], seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const dome = (r: number, cut = Math.PI / 2) => new THREE.SphereGeometry(r, 26, 14, 0, Math.PI * 2, 0, cut);
const put = (g: THREE.BufferGeometry, p: V, rot: V = [0, 0, 0], s: V = [1, 1, 1]) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...s)));

function parts(kind: SuitKind): Part[] {
  const out: Part[] = [], heavy = kind === 'molot', H = Math.PI / 2;
  const add = (bone: string, tone: Tone, g: THREE.BufferGeometry, p: V, rot?: V, s?: V) => { out.push({ bone, tone, g: put(g, p, rot, s) }); };
  /** Деталь на обе стороны: левая как есть, правая — зеркально */
  const both = (bone: string, tone: Tone, mk: () => THREE.BufferGeometry, p: V, rot: V = [0, 0, 0], s: V = [1, 1, 1]) => {
    add(`${bone}_l`, tone, mk(), p, rot, s); add(`${bone}_r`, tone, mk(), [-p[0], p[1], p[2]], [rot[0], -rot[1], -rot[2]], s);
  };
  const bolts = (bone: string, pts: V[], r = 0.011) => { for (const p of pts) add(bone, 'steel', new THREE.SphereGeometry(r, 8, 6), p); };

  // ——— кираса: бочка с гранёным нагрудником, ворот, ребристый живот ———
  add('spine_03', 'paint', lathe([[0.17, 1.2], [0.232, 1.215], [0.262, 1.29], [0.272, 1.38], [0.25, 1.46], [0.19, 1.515], [0.135, 1.535]], 30), [0, 0, -0.01], [0, 0, 0], [1, 1, 0.86]);
  for (const s of [-1, 1]) {
    add('spine_03', 'paint', box(0.215, 0.2, 0.09, 0.035, 3), [s * 0.112, 1.385, 0.205], [-0.12, s * 0.26, 0]);
    add('spine_03', 'steel', box(0.17, 0.016, 0.03, 0.006), [s * 0.114, 1.275, 0.215], [0, s * 0.26, 0]);
    add('spine_03', 'paint', box(0.1, 0.07, 0.05, 0.018), [s * 0.2, 1.275, 0.13], [0, s * 0.85, 0]);
    bolts('spine_03', [[s * 0.195, 1.455, 0.18], [s * 0.205, 1.325, 0.195], [s * 0.045, 1.325, 0.25]]);
  }
  add('spine_03', 'trim', box(0.045, 0.21, 0.04, 0.012), [0, 1.375, 0.245], [-0.12, 0, 0]);
  add('spine_03', 'steel', new THREE.TorusGeometry(0.135, 0.026, 10, 30), [0, 1.53, -0.005], [H, 0, 0]);
  add('spine_03', 'dark', new THREE.TorusGeometry(0.11, 0.022, 8, 26), [0, 1.556, -0.005], [H, 0, 0]);
  for (const [i, y] of [1.06, 1.115, 1.17].entries()) add(i < 2 ? 'spine_02' : 'spine_02', i === 1 ? 'steel' : 'dark', cyl(0.168 - i * 0.002, 0.172, 0.05, 26), [0, y, -0.01], [0, 0, 0], [1.08, 1, 0.82]);
  add('spine_02', 'paint', box(0.15, 0.14, 0.035, 0.015), [0, 1.11, 0.14]);
  // ——— ранец: блок питания, ячейка под стеклом, выхлопы и скоба для кран-балки ———
  // корпус — в краске брони (голая сталь на солнце горела белым ящиком, #042), сталь — только рамка и обода
  add('spine_03', 'paint', box(0.34, 0.34, 0.13, 0.04, 3), [0, 1.36, -0.285]);
  for (const s of [-1, 1]) add('spine_03', 'dark', box(0.02, 0.36, 0.15, 0.008), [s * 0.175, 1.36, -0.285]);
  add('spine_03', 'dark', box(0.36, 0.02, 0.15, 0.008), [0, 1.18, -0.285]);
  add('spine_03', 'paint', box(0.3, 0.12, 0.08, 0.025), [0, 1.49, -0.335], [0.25, 0, 0]);
  add('spine_03', 'dark', cyl(0.068, 0.068, 0.24), [0, 1.33, -0.36]); add('spine_03', 'cell', cyl(0.052, 0.052, 0.17), [0, 1.33, -0.378]);
  for (const y of [1.225, 1.435]) add('spine_03', 'steel', cyl(0.078, 0.078, 0.032), [0, y, -0.36]);
  for (const s of [-1, 1]) {
    add('spine_03', 'dark', cyl(0.034, 0.04, heavy ? 0.3 : 0.22, 14), [s * 0.145, 1.42, -0.365], [-0.16, 0, 0]);
    for (const y of [1.36, 1.42, 1.48]) add('spine_03', 'steel', new THREE.TorusGeometry(0.041, 0.006, 6, 16), [s * 0.145, y, -0.365 + (1.42 - y) * 0.16], [H - 0.16, 0, 0]);
    add('spine_03', 'dark', new THREE.TorusGeometry(0.1, 0.014, 8, 18, 2.2), [s * 0.17, 1.43, -0.16], [0, s * 0.9, s * 0.4]);
  }
  add('spine_03', 'steel', new THREE.TorusGeometry(0.04, 0.011, 8, 18), [0, 1.585, -0.3], [0, 0, 0]);
  // ——— шлем ———
  if (heavy) {
    add('Head', 'paint', lathe([[0.128, 1.575], [0.15, 1.61], [0.157, 1.69], [0.15, 1.76], [0.118, 1.818], [0.06, 1.848], [0, 1.855]], 28), [0, 0, 0.012], [0, 0, 0], [0.95, 1, 1.06]);
    add('Head', 'dark', box(0.23, 0.062, 0.05, 0.014), [0, 1.712, 0.158]); add('Head', 'glow', box(0.195, 0.028, 0.014, 0.006), [0, 1.714, 0.182]);
    add('Head', 'paint', box(0.262, 0.035, 0.1, 0.012), [0, 1.757, 0.142], [0.28, 0, 0]);
    add('Head', 'steel', box(0.15, 0.1, 0.075, 0.022, 3), [0, 1.632, 0.158], [0.16, 0, 0]);
    for (let i = -2; i <= 2; i++) add('Head', 'dark', box(0.01, 0.066, 0.02, 0.004), [i * 0.025, 1.63, 0.19], [0.16, 0, 0]);
    add('Head', 'trim', box(0.03, 0.03, 0.23, 0.01), [0, 1.852, 0.0]);
    add('Head', 'steel', cyl(0.022, 0.026, 0.05, 14), [0.155, 1.775, 0.06], [H, 0, 0]); add('Head', 'glow', cyl(0.019, 0.019, 0.008, 14), [0.155, 1.775, 0.088], [H, 0, 0]);
  } else {   // «Витязь»: низкий шишак — купол с гребнем и коротким навершием, бармица из пластин сзади
    add('Head', 'paint', lathe([[0.14, 1.6], [0.155, 1.66], [0.158, 1.72], [0.15, 1.775], [0.128, 1.82], [0.095, 1.852], [0.05, 1.872], [0.018, 1.882], [0, 1.885]], 30), [0, 0, 0.012], [0, 0, 0], [0.96, 1, 1.05]);
    add('Head', 'steel', cyl(0.016, 0.008, 0.06, 10), [0, 1.91, 0.012]); add('Head', 'steel', new THREE.SphereGeometry(0.014, 10, 8), [0, 1.885, 0.012]);
    add('Head', 'dark', box(0.018, 0.045, 0.27, 0.007), [0, 1.86, 0.0], [0, 0, 0]);   // гребень
    add('Head', 'trim', new THREE.TorusGeometry(0.153, 0.009, 8, 30), [0, 1.742, 0.012], [H, 0, 0], [0.96, 1.05, 1]);
    add('Head', 'dark', box(0.22, 0.05, 0.05, 0.012), [0, 1.7, 0.152]); add('Head', 'glow', box(0.07, 0.022, 0.014, 0.006), [0.05, 1.702, 0.178]); add('Head', 'glow', box(0.07, 0.022, 0.014, 0.006), [-0.05, 1.702, 0.178]);
    add('Head', 'steel', box(0.026, 0.13, 0.03, 0.01), [0, 1.7, 0.182]); add('Head', 'steel', box(0.17, 0.085, 0.07, 0.025, 3), [0, 1.628, 0.142], [0.1, 0, 0]);
    for (const s of [-1, 1]) add('Head', 'trim', cyl(0.035, 0.03, 0.03, 16), [s * 0.148, 1.7, 0.01], [0, 0, H]);
    for (let i = 0; i < 2; i++) add('Head', 'dark', new THREE.LatheGeometry([[0.172 + i * 0.02, 1.565 - i * 0.045], [0.15 + i * 0.02, 1.62 - i * 0.045]].map(([r, y]) => new THREE.Vector2(r, y)), 20, Math.PI * 0.6, Math.PI * 0.8), [0, 0, 0.0]);   // бармица
  }
  for (const s of [-1, 1]) {
    add('Head', 'steel', cyl(0.024, 0.024, 0.05, 14), [s * 0.085, 1.605, 0.165], [H - 0.2, s * 0.5, 0]);
    add('Head', 'dark', new THREE.TorusGeometry(0.1, 0.015, 8, 18, 1.9), [s * 0.125, 1.585, 0.07], [0.3, s * 1.35, 0]);
  }
  // ——— таз и набедренники ———
  add('pelvis', 'steel', cyl(0.185, 0.188, 0.085, 28), [0, 1.0, -0.02], [0, 0, 0], [1.06, 1, 0.84]);
  add('pelvis', 'trim', box(0.1, 0.07, 0.03, 0.012), [0, 1.0, 0.145]); add('pelvis', 'paint', box(0.13, 0.17, 0.05, 0.02), [0, 0.905, 0.115], [0.12, 0, 0]); add('pelvis', 'paint', box(0.22, 0.17, 0.05, 0.02), [0, 0.92, -0.175], [-0.1, 0, 0]);
  for (const s of [-1, 1]) add('pelvis', 'dark', box(0.07, 0.09, 0.1, 0.015), [s * 0.205, 0.99, -0.02]);
  both('thigh', 'dark', () => lathe([[0.085, 0.57], [0.1, 0.62], [0.108, 0.78], [0.1, 0.9], [0.08, 0.93]]), [0.118, 0, -0.03]);
  both('thigh', 'paint', () => box(0.155, 0.27, 0.075, 0.03, 3), [0.128, 0.765, 0.07], [-0.05, 0.16, 0]);
  both('thigh', 'paint', () => box(0.065, 0.29, 0.17, 0.028, 3), [0.222, 0.79, -0.03], [0, 0, 0.06]);
  both('thigh', 'steel', () => box(0.12, 0.018, 0.03, 0.006), [0.13, 0.67, 0.112], [0, 0.16, 0]);
  // ——— колено, голень, ботинок ———
  both('calf', 'steel', () => cyl(0.06, 0.06, 0.2, 18), [0.116, 0.542, -0.03], [0, 0, H]);
  both('calf', 'trim', () => dome(0.076, 1.25), [0.116, 0.55, 0.035], [H, 0, 0], [1, 1, 1.12]);
  both('calf', 'paint', () => lathe([[0.082, 0.475], [0.108, 0.46], [0.118, 0.38], [0.112, 0.26], [0.1, 0.17], [0.112, 0.145], [0.112, 0.12]]), [0.116, 0, -0.045], [0, 0, 0], [1, 1, 1.08]);
  both('calf', 'paint', () => box(0.1, 0.27, 0.05, 0.02, 3), [0.116, 0.325, 0.07], [-0.07, 0, 0]);
  both('calf', 'steel', () => cyl(0.014, 0.014, 0.25, 10), [0.2, 0.33, -0.12]); both('calf', 'dark', () => cyl(0.02, 0.02, 0.12, 10), [0.2, 0.39, -0.12]);
  both('foot', 'paint', () => box(0.16, 0.1, 0.2, 0.035, 3), [0.116, 0.075, 0.06]); both('foot', 'dark', () => box(0.185, 0.045, 0.36, 0.016), [0.116, 0.016, 0.015]);
  both('foot', 'steel', () => box(0.15, 0.09, 0.14, 0.03), [0.116, 0.085, -0.09]); both('foot', 'trim', () => box(0.14, 0.03, 0.03, 0.01), [0.116, 0.052, 0.17]);
  // ——— наплечники, руки, перчатки ———
  const r = heavy ? 0.158 : 0.14;
  both('upperarm', 'paint', () => dome(r, 1.75), [0.265, 1.485, -0.055], [0, 0, -0.42], [1.08, 1, 1.12]);
  both('upperarm', 'trim', () => new THREE.TorusGeometry(r * 0.985, 0.012, 8, 30), [0.256, 1.465, -0.055], [H, 0.42, 0], [1.08, 1.12, 1]);
  both('upperarm', 'steel', () => box(0.02, 0.1, 0.17, 0.008), [0.335, 1.6, -0.055], [0, 0, -0.85]);
  both('upperarm', 'dark', () => cyl(0.068, 0.074, 0.19), [0.385, 1.455, -0.068], [0, 0, H]);
  both('upperarm', 'paint', () => box(0.12, 0.045, 0.13, 0.018), [0.4, 1.52, -0.068]);
  both('lowerarm', 'steel', () => cyl(0.068, 0.068, 0.13, 18), [0.463, 1.455, -0.07], [H, 0, 0]);
  both('lowerarm', 'paint', () => lathe([[0.06, -0.1], [0.082, -0.085], [0.086, 0.02], [0.07, 0.09], [0.076, 0.1], [0.07, 0.11]]), [0.585, 1.455, -0.07], [0, 0, -H]);
  both('lowerarm', 'trim', () => new THREE.TorusGeometry(0.076, 0.009, 8, 24), [0.688, 1.455, -0.07], [0, H, 0]);
  both('hand', 'steel', () => box(0.088, 0.034, 0.094, 0.014), [0.762, 1.482, -0.062]); both('hand', 'dark', () => box(0.035, 0.03, 0.098, 0.01), [0.815, 1.478, -0.062]);
  return out;
}

const NOISE = `float ph(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(ph(i),ph(i+vec3(1,0,0)),f.x),mix(ph(i+vec3(0,1,0)),ph(i+vec3(1,1,0)),f.x),f.y),mix(mix(ph(i+vec3(0,0,1)),ph(i+vec3(1,0,1)),f.x),mix(ph(i+vec3(0,1,1)),ph(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/** Крашеный металл: сколы до стали, подтёки, пыль на верхних гранях. Металличность и тон — в цвете вершин (альфа) */
function armorMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.46 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float metal; varying float vMetal; varying vec3 vPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMetal = metal; vPos = position;');
    sh.fragmentShader = `varying float vMetal; varying vec3 vPos;\n${NOISE}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float big = pn(vPos * 7.), mid = pn(vPos * 26.), fine = pn(vPos * 90.), chip = smoothstep(.66, .72, big * .5 + mid * .38 + fine * .2) * (1. - vMetal);
        diffuseColor.rgb *= .78 + .3 * big + .08 * fine; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .33, .32), chip);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .11, .06), smoothstep(.62, .85, pn(vPos * vec3(18., 4., 18.))) * .4 * (1. - vMetal));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.5 + .2 * fine, .34 + .2 * mid, max(chip, vMetal));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(.35, .92, max(chip, vMetal));');
  };
  m.customProgramCacheKey = () => 'powersuit'; return m;
}
interface Piece { bone: string; hull: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null; cell: THREE.BufferGeometry | null }
const cache = new Map<SuitKind, Piece[]>();
function pieces(kind: SuitKind): Piece[] {
  if (cache.has(kind)) return cache.get(kind)!;
  const tones: Record<Tone, [THREE.Color, number]> = { paint: [new THREE.Color(POWER[kind].paint), 0], trim: [new THREE.Color(POWER[kind].trim), 0.15], steel: [new THREE.Color('#8b9095'), 1], dark: [new THREE.Color('#26292c'), 0.7], glow: [new THREE.Color('#fff'), 0], cell: [new THREE.Color('#fff'), 0] };
  const by = new Map<string, Part[]>(); for (const p of parts(kind)) { if (!by.has(p.bone)) by.set(p.bone, []); by.get(p.bone)!.push(p); }
  const merge = (ps: Part[]) => !ps.length ? null : mergeGeometries(ps.map(({ g, tone }) => {
    const n = g.index ? g.toNonIndexed() : g, k = n.attributes.position.count, col = new Float32Array(k * 3), met = new Float32Array(k), [c, m] = tones[tone];
    for (let i = 0; i < k; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; met[i] = m; }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', n.attributes.position); out.setAttribute('normal', n.attributes.normal); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('metal', new THREE.BufferAttribute(met, 1)); return out;
  }));
  const list = [...by].map(([bone, ps]) => { const b = BIND[bone.replace(/_r$/, '_l')], sx = /_r$/.test(bone) ? -1 : 1; for (const p of ps) p.g.translate(-b[0] * sx, -b[1], -b[2]);
    return { bone, hull: merge(ps.filter(p => p.tone !== 'glow' && p.tone !== 'cell')), glow: merge(ps.filter(p => p.tone === 'glow')), cell: merge(ps.filter(p => p.tone === 'cell')) }; });
  cache.set(kind, list); return list;
}

export interface PowerShell { /** визор и ячейка горят, пока есть заряд; цвет визора */ light(on: boolean, visor?: string): void; remove(): void }
/** Надеть броню на персонажа (arms — только руки, для вида от первого лица). Персонаж должен стоять в позе привязки или в любой другой: детали ставятся по осям костей */
export function wearPower(root: THREE.Object3D, kind: SuitKind, bindInv: (bone: string) => THREE.Matrix4 | null, arms = false): PowerShell {
  const hull = armorMat(), glow = new THREE.MeshStandardMaterial({ color: '#1a0d05', emissive: '#ffb347', emissiveIntensity: 2.6 }), cell = new THREE.MeshStandardMaterial({ color: '#06202c', emissive: '#5fd6ff', emissiveIntensity: 2.2 }), made: THREE.Mesh[] = [];
  for (const p of pieces(kind)) {
    if (arms && !/arm|hand/.test(p.bone)) continue;
    const b = root.getObjectByName(p.bone), inv = b && bindInv(p.bone); if (!b || !inv) continue;
    const side = /_r$/.test(p.bone) ? -1 : 1, at = BIND[p.bone.replace(/_r$/, '_l')];
    for (const [g, m] of [[p.hull, hull], [p.glow, glow], [p.cell, cell]] as const) {
      if (!g) continue; const mesh = new THREE.Mesh(g, m); mesh.name = 'power'; mesh.castShadow = !arms; mesh.receiveShadow = true; if (arms) mesh.renderOrder = 10;
      // из осей модели — в оси кости по позе привязки скелета; сжатие костей (телосложение) снимаем
      mesh.matrixAutoUpdate = false; mesh.matrix.extractRotation(inv); const s = b.scale; mesh.matrix.premultiply(new THREE.Matrix4().makeScale(1 / s.x, 1 / s.y, 1 / s.z)); void at; void side;
      b.add(mesh); made.push(mesh);
    }
  }
  return {
    light(on, visor) { if (visor) glow.emissive.set(visor); glow.emissiveIntensity = on ? 2.6 : 0.05; cell.emissiveIntensity = on ? 2.2 : 0.05; },
    remove() { for (const m of made) m.removeFromParent(); hull.dispose(); glow.dispose(); cell.dispose(); },
  };
}
