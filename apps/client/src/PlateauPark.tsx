// Парк Чудес и всё, что в городе «Прогресс» течёт, крутится и растёт: фонтаны с настоящей водой (рябь, струи с борта, брызги,
// шум воды), колесо обозрения на фермах с посадочной площадкой, лесенкой, кассой и кабинами, где сидят; карусель с лошадками;
// детская площадка (песочница с грибком, качели, горка); деревья трёх пород вместо шаров на палочке.
// Числа и положения кабин и лошадок по времени сервера — packages/shared/src/legends/plateauPark.ts, сервер — apps/server/src/ParkRides.ts.
// Владелец 18–19.12.2026: #083, #093, #096, #098–#101, #133–#136, #162, #164–#166. Документ: docs/locations/progress-audit/park.md
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Lods } from './Lods';
import { clusterSimplify, LodInstances } from './geoDetail';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PLATEAU, TOPIARY, FERRIS, WHEEL_FENCE, WHEEL_DECK, WHEEL_DECK_Y, WHEEL_STAIRS, WHEEL_KASSA, WHEEL_BROKEN, WHEEL_FARE, CAROUSEL, HORSES, horse, carouselTurn, wheelTurn, cabinPivot,
  PLAYGROUND, swingAt, DIRECTOR_SQ, KOMETA_PATH, KOMETA_POSTS, KOMETA_CAR, KOMETA_BANK, FLOWER_BEDS, ELECTRO, electroCar, electroMoving, DRUZHBA, PROSPECT_FOUNTAIN, JETS, TIR_DAILY_LIMIT, PARK_GAZEBO, PARK_CLOCK, DRINK_FOUNTAINS, PARK_PERGOLAS, treeKind, parkSeat, parkDark, parkClock, canLeave, type Sit, type TreeKind } from '@db/shared';
import { Kit, W, std, rnd, type MK } from './PlateauKit';
import { pbr } from './pbr';
import { PAL } from './style/palette';
import { net } from './net';
import { audioGraph } from './sfx';
import { SKY } from './Sky';
import { Inst, type P as InstP } from './Surface';

const P = PLATEAU, Pr = P.prospect, TAU = Math.PI * 2;
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const pale = (c: string, k: number) => '#' + new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), k).getHexString();
/** Время аттракционов — то же, что у сервера (ParkRides.ts): тики сервера, по которым интерполируется мир */
export const parkTime = () => parkClock(net.viewTime() / 1000, parkDark(k => net.legends.flags[k]));

/** Подсказка «E — …» сидящему: на колесе наверху — что дверь откроют внизу */
export const seatPrompt = (s: Sit) => !s[6] ? 'встать' : s[6].startsWith('h:') ? 'выйти можно после посадки' : s[6].startsWith('w:') ? (canLeave(s[6], parkTime()) || parkDark(k => net.legends.flags[k]) ? 'выйти из кабины' : 'выйти можно внизу, у площадки') : s[6].startsWith('c:') ? 'слезть с лошадки' : s[6].startsWith('e:') ? 'вылезти из машинки' : 'слезть с качелей';

// ——— фактуры, нарисованные кодом ———
function canvasTex(px: number, meters: number, draw: (g: CanvasRenderingContext2D, n: number, r: () => number) => void, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d')!, r = rnd(px * 7 + meters * 13);
  draw(g, px, r); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / meters, 1 / meters); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Рябь воды: карта нормалей из суммы волн (не цвет — освещение дробится бликами) */
function rippleNormals() {
  const n = 128, h = new Float32Array(n * n), r = rnd(31);
  const waves = Array.from({ length: 7 }, () => ({ kx: Math.round((r() - 0.5) * 10), kz: Math.round((r() - 0.5) * 10), a: 0.3 + r() * 0.7, p: r() * TAU }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const w of waves) v += w.a * Math.sin((w.kx * x + w.kz * y) / n * TAU + w.p); h[y * n + x] = v; }
  return canvasTex(n, 2.2, (g) => { const img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x], k = 0.35, l = Math.hypot(dx * k, dy * k, 1), i = (y * n + x) * 4;
      img.data[i] = (-dx * k / l * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy * k / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0); }, false);
}
/** Струя: светлые прожилки вдоль (по u), прозрачность — в альфе. vertical — прожилки вниз (водяная завеса с чаши) */
const streaks = (vertical: boolean) => canvasTex(64, 1, (g, n, r) => { g.fillStyle = 'rgb(140,140,140)'; g.fillRect(0, 0, n, n);
  for (let k = 0; k < 90; k++) { const v = 90 + r() * 165; g.fillStyle = `rgb(${v},${v},${v})`; const a = r() * n, b = r() * n, L = 4 + r() * 20; if (vertical) g.fillRect(a, b, 1 + r() * 2, L); else g.fillRect(b, a, L, 1 + r() * 2); } }, false);
/** Листва: россыпь листиков светлее и темнее (серым — множитель к зелени материала и к цвету вершин кроны) */
const leafTex = () => canvasTex(128, 1.6, (g, n, r) => { g.fillStyle = 'rgb(200,200,200)'; g.fillRect(0, 0, n, n);
  for (let k = 0; k < 900; k++) { const v = 120 + Math.floor(r() * 135); g.fillStyle = `rgb(${v},${v},${v})`; g.globalAlpha = 0.55 + r() * 0.45; g.beginPath(); g.ellipse(r() * n, r() * n, 2 + r() * 3, 1 + r() * 2, r() * 3, 0, TAU); g.fill(); } g.globalAlpha = 1; });
/** Кора: продольные борозды */
const barkTex = () => canvasTex(64, 0.8, (g, n, r) => { g.fillStyle = mix(PAL.woodDark, PAL.concreteDark, 0.3); g.fillRect(0, 0, n, n);
  for (let k = 0; k < 70; k++) { g.fillStyle = r() < 0.5 ? PAL.woodDark : mix(PAL.wood, PAL.concrete, 0.3); g.globalAlpha = 0.6; g.fillRect(r() * n, r() * n, 1 + r() * 2, 8 + r() * 30); } g.globalAlpha = 1; });
/** Полосатый тент карусели: коралл и крем клиньями (u — вокруг, 24 полосы) */
const stripeTex = () => { const t = canvasTex(256, 1, (g, n) => { for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? PAL.cream : PAL.coral; g.fillRect(i / 24 * n, 0, n / 24 + 1, n); } }); t.repeat.set(1, 1); return t; };
/** Сетка-рабица: ромбы проволоки (белое — проволока, для alphaMap) */
const chainTex = () => canvasTex(64, 0.12, (g, n) => { g.fillStyle = 'rgb(0,0,0)'; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgb(255,255,255)'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(n, n); g.moveTo(n, 0); g.lineTo(0, n); g.stroke(); }, false);
/** Задник тира: тёмно-синяя крашеная фанера, звёзды и месяц — ночь, по которой «летят» утки */
const tirBackTex = () => { const t = canvasTex(256, 1, (g, n, r) => { g.fillStyle = PAL.navy; g.fillRect(0, 0, n, n);
  g.fillStyle = PAL.cream; for (let k = 0; k < 40; k++) { const x = r() * n, y = r() * n * 0.55, a = 1 + r() * 2.5; g.globalAlpha = 0.5 + r() * 0.5; g.beginPath(); for (let j = 0; j < 10; j++) { const ang = j / 10 * TAU, rr = j % 2 ? a * 0.45 : a * 1.4; g.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); } g.fill(); }
  g.globalAlpha = 1; g.fillStyle = PAL.mustard; g.beginPath(); g.arc(n * 0.8, n * 0.16, 16, 0, TAU); g.fill(); g.fillStyle = PAL.navy; g.beginPath(); g.arc(n * 0.8 + 7, n * 0.16 - 4, 14, 0, TAU); g.fill();
  g.fillStyle = mix(PAL.navy, PAL.leafDark, 0.5); g.fillRect(0, n * 0.82, n, n * 0.18); }); t.repeat.set(1, 1); return t; };   // на плоскости с UV 0…1 — весь задник одной картинкой
/** Табличка: надпись на эмали (касса колеса, песочница) */
function label(lines: string[], bg: string, fg: string, w = 512, h = 192) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => { g.font = `${i ? 'bold 34' : 'bold 62'}px sans-serif`; g.fillText(l, w / 2, h * (lines.length === 1 ? 0.5 : i ? 0.42 + i * 0.22 : 0.3), w - 44); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Циферблат парковых часов (09:47) */
function clockFaceTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = PAL.cream; g.beginPath(); g.arc(128, 128, 122, 0, TAU); g.fill();
  g.strokeStyle = PAL.bronze; g.lineWidth = 10; g.stroke();
  g.strokeStyle = PAL.navy; g.lineWidth = 5;
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(128 + Math.sin(a) * 94, 128 - Math.cos(a) * 94); g.lineTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112); g.stroke(); }
  const hand = (a: number, l: number, w: number) => { g.lineWidth = w; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); };
  hand((9 + 47 / 60) / 12 * TAU, 62, 9); hand(47 / 60 * TAU, 90, 5);
  g.fillStyle = PAL.vaultYellow; g.beginPath(); g.arc(128, 128, 9, 0, TAU); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ——— материалы Парка (свои: общие городские в PlateauKit не трогаем) ———
function makeParkMats() {
  const ripple = rippleNormals(), jetT = streaks(false), sheetT = streaks(true), water = mix(PAL.teal, PAL.navy, 0.5);
  return {
    textures: { ripple, jetT, sheetT },
    // розовый гранит бортов (терраццо Poly Haven — та же крошка, что у гранита), гранитные плиты аллеи и площади вокруг «Дружбы»
    granite: pbr('terrazzo_tiles', 1.1, { color: pale(mix(PAL.coral, PAL.cream, 0.62), 0.25), rough: 0.45 }),
    marble: pbr('marble_01', 1.4, { color: pale(PAL.cream, 0.42), rough: 0.35 }),
    slab: pbr('concrete_panel', 2.6, { color: pale(mix(PAL.cream, PAL.concrete, 0.25), 0.3), rough: 0.85 }),
    slabDark: pbr('concrete_panel', 2.6, { color: pale(mix(PAL.coral, PAL.concrete, 0.55), 0.2), rough: 0.85 }),
    // дно чаши — голубая смальта под водой + подводная подсветка и пена
    tile: pbr('tile_ceramic', 0.45, { color: pale(mix(PAL.teal, PAL.vaultBlue, 0.35), 0.35), rough: 0.3 }),
    water: std({ color: water, transparent: true, opacity: 0.78, roughness: 0.03, metalness: 0.25, normalMap: ripple, normalScale: new THREE.Vector2(0.55, 0.55), depthWrite: false, envMapIntensity: 1.4 }),
    poolGlow: std({ color: PAL.lampPool, emissive: PAL.neonTeal, emissiveIntensity: 0.6, roughness: 0.2 }),
    foam: std({ color: pale(PAL.cream, 0.65), transparent: true, opacity: 0.52, roughness: 0.4, depthWrite: false }),
    jet: std({ color: pale(PAL.teal, 0.8), transparent: true, opacity: 0.62, roughness: 0.05, alphaMap: jetT, depthWrite: false, side: THREE.DoubleSide, emissive: pale(PAL.teal, 0.5), emissiveIntensity: 0.14 }),
    sheet: std({ color: pale(PAL.teal, 0.8), transparent: true, opacity: 0.42, roughness: 0.05, alphaMap: sheetT, depthWrite: false, side: THREE.DoubleSide }),
    leaf: std({ color: mix(PAL.hedge, PAL.lawn, 0.35), vertexColors: true, map: leafTex(), roughness: 0.92 }),   // цвет вершин — свет и тень кроны и оттенок породы
    bark: std({ map: barkTex(), roughness: 0.97 }),
    stripe: std({ map: stripeTex(), roughness: 0.8, side: THREE.DoubleSide }),
    paint: std({ color: new THREE.Color(1, 1, 1), roughness: 0.32 }),   // эмаль кабин, машинок и лошадок: цвет — у каждой копии свой (setColorAt)
    clockFace: std({ map: clockFaceTex(), roughness: 0.4, emissive: PAL.lampSoft, emissiveIntensity: 0.15 }),
    kassa: std({ map: label(['КАССА', `КОЛЕСО ОБОЗРЕНИЯ · ${WHEEL_FARE} ЖЕТОНА`], PAL.cream, PAL.coral), roughness: 0.6 }),
    sandSign: std({ map: label(['ПЕСОК ПРИВОЗНОЙ', 'просеянный · не уносить'], PAL.teal, PAL.cream), roughness: 0.6 }),
    repair: std({ map: label(['НА РЕМОНТЕ'], PAL.mustard, PAL.leafDark, 256, 96), roughness: 0.7 }),
    bronze: std({ color: PAL.bronze, metalness: 0.75, roughness: 0.42 }),
    iceSign: std({ map: label(['МОРОЖЕНОЕ', 'пломбир · 2 жетона'], PAL.cream, PAL.coral, 512, 96), roughness: 0.6 }),
    kometaSign: std({ map: label(['«КОМЕТА»', 'закрыто на ремонт с 2071 г.'], PAL.mustard, PAL.rustDark), roughness: 0.7 }),
    // огни: две гирлянды вперебежку (колесо, тир, электродром) и лампа в кабине — днём стекло, ночью горят; без тока гаснут
    chaseA: std({ color: pale(PAL.lampBulb, 0.4), emissive: PAL.lampBulb, emissiveIntensity: 0, roughness: 0.2 }),
    chaseB: std({ color: pale(PAL.lampBulb, 0.4), emissive: PAL.lampWarm, emissiveIntensity: 0, roughness: 0.2 }),
    cabLamp: std({ color: pale(PAL.lampSoft, 0.3), emissive: PAL.lampSoft, emissiveIntensity: 0, roughness: 0.3 }),
    spark: std({ color: pale(PAL.lampCold, 0.5), emissive: PAL.lampCold, emissiveIntensity: 0, roughness: 0.2 }),
    // сетка-рабица электродрома: ромбы проволоки в альфе
    net: std({ color: PAL.steel, metalness: 0.6, roughness: 0.5, alphaMap: chainTex(), alphaTest: 0.45, side: THREE.DoubleSide }),
    tirBack: std({ map: tirBackTex(), roughness: 0.75 }),
    tirSign: std({ map: label(['ТИР', `5 пулек — 1 жетон · до ${TIR_DAILY_LIMIT} игр в день`], PAL.navy, PAL.mustard), roughness: 0.6 }),
    electroSign: std({ map: label(['ЭЛЕКТРОДРОМ', 'сеанс — минута · вход свободный'], PAL.teal, PAL.cream), roughness: 0.6 }),
  };
}
type PM = ReturnType<typeof makeParkMats>; let pm: PM | null = null; const PMT = () => pm ??= makeParkMats();
type Key = MK | Exclude<keyof PM, 'textures'>;
const K = (k: Key) => k as MK;
const NO_SHADOW = new Set<string>(['water', 'jet', 'sheet', 'foam', 'poolGlow', 'slab', 'slabDark', 'tile']);
/** Слитые меши Kit со своими материалами Парка (рамки кусков для tools/world-check — как у Kit) */
function meshesOf(k: Kit) {
  const M = PMT() as unknown as Record<string, THREE.Material>, keys = [...k.parts.keys()] as string[];
  return k.meshes().map((m, i) => { const own = M[keys[i]]; if (own) { (m as THREE.Mesh).material = own; m.castShadow = !NO_SHADOW.has(keys[i]); } return m; });
}
/** Без параметров примитива — чтобы geoDetail не пересобрал искривлённую сетку заново */
const plain = (g: THREE.BufferGeometry) => new THREE.BufferGeometry().copy(g);
/** Табличка с надписью: тонкая доска и на её лице — плоскость с картинкой (UV 0…1). У Kit.box UV в метрах мира — надпись на нём
 *  растягивалась крайним столбцом пикселей и не читалась. ry — куда смотрит лицо (0 — на +z, π — на −z); both — с двух сторон */
