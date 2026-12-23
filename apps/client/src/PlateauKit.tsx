// Общие кирпичики города «Прогресс»: материалы, сборщик мешей с UV в метрах, сид-генератор. Пользуются Plateau.tsx и PlateauLife.tsx
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { adaptSegments, bySize, trimFar } from './geoDetail';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATEAU_X0 } from '@db/shared';
import { pbr } from './pbr';
import { PAL } from './style/palette';
import { WC_WHERE, whereOf } from './wcWhere';
import { wasteGround } from './wasteGround';

export const W = (x: number) => PLATEAU_X0 + x;
export const noRay = () => {};
// ——— материалы ———
export const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
export const neon = (c: string, k = 2.4) => std({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 });
const fade = (c: string) => '#' + new THREE.Color(c).lerp(new THREE.Color(PAL.cream), 0.55).getHexString();
/** к белому на долю k: множитель фактуры, а не цвет мира (чисто белого в мире нет, STYLE §2) */
const pale = (c: string, k: number) => '#' + new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), k).getHexString();
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
/** Текстура, нарисованная кодом (своя, без файлов): квадрат meters × meters, UV у Kit — в метрах */
function drawTex(meters: number, px: number, draw: (g: CanvasRenderingContext2D, n: number, r: () => number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d')!; let s = 7 + px;
  draw(g, px, () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / meters, 1 / meters); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Газон: политый, сочно-зелёный — такого внизу в долине нет. Мазки травинок двух тонов */
const turf = (meters: number, base: string, hi: string, lo: string, blobs = 0) => drawTex(meters, 256, (g, n, r) => {
  g.fillStyle = base; g.fillRect(0, 0, n, n);
  for (let k = 0; k < 4200; k++) { g.strokeStyle = r() < 0.5 ? hi : lo; g.globalAlpha = 0.35 + r() * 0.4; g.lineWidth = 1; const x = r() * n, y = r() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4); g.stroke(); }
  for (let k = 0; k < blobs; k++) { g.globalAlpha = 0.8; g.fillStyle = r() < 0.5 ? PAL.coral : PAL.mustard; g.beginPath(); g.arc(r() * n, r() * n, 1.5 + r() * 2.5, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
});
/** Картина на мольберте художника Выставки (zf_painter): плакат-пейзаж 50-х своей кистью — тёплое небо, солнце с лучами, Шпиль с золотым
 *  шаром, партер и фонтан. Правая треть не дописана: карандашный набросок по грунту. Рисуется кодом (CC0, без файлов), UV картины 0..1 */
function paintingTex(): THREE.CanvasTexture {
  const W0 = 384, H0 = 424, c = document.createElement('canvas'); c.width = W0; c.height = H0; const g = c.getContext('2d')!; let s = 2077;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const hex = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
  g.fillStyle = PAL.cream; g.fillRect(0, 0, W0, H0);   // грунт холста
  const paintW = W0 * 0.72, hz = H0 * 0.58;
  g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(paintW, 0); for (let y = 0; y <= H0; y += 8) g.lineTo(paintW + Math.sin(y * 0.09) * 10 + (r() - 0.5) * 10, y); g.lineTo(0, H0); g.closePath(); g.clip();
  const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, hex(PAL.teal, PAL.navy, 0.25)); sky.addColorStop(0.6, hex(PAL.teal, PAL.cream, 0.55)); sky.addColorStop(1, hex(PAL.mustard, PAL.cream, 0.55));
  g.fillStyle = sky; g.fillRect(0, 0, W0, hz);
  const sx = W0 * 0.22, sy = hz * 0.42;   // солнце и лучи-веер, как на плакатах Выставки
  g.globalAlpha = 0.22; g.fillStyle = hex(PAL.mustard, PAL.cream, 0.4);
  for (let k = 0; k < 14; k++) { const a = -Math.PI + k * Math.PI / 13; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a - 0.05) * 400, sy + Math.sin(a - 0.05) * 400); g.lineTo(sx + Math.cos(a + 0.05) * 400, sy + Math.sin(a + 0.05) * 400); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = hex(PAL.mustard, PAL.coral, 0.25); g.beginPath(); g.arc(sx, sy, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = hex(PAL.cream, PAL.mustard, 0.15); for (const [cx, cy, w] of [[W0 * 0.5, hz * 0.2, 70], [W0 * 0.12, hz * 0.75, 50]]) for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(cx + (k - 2) * w * 0.28, cy + Math.abs(k - 2) * 4, w * 0.3, w * 0.16, 0, 0, Math.PI * 2); g.fill(); }
  // дальние холмы плато и Шпиль: игла с золотым шаром
  g.fillStyle = hex(PAL.sand, PAL.teal, 0.35); g.beginPath(); g.moveTo(0, hz); for (let x = 0; x <= W0; x += 16) g.lineTo(x, hz - 18 - Math.sin(x * 0.03) * 10 - r() * 4); g.lineTo(W0, hz); g.fill();
  const tx = W0 * 0.48; g.fillStyle = hex(PAL.cream, PAL.steel, 0.25); g.beginPath(); g.moveTo(tx - 16, hz); g.lineTo(tx - 4, hz * 0.14); g.lineTo(tx + 4, hz * 0.14); g.lineTo(tx + 16, hz); g.fill();
  g.fillStyle = hex(PAL.steel, PAL.navy, 0.3); g.fillRect(tx - 1, hz * 0.2, 2, hz * 0.78);
  g.fillStyle = PAL.vaultYellow; g.beginPath(); g.arc(tx, hz * 0.12, 11, 0, Math.PI * 2); g.fill();
  g.strokeStyle = PAL.vaultYellow; g.lineWidth = 2; g.beginPath(); g.ellipse(tx, hz * 0.12, 20, 6, -0.3, 0, Math.PI * 2); g.stroke();
  // павильоны по сторонам: белые колоннады под коралловой кровлей
  for (const [px, pw] of [[W0 * 0.08, 70], [W0 * 0.6, 60]]) { g.fillStyle = pale(PAL.cream, 0.3); g.fillRect(px, hz - 46, pw, 46); g.fillStyle = PAL.coral; g.fillRect(px - 4, hz - 52, pw + 8, 8);
    g.fillStyle = hex(PAL.teal, PAL.navy, 0.3); for (let k = 0; k < 5; k++) g.fillRect(px + 6 + k * (pw - 12) / 4.5, hz - 40, 4, 40); }
  // земля: газон партера в перспективу, дорожка к Шпилю, фонтан
  const gr = g.createLinearGradient(0, hz, 0, H0); gr.addColorStop(0, hex(PAL.lawn, PAL.cream, 0.25)); gr.addColorStop(1, PAL.lawn); g.fillStyle = gr; g.fillRect(0, hz, W0, H0 - hz);
  g.fillStyle = hex(PAL.cream, PAL.sand, 0.35); g.beginPath(); g.moveTo(tx - 10, hz); g.lineTo(tx + 10, hz); g.lineTo(tx + 120, H0); g.lineTo(tx - 120, H0); g.fill();
  g.fillStyle = hex(PAL.teal, PAL.cream, 0.3); g.beginPath(); g.ellipse(tx, hz + 70, 60, 14, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = pale(PAL.cream, 0.5); g.lineWidth = 3; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(tx + k * 6, hz + 68); g.quadraticCurveTo(tx + k * 14, hz + 20, tx + k * 24, hz + 66); g.stroke(); }
  for (let k = 0; k < 40; k++) { g.fillStyle = r() < 0.5 ? PAL.coral : PAL.mustard; g.beginPath(); g.arc(r() * W0, hz + 30 + r() * (H0 - hz - 30), 2 + r() * 2, 0, Math.PI * 2); g.fill(); }   // клумбы
  // мазки кисти поверх: картина маслом, а не плакат из типографии
  const px = g.getImageData(0, 0, W0, H0).data;
  for (let k = 0; k < 2600; k++) { const x = r() * W0, y = r() * H0, o = ((y | 0) * W0 + (x | 0)) * 4; g.strokeStyle = `rgb(${px[o]},${px[o + 1]},${px[o + 2]})`; g.globalAlpha = 0.5; g.lineWidth = 2 + r() * 3;
    g.beginPath(); g.moveTo(x, y); const a = y < hz ? (r() - 0.5) * 0.5 : (r() - 0.5) * 1.4; g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke(); }
  g.restore(); g.globalAlpha = 1;
  // недописанная треть: карандаш по грунту — продолжение павильона и линия горизонта
  g.strokeStyle = hex(PAL.steel, PAL.rustDark, 0.4); g.lineWidth = 1; g.globalAlpha = 0.6;
  for (const [x0, y0, x1, y1] of [[paintW - 10, hz, W0 - 12, hz - 6], [W0 * 0.78, hz - 46, W0 * 0.95, hz - 46], [W0 * 0.78, hz - 46, W0 * 0.78, hz], [W0 * 0.95, hz - 46, W0 * 0.95, hz], [paintW, H0, W0 - 20, hz + 20]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const LAWN = PAL.lawn, HEDGE = PAL.hedge, LEAF = PAL.leafDark;   // зелень города (STYLE.md §2): сочнее выгоревшей травы долины
/** Крашеная штукатурка: Poly Haven white_stucco_02 (CC0) под цвет эмали. Гладкий цвет без фактуры на стенде читался картоном,
 *  трещины бетона — песчаником (слово владельца 19.12.2026: «текстурки недоделанные») */
const stucco = (c: string, tile = 3) => pbr('white_stucco_02', tile, { color: pale(c, 0.2), rough: 0.95, soft: 0.35 });   // зерно приглушено: крупная «наждачка» читалась пробкой
/** Светлый материал из тёмной фактуры: цвет выше единицы осветляет картинку (гранит Poly Haven почти чёрный) */
const lit = (name: string, tile: number, k: [number, number, number]) => { const m = pbr(name, tile).clone(); m.color.setRGB(...k); return m; };
/** Брезент под цвет: свой набор tarp_canvas, развёртка в метрах из координат (полотнища кладут коробками и своей геометрией) */
const canvas = (c: string) => { const m = pbr('tarp_canvas', 1.6, { color: pale(c, 0.12), proj: true }); m.side = THREE.DoubleSide; return m; };
export function makeMats() {
  return {
    concrete: pbr('cracked_concrete_wall', 3, { color: '#dcd3bc', soft: 0.4 }),
    // облицовка Арки и её цоколь — тёсаный песчаник крупными блоками (Poly Haven sandstone_blocks_08, CC0): плоская штукатурка
    // на устоях в 30 м читалась картоном. Цоколь — тот же камень, темнее, как гранит в тени
    ashlar: pbr('sandstone_blocks_08', 2.6, { color: pale(PAL.cream, 0.55), soft: 0.75, rough: 0.9 }), plinth: pbr('sandstone_blocks_08', 1.8, { color: mix(PAL.concrete, PAL.concreteDark, 0.3), rough: 0.85 }),
    painting: std({ map: paintingTex(), roughness: 0.8 }), cream: std({ color: '#e8dfc8', roughness: 0.8 }),
    // «белое» Выставки — светлая штукатурка в зерне, а не голый белый цвет (на стенде павильоны читались картоном)
    white: stucco(mix(PAL.cream, '#f4eee0', 0.55), 3),
    // мощение города — терраццо (CC0): тёплая крошка, швы плит; площади перед фасадами — светлый гранит крупными плитами
    paving: pbr('terrazzo_tiles', 2.4, { color: pale(PAL.cream, 0.4), rough: 0.9 }),
    // крашеная штукатурка домов и лавок: гладкая, выгоревшая эмаль (на трещинах бетона дома читались пробкой и песчаником)
    paintCream: stucco(mix(PAL.cream, '#f4eee0', 0.3)), paintTeal: stucco(fade(PAL.teal)), paintCoral: stucco(fade(PAL.coral)),
    paintMint: stucco(mix(fade(PAL.teal), PAL.cream, 0.4)), paintMustard: pbr('yellow_plaster', 3, { color: pale(PAL.cream, 0.3), rough: 0.95 }),
    plaza: lit('herringbone_brick', 2.2, [1.9, 1.62, 1.45]),   // гранит Poly Haven на 300 м площади шёл пятнами, как грязный бетон
    // цоколи, трубы и садовые стенки — красный кирпич; скаты — глиняная черепица; дворовые дорожки — кирпич ёлочкой (всё CC0 Poly Haven)
    brick: pbr('large_red_bricks', 1.8, { color: pale(PAL.cream, 0.5) }), roofTile: pbr('clay_roof_tiles_02', 1.6, { color: pale(PAL.cream, 0.4) }),
    path: lit('herringbone_brick', 1.4, [1.5, 1.35, 1.25]),
    // свод зала автоматов — крашеный профлист (CC0 painted_metal_shutter) мятной эмали: на штукатурке огромный свод читался скалой
    vaultMint: pbr('painted_metal_shutter', 1.6, { color: pale(mix(fade(PAL.teal), PAL.cream, 0.35), 0.25), metal: 0.3 }),
    lawn: std({ map: turf(3, LAWN, mix(LAWN, PAL.mustard, 0.3), mix(LAWN, LEAF, 0.4)), roughness: 0.95 }),
    flowers: std({ map: turf(1.5, mix(LAWN, LEAF, 0.2), LAWN, LEAF, 260), roughness: 0.9 }),
    hedge: std({ map: turf(1.2, HEDGE, mix(HEDGE, LAWN, 0.6), LEAF), roughness: 0.95 }), road: pbr('asphalt_02', 4), sand: pbr('sand_01', 7, { color: '#c9b48e' }),
    waste: wasteGround() /* плато снаружи стены: песок, грунт и улица одним шейдером (wasteGround.ts) */,
    dirt: pbr('dry_ground_rocks', 6, { color: '#a08a6c' }), rock: pbr('dry_ground_rocks', 10, { color: '#9a7f62' }),
    steel: std({ color: '#a7b0bb', metalness: 0.75, roughness: 0.32 }) /* нержавейка города гладкая: рифлёный лист был на столбах, рельсах и турникетах */, dark: std({ color: '#1d2430', metalness: 0.7, roughness: 0.45 }), black: std({ color: '#0b0c0e', roughness: 0.9 }),
    gold: std({ color: mix(PAL.mustard, PAL.rust, 0.22), metalness: 1, roughness: 0.3, envMapIntensity: 2.2, emissive: PAL.rustDark, emissiveIntensity: 0.25 }),
    glass: std({ color: '#6fc3e0', transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false }),
    water: std({ color: '#2b7d9c', transparent: true, opacity: 0.82, roughness: 0.06, metalness: 0.2 }),
    // эмаль Выставки матовая (STYLE §3: шероховатость мира 0,7–1,0): при 0,5–0,6 тумбы, будки и вывески блестели пластмассой
    red: std({ color: '#b5382b', roughness: 0.78 }), blue: std({ color: '#2f5f90', roughness: 0.75, metalness: 0.15 }), teal: std({ color: '#2f8f88', roughness: 0.75 }),
    mint: std({ color: '#9ad4bd', roughness: 0.8 }), pink: std({ color: '#e08aa4', roughness: 0.8 }), sky: std({ color: '#86b8d8', roughness: 0.8 }), mustard: std({ color: '#d9a62c', roughness: 0.78 }),
    rust: pbr('rusty_metal_02', 2, { color: '#b08070', metal: 0.5 }), iron: pbr('rusty_corrugated_iron', 2, { color: '#a89584', metal: 0.4 }), planks: pbr('weathered_planks', 1.6),
    shutter: pbr('painted_metal_shutter', 2, { color: '#9fb0b8', metal: 0.4 }), canvasR: canvas(mix(PAL.coral, PAL.rust, 0.25)), canvasG: canvas(mix(PAL.grass, PAL.hedge, 0.3)),   // брезент с нитью и грязью: голый цвет на тентах и палатках читался пластмассой
    // штукатурка домов Сто первого: выгоревшая эмаль поверх бетона (палитра, разбавленная кремом); узор трещин смягчён (soft),
    // иначе город завтрашнего дня на кадрах стенда читался скалой из песчаника
    stucCream: pbr('cracked_concrete_wall', 3, { color: PAL.cream, soft: 0.4 }), stucSand: pbr('cracked_concrete_wall', 3, { color: PAL.sand, soft: 0.4 }),
    stucTeal: pbr('cracked_concrete_wall', 3, { color: fade(PAL.teal), soft: 0.4 }), stucCoral: pbr('cracked_concrete_wall', 3, { color: fade(PAL.coral), soft: 0.4 }), stucMustard: pbr('cracked_concrete_wall', 3, { color: fade(PAL.mustard), soft: 0.4 }),
    // окна по ночам (NightGlow в PlateauLife): днём — тёмное стекло, к ночи загораются. Квартал — ровный тёплый свет ламп, Сто первый —
    // жёлтый от керосинок и голых лампочек; владелец 19.12.2026: «чтобы там чувствовалась жизнь»
    winHall: std({ color: '#1d2430', emissive: PAL.lampBulb, emissiveIntensity: 0, roughness: 0.35 }) /* высокие окна залов: светят вполсилы, иначе стена ночью — белые плиты */,
    winLit: std({ color: '#1d2430', emissive: mix(PAL.cream, PAL.mustard, 0.35), emissiveIntensity: 0, roughness: 0.35 }), winSlum: std({ color: '#1d2430', emissive: mix(PAL.mustard, PAL.coral, 0.3), emissiveIntensity: 0, roughness: 0.6 }),
    cyan: neon('#38e8ff'), pinkN: neon('#ff4fa8'), goldN: neon('#ffc23d'), redN: neon('#ff3b30', 2.8), greenN: neon('#3dff8a'), lampN: neon('#fff1cf', 2), pit: std({ color: '#3a2e24', roughness: 1 }),
  };
}
export type Mats = ReturnType<typeof makeMats>; export type MK = keyof Mats;
let mats: Mats | null = null; export const MT = () => mats ??= makeMats();
const SHADOWLESS = new Set<MK>(['glass', 'water', 'cyan', 'pinkN', 'goldN', 'redN', 'greenN', 'lampN', 'sand', 'waste', 'road', 'paving', 'plaza', 'path', 'dirt', 'pit', 'lawn', 'flowers']);

/** Сборщик: сотни деталей → один меш на материал. UV — в метрах (текстура не тянется). Координаты — мировые */
export class Kit {
  parts = new Map<MK, THREE.BufferGeometry[]>();
  /** коробка или плоскость без наклона: её рамка совпадает с гранями (для проверки мерцания в tools/world-check) */
  private boxy = new Map<MK, number[]>();
  private where = new Map<MK, string[]>();
  /** Рамка сжатия: детали чертежа (мировые x, z вокруг центра cx, cz) уменьшаются в s раз к центру, высоты — от земли.
   *  UV тоже умножаются на s: кирпич и штукатурка остаются своего размера, а не мельчают вместе со зданием */
  private sc: { cx: number; cz: number; s: number } | null = null;
  /** Нарисовать чертёж в масштабе s вокруг (cx, cz) — мировые координаты. Вложенные рамки не складываются */
  scaled(cx: number, cz: number, s: number, draw: () => void) { const prev = this.sc; this.sc = s === 1 ? null : { cx, cz, s }; try { draw(); } finally { this.sc = prev; } return this; }
  /** Точка чертежа → мир (для света и подвижных частей, которые рисуются не китом) */
  static at(cx: number, cz: number, s: number, x: number, y: number, z: number): [number, number, number] { return [cx + (x - cx) * s, y * s, cz + (z - cz) * s]; }
  add(m: MK, g: THREE.BufferGeometry, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0]) {
    if (WC_WHERE()) { if (!this.where.has(m)) this.where.set(m, []); this.where.get(m)!.push(whereOf(new Error().stack)); }
    if (!this.boxy.has(m)) this.boxy.set(m, []); this.boxy.get(m)!.push((g.type === 'BoxGeometry' || g.type === 'PlaneGeometry') && rot.every(r => Math.abs(Math.sin(r * 2)) < 1e-6) ? 1 : 0);
    g = adaptSegments(g);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    if (this.sc) { const { cx, cz, s } = this.sc; g.applyMatrix4(new THREE.Matrix4().makeTranslation(-cx, 0, -cz).premultiply(new THREE.Matrix4().makeScale(s, s, s)).premultiply(new THREE.Matrix4().makeTranslation(cx, 0, cz)));
      const t = g.attributes.uv; if (t) for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * s, t.getY(i) * s); }
    const ng = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(a)) ng.deleteAttribute(a);
    if (!this.parts.has(m)) this.parts.set(m, []); this.parts.get(m)!.push(ng); return this;
  }
  box(m: MK, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, _uv = 0) {
    const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.normal, p = g.attributes.position, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z; t.setXY(i, ax > 0.5 ? Z : X, ay > 0.5 ? Z : Y); }   // UV в метрах, плитку задаёт материал (pbr tile)
    return this.add(m, g, x, y, z, [0, ry, 0]);
  }
  /** Плоскость земли (в метрах UV) */
  ground(m: MK, x0: number, z0: number, x1: number, z1: number, y = 0) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1); g.rotateX(-Math.PI / 2); const p = g.attributes.position, t = g.attributes.uv;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (let i = 0; i < p.count; i++) t.setXY(i, (p.getX(i) + cx) / 1, (p.getZ(i) + cz) / 1);
    return this.add(m, g, cx, y, cz);
  }
  cyl(m: MK, x: number, y: number, z: number, r: number, h: number, r2 = r, seg = 16, rot?: [number, number, number], open = false) {
    const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, open), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * Math.PI * 2 * Math.max(r, r2), t.getY(i) * h);
    return this.add(m, g, x, y, z, rot);
  }
  sphere(m: MK, x: number, y: number, z: number, r: number, half = false) {
    const g = new THREE.SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * r * 3, t.getY(i) * r * 1.5);
    return this.add(m, g, x, y, z);
  }
  torus(m: MK, x: number, y: number, z: number, R: number, r: number, rot: [number, number, number] = [0, 0, 0], arc = Math.PI * 2) { return this.add(m, new THREE.TorusGeometry(R, r, 8, Math.max(24, Math.round(R * 6)), arc), x, y, z, rot); }
  meshes() {
    const M = MT();
    return [...this.parts].map(([k, raw]) => {
      const order = bySize(raw), gs = order.map(i => raw[i]), boxy = this.boxy.get(k), where = this.where.get(k);
      // рамки и начала кусков — для проверки мира (tools/world-check): слитый меш в полгорода иначе проверить нельзя
      const pieces = new Float32Array(gs.length * 6), starts = new Int32Array(gs.length); let v = 0;
      gs.forEach((g, i) => { g.computeBoundingBox(); const b = g.boundingBox!; pieces.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6); starts[i] = v; v += g.attributes.position.count; });
      const m = new THREE.Mesh(mergeGeometries(gs), M[k]); m.castShadow = !SHADOWLESS.has(k); m.receiveShadow = true; m.raycast = noRay; m.userData.pieces = pieces; m.userData.starts = starts; m.userData.boxy = Uint8Array.from(boxy ? order.map(i => +boxy[i]) : []); if (where) m.userData.where = order.map(i => where[i]); trimFar(m, gs); return m;
    });
  }
}
export function Built({ make }: { make: (k: Kit) => void }) {
  const ms = useMemo(() => { const k = new Kit(); make(k); return k.meshes(); }, [make]);
  useEffect(() => () => ms.forEach(m => m.geometry.dispose()), [ms]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
/** Полотнище: w вдоль x, d вдоль z, в середине провисает на sag м (меньше нуля — вздуто), кромки чуть волной. Лежит в y = 0 */
export function clothGeo(w: number, d: number, sag: number, seed = 0) {
  const g = new THREE.BufferGeometry().copy(new THREE.PlaneGeometry(w, d, 6, 4).rotateX(-Math.PI / 2) as THREE.BufferGeometry), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getZ(i) / d * 2; p.setY(i, -sag * (1 - u * u) * (1 - v * v * 0.55) + Math.sin(u * 5 + v * 3 + seed) * 0.012); }
  g.computeVertexNormals(); return g;
}
/** Узел с пожитками: мешок из тряпки — приплюснутый, в складках, сверху завязан */
export function bundleGeo(r: number, seed: number) {
  const g = new THREE.BufferGeometry().copy(new THREE.SphereGeometry(r, 14, 10) as THREE.BufferGeometry), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y / r, k = 1 + Math.sin(a * 5 + seed) * 0.07 * (0.4 + Math.max(0, t)) + Math.sin(a * 2 + seed * 2) * 0.09, neck = t > 0.75 ? 0.75 : 1;
    p.setXYZ(i, x * k * 1.12 * neck, (t < -0.55 ? -0.55 : t > 0.75 ? 0.62 + (t - 0.75) * 1.5 : t * 0.83) * r, z * k * neck); }
  g.computeVertexNormals(); return g;
}
export const rnd = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

