// Библиотека материалов стиля (см. docs/STYLE.md). Здесь — ночные огни, видные через всю долину.
// Туман растворяет и светящееся: emissive за пределом тумана становится цветом неба, и ночью ориентиры
// (Шпиль «Прогресса», колесо, кольцо «Космоса») стояли тёмными силуэтами (#052). Огни дальнего плана рисуются
// поверх отдельным слоем: без тумана, складываются со светом, днём гаснут сами — уровень задаёт небо (Sky.tsx).
import * as THREE from 'three';

const GLOWS: { m: THREE.MeshBasicMaterial; base: number }[] = [];
let level = 0;

/** Свечение дальнего плана: цвет — из палитры, base — яркость в полную ночь */
export function farGlow(color: string, base = 0.8): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  GLOWS.push({ m, base }); return m;
}
/** 0 — день, 1 — ночь; зовётся небом раз в кадр */
export function setFarGlow(night: number) {
  if (Math.abs(night - level) < 0.002) return; level = night;
  for (const g of GLOWS) g.m.opacity = g.base * level;
}
export const farGlowLevel = () => level;

/** Мелкий мусор (Litter.tsx): то, у чего своей текстуры нет. Цвет каждой штуки — в цвете вершин (газета желтее, бутылка зелёная или бурая),
 *  материалов два — матовый (бумага, резина, кирпич) и блестящий (жесть, стекло): так на квадрат земли меньше вызовов отрисовки */
export const LITTER = {
  matte: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.94, side: THREE.DoubleSide }),
  shiny: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.4, metalness: 0.35 }),
};
export const LITTER_COL = {
  paper: ['#cfc6a8', '#b9ae8c', '#d8d2c0', '#a89c7a', '#c4b48e'],
  glass: ['#2f4a26', '#3d5a2c', '#4a2c14', '#5a3a1a', '#6a7060'],
  rubber: ['#1c1b19', '#232120', '#2a2724'],
  tin: ['#7a3a22', '#8a7a62', '#5a5f58', '#7a2a20', '#4a5a3a', '#9a8a6a'],
  brick: ['#7a3826', '#8a4630', '#6a3020', '#94553a', '#5e2a1c'],
};

/** Стандартный материал библиотеки стиля (цвета передавать из PAL) */
export const stdMat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
export const basicMat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial(o);