function plaque(k: Kit, m: Key, x: number, y: number, z: number, w: number, h: number, ry = 0, both = false, back: MK = 'dark') {
  k.box(back, x, y, z, w + 0.04, h + 0.04, 0.02, ry);
  for (const f of both ? [0, Math.PI] : [0]) { const a = ry + f; k.add(K(m), new THREE.PlaneGeometry(w, h), x + Math.sin(a) * 0.013, y, z + Math.cos(a) * 0.013, [0, a, 0]); }
}
/** Тело вращения: профиль [радиус, высота], UV в метрах (по окружности и по профилю) */
function lathe(k: Kit, m: Key, x: number, z: number, prof: [number, number][], seg = 48, y = 0) {
  const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg), p = g.attributes.position, t = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const px = p.getX(i), pz = p.getZ(i), r = Math.hypot(px, pz); t.setXY(i, (Math.atan2(pz, px) + Math.PI) * Math.max(r, 0.3), p.getY(i) + r); }
  k.add(K(m), plain(g), x, y, z);
}
/** Диск на высоте y: UV — мировые метры */
function disc(k: Kit, m: Key, x: number, z: number, r: number, y: number, r0 = 0, seg = 64) {
  const g = r0 ? new THREE.RingGeometry(r0, r, seg, 1) : new THREE.CircleGeometry(r, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position, t = g.attributes.uv;
  for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) + x, p.getZ(i) + z); k.add(K(m), plain(g), x, y, z);
}
/** Стержень между двумя точками */
function rod(k: Kit, m: Key, a: [number, number, number], b: [number, number, number], r: number, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  k.add(K(m), new THREE.CylinderGeometry(r, r, L, seg), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, [e.x, e.y, e.z]);
}

// ——— фонтаны ———
/** Струя дугой с борта внутрь: трубка вдоль параболы (UV u — вдоль струи, по нему бежит рисунок) */
function jetArc(from: THREE.Vector3, to: THREE.Vector3, apex: number, r0: number, r1: number) {
  const pts = Array.from({ length: 12 }, (_, i) => { const t = i / 11; return new THREE.Vector3().lerpVectors(from, to, t).setY(from.y + (to.y - from.y) * t + apex * 4 * t * (1 - t)); });
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, r0, 6, false), p = g.attributes.position, uv = g.attributes.uv;
  // к концу струя толще и рыхлее: раздуваем трубку по длине
  const c = new THREE.CatmullRomCurve3(pts); for (let i = 0; i < p.count; i++) { const u = uv.getX(i), o = c.getPoint(u), v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).sub(o).multiplyScalar(1 + (r1 / r0 - 1) * u); p.setXYZ(i, o.x + v.x, o.y + v.y, o.z + v.z); uv.setXY(i, u * 3, uv.getY(i)); }
  return g;
}
/** Где падают струи: точки всплесков для брызг */
interface Splash { x: number; y: number; z: number; s: number }
function makeFountains(k: Kit, jets: THREE.BufferGeometry[], sheets: THREE.BufferGeometry[], splash: Splash[]) {
  // «Дружба» (#194, #195): площадь-круг гранитными кольцами ВСТЫК на y=0.06 (зазор 2 см над дорожками 0.04 — никакого мерцания!),
  // двухступенчатая мраморно-гранитная чаша, двойной каскад переливных чаш, скульптурная колонна с «Мирным Атомом и Ракетой», подводная подсветка и пена
  { const D = DRUZHBA, x = W(D.x), z = D.z, ri = D.r - D.rim;
    // непересекающиеся кольца площади вокруг фонтана на y = 0.06 (0% z-fighting)
    const rings: [number, number, Key][] = [
      [D.r - 0.05, D.r + 1.35, 'slab'],
      [D.r + 1.35, D.r + 1.6, 'slabDark'],
      [D.r + 1.6, D.r + 2.75, 'slab'],
      [D.r + 2.75, D.r + 3.0, 'slabDark'],
      [D.r + 3.0, D.square - 0.6, 'slab'],
      [D.square - 0.6, D.square, 'slabDark'],
    ];
    for (const [r0, r1, m] of rings) disc(k, m, x, z, r1, 0.06, r0, 72);
    // многоступенчатый гранитно-мраморный пьедестал и фигурный парапет чаши
    lathe(k, 'granite', x, z, [
      [D.r + 0.42, 0.06], [D.r + 0.42, 0.16], [D.r + 0.16, 0.18], [D.r + 0.16, 0.3],
      [D.r, 0.32], [D.r, D.rimH - 0.08], [D.r - 0.06, D.rimH], [ri + 0.08, D.rimH], [ri, D.rimH - 0.06], [ri, 0.06],
    ], 72);
    // верхний светлый мраморный карниз-сиденье парапета и 16 декоративных пилястр снаружи
    lathe(k, 'marble', x, z, [[D.r + 0.04, D.rimH - 0.04], [D.r + 0.04, D.rimH + 0.05], [ri - 0.02, D.rimH + 0.05], [ri - 0.02, D.rimH - 0.04]], 72);
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU, px = x + Math.cos(a) * (D.r + 0.03), pz = z + Math.sin(a) * (D.r + 0.03);
      k.box(K('marble'), px, 0.38, pz, 0.24, 0.44, 0.18, -a + Math.PI / 2); k.sphere('gold', x + Math.cos(a) * (D.r + 0.12), 0.42, z + Math.sin(a) * (D.r + 0.12), 0.045); }
    // смальтовое дно, 16 подводных прожекторов-линз и прозрачная вода
    disc(k, 'tile', x, z, ri, 0.08, 0, 72);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, rr = ri * 0.62;
      k.cyl('gold', x + Math.cos(a) * rr, 0.11, z + Math.sin(a) * rr, 0.14, 0.05, 0.16, 12);
      k.cyl(K('poolGlow'), x + Math.cos(a) * rr, 0.14, z + Math.sin(a) * rr, 0.11, 0.02, 0.11, 12); }
    disc(k, 'water', x, z, ri, D.water, 0, 72);
    // многоярусный центральный каскад: ступенчатая тумба + нижняя переливная чаша (r=3.1) + рельефная колонна + верхняя чаша (r=1.65)
    lathe(k, 'granite', x, z, [[2.6, 0.06], [2.6, 0.68], [2.25, 0.74], [2.25, 1.18], [1.75, 1.25], [1.45, 1.85], [3.05, 2.02], [3.08, 2.16], [2.94, 2.16], [1.35, 1.96]], 48);
    disc(k, 'water', x, z, 2.94, 2.1, 0, 48);
    sheets.push(new THREE.CylinderGeometry(3.09, 3.22, 2.12 - D.water, 40, 1, true).translate(x, D.water + (2.12 - D.water) / 2, z));   // водяная завеса-водопад с нижней чаши
    // рельефная мраморная колонна с латунными поясами и 6 декоративными снопами-пилонами на нижней чаше
    k.cyl(K('marble'), x, 2.0 + 1.15, z, 1.02, 2.3, 0.88, 28);
    for (const y of [2.25, 3.15, 4.05]) k.torus('gold', x, y, z, 0.96 - (y - 2.25) * 0.05, 0.055, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + TAU / 12, fx = x + Math.cos(a) * 1.95, fz = z + Math.sin(a) * 1.95;
      k.cyl(K('marble'), fx, 2.15 + 0.25, fz, 0.22, 0.5, 0.28, 10);
      k.cyl('gold', fx, 2.15 + 0.82, fz, 0.14, 0.72, 0.2, 12);
      k.cyl('gold', fx, 2.15 + 1.24, fz, 0.26, 0.18, 0.12, 12);
      k.sphere(K('poolGlow'), fx, 2.15 + 1.4, fz, 0.14);   // чаша-факел с подсветкой
    }
    // вторая (верхняя) переливная чаша-корона
    lathe(k, 'marble', x, z, [[0.86, 4.05], [1.65, 4.32], [1.68, 4.46], [1.56, 4.46], [0.76, 4.24]], 36);
    disc(k, 'water', x, z, 1.56, 4.4, 0, 36);
    sheets.push(new THREE.CylinderGeometry(1.69, 1.78, 4.42 - 2.12, 32, 1, true).translate(x, 2.12 + (4.42 - 2.12) / 2, z));
    // верхняя капитель и торжественная композиция «Мирный Атом и Ракета»
    k.cyl(K('granite'), x, 5.45, z, 0.62, 2.2, 0.46, 20);
    k.cyl('gold', x, 6.62, z, 0.76, 0.26, 0.52, 24);
    const ay = 7.35;
    k.cyl('gold', x, 6.85, z, 0.18, 0.55, 0.24, 14);
    k.sphere('gold', x, ay, z, 0.72);
    for (const a of [0, 1.05, -1.05]) k.torus('gold', x, ay, z, 1.55, 0.06, [Math.PI / 2, a, 0]);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; k.sphere('cyan', x + Math.cos(a) * 1.55, ay, z + Math.sin(a) * 1.55, 0.14); }
    // устремлённая вверх позолоченная ракета-шпиль
    k.cyl('gold', x, ay + 1.35, z, 0.22, 1.4, 0.04, 16);
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4; k.box('gold', x + Math.cos(a) * 0.22, ay + 0.88, z + Math.sin(a) * 0.22, 0.24, 0.42, 0.04, -a); }
    // три яруса струй: 16 внешних дуг к нижней чаше, 12 высоких вееров и 8 верхних дуг + кольца пены на воде
    for (let i = 0; i < JETS.druzhba; i++) { const a = i / JETS.druzhba * TAU, c = Math.cos(a), s = Math.sin(a);
      k.cyl('gold', x + c * (ri + 0.25), D.rimH + 0.1, z + s * (ri + 0.25), 0.055, 0.12, 0.075, 8);
      const from = new THREE.Vector3(x + c * (ri + 0.2), D.rimH + 0.15, z + s * (ri + 0.2)), to = new THREE.Vector3(x + c * 3.85, D.water, z + s * 3.85);
      jets.push(jetArc(from, to, 1.9, 0.036, 0.075)); splash.push({ x: to.x, y: D.water, z: to.z, s: 1.05 });
      disc(k, 'foam', to.x, to.z, 0.42, D.water + 0.015, 0.14, 16); }
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12, px = x + Math.cos(a) * 2.75, pz = z + Math.sin(a) * 2.75;
      const to = new THREE.Vector3(x + Math.cos(a) * 4.55, D.water, z + Math.sin(a) * 4.55);
      jets.push(jetArc(new THREE.Vector3(px, 2.1, pz), to, 2.1, 0.042, 0.085)); splash.push({ x: to.x, y: D.water, z: to.z, s: 1.25 }); }
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.2, px = x + Math.cos(a) * 1.45, pz = z + Math.sin(a) * 1.45;
      jets.push(jetArc(new THREE.Vector3(px, 4.4, pz), new THREE.Vector3(x + Math.cos(a) * 2.65, 2.12, z + Math.sin(a) * 2.65), 1.35, 0.032, 0.065)); }
    disc(k, 'foam', x, z, 3.55, D.water + 0.014, 3.05, 48);   // пена у подножия водопада нижней чаши
    // четыре парадных трёхрожковых фонаря-торшера вокруг площади фонтана
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8, lx = x + Math.cos(a) * (D.square - 1.2), lz = z + Math.sin(a) * (D.square - 1.2);
      k.cyl('dark', lx, 0.3, lz, 0.24, 0.6, 0.18, 12); k.cyl('gold', lx, 0.62, lz, 0.19, 0.06, 0.19, 12);
      k.cyl('dark', lx, 2.25, lz, 0.07, 3.4, 0.1, 10); for (const o of [-1, 0, 1]) k.sphere('lampN', lx + Math.cos(a + Math.PI / 2) * o * 0.4, 4.05 - Math.abs(o) * 0.14, lz + Math.sin(a + Math.PI / 2) * o * 0.4, 0.22);
      rod(k, 'dark', [lx + Math.cos(a + Math.PI / 2) * -0.4, 3.9, lz + Math.sin(a + Math.PI / 2) * -0.4], [lx + Math.cos(a + Math.PI / 2) * 0.4, 3.9, lz + Math.sin(a + Math.PI / 2) * 0.4], 0.028); }
  }
  // фонтаны Проспекта: круглая чаша на газоне, тумба с двумя чашами-тазами, вода переливается завесой; 10 струй с борта
  for (const fx0 of P.fountains) { const F = PROSPECT_FOUNTAIN, x = W(fx0), z = Pr.z, ri = F.r - F.rim;
    disc(k, 'slabDark', x, z, F.r + 0.9, 0.04, F.r - 0.05);   // гранитная отмостка вокруг чаши на газоне
    lathe(k, 'granite', x, z, [[F.r + 0.08, 0], [F.r + 0.08, 0.1], [F.r, 0.14], [F.r, F.rimH - 0.05], [F.r - 0.05, F.rimH], [ri + 0.05, F.rimH], [ri, F.rimH - 0.05], [ri, 0.04]], 56);
    disc(k, 'tile', x, z, ri, 0.06); disc(k, 'water', x, z, ri, F.water, 0, 56);
    // тумба и две чаши (нижняя ⌀2,6 м, верхняя ⌀1,3 м), между ними — стебель с латунным кольцом
    lathe(k, 'granite', x, z, [[0.55, 0], [0.55, 0.55], [0.36, 0.7], [0.24, 1.0], [0.24, 1.25], [0.5, 1.32], [1.3, 1.55], [1.3, 1.66], [1.22, 1.66], [0.3, 1.48]], 32);
    lathe(k, 'granite', x, z, [[0.16, 1.48], [0.16, 2.2], [0.3, 2.25], [0.65, 2.45], [0.65, 2.53], [0.6, 2.53], [0.14, 2.4]], 28);
    k.torus('gold', x, 1.9, z, 0.18, 0.04, [Math.PI / 2, 0, 0]); k.sphere('gold', x, 2.62, z, 0.11);
    disc(k, 'water', x, z, 1.22, 1.6, 0, 28); disc(k, 'water', x, z, 0.6, 2.48, 0, 20);
    sheets.push(new THREE.CylinderGeometry(1.31, 1.36, 1.6 - F.water, 28, 1, true).translate(x, F.water + (1.6 - F.water) / 2, z));   // перелив нижней чаши
    sheets.push(new THREE.CylinderGeometry(0.66, 0.7, 2.5 - 1.62, 20, 1, true).translate(x, 1.62 + (2.5 - 1.62) / 2, z));
    jets.push(jetArc(new THREE.Vector3(x, 2.65, z), new THREE.Vector3(x + 0.05, 2.5, z), 1.3, 0.04, 0.07));   // свеча из верхней чаши
    for (let i = 0; i < JETS.prospect; i++) { const a = i / JETS.prospect * TAU + 0.3, c = Math.cos(a), s = Math.sin(a);
      k.cyl('gold', x + c * (ri + 0.2), F.rimH + 0.05, z + s * (ri + 0.2), 0.04, 0.1, 0.06, 8);
      const to = new THREE.Vector3(x + c * 1.75, F.water, z + s * 1.75); jets.push(jetArc(new THREE.Vector3(x + c * (ri + 0.15), F.rimH + 0.08, z + s * (ri + 0.15)), to, 1.05, 0.028, 0.06)); splash.push({ x: to.x, y: F.water, z: to.z, s: 0.8 }); }
    splash.push({ x: x + 1.4, y: F.water, z, s: 0.6 }, { x: x - 1.4, y: F.water, z, s: 0.6 }, { x, y: F.water, z: z + 1.4, s: 0.6 }, { x, y: F.water, z: z - 1.4, s: 0.6 });
  }
}

