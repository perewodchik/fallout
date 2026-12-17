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
