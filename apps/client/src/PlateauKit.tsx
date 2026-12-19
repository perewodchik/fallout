// Общие кирпичики города «Прогресс»: материалы, сборщик мешей с UV в метрах, сид-генератор. Пользуются Plateau.tsx и PlateauLife.tsx
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { adaptSegments } from './geoDetail';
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
const LAWN = PAL.lawn, HEDGE = PAL.hedge, LEAF = PAL.leafDark;   // зелень города (STYLE.md §2): сочнее выгоревшей травы долины
/** Крашеная штукатурка: Poly Haven white_stucco_02 (CC0) под цвет эмали. Гладкий цвет без фактуры на стенде читался картоном,
 *  трещины бетона — песчаником (слово владельца 19.12.2026: «текстурки недоделанные») */
const stucco = (c: string, tile = 3) => pbr('white_stucco_02', tile, { color: pale(c, 0.2), rough: 0.95, soft: 0.35 });   // зерно приглушено: крупная «наждачка» читалась пробкой
/** Светлый материал из тёмной фактуры: цвет выше единицы осветляет картинку (гранит Poly Haven почти чёрный) */
const lit = (name: string, tile: number, k: [number, number, number]) => { const m = pbr(name, tile).clone(); m.color.setRGB(...k); return m; };
export function makeMats() {
  return {
    concrete: pbr('cracked_concrete_wall', 3, { color: '#dcd3bc', soft: 0.4 }), cream: std({ color: '#e8dfc8', roughness: 0.72 }),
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
    hedge: std({ map: turf(1.2, HEDGE, mix(HEDGE, LAWN, 0.6), LEAF), roughness: 0.95 }), road: pbr('road_damaged', 8, { color: '#a49c8c' }), sand: pbr('sand_01', 7, { color: '#c9b48e' }),
    waste: wasteGround() /* плато снаружи стены: песок, грунт и улица одним шейдером (wasteGround.ts) */,
    dirt: pbr('dry_ground_rocks', 6, { color: '#a08a6c' }), rock: pbr('dry_ground_rocks', 10, { color: '#9a7f62' }),
    steel: std({ color: '#a7b0bb', metalness: 0.75, roughness: 0.32 }) /* нержавейка города гладкая: рифлёный лист был на столбах, рельсах и турникетах */, dark: std({ color: '#1d2430', metalness: 0.7, roughness: 0.45 }), black: std({ color: '#0b0c0e', roughness: 0.9 }),
    gold: std({ color: '#e0b040', metalness: 0.82, roughness: 0.28, emissive: '#5a3a06', emissiveIntensity: 0.3 }),
    glass: std({ color: '#6fc3e0', transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false }),
    water: std({ color: '#2b7d9c', transparent: true, opacity: 0.82, roughness: 0.06, metalness: 0.2 }),
    red: std({ color: '#b5382b', roughness: 0.55 }), blue: std({ color: '#2f5f90', roughness: 0.5, metalness: 0.2 }), teal: std({ color: '#2f8f88', roughness: 0.5 }),
    mint: std({ color: '#9ad4bd', roughness: 0.6 }), pink: std({ color: '#e08aa4', roughness: 0.6 }), sky: std({ color: '#86b8d8', roughness: 0.6 }), mustard: std({ color: '#d9a62c', roughness: 0.6 }),
    rust: pbr('rusty_metal_02', 2, { color: '#b08070', metal: 0.5 }), iron: pbr('rusty_corrugated_iron', 2, { color: '#a89584', metal: 0.4 }), planks: pbr('weathered_planks', 1.6),
    shutter: pbr('painted_metal_shutter', 2, { color: '#9fb0b8', metal: 0.4 }), canvasR: std({ color: '#a8463a', roughness: 0.95, side: THREE.DoubleSide }), canvasG: std({ color: '#5d7a48', roughness: 0.95, side: THREE.DoubleSide }),
    // штукатурка домов Сто первого: выгоревшая эмаль поверх бетона (палитра, разбавленная кремом); узор трещин смягчён (soft),
    // иначе город завтрашнего дня на кадрах стенда читался скалой из песчаника
    stucCream: pbr('cracked_concrete_wall', 3, { color: PAL.cream, soft: 0.4 }), stucSand: pbr('cracked_concrete_wall', 3, { color: PAL.sand, soft: 0.4 }),
    stucTeal: pbr('cracked_concrete_wall', 3, { color: fade(PAL.teal), soft: 0.4 }), stucCoral: pbr('cracked_concrete_wall', 3, { color: fade(PAL.coral), soft: 0.4 }), stucMustard: pbr('cracked_concrete_wall', 3, { color: fade(PAL.mustard), soft: 0.4 }),
    // окна по ночам (NightGlow в PlateauLife): днём — тёмное стекло, к ночи загораются. Квартал — ровный тёплый свет ламп, Сто первый —
    // жёлтый от керосинок и голых лампочек; владелец 19.12.2026: «чтобы там чувствовалась жизнь»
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
    return [...this.parts].map(([k, gs]) => {
      // рамки и начала кусков — для проверки мира (tools/world-check): слитый меш в полгорода иначе проверить нельзя
      const pieces = new Float32Array(gs.length * 6), starts = new Int32Array(gs.length); let v = 0;
      gs.forEach((g, i) => { g.computeBoundingBox(); const b = g.boundingBox!; pieces.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6); starts[i] = v; v += g.attributes.position.count; });
      const m = new THREE.Mesh(mergeGeometries(gs), M[k]); m.castShadow = !SHADOWLESS.has(k); m.receiveShadow = true; m.raycast = noRay; m.userData.pieces = pieces; m.userData.starts = starts; m.userData.boxy = Uint8Array.from(this.boxy.get(k) ?? []); if (this.where.has(k)) m.userData.where = this.where.get(k); return m;
    });
  }
}
export function Built({ make }: { make: (k: Kit) => void }) {
  const ms = useMemo(() => { const k = new Kit(); make(k); return k.meshes(); }, [make]);
  useEffect(() => () => ms.forEach(m => m.geometry.dispose()), [ms]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
export const rnd = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