/** Брызги: капли подпрыгивают у места падения каждой струи и опадают (одна сетка точек на весь город) */
function useSplash(splash: Splash[]) {
  return useMemo(() => {
    const per = 7, n = splash.length * per, pos = new Float32Array(n * 3), seed = new Float32Array(n * 4), r = rnd(77);
    for (let i = 0; i < n; i++) seed.set([r() * TAU, 0.25 + r() * 0.5, 0.6 + r() * 0.9, r()], i * 4);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(W(0), 1, 70), 120);
    const m = new THREE.PointsMaterial({ color: pale(PAL.teal, 0.85), size: 0.09, transparent: true, opacity: 0.75, depthWrite: false });
    const pts = new THREE.Points(g, m); pts.raycast = () => {}; pts.userData.passable = true; pts.userData.hangs = true;
    const step = (t: number) => { for (let j = 0; j < splash.length; j++) { const s = splash[j]; for (let q = 0; q < per; q++) { const i = j * per + q, a = seed[i * 4], sp = seed[i * 4 + 1] * s.s, up = seed[i * 4 + 2] * s.s, ph = ((t * 1.6 + seed[i * 4 + 3]) % 1);
      pos[i * 3] = s.x + Math.cos(a) * sp * ph; pos[i * 3 + 1] = s.y + 0.02 + up * ph * (1 - ph) * 1.6; pos[i * 3 + 2] = s.z + Math.sin(a) * sp * ph; } } g.attributes.position.needsUpdate = true; };
    return { pts, step };
  }, [splash]);
}

/** Шум воды: розовый шум через полосовой фильтр, громче у ближней чаши. Создаётся, когда звук уже разрешён браузером */
function useFountainSound(spots: [number, number, number][]) {
  const node = useRef<{ g: GainNode; stop: () => void } | null>(null);
  useEffect(() => () => { node.current?.stop(); node.current = null; }, []);
  return () => {
    const a = audioGraph(); if (!a || a.ctx.state !== 'running') return;
    if (!node.current) { const { ctx, master } = a, len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); let l = 0;
      for (let i = 0; i < len; i++) { l = l * 0.92 + (Math.random() * 2 - 1) * 0.08; d[i] = l * 3 + (Math.random() * 2 - 1) * 0.25; }
      const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.5; g.gain.value = 0;
      s.connect(bp).connect(g).connect(master); s.start(); node.current = { g, stop: () => { try { s.stop(); } catch { /* уже остановлен */ } g.disconnect(); } }; }
    const me = net.me; let best = 0; for (const [x, z, R] of spots) { const d = Math.hypot(me.x - x, me.z - z); best = Math.max(best, Math.max(0, 1 - d / (R * 3.2)) ** 2 * (R > 6 ? 1 : 0.7)); }
    node.current.g.gain.setTargetAtTime(best * 0.16, a.ctx.currentTime, 0.3);
  };
}

// ——— «Комета»: руина горок ———
/** Путь — два рельса трубой и шпалы по оси KOMETA_PATH; опоры — эстакады с подкосами выше головы (под путём проходят);
 *  на обрыве рельсы свисают до земли, вагонетка лежит на боку; у посадки — табличка «Закрыто на ремонт» */
function makeKometa(k: Kit) {
  const c = new THREE.CatmullRomCurve3(KOMETA_PATH.map(([x, y, z]) => new THREE.Vector3(W(x), y, z))), L = c.getLength(), up = new THREE.Vector3(0, 1, 0);
  for (const s of [-1, 1]) { const pts = Array.from({ length: 60 }, (_, i) => { const t = i / 59, p = c.getPointAt(t), d = c.getTangentAt(t), n = new THREE.Vector3().crossVectors(up, d).normalize(); return p.add(n.multiplyScalar(s * 0.45)).add(new THREE.Vector3(0, 0.12, 0)); });
    k.add('rust', plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.055, 6, false)), 0, 0, 0); }
  const n = Math.floor(L / 0.65); for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPointAt(t), d = c.getTangentAt(t), a = Math.atan2(d.x, d.z), pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
    if (i % 9 === 5) continue;   // выпавшие шпалы
    k.add('planks', new THREE.BoxGeometry(1.15, 0.08, 0.16), p.x, p.y + 0.03, p.z, [-pitch, a, 0]); }
  // хребтовая балка под шпалами
  k.add('rust', plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => c.getPointAt(i / 39).add(new THREE.Vector3(0, -0.12, 0)))), 60, 0.11, 6, false)), 0, 0, 0);
  for (const [x, z, h] of KOMETA_POSTS) { for (const s of [-1, 1]) k.box('rust', W(x) + s * 0.2, h / 2, z, 0.12, h, 0.12); k.box('rust', W(x), h - 0.05, z, 0.62, 0.1, 0.2);
    if (h > 2.3) { rod(k, 'rust', [W(x) - 0.2, 2.15, z], [W(x) + 0.2, h - 0.15, z], 0.03, 4); rod(k, 'rust', [W(x) + 0.2, 2.15, z], [W(x) - 0.2, h - 0.15, z], 0.03, 4); }
    k.box('concrete', W(x), 0.1, z, 0.6, 0.2, 0.6); }
  // посадочная насыпь под низким началом пути: бетон, на него не залезть (столкновение — KOMETA_BANK)
  for (const [bx, bh] of KOMETA_BANK) k.box('concrete', W(bx), bh / 2, KOMETA_PATH[0][2], 1.02, bh, 1.3);
  // обрыв: два рельса свисают до земли, оборванные шпалы
  const [ex, ey, ez] = KOMETA_PATH[KOMETA_PATH.length - 1]; for (const s of [-1, 1]) rod(k, 'rust', [W(ex) + s * 0.45, ey + 0.12, ez], [W(ex) + s * 0.6 + 0.4, 0.05, ez + 2.2 + s * 0.3], 0.05, 6);
  // вагонетка на боку: корпус, нос, два сиденья, колёса
  { const [cx, cz, a] = KOMETA_CAR; k.add('red', new THREE.BoxGeometry(1.05, 0.7, 1.9), W(cx), 0.55, cz, [0, a, 1.25]); k.add('mustard', new THREE.BoxGeometry(0.9, 0.5, 0.35), W(cx) + Math.sin(a) * 0.95, 0.5, cz + Math.cos(a) * 0.95, [0, a, 1.25]);
    for (const o of [-0.5, 0.5]) for (const s of [-1, 1]) k.cyl('dark', W(cx) + Math.sin(a) * o - 0.38, 0.35 + s * 0.38, cz + Math.cos(a) * o, 0.14, 0.1, 0.14, 10, [0, a, 0]); }
  // табличка у посадки
  k.cyl('steel', W(46.2), 0.75, 74.6, 0.035, 1.5, 0.035, 6); plaque(k, 'kometaSign', W(46.2), 1.4, 74.62, 1.2, 0.45, 0, true);
}

// ——— киоск мороженого ———
/** Будка с окошком к Проспекту (на север), полосатый козырёк, на крыше — рожок с тремя шариками (раньше — розовый куб с мятным шаром) */
function makeIcecream(k: Kit) {
  const [ix, iz] = P.icecream, x = W(ix), z = iz;
  k.box('cream', x, 1.5, z, 3.9, 3.0, 3.9); k.box('pink', x, 0.45, z, 4.0, 0.9, 4.0); k.box('white', x, 3.08, z, 4.3, 0.16, 4.3);
  k.box('dark', x, 1.7, z - 1.96, 2.4, 1.1, 0.04); k.box('glass', x, 1.7, z - 1.99, 2.3, 1.0, 0.02); k.box('cream', x, 1.1, z - 2.15, 2.6, 0.08, 0.36);   // окошко и прилавок
  k.add(K('stripe'), new THREE.BoxGeometry(3.2, 0.04, 1.1), x, 2.55, z - 2.45, [0.35, 0, 0]);   // козырёк
  plaque(k, 'iceSign', x, 2.85, z - 1.97, 2.6, 0.4, Math.PI);
  k.add('mustard', plain(new THREE.ConeGeometry(0.55, 1.5, 14).rotateX(Math.PI)), x, 3.16 + 0.75, z);
  k.sphere('pink', x, 4.75, z, 0.55); k.sphere('cream', x + 0.12, 5.25, z, 0.47); k.sphere('mint', x - 0.05, 5.68, z, 0.38); k.sphere('red', x + 0.05, 6.08, z, 0.1);
}

// ——— тир ———
/** Тир (был навес на четырёх трубках со стойкой-доской): будка из досок с полосатым подзором и вывеской, задник — ночное небо,
 *  по нему на рейке едут жестяные утки (Ducks), ниже крутятся две «мельницы» с мишенями, полка с бутылками; на прилавке —
 *  три воздушки на цепочках и банка пулек, по бокам — полки с призами (плюшевые медведи). Лицом к парку (на −z), к прилавку
 *  подходят с севера. Столкновение — прежняя коробка ларька 9,6 × 3,2 м (plateau.ts) */
