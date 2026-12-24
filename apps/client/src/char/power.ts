// Силовая броня: жёсткие пластины на костях персонажа (сама модель — powerModel.ts). Форма задана в позе привязки (руки в стороны), поэтому броня
// ходит, целится и садится теми же анимациями, что и человек. Внутри — сам персонаж в комбинезоне: он виден в щелях суставов.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { POWER, type SuitKind } from '@db/shared';
import { bodyLevel } from './farBody';
import { PAL } from '../style/palette';
import { BIND, parts, type Part, type Tone } from './powerModel';

const NOISE = `float ph(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(ph(i),ph(i+vec3(1,0,0)),f.x),mix(ph(i+vec3(0,1,0)),ph(i+vec3(1,1,0)),f.x),f.y),mix(mix(ph(i+vec3(0,0,1)),ph(i+vec3(1,0,1)),f.x),mix(ph(i+vec3(0,1,1)),ph(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/** Крашеный металл: краска сбита до стали по кромкам листов и редкими пятнами, ржавые потёки от заклёпок, выгоревший верх, пыль понизу.
 *  arm — (металличность, сколько краски скалывается, кромка: 1 у края листа, -1 на изнанке) */
function armorMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.46 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec3 arm; varying vec3 vArm; varying vec3 vPos; varying float vUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vArm = arm; vPos = position; vUp = normalize(mat3(modelMatrix) * normal).y;');
    sh.fragmentShader = `varying vec3 vArm; varying vec3 vPos; varying float vUp;\n${NOISE}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float big = pn(vPos * 9.), mid = pn(vPos * 34.), fine = pn(vPos * 130.), edge = max(0., vArm.z), chipN = big * .42 + mid * .36 + fine * .26;
        float chip = smoothstep(.0, .05, chipN - mix(.78, .43, edge)) * vArm.y, bare = max(chip, vArm.x);
        diffuseColor.rgb *= .8 + .26 * big + .08 * fine;                                                     // краска лежит неровно
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .55 + vec3(.13, .115, .09), smoothstep(.35, 1., vUp) * .55 * vArm.y);   // выгорела и в пыли там, где смотрит вверх
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.185, .175, .16), chip);
        float rust = smoothstep(.0, .12, chipN - mix(.7, .38, edge)) * (1. - chip) * .7 + smoothstep(.6, .9, pn(vPos * vec3(30., 5., 30.))) * .45;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .075, .035) * (.7 + .6 * fine), rust * max(vArm.y, vArm.x * .35));
        diffuseColor.rgb *= vArm.z < -.01 ? .35 : 1.;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.62 + .22 * fine, .42 + .25 * mid, bare);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = bare * .85;');
  };
  m.customProgramCacheKey = () => 'powersuit2'; return m;
}
interface Piece { bone: string; hull: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null; cell: THREE.BufferGeometry | null }
/** Три детальности: вблизи, с девяти и с двадцати четырёх метров — те же границы, что у тела (farBody.ts) */
const cache = new Map<string, Piece[]>(), QUALITY = [1, 0.55, 0.25];
/** тон → [цвет, металличность, скалывается ли краска] */
const tones = (kind: SuitKind): Record<Tone, [THREE.Color, number, number]> => { const c = (h: string) => new THREE.Color(h); return {
  paint: [c(POWER[kind].paint), 0, 1], under: [c(POWER[kind].paint).multiplyScalar(0.58), 0, 1], trim: [c(POWER[kind].trim).multiplyScalar(0.72), 0, 1], steel: [c(PAL.steel), 1, 0], dark: [c(PAL.woodDark).lerp(c(PAL.navy), 0.4).multiplyScalar(0.55), 0.5, 0], rubber: [c(PAL.rustDark).lerp(c(PAL.navy), 0.6).multiplyScalar(0.3), 0, 0],
  cloth: [c(kind === 'molot' ? PAL.rustDark : PAL.woodDark), 0, 0], glow: [c(PAL.cream), 0, 0], cell: [c(PAL.cream), 0, 0] }; };
