// Цветокоррекция мира — одна общая кривая (STYLE.md §4): днём тёплые света и чуть оливковые тени, ночью синие тени и тёплые лампы,
// в убежищах почти нейтрально, с лёгким холодом в тенях. Выгорание пустоши — насыщенность чуть ниже, чем у красок.
// Значения читает постобработка (postfx.ts) каждый кадр; здесь — только числа, без рендера.
import * as THREE from 'three';

export interface Grade { /** множитель цвета светов и теней (после тонмаппинга, линейный цвет) */ hi: THREE.Color; lo: THREE.Color; /** 1 — как есть, 0 — серое */ sat: number; /** S-кривая в гамме, 0–0,3 */ contrast: number; /** затемнение краёв, 0,2 по STYLE */ vignette: number }

const DAY = { hi: new THREE.Color(1.09, 1.01, 0.86), lo: new THREE.Color(0.95, 0.96, 0.91), sat: 0.9, contrast: 0.16 };   // выгоревшая пустошь: тёплые света, глубокие оливково-землистые тени
const NIGHT = { hi: new THREE.Color(1.06, 0.98, 0.88), lo: new THREE.Color(0.88, 0.95, 1.1), sat: 0.9, contrast: 0.1 };
const INSIDE = { hi: new THREE.Color(1.03, 1.0, 0.95), lo: new THREE.Color(0.97, 0.99, 1.03), sat: 0.94, contrast: 0.1 };

const out: Grade = { hi: new THREE.Color(), lo: new THREE.Color(), sat: 1, contrast: 0, vignette: 0.2 };
/** Кривая на сейчас: outdoors — под небом, night — 0 днём … 1 ночью (SKY.night) */
export function gradeNow(outdoors: boolean, night: number): Grade {
  if (!outdoors) { out.hi.copy(INSIDE.hi); out.lo.copy(INSIDE.lo); out.sat = INSIDE.sat; out.contrast = INSIDE.contrast; return out; }
  const n = THREE.MathUtils.clamp(night, 0, 1);
  out.hi.lerpColors(DAY.hi, NIGHT.hi, n); out.lo.lerpColors(DAY.lo, NIGHT.lo, n);
  out.sat = DAY.sat + (NIGHT.sat - DAY.sat) * n; out.contrast = DAY.contrast + (NIGHT.contrast - DAY.contrast) * n;
  return out;
}