export const TIR = { x: P.tir[0], z: P.tir[1], w: 9.6, d: 3.2, h: 2.9, duckY: 1.86, mill: [35.4, 40.6], millY: 1.18, ducks: 8, duckV: 0.55 };
function makeTir(k: Kit) {
  const T = TIR, x = W(T.x), z0 = T.z - T.d / 2, z1 = T.z + T.d / 2, hw = T.w / 2;
  k.box('planks', x, 0.08, T.z + 0.1, T.w - 0.2, 0.16, T.d - 0.2);   // пол будки
  k.add(K('tirBack'), new THREE.PlaneGeometry(T.w - 0.25, T.h - 0.1), x, T.h / 2, z1 - 0.12, [0, Math.PI, 0]); k.box('planks', x, T.h / 2, z1 - 0.05, T.w, T.h, 0.1);
  for (const s of [-1, 1]) { k.box('planks', x + s * (hw - 0.05), T.h / 2, T.z, 0.1, T.h, T.d); k.cyl('steel', x + s * (hw - 0.06), T.h / 2, z0 + 0.06, 0.06, T.h, 0.06, 8); }
  k.box('canvasR', x, T.h + 0.05, T.z - 0.2, T.w + 0.4, 0.1, T.d + 0.6);   // крыша-брезент со свесом над прилавком
  k.add(K('stripe'), new THREE.BoxGeometry(T.w + 0.4, 0.42, 0.03), x, T.h - 0.2, z0 - 0.48);   // полосатый подзор
  plaque(k, 'tirSign', x, T.h + 0.55, z0 - 0.45, 3.4, 0.85, Math.PI, false, 'planks'); for (const s of [-1, 1]) k.box('steel', x + s * 1.4, T.h + 0.25, z0 - 0.45, 0.06, 0.4, 0.04);
  for (let i = 0; i < 16; i++) k.sphere(K(i % 2 ? 'chaseA' : 'chaseB'), x - hw + 0.3 + i * (T.w - 0.6) / 15, T.h - 0.45, z0 - 0.5, 0.05);   // лампочки под подзором
  // прилавок, на нём воздушки на цепочках и банка пулек
  k.box('planks', x, 0.55, z0 + 0.25, T.w - 0.2, 1.1, 0.5); k.box('cream', x, 1.13, z0 + 0.2, T.w, 0.06, 0.66); k.box('red', x, 0.55, z0 - 0.01, T.w - 0.3, 0.12, 0.02);
  for (const gx of [-2.6, 0, 2.6]) { const cx = x + gx;
    k.cyl('dark', cx, 1.21, z0 + 0.3, 0.018, 0.75, 0.018, 8, [Math.PI / 2, 0, 0]); k.box('planks', cx, 1.2, z0 - 0.12, 0.07, 0.09, 0.36); k.box('dark', cx, 1.19, z0 + 0.04, 0.05, 0.06, 0.18);
    rod(k, 'steel', [cx + 0.03, 1.17, z0 - 0.2], [cx + 0.25, 1.17, z0 + 0.45], 0.008, 4); }
  k.cyl('gold', x + 1.2, 1.22, z0 + 0.35, 0.07, 0.12, 0.07, 12); k.box('dark', x - 1.2, 1.18, z0 + 0.35, 0.3, 0.04, 0.2);   // банка пулек, коробка мишеней
  // рейка уток (сами утки едут — Ducks), щит под ней, ниже — две мельницы на осях (крутятся — Ducks), полка бутылок
  k.box('steel', x, T.duckY - 0.02, z1 - 0.35, T.w - 0.6, 0.04, 0.06); k.box('red', x, T.duckY - 0.12, z1 - 0.3, T.w - 0.5, 0.2, 0.03);
  for (const mx of T.mill) k.cyl('steel', W(mx), T.millY, z1 - 0.3, 0.05, 0.3, 0.05, 10, [Math.PI / 2, 0, 0]);
  k.box('planks', x, 0.62, z1 - 0.35, T.w - 0.6, 0.05, 0.32);
  for (let i = 0; i < 12; i++) { const bx = x - 3.8 + i * 0.69; k.cyl(i % 3 ? 'glass' : 'teal', bx, 0.78, z1 - 0.33, 0.045, 0.26, 0.045, 10); k.cyl(i % 3 ? 'glass' : 'teal', bx, 0.95, z1 - 0.33, 0.018, 0.08, 0.035, 8); }
  // полки призов по бокам: плюшевые медведи — розовые, горчичные, голубые
  for (const s of [-1, 1]) for (const [sy, n] of [[1.25, 3], [1.75, 2]] as const) { const sx = x + s * (hw - 0.3); k.box('planks', sx, sy, T.z + 0.3, 0.4, 0.04, 2.2);
    for (let j = 0; j < n; j++) { const bz = T.z + 0.3 - 0.8 + j * (1.6 / Math.max(1, n - 1)), m: MK = (['pink', 'mustard', 'sky'] as MK[])[(j + (s > 0 ? 1 : 0) + (sy > 1.5 ? 2 : 0)) % 3];
      k.sphere(m, sx, sy + 0.15, bz, 0.13); k.sphere(m, sx, sy + 0.36, bz, 0.1); for (const e of [-1, 1]) k.sphere(m, sx, sy + 0.45, bz + e * 0.07, 0.035); k.sphere('dark', sx - s * 0.09, sy + 0.36, bz, 0.02); } }
}
/** Жестяная утка в профиль, клювом на +x; низ — на рейке. На боку — мишень */
function makeDuck(k: Kit) {
  k.add('paintMustard', plain(new THREE.SphereGeometry(0.15, 14, 10).scale(1.45, 0.8, 0.45)), 0, 0.15, 0); k.sphere('paintMustard', 0.17, 0.3, 0, 0.075);
  k.box('paintCoral', 0.27, 0.29, 0, 0.09, 0.03, 0.04); k.add('paintMustard', plain(new THREE.ConeGeometry(0.07, 0.14, 8).rotateZ(Math.PI / 2 + 0.6)), -0.2, 0.22, 0);
  k.cyl('white', 0, 0.15, -0.075, 0.065, 0.01, 0.065, 16, [Math.PI / 2, 0, 0]); k.cyl('red', 0, 0.15, -0.081, 0.035, 0.01, 0.035, 14, [Math.PI / 2, 0, 0]);
  k.sphere('dark', 0.2, 0.32, -0.05, 0.015); k.box('steel', 0, 0.02, 0, 0.03, 0.04, 0.03);
}
/** Мельница тира: крестовина с четырьмя круглыми мишенями на концах, крутится вокруг своей оси (на зрителя) */
function makeMill(k: Kit) {
  k.box('steel', 0, 0, 0, 0.95, 0.04, 0.03); k.box('steel', 0, 0, 0, 0.04, 0.95, 0.03);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, cx = Math.cos(a) * 0.48, cy = Math.sin(a) * 0.48;
    k.cyl('white', cx, cy, -0.02, 0.1, 0.012, 0.1, 18, [Math.PI / 2, 0, 0]); k.cyl(i % 2 ? 'red' : 'blue', cx, cy, -0.027, 0.06, 0.01, 0.06, 16, [Math.PI / 2, 0, 0]); k.cyl('white', cx, cy, -0.033, 0.025, 0.01, 0.025, 12, [Math.PI / 2, 0, 0]); }
  k.cyl('gold', 0, 0, -0.03, 0.06, 0.06, 0.06, 12, [Math.PI / 2, 0, 0]);
}
const QZ = new THREE.Quaternion(), ZAX = new THREE.Vector3(0, 0, 1);
function Ducks() {
  const T = TIR, span = T.w - 1.2, z = T.z + T.d / 2 - 0.35;
  const ducks = useMemo(() => { const k = new Kit(); makeDuck(k); return instanced(k, T.ducks); }, [T.ducks]);
  const mills = useMemo(() => { const k = new Kit(); makeMill(k); return instanced(k, T.mill.length); }, [T.mill.length]);
  useEffect(() => () => { for (const im of [...ducks, ...mills]) { im.geometry.dispose(); im.dispose(); } }, [ducks, mills]);
  const step = () => { const t = parkTime();
    for (let i = 0; i < T.ducks; i++) { const u = ((t * T.duckV + i * span / T.ducks) % span + span) % span; place(ducks, i, W(T.x) - span / 2 + u, T.duckY, z); }
    T.mill.forEach((mx, j) => { M4.compose(V.set(W(mx), T.millY, z + 0.15), QZ.setFromAxisAngle(ZAX, (j ? -1 : 1) * t * 0.9), ONE); for (const im of mills) { im.setMatrixAt(j, M4); im.instanceMatrix.needsUpdate = true; } }); };
  useMemo(step, [ducks, mills]);   // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(step);
  return <>{[...ducks, ...mills].map((m, i) => <primitive key={i} object={m} />)}</>;
}

// ——— электродром ———
/** Сетка-рабица до крыши по краю арены (столкновение арены — коробка павильона, теперь видно, во что упираешься), стойки,
 *  калитка с вывеской с севера; огни по краю крыши. Машинки — Electro */
function makeElectro(k: Kit) {
  const E = ELECTRO, x0 = E.x - E.w / 2 - 0.1, x1 = E.x + E.w / 2 + 0.1, z0 = E.z - E.d / 2 - 0.1, z1 = E.z + E.d / 2 + 0.1, H = 2.95, g = 0.8;
  const net = (ax: number, az: number, bx: number, bz: number) => { const L = Math.hypot(bx - ax, bz - az); k.box(K('net'), W((ax + bx) / 2), H / 2, (az + bz) / 2, ax === bx ? 0.01 : L, H, ax === bx ? L : 0.01); };
  net(x0, z1, x1, z1); net(x0, z0, x0, z1); net(x1, z0, x1, z1); net(x0, z0, E.x - g, z0); net(E.x + g, z0, x1, z0);
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 6) for (const zz of [z0, z1]) k.cyl('steel', W(x), H / 2, zz, 0.04, H, 0.04, 8);
  for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 4) for (const xx of [x0, x1]) k.cyl('steel', W(xx), H / 2, z, 0.04, H, 0.04, 8);
  for (const zz of [z0, z1]) k.box('steel', W(E.x), H, zz, x1 - x0, 0.05, 0.05); for (const xx of [x0, x1]) k.box('steel', W(xx), H, E.z, 0.05, 0.05, z1 - z0);
  // калитка: рама и закрытая створка (внутрь пускают по одному — E), вывеска над ней
  for (const s of [-1, 1]) k.cyl('steel', W(E.x + s * g), 1.25, z0, 0.05, 2.5, 0.05, 8); k.box('steel', W(E.x), 2.5, z0, 2 * g + 0.1, 0.06, 0.06);
  k.box('steel', W(E.x), 1.05, z0, 2 * g - 0.1, 1.7, 0.03); k.box(K('net'), W(E.x), 1.05, z0 - 0.02, 2 * g - 0.2, 1.6, 0.01);
  plaque(k, 'electroSign', W(E.x), 3.45, z0 - 0.05, 3.6, 0.9, Math.PI, false, 'steel'); for (const s of [-1, 1]) k.box('steel', W(E.x + s * 1.5), 3.05, z0 - 0.05, 0.05, 0.25, 0.04);
  for (let i = 0; i <= 30; i++) { const x = x0 + i * (x1 - x0) / 30; for (const zz of [z0 - 0.08, z1 + 0.08]) k.sphere(K(i % 2 ? 'chaseA' : 'chaseB'), W(x), H + 0.08, zz, 0.05); }
}
/** Детализированная ретро-машинка 1950-х (#198): овальный резиновый бампер с хромированным молдингом, обтекаемый кузов-эмаль
 *  с задними плавниками и решёткой радиатора, круглые фары и задние фонари, приборная панель, трёхспицевый руль, мягкое сиденье с дугой, токосъёмник */
function makeCar(k: Kit) {
  const E = ELECTRO, L = E.carL, Wd = E.carW;
  // массивный резиновый бампер по кругу и блестящий хромированный молдинг-пояс
  k.add('dark', plain(new RoundedBoxGeometry(Wd, 0.24, L, 3, 0.11)), 0, 0.15, 0);
  k.add('steel', plain(new RoundedBoxGeometry(Wd + 0.03, 0.05, L + 0.03, 3, 0.02)), 0, 0.21, 0);
  // обтекаемый нижний кузов-лодочка и скруглённый капот со скульптурным гребнем
  k.add(K('paint'), plain(new RoundedBoxGeometry(Wd - 0.14, 0.34, L - 0.16, 3, 0.11)), 0, 0.42, -0.02);
  k.add(K('paint'), plain(new RoundedBoxGeometry(Wd - 0.24, 0.22, 0.72, 3, 0.1)), 0, 0.62, 0.48);
  k.box('steel', 0, 0.735, 0.54, 0.05, 0.03, 0.56); k.sphere('gold', 0, 0.75, 0.82, 0.045);   // хромированный гребень капота и носовая звезда
  // боковые крылья с хромированной стрелой-молдингом и характерные задние плавники 50-х
  for (const s of [-1, 1]) {
    k.add(K('paint'), plain(new RoundedBoxGeometry(0.18, 0.26, L - 0.26, 2, 0.07)), s * (Wd / 2 - 0.14), 0.58, -0.02);
    k.box('steel', s * (Wd / 2 - 0.045), 0.54, 0.04, 0.025, 0.04, L - 0.42);   // хромированная «стрела скорости» по борту
    // задний плавник 50-х с красным фонарём-«ракетой»
    k.add(K('paint'), plain(new THREE.BoxGeometry(0.08, 0.28, 0.58)), s * (Wd / 2 - 0.15), 0.78, -L / 2 + 0.42, [0.22, 0, 0]);
    k.box('steel', s * (Wd / 2 - 0.15), 0.91, -L / 2 + 0.44, 0.09, 0.025, 0.54);
    k.cyl('steel', s * (Wd / 2 - 0.16), 0.68, -L / 2 + 0.1, 0.065, 0.08, 0.065, 10, [Math.PI / 2, 0, 0]);
    k.sphere('redN', s * (Wd / 2 - 0.16), 0.68, -L / 2 + 0.06, 0.045);
    // передняя крупная фара в хромированном ободке
    k.cyl('steel', s * 0.38, 0.58, L / 2 - 0.1, 0.095, 0.1, 0.095, 12, [Math.PI / 2, 0, 0]);
    k.sphere('lampN', s * 0.38, 0.58, L / 2 - 0.05, 0.075);
  }
  // хромированная решётка радиатора с вертикальными зубьями спереди
  k.box('dark', 0, 0.43, L / 2 - 0.09, 0.58, 0.18, 0.05);
  k.box('steel', 0, 0.52, L / 2 - 0.08, 0.62, 0.03, 0.06); k.box('steel', 0, 0.34, L / 2 - 0.08, 0.62, 0.03, 0.06);
  for (let i = -3; i <= 3; i++) k.box('steel', i * 0.08, 0.43, L / 2 - 0.075, 0.025, 0.16, 0.04);
  // кокпит: приборная панель с двумя шкалами, мягкое профилированное сиденье-диванчик со спинкой и дуга безопасности
  k.box('dark', 0, 0.56, -0.18, Wd - 0.42, 0.08, 0.78);
  k.box('dark', 0, 0.74, 0.18, Wd - 0.42, 0.16, 0.12);   // торпедо
  for (const s of [-0.14, 0.14]) k.cyl('cream', s, 0.76, 0.115, 0.05, 0.02, 0.05, 10, [Math.PI / 2, 0, 0]);   // спидометр и амперметр
  k.add('cream', plain(new RoundedBoxGeometry(0.84, 0.12, 0.48, 2, 0.04)), 0, 0.52, -0.26);   // подушка диванчика
  k.add('red', plain(new RoundedBoxGeometry(0.86, 0.42, 0.12, 2, 0.04)), 0, 0.78, -0.52);     // мягкая контрастная спинка
  k.add('cream', plain(new RoundedBoxGeometry(0.84, 0.09, 0.13, 2, 0.03)), 0, 0.99, -0.52);   // верхний валик спинки
  // хромированная дуга за спинкой и рулевая колонка с трёхспицевым рулём
  k.torus('steel', 0, 0.96, -0.58, 0.36, 0.024, [0, 0, 0], Math.PI);
  k.cyl('steel', 0, 0.84, 0.16, 0.028, 0.4, 0.028, 8, [0.55, 0, 0]);
  k.torus('dark', 0, 0.98, 0.25, 0.145, 0.022, [Math.PI / 2 - 0.55, 0, 0]);
  k.sphere('gold', 0, 0.98, 0.25, 0.032);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3; rod(k, 'steel', [0, 0.98, 0.25], [Math.cos(a) * 0.13, 0.98 + Math.sin(a) * 0.07, 0.25 + Math.sin(a) * 0.1], 0.01, 5); }
  // штанга токосъёмника с пружинным основанием, графитовым башмаком и искрой
  const top = 2.9 - E.floor - 0.05;
  k.cyl('dark', 0, 0.65, -L / 2 + 0.16, 0.055, 0.14, 0.065, 8);
  k.cyl('steel', 0, (0.68 + top) / 2, -L / 2 + 0.16, 0.022, top - 0.68, 0.022, 8);
  k.box('dark', 0, top - 0.04, -L / 2 + 0.16, 0.18, 0.045, 0.06);
  k.sphere(K('spark'), 0, top, -L / 2 + 0.16, 0.045);
}
function Electro() {
  const E = ELECTRO;
  const cars = useMemo(() => { const k = new Kit(); makeCar(k); const ims = instanced(k, E.n, 'paint'); const c = [PAL.coral, PAL.teal, PAL.mustard, mix(PAL.teal, PAL.navy, 0.4), mix(PAL.coral, PAL.cream, 0.45)];
    for (let i = 0; i < E.n; i++) paintOf(ims, i, pale(c[i % c.length], 0.15)); return ims; }, [E.n]);
  useEffect(() => () => { for (const im of cars) { im.geometry.dispose(); im.dispose(); } }, [cars]);
  const step = () => { const t = parkTime(), go = electroMoving(t) && t > 0;
    for (let i = 0; i < E.n; i++) { const c = electroCar(i, t); place(cars, i, W(c.x), E.floor + (go ? Math.abs(Math.sin(t * 9 + i)) * 0.015 : 0), c.z, c.yaw); } };
  useMemo(step, [cars]);   // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(step);
  return <>{cars.map((m, i) => <primitive key={i} object={m} />)}</>;
}

