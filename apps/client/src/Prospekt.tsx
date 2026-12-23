// Проспект Республик снаружи (поток city/prospect, 20.12.2026): павильоны отдыха с планом Выставки на месте трамвайных остановок
// (трамвай и рельсы убраны, #145, #163), гранитные полосы вдоль газона, фонари-торшеры, подъезды павильонов к дверям залов —
// «Космос» с козырьком и ковром (#147), портик и парадная ось Шпиля (#154), подъезд зала автоматов с бегущими огнями, зазывалами
// и рекламным щитом подальше от фасада (#138–#140), кафе «Луна» и «Родник» с залом, куда входят (#153, #161), поликлиника
// «Здоровье» (#168), «Изобилие» — закрыто на учёт (#094). Числа и столкновения — packages/shared/src/legends/prospekt.ts.
// Документ: docs/locations/progress-audit/prospekt.md
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  PLATEAU, PROSPECT_SHOPS, PROSPECT_LAMPS, ALLEY_LAMPS, ALLEY_LAMP_X, REST_PAVILIONS, PAV, COSMOS_DOOR, SPIRE_COLS, SPIRE_PORTICO, SPIRE_TORCH, SPIRE_AXIS,
  PLATEAU_BOXES, ARCH_BOOTHS, ARCH_KASSY, ARCH_PLAZA, KASSA, TRAM_WRECK, DUMP_SIGN, CRANE, AUTO_FRONT_Z, AUTO_DOOR, BILLBOARD, CAFE_HALL, cafeCounter, cafeTables, cafeChairs, RODNIK_SODA, HEALTH_PROPS, HEALTH_FRONT_Z, HEALTH_RAMP, IZOB_DOOR, IZOB_HALL, FACADE_Z,
} from '@db/shared';
import { Kit, W, std, rnd, type MK } from './PlateauKit';
import { pbr } from './pbr';
import { PAL } from './style/palette';
import { Inst, type P as InstP } from './Surface';
import { SKY } from './Sky';
import { net } from './net';

const P = PLATEAU, Pr = P.prospect, TAU = Math.PI * 2;
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const pale = (c: string, k: number) => '#' + new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), k).getHexString();

