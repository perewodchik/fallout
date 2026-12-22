// Библиотека материалов стиля (см. docs/STYLE.md). Здесь — ночные огни, видные через всю долину.
// Туман растворяет и светящееся: emissive за пределом тумана становится цветом неба, и ночью ориентиры
// (Шпиль «Прогресса», колесо, кольцо «Космоса») стояли тёмными силуэтами (#052). Огни дальнего плана рисуются
// поверх отдельным слоем: без тумана, складываются со светом, днём гаснут сами — уровень задаёт небо (Sky.tsx).
import * as THREE from 'three';
import { PAL } from './palette';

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

// ——— бой (STYLE.md §9): трассеры, дульная вспышка, гильзы, искры, пробоины, дым ———
let tracerTexCache: THREE.CanvasTexture | null = null;
function tracerTex() {
  if (tracerTexCache) return tracerTexCache;
  // v = 0 — нос пули (горячее ядро), v = 1 — хвост (плавно сходит в ноль); по u — мягкий объёмный край
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!;
  const l = g.createLinearGradient(0, 0, 0, 128);
  l.addColorStop(0.0, 'rgba(255,252,235,0)');
  l.addColorStop(0.08, 'rgba(255,250,224,1)');
  l.addColorStop(0.24, 'rgba(255,220,145,0.92)');
  l.addColorStop(0.55, 'rgba(255,148,54,0.45)');
  l.addColorStop(1.0, 'rgba(255,110,30,0)');
  g.fillStyle = l; g.fillRect(0, 0, 64, 128);
  // радиальный спад к краям по ширине, чтобы трассер выглядел светящимся цилиндром, а не плоской лентой
  g.globalCompositeOperation = 'destination-in';
  const w = g.createLinearGradient(0, 0, 64, 0);
  w.addColorStop(0, 'rgba(255,255,255,0)'); w.addColorStop(0.28, 'rgba(255,255,255,0.85)');
  w.addColorStop(0.5, 'rgba(255,255,255,1)'); w.addColorStop(0.72, 'rgba(255,255,255,0.85)'); w.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = w; g.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return tracerTexCache = t;
}

let flameTexCache: THREE.CanvasTexture | null = null;
function flameTex() {
  if (flameTexCache) return flameTexCache;
  // пламенный лепесток вдоль оси ствола: горячее ядро у дула и рваные языки вперёд
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d')!;
  const r = g.createRadialGradient(22, 64, 2, 56, 64, 62);
  r.addColorStop(0, 'rgba(255,255,240,1)');
  r.addColorStop(0.22, 'rgba(255,228,140,0.95)');
  r.addColorStop(0.52, 'rgba(255,136,42,0.55)');
  r.addColorStop(1, 'rgba(255,80,18,0)');
  g.fillStyle = r;
  g.beginPath(); g.moveTo(4, 64); g.quadraticCurveTo(26, 20, 74, 34); g.quadraticCurveTo(104, 48, 126, 64);
  g.quadraticCurveTo(104, 80, 74, 94); g.quadraticCurveTo(26, 108, 4, 64); g.closePath(); g.fill();
  // яркий боковой язычок-искра (характерная форма пороховых газов из ствола)
  const r2 = g.createRadialGradient(26, 64, 1, 26, 64, 34);
  r2.addColorStop(0, 'rgba(255,255,248,1)'); r2.addColorStop(0.45, 'rgba(255,210,110,0.7)'); r2.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = r2; g.beginPath(); g.ellipse(26, 64, 18, 42, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return flameTexCache = t;
}

let holeTexCache: THREE.CanvasTexture | null = null;
function holeTex() {
  if (holeTexCache) return holeTexCache;
  // пробоина от пули: чёрный кратер, тёмная гарь вокруг и светлый ободок скола бетона/краски
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d')!;
  const soot = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  soot.addColorStop(0, 'rgba(14,11,8,0.95)');
  soot.addColorStop(0.32, 'rgba(22,18,14,0.82)');
  soot.addColorStop(0.55, 'rgba(58,48,38,0.38)');
  soot.addColorStop(1, 'rgba(40,34,26,0)');
  g.fillStyle = soot; g.fillRect(0, 0, 64, 64);
  // скол по краю кратера
  g.strokeStyle = 'rgba(176,162,138,0.45)'; g.lineWidth = 2.5;
  g.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, rad = 9.5 + (i % 3) * 2.2;
    const x = 32 + Math.cos(a) * rad, y = 32 + Math.sin(a) * rad;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath(); g.stroke();
  g.fillStyle = 'rgba(8,6,5,1)'; g.beginPath(); g.arc(32, 32, 7.5, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return holeTexCache = t;
}

/** Материал летящего трассера (один на слот пула — цвет и прозрачность меняются индивидуально) */
export function makeTracerMat(color: string = PAL.tracer) {
  return new THREE.MeshBasicMaterial({
    map: tracerTex(), color, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}

/** Материал тонкого дымного следа за тяжёлой пулей (винтовка/снайперка) */
export function makeSmokeTrailMat() {
  return new THREE.MeshBasicMaterial({
    map: tracerTex(), color: PAL.smokeGun, transparent: true, opacity: 0.35,
    depthWrite: false, side: THREE.DoubleSide,
  });
}

/** Материал 3D-лепестков дульной вспышки */
export function makeMuzzleMat() {
  return new THREE.MeshBasicMaterial({
    map: flameTex(), color: PAL.flash, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}

/** Материал пробоины/подпалины на стене и земле */
export function makeHoleMat() {
  return new THREE.MeshBasicMaterial({
    map: holeTex(), transparent: true, opacity: 0.92, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
}

/** Общие материалы для гильз, искр и осколков (InstancedMesh) */
let combatShared: { brass: THREE.MeshStandardMaterial; spark: THREE.MeshBasicMaterial; debris: THREE.MeshStandardMaterial } | null = null;
export function combatSharedMats() {
  return combatShared ??= {
    brass: new THREE.MeshStandardMaterial({ color: PAL.cream, metalness: 0.78, roughness: 0.32 }),
    spark: new THREE.MeshBasicMaterial({ color: PAL.tracerCore, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    debris: new THREE.MeshStandardMaterial({ color: PAL.cream, roughness: 0.85, metalness: 0.2 }),
  };
}

/** Стандартный материал библиотеки стиля (цвета передавать из PAL) */
export const stdMat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
export const basicMat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial(o);