// ——— колесо обозрения ———
const Fz = 0.95;   // обода — в стороны от плоскости кабин
function makeWheelBase(k: Kit) {
  const F = FERRIS, x = W(F.x), z = F.z, dk = WHEEL_DECK, st = WHEEL_STAIRS, Y = WHEEL_DECK_Y;
  // четыре ноги-фермы: две трубы и решётка между ними, пятки на бетонных подушках
  for (const s of [-1, 1]) for (const f of [-1, 1]) {
    const foot: [number, number, number] = [x + s * 5, 0.5, z + f * 3], top: [number, number, number] = [x + s * 0.4, F.hub - 0.2, z + f * (Fz + 0.3)];
    k.box('concrete', foot[0], 0.25, foot[2], 1.3, 0.5, 1.3);
    rod(k, 'steel', foot, top, 0.16, 10); rod(k, 'steel', [foot[0] - s * 0.45, 0.5, foot[2]], [top[0], top[1] - 0.6, top[2]], 0.08, 8);
    for (let i = 1; i < 7; i++) { const t0 = i / 7, t1 = (i + 0.5) / 7, A = [foot[0] + (top[0] - foot[0]) * t0, 0.5 + (top[1] - 0.5) * t0, foot[2] + (top[2] - foot[2]) * t0] as [number, number, number], B = [foot[0] - s * 0.45 + (top[0] - foot[0] + s * 0.45) * t1, 0.5 + (top[1] - 1.1) * t1, foot[2] + (top[2] - foot[2]) * t1] as [number, number, number]; rod(k, 'steel', A, B, 0.04, 6); }
  }
  for (const f of [-1, 1]) for (const y of [4.5, 9.5]) { const t = (y - 0.5) / (F.hub - 0.7), half = 5 + (0.4 - 5) * t, zz = z + f * (3 + (Fz + 0.3 - 3) * t); rod(k, 'steel', [x - half, y, zz], [x + half, y, zz], 0.07); }   // распорки ног
  for (const s of [-1, 1]) rod(k, 'steel', [x + s * 5, 3.2, z - 3], [x + s * 5, 3.2, z + 3], 0.06);
  // ось и ступица (вращается обод с ступицей — в Wheel)
  k.cyl('dark', x, F.hub, z, 0.32, 2 * (Fz + 0.5), 0.32, 16, [Math.PI / 2, 0, 0]); for (const f of [-1, 1]) k.cyl('gold', x, F.hub, z + f * (Fz + 0.55), 0.45, 0.12, 0.45, 16, [Math.PI / 2, 0, 0]);
  // посадочная площадка на сваях: настил из досок, рама и перила; северный край открыт только у двери кабины
  k.box('planks', W((dk.x0 + dk.x1) / 2), Y - 0.06, (dk.z0 + dk.z1) / 2, dk.x1 - dk.x0, 0.12, dk.z1 - dk.z0);
  k.box('steel', W((dk.x0 + dk.x1) / 2), Y - 0.2, (dk.z0 + dk.z1) / 2, dk.x1 - dk.x0 + 0.1, 0.16, dk.z1 - dk.z0 + 0.1);
  for (const px of [dk.x0 + 0.15, (dk.x0 + dk.x1) / 2, dk.x1 - 0.15]) for (const pz of [dk.z0 + 0.15, dk.z1 - 0.15]) k.cyl('steel', W(px), (Y - 0.28) / 2, pz, 0.08, Y - 0.28, 0.08, 8);
  const rail = (ax: number, az: number, bx: number, bz: number) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.2));
    for (let i = 0; i <= n; i++) k.cyl('steel', W(ax + (bx - ax) * i / n), Y + 0.52, az + (bz - az) * i / n, 0.035, 1.04, 0.035, 6);
    rod(k, 'mustard', [W(ax), Y + 1.05, az], [W(bx), Y + 1.05, bz], 0.045); rod(k, 'steel', [W(ax), Y + 0.55, az], [W(bx), Y + 0.55, bz], 0.025); };
  rail(dk.x0 + 0.05, dk.z0, dk.x0 + 0.05, dk.z1); rail(dk.x1 - 0.05, dk.z0, dk.x1 - 0.05, dk.z1); rail(dk.x0, dk.z1 - 0.05, st.x0, dk.z1 - 0.05); rail(st.x1, dk.z1 - 0.05, dk.x1, dk.z1 - 0.05);
  rail(dk.x0, dk.z0 + 0.05, F.x - 1.1, dk.z0 + 0.05); rail(F.x + 1.1, dk.z0 + 0.05, dk.x1, dk.z0 + 0.05);
  // ограда по пояс вокруг низа колеса: под нижнюю кабину с земли не зайти (с юга — площадка)
  { const f = WHEEL_FENCE, zs = dk.z0 + 0.05, fence = (ax: number, az: number, bx: number, bz: number) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.5));
      for (let i = 0; i <= n; i++) k.cyl('steel', W(ax + (bx - ax) * i / n), 0.55, az + (bz - az) * i / n, 0.04, 1.1, 0.04, 6); for (const y of [0.35, 1.05]) rod(k, 'mustard', [W(ax), y, az], [W(bx), y, bz], 0.035); };
    fence(f.x0, f.z0, f.x1, f.z0); fence(f.x0, f.z0, f.x0, zs); fence(f.x1, f.z0, f.x1, zs); fence(f.x0, zs, dk.x0, zs); fence(dk.x1, zs, f.x1, zs); }
  // лесенка на юг: ступени досками на двух косоурах, поручни с обеих сторон
  const n = 10, run = (st.z1 - st.z0) / n;
  for (let i = 0; i < n; i++) { const top = Y * (1 - (i + 1) / n) + Y / n; k.box('planks', W((st.x0 + st.x1) / 2), top - 0.04, st.z0 + run * (i + 0.5), st.x1 - st.x0 - 0.1, 0.08, run + 0.04); }
  for (const sx of [st.x0 + 0.06, st.x1 - 0.06]) { rod(k, 'steel', [W(sx), Y - 0.12, st.z0], [W(sx), 0, st.z1], 0.06); rod(k, 'mustard', [W(sx), Y + 1.0, st.z0], [W(sx), 1.0, st.z1], 0.04);
    for (let i = 0; i <= 3; i++) { const zz = st.z0 + (st.z1 - st.z0) * i / 3, yy = Y * (1 - i / 3); k.cyl('steel', W(sx), yy + 0.5, zz, 0.03, 1.0, 0.03, 6); } }
  // будка кассы: крашеная фанера, окошко на юг, козырёк, табличка с ценой
  { const [kx, kz] = WHEEL_KASSA; k.box('paintCoral', W(kx), 1.35, kz, 2.4, 2.7, 2); k.box('cream', W(kx), 2.78, kz + 0.1, 2.7, 0.16, 2.4);
    k.box('dark', W(kx), 1.45, kz + 1.01, 1.1, 0.75, 0.04); k.box('glass', W(kx), 1.45, kz + 1.04, 1.0, 0.68, 0.02); k.box('cream', W(kx), 1.02, kz + 1.12, 1.3, 0.06, 0.28);
    plaque(k, 'kassa', W(kx), 2.3, kz + 1.03, 1.9, 0.6); }
}
/** Обод с ступицей и спицами: крутится вокруг оси (z); в чертеже кабина i на угле i/n·2π */
function makeRotor(k: Kit) {
  const F = FERRIS, R = F.r;
  for (const f of [-1, 1]) { k.torus('steel', 0, 0, f * Fz, R, 0.11); k.torus('steel', 0, 0, f * Fz, R * 0.62, 0.07); k.torus('pinkN', 0, 0, f * (Fz + 0.14), R + 0.05, 0.05);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; rod(k, 'steel', [Math.cos(a) * 0.5, Math.sin(a) * 0.5, f * (Fz - 0.2)], [Math.cos(a) * R, Math.sin(a) * R, f * Fz], 0.035, 6); } }
  for (let i = 0; i < F.n; i++) { const a = i / F.n * TAU, cx = Math.cos(a) * R, cy = Math.sin(a) * R; rod(k, 'steel', [cx, cy, -Fz], [cx, cy, Fz], 0.06); k.sphere('lampN', Math.cos(a + 0.26) * (R + 0.05), Math.sin(a + 0.26) * (R + 0.05), Fz + 0.2, 0.09); }
  k.cyl('gold', 0, 0, 0, 0.65, 2 * Fz - 0.3, 0.65, 18, [Math.PI / 2, 0, 0]);
  // гирлянды: по ободу снаружи и по каждой второй спице — ночью бегут огни (chaseA/chaseB вперебежку)
  for (const f of [-1, 1]) { for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; k.sphere(K(i % 2 ? 'chaseA' : 'chaseB'), Math.cos(a) * (R + 0.16), Math.sin(a) * (R + 0.16), f * (Fz + 0.02), 0.06); }
    for (let j = 0; j < 12; j++) { const a = j / 12 * TAU; for (let q = 1; q <= 4; q++) { const rr = 0.5 + q * (R - 0.9) / 4; k.sphere(K((q + j) % 2 ? 'chaseA' : 'chaseB'), Math.cos(a) * rr, Math.sin(a) * rr, f * (Fz - 0.2 + 0.2 * (rr - 0.5) / (R - 0.5) + 0.04), 0.045); } } }
}
/** Привлекательная ретро-кабинка колеса обозрения 1950-х (#199): скруглённый двухцветный корпус с декоративными полосами,
 *  ажурная рама с поручнями и остеклением, мягкая скамья, фигурный купол с золотым ободом и тёплой гирляндой по карнизу */
function makeCabin(k: Kit, paint: MK, broken: boolean) {
  const F = FERRIS, w = F.cabW, d = F.cabD, y0 = -F.hang, top = y0 + F.cabH;
  // скруглённое дно-платформа и декоративный золотой кант снизу
  k.add('dark', plain(new RoundedBoxGeometry(w + 0.04, 0.1, d + 0.04, 2, 0.04)), 0, y0 + 0.05, 0);
  k.add('gold', plain(new RoundedBoxGeometry(w + 0.07, 0.04, d + 0.07, 2, 0.02)), 0, y0 + 0.11, 0);
  // нижний корпус гондолы со скруглёнными углами, кремовой декоративной полосой и латунными молдингами
  for (const s of [-1, 1]) {
    k.box(paint, s * (w / 2 - 0.035), y0 + 0.54, 0, 0.07, 0.86, d - 0.08);
    k.box(paint, 0, y0 + 0.54, s * (d / 2 - 0.035), w - 0.08, 0.86, 0.07);
    // декоративная кремовая полоса-пояс и золотые тонкие канты
    k.box('cream', s * (w / 2 + 0.005), y0 + 0.58, 0, 0.02, 0.22, d - 0.14);
    k.box('cream', 0, y0 + 0.58, s * (d / 2 + 0.005), w - 0.14, 0.22, 0.02);
    k.box('gold', s * (w / 2 + 0.008), y0 + 0.96, 0, 0.03, 0.05, d);
    k.box('gold', 0, y0 + 0.96, s * (d / 2 + 0.008), w, 0.05, 0.03);
  }
  // угловые хромированные стойки-колонны с декоративными перемычками и внутренними поручнями
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.cyl('steel', sx * (w / 2 - 0.04), (y0 + 0.12 + top - 0.18) / 2, sz * (d / 2 - 0.04), 0.042, top - 0.3 - y0, 0.042, 8);
    k.sphere('gold', sx * (w / 2 - 0.04), y0 + 0.98, sz * (d / 2 - 0.04), 0.052);
  }
  // внутренний латунный поручень безопасности вдоль окон
  for (const s of [-1, 1]) {
    k.cyl('gold', s * (w / 2 - 0.08), y0 + 1.06, 0, 0.016, d - 0.16, 0.016, 6, [Math.PI / 2, 0, 0]);
    k.cyl('gold', 0, y0 + 1.06, s * (d / 2 - 0.08), 0.016, w - 0.16, 0.016, 6, [0, 0, Math.PI / 2]);
  }
  // остекление (или заколоченные доски у ремонтных) + средние декоративные переплёты
  if (broken) for (const s of [-1, 1]) { k.box('planks', s * (w / 2 - 0.02), y0 + 1.44, 0, 0.04, 0.88, d - 0.12); k.box('planks', 0, y0 + 1.44, s * (d / 2 - 0.02), w - 0.12, 0.88, 0.04); }
  else {
    for (const s of [-1, 1]) {
      k.box('glass', s * (w / 2 - 0.02), y0 + 1.44, 0, 0.02, 0.86, d - 0.12);
      k.box('glass', 0, y0 + 1.44, s * (d / 2 - 0.02), w - 0.12, 0.86, 0.02);
      k.box('steel', s * (w / 2 - 0.02), y0 + 1.44, 0, 0.03, 0.86, 0.035);
    }
    k.box('steel', 0, y0 + 1.44, -d / 2 + 0.02, 0.035, 0.86, 0.03);
  }
  // дверная рамка, петли и латунная ручка на южной стенке
  for (const s of [-1, 1]) k.box('gold', s * 0.45, y0 + 0.54, d / 2 + 0.012, 0.035, 0.84, 0.02);
  k.box('gold', 0.34, y0 + 0.62, d / 2 + 0.025, 0.05, 0.14, 0.035);
  // мягкая двухместная скамья внутри (контрастная обивка с мягкой спинкой)
  k.box('dark', 0, y0 + 0.22, -d / 2 + 0.24, w - 0.28, 0.36, 0.32);
  k.add('red', plain(new RoundedBoxGeometry(w - 0.22, 0.09, 0.38, 2, 0.03)), 0, y0 + 0.44, -d / 2 + 0.24);
  k.add('red', plain(new RoundedBoxGeometry(w - 0.22, 0.48, 0.08, 2, 0.03)), 0, y0 + 0.72, -d / 2 + 0.09);
  k.box('cream', 0, y0 + 0.96, -d / 2 + 0.09, w - 0.22, 0.05, 0.09);
  // фигурная купольная крыша: скруглённый карниз с золотым ободом, двухъярусный купол и шпиль
  k.add('cream', plain(new RoundedBoxGeometry(w + 0.16, 0.12, d + 0.16, 2, 0.05)), 0, top - 0.13, 0);
  k.add('gold', plain(new RoundedBoxGeometry(w + 0.2, 0.045, d + 0.2, 2, 0.02)), 0, top - 0.18, 0);
  k.cyl(paint, 0, top + 0.02, 0, 0.68, 0.24, 0.54, 16);
  k.sphere(paint, 0, top + 0.14, 0, 0.54, true);
  k.torus('gold', 0, top + 0.14, 0, 0.55, 0.025, [Math.PI / 2, 0, 0]);
  k.sphere('gold', 0, top + 0.7, 0, 0.075);
  // тёплая гирлянда по карнизу крыши и внутренний плафон под куполом (#199)
  if (!broken) {
    k.sphere(K('cabLamp'), 0, top - 0.24, 0, 0.09);
    const bulbs: [number, number][] = [
      [-w / 2 - 0.06, -d / 2 - 0.06], [0, -d / 2 - 0.08], [w / 2 + 0.06, -d / 2 - 0.06], [w / 2 + 0.08, 0],
      [w / 2 + 0.06, d / 2 + 0.06], [0, d / 2 + 0.08], [-w / 2 - 0.06, d / 2 + 0.06], [-w / 2 - 0.08, 0],
    ];
    bulbs.forEach(([bx, bz], i) => k.sphere(K(i % 2 ? 'chaseA' : 'chaseB'), bx, top - 0.2, bz, 0.042));
  }
  // V-образный хромированный подвес-траверса к оси обода
  for (const s of [-1, 1]) rod(k, 'steel', [s * 0.42, top - 0.06, 0], [0, 0, 0], 0.032, 8);
  k.cyl('gold', 0, 0, 0, 0.1, 0.34, 0.1, 12, [Math.PI / 2, 0, 0]);
  if (broken) plaque(k, 'repair', 0, y0 + 0.58, d / 2 + 0.04, 0.84, 0.32);
}