function pieces(kind: SuitKind, level = 0): Piece[] {
  const id = kind + level; if (cache.has(id)) return cache.get(id)!;
  const T = tones(kind), by = new Map<string, Part[]>(); for (const p of parts(kind, QUALITY[level])) { if (!by.has(p.bone)) by.set(p.bone, []); by.get(p.bone)!.push(p); }
  const merge = (ps: Part[]) => !ps.length ? null : mergeGeometries(ps.map(({ g, tone }) => {
    const k = g.attributes.position.count, col = new Float32Array(k * 3), arm = new Float32Array(k * 3), [c, m, ch] = T[tone], e = g.attributes.edge;
    for (let i = 0; i < k; i++) { col.set([c.r, c.g, c.b], i * 3); arm.set([m, ch, e ? e.getX(i) : 0.35], i * 3); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setAttribute('arm', new THREE.BufferAttribute(arm, 3));
    out.setIndex(g.index ? [...g.index.array] : Array.from({ length: k }, (_, i) => i)); return out;
  }));
  const list = [...by].map(([bone, ps]) => { const b = BIND[bone.replace(/_r$/, '_l')], sx = /_r$/.test(bone) ? -1 : 1; for (const p of ps) p.g.translate(-b[0] * sx, -b[1], -b[2]);
    return { bone, hull: merge(ps.filter(p => p.tone !== 'glow' && p.tone !== 'cell')), glow: merge(ps.filter(p => p.tone === 'glow')), cell: merge(ps.filter(p => p.tone === 'cell')) }; });
  cache.set(id, list); return list;
}

export interface PowerShell { /** визор и ячейка горят, пока есть заряд; цвет визора */ light(on: boolean, visor?: string): void; /** расстояние до камеры, м: издали — упрощённые пластины */ lod(d: number): void; remove(): void }
/** Надеть броню на персонажа (arms — только руки, для вида от первого лица). Персонаж должен стоять в позе привязки или в любой другой: детали ставятся по осям костей */
export function wearPower(root: THREE.Object3D, kind: SuitKind, bindInv: (bone: string) => THREE.Matrix4 | null, arms = false): PowerShell {
  const hull = armorMat(), glow = new THREE.MeshStandardMaterial({ color: '#1a0d05', emissive: '#ffb347', emissiveIntensity: 2.6 }), cell = new THREE.MeshStandardMaterial({ color: '#06202c', emissive: '#5fd6ff', emissiveIntensity: 2.2 }), made: THREE.Mesh[] = [], where: [THREE.Mesh, string, 'hull' | 'glow' | 'cell'][] = [];
  for (const p of pieces(kind)) {
    if (arms && !/arm|hand/.test(p.bone)) continue;
    const b = root.getObjectByName(p.bone), inv = b && bindInv(p.bone); if (!b || !inv) continue;
    for (const [g, m, part] of [[p.hull, hull, 'hull'], [p.glow, glow, 'glow'], [p.cell, cell, 'cell']] as const) {
      if (!g) continue; const mesh = new THREE.Mesh(g, m); mesh.name = 'power'; mesh.castShadow = !arms; mesh.receiveShadow = true; if (arms) mesh.renderOrder = 10;
      // из осей модели — в оси кости по позе привязки скелета; сжатие костей (телосложение) снимаем
      mesh.matrixAutoUpdate = false; mesh.matrix.extractRotation(inv); const s = b.scale; mesh.matrix.premultiply(new THREE.Matrix4().makeScale(1 / s.x, 1 / s.y, 1 / s.z));
      if (arms && /lowerarm/.test(p.bone)) mesh.matrix.premultiply(new THREE.Matrix4().makeScale(0.74, 1, 0.74));   // от первого лица наруч у самой камеры закрывал полэкрана: тоньше поперёк кости
      b.add(mesh); made.push(mesh); where.push([mesh, p.bone, part]);
    }
  }
  let now = 0;
  return {
    lod(d) { const l = arms ? 0 : bodyLevel(d, now); if (l === now) return; now = l; const ps = pieces(kind, l); for (const [m, bone, part] of where) { const g = ps.find(p => p.bone === bone)?.[part]; if (g) m.geometry = g; } },
    light(on, visor) { if (visor) glow.emissive.set(visor); glow.emissiveIntensity = on ? 2.6 : 0.05; cell.emissiveIntensity = on ? 2.2 : 0.05; },
    remove() { for (const m of made) m.removeFromParent(); hull.dispose(); glow.dispose(); cell.dispose(); },
  };
}