// ——— картинки на холсте: план Выставки, рекламный щит, таблички ———
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif', SMALL = 'Roboto Condensed, Segoe UI, Arial, sans-serif';
/** Табличка: рамка, крупная строка и мелкие под ней */
function label(lines: string[], bg: string, fg: string, w = 512, h = 192) {
  return canvas(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = Math.max(4, h / 28); g.strokeRect(h / 18, h / 18, w - h / 9, h - h / 9);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = lines.length;
    lines.forEach((l, i) => { const big = i === 0, size = big ? h * (n > 2 ? 0.3 : 0.36) : h * 0.15; g.font = `${big ? 700 : 500} ${size}px ${big ? FONT : SMALL}`; g.fillText(l, w / 2, n === 1 ? h / 2 : big ? h * 0.33 : h * (0.58 + (i - 1) * 0.18), w - h / 4); }); });
}
/** План Выставки «Вы здесь»: стена, Проспект с газоном и фонтанами, павильоны, аллея к Арке. Север — вверху */
function planTex(here: [number, number]) {
  const w = 1024, h = 700, x0 = -80, x1 = 80, z0 = -45, z1 = 115, k = Math.min((w - 80) / (x1 - x0), (h - 150) / (z1 - z0)), ox = (w - (x1 - x0) * k) / 2, oz = 120;
  const X = (x: number) => ox + (x - x0) * k, Z = (z: number) => oz + (z - z0) * k;
  return canvas(w, h, g => {
    g.fillStyle = PAL.navy; g.fillRect(0, 0, w, h); g.strokeStyle = PAL.vaultYellow; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = PAL.vaultYellow; g.textAlign = 'center'; g.font = `700 54px ${FONT}`; g.fillText('ПЛАН ВЫСТАВКИ «ПРОГРЕСС»', w / 2, 70);
    const Wl = P.wall; g.fillStyle = mix(PAL.navy, PAL.cream, 0.18); g.fillRect(X(Wl.x0), Z(Wl.z0), (Wl.x1 - Wl.x0) * k, (Wl.z1 - Wl.z0) * k);
    g.strokeStyle = PAL.cream; g.lineWidth = 5; g.strokeRect(X(Wl.x0), Z(Wl.z0), (Wl.x1 - Wl.x0) * k, (Wl.z1 - Wl.z0) * k);
    g.fillStyle = PAL.navy; g.fillRect(X(P.arch.x0), Z(Wl.z1) - 4, (P.arch.x1 - P.arch.x0) * k, 9);   // проём Арки
    g.fillStyle = mix(PAL.lawn, PAL.cream, 0.15); g.fillRect(X(Pr.x0), Z(Pr.z - 4.8), (Pr.x1 - Pr.x0) * k, 9.6 * k);
    g.fillStyle = mix(PAL.teal, PAL.cream, 0.3); for (const fx of P.fountains) { g.beginPath(); g.arc(X(fx), Z(Pr.z), 4.5 * k, 0, TAU); g.fill(); } g.beginPath(); g.arc(X(P.druzhba[0]), Z(P.druzhba[1]), 6 * k, 0, TAU); g.fill();
    g.fillStyle = mix(PAL.cream, PAL.navy, 0.12); g.fillRect(X(-P.alley.w / 2), Z(P.alley.z0), P.alley.w * k, (P.alley.z1 - P.alley.z0) * k);
    const pav = (x: number, z: number, pw: number, pd: number, name: string, c: string, round = false) => { g.fillStyle = c;
      if (round) { g.beginPath(); g.arc(X(x), Z(z), pw / 2 * k, 0, TAU); g.fill(); } else g.fillRect(X(x - pw / 2), Z(z - pd / 2), pw * k, pd * k);
      g.fillStyle = PAL.navy; g.font = `600 ${Math.max(15, Math.min(22, pw * k / name.length * 1.7))}px ${SMALL}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, X(x), Z(z)); g.textBaseline = 'alphabetic'; };
    pav(P.izobilie.x, P.izobilie.z, 18, 18, 'Изобилие', PAL.mustard, true); pav(P.cosmos.x, P.cosmos.z, P.cosmos.w, P.cosmos.d, 'Космос', PAL.coral);
    pav(P.spire.x, P.spire.z, P.spire.w, P.spire.d, 'Шпиль', PAL.vaultYellow); pav(P.aurora.x, P.aurora.z, P.aurora.w, P.aurora.d, 'Аврора', mix(PAL.coral, PAL.cream, 0.5));
    for (const sh of PROSPECT_SHOPS) pav(sh.x, sh.z, sh.w, sh.d, sh.color === 'pink' ? 'Луна' : 'Родник', PAL.cream);
    pav(P.automatics.x, P.automatics.z, P.automatics.w, P.automatics.d, 'Автоматы', PAL.teal); pav(P.health.x, P.health.z, P.health.w, P.health.d, 'Здоровье', mix(PAL.cream, PAL.lawn, 0.25));
    pav(P.depot.x, P.depot.z, P.depot.w, P.depot.d, 'Депо', PAL.steel); pav(40, -18, 60, 30, 'Квартал Будущего', mix(PAL.cream, PAL.teal, 0.25));
    pav(P.park.x, P.park.z, 26, 24, 'Парк Чудес', mix(PAL.lawn, PAL.cream, 0.3)); pav(P.wheel.x, P.wheel.z, 12, 12, 'Колесо', mix(PAL.coral, PAL.cream, 0.35), true);
    g.fillStyle = PAL.cream; g.font = `600 26px ${SMALL}`; g.fillText('Проспект Республик', X(-50), Z(Pr.z) + 9); g.fillText('Арка — выход', X(0), Z(Wl.z1) + 34);
    const [hx, hz] = here; g.fillStyle = PAL.neonRed; g.beginPath(); g.arc(X(hx), Z(hz), 13, 0, TAU); g.fill(); g.strokeStyle = PAL.cream; g.lineWidth = 4; g.stroke();
    g.fillStyle = PAL.neonRed; g.font = `700 34px ${FONT}`; g.textAlign = hx < 0 ? 'left' : 'right'; g.fillText('ВЫ ЗДЕСЬ', X(hx) + (hx < 0 ? 22 : -22), Z(hz) - 18);
  });
}
/** Рекламный щит: «Электроипподром» и «Спутник» — крупно, на просвет видно с Проспекта */
function billboardTex(side: number) {
  return canvas(1024, 512, g => {
    const bg = side ? PAL.navy : PAL.mustard, ink = side ? PAL.vaultYellow : PAL.rustDark, acc = side ? PAL.neonRed : PAL.danger;
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 512); g.fillStyle = acc; g.fillRect(0, 430, 1024, 82);
    if (side) {   // «Спутник»: однорукий бандит с тремя звёздами
      g.fillStyle = PAL.cream; g.fillRect(70, 90, 260, 330); g.fillStyle = PAL.rustDark; g.fillRect(100, 150, 200, 110); g.fillStyle = PAL.neonRed; g.font = `700 86px ${FONT}`; g.textAlign = 'center';
      for (let i = 0; i < 3; i++) g.fillText('★', 133 + i * 67, 235); g.fillStyle = PAL.steel; g.fillRect(330, 140, 26, 160); g.beginPath(); g.arc(343, 130, 30, 0, TAU); g.fill();
      g.fillStyle = ink; g.textAlign = 'left'; g.font = `700 110px ${FONT}`; g.fillText('«СПУТНИК»', 400, 200); g.font = `500 44px ${SMALL}`; g.fillStyle = PAL.cream;
      g.fillText('три звезды — сто жетонов', 405, 270); g.fillText('рычаг крутит удачу', 405, 330); g.fillStyle = PAL.cream; g.font = `700 50px ${FONT}`; g.fillText('ИГРОВЫЕ АВТОМАТЫ · ВХОД С ПРОСПЕКТА', 40, 488);
    } else {      // электроипподром: рысак во весь щит
      g.fillStyle = PAL.rustDark; g.beginPath(); g.ellipse(250, 260, 150, 60, -0.1, 0, TAU); g.fill(); g.beginPath(); g.ellipse(390, 170, 40, 80, 0.7, 0, TAU); g.fill(); g.beginPath(); g.ellipse(430, 120, 45, 26, 0.3, 0, TAU); g.fill();
      g.lineWidth = 22; g.strokeStyle = PAL.rustDark; g.lineCap = 'round'; for (const [a, b, c, d] of [[160, 300, 90, 400], [200, 310, 230, 410], [320, 300, 380, 400], [350, 290, 300, 400]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
      g.fillStyle = PAL.coral; g.fillRect(230, 190, 80, 30);
      g.fillStyle = ink; g.textAlign = 'left'; g.font = `700 96px ${FONT}`; g.fillText('ЭЛЕКТРО-', 520, 170); g.fillText('ИППОДРОМ', 520, 270); g.font = `500 42px ${SMALL}`; g.fillText('пять дорожек · ставки до свистка', 525, 340);
      g.fillStyle = PAL.cream; g.font = `700 50px ${FONT}`; g.fillText('ЖЕТОНЫ — В СБЕРКАССЕ У АРКИ', 40, 488);
    }
  });
}

// ——— смальта Арки, витрины «Изобилия», плакаты будок у Арки (#127, #169, #137) ———
/** Мозаика-смальта: картинку рисуем на холсте, потом выкладываем кубиками с белым швом и разбросом тона — панно, а не плакат */
function mosaicTex(w: number, h: number, cell: number, paint: (g: CanvasRenderingContext2D) => void) {
  const src = document.createElement('canvas'); src.width = w; src.height = h; const sg = src.getContext('2d')!; paint(sg);
  const d = sg.getImageData(0, 0, w, h).data; let s = 11; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  return canvas(w, h, g => { g.fillStyle = mix(PAL.concrete, PAL.cream, 0.5); g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
      const i = (Math.min(h - 1, y + (cell >> 1)) * w + Math.min(w - 1, x + (cell >> 1))) * 4, j = 0.84 + r() * 0.3;
      g.fillStyle = `rgb(${Math.min(255, d[i] * j) | 0},${Math.min(255, d[i + 1] * j) | 0},${Math.min(255, d[i + 2] * j) | 0})`;
      g.fillRect(x + 0.8 + r(), y + 0.8 + r(), cell - 2.4, cell - 2.4); } });
}
/** Панно устоев Арки: левый — «Наука» (ракета над солнцем, орбиты), правый — «Труд» (рабочий с молотом, шестерня, колосья) */
function archPanel(side: number) {
  return mosaicTex(256, 576, 8, g => {
    const W2 = 256, H2 = 576; g.fillStyle = side ? mix(PAL.rust, PAL.coral, 0.3) : PAL.navy; g.fillRect(0, 0, W2, H2);
    g.fillStyle = PAL.mustard; g.beginPath(); g.arc(128, 150, 92, 0, TAU); g.fill();
    g.strokeStyle = PAL.vaultYellow; g.lineWidth = 10; for (let a = 0; a < 16; a++) { const f = a / 16 * TAU; g.beginPath(); g.moveTo(128 + Math.cos(f) * 104, 150 + Math.sin(f) * 104); g.lineTo(128 + Math.cos(f) * 128, 150 + Math.sin(f) * 128); g.stroke(); }
    if (!side) {
      g.strokeStyle = PAL.neonTeal; g.lineWidth = 9; for (const t of [0, 1.05, 2.1]) { g.beginPath(); g.ellipse(128, 360, 100, 34, t, 0, TAU); g.stroke(); }
      g.fillStyle = PAL.neonTeal; g.beginPath(); g.arc(128, 360, 20, 0, TAU); g.fill();
      g.fillStyle = PAL.cream; g.beginPath(); g.moveTo(128, 30); g.lineTo(150, 90); g.lineTo(150, 250); g.lineTo(106, 250); g.lineTo(106, 90); g.closePath(); g.fill();
      g.fillStyle = PAL.danger; g.beginPath(); g.moveTo(106, 200); g.lineTo(76, 268); g.lineTo(106, 250); g.fill(); g.beginPath(); g.moveTo(150, 200); g.lineTo(180, 268); g.lineTo(150, 250); g.fill();
      g.fillStyle = PAL.amber; g.beginPath(); g.moveTo(110, 252); g.lineTo(128, 300); g.lineTo(146, 252); g.fill();
    } else {
      g.fillStyle = PAL.concreteDark; for (let a = 0; a < 12; a++) { const f = a / 12 * TAU; g.fillRect(128 + Math.cos(f) * 70 - 12, 380 + Math.sin(f) * 70 - 12, 24, 24); } g.beginPath(); g.arc(128, 380, 70, 0, TAU); g.fill();
      g.fillStyle = side ? mix(PAL.rust, PAL.coral, 0.3) : PAL.navy; g.beginPath(); g.arc(128, 380, 30, 0, TAU); g.fill();
      g.fillStyle = PAL.navy; g.beginPath(); g.arc(128, 92, 26, 0, TAU); g.fill(); g.fillRect(96, 118, 64, 150);   // рабочий: голова, роба
      g.lineCap = 'round'; g.strokeStyle = PAL.navy; g.lineWidth = 24; g.beginPath(); g.moveTo(152, 130); g.lineTo(204, 60); g.stroke(); g.beginPath(); g.moveTo(104, 130); g.lineTo(70, 210); g.stroke();
      g.strokeStyle = PAL.steel; g.lineWidth = 10; g.beginPath(); g.moveTo(204, 60); g.lineTo(226, 30); g.stroke(); g.fillStyle = PAL.steel; g.fillRect(206, 10, 44, 24);
      g.strokeStyle = PAL.vaultYellow; g.lineWidth = 6; for (const x of [40, 216]) { g.beginPath(); g.moveTo(x, 300); g.lineTo(x, 470); g.stroke(); for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x - 8, 310 + k * 22, 6, 12, -0.5, 0, TAU); g.ellipse(x + 8, 316 + k * 22, 6, 12, 0.5, 0, TAU); g.stroke(); } }
    }
    g.fillStyle = PAL.vaultYellow; g.font = `700 74px ${FONT}`; g.textAlign = 'center'; g.fillText(side ? 'ТРУД' : 'НАУКА', 128, 548);
  });
}
/** Витрина «Изобилия»: за стеклом полки с товаром, которого внизу не видели. kind 0 — гастроном, 1 — галантерея */
function vitrineTex(kind: number) {
  return canvas(512, 288, g => {
    const grd = g.createLinearGradient(0, 0, 0, 288); grd.addColorStop(0, mix(PAL.rustDark, PAL.amber, 0.35)); grd.addColorStop(1, PAL.rustDark); g.fillStyle = grd; g.fillRect(0, 0, 512, 288);
    g.fillStyle = PAL.wood; for (const y of [110, 200, 272]) g.fillRect(0, y, 512, 10);
    if (!kind) {
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) { g.fillStyle = PAL.coral; g.fillRect(30 + row * 18 + i * 36, 74 - row * 30, 30, 34); g.fillStyle = PAL.cream; g.fillRect(30 + row * 18 + i * 36, 84 - row * 30, 30, 10); }   // пирамида консервов
      for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) { g.fillStyle = PAL.amber; g.beginPath(); g.arc(300 + row * 14 + i * 28, 96 - row * 24, 13, 0, TAU); g.fill(); }   // апельсины
      for (let i = 0; i < 6; i++) { g.fillStyle = PAL.rust; g.beginPath(); g.ellipse(60 + i * 34, 160, 9, 34, 0.1, 0, TAU); g.fill(); g.fillStyle = PAL.cream; g.fillRect(57 + i * 34, 118, 6, 10); }   // колбасы на крюках
      g.fillStyle = PAL.mustard; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(330 + i * 44, 176, 20, 22, 0, 0, TAU); g.fill(); }   // головки сыра
      g.fillStyle = PAL.lawn; for (let i = 0; i < 8; i++) g.fillRect(40 + i * 56, 222, 22, 48); g.fillStyle = PAL.cream; for (let i = 0; i < 8; i++) g.fillRect(40 + i * 56, 240, 22, 14);   // бутылки
    } else {
      for (let i = 0; i < 2; i++) { const x = 120 + i * 260; g.fillStyle = PAL.cream; g.beginPath(); g.arc(x, 40, 16, 0, TAU); g.fill(); g.fillStyle = i ? PAL.teal : PAL.danger;
        g.beginPath(); g.moveTo(x - 26, 60); g.lineTo(x + 26, 60); g.lineTo(x + 52, 196); g.lineTo(x - 52, 196); g.closePath(); g.fill(); g.fillStyle = PAL.woodDark; g.fillRect(x - 3, 196, 6, 70); }   // манекены в платьях
      for (let i = 0; i < 4; i++) { g.fillStyle = [PAL.navy, PAL.coral, PAL.mustard, PAL.teal][i]; g.beginPath(); g.ellipse(210 + (i % 2) * 70, 90 + (i >> 1) * 90, 30, 10, 0, 0, TAU); g.fill(); g.fillRect(192 + (i % 2) * 70, 66 + (i >> 1) * 90, 36, 24); }   // шляпы
      g.fillStyle = PAL.vaultYellow; for (let i = 0; i < 7; i++) { g.fillRect(60 + i * 60, 238, 18, 30); g.fillStyle = PAL.neonTeal; g.fillRect(64 + i * 60, 230, 10, 8); g.fillStyle = PAL.vaultYellow; }   // духи
    }
    g.fillStyle = PAL.cream; g.globalAlpha = 0.85; g.fillRect(380, 214, 120, 52); g.globalAlpha = 1; g.fillStyle = PAL.danger; g.font = `700 30px ${FONT}`; g.textAlign = 'center';
    g.fillText(kind ? 'ПО ЗАПИСИ' : 'ДЛЯ ГОСТЕЙ', 440, 250);
  });
}

/** Картинка за стеклом с подсветкой изнутри: сама себе свет, ночью ярче (Prospekt → useFrame) */
const litPic = (t: THREE.Texture) => std({ map: t, emissiveMap: t, emissive: '#ffffff', roughness: 0.3, emissiveIntensity: 0.15 });
// ——— материалы района (свои; городские из PlateauKit не трогаем) ———
function makeMats() {
  return {
    granite: pbr('terrazzo_tiles', 1.4, { color: pale(mix(PAL.concrete, PAL.cream, 0.35), 0.2), rough: 0.5 }),
    wreckPaint: pbr('paint_chipped_metal', 1.6, { color: PAL.coral, metal: 0.4 }),
    graniteDark: pbr('terrazzo_tiles', 1.4, { color: mix(PAL.concreteDark, PAL.navy, 0.25), rough: 0.45 }),
    marble: pbr('marble_01', 1.6, { color: pale(PAL.cream, 0.45), rough: 0.35 }),
    slab: pbr('concrete_panel', 2.2, { color: pale(mix(PAL.cream, PAL.concrete, 0.2), 0.35), rough: 0.85 }),
    cobble: pbr('cobblestone', 1.4, { color: pale(PAL.concrete, 0.3), rough: 0.85 }),
    herring: pbr('herringbone_brick', 1.2, { color: pale(mix(PAL.coral, PAL.cream, 0.5), 0.45), rough: 0.9 }),
    carpet: pbr('velour_velvet', 0.8, { color: mix(PAL.danger, PAL.rustDark, 0.35), rough: 0.95 }),
    cafeRose: std({ color: pale(PAL.coral, 0.5), roughness: 0.6 }), cafeMint: std({ color: pale(PAL.teal, 0.45), roughness: 0.6 }),
    tileW: pbr('tile_ceramic', 0.6, { color: pale(PAL.cream, 0.5), rough: 0.35 }),
    parquet: pbr('herringbone_parquet', 1.4, { color: pale(PAL.wood, 0.25), rough: 0.6 }),
    post: pbr('weathered_planks', 1.2, { color: mix(PAL.wood, PAL.woodDark, 0.6) }),
    walnut: pbr('black_walnut_veneer_01', 1.2, { color: pale(PAL.wood, 0.3), rough: 0.5 }),
    bronze: std({ color: PAL.bronze, metalness: 0.8, roughness: 0.38 }),
    glassD: std({ color: mix(PAL.navy, PAL.teal, 0.3), transparent: true, opacity: 0.55, roughness: 0.08, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false }),
    bulbA: std({ color: pale(PAL.lampBulb, 0.4), emissive: PAL.lampBulb, emissiveIntensity: 0.4, roughness: 0.2 }),
    bulbB: std({ color: pale(PAL.lampBulb, 0.4), emissive: PAL.lampWarm, emissiveIntensity: 0.4, roughness: 0.2 }),
    globe: std({ color: pale(PAL.lampSoft, 0.6), emissive: PAL.lampSoft, emissiveIntensity: 0.25, roughness: 0.25 }),
    redCross: std({ color: PAL.danger, emissive: PAL.neonRed, emissiveIntensity: 0.6, roughness: 0.4 }),
    plan0: std({ map: planTex([REST_PAVILIONS[0][0], REST_PAVILIONS[0][1] - 1]), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    plan1: std({ map: planTex([REST_PAVILIONS[1][0], REST_PAVILIONS[1][1] + 1]), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.05 }),
    bill0: std({ map: billboardTex(0), roughness: 0.7 }), bill1: std({ map: billboardTex(1), roughness: 0.7 }),
    restSign: std({ map: label(['ПАВИЛЬОН ОТДЫХА', 'скамьи · план Выставки'], PAL.cream, PAL.navy, 512, 96), roughness: 0.6 }),
    izobOpen: std({ map: label(['ГАСТРОНОМ «ИЗОБИЛИЕ»', 'свежие продукты · товары для гостей · открыто'], PAL.navy, PAL.vaultYellow, 512, 160), roughness: 0.5 }),
    izobMenu: std({ map: label(['ПРЕЙСКУРАНТ', 'тушёнка · мёд · чистая вода · аптечка', 'отпуск без очереди у главного прилавка'], PAL.cream, PAL.navy, 512, 224), roughness: 0.6 }),
    clinic: std({ map: label(['ПРИЁМНЫЙ ПОКОЙ', 'клиника «Здоровье» · радоновые ванны', 'приём с 9:00 до 18:00'], PAL.cream, mix(PAL.lawn, PAL.navy, 0.4), 512, 256), roughness: 0.6 }),
    ambulance: std({ map: label(['СКОРАЯ ПОМОЩЬ', 'въезд не загораживать'], PAL.cream, PAL.danger, 512, 128), roughness: 0.6 }),
    menuL: std({ map: label(['МЕНЮ', 'кофе из зёрен — 6 крышек', 'пломбир с орехом — 6 крышек'], PAL.rustDark, PAL.cream, 512, 256), roughness: 0.7 }),
    menuR: std({ map: label(['ГАЗИРОВКА', 'без сиропа — даром', 'с сиропом — 2 жетона'], mix(PAL.teal, PAL.navy, 0.5), PAL.cream, 512, 256), roughness: 0.7 }),
    afisha: std({ map: afishaTex(), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.12 }),
    stroika: std({ map: label(['ЗДЕСЬ БУДЕТ ДВОРЕЦ ТРУДА', 'стройка века · сдача объекта — 7 ноября 2078 г.', 'трест «Прогрессстрой» · бригада Героя Труда Лучинского'], mix(PAL.navy, PAL.cream, 0.25), PAL.cream, 1024, 266), roughness: 0.9 }),
    tramPlate: std({ map: label(['ПРОСПЕКТ — АРКА'], PAL.cream, PAL.rustDark, 512, 84), roughness: 0.8 }),
    dump: std({ map: label(['СВАЛКА ВЫСТАВКИ', 'вывоз по четвергам · ценное — на Толкучку'], mix(PAL.rust, PAL.sand, 0.4), PAL.cream, 512, 228), roughness: 0.9 }),
    autoDoor: std({ map: label(['ВХОД', 'играть могут лица старше 16 лет'], PAL.rustDark, PAL.vaultYellow, 512, 128), roughness: 0.6 }),
    mosaic0: std({ map: archPanel(0), roughness: 0.4, metalness: 0.1 }), mosaic1: std({ map: archPanel(1), roughness: 0.4, metalness: 0.1 }),
    vitr0: litPic(vitrineTex(0)), vitr1: litPic(vitrineTex(1)),
    shop0: std({ map: label(['ГАСТРОНОМ'], PAL.navy, PAL.vaultYellow, 512, 72), roughness: 0.5 }), shop1: std({ map: label(['ГАЛАНТЕРЕЯ'], PAL.navy, PAL.vaultYellow, 512, 72), roughness: 0.5 }),
    booth0: std({ map: label(['ЭКСКУРСИИ', '«Выставка за один день» · бесплатно', 'сбор у окошка бюро каждый час'], mix(PAL.teal, PAL.navy, 0.45), PAL.cream, 512, 320), roughness: 0.6 }),
    booth1: std({ map: label(['ЖЕТОНЫ', '1 жетон — 4 крышки', 'обмен без комиссии · Сберкасса'], PAL.rustDark, PAL.vaultYellow, 512, 320), roughness: 0.6 }),
    boothN0: std({ map: label(['СПРАВОЧНОЕ БЮРО'], mix(PAL.teal, PAL.navy, 0.6), PAL.cream, 640, 96), roughness: 0.5 }), boothN1: std({ map: label(['СБЕРКАССА'], PAL.rustDark, PAL.vaultYellow, 640, 96), roughness: 0.5 }),
  };
}
type PM = ReturnType<typeof makeMats>; let pm: PM | null = null; const PMT = () => pm ??= makeMats();
type Key = MK | keyof PM;
const K = (k: Key) => k as MK;
const NO_SHADOW = new Set<string>(['bulbA', 'bulbB', 'globe', 'carpet', 'herring', 'cobble', 'glassD']);
function meshesOf(k: Kit) {
  const M = PMT() as unknown as Record<string, THREE.Material>, keys = [...k.parts.keys()] as string[];
  return k.meshes().map((m, i) => { const own = M[keys[i]]; if (own) { (m as THREE.Mesh).material = own; m.castShadow = !NO_SHADOW.has(keys[i]); } return m; });
}
/** Табличка: доска и на её лице плоскость с картинкой (UV 0…1; у Kit.box UV в метрах — надпись растягивалась) */
function plaque(k: Kit, m: Key, x: number, y: number, z: number, w: number, h: number, ry = 0, back: Key = 'dark') {
  k.box(K(back), x, y, z, w + 0.06, h + 0.06, 0.03, ry);
  k.add(K(m), new THREE.PlaneGeometry(w, h), x + Math.sin(ry) * 0.018, y, z + Math.cos(ry) * 0.018, [0, ry, 0]);
}
/** Бокс, повёрнутый вокруг вертикали: (u — вдоль, v — поперёк) от точки (x, z) */
const along = (x: number, z: number, ry: number) => (u: number, v: number): [number, number] => [x + u * Math.cos(ry) + v * Math.sin(ry), z - u * Math.sin(ry) + v * Math.cos(ry)];

// ——— Проспект: полосы на месте колей, клумбы, фонари-торшеры ———
function makeBoulevard(k: Kit) {
  // на месте колей — полосы гранитной ёлочки с латунными швами: гулять вдоль газона (y=0.04, 2 см над paving 0.02 — без мерцания!)
  for (const s of [-1, 1]) { const z = Pr.z + s * Pr.tram;
    k.ground(K('herring'), W(Pr.x0 - 2), z - 1.1, W(Pr.x1 + 2), z + 1.1, 0.04);
    for (const o of [-1.15, 1.15]) k.box('gold', W(0), 0.046, z + o, 2 * Pr.x1 + 4, 0.012, 0.05); }
  // фонари: чугунная тумба, каннелированный столб, кольцо и шар-плафон (раньше — голый тёмный цилиндр с шаром)
  const lamp = (x: number, z: number) => {
    k.cyl('dark', W(x), 0.3, z, 0.26, 0.6, 0.2, 12); k.cyl('gold', W(x), 0.62, z, 0.19, 0.06, 0.19, 12);
    k.cyl('dark', W(x), 3.25, z, 0.09, 5.2, 0.12, 10); for (const y of [2.0, 5.6]) k.cyl('gold', W(x), y, z, 0.13, 0.08, 0.13, 12);
    k.cyl('dark', W(x), 5.85, z, 0.24, 0.12, 0.11, 12);
  };
  for (const x of PROSPECT_LAMPS) for (const s of [-1, 1]) lamp(x, Pr.z + s * Pr.lamps);
  for (const z of ALLEY_LAMPS) for (const s of [-1, 1]) lamp(s * ALLEY_LAMP_X, z);
}
const LAMP_GLOBES = (): [number, number][] => [...PROSPECT_LAMPS.flatMap(x => [[x, Pr.z - Pr.lamps], [x, Pr.z + Pr.lamps]] as [number, number][]), ...ALLEY_LAMPS.flatMap(z => [[-ALLEY_LAMP_X, z], [ALLEY_LAMP_X, z]] as [number, number][])];

// ——— павильоны отдыха ———
function makeRest(k: Kit) {
  REST_PAVILIONS.forEach(([x, zb, s], i) => {
    const zc = zb + s * PAV.depth / 2, face = s > 0 ? 0 : Math.PI;
    k.box(K('granite'), W(x), 0.05, zc, PAV.w + 0.4, 0.1, PAV.depth + 0.3);                                     // пол
    k.box(K('granite'), W(x), 0.3, zb + s * 0.07, PAV.w, 0.5, 0.14);                                            // парапет
    k.box(K('glassD'), W(x), 1.55, zb + s * 0.07, PAV.w - 0.2, 2.0, 0.03);                                      // стекло
    k.box('gold', W(x), 2.58, zb + s * 0.07, PAV.w, 0.08, 0.16); for (const u of [-1, 0, 1]) k.box('gold', W(x + u * (PAV.w / 2 - 0.05)), 1.55, zb + s * 0.07, 0.08, 2.0, 0.16);
    for (const sx of [-1, 1]) { k.cyl('steel', W(x + sx * (PAV.w / 2 - 0.25)), PAV.h / 2, zb + s * (PAV.depth - 0.2), 0.08, PAV.h, 0.1, 10); k.cyl('steel', W(x + sx * (PAV.w / 2 - 0.05)), (PAV.h + 2.62) / 2, zb + s * 0.07, 0.06, PAV.h - 2.62, 0.06, 8); }
    // крыша-крыло: тонкая плита с латунной кромкой, свес над скамьёй и над газоном
    k.box('white', W(x), PAV.h + 0.08, zc + s * 0.15, PAV.w + 0.6, 0.16, PAV.depth + 0.9); k.box('gold', W(x), PAV.h + 0.08, zc + s * (0.15 + (PAV.depth + 0.9) / 2 + 0.02), PAV.w + 0.64, 0.2, 0.04);
    for (let j = 0; j < 4; j++) k.box('lampN', W(x - 2.1 + j * 1.4), PAV.h - 0.02, zc, 0.5, 0.03, 0.18);     // светильники в потолке
    plaque(k, 'restSign', W(x), PAV.h + 0.08, zc + s * (0.15 + (PAV.depth + 0.9) / 2 + 0.05), 1.9, 0.18, face, 'gold');
    // скамья лицом к газону: чугунные боковины, рейки
    const at = along(x, zb + s * 0.75, face), put = (m: Key, u: number, y: number, v: number, w: number, h: number, d: number, tilt = 0) => { const [px, pz] = at(u, v); k.add(K(m), new THREE.BoxGeometry(w, h, d), W(px), y, pz, [tilt, face, 0]); };
    for (const u of [-1.6, 0, 1.6]) { put('dark', u, 0.22, 0, 0.08, 0.44, 0.55); put('dark', u, 0.7, -0.26, 0.08, 0.5, 0.08); }
    for (let j = 0; j < 4; j++) put('planks', 0, 0.46, -0.19 + j * 0.13, PAV.bench, 0.05, 0.1);
    for (let j = 0; j < 2; j++) put('planks', 0, 0.7 + j * 0.2, -0.28, PAV.bench, 0.12, 0.04, -0.12);
    // план Выставки на внешней стороне стенки — к тротуару
    plaque(k, i ? 'plan1' : 'plan0', W(x), 1.45, zb - s * 0.02, 2.4, 1.64, face + Math.PI, 'gold');
  });
}

// ——— «Космос»: подъезд с козырьком, ковром и канатами ———
function makeCosmos(k: Kit) {
  const C = COSMOS_DOOR, x = C.x, z = FACADE_Z, jw = 0.64, jx = C.portalW / 2 + jw / 2;
  k.box(K('marble'), W(x), 0.06, z + 0.75, C.portalW + 2 * jw + 0.4, 0.12, 1.5);                                // площадка у двери
  for (const s of [-1, 1]) { k.box(K('marble'), W(x + s * jx), (C.portalH + 0.6) / 2, z + 0.33, jw, C.portalH + 0.6, 0.6); k.box('gold', W(x + s * (jx - jw / 2 - 0.02)), C.portalH / 2, z + 0.32, 0.04, C.portalH, 0.62); }
  k.box(K('marble'), W(x), C.portalH + 0.3, z + 0.34, C.portalW + 2 * jw, 0.6, 0.64); k.box('gold', W(x), C.portalH - 0.01, z + 0.34, C.portalW, 0.04, 0.66);
  // двустворчатая дверь: бронза с латунью, стекло, ручки-кольца; над ней — веер-фрамуга с неоном
  for (const s of [-1, 1]) { const dx = x + s * C.portalW / 4;
    k.box(K('bronze'), W(dx), 1.55, z + 0.28, C.portalW / 2 - 0.06, 3.1, 0.08); k.box(K('glassD'), W(dx), 1.75, z + 0.33, C.portalW / 2 - 0.6, 2.1, 0.02);
    k.torus('gold', W(x + s * 0.22), 1.2, z + 0.35, 0.12, 0.025, [0, 0, 0]); }
  k.box('dark', W(x), 3.75, z + 0.25, C.portalW - 0.1, 1.3, 0.06);
  for (let i = 0; i < 7; i++) { const a = 0.35 + i * (Math.PI - 0.7) / 6; k.add('pinkN', new THREE.BoxGeometry(0.05, 0.9, 0.03), W(x + Math.cos(a) * 0.55), 3.3 + Math.sin(a) * 0.55, z + 0.3, [0, 0, a - Math.PI / 2]); }   // веер-фрамуга
  // козырёк: плита со свесом, кромка с лампочками, снизу — потолок с огнями; две латунные колонны
  const cz = (z + 0.2 + C.canopyZ + 0.35) / 2, cd = C.canopyZ + 0.35 - z - 0.2;
  k.box('dark', W(x), 4.4, cz, C.canopyW, 0.32, cd); k.box('gold', W(x), 4.4, z + 0.2 + cd + 0.02, C.canopyW + 0.04, 0.36, 0.04);
  for (const s of [-1, 1]) k.box('gold', W(x + s * (C.canopyW / 2 + 0.02)), 4.4, cz, 0.04, 0.36, cd);
  for (let i = 0; i < 18; i++) k.sphere(K(i % 2 ? 'bulbA' : 'bulbB'), W(x - C.canopyW / 2 + 0.2 + i * (C.canopyW - 0.4) / 17), 4.4, z + 0.2 + cd + 0.06, 0.07);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) k.box('lampN', W(x - 2.8 + i * 1.4), 4.22, z + 1.2 + j * 1.3, 0.3, 0.03, 0.3);
  for (const s of [-1, 1]) { k.cyl('gold', W(x + s * C.posts), 2.12, C.canopyZ, 0.12, 4.24, 0.15, 14); k.cyl('dark', W(x + s * C.posts), 0.15, C.canopyZ, 0.2, 0.3, 0.2, 14); }
  // ковровая дорожка от двери к тротуару и канаты на латунных столбиках (низ на 0.027 — без z-fighting с газоном 0.020)
  k.box(K('carpet'), W(x), 0.042, (z + 0.5 + C.rope1 + 0.3) / 2, 2.4, 0.03, C.rope1 + 0.3 - z - 0.5);
  for (const s of [-1, 1]) { const px = x + s * C.rope, n = 3;
    for (let i = 0; i < n; i++) { const pz = C.rope0 + i * (C.rope1 - C.rope0) / (n - 1); k.cyl('gold', W(px), 0.5, pz, 0.035, 1.0, 0.045, 8); k.cyl('gold', W(px), 0.03, pz, 0.16, 0.06, 0.16, 12); k.sphere('gold', W(px), 1.03, pz, 0.06);
      if (i < n - 1) { const L = (C.rope1 - C.rope0) / (n - 1); for (let j = 0; j < 6; j++) { const t0 = j / 6, t1 = (j + 1) / 6, y0 = 0.92 - 0.14 * 4 * t0 * (1 - t0), y1 = 0.92 - 0.14 * 4 * t1 * (1 - t1), z0 = pz + t0 * L, z1 = pz + t1 * L;
        const g = new THREE.CylinderGeometry(0.025, 0.025, Math.hypot(z1 - z0, y1 - y0), 6); g.rotateX(Math.PI / 2); g.lookAt(new THREE.Vector3(0, y1 - y0, z1 - z0)); k.add(K('carpet'), g, W(px), (y0 + y1) / 2, (z0 + z1) / 2); } } } }
}

// ——— Шпиль: тяжёлый нижний объём, портик, бронзовые двери, лестница, парадная ось от аллеи ———
function makeSpire(k: Kit) {
  const z = FACADE_Z, Pt = SPIRE_PORTICO, top = Pt.h + Pt.top, bw = 20.4, bz0 = z - 5.7;   // задняя грань — не в плоскости окон башни (z 22)
  // вестибюльный объём: гранитный цоколь, мрамор выше, высокие окна с бронзовыми рёбрами
  k.box(K('graniteDark'), W(0), 0.81, (bz0 + z + 0.04) / 2, bw, 1.6, z - bz0 + 0.04);   // лицо на 4 см впереди стилобата
  k.box(K('marble'), W(0), (1.6 + top) / 2, (bz0 + z - 0.1) / 2, bw - 0.2, top - 1.6, z - bz0 - 0.1);
  k.box('gold', W(0), top + 0.12, (bz0 + z) / 2, bw + 0.3, 0.24, z - bz0 + 0.3); k.box(K('graniteDark'), W(0), 1.66, z + 0.06, bw, 0.12, 0.12);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const wx = s * (4.6 + i * 2.7); if (Math.abs(wx) > bw / 2 - 1) continue;
    k.box(K('glassD'), W(wx), 4.2, z - 0.08, 1.5, 4.6, 0.04); k.add(K('bronze'), new THREE.BoxGeometry(0.1, 4.7, 0.18), W(wx), 4.2, z - 0.05); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(K('glassD'), W(s * (bw / 2 - 0.09)), 4.2, bz0 + 1.2 + i * 1.8, 0.04, 4.6, 1.2);
  // колонны портика: бронзовая база, гранитный ствол, латунная капитель; антаблемент с карнизом
  for (const [x, w] of SPIRE_COLS) { k.box(K('bronze'), W(x), 0.2, Pt.z, w + 0.16, 0.4, w + 0.16); k.box(K('granite'), W(x), Pt.h / 2 + 0.2, Pt.z, w, Pt.h - 0.4 - 0.3, w); k.box('gold', W(x), Pt.h - 0.15, Pt.z, w + 0.2, 0.3, w + 0.2); }
  const ew = 2 * SPIRE_COLS[4][0] * -1 + 1.6; k.box(K('marble'), W(0), Pt.h + Pt.top / 2, Pt.z, ew, Pt.top, 1.5); k.box('gold', W(0), Pt.h + 0.04, Pt.z, ew + 0.04, 0.1, 1.58); k.box('gold', W(0), top + 0.1, Pt.z + 0.05, ew + 0.4, 0.2, 1.7);
  // бронзовые двери с солнцем-фрамугой
  const dw = 2 * (SPIRE_COLS[0][0] * -1) - SPIRE_COLS[0][1] - 0.1;
  for (const s of [-1, 1]) { k.box(K('bronze'), W(s * dw / 4), 2.3, z + 0.06, dw / 2 - 0.05, 4.6, 0.1); k.box(K('glassD'), W(s * dw / 4), 2.6, z + 0.12, dw / 2 - 0.6, 3.2, 0.02); k.box('gold', W(s * 0.12), 2.1, z + 0.14, 0.05, 0.9, 0.05); }
  k.box('dark', W(0), 5.6, z + 0.04, dw, 1.9, 0.06);
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; k.add('goldN', new THREE.BoxGeometry(0.06, 0.9, 0.03), W(Math.cos(a) * 0.55), 4.75 + Math.sin(a) * 0.55, z + 0.09, [0, 0, a - Math.PI / 2]); }
  k.cyl('goldN', W(0), 4.75, z + 0.09, 0.32, 0.04, 0.32, 20, [Math.PI / 2, 0, 0]);
  // лестница: три марша гранита
  for (let i = 0; i < 3; i++) k.box(K('granite'), W(0), 0.04 + i * 0.08, z + (2.7 - i * 0.75) / 2, 7.0 - i * 0.8, 0.08, 2.7 - i * 0.75);
  // парадная ось: гранитная дорожка через тротуар и газон Проспекта к аллее (y=0.06, 2 см над газоном 0.04 — #195)
  const A = SPIRE_AXIS; k.ground(K('granite'), W(-A.w / 2), A.z0, W(A.w / 2), A.z1, 0.06);
  for (const s of [-1, 1]) k.box('gold', W(s * (A.w / 2 + 0.03)), 0.066, (A.z0 + A.z1) / 2, 0.06, 0.012, A.z1 - A.z0);
  { const g = new THREE.RingGeometry(0, 3.2, 48); g.rotateX(-Math.PI / 2); const t = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < t.count; i++) t.setXY(i, p.getX(i), p.getZ(i)); k.add(K('graniteDark'), g, W(0), 0.08, Pr.z);
    const r = new THREE.RingGeometry(3.05, 3.2, 48); r.rotateX(-Math.PI / 2); k.add('gold', r, W(0), 0.084, Pr.z);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, L = i % 2 ? 1.4 : 2.6, sh = new THREE.Shape([new THREE.Vector2(0, 0.22), new THREE.Vector2(L, 0), new THREE.Vector2(0, -0.22)]), sg = new THREE.ShapeGeometry(sh); sg.rotateX(-Math.PI / 2); sg.rotateY(a); k.add('gold', sg, W(0), 0.088, Pr.z); } }
  // торшеры вдоль подхода
  for (const [x, tz] of SPIRE_TORCH) { k.box(K('granite'), W(x), 0.25, tz, 0.42, 0.5, 0.42); k.cyl(K('bronze'), W(x), 1.9, tz, 0.06, 2.8, 0.08, 10); k.cyl('gold', W(x), 3.32, tz, 0.16, 0.06, 0.1, 12); }
}

// ——— зал автоматов: подъезд с бегущими огнями, витрина с автоматами, рекламный щит ———
function makeAutomatics(k: Kit) {
  const D = AUTO_DOOR, z = AUTO_FRONT_Z, x = D.x, jx = D.w / 2 + 0.35, hz = z - D.depth / 2;
  for (const s of [-1, 1]) { k.box('dark', W(x + s * jx), (D.h + 0.6) / 2, hz, 0.7, D.h + 0.6, D.depth); k.box('goldN', W(x + s * (jx - 0.36)), (D.h + 0.6) / 2, hz, 0.03, D.h + 0.5, D.depth - 0.1); }
  k.box('dark', W(x), D.h + 0.3, hz, D.w + 1.4, 0.6, D.depth);
  for (const s of [-1, 1]) k.box('gold', W(x + s * 2.6), D.h + 0.85, z - 0.13, 0.12, 0.5, 0.12);   // стойки вывески «ИГРОВЫЕ АВТОМАТЫ» на козырьке
  // бегущие огни: два ряда лампочек по фасаду козырька и столбики ламп по щекам
  for (let i = 0; i < 24; i++) for (const y of [D.h + 0.15, D.h + 0.45]) k.sphere(K((i + (y > D.h + 0.3 ? 1 : 0)) % 2 ? 'bulbA' : 'bulbB'), W(x - (D.w + 1.2) / 2 + i * (D.w + 1.2) / 23), y, z - D.depth - 0.04, 0.07);
  for (const s of [-1, 1]) for (let j = 0; j < 7; j++) k.sphere(K(j % 2 ? 'bulbA' : 'bulbB'), W(x + s * (jx + 0.38)), 0.5 + j * 0.5, z - D.depth + 0.15, 0.06);
  plaque(k, 'autoDoor', W(x), 3.04, z - 0.1, 2.4, 0.38, Math.PI, 'gold');
  // двустворчатая стеклянная дверь в латуни; тамбур подсвечен изнутри
  for (const s of [-1, 1]) { k.box('gold', W(x + s * D.w / 4), 1.4, z - 0.12, D.w / 2 - 0.1, 2.8, 0.06); k.box(K('glassD'), W(x + s * D.w / 4), 1.45, z - 0.16, D.w / 2 - 0.4, 2.5, 0.02); }
  k.box('lampN', W(x), D.h - 0.05, hz, D.w - 0.4, 0.04, D.depth - 0.4);
  k.box(K('carpet'), W(x), 0.03, z - D.depth - 1.2, D.w - 0.6, 0.03, 2.6);
  // за стеклом фасада — ряды «Спутников» с горящими экранами (раньше перед стеклом висели цветные таблички)
  for (let i = 0; i < 14; i++) { const mx = -65.2 + i * 2.25; if (Math.abs(mx - x) < D.w / 2 + 1) continue;
    k.box('red', W(mx), 0.95, z + 0.55, 0.9, 1.9, 0.7); k.box(i % 3 ? 'goldN' : 'cyan', W(mx), 1.35, z + 0.19, 0.6, 0.45, 0.02); k.box('gold', W(mx), 1.95, z + 0.55, 0.92, 0.1, 0.72); }
  // рекламный щит на двух двутавровых ногах, лампы-«гусаки» сверху, мостик для расклейщика
  const Bb = BILLBOARD;
  for (const s of [-1, 1]) { k.box('steel', W(Bb.x + s * Bb.legs), (Bb.y + Bb.h) / 2, Bb.z, 0.22, Bb.y + Bb.h, 0.3); k.box(K('slab'), W(Bb.x + s * Bb.legs), 0.15, Bb.z, 0.6, 0.3, 0.6); }
  k.box('dark', W(Bb.x), Bb.y + Bb.h / 2, Bb.z, Bb.w + 0.2, Bb.h + 0.2, 0.16);
  k.add(K('bill0'), new THREE.PlaneGeometry(Bb.w, Bb.h), W(Bb.x), Bb.y + Bb.h / 2, Bb.z + 0.085); k.add(K('bill1'), new THREE.PlaneGeometry(Bb.w, Bb.h), W(Bb.x), Bb.y + Bb.h / 2, Bb.z - 0.085, [0, Math.PI, 0]);
  for (const f of [-1, 1]) { k.box('steel', W(Bb.x), Bb.y - 0.12, Bb.z + f * 0.45, Bb.w, 0.05, 0.6);
    for (const u of [-1.7, 0, 1.7]) { k.box('dark', W(Bb.x + u), Bb.y + Bb.h + 0.25, Bb.z + f * 0.05, 0.04, 0.5, 0.04); k.box('dark', W(Bb.x + u), Bb.y + Bb.h + 0.5, Bb.z + f * 0.37, 0.04, 0.04, 0.66); k.box('lampN', W(Bb.x + u), Bb.y + Bb.h + 0.45, Bb.z + f * 0.68, 0.3, 0.05, 0.14); } }
}

// ——— кафе «Луна» и «Родник»: зал первого этажа ———
function makeCafes(k: Kit) {
  PROSPECT_SHOPS.forEach((sh, i) => {
    const S = CAFE_HALL, zb = FACADE_Z - S.depth, back = sh.z - sh.d / 2, iw = sh.w - 2 * S.t, luna = sh.color === 'pink';
    k.box('cream', W(sh.x), S.h / 2, (back + zb) / 2, sh.w, S.h, zb - back, 0, 3);                                         // подсобка
    for (const s of [-1, 1]) k.box(luna ? 'paintCoral' : 'paintTeal', W(sh.x + s * (sh.w / 2 - S.t / 2)), S.h / 2, (zb + FACADE_Z) / 2, S.t, S.h, S.depth);
    k.box(K(luna ? 'parquet' : 'tileW'), W(sh.x), 0.025, (zb + FACADE_Z) / 2, iw, 0.05, S.depth);                       // пол зала
    k.box(K('walnut'), W(sh.x), 2.0, zb + 0.04, iw, 4.0, 0.06);                                                             // задняя стена — шпон
    k.box('cream', W(sh.x), S.h - 0.05, (zb + FACADE_Z) / 2, iw, 0.1, S.depth);                                            // потолок
    // стены зала изнутри: кафель до пояса, латунный поясок, выше гладкая эмаль цвета кафе; плинтус
    for (const s of [-1, 1]) { const wx = sh.x + s * (iw / 2 - 0.02), dz = FACADE_Z - 0.2 - zb, mz = (FACADE_Z - 0.2 + zb) / 2; k.box(K('tileW'), W(wx), 0.65, mz, 0.05, 1.2, dz); k.box('gold', W(wx - s * 0.012), 1.28, mz, 0.05, 0.06, dz); k.box(K(luna ? 'cafeRose' : 'cafeMint'), W(wx - s * 0.005), (1.31 + S.h - 0.1) / 2, mz, 0.04, S.h - 0.1 - 1.31, dz); k.box('dark', W(wx - s * 0.02), 0.1, mz, 0.06, 0.1, dz); }
    // витрины по бокам от двери, фрамуга, латунный порог
    const half = (sh.w - S.door) / 2;
    for (const s of [-1, 1]) { const hx = sh.x + s * (S.door / 2 + half / 2); k.box('glass', W(hx), 2.0, FACADE_Z - 0.06, half - 0.2, 3.4, 0.04); k.box('steel', W(sh.x + s * S.door / 2), S.h / 2, FACADE_Z - 0.05, 0.12, S.h, 0.14); k.box('steel', W(hx), 0.15, FACADE_Z - 0.06, half, 0.3, 0.1); }
    k.box('glass', W(sh.x), 3.3, FACADE_Z - 0.06, S.door, 1.6, 0.04); k.box('steel', W(sh.x), 2.42, FACADE_Z - 0.06, S.door, 0.08, 0.12); k.box('gold', W(sh.x), 0.02, FACADE_Z - 0.05, S.door, 0.02, 0.2);
    // прилавок: шпон, латунный кант, сверху стекло витрины; за ним — полки с посудой и машина
    const [cx, cz, cw, cd] = cafeCounter(sh);
    k.box(K('walnut'), W(cx), 0.5, cz, cw, 1.0, cd); k.box('gold', W(cx), 1.02, cz, cw + 0.04, 0.04, cd + 0.04); k.box('glass', W(cx), 1.22, cz + 0.05, cw - 0.2, 0.36, cd - 0.25);
    const r = rnd(31 + i);
    for (let j = 0; j < Math.floor(cw / 0.5); j++) k.cyl(j % 3 ? 'cream' : luna ? 'pink' : 'mint', W(cx - cw / 2 + 0.3 + j * 0.5), 1.1, cz + 0.05, 0.14, 0.12, 0.13, 10);   // лотки пломбира / стаканы
    for (const y of [1.6, 2.2, 2.8]) { k.box(K('walnut'), W(sh.x), y, zb + 0.22, iw - 0.6, 0.04, 0.34); for (let j = 0; j < 10; j++) k.cyl(r() < 0.5 ? 'glass' : 'cream', W(sh.x - iw / 2 + 0.6 + j * (iw - 1.2) / 9), y + 0.1, zb + 0.22, 0.04, 0.16 + r() * 0.08, 0.05, 8); }
    if (luna) { k.box('steel', W(cx + cw / 2 - 0.5), 1.27, cz - 0.05, 0.6, 0.42, 0.45); k.box('dark', W(cx + cw / 2 - 0.5), 1.5, cz - 0.05, 0.62, 0.06, 0.47); k.cyl('gold', W(cx + cw / 2 - 0.5), 1.62, cz - 0.05, 0.08, 0.2, 0.08, 10); }   // кофемашина
    else for (const [ax, az] of RODNIK_SODA) { k.box('teal', W(ax), 0.85, az, 0.7, 1.7, 0.9); k.box('cream', W(ax + 0.36), 1.15, az, 0.02, 0.5, 0.6); k.box('dark', W(ax + 0.36), 0.62, az, 0.03, 0.3, 0.4); k.cyl('glass', W(ax + 0.42), 0.68, az, 0.05, 0.14, 0.04, 8); k.box('cream', W(ax), 1.75, az, 0.72, 0.1, 0.92); }   // автоматы газводы у стены
    plaque(k, luna ? 'menuL' : 'menuR', W(sh.x), 3.35, zb + 0.08, 2.2, 1.1, 0, 'gold');
    for (let j = 0; j < 3; j++) { const lx = sh.x - iw / 2 + iw * (j + 0.5) / 3; k.cyl('dark', W(lx), S.h - 0.45, FACADE_Z - S.depth / 2, 0.01, 0.8, 0.01, 4); k.sphere(luna ? 'goldN' : 'lampN', W(lx), S.h - 0.9, FACADE_Z - S.depth / 2, 0.16); }
    for (const [tx, tz] of cafeTables(sh)) { k.cyl('steel', W(tx), 0.37, tz, 0.04, 0.74, 0.04, 8); k.cyl('dark', W(tx), 0.02, tz, 0.22, 0.04, 0.22, 12); k.cyl(K('marble'), W(tx), 0.75, tz, 0.38, 0.04, 0.38, 20); }
  });
}
const chairList = (): InstP[] => PROSPECT_SHOPS.flatMap(sh => cafeChairs(sh).map(([x, z, a]) => [W(x), z, a] as InstP));

// ——— «Здоровье»: поликлиника ———
function makeHealth(k: Kit) {
  const H = P.health, z = HEALTH_FRONT_Z, x1 = H.x + H.w / 2;
  k.box(K('tileW'), W(H.x), 0.61, z, H.w + 0.06, 1.2, 0.1);                                                        // кафельный цоколь
  k.box(K('tileW'), W(H.x), 3.3, z, H.w + 0.06, 0.5, 0.1);                                                        // межэтажный пояс
  // окна в два ряда: рама, переплёт, подоконник; вечером горят (winLit)
  const win = (wx: number, y0: number, h: number) => { k.box('winLit', W(wx), y0 + h / 2, z + 0.03, 1.8, h, 0.04); k.box('white', W(wx), y0 + h / 2, z + 0.07, 0.07, h, 0.05); k.box('white', W(wx), y0 + h * 0.7, z + 0.07, 1.8, 0.06, 0.05);
    for (const s of [-1, 1]) k.box('white', W(wx + s * 0.93), y0 + h / 2, z + 0.07, 0.08, h + 0.08, 0.06); k.box('white', W(wx), y0 + h + 0.04, z + 0.07, 1.94, 0.08, 0.06); k.box('steel', W(wx), y0 - 0.04, z + 0.12, 2.0, 0.06, 0.2); };
  for (const wx of [-67, -64, -52, -49]) win(wx, 1.4, 1.6);
  for (const wx of [-67, -64, -61.3, -54.7, -52, -49]) win(wx, 4.0, 1.8);   // над дверью — зелёный крест, окна по бокам от него
  // красный крест на белом диске — фонарь-флажок на углу, виден вдоль Проспекта
  { const cx = x1 + 0.55; k.box('steel', W(x1 + 0.25), 4.6, z - 0.4, 0.6, 0.1, 0.1); k.cyl('white', W(cx), 4.6, z - 0.4, 0.62, 0.16, 0.62, 28, [0, 0, Math.PI / 2]);
    for (const f of [-1, 1]) { k.box(K('redCross'), W(cx + f * 0.09), 4.6, z - 0.4, 0.02, 0.8, 0.26); k.box(K('redCross'), W(cx + f * 0.09), 4.6, z - 0.4, 0.02, 0.26, 0.8); } }
  plaque(k, 'clinic', W(H.x + 3.6), 1.9, z + 0.04, 1.6, 0.8, 0, 'gold');
  // площадка у двери и пандус для колясок вдоль фасада с перилами
  const R = HEALTH_RAMP; k.box(K('granite'), W(H.x), 0.08, z + 1.25, 5.2, 0.14, 2.42);
  { const L = R.x1 - R.x0, g = new THREE.BoxGeometry(L, 0.1, R.w); k.add(K('granite'), g, W((R.x0 + R.x1) / 2), 0.05, z + R.w / 2 + 0.05, [0, 0, Math.atan2(0.1, L)]); }
  for (let i = 0; i <= 4; i++) k.cyl('steel', W(R.x0 + i * (R.x1 - R.x0) / 4), 0.5, z + R.w + 0.05, 0.03, 1.0, 0.03, 8);
  k.cyl('steel', W((R.x0 + R.x1) / 2), 0.95, z + R.w + 0.05, 0.035, R.x1 - R.x0, 0.035, 8, [0, 0, Math.PI / 2]);
  // навес «Скорой» у восточного торца, ворота бокса
  const ex = x1 + 2;
  k.box('white', W(ex), 3.7, H.z, 4.4, 0.2, 9.4); k.box(K('redCross'), W(ex), 3.6, H.z, 4.44, 0.06, 9.44);
  for (const s of [0, 1]) k.cyl('steel', W(x1 + 3.6), 1.8, H.z - 4 + s * 8, 0.1, 3.6, 0.1, 10);
  k.box('shutter', W(x1 + 0.06), 1.6, H.z, 0.1, 3.2, 3.6); plaque(k, 'ambulance', W(x1 + 0.13), 3.0, H.z + 2.6, 1.4, 0.36, Math.PI / 2, 'white');
  plaque(k, 'ambulance', W(x1 + 4.22), 3.82, H.z, 2.0, 0.5, Math.PI / 2, 'white');
  // вывеска на крыше стоит на двух стойках и швеллере, а не висит перед фасадом
  for (const s of [-1, 1]) k.box('steel', W(H.x + s * 4.5), H.h + 0.55, z - 0.42, 0.12, 1.1, 0.12); k.box('steel', W(H.x), H.h + 0.08, z - 0.42, 10, 0.16, 0.2);
}
const healthProps = (): { chair: InstP[]; box: InstP[] } => ({ chair: [[W(HEALTH_PROPS.chair[0]), HEALTH_PROPS.chair[1], 0.3]], box: [[W(HEALTH_PROPS.box[0]), HEALTH_PROPS.box[1], 0]] });

// ——— «Изобилие»: открытый гастроном-универмаг с парадным порталом, светлым залом, прилавками, товарами и кассой (#094, #129) ———
function makeIzobilie(k: Kit) {
  const D = IZOB_DOOR, H = IZOB_HALL, x = H.x, z = FACADE_Z, iw = H.w, z0 = H.z0, z1 = H.z1;
  // парадный портал входа с козырьком, колоннами, распахнутыми стеклянными дверями и порогом
  k.box(K('marble'), W(x), 0.05, z + 0.65, D.w + 1.8, 0.1, 1.4);
  for (const s of [-1, 1]) {
    k.box(K('marble'), W(x + s * (D.w / 2 + 0.26)), D.h / 2 + 0.22, z + 0.06, 0.52, D.h + 0.44, 0.65);
    k.box('gold', W(x + s * (D.w / 2 + 0.02)), D.h / 2 + 0.1, z + 0.08, 0.06, D.h + 0.2, 0.68);
    // распахнутые внутрь стеклянно-бронзовые створки двери с латунной ручкой
    k.box(K('bronze'), W(x + s * (D.w / 2 - 0.06)), 1.45, z - 0.52, 0.08, 2.9, 1.05);
    k.box(K('glassD'), W(x + s * (D.w / 2 - 0.06)), 1.65, z - 0.52, 0.095, 1.9, 0.78);
    k.box('gold', W(x + s * (D.w / 2 - 0.13)), 1.15, z - 0.88, 0.04, 0.35, 0.04);
  }
  k.box(K('marble'), W(x), D.h + 0.28, z + 0.12, D.w + 1.5, 0.46, 0.75);
  k.box('gold', W(x), D.h + 0.04, z + 0.14, D.w + 1.56, 0.08, 0.78);
  // нарядный козырёк над входом с лампочками и вывеской «ОТКРЫТО»
  k.box('dark', W(x), D.h + 0.42, z + 1.15, D.w + 2.2, 0.24, 1.7);
  k.box('gold', W(x), D.h + 0.42, z + 2.02, D.w + 2.24, 0.28, 0.05);
  for (let i = 0; i < 9; i++) k.sphere(K(i % 2 ? 'bulbA' : 'bulbB'), W(x - (D.w + 1.6) / 2 + i * (D.w + 1.6) / 8), D.h + 0.28, z + 1.92, 0.055);

  // внутренний светлый ретро-зал гастронома (стены, мраморный пол, потолок с люстрами, прилавок, стеллажи, центральная витрина)
  k.box(K('tileW'), W(x), 0.03, (z0 + 0.12 + z) / 2, iw - 0.36, 0.06, z - z0 - 0.12);
  k.box(K('marble'), W(x), 0.068, (z0 + z) / 2 + 0.4, 2.4, 0.015, z - z0 - 1.2);   // центральная парадная дорожка
  k.box('cream', W(x), H.h - 0.06, (z0 + z1) / 2, iw - 0.36, 0.12, z1 - z0 - 0.16);   // светлый потолок
  // стены зала: тёплый ореховый цоколь + кремовая штукатурка + золотой карниз и пилястры
  k.box('cream', W(x), H.h / 2, z0 + 0.06, iw, H.h, 0.12);
  k.box(K('walnut'), W(x), 0.55, z0 + 0.16, iw - 0.36, 1.1, 0.05);
  for (const s of [-1, 1]) {
    const sx = x + s * (iw / 2 - 0.08);
    k.box('cream', W(sx), H.h / 2, (z0 + 0.14 + z1) / 2, 0.16, H.h, z1 - z0 - 0.14);
    k.box(K('walnut'), W(x + s * (iw / 2 - 0.19)), 0.55, (z0 + 0.16 + z1) / 2, 0.05, 1.1, z1 - z0 - 0.16);
    // внутренние южные простенки по бокам от входа (остановлены до портала, чтобы грани не совпадали)
    const sw = (iw - D.w) / 2 - 0.04;
    k.box('cream', W(x + s * (D.w / 2 + 0.04 + sw / 2)), H.h / 2, (z1 + z - 0.28) / 2, sw, H.h, Math.max(0.2, z - 0.28 - z1));
    // золотые пилястры в углах зала
    for (const pz of [z0 + 0.28, z1 - 0.25]) k.box('gold', W(x + s * (iw / 2 - 0.26)), H.h / 2, pz, 0.18, H.h - 0.14, 0.18);
  }
  k.box('cream', W(x), (D.h + 0.12 + H.h) / 2, (z1 + z - 0.28) / 2, D.w - 0.04, H.h - D.h - 0.12, Math.max(0.2, z - 0.28 - z1));     // внутренняя фрамуга над дверью
  k.box('gold', W(x), H.h - 0.18, z0 + 0.14, iw - 0.2, 0.1, 0.08);
  // три нарядные подвесные люстры-кольца с тёплыми плафонами
  for (const [lx, lz] of [[x, 22.8], [x - 2.3, 25.0], [x + 2.3, 25.0]] as const) {
    k.cyl('gold', W(lx), H.h - 0.35, lz, 0.025, 0.55, 0.025, 8);
    k.torus('gold', W(lx), H.h - 0.65, lz, 0.45, 0.03, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.sphere(K('globe'), W(lx + Math.cos(a) * 0.45), H.h - 0.72, lz + Math.sin(a) * 0.45, 0.09); }
  }
  // прейскурант на задней стене и полки с товарами за прилавком
  plaque(k, 'izobMenu', W(x), 2.75, z0 + 0.17, 2.6, 1.12, 0, 'gold');
  for (const y of [1.2, 1.75]) {
    k.box(K('walnut'), W(x), y, z0 + 0.34, iw - 1.4, 0.05, 0.36);
    for (let i = 0; i < 12; i++) { const tx = x - 3.1 + i * 0.56;
      k.cyl((['red', 'mustard', 'teal', 'cream'] as MK[])[i % 4], W(tx), y + 0.14, z0 + 0.34, 0.09, 0.24, 0.09, 10);
      if (i % 2 === 0) k.cyl('glass', W(tx + 0.18), y + 0.16, z0 + 0.32, 0.045, 0.28, 0.045, 8); }
  }
  // главный длинный прилавок Гастронома с витринным стеклом, весами, кассовым аппаратом и товарами
  const [cx, cz, cw, cd] = H.counter;
  k.box(K('walnut'), W(cx), 0.5, cz, cw, 1.0, cd);
  k.box(K('marble'), W(cx), 1.03, cz, cw + 0.08, 0.06, cd + 0.08);
  k.box('gold', W(cx), 0.12, cz + cd / 2 + 0.02, cw, 0.12, 0.04);
  k.box('glass', W(cx - 0.8), 1.24, cz + 0.08, cw - 1.8, 0.36, cd - 0.22);
  // продукты под стеклом и на прилавке: головки сыра, пирамида консервов, бутылки, весы, кассовый аппарат
  for (let i = 0; i < 4; i++) k.cyl('mustard', W(cx - 2.3 + i * 0.42), 1.13, cz + 0.08, 0.14, 0.14, 0.14, 12);   // головки сыра
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) k.cyl('red', W(cx - 0.4 + row * 0.12 + i * 0.24), 1.12 + row * 0.12, cz + 0.06, 0.09, 0.12, 0.09, 10);   // пирамида консервов
  for (let i = 0; i < 5; i++) k.cyl(i % 2 ? 'teal' : 'cream', W(cx + 0.4 + i * 0.22), 1.18, cz + 0.1, 0.05, 0.24, 0.05, 8);   // бутылки
  // латунные весы и старинный кассовый аппарат справа на прилавке
  k.box('cream', W(cx + 1.55), 1.12, cz, 0.28, 0.14, 0.24); k.cyl('gold', W(cx + 1.55), 1.28, cz, 0.02, 0.22, 0.02, 8); k.cyl('gold', W(cx + 1.55), 1.4, cz, 0.11, 0.03, 0.11, 12, [Math.PI / 2, 0, 0]);
  k.box('dark', W(cx + 2.25), 1.2, cz - 0.04, 0.5, 0.28, 0.38); k.box('gold', W(cx + 2.25), 1.37, cz - 0.12, 0.34, 0.12, 0.06);
  // два боковых стеллажа-витрины у западной и восточной стен с богатой выкладкой
  for (const s of [-1, 1]) {
    const sx = x + s * (iw / 2 - 0.4);
    k.box(K('walnut'), W(sx), 1.1, 23.8, 0.65, 2.2, 4.2);
    k.box('gold', W(sx), 2.24, 23.8, 0.72, 0.08, 4.28);
    for (const y of [0.65, 1.2, 1.75]) {
      k.box('cream', W(sx - s * 0.04), y, 23.8, 0.6, 0.04, 4.0);
      for (let j = 0; j < 7; j++) { const pz = 22.0 + j * 0.6;
        k.cyl((['paintCoral', 'mustard', 'teal', 'cream', 'red'] as MK[])[(j + (s > 0 ? 2 : 0)) % 5], W(sx - s * 0.16), y + 0.14, pz, 0.09, 0.22, 0.09, 10); }
    }
  }
  // центральный островок-витрина с нарядной пирамидой консервов и фруктов
  const [ix, iz, isw, isd] = H.island;
  k.box(K('marble'), W(ix), 0.44, iz, isw, 0.88, isd);
  k.box('gold', W(ix), 0.9, iz, isw + 0.08, 0.06, isd + 0.08);
  for (let row = 0; row < 3; row++) { const n = 3 - row;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      k.cyl((row + a + b) % 2 ? 'mustard' : 'paintCoral', W(ix + (a - (n - 1) / 2) * 0.32), 1.02 + row * 0.16, iz + (b - (n - 1) / 2) * 0.32, 0.11, 0.16, 0.11, 10);
    }
  }
}

// ——— сплошное мощение площади перед Аркой (#190): вся площадь от касс до турникетов в единой брусчатке (y=0.044, зазор 1.8 см над SlumOverhaul) ———
function makeArchPlaza(k: Kit) {
  const A = ARCH_PLAZA, y = 0.044;
  const zMin = A.z0 + 1.5, zMax = A.z1;   // 111.5 .. 135
  const kw = KASSA.w / 2 + 0.18, kd = KASSA.d / 2 + 0.18;
  const kxL = ARCH_KASSY[0][0], kxR = ARCH_KASSY[1][0], kz = ARCH_KASSY[0][1];
  const kz0 = kz - kd, kz1 = kz + kd;
  // проём под Аркой и турникетами
  k.ground(K('cobble'), W(P.arch.x0 - 0.5), A.z0 - 2.2, W(P.arch.x1 + 0.5), zMin, y);
  // северная полоса площади (между стеной и кассами) и южная полоса (от касс до улицы)
  k.ground(K('cobble'), W(A.x0), zMin, W(A.x1), kz0, y);
  k.ground(K('cobble'), W(A.x0), kz1, W(A.x1), zMax, y);
  // средняя полоса между будками касс (вырезая сами будки, чтобы не перекрывать их внутренний пол!)
  k.ground(K('cobble'), W(A.x0), kz0, W(kxL - kw), kz1, y);
  k.ground(K('cobble'), W(kxL + kw), kz0, W(kxR - kw), kz1, y);
  k.ground(K('cobble'), W(kxR + kw), kz0, W(A.x1), kz1, y);
  // парадные гранитные поребрики-обрамления по бокам и вдоль подхода к Арке
  for (const s of [-1, 1]) {
    k.box(K('granite'), W(s * 9.5), 0.055, (zMin + zMax) / 2, 0.42, 0.04, zMax - zMin);
    k.box(K('granite'), W(s * A.x1), 0.09, (zMin + zMax) / 2, 0.36, 0.18, zMax - zMin);
  }
}

// ——— Котлован «Дворец Труда» и свалка Выставки (#130, #131) ———
/** Забор из досок вместо голой нержавейки, щит стройки, башенный кран на уступе, каркас первого этажа с арматурой на дне,
 *  вагончик прораба на кромке; на пустыре рядом — списанный трамвай Проспекта, в нём живут, и щит свалки */
function makeKotlovan(k: Kit) {
  const Ko = P.kotlovan, r = rnd(4077);
  for (const b of KOTLOVAN_FENCE()) { const X = b.w > b.d, len = X ? b.w : b.d;
    k.box('planks', b.x, 1.1, b.z, X ? len : 0.08, 2.2, X ? 0.08 : len);
    for (let a = -len / 2; a <= len / 2 + 0.01; a += 2.5) k.box(K('post'), b.x + (X ? a : 0), 1.2, b.z + (X ? 0 : a), 0.14, 2.4, 0.14);
    for (let a = -len / 2 + 1.25; a < len / 2; a += 7.5) if (r() < 0.6) k.box('paintMustard', b.x + (X ? a + r() * 2 : 0), 0.6 + r() * 0.9, b.z + (X ? 0 : a + r() * 2) + (X ? -0.06 : 0), X ? 1.1 : 0.03, 0.8, X ? 0.03 : 1.1); }   // латки крашеной фанеры
  // щит стройки над забором, лицом к улице
  const bx = (Ko.x0 + Ko.x1) / 2, bz = Ko.z0 + 0.6;
  for (const s of [-1, 1]) k.box('planks', W(bx + s * 4.6), 2.5, bz, 0.2, 5.0, 0.2);
  plaque(k, 'stroika', W(bx), 3.6, bz - 0.12, 10, 2.6, Math.PI, 'planks');
  // кран: решётчатая башня на втором уступе, стрела над Котлованом, противовес, кабина, крюк с бадьёй
  const [cx, cz] = CRANE, y0 = -4.6, top = 26, m = 0.8;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('rust', W(cx + sx * m), (y0 + top) / 2, cz + sz * m, 0.28, top - y0, 0.28);
  for (let y = y0 + 1.2; y < top; y += 2.4) { for (const s of [-1, 1]) { k.box('rust', W(cx), y, cz + s * m, 2 * m, 0.16, 0.16); k.box('rust', W(cx + s * m), y, cz, 0.16, 0.16, 2 * m); }
    const g = new THREE.BoxGeometry(0.08, Math.hypot(2.4, 2 * m), 0.08); g.rotateZ(Math.atan2(2 * m, 2.4)); k.add('rust', g.clone(), W(cx), y + 1.2, cz - m); k.add('rust', g, W(cx), y + 1.2, cz + m); }
  k.box('concrete', W(cx), y0 + 0.48, cz, 3.2, 1.0, 3.2);
  k.box('mustard', W(cx + 12), top + 0.6, cz, 28, 1.0, 1.0); k.box('mustard', W(cx - 5), top + 0.6, cz, 10, 1.0, 1.0); k.box('concrete', W(cx - 8.5), top - 0.4, cz, 2.6, 2.0, 1.6);
  k.box('mustard', W(cx + 1.2), top - 1.0, cz + 1.0, 1.6, 1.8, 1.4); k.box('glass', W(cx + 2.02), top - 0.8, cz + 1.0, 0.03, 1.0, 1.2);
  k.cyl('steel', W(cx), top + 3.4, cz, 0.12, 5.6, 0.12, 6); for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.03, 0.03, Math.hypot(s > 0 ? 24 : 8, 5), 4); g.rotateZ(Math.atan2(s > 0 ? 24 : 8, 5) * -s); k.add('dark', g, W(cx + s * (s > 0 ? 12 : 4)), top + 3.6, cz); }
  const hx = cx + 17; k.box('dark', W(hx), top, cz, 1.0, 0.4, 1.2); k.cyl('dark', W(hx), (top + 4) / 2, cz, 0.02, top - 4, 0.02, 4); k.cyl('rust', W(hx), 3.4, cz, 0.7, 1.4, 0.5, 12);
  // каркас на дне: колонны с торчащей арматурой, недолитая плита
  const fy = -14.6, fx = (Ko.x0 + Ko.x1) / 2, fz = (Ko.z0 + Ko.z1) / 2;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const px = fx - 6 + i * 6, pz = fz - 3 + j * 6, h = 3.4 + r() * 1.2; k.box('concrete', W(px), fy + h / 2, pz, 0.5, h, 0.5);
    for (let q = 0; q < 4; q++) k.cyl('rust', W(px + (q % 2 ? 0.15 : -0.15)), fy + h + 0.5, pz + (q < 2 ? 0.15 : -0.15), 0.015, 1.0 + r() * 0.6, 0.015, 4, [r() * 0.3 - 0.15, 0, r() * 0.3 - 0.15]); }
  k.box('concrete', W(fx - 3), fy + 3.55, fz - 3, 6.5, 0.3, 0.6); k.box('concrete', W(fx - 3), fy + 3.6, fz, 5.5, 0.22, 6);
  // вагончик прораба на кромке
  const tx = Ko.x1 - 9, tz = Ko.z0 + 2.2; k.box('paintTeal', W(tx), 1.45, tz, 6, 2.5, 2.3); k.box('rust', W(tx), 2.75, tz, 6.2, 0.1, 2.5); k.box('dark', W(tx - 1.5), 1.6, tz - 1.16, 1.2, 0.8, 0.04); k.box('planks', W(tx + 1.8), 1.2, tz - 1.16, 0.9, 2.0, 0.04);
  for (const s of [-1, 1]) k.box('concrete', W(tx + s * 2.3), 0.1, tz, 0.6, 0.2, 2.0);
  // списанный трамвай на шпалах: облезлый красный, выбитые окна, печная труба и бельё — в нём живут
  const [wx, wz] = TRAM_WRECK;
  for (const o of [-3.2, 0, 3.2]) k.box('planks', W(wx), 0.12, wz + o, 2.6, 0.24, 0.3);
  // кузов со скруглёнными торцами: низ и пояс над окнами коралловые, кремовая полоса, окна поясом между стойками, крыша в два уступа
  const plan = (w: number, l: number, rr: number, h: number) => { const s = new THREE.Shape(), a = w / 2, b = l / 2; s.moveTo(-a + rr, -b); s.lineTo(a - rr, -b); s.quadraticCurveTo(a, -b, a, -b + rr); s.lineTo(a, b - rr); s.quadraticCurveTo(a, b, a - rr, b); s.lineTo(-a + rr, b); s.quadraticCurveTo(-a, b, -a, b - rr); s.lineTo(-a, -b + rr); s.quadraticCurveTo(-a, -b, -a + rr, -b);
    return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2); };
  k.add(K('wreckPaint'), plan(2.4, 9.2, 0.55, 1.0), W(wx), 0.5, wz); k.add('cream', plan(2.44, 9.24, 0.57, 0.1), W(wx), 1.42, wz); k.add('dark', plan(2.32, 9.12, 0.52, 1.0), W(wx), 1.5, wz); k.add(K('wreckPaint'), plan(2.4, 9.2, 0.55, 0.32), W(wx), 2.45, wz);
  k.add('cream', plan(2.5, 9.3, 0.6, 0.14), W(wx), 2.77, wz); k.add('cream', plan(1.9, 8.4, 0.6, 0.16), W(wx), 2.91, wz); k.box('dark', W(wx), 0.42, wz, 2.0, 0.36, 8);
  for (const s of [-1, 1]) for (let i = 0; i <= 6; i++) k.box(K('wreckPaint'), W(wx + s * 1.17), 1.98, wz - 4.1 + i * 1.367, 0.07, 0.96, 0.16);
  for (const s of [-1, 1]) { const fz2 = wz + s * 4.57; for (const o of [-0.62, 0, 0.62]) k.box(K('wreckPaint'), W(wx + o), 1.98, fz2, 0.08, 0.96, 0.08); k.box(s < 0 ? 'glass' : 'planks', W(wx - 0.31), 1.98, fz2, 0.54, 0.8, 0.05); k.box('glass', W(wx + 0.31), 1.98, fz2, 0.54, 0.8, 0.05);   // лобовое стекло; сзади половина забита доской
    k.cyl('steel', W(wx), 1.05, wz + s * 4.62, 0.17, 0.08, 0.17, 16, [Math.PI / 2, 0, 0]); k.cyl('dark', W(wx), 1.05, wz + s * 4.665, 0.13, 0.03, 0.13, 16, [Math.PI / 2, 0, 0]); k.box('rust', W(wx), 0.56, wz + s * 4.64, 1.7, 0.16, 0.14); }   // фара без стекла, буфер
  for (const [s, o] of [[-1, -3.9], [-1, 3.9], [1, 3.9]] as const) { k.box('rust', W(wx + s * 1.205), 1.32, wz + o * 0.86, 0.03, 1.6, 0.78); k.box('dark', W(wx + s * 1.225), 1.32, wz + o * 0.86, 0.02, 1.5, 0.04); k.box('steel', W(wx + s * 1.3), 0.42, wz + o * 0.86, 0.24, 0.05, 0.8); }   // двери-гармошки и подножки
  for (let i = 0; i < 6; i++) { const oz = wz - 3.5 + i * 1.4; for (const s of [-1, 1]) k.box(r() < 0.35 ? 'planks' : 'glass', W(wx + s * 1.18), 1.98, oz + 0.07, 0.04, 0.86, 1.1); }
  for (let i = 0; i < 7; i++) k.box('rust', W(wx + (r() < 0.5 ? -1.21 : 1.21)), 0.85 + r() * 0.3, wz - 2.4 + r() * 4.8, 0.03, 0.2 + r() * 0.3, 0.3 + r() * 0.5);
  k.cyl('rust', W(wx + 0.6), 3.6, wz + 2.6, 0.08, 1.2, 0.08, 8); k.cyl('dark', W(wx + 0.6), 4.25, wz + 2.6, 0.14, 0.1, 0.12, 8);
  plaque(k, 'tramPlate', W(wx), 2.61, wz - 4.64, 1.25, 0.24, Math.PI, 'cream');
  for (const s of [-1, 1]) k.cyl('planks', W(wx + s * 3.2), 1.0, wz + 1, 0.05, 2.0, 0.05, 6); k.cyl('dark', W(wx), 1.95, wz + 1, 0.008, 6.4, 0.008, 4, [0, 0, Math.PI / 2]);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? 'canvasG' : 'cream', W(wx - 2.4 + i * 1.1), 1.55, wz + 1, 0.7, 0.8, 0.02);
  // щит свалки
  const [sx, sz] = DUMP_SIGN; k.cyl('planks', W(sx), 1.6, sz, 0.09, 3.2, 0.09, 8); plaque(k, 'dump', W(sx), 2.6, sz - 0.1, 1.8, 0.8, Math.PI, 'planks');
}
const KOTLOVAN_FENCE = () => { const Ko = P.kotlovan; return PLATEAU_BOXES.filter(b => b.kind === 'fence' && b.x - W(0) >= Ko.x0 - 1 && b.x - W(0) <= Ko.x1 + 1 && b.z >= Ko.z0 - 1 && b.z <= Ko.z1 + 1); };

// ——— «Аврора»: двери за колоннадой и афиши в световых коробах ———
function afishaTex() {
  return canvas(256, 384, g => { g.fillStyle = mix(PAL.rustDark, PAL.coral, 0.25); g.fillRect(0, 0, 256, 384); g.strokeStyle = PAL.vaultYellow; g.lineWidth = 6; g.strokeRect(10, 10, 236, 364);
    g.fillStyle = PAL.cream; g.beginPath(); g.ellipse(128, 150, 70, 90, 0, 0, TAU); g.fill(); g.fillStyle = PAL.rustDark; g.fillRect(88, 130, 22, 10); g.fillRect(146, 130, 22, 10); g.fillRect(108, 190, 40, 8);
    g.fillStyle = PAL.vaultYellow; g.textAlign = 'center'; g.font = `700 34px ${FONT}`; g.fillText('«ЗАВТРА —', 128, 290); g.fillText('ЭТО МЫ»', 128, 326); g.font = `500 20px ${SMALL}`; g.fillStyle = PAL.cream; g.fillText('сегодня в 19:00', 128, 356); });
}
function makeAurora(k: Kit) {
  const A = P.aurora, fz = A.z + (-4 + (A.d / A.s - 8) / 2) * A.s;   // лицо корпуса за колоннадой (по чертежу Plateau.tsx)
  for (const o of [-1, 0, 1]) { const x = A.x + o * 2.43;
    k.box(K('marble'), W(x), 1.85, fz + 0.04, 1.9, 3.7, 0.08); k.box(K('bronze'), W(x), 1.6, fz + 0.1, 1.5, 3.2, 0.06); k.box('gold', W(x), 3.3, fz + 0.12, 1.6, 0.08, 0.04); k.box(K('glassD'), W(x), 2.0, fz + 0.14, 1.1, 1.6, 0.02); }
  for (const o of [-2, 2, -3, 3]) { const x = A.x + o * 2.43; k.box('goldN', W(x), 1.9, fz + 0.05, 1.32, 1.9, 0.08); k.add(K('afisha'), new THREE.PlaneGeometry(1.2, 1.8), W(x), 1.9, fz + 0.1); }
}

// ——— Арка «Прогресс» (#127, #188): парадный гранитный цоколь, мраморные пилястры по сторонам панно «Наука» и «Труд»,
// бронзовые капители, медальоны и парадные бра. Всё в 0,06 м от коробки устоя (plateau.ts)
function makeArchDress(k: Kit) {
  const z = P.wall.z1;
  for (const s of [-1, 1]) { const x = s * 20;
    k.box(K('graniteDark'), W(x), 1.2, z, 8.1, 2.4, 8.1); k.box('gold', W(x), 2.43, z, 8.18, 0.1, 8.18);
    for (const y of [4.6, 21.6, 25.1, 28.6]) k.box(K('granite'), W(x), y, z, 8.06, 0.18, 8.06);   // пояса руста — над и под панно (утоплены на 3 см под пилястры)
    for (const f of [-1, 1]) for (const e of [-1, 1]) {
      k.box(K('marble'), W(x + e * 3.78), 15.2, z + f * 3.78, 0.56, 25.6, 0.56);   // светлые мраморные угловые пилястры
      k.box('gold', W(x + e * 3.78), 28.1, z + f * 3.78, 0.68, 0.32, 0.68);        // золотые капители пилястр
    }
    plaque(k, s < 0 ? 'mosaic0' : 'mosaic1', W(x), 13.2, z + 4.14, 5.4, 12.15, 0, 'bronze');   // панно лицом к площади Сто первого
    k.box('gold', W(x), 7.0, z + 4.16, 5.8, 0.16, 0.08); k.box('gold', W(x), 19.35, z + 4.16, 5.8, 0.16, 0.08);
    k.cyl('gold', W(x), 23.35, z + 4.16, 0.85, 0.08, 0.85, 5, [Math.PI / 2, 0, 0]);   // латунная звезда-медальон над панно
    for (const e of [-1, 1]) { const bx = x + e * 3.2;   // бра: кронштейн, плафон
      k.box(K('bronze'), W(bx), 4.2, z + 4.15, 0.1, 0.5, 0.25); k.cyl(K('bronze'), W(bx), 4.5, z + 4.22, 0.04, 0.16, 0.04, 8, [Math.PI / 2, 0, 0]); k.sphere(K('globe'), W(bx), 4.72, z + 4.32, 0.22); }
  }
}
/** Будки у Арки изнутри (#137): с Проспекта видна задняя стенка — была голая мятная плоскость. Теперь — кафельный цоколь, служебная
 *  дверь, плакат в латунной рамке, вывеска лицом к городу на козырьке */
function makeBooths(k: Kit) {
  ARCH_BOOTHS.forEach(([x, bz], i) => { const back = bz - 2.0;
    k.box(K('tileW'), W(x), 0.32, back - 0.02, 7.0, 0.64, 0.04); for (const e of [-1, 1]) k.box(K('tileW'), W(x + e * 3.52), 0.32, bz, 0.04, 0.64, 4.0);
    k.box(K('walnut'), W(x - 2.3), 1.06, back - 0.03, 0.95, 2.08, 0.05); k.box('gold', W(x - 2.0), 1.05, back - 0.07, 0.04, 0.04, 0.14); k.box(K('bronze'), W(x - 2.3), 2.16, back - 0.04, 1.1, 0.08, 0.07);
    plaque(k, i ? 'booth1' : 'booth0', W(x + 1.0), 1.75, back - 0.035, 2.5, 1.56, Math.PI, 'gold');
    plaque(k, i ? 'boothN1' : 'boothN0', W(x), 4.2, bz - 2.25, 5.4, 0.8, Math.PI, 'dark');
    for (const e of [-1, 1]) k.box('dark', W(x + e * 2.4), 3.86, bz - 2.0, 0.06, 0.12, 0.5);   // упоры вывески на козырьке
  });
}
/** «Изобилие» (#169, #146, #094): барабан с разомкнутым парадным входом на юг, гранитный цоколь, латунный карниз, окна и витрины крыльев */
function makeIzobilieDress(k: Kit) {
  const I = P.izobilie, R = I.d / 2, cz = I.z, cx = I.x;
  // цоколь и карниз разомкнуты в секторе парадной двери (чтобы не перекрывать вход!)
  k.add(K('graniteDark'), new THREE.CylinderGeometry(R + 0.1, R + 0.1, 0.6, 48, 1, true, 0.25, TAU - 0.5), W(cx), 0.3, cz);
  k.add('gold', new THREE.CylinderGeometry(R + 0.14, R + 0.14, 0.14, 64, 1, true), W(cx), 3.86, cz);   // кольца без крышек: крышка цоколя заливала пол зала синим, крышка карниза висела под потолком
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU, dx = Math.cos(a) * R, dz = Math.sin(a) * R;
    if (dz > 7 || Math.abs(dx) > 4.2 && Math.abs(dz) < 7.4) continue;   // перед дверью — вывеска, по бокам — крылья
    const ry = Math.atan2(Math.cos(a), Math.sin(a)), at = (r: number): [number, number] => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    const [fx, fz] = at(R + 0.06), [gx, gz] = at(R + 0.09);
    k.box(K('bronze'), W(fx), 2.0, fz, 1.6, 2.5, 0.06, ry); k.box(K('glassD'), W(gx), 2.0, gz, 1.36, 2.26, 0.02, ry);
    const [mx, mz] = at(R + 0.11); k.box('gold', W(mx), 2.0, mz, 0.05, 2.26, 0.03, ry); k.box('gold', W(mx), 2.55, mz, 1.36, 0.05, 0.03, ry);
  }
  for (const s of [-1, 1]) { k.box('steel', W(cx + s * 2.3), 4.75, cz + R + 0.44, 0.1, 1.5, 0.1); k.box('steel', W(cx + s * 2.3), 5.2, cz + R - 0.2, 0.06, 0.06, 1.3); }   // вывеска над козырьком — на стойках
  for (const s of [-1, 1]) { const wx = cx + s * 6.5, fz = cz + 7;   // крылья 4 × 14 м, высота 3
    plaque(k, s < 0 ? 'vitr0' : 'vitr1', W(wx), 1.4, fz + 0.04, 3.2, 1.8, 0, 'bronze');
    k.box(K('graniteDark'), W(wx), 0.25, fz + 0.04, 4.0, 0.5, 0.08);
    plaque(k, s < 0 ? 'shop0' : 'shop1', W(wx), 2.65, fz + 0.04, 3.4, 0.48, 0, 'gold');
  }
  { const wx = cx + 8.5;   // восточный бок крыла — к «Космосу»: ещё две витрины
    for (const dz of [-3.4, 3.4]) { plaque(k, dz < 0 ? 'vitr1' : 'vitr0', W(wx + 0.04), 1.4, cz + dz, 3.2, 1.8, Math.PI / 2, 'bronze'); k.box(K('graniteDark'), W(wx + 0.04), 0.25, cz + dz, 0.08, 0.5, 4.0); } }
}

/** Огни района: бегущие лампочки по времени, ночью горят плафоны и торшеры */
export function Prospekt() {
  const built = useMemo(() => { const k = new Kit(); makeBoulevard(k); makeRest(k); makeCosmos(k); makeSpire(k); makeAutomatics(k); makeCafes(k); makeHealth(k); makeIzobilie(k); makeAurora(k); makeKotlovan(k); makeArchDress(k); makeArchPlaza(k); makeBooths(k); makeIzobilieDress(k); return meshesOf(k); }, []);
  useEffect(() => () => built.forEach(m => m.geometry.dispose()), [built]);
  const globes = useMemo(() => { const g = new THREE.SphereGeometry(0.38, 18, 12), M = PMT(), list = [...LAMP_GLOBES(), ...SPIRE_TORCH], m = new THREE.InstancedMesh(g, M.globe, list.length), o = new THREE.Object3D();
    list.forEach(([x, z], i) => { const torch = i >= list.length - SPIRE_TORCH.length; o.position.set(W(x), torch ? 3.62 : 6.2, z); o.scale.setScalar(torch ? 0.75 : 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.raycast = () => {}; return m; }, []);
  useFrame(() => {
    const M = PMT(), off = net.legends.flags.opening_outcome === 'blackout', n = off ? 0 : SKY.night * (net.legends.flags.m11_sun === 'dark' ? 0.5 : 1), c = performance.now() / 1000, ph = Math.floor(c * 3) % 2;
    M.bulbA.emissiveIntensity = 0.3 + n * (ph ? 3.4 : 0.6) + (1 - n) * (ph ? 0.8 : 0); M.bulbB.emissiveIntensity = 0.3 + n * (ph ? 0.6 : 3.4) + (1 - n) * (ph ? 0 : 0.8);
    M.globe.emissiveIntensity = 0.15 + n * 2.6; M.vitr0.emissiveIntensity = M.vitr1.emissiveIntensity = 0.15 + n * 0.9; M.redCross.emissiveIntensity = 0.4 + n * 1.8;
  });
  const chairs = useMemo(() => chairList(), []), hp = useMemo(() => healthProps(), []);
  const front = (x: number, z: number, y: number, c: string, i: number, d = 14): [number, number, number, string, number, number] => [x, y, z, c, i, d];
  const L = [front(COSMOS_DOOR.x, FACADE_Z + 2.4, 3.6, PAL.lampWarm, 10), front(0, FACADE_Z + 3, 6.2, PAL.lampBulb, 14, 18), front(AUTO_DOOR.x, AUTO_FRONT_Z - 2.6, 3.2, PAL.lampBulb, 9),
    front(PROSPECT_SHOPS[0].x, FACADE_Z - 3, 3.2, PAL.lampSoft, 5, 9), front(PROSPECT_SHOPS[1].x, FACADE_Z - 3, 3.2, PAL.lampSoft, 5, 9), front(IZOB_HALL.x, 23.2, 3.1, PAL.lampWarm, 11, 13), front(BILLBOARD.x, BILLBOARD.z, BILLBOARD.y + BILLBOARD.h + 0.6, PAL.lampSoft, 6, 9)];
  return <>
    {built.map((m, i) => <primitive key={i} object={m} />)}
    <primitive object={globes} />
    <Inst name="dining_chair_02" list={chairs} /><Inst name="wheelchair_01" list={hp.chair} /><Inst name="medical_box" list={hp.box} />
    {L.map(([x, y, z, c, k, d], i) => <pointLight key={i} position={[W(x), y, z]} color={c} intensity={k} distance={d} decay={1.6} />)}
  </>;
}