/** Копии одной сборки Kit: по сетке на материал, у каждой — count копий (одна отрисовка на материал, а не на деталь).
 *  tint — материал, который красится цветом копии (setColorAt) */
function instanced(k: Kit, count: number, tint?: string) {
  const keys = [...k.parts.keys()] as string[];
  return meshesOf(k).map((m, i) => { const im = new THREE.InstancedMesh(m.geometry, m.material, count); im.castShadow = m.castShadow; im.receiveShadow = true; im.frustumCulled = false; im.userData.hangs = true; im.raycast = () => {}; im.userData.tint = keys[i] === tint; return im; });
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
const place = (ims: THREE.InstancedMesh[], j: number, x: number, y: number, z: number, yaw = 0) => { M4.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), ONE); for (const im of ims) { im.setMatrixAt(j, M4); im.instanceMatrix.needsUpdate = true; } };
const paintOf = (ims: THREE.InstancedMesh[], j: number, c: string) => { for (const im of ims) if (im.userData.tint) { im.setColorAt(j, new THREE.Color(c)); im.instanceColor!.needsUpdate = true; } };

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
function Wheel() {
  const rotor = useRef<THREE.Group>(null!);
  const base = useMemo(() => { const k = new Kit(); makeWheelBase(k); return meshesOf(k); }, []);
  const rot = useMemo(() => { const k = new Kit(); makeRotor(k); return meshesOf(k); }, []);
  // кабины — копиями: рабочие и заколоченные; цвет эмали у каждой свой
  const cabs = useMemo(() => { const ok = Array.from({ length: FERRIS.n }, (_, i) => i).filter(i => !WHEEL_BROKEN.includes(i)), bad = [...WHEEL_BROKEN];
    const mk = (broken: boolean, n: number) => { const k = new Kit(); makeCabin(k, K('paint'), broken); return instanced(k, n, 'paint'); };
    const sets = [{ ids: ok, ims: mk(false, ok.length) }, { ids: bad, ims: mk(true, bad.length) }], paints = [PAL.coral, PAL.teal, PAL.mustard, mix(PAL.teal, PAL.cream, 0.5)];
    for (const st of sets) st.ids.forEach((i, j) => { paintOf(st.ims, j, pale(paints[i % 4], 0.25)); const [x, y, z] = cabinPivot(i, parkTime()); place(st.ims, j, W(x), y, z); });
    return sets; }, []);
  useEffect(() => () => { for (const m of [...base, ...rot]) m.geometry.dispose(); for (const st of cabs) for (const im of st.ims) { im.geometry.dispose(); im.dispose(); } }, [base, rot, cabs]);
  useFrame(({ camera }) => { const t = parkTime(); rotor.current.rotation.z = wheelTurn(t);
    for (const st of cabs) st.ids.forEach((i, j) => { const [x, y, z] = cabinPivot(i, t); place(st.ims, j, W(x), y, z);
      // кабина, сквозь которую смотрит камера стоящего внизу, на миг пропадает: её дно и стенки закрывали весь кадр. Своя кабина седока остаётся
      if (camera.position.y < 9 && Math.hypot(camera.position.x - W(x), camera.position.z - z) < 1.7 && camera.position.y < y + 0.6 && camera.position.y > y - 2.9 && net.sits[net.id]?.[6] !== `w:${i}`) for (const im of st.ims) im.setMatrixAt(j, GONE); }); });
  return <>
    {base.map((m, i) => <primitive key={i} object={m} />)}
    <group ref={rotor} position={[W(FERRIS.x), FERRIS.hub, FERRIS.z]} userData={{ hangs: true }}>{rot.map((m, i) => <primitive key={i} object={m} />)}</group>
    {cabs.flatMap((st, a) => st.ims.map((m, i) => <primitive key={`${a}-${i}`} object={m} />))}
  </>;
}

// ——— карусель ———
/** Лошадка лицом к +z, начало — пол под седоком (седло на 0,62): туловище, шея, голова, ноги в галопе, грива и хвост латунью */
function makeHorse(k: Kit, coat: Key) {
  k.add(K(coat), plain(new THREE.CapsuleGeometry(0.17, 0.5, 4, 10).rotateX(Math.PI / 2)), 0, 0.45, 0);
  rod(k, coat, [0, 0.52, 0.28], [0, 0.88, 0.47], 0.1, 8); k.add(K(coat), plain(new THREE.CapsuleGeometry(0.075, 0.22, 3, 8).rotateX(Math.PI / 2 + 0.55)), 0, 0.92, 0.6);
  for (const s of [-1, 1]) { k.cyl(K(coat), s * 0.04, 1.08, 0.5, 0.012, 0.09, 0.03, 5); rod(k, coat, [s * 0.09, 0.36, 0.22], [s * 0.09, 0.2, 0.42], 0.04, 6); rod(k, coat, [s * 0.09, 0.2, 0.42], [s * 0.09, 0.08, 0.36], 0.035, 6);
    rod(k, coat, [s * 0.09, 0.36, -0.24], [s * 0.09, 0.12, -0.42], 0.045, 6); rod(k, coat, [s * 0.09, 0.12, -0.42], [s * 0.09, 0.0, -0.34], 0.035, 6); }
  rod(k, 'gold', [0, 0.98, 0.44], [0, 0.66, 0.24], 0.035, 6); rod(k, 'gold', [0, 0.5, -0.38], [0, 0.18, -0.55], 0.045, 6);
  k.box('red', 0, 0.62, -0.02, 0.36, 0.05, 0.36); k.box('gold', 0, 0.63, -0.02, 0.38, 0.02, 0.08);
}
function Carousel() {
  const C = CAROUSEL, spin = useRef<THREE.Group>(null!);
  const deck = useMemo(() => { const k = new Kit(), D = C.deck;
    k.cyl('red', 0, D / 2, 0, C.r, D, C.r, 48); k.torus('gold', 0, D, 0, C.r, 0.04); disc(k, 'planks', 0, 0, C.r - 0.05, D + 0.005);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; k.box('gold', Math.cos(a) * (C.r + 0.01), D / 2, Math.sin(a) * (C.r + 0.01), 0.03, D - 0.1, 0.06, -a); }
    // середина: зеркальный барабан с органом, латунные лопатки
    k.cyl('cream', 0, D + 1.7, 0, 1.25, 3.4, 1.25, 24); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; k.box(i % 2 ? 'glass' : 'gold', Math.cos(a) * 1.27, D + 1.7, Math.sin(a) * 1.27, 0.04, 2.6, 0.5, -a); }
    // шесты лошадок от настила до тента
    for (let i = 0; i < HORSES; i++) { const out = i < C.nOut, kk = out ? i / C.nOut : (i - C.nOut + 0.5) / C.nIn, a = kk * TAU, rr = out ? C.outer : C.inner; k.cyl('gold', Math.cos(a) * rr, (D + 3.6) / 2, Math.sin(a) * rr, 0.035, 3.6 - D, 0.035, 8); }
    // тент: подзор с фестонами, конус полосами, наверху латунный шпиль с флажком
    k.cyl('mustard', 0, 3.75, 0, C.r + 0.25, 0.5, C.r + 0.25, 48, undefined, true);
    for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; k.sphere(i % 2 ? 'lampN' : 'goldN', Math.cos(a) * (C.r + 0.27), 3.52, Math.sin(a) * (C.r + 0.27), 0.07); }
    k.add(K('stripe'), plain(new THREE.ConeGeometry(C.r + 0.3, C.roofH - 4, 24, 1, true)), 0, 4 + (C.roofH - 4) / 2, 0);
    k.cyl('gold', 0, C.roofH + 0.4, 0, 0.04, 0.8, 0.08, 8); k.sphere('gold', 0, C.roofH + 0.85, 0, 0.12); k.box('red', 0.25, C.roofH + 0.6, 0, 0.4, 0.25, 0.02);
    k.cyl('cream', 0, 3.55, 0, C.r + 0.2, 0.12, C.r + 0.2, 48);   // потолок под тентом
    return meshesOf(k); }, [C]);
  // лошадки — копиями одной сборки: эмаль у каждой своего цвета (белые, голубые, горчичные)
  const horses = useMemo(() => { const k = new Kit(); makeHorse(k, 'paint'); const ims = instanced(k, HORSES, 'paint');
    for (let i = 0; i < HORSES; i++) { paintOf(ims, i, i % 5 === 3 ? pale(PAL.mustard, 0.2) : i % 4 === 1 ? pale(mix(PAL.teal, PAL.navy, 0.3), 0.35) : pale(PAL.cream, 0.5)); const h = horse(i, parkTime()); place(ims, i, W(h.x), C.deck + 0.35 + h.lift, h.z, h.yaw); }
    return ims; }, [C]);
  useEffect(() => () => { for (const m of deck) m.geometry.dispose(); for (const im of horses) { im.geometry.dispose(); im.dispose(); } }, [deck, horses]);
  useFrame(() => { const t = parkTime(); spin.current.rotation.y = -carouselTurn(t);
    for (let i = 0; i < HORSES; i++) { const h = horse(i, t); place(horses, i, W(h.x), C.deck + 0.35 + h.lift, h.z, h.yaw); } });
  return <>
    <group ref={spin} position={[W(C.x), 0, C.z]}>{deck.map((m, i) => <primitive key={i} object={m} />)}</group>
    {horses.map((m, i) => <primitive key={i} object={m} />)}
  </>;
}

// ——— детская площадка ———
function makePlayground(k: Kit) {
  const G = PLAYGROUND, x = W(G.x), z = G.z, [sw, sd] = G.sand;
  // песочница: бортик досками, сиденья-доски по углам, внутри песок; грибок с красной шляпкой в белый горох
  for (const s of [-1, 1]) { k.box('planks', x + s * (sw / 2 - 0.12), 0.2, z, 0.24, 0.4, sd); k.box('planks', x, 0.2, z + s * (sd / 2 - 0.12), sw - 0.48, 0.4, 0.24); }
  for (const [sx, sz] of [[-1, -1], [1, 1]]) k.box('planks', x + sx * (sw / 2 - 0.4), 0.42, z + sz * (sd / 2 - 0.4), 0.7, 0.05, 0.7, Math.PI / 4);
  k.box('sand', x, 0.15, z, sw - 0.46, 0.3, sd - 0.46); k.sphere('sand', x + 0.9, 0.2, z - 0.6, 0.45, true); k.sphere('sand', x - 0.7, 0.24, z + 0.8, 0.3, true);
  k.cyl('red', x + 1.1, 0.42, z + 0.5, 0.11, 0.22, 0.08, 10); k.box('teal', x + 0.7, 0.33, z + 0.9, 0.06, 0.04, 0.5, 0.4);   // ведёрко и совок
  k.cyl('cream', x, 1.2, z, 0.09, 2.4, 0.1, 10); k.add('red', plain(new THREE.ConeGeometry(1.7, 0.75, 20, 1, true)), x, 2.62, z); k.cyl('cream', x, 2.25, z, 1.68, 0.04, 1.68, 20);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = 0.45 + (i % 3) * 0.4; k.sphere('cream', x + Math.cos(a) * rr, 2.95 - rr * 0.44 + 0.04, z + Math.sin(a) * rr, 0.09); }
  plaque(k, 'sandSign', x - 0.6, 0.56, z - sd / 2 - 0.015, 0.9, 0.3, Math.PI);   // табличка на северном бортике
  // качели: две А-образные стойки, перекладина; сиденья — в Swings
  for (const s of [-1, 1]) for (const f of [-1, 1]) rod(k, 'teal', [W(G.swing[0] + s * 1.6), 0, G.swing[1] + f * 0.7], [W(G.swing[0] + s * 1.6), G.swingH + 0.1, G.swing[1]], 0.05);
  rod(k, 'teal', [W(G.swing[0] - 1.7), G.swingH + 0.08, G.swing[1]], [W(G.swing[0] + 1.7), G.swingH + 0.08, G.swing[1]], 0.06);
  // горка: башенка с площадкой и крышей-домиком, лесенка с севера, скат на юг
  { const sx = W(G.slide[0]), sz = G.slide[1] - 0.6, h = 1.5;
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('mustard', sx + a * 0.5, 1.1, sz + b * 0.5, 0.05, 2.2, 0.05, 8);
    k.box('planks', sx, h, sz, 1.05, 0.08, 1.05); for (const a of [-1, 1]) k.box('teal', sx + a * 0.52, h + 0.35, sz, 0.04, 0.5, 1.0);
    k.add('red', plain(new THREE.ConeGeometry(0.85, 0.6, 4, 1)).rotateY(Math.PI / 4), sx, 2.5, sz);
    for (let i = 0; i < 5; i++) k.box('steel', sx, 0.3 + i * 0.3, sz - 0.62, 0.6, 0.04, 0.06); for (const a of [-1, 1]) k.box('steel', sx + a * 0.3, 0.75, sz - 0.62, 0.04, 1.5, 0.05);
    const L = Math.hypot(2.5, h - 0.25), ang = Math.atan2(h - 0.25, 2.5);
    k.add('steel', new THREE.BoxGeometry(0.62, 0.04, L), sx, (h + 0.25) / 2, sz + 0.5 + 1.25, [ang, 0, 0]); for (const a of [-1, 1]) k.add('teal', new THREE.BoxGeometry(0.04, 0.18, L), sx + a * 0.31, (h + 0.25) / 2 + 0.08, sz + 0.5 + 1.25, [ang, 0, 0]); }
}
function Swings() {
  const G = PLAYGROUND, seats = useRef<(THREE.Group | null)[]>([]);
  const parts = useMemo(() => [0, 1].map(() => { const k = new Kit(); for (const s of [-1, 1]) k.cyl('steel', s * 0.22, -G.chain / 2, 0, 0.012, G.chain, 0.012, 4); k.box('planks', 0, -G.chain, 0, 0.52, 0.05, 0.24); k.box('red', 0, -G.chain + 0.03, 0, 0.5, 0.02, 0.22); return k.meshes(); }), [G]);
  useFrame(() => { const t = parkTime(); for (let s = 0; s < 2; s++) { const g = seats.current[s]; if (g) g.rotation.x = -swingAt(s, t).ang; } });
  return <>{parts.map((ms, s) => <group key={s} ref={g => { seats.current[s] = g; }} position={[W(G.swing[0] + (s ? 0.75 : -0.75)), G.swingH, G.swing[1]]} userData={{ hangs: true }}>{ms.map((m, j) => <primitive key={j} object={m} />)}</group>)}</>;
}

// ——— деревья ———
/** Крона: шар с буграми (шум по нормали), низ темнее — тень внутри кроны. Цвет — в вершинах, зерно листвы — в фактуре */
function crown(r: number, sy: number, seed: number, dark: string, light: string, bumps = 0.18) {
  const base = new THREE.Color(mix(PAL.hedge, PAL.lawn, 0.35)), rel = (h: string) => { const c = new THREE.Color(h); return new THREE.Color(c.r / base.r, c.g / base.g, c.b / base.b); };
  const g = new THREE.IcosahedronGeometry(r, 3), p = g.attributes.position, rr = rnd(seed), ph = [rr() * 9, rr() * 9, rr() * 9], c = new Float32Array(p.count * 3), A = rel(dark), B = rel(light), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)), n = v.clone().normalize();
    const k = 1 + bumps * (Math.sin(n.x * 5 + ph[0]) * Math.sin(n.y * 4 + ph[1]) * Math.sin(n.z * 5 + ph[2]) + 0.5 * Math.sin(n.x * 11 + n.z * 9 + ph[1]));
    v.multiplyScalar(k); v.y *= sy; p.setXYZ(i, v.x, v.y, v.z); tmp.copy(A).lerp(B, Math.min(1, Math.max(0, (n.y + 1) / 2 * 0.85 + (k - 1) * 1.5))); c.set([tmp.r, tmp.g, tmp.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getZ(i), p.getX(i)) * r, p.getY(i)); return g;
}
const merge = (gs: THREE.BufferGeometry[]) => { const out = gs.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) n.deleteAttribute(a); if (!n.attributes.color) { const c = new Float32Array(n.attributes.position.count * 3).fill(1); n.setAttribute('color', new THREE.BufferAttribute(c, 3)); } return n; });
  let v = 0; for (const g of out) v += g.attributes.position.count; const pos = new Float32Array(v * 3), nor = new Float32Array(v * 3), uv = new Float32Array(v * 2), col = new Float32Array(v * 3); let o = 0;
  for (const g of out) { pos.set(g.attributes.position.array as Float32Array, o * 3); nor.set(g.attributes.normal.array as Float32Array, o * 3); uv.set(g.attributes.uv.array as Float32Array, o * 2); col.set(g.attributes.color.array as Float32Array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeBoundingSphere(); return g; };
/** Три породы деревьев без шаров-яиц (#192): раскидистая липа, многоярусный парковый клён (вместо круглого яйца на палке!) и стройный тополь */
function treeGeos(kind: TreeKind): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const dark = PAL.leafDark, mid = PAL.hedge, light = mix(PAL.lawn, PAL.mustard, 0.2), fresh = PAL.lawn;
  if (kind === 'linden') {
    const trunk = merge([
      new THREE.CylinderGeometry(0.16, 0.24, 2.2, 9).translate(0, 1.1, 0),
      new THREE.CylinderGeometry(0.11, 0.16, 1.4, 8).rotateZ(0.08).translate(0.06, 2.7, 0),
      new THREE.CylinderGeometry(0.06, 0.11, 1.9, 7).rotateZ(0.62).translate(0.58, 3.25, 0.1),
      new THREE.CylinderGeometry(0.06, 0.11, 1.8, 7).rotateZ(-0.56).rotateY(2.1).translate(-0.36, 3.2, 0.45),
      new THREE.CylinderGeometry(0.055, 0.1, 1.7, 7).rotateZ(-0.52).rotateY(-1.8).translate(-0.22, 3.35, -0.52),
      new THREE.CylinderGeometry(0.05, 0.09, 1.4, 7).rotateZ(0.45).rotateY(1.1).translate(0.28, 3.85, -0.35),
    ]);
    const cr = merge([
      crown(1.45, 0.72, 1, dark, fresh, 0.24).translate(0.05, 4.35, 0),
      crown(1.18, 0.75, 2, dark, light, 0.24).translate(1.15, 3.85, 0.42),
      crown(1.12, 0.78, 3, dark, mid, 0.25).translate(-1.05, 3.9, -0.42),
      crown(1.08, 0.76, 4, dark, fresh, 0.23).translate(-0.35, 3.75, 1.05),
      crown(1.02, 0.74, 5, dark, light, 0.24).translate(0.45, 3.8, -1.02),
      crown(1.0, 0.8, 11, mid, light, 0.22).translate(-0.3, 5.2, 0.28),
      crown(0.88, 0.78, 12, mid, light, 0.22).translate(0.6, 5.0, -0.25),
    ]);
    return [trunk, cr];
  }
  if (kind === 'maple') {
    // парковый раскидистый клён на аллее и в партерах: искривлённый ствол с 4 ветвями и 7 разноуровневыми ярусами листвы (без «яиц»!)
    const trunk = merge([
      new THREE.CylinderGeometry(0.14, 0.21, 1.9, 9).rotateZ(-0.06).translate(-0.04, 0.95, 0),
      new THREE.CylinderGeometry(0.1, 0.14, 1.25, 8).rotateZ(0.1).translate(0.02, 2.35, 0.02),
      new THREE.CylinderGeometry(0.05, 0.09, 1.55, 7).rotateZ(0.68).translate(0.52, 2.85, 0.12),
      new THREE.CylinderGeometry(0.05, 0.09, 1.5, 7).rotateZ(-0.62).rotateY(2.2).translate(-0.35, 2.8, 0.4),
      new THREE.CylinderGeometry(0.045, 0.085, 1.45, 7).rotateZ(-0.55).rotateY(-1.9).translate(-0.22, 2.95, -0.44),
      new THREE.CylinderGeometry(0.045, 0.08, 1.3, 7).rotateZ(0.42).rotateY(0.8).translate(0.3, 3.35, -0.26),
    ]);
    const cr = merge([
      crown(1.22, 0.68, 21, dark, fresh, 0.26).translate(0, 3.65, 0),
      crown(1.02, 0.66, 22, dark, light, 0.26).translate(1.02, 3.3, 0.34),
      crown(0.98, 0.7, 23, dark, mid, 0.25).translate(-0.92, 3.38, -0.38),
      crown(0.94, 0.68, 24, dark, fresh, 0.26).translate(-0.28, 3.22, 0.92),
      crown(0.9, 0.7, 25, dark, light, 0.24).translate(0.4, 3.3, -0.88),
      crown(0.92, 0.74, 26, mid, light, 0.24).translate(-0.2, 4.45, 0.18),
      crown(0.76, 0.72, 27, mid, light, 0.25).translate(0.48, 4.3, -0.2),
    ]);
    return [trunk, cr];
  }
  // стройный многоярусный тополь у стен Выставки (составная крона из 4 ярусов и ветвей, не гладкий кокон)
  const trunk = merge([
    new THREE.CylinderGeometry(0.11, 0.19, 3.1, 8).translate(0, 1.55, 0),
    new THREE.CylinderGeometry(0.05, 0.08, 1.3, 6).rotateZ(0.32).translate(0.24, 3.1, 0.08),
    new THREE.CylinderGeometry(0.05, 0.08, 1.2, 6).rotateZ(-0.3).rotateY(2.1).translate(-0.15, 3.3, 0.18),
  ]);
  const cr = merge([
    crown(0.98, 1.15, 6, dark, mid, 0.24).translate(0, 3.1, 0),
    crown(0.92, 1.25, 7, dark, fresh, 0.24).translate(0.18, 4.35, -0.1),
    crown(0.78, 1.25, 8, mid, light, 0.22).translate(-0.14, 5.55, 0.14),
    crown(0.56, 1.15, 9, mid, light, 0.22).translate(0.05, 6.65, 0),
  ]);
  return [trunk, cr];
}
/** Те же клёны вне города: крона стянутой копией, [x, y, z, масштаб] — Убежище 12 */
export function parkTree(list: [number, number, number, number][]) {
  const PMs = PMT(), [tg, cg] = treeGeos('maple'), out = new THREE.Group();
  for (const [g, m] of [[tg, PMs.bark], [clusterSimplify(cg, 0.2), PMs.leaf]] as [THREE.BufferGeometry, THREE.Material][]) { const im = new THREE.InstancedMesh(g, m, list.length); list.forEach(([x, y, z, s], i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 2.1), new THREE.Vector3(s, s, s)))); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.raycast = () => {}; out.add(im); }
  return out;
}
function Trees() {
  const ms = useMemo(() => {
    const PMs = PMT(), by: Record<TreeKind, [number, number][]> = { linden: [], poplar: [], maple: [] }; for (const [x, z] of TOPIARY) by[treeKind(x, z)].push([x, z]);
    const r = rnd(11), out: LodInstances[] = [], q = new THREE.Quaternion();
    for (const kind of Object.keys(by) as TreeKind[]) { const list = by[kind]; if (!list.length) continue; const [tg, cg] = treeGeos(kind);
      const at = list.map(([x, z]) => { const s = 0.88 + r() * 0.26; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * TAU); return new THREE.Matrix4().compose(new THREE.Vector3(W(x), 0, z), q, new THREE.Vector3(s, s, s)); });
      out.push(new LodInstances([[tg, cg], [tg, clusterSimplify(cg, 0.3)]], [PMs.bark, PMs.leaf], at, [60, 526])); }   // дальше 60 м крона — стянутая копия
    return out; }, []);
  return <Lods lods={ms} />;
}

// ——— сквер Дирекции ———
/** Памятник Главному конструктору: гранитный постамент с латунной доской, бронзовая фигура в пальто, правая рука поднимает
 *  модель Шпиля, левая прижимает свиток чертежей; вокруг — клумба, гранитное кольцо и дорожки к проходам в изгороди (чистые высоты без мерцания — #195) */
function makeDirector(k: Kit) {
  const D = DIRECTOR_SQ, x = W(D.x), z = D.z, [x0, x1, z0, z1] = [-20, -6, -24, -2];
  // непересекающиеся кольца на y = 0.055 (зазор 2.5 см над газоном 0.03)
  disc(k, 'slabDark', x, z, D.bed + 0.25, 0.055, D.bed, 48);
  disc(k, 'slab', x, z, D.ring, 0.055, D.bed + 0.25, 48);
  disc(k, 'slabDark', x, z, D.ring + 0.22, 0.055, D.ring, 48);
  disc(k, 'flowers', x, z, D.bed, 0.055, 0, 40);
  // дорожки от проходов в изгороди к кольцу (встык к внешнему краю кольца, без наложения!)
  k.ground(K('slab'), W(x0 + 0.2), z - 0.9, W(D.x - D.ring - 0.22), z + 0.9, 0.055); k.ground(K('slab'), W(D.x + D.ring + 0.22), z - 0.9, W(x1 - 0.2), z + 0.9, 0.055);
  k.ground(K('slab'), x - 0.9, z0 + 0.2, x + 0.9, z - D.ring - 0.22, 0.055); k.ground(K('slab'), x - 0.9, z + D.ring + 0.22, x + 0.9, z1 - 0.2, 0.055);
  // постамент
  const p = D.plinth, H = D.plinthH; k.box(K('granite'), x, 0.15, z, p + 0.5, 0.3, p + 0.5); k.box(K('granite'), x, 0.3 + (H - 0.5) / 2, z, p, H - 0.5, p); k.box(K('granite'), x, H - 0.1, z, p + 0.2, 0.2, p + 0.2);
  k.box('gold', x, 1.1, z + p / 2 + 0.01, 0.9, 0.5, 0.02);
  // фигура (бронза), лицом на юг — к Шпилю и аллее
  const b = H, bz = (dz: number) => z + dz;
  for (const s of [-1, 1]) k.cyl(K('bronze'), x + s * 0.13, b + 0.45, bz(0), 0.09, 0.9, 0.11, 10);
  k.cyl(K('bronze'), x, b + 0.75, bz(0), 0.26, 0.9, 0.38, 14);   // полы пальто
  k.cyl(K('bronze'), x, b + 1.42, bz(0), 0.24, 0.6, 0.22, 14); k.sphere(K('bronze'), x, b + 1.88, bz(0), 0.15);
  rod(k, 'bronze', [x + 0.24, b + 1.62, z], [x + 0.36, b + 2.35, z + 0.05], 0.06, 8);   // правая рука вверх
  k.cyl('gold', x + 0.37, b + 2.62, z + 0.05, 0.02, 0.5, 0.11, 8); k.sphere('gold', x + 0.37, b + 2.9, z + 0.05, 0.07);
  rod(k, 'bronze', [x - 0.24, b + 1.62, z], [x - 0.3, b + 1.2, z + 0.18], 0.055, 8); k.cyl(K('bronze'), x - 0.28, b + 1.18, z + 0.22, 0.06, 0.55, 0.06, 8, [0, 0, 1.3]);
}

// ——— стриженые кусты ———
/** Живая изгородь: брусок со скруглёнными кромками, бока и верх в буграх подстриженной листвы (#100: «кусты кубами»).
 *  UV в метрах: зерно стрижки не тянется вдоль длинной изгороди */
export function hedgeGeo(w: number, h: number, d: number, seed = 1) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(0.16, h / 2.5, Math.min(w, d) / 2.5)), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, r = rnd(seed), ph = r() * 9;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.035 * (Math.sin(x * 3.1 + ph) * Math.sin(z * 2.7 + y * 4 + ph) + 0.6 * Math.sin((x + z) * 7.3));
    p.setXYZ(i, x + n.getX(i) * k, y + Math.max(0, n.getY(i)) * k, z + n.getZ(i) * k); uv.setXY(i, Math.abs(n.getX(i)) > 0.6 ? z : x, Math.abs(n.getY(i)) > 0.6 ? z : y); }
  g.computeVertexNormals(); return plain(g);
}
/** Куст-подушка в вазе: приплюснутый бугристый шар */
export function shrubGeo(r: number, seed = 1) {
  const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position, uv = g.attributes.uv, rr = rnd(seed), ph = rr() * 9;
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)), nn = v.clone().normalize(), k = 1 + 0.12 * Math.sin(nn.x * 6 + ph) * Math.sin(nn.z * 5 + nn.y * 3);
    v.multiplyScalar(k); v.y = Math.max(v.y * 0.75, -r * 0.2); p.setXYZ(i, v.x, v.y, v.z); uv.setXY(i, Math.atan2(v.z, v.x) * r, v.y); }
  g.computeVertexNormals(); return plain(g);
}

// ——— клумбы газонов у «Дружбы» (#136: «улучши парк» — газон у Автоматов был плоским зелёным полем) ———
function makeBeds(k: Kit) {
  for (const [x, z, rx, rz] of FLOWER_BEDS) { const sx = rx / rz;
    const curb = new THREE.LatheGeometry([[rz - 0.02, 0], [rz + 0.18, 0], [rz + 0.18, 0.13], [rz + 0.12, 0.17], [rz - 0.08, 0.17], [rz - 0.08, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 48);
    k.add(K('granite'), plain(curb.scale(sx, 1, 1)), W(x), 0, z);
    const soil = new THREE.LatheGeometry([[0, 0.14], [rz * 0.5, 0.16], [rz - 0.08, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 40);
    k.add('dirt', plain(soil.scale(sx, 1, 1)), W(x), 0, z);
    k.cyl('cream', W(x), 0.4, z, 0.22, 0.5, 0.3, 12); k.cyl('cream', W(x), 0.78, z, 0.5, 0.28, 0.3, 14); k.torus('cream', W(x), 0.92, z, 0.48, 0.04, [Math.PI / 2, 0, 0]);
    k.add('hedge', shrubGeo(0.48, x * 3 + z), W(x), 1.08, z); }
}
/** Цветы клумб: два кольца газании (внешнее гуще), между ними — низкие кустики */
function bedFlowers() {
  const fl: InstP[] = [], sh: InstP[] = [], r = rnd(136);
  for (const [x, z, rx, rz] of FLOWER_BEDS) for (const [k, list, step, sc] of [[0.82, fl, 0.55, 1.25], [0.55, sh, 1.3, 0.55], [0.3, fl, 0.6, 1.1]] as const) {
    const a = rx * k, b = rz * k, per = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))), n = Math.max(6, Math.round(per / step));
    for (let i = 0; i < n; i++) { const t = i / n * TAU; (list as InstP[]).push([W(x + Math.cos(t) * a), z + Math.sin(t) * b, r() * TAU, sc * (0.85 + r() * 0.3), 0.14]); } }
  return { fl, sh };
}
function Beds() {
  const { fl, sh } = useMemo(bedFlowers, []);
  return <><Inst name="flower_gazania" list={fl} shadow={false} /><Inst name="shrub_02" list={sh} /></>;
}

// ——— пол аллеи, круглая площадь Карусели и новые парковые объекты (#192, #195) ———
/** Аллея от Арки — гранитные плиты и кайма ВСТЫК на y=0.04 (без нахлёста, ниже круга «Дружбы» 0.06 на 2 см — ноль z-fighting!) */
function makeAlley(k: Kit) {
  const A = P.alley;
  k.ground(K('slab'), W(-A.w / 2 + 0.7), A.z0, W(A.w / 2 - 0.7), A.z1 + 4, 0.04);
  k.ground(K('slabDark'), W(-A.w / 2), A.z0, W(-A.w / 2 + 0.7), A.z1 + 4, 0.04);
  k.ground(K('slabDark'), W(A.w / 2 - 0.7), A.z0, W(A.w / 2), A.z1 + 4, 0.04);
  // круглая набережная площадь вокруг Карусели (на y=0.06 — зазор 2 см над дорожками 0.04)
  const cx = W(CAROUSEL.x), cz = CAROUSEL.z;
  disc(k, 'slab', cx, cz, 8.2, 0.06, CAROUSEL.r - 0.1, 56);
  disc(k, 'slabDark', cx, cz, 8.75, 0.06, 8.2, 56);
}
/** Новые осмысленные парковые объекты (#192): беседка-ротонда, парковые часы-башенка, питьевые фонтанчики, перголы с зеленью и парковые фонари */
function makeParkDecor(k: Kit) {
  // 1. Беседка-ротонда в стиле 50-х (PARK_GAZEBO): 2 ступени, 6 колонн, купол со шпилем, круговая скамья и фонарь
  { const G = PARK_GAZEBO, x = W(G.x), z = G.z, r = G.r;
    k.cyl(K('granite'), x, 0.09, z, r + 0.45, 0.18, r + 0.45, 24);
    k.cyl(K('marble'), x, 0.24, z, r + 0.12, 0.14, r + 0.12, 24);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, px = x + Math.cos(a) * (r - 0.2), pz = z + Math.sin(a) * (r - 0.2);
      k.box(K('granite'), px, 0.42, pz, 0.34, 0.24, 0.34);
      k.cyl(K('marble'), px, 1.75, pz, 0.12, 2.42, 0.14, 12);
      k.cyl('gold', px, 2.98, pz, 0.19, 0.12, 0.14, 12);
      // балюстрада-ограда между пролётами (оставляем 2 широких прохода к западу и югу)
      if (i !== 2 && i !== 3 && i !== 1) {
        const b = (i + 1) / 6 * TAU, mx = x + Math.cos((a + b) / 2) * (r - 0.2), mz = z + Math.sin((a + b) / 2) * (r - 0.2);
        const len = 2 * (r - 0.2) * Math.sin(TAU / 12);
        k.box('white', mx, 1.02, mz, len, 0.08, 0.14, -(a + b) / 2 + Math.PI / 2);
        k.box('planks', mx - Math.cos((a + b) / 2) * 0.22, 0.68, mz - Math.sin((a + b) / 2) * 0.22, len - 0.1, 0.06, 0.36, -(a + b) / 2 + Math.PI / 2);
        for (let q = -2; q <= 2; q++) { const ang = a + (b - a) * (q + 3) / 6; k.cyl('white', x + Math.cos(ang) * (r - 0.2), 0.66, z + Math.sin(ang) * (r - 0.2), 0.035, 0.66, 0.035, 6); }
      }
    }
    // антаблемент и купол беседки со шпилем + тёплая лампа внутри
    k.cyl('white', x, 3.16, z, r + 0.2, 0.26, r + 0.14, 24);
    k.torus('gold', x, 3.05, z, r + 0.18, 0.04, [Math.PI / 2, 0, 0]);
    k.sphere('paintTeal', x, 3.28, z, r * 0.88, true);
    k.cyl('gold', x, 3.28 + r * 0.88 + 0.26, z, 0.04, 0.56, 0.08, 8);
    k.sphere('gold', x, 3.28 + r * 0.88 + 0.58, z, 0.11);
    k.cyl('dark', x, 2.95, z, 0.018, 0.5, 0.018, 6); k.sphere(K('cabLamp'), x, 2.66, z, 0.16);
  }
  // 2. Уличные парковые часы-башенка на парадном входе в Парк Чудес (PARK_CLOCK)
  { const [cx0, cz] = PARK_CLOCK, x = W(cx0);
    k.box(K('granite'), x, 0.22, cz, 0.9, 0.44, 0.9);
    k.box(K('marble'), x, 0.56, cz, 0.72, 0.24, 0.72);
    k.cyl('dark', x, 1.95, cz, 0.14, 2.55, 0.2, 12);
    for (const y of [1.2, 2.95]) k.cyl('gold', x, y, cz, 0.22, 0.08, 0.22, 12);
    k.box('dark', x, 3.55, cz, 0.82, 0.82, 0.82);
    k.box('gold', x, 4.0, cz, 0.92, 0.1, 0.92);
    k.add('paintTeal', plain(new THREE.ConeGeometry(0.62, 0.55, 4).rotateY(Math.PI / 4)), x, 4.32, cz);
    k.sphere(K('cabLamp'), x, 4.68, cz, 0.13);
    // 4 циферблата (09:47) на все стороны света
    for (const [dx, dz, ry] of [[0, 0.42, 0], [0, -0.42, Math.PI], [0.42, 0, Math.PI / 2], [-0.42, 0, -Math.PI / 2]] as const) {
      k.add(K('clockFace'), new THREE.CircleGeometry(0.35, 24), x + dx, 3.55, cz + dz, [0, ry, 0]);
    }
  }
  // 3. Питьевые фонтанчики (DRINK_FOUNTAINS): гранитная тумба, мраморная чаша, латунный краник и струйка воды
  for (const [fx, fz] of DRINK_FOUNTAINS) { const x = W(fx);
    k.cyl(K('granite'), x, 0.12, fz, 0.34, 0.24, 0.36, 12);
    k.cyl(K('marble'), x, 0.54, fz, 0.18, 0.62, 0.22, 12);
    k.cyl(K('marble'), x, 0.92, fz, 0.36, 0.18, 0.2, 16);
    disc(k, 'water', x, fz, 0.3, 1.0, 0, 16);
    k.cyl('gold', x + 0.18, 1.04, fz, 0.02, 0.1, 0.02, 8);
    k.cyl(K('jet'), x + 0.08, 1.12, fz, 0.012, 0.16, 0.018, 6, [0, 0, 0.65]);
  }
  // 4. Перголы с вьющейся зеленью и скамейкой (PARK_PERGOLAS)
  for (const [px, pz, ry] of PARK_PERGOLAS) {
    const c = Math.cos(ry), s2 = Math.sin(ry), at = (u: number, v: number): [number, number] => [W(px + u * c + v * s2), pz - u * s2 + v * c];
    for (const sx of [-1.45, 1.45]) for (const sz of [-0.9, 0.9]) { const [cx, cz] = at(sx, sz); k.box(K('granite'), cx, 0.18, cz, 0.3, 0.36, 0.3, ry); k.box('white', cx, 1.5, cz, 0.18, 2.35, 0.18, ry); }
    for (const sz of [-0.9, 0.9]) { const [cx, cz] = at(0, sz); k.box('planks', cx, 2.74, cz, 3.4, 0.14, 0.16, ry); }
    for (let u = -1.6; u <= 1.61; u += 0.4) { const [cx, cz] = at(u, 0); k.box('planks', cx, 2.86, cz, 0.08, 0.1, 2.3, ry); }
    // зелёные шапки вьющегося плюща сверху перголы
    for (const [u, v, rad] of [[-1.1, -0.5, 0.45], [-0.2, 0.4, 0.52], [0.8, -0.3, 0.48], [1.2, 0.5, 0.42]] as const) { const [cx, cz] = at(u, v); k.add('hedge', shrubGeo(rad, px + u * 7 + v), cx, 2.98, cz); }
    // уютная парковая скамейка внутри перголы (спинка опирается на задние стойки ножек)
    const [bx, bz] = at(0, 0);
    k.box('planks', bx, 0.45, bz, 2.1, 0.06, 0.5, ry); k.box('planks', bx - s2 * 0.22, 0.72, bz - c * 0.22, 2.1, 0.36, 0.06, ry);
    for (const u of [-0.85, 0.85]) {
      const [lx, lz] = at(u, 0); k.box('dark', lx, 0.22, lz, 0.08, 0.44, 0.52, ry);
      const [rx, rz] = at(u, -0.22); k.box('dark', rx, 0.52, rz, 0.07, 0.68, 0.07, ry);
    }
  }
  // 5. Парковые фонари вдоль новой аллеи к Тиру и Электродрому + гирлянда над дорожкой к Тиру
  const parkLamps: [number, number][] = [[34.2, 91.5], [41.8, 91.5], [34.2, 96.2], [41.8, 96.2], [49.5, 88.8], [62.5, 88.8]];
  for (const [lx0, lz] of parkLamps) { const x = W(lx0);
    k.cyl('dark', x, 0.25, lz, 0.18, 0.5, 0.14, 10); k.cyl('gold', x, 0.52, lz, 0.15, 0.05, 0.15, 10);
    k.cyl('dark', x, 2.3, lz, 0.06, 3.6, 0.08, 8); k.sphere(K('cabLamp'), x, 4.18, lz, 0.22);
  }
  for (const lz of [91.5, 96.2]) {
    rod(k, 'dark', [W(34.2), 4.0, lz], [W(41.8), 4.0, lz], 0.015, 4);
    for (let i = 1; i <= 7; i++) k.sphere(K(i % 2 ? 'chaseA' : 'chaseB'), W(34.2 + i * 7.6 / 8), 3.92 - Math.sin(i / 8 * Math.PI) * 0.25, lz, 0.055);
  }
}

export function PlateauPark() {
  const built = useMemo(() => { const k = new Kit(), jets: THREE.BufferGeometry[] = [], sheets: THREE.BufferGeometry[] = [], splash: Splash[] = [];
    makeAlley(k); makeFountains(k, jets, sheets, splash); makePlayground(k); makeKometa(k); makeDirector(k); makeIcecream(k); makeTir(k); makeElectro(k); makeBeds(k); makeParkDecor(k);
    const PMs = PMT(), jm = new THREE.Mesh(merge(jets), PMs.jet), sm = new THREE.Mesh(merge(sheets), PMs.sheet);
    for (const m of [jm, sm]) { m.raycast = () => {}; m.userData.passable = true; m.userData.hangs = true; m.renderOrder = 2; }
    return { meshes: meshesOf(k), jm, sm, splash }; }, []);
  useEffect(() => () => { for (const m of [...built.meshes, built.jm, built.sm]) m.geometry.dispose(); }, [built]);
  const spray = useSplash(built.splash), sound = useFountainSound([[W(DRUZHBA.x), DRUZHBA.z, DRUZHBA.r], ...P.fountains.map(x => [W(x), Pr.z, PROSPECT_FOUNTAIN.r] as [number, number, number])]);
  useFrame(() => {
    const t = parkTime(), T = PMT().textures, c = performance.now() / 1000;
    T.ripple.offset.set(c * 0.05, c * 0.033); T.jetT.offset.x = -c * 1.6; T.sheetT.offset.y = c * 0.9;
    spray.step(c); sound();
    // огни Парка: ночью горят (гирлянды вперебежку, подводная подсветка фонтана), днём — стекло, без тока — гаснут
    { const M = PMT(), dark = parkDark(f => net.legends.flags[f]), n = dark ? 0 : SKY.night, ph = Math.floor(c * 2.5) % 2;
      M.chaseA.emissiveIntensity = n * (ph ? 3.2 : 0.7); M.chaseB.emissiveIntensity = n * (ph ? 0.7 : 3.2); M.cabLamp.emissiveIntensity = 0.25 + n * 2.2;
      M.poolGlow.emissiveIntensity = dark ? 0 : 0.45 + n * 2.4;
      M.spark.emissiveIntensity = electroMoving(t) && t > 0 && Math.sin(c * 31) > 0.6 ? 4 + n * 4 : 0; }
    // едущие седоки: место на кабине, лошадке или качелях — по тому же времени, что и сервер (Game.tsx берёт его из net.sits)
    for (const s of Object.values(net.sits)) { if (!s[6] || s[6].startsWith('h:')) continue; const q = parkSeat(s[6], t); if (q) { s[0] = q.x; s[1] = q.y; s[2] = q.z; s[3] = q.h; s[4] = q.yaw; } }
  });
  return <>
    {built.meshes.map((m, i) => <primitive key={i} object={m} />)}
    <primitive object={built.jm} /><primitive object={built.sm} /><primitive object={spray.pts} />
    <Wheel /><Carousel /><Swings /><Trees /><Ducks /><Electro /><Beds />
  </>;
}
