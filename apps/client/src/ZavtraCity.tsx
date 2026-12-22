// Въезд в город «Прогресс» со стороны долины (#037–#041).
// Внизу — застава у Арки: пилоны с бетонными ладонями, держащими солнце, стены с башнями, в проёме КПП «Серпантин» (шлагбаум,
// сетчатые ворота, будка сержанта, мешки, пешие у обочины — въезд только на машине, решение Р1 в docs/locations/progress-v2.md),
// заваренные люки канализации, мёртвая станция монорельса «Выставка» и эстакада Серпантина.
// За заставой — обрыв Восточного плато в 38 м (граница долины x 1480): по стене петлями поднимается Серпантин, рядом лезет
// балка монорельса, а наверху за парапетом стоит город — кварталы с окнами, высотки, Шпиль, ракета «Космоса», Колесо.
// Всё, во что упирается игрок у Арки, — ZAVTRA_GATE_BOXES (shared/legends/zavtra.ts) и EXPO_KPP_BOXES (shared/legends/expo.ts).
import { useMemo, useRef, useState } from 'react';
import { EXTRA_GROUND } from './extraGround';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ZAVTRA, ZAVTRA_GATE as G } from '../../../packages/shared/src/legends/zavtra.ts';
import { EXPO_KPP as KPP } from '../../../packages/shared/src/legends/expo.ts';
import { ExpoEntry } from './ExpoEntry';
import { STATION_STAIR, STATION_LANDING, MISSION_TENT } from '../../../packages/shared/src/legends/expoEntry.ts';
import { rampTop, SERP_TOP, CLIFF_FACE, SERP_LEGS, SERP_W, SERP_OUT, SERP_FACE_CLEAR, SERP_TOP_GATE_Z, serpLaneX, sst, taper, foot, cliffBase, xAt, edgeX } from '../../../packages/shared/src/legends/serpentine.ts';
import { makeMonorailCar } from './MonorailTrain';
import { net } from './net';
import { pbr } from './pbr';
import { Sign } from './Surface';
import { Built, Kit, noRay, rnd, type MK } from './PlateauKit';
import { PAL } from './style/palette';
import { farGlow, farGlowLevel } from './style/materials';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

function makeClockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#141a24';
  g.beginPath(); g.arc(256, 256, 248, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f5c451'; g.lineWidth = 14;
  g.beginPath(); g.arc(256, 256, 232, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#38e8ff'; g.lineWidth = 4;
  g.beginPath(); g.arc(256, 256, 210, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.strokeStyle = i % 3 === 0 ? '#ffd870' : '#7dd3fc';
    g.lineWidth = i % 3 === 0 ? 10 : 5;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165);
    g.lineTo(256 + Math.cos(a) * 204, 256 + Math.sin(a) * 204);
    g.stroke();
  }
  // Стрелки остановлены навсегда на 09:47
  const hAngle = ((9 + 47 / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const mAngle = (47 / 60) * Math.PI * 2 - Math.PI / 2;
  g.strokeStyle = '#fff3c4'; g.lineWidth = 14; g.lineCap = 'round';
  g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(hAngle) * 115, 256 + Math.sin(hAngle) * 115); g.stroke();
  g.strokeStyle = '#38e8ff'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(mAngle) * 172, 256 + Math.sin(mAngle) * 172); g.stroke();
  g.fillStyle = '#f5c451'; g.beginPath(); g.arc(256, 256, 16, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffd97a'; g.font = '700 44px monospace'; g.textAlign = 'center';
  g.fillText('09:47', 256, 378);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCounterTexture(visitors: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#12151c'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#e8b83a'; g.lineWidth = 10; g.strokeRect(8, 8, 1008, 240);
  g.fillStyle = '#4be3ff'; g.font = '700 38px Oswald, sans-serif'; g.textAlign = 'center';
  g.fillText('ВСЕСОЮЗНАЯ ВЫСТАВКА «ПРОГРЕСС-2077» · НАС УЖЕ:', 512, 62);
  const digits = String(Math.max(0, Math.floor(visitors))).padStart(7, '0');
  for (let i = 0; i < digits.length; i++) {
    const x = 142 + i * 108;
    g.fillStyle = '#1e2430'; g.fillRect(x, 88, 92, 128);
    g.strokeStyle = '#d4a028'; g.lineWidth = 3; g.strokeRect(x, 88, 92, 128);
    g.fillStyle = '#ffe58f'; g.font = '700 84px monospace';
    g.fillText(digits[i], x + 46, 180);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ——— ОБРЫВ ВОСТОЧНОГО ПЛАТО ———
// Подножие идёт чуть восточнее границы долины, лицо в 16 м по горизонтали поднимается на TOP с тремя уступами-слоями;
// к краям (z 150 и 565) обрыв сходит на нет и отступает — плато кончается отрогом, а не стеной из ниоткуда.
const TOP = SERP_TOP, FACE = CLIFF_FACE, SH = 60;   // форма обрыва и Серпантина — legends/serpentine.ts (по ней едет и машина)
const cliffH = (x: number, z: number) => {
  const d = x - foot(z); if (d <= 0) return -1.5;
  const n = Math.sin(x * 0.71 + z * 0.31) * Math.sin(z * 0.53 - x * 0.23) * 0.9 + Math.sin(z * 1.7 + x * 0.9) * 0.35;
  return cliffBase(x, z) + n * Math.min(1, d / 2) * (d < FACE ? 0.6 : 0.4 * (1 - sst(d, FACE, FACE + 10)));
};

EXTRA_GROUND.push((x, z) => x >= 1477 && x <= 1790 && z >= 130 && z <= 580 ? cliffH(x, z) : -Infinity);

function cliffGeo() {
  const xs: number[] = [], zs: number[] = [];
  for (let x = 1477; x < 1500; x += 0.7) xs.push(x); for (let x = 1500; x <= 1790; x += 10) xs.push(x);
  for (let z = 130; z <= 580; z += 2) zs.push(z);
  const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), idx: number[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; pos[k] = xs[i]; pos[k + 1] = cliffH(xs[i], zs[j]); pos[k + 2] = zs[j]; }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // UV в метрах: сверху — по плану, на лице — вдоль обрыва и по высоте (слои ложатся горизонтально)
  const nrm = g.attributes.normal, uv = new Float32Array(nx * nz * 2);
  for (let v = 0; v < nx * nz; v++) { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; if (Math.abs(nrm.getY(v)) > 0.75) { uv[v * 2] = x; uv[v * 2 + 1] = z; } else { uv[v * 2] = z + x * 0.3; uv[v * 2 + 1] = y; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// ——— сборка в мировых координатах ———
const tilt = (k: Kit, m: MK, a: [number, number, number], b: [number, number, number], w: number, h: number) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  // развёртка в метрах: у наклонной детали Kit.box её не считает, и асфальт первого подъёма был размазан на всю длину
  const g = new THREE.BoxGeometry(w, h, len + 0.05), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
  for (let i = 0; i < p.count; i++) t.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getY(i) : p.getX(i), Math.abs(n.getZ(i)) > 0.5 ? p.getY(i) : p.getZ(i));
  k.add(m, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, [-Math.asin(dy / len), Math.atan2(dx, dz), 0]);
};
/** Кусок «руки»: брусок длиной len из точки (y, z), наклонённый к z на угол a; возвращает конец */
const limb = (k: Kit, x: number, y: number, z: number, len: number, a: number, w: number, t: number): [number, number] => {
  k.add('concrete', new THREE.BoxGeometry(w, len, t), x, y + Math.cos(a) * len / 2, z + Math.sin(a) * len / 2, [a, 0, 0]);
  return [y + Math.cos(a) * len, z + Math.sin(a) * len];
};
const SUN: [number, number, number] = [G.x, 21.9, 350];

/** Застава у Арки: площадь, пилоны с ладонями, стены, кассы, турникеты */
function makeGate(k: Kit) {
  const X = G.x;
  // площадь перед Аркой — асфальт КПП (ExpoEntry.tsx, #109); светлая плитка читалась кафелем посреди пустоши
  for (const [i, zb] of G.pylons.entries()) {
    const s = i === 0 ? 1 : -1;
    k.box('concrete', X, 0.5, zb, 3.1, 1, 3.1); k.box('concrete', X, 6.5, zb, 3, 11, 3); k.box('dark', X, 12.15, zb, 3.4, 0.5, 3.4);
    k.box('cyan', X - 1.52, 6.6, zb, 0.06, 9, 0.24); k.box('cyan', X + 1.52, 6.6, zb, 0.06, 9, 0.24);
    k.box('dark', X - 1.53, 2.4, zb, 0.06, 0.62, 2.3);   // доска под бронзовую табличку (надпись — ZavtraHorizon3D, #106)
    // ладонь: предплечье, кисть, четыре пальца — тянутся к солнцу над проходом
    let [y, z] = limb(k, X, 12.3, zb, 7.2, s * 0.35, 1.9, 2.2);
    [y, z] = limb(k, X, y - 0.3, z, 3.4, s * 0.75, 1.5, 3.0);
    for (const dx of [-0.6, -0.2, 0.2, 0.6]) limb(k, X + dx, y - 0.25, z, 2.3 - Math.abs(dx) * 0.6, s * 1.12, 0.38, 0.55);
    k.add('gold', new THREE.BoxGeometry(2.05, 0.35, 2.35), X, 13.2, zb + s * 0.32, [s * 0.35, 0, 0]);   // латунный обруч на запястье
  }
  // перемычка с девизом и щит счётчика под ней
  k.box('dark', X, 9.4, 350, 1.0, 1.3, 11); k.box('gold', X - 0.52, 8.72, 350, 0.06, 0.12, 11);
  k.box('dark', X, 7.7, 350, 0.3, 2.2, 7.9);
  for (const z of [347, 353]) k.box('steel', X, 8.7, z, 0.12, 0.3, 0.12);
  // стены с пилястрами и полосой выгоревшей эмали, по краям — башни с фонарями
  const wall = (z0: number, z1: number) => {
    const zc = (z0 + z1) / 2, L = z1 - z0;
    k.box('concrete', X, 3.2, zc, 1.4, 6.4, L); k.box('dark', X, 6.52, zc, 1.6, 0.25, L); k.box('concrete', X, 0.35, zc, 1.55, 0.7, L);
    for (let z = z0 + 2; z < z1 - 1; z += 4) k.box('concrete', X, 3.2, z, 1.55, 6.4, 0.6);
    for (const sx of [-1, 1]) k.box('mustard', X + sx * 0.71, 5.5, zc, 0.04, 0.45, L - 0.4);
  };
  wall(G.towers[0] + 1.6, G.pylons[0] - 1.5); wall(G.pylons[1] + 1.5, G.towers[1] - 1.6);
  for (const z of G.towers) { k.box('concrete', X, 4.5, z, 3.2, 9, 3.2); k.box('dark', X, 9.15, z, 3.6, 0.3, 3.6); k.cyl('dark', X, 9.6, z, 0.22, 0.6, 0.22, 8); k.sphere('lampN', X, 10.1, z, 0.42); }
}

// КПП «Серпантин» (навес досмотра, будка, шлагбаум и распашные ворота, стоянка пеших) — ExpoEntry.tsx

/** Люки старой канализации за шлагбаумом: крышки на месте и заварены крест-накрест (лаз в город закрыла охрана Выставки) */
function makeHatches(k: Kit) {
  for (const [x, z] of [ZAVTRA.sewer, [1450.5, 360.5] as [number, number]]) {
    k.cyl('concrete', x, 0.12, z, 0.85, 0.24, 0.9, 16); k.cyl('rust', x, 0.265, z, 0.64, 0.05, 0.64, 16);
    for (const a of [0.6, -0.6]) k.box('iron', x, 0.3, z, 1.4, 0.04, 0.08, a);
  }
}

/** Станция монорельса «Выставка»: платформа на столбах, навес с рамой вывески, честная лестница с поворотной площадкой, ретро-вагон «Стрела»; миссия Союза */
function makeStation(k: Kit) {
  const P = G.plat, S = STATION_STAIR, SL = STATION_LANDING, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
  // плита платформы, полоса безопасности, опоры и навес
  k.box('concrete', cx, P.y - 0.2, cz, P.x1 - P.x0, 0.4, P.z1 - P.z0);
  k.box('gold', cx, P.y + 0.015, P.z0 + 0.28, P.x1 - P.x0, 0.02, 0.18);
  for (const x of [1424, 1431, 1437, 1443]) k.box('concrete', x, (P.y - 0.4) / 2, 333.5, 0.8, P.y - 0.4, 0.8);
  for (const x of [1423, 1430, 1437, 1443]) k.cyl('steel', x, P.y + 1.6, P.z1 - 0.2, 0.1, 3.2, 0.1, 8);
  k.box('dark', cx, P.y + 3.3, cz, P.x1 - P.x0 + 0.6, 0.25, 4.6);
  k.box('cyan', cx, P.y + 3.2, P.z1 + 0.42, P.x1 - P.x0 + 0.4, 0.06, 0.05);
  // прочная рама для вывески «СТАНЦИЯ «ВЫСТАВКА»» НАД крышей навеса (не висит в воздухе и не перекрывает камеру, #179, #180)
  for (const sx of [-2.4, 0, 2.4]) k.box('steel', 1433 + sx, P.y + 3.85, P.z1 + 0.34, 0.1, 0.9, 0.1);
  k.box('dark', 1433, P.y + 4.02, P.z1 + 0.38, 5.4, 1.15, 0.08);
  // перила южного края платформы: чистый проём 2,4 м напротив поворотной площадки SL (#178)
  for (const [a, b] of [[P.x0, SL.x0], [SL.x1, P.x1]]) {
    if (b - a < 0.2) continue;
    const n = Math.max(1, Math.round((b - a) / 1.5));
    for (let i = 0; i <= n; i++) k.box('steel', a + (b - a) * i / n, P.y + 0.5, P.z1 - 0.06, 0.05, 1.0, 0.05);
    k.box('steel', (a + b) / 2, P.y + 1.0, P.z1 - 0.06, b - a, 0.05, 0.05);
    k.box('steel', (a + b) / 2, P.y + 0.52, P.z1 - 0.06, b - a, 0.035, 0.035);
  }
  // верхняя поворотная площадка вплотную к платформе: плита, две опоры до земли, перила по западу и югу
  const lx = (SL.x0 + SL.x1) / 2, lz = (SL.z0 + SL.z1) / 2, lw = SL.x1 - SL.x0, ld = SL.z1 - SL.z0;
  k.box('concrete', lx, SL.y - 0.2, lz, lw, 0.4, ld);
  for (const px of [SL.x0 + 0.35, SL.x1 - 0.35]) k.box('concrete', px, (SL.y - 0.4) / 2, SL.z1 - 0.35, 0.5, SL.y - 0.4, 0.5);
  // западное и южное перило поворотной площадки (север открыт на платформу, восток — на лестницу!)
  k.box('steel', SL.x0 + 0.06, SL.y + 1.0, lz, 0.05, 0.05, ld);
  k.box('steel', SL.x0 + 0.06, SL.y + 0.52, lz, 0.035, 0.035, ld);
  for (const pz of [SL.z0 + 0.08, lz, SL.z1 - 0.08]) k.box('steel', SL.x0 + 0.06, SL.y + 0.5, pz, 0.05, 1.0, 0.05);
  k.box('steel', lx, SL.y + 1.0, SL.z1 - 0.06, lw, 0.05, 0.05);
  k.box('steel', lx, SL.y + 0.52, SL.z1 - 0.06, lw, 0.035, 0.035);
  for (const px of [SL.x0 + 0.08, lx, SL.x1 - 0.06]) k.box('steel', px, SL.y + 0.5, SL.z1 - 0.06, 0.05, 1.0, 0.05);
  // честная лестница — широкий марш 2,4 м от земли до поворотной площадки: ступени 0,30 × 0,18 м, два косоура, колонны, перила со стойками (#176, #178)
  const n = 46, L = S.x1 - S.x0, sw = S.z1 - S.z0, sz = (S.z0 + S.z1) / 2;
  for (let i = 0; i < n; i++) {
    const top = (i + 1) * P.y / n;
    k.box('concrete', S.x1 - (i + 0.5) * L / n, top - 0.09, sz, L / n + 0.02, 0.18, sw);
  }
  for (const z of [S.z0 + 0.18, S.z1 - 0.18]) tilt(k, 'concrete', [S.x1, -0.18, z], [S.x0, P.y - 0.32, z], 0.32, 0.42);
  for (const f of [0.28, 0.58, 0.86]) {
    const x = S.x1 - f * L, top = f * P.y - 0.35;
    for (const z of [S.z0 + 0.25, S.z1 - 0.25]) k.box('concrete', x, top / 2, z, 0.42, top, 0.42);
    k.box('concrete', x, top - 0.16, sz, 0.38, 0.32, sw - 0.4);
  }
  // стальные перила марша с обеих сторон: заканчиваются ровно у x = S.x0 (стык с площадкой/платформой, выход свободен!)
  for (const z of [S.z0 + 0.06, S.z1 - 0.06]) {
    tilt(k, 'steel', [S.x1, 1.02, z], [S.x0, P.y + 1.0, z], 0.05, 0.05);
    tilt(k, 'steel', [S.x1, 0.54, z], [S.x0, P.y + 0.52, z], 0.035, 0.035);
    for (let i = 0; i <= 10; i++) {
      const f = i / 10, px = S.x1 - f * L, py = f * P.y;
      k.box('steel', px, py + 0.5, z, 0.05, 1.02, 0.05);
    }
  }
  // балка с опорами вдоль станции до обрыва
  tilt(k, 'concrete', [1420, 8, G.beamZ], [1478, 8, G.beamZ], 1.15, 0.95);
  for (const x of [1424, 1438, 1452, 1464, 1476]) { k.box('concrete', x, 3.8, G.beamZ, 1.3, 7.6, 1.3); k.box('concrete', x, 7.3, G.beamZ, 1.6, 0.5, 2.6); }
  // ретро-вагон монорельса «Стрела» 50-х (#175)
  makeMonorailCar(k, 1433, 8.5, G.beamZ, 1);
  // миссия Союза (сдвинута западнее прохода к лестнице, #177)
  const [mx, mz] = MISSION_TENT;
  for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) k.cyl('planks', mx + dx, 1.15, mz + dz, 0.06, 2.3, 0.06, 8);
  k.add('canvasG', new THREE.BoxGeometry(2.9, 0.06, 2.9), mx, 2.32, mz, [0.08, 0, 0]); k.box('planks', mx, 0.45, mz - 0.4, 1.6, 0.9, 0.7);
}

/** Портал с вывеской над эстакадой. Второго шлагбаума и будки за Аркой больше нет (#107): пропуск смотрят один раз, у Арки */
function makeCheckpoint(k: Kit) {
  for (const z of [348.6, 355.4]) k.box('steel', 1462.6, 3.1, z, 0.25, 6.2, 0.25);
  k.box('dark', 1462.6, 6.1, 352, 0.3, 0.3, 7.1);
}
/** Эстакада от земли сразу за воротами Арки до площадки у подножия (#107, #181): сплошная бетонная насыпь без дыр, полотно и отбойники */
function makeRamp(k: Kit, xEnd: number) {
  const R = G.ramp, y1 = 6, len = xEnd - R.x0, zc = (R.z0 + R.z1) / 2, w = R.z1 - R.z0;
  const n = 48;   // ступени насыпи мельче и всегда ниже полотна: раньше верх ступени торчал поперёк дороги балкой
  for (let i = 0; i < n; i++) {
    const x = R.x0 + (i + 0.5) * len / n, top = rampTop(x - len / n / 2) - 0.12;
    if (top < 0.1) continue;
    k.box('concrete', x, (top - 0.2) / 2, zc, len / n + 0.04, top + 0.2, w + 0.2);
  }
  tilt(k, 'road', [R.x0, 0.02, zc], [xEnd, y1, zc], w - 0.04, 0.22);
  for (const z of [R.z0 - 0.15, R.z1 + 0.15]) tilt(k, 'concrete', [R.x0 + 0.6, rampTop(R.x0 + 0.6) + 0.45, z], [xEnd, y1 + 0.45, z], 0.32, 0.9);
}

/** Серпантин по стене (#182, #183): гладкие наклонные сегменты без зубцов, с консольными подкосами в скалу (не протыкают нижние ярусы!) */
const LEGS = SERP_LEGS, DW = SERP_W, OUT = SERP_OUT;
function makeSerpentine(k: Kit) {
  const seg = (xa: number, ya: number, za: number, xb: number, yb: number, zb: number, leg: number, lamp: boolean, strut: boolean) => {
    const xm = (xa + xb) / 2, ym = (ya + yb) / 2, zm = (za + zb) / 2;
    // несущая плита и асфальтовое полотно строго вдоль наклонной траектории
    tilt(k, 'concrete', [xa, ya - 0.32, za], [xb, yb - 0.32, zb], DW, 0.62);
    tilt(k, 'road', [xa, ya + 0.02, za], [xb, yb + 0.02, zb], DW - 0.44, 0.07);
    // внешний бетонный отбойник (гладкий, без ступенек)
    tilt(k, 'concrete', [xa - DW / 2 + 0.16, ya + 0.45, za], [xb - DW / 2 + 0.16, yb + 0.45, zb], 0.32, 0.9);
    // внутренний низкий бордюр со стороны скалы
    tilt(k, 'concrete', [xa + DW / 2 - 0.14, ya + 0.18, za], [xb + DW / 2 - 0.14, yb + 0.18, zb], 0.26, 0.36);
    if (leg === 0) {
      // нижнее плечо: сплошная подпорная стена до земли/скалы (под ним нет других дорог)
      const bot = cliffBase(xm - DW / 2 + 0.4, zm) - 0.6, H = ym - 0.6 - bot;
      if (H > 0.2) k.box('concrete', xm - DW / 2 + 0.45, bot + H / 2, zm, 0.9, H, Math.abs(zb - za) + 0.15);
    } else if (strut) {
      // верхние плечи: консольный подкос-ребро в тело скалы глубиной 3,4 м (чистый просвет > 4,5 м над нижним ярусом!)
      const xOut = xm - DW / 2 + 0.55, xIn = xm + DW / 2 + 2.4;
      tilt(k, 'concrete', [xOut, ym - 0.55, zm], [xIn, ym - 3.3, zm], 0.65, 0.65);
      k.box('concrete', xm + DW / 2 + 1.0, ym - 0.5, zm, 2.4, 0.55, 0.7);
    }
    if (lamp) {
      const lx = xm - DW / 2 + 0.16;
      k.box('steel', lx, ym + 2.3, zm, 0.1, 3.6, 0.1);
      k.box('steel', lx + 0.48, ym + 4.02, zm, 0.95, 0.08, 0.08);
      k.sphere('lampN', lx + 0.92, ym + 3.9, zm, 0.2);
    }
  };
  LEGS.forEach(([z0, y0, z1, y1], leg) => {
    const n = 18;
    for (let i = 0; i < n; i++) {
      const za = z0 + (z1 - z0) * i / n, zb = z0 + (z1 - z0) * (i + 1) / n;
      const ya = y0 + (y1 - y0) * i / n, yb = y0 + (y1 - y0) * (i + 1) / n;
      const xa = serpLaneX(leg, za), xb = serpLaneX(leg, zb);
      seg(xa, ya, za, xb, yb, zb, leg, i % 5 === 2, i % 2 === 0);
    }
    // разворот в конце плеча: консольная площадка на обе полосы с отбойниками и подкосами в скалу (не протыкает нижний ярус!)
    if (leg < LEGS.length - 1) {
      const dir = Math.sign(z1 - z0), xi = xAt(y1, z1) + SERP_FACE_CLEAR, xo = xi - DW - OUT, zc = z1 + dir * 3.2, w = xi - xo;
      k.box('concrete', (xi + xo) / 2, y1 - 0.34, zc, w, 0.68, 6.4);
      k.box('road', (xi + xo) / 2, y1 + 0.02, zc, w - 0.44, 0.07, 5.9);
      k.box('concrete', xo + 0.16, y1 + 0.45, zc, 0.32, 0.9, 6.4);
      k.box('concrete', (xi + xo) / 2, y1 + 0.45, z1 + dir * 6.24, w, 0.9, 0.32);
      // три мощных консольных ребра от края площадки в скалу (опускаются на 3,8 м, не задевая ярус ниже)
      for (const dz of [-1.8, 0, 1.8]) {
        tilt(k, 'concrete', [xo + 0.8, y1 - 0.6, zc + dz], [xi + 2.6, y1 - 3.8, zc + dz], 0.9, 0.75);
      }
    }
  });
  // площадка у подножия, куда выходит эстакада
  const x0 = xAt(6, 352) + SERP_FACE_CLEAR, xs = x0 - DW;
  k.box('concrete', (x0 + xs) / 2, 5.7, 352, DW, 0.6, 6); k.box('road', (x0 + xs) / 2, 6.02, 352, DW - 0.4, 0.06, 5.6);
  k.box('concrete', (x0 + xs) / 2, 2.6, 352, DW, 5.6, 6);
  return xs;
}

/** Балка монорельса лезет по стене на юг до верхней станции; вертикальные кронштейны держат её о скалу */
function makeRail(k: Kit) {
  const pts: [number, number, number][] = [[1478, 8, G.beamZ]], n = 16, z0 = 326, z1 = 245;
  for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n, y = 8 + (TOP + 0.6 - 8) * sst(i / n, 0, 1); pts.push([xAt(Math.min(y, TOP - 0.01), z) - 2, y, z]); }
  for (let i = 1; i < pts.length; i++) {
    tilt(k, 'concrete', pts[i - 1], pts[i], 1.15, 0.95);
    if (i % 2 === 0) { const [x, y, z] = pts[i], bot = cliffBase(x, z) - 0.5, H = y - 0.5 - bot; if (H > 0.3) { k.box('concrete', x, bot + H / 2, z, 0.9, H, 0.9); k.box('steel', x + 1.2, y - 0.6, z, 2.4, 0.25, 0.4); } }
  }
  const [ex, , ez] = pts[pts.length - 1], sx = Math.max(ex, edgeX(ez)) + 2;
  k.box('concrete', sx, TOP + 0.2, ez, 8, 0.8, 7); k.box('dark', sx, TOP + 4.4, ez, 8.6, 0.3, 7.6);
  for (const [dx, dz] of [[-3.6, -3.2], [3.6, -3.2], [-3.6, 3.2], [3.6, 3.2]]) k.box('steel', sx + dx, TOP + 2.4, ez + dz, 0.25, 4, 0.25);
}

/** Наверху: городская стена по всему видимому краю плато — от южного отрога до северного. Бетонный парапет с колючкой,
 *  башни с фонарями через 36 м, щиты над стеной лицом к долине; верхние ворота Серпантина с большим щитом «ПРОГРЕСС».
 *  Стена идёт ступенями за кромкой: на сходящих на нет отрогах она спускается вместе со скалой и уходит на восток. */
const GATE_Z = SERP_TOP_GATE_Z;
/** Высота верха плато за кромкой */
const topY = (z: number) => TOP * taper(z);
const RIM_Z0 = 156, RIM_Z1 = 558;
/** Отрезки стены по 6 м; пропуски — у верхних ворот и у станции монорельса */
const rimSkip = (z: number) => Math.abs(z + 3 - GATE_Z) < 12 || Math.abs(z + 3 - 245) < 7;
/** Фонари на башнях стены (каждый шестой отрезок) — их ореолы светят ночью сквозь туман */
const RIM_LAMPS: [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  for (let z = RIM_Z0, i = 0; z < RIM_Z1; z += 6, i++) if (!rimSkip(z) && i % 6 === 0) out.push([edgeX(z) + 0.9, topY(z) + 7.8, z]);
  return out;
})();
/** Щиты над стеной: z, надпись, подпись */
const RIM_BOARDS: [number, string, string][] = [
  [198, 'ПРОГРЕСС', 'ВСЕСОЮЗНАЯ ВЫСТАВКА · ВХОД ЧЕРЕЗ АРКУ'],
  [300, 'КАЗИНО · ТЕАТР · КОЛЕСО', 'ВЫСТАВКА «ПРОГРЕСС-2077» ЖДЁТ ГОСТЕЙ'],
  [438, 'ОХРАНЯЕМАЯ ТЕРРИТОРИЯ', 'ВХОД ТОЛЬКО ЧЕРЕЗ АРКУ И СЕРПАНТИН'],
  [516, 'ПРОГРЕСС', 'ГОРОД, КОТОРЫЙ НЕ ДОЖДАЛСЯ ОТКРЫТИЯ'],
];
const boardAt = (z: number): [number, number, number] => [edgeX(z) + 3.2, topY(z) + 9.5, z];
function makeRim(k: Kit) {
  for (let z = RIM_Z0, i = 0; z < RIM_Z1; z += 6, i++) {
    if (rimSkip(z)) continue;
    const za = z, zb = z + 6;
    const xa = edgeX(za) + 0.9, xb = edgeX(zb) + 0.9, ya = topY(za), yb = topY(zb);
    const lo = Math.min(ya, yb) - 1.6, hi = Math.max(ya, yb) + 3.2, len = Math.hypot(xb - xa, zb - za) + 0.06, ry = Math.atan2(xb - xa, zb - za);
    const mx = (xa + xb) / 2, mz = (za + zb) / 2;
    k.box('concrete', mx, (lo + hi) / 2, mz, 1.0, hi - lo, len, ry); k.box('dark', mx, hi + 0.1, mz, 1.2, 0.2, len + 0.04, ry);
    // колючка поверх парапета: стойки с наклоном наружу и три нитки
    k.box('steel', xa - 0.3, hi + 0.9, za, 0.08, 1.6, 0.08);
    for (const [dy, dx] of [[0.6, -0.1], [1.1, -0.2], [1.6, -0.3]]) k.box('steel', mx + dx, hi + dy, mz, 0.04, 0.04, len, ry);
    if (i % 6 === 0) {
      const b = ya - 1.6; k.box('concrete', xa, b + 4.4, za, 2.6, 8.8, 2.6); k.box('dark', xa, b + 8.9, za, 3, 0.25, 3); k.sphere('lampN', xa, b + 9.4, za, 0.4);
    }
  }
  // щиты над стеной на двух опорах, лицом к долине
  for (const [z] of RIM_BOARDS) {
    const [x, y] = boardAt(z), g = topY(z) - 0.8;   // опоры уходят в грунт: верх плато у края неровный
    for (const s of [-1, 1]) { k.box('steel', x + 0.3, (g + y) / 2, z + s * 6, 0.45, y - g, 0.45); k.box('steel', x + 0.95, (g + y) / 2 - 1, z + s * 6, 0.25, y - g - 2, 0.25); }
    k.box('dark', x + 0.15, y, z, 0.3, 4.4, 17.4);
  }
  // верхняя площадка Серпантина и ворота
  const xe = edgeX(GATE_Z), xi = xAt(TOP - 0.01, 372) + 0.8 - DW, gx = xe + 4;
  k.box('concrete', (xi + gx + 6) / 2, TOP - 0.3, GATE_Z, gx + 6 - xi, 0.6, 9); k.box('road', (xi + gx + 6) / 2, TOP + 0.02, GATE_Z, gx + 6 - xi, 0.06, 8);
  for (const z of [GATE_Z - 7, GATE_Z + 7]) { k.box('concrete', gx, TOP + 5.5, z, 4, 13, 4); k.box('dark', gx, TOP + 12.15, z, 4.4, 0.3, 4.4); k.box('cyan', gx - 2.02, TOP + 6, z, 0.06, 10, 0.24); }
  k.box('dark', gx, TOP + 9.6, GATE_Z, 1.6, 1.6, 10);
  // щит «ПРОГРЕСС» над воротами: две фермы от самой скалы
  for (const z of [GATE_Z - 13, GATE_Z + 13]) { k.box('steel', gx + 0.6, TOP + 11, z, 0.5, 24, 0.5); k.box('steel', gx + 0.6, TOP + 11, z + (z < GATE_Z ? 0.9 : -0.9), 0.3, 24, 0.3); }
  k.box('dark', gx + 0.35, TOP + 18.2, GATE_Z, 0.3, 6.4, 27.4);
}

/** Осыпь у подножия: камни за границей долины, чтобы стена не стояла на земле как вырезанная */
function makeTalus(k: Kit) {
  const r = rnd(1480);
  for (let i = 0; i < 70; i++) {
    const z = 160 + r() * 390, x = foot(z) + 0.6 + r() * 3.4, s = 0.8 + r() * 2.2, y = cliffBase(x, z) + s * 0.25;
    if (z > 346 && z < 358) continue;
    const g = new THREE.IcosahedronGeometry(s, 0); g.scale(1, 0.6 + r() * 0.3, 0.8 + r() * 0.4); k.add('rock', g, x, y, z, [r() * 0.5, r() * 6.3, r() * 0.5]);
  }
}

// ——— кварталы наверху: фасады с окнами ———
function facadeTex(seed: number, panel: string) {
  const c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = e.width = 512; c.height = e.height = 512;
  const g = c.getContext('2d')!, h = e.getContext('2d')!, r = rnd(seed);
  g.fillStyle = panel; g.fillRect(0, 0, 512, 512); h.fillStyle = '#000'; h.fillRect(0, 0, 512, 512);
  for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
    const x = bx * 128 + 22, y = fy * 128 + 30, lit = r() < 0.42;
    g.fillStyle = PAL.concreteDark; g.fillRect(x - 4, y - 4, 92, 72);
    g.fillStyle = lit ? PAL.flash : PAL.navy; g.fillRect(x, y, 84, 64);
    g.fillStyle = PAL.concreteDark; g.fillRect(x + 40, y, 4, 64); g.fillRect(x, y + 26, 84, 3);
    if (lit) { h.fillStyle = r() < 0.3 ? PAL.cream : PAL.flash; h.fillRect(x, y, 84, 64); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(bx * 128, fy * 128 + 112, 128, 8);
  }
  const mk = (cv: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 16, 1 / 12.8); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  return { map: mk(c, true), em: mk(e, true) };
}
type Block = [number, number, number, number, number, number];   // x, z, ширина по x, по z, высота, вариант фасада
const BLOCKS: Block[] = (() => {
  const r = rnd(2077), out: Block[] = [];
  for (let z = 248; z < 462;) {
    const d = 9 + r() * 7, w = 9 + r() * 7, h = 12 + r() * 22, zc = z + d / 2, x = Math.max(edgeX(zc) + 4, 1507) + r() * 5 + w / 2;
    if (Math.abs(zc - GATE_Z) > 10 + d / 2 && Math.abs(zc - 245) > 6 + d / 2) out.push([x, zc, w, d, h, out.length % 3]);
    z += d + 2 + r() * 4;
  }
  for (let i = 0; i < 9; i++) { const w = 12 + r() * 8; out.push([1625 + r() * 45, 258 + i * 25 + r() * 8, w, w, 40 + r() * 36, i % 3]); }
  // кварталы на отрогах по краям: ниже и реже, чтобы за стеной везде угадывался город
  const q = rnd(2079);
  for (const [z0, z1] of [[176, 236], [474, 548]]) for (let z = z0; z < z1;) {
    const d = 10 + q() * 8, w = 10 + q() * 8, zc = z + d / 2, h = 9 + q() * 14;
    if (taper(zc) > 0.35) out.push([Math.max(edgeX(z), edgeX(z + d)) + 5 + q() * 6 + w / 2, zc, w, d, h, (out.length + 1) % 3]);
    z += d + 3 + q() * 6;
  }
  return out;
})();
/** Низ квартала: на отроге верх плато наклонный, дом ставим по нижнему краю */
const blockBase = (z: number, d: number) => Math.min(topY(z - d / 2), topY(z + d / 2));
// крыши кварталов — опора для баков и вывесок (для проверки мира)
EXTRA_GROUND.push((x, z) => { for (const [bx, bz, w, d, h] of BLOCKS) if (Math.abs(x - bx) <= w / 2 + 0.2 && Math.abs(z - bz) <= d / 2 + 0.2) return blockBase(bz, d) + h; return -Infinity; });

function blockGeo(list: Block[]) {
  const gs = list.map(([x, z, w, d, h]) => {
    const base = blockBase(z, d) - 1.2, g = new THREE.BoxGeometry(w, h + 1.2, d), n = g.attributes.normal, p = g.attributes.position, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const X = p.getX(i) + x, Y = p.getY(i) + base + (h + 1.2) / 2, Z = p.getZ(i) + z; t.setXY(i, Math.abs(n.getX(i)) > 0.5 ? Z : X, Math.abs(n.getY(i)) > 0.5 ? Z : Y); }
    g.translate(x, base + (h + 1.2) / 2, z); return g;
  });
  return mergeGeometries(gs);
}
function CityBlocks({ glow }: { glow: number }) {
  const meshes = useMemo(() => [PAL.cream, PAL.sand, PAL.concrete].map((panel, v) => {
    const { map, em } = facadeTex(300 + v, panel), list = BLOCKS.filter(b => b[5] === v); if (!list.length) return null;
    const m = new THREE.Mesh(blockGeo(list), std({ map, emissiveMap: em, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.85 * glow, roughness: 0.85 }));
    m.castShadow = m.receiveShadow = true; m.raycast = noRay; return m;
  }).filter(Boolean) as THREE.Mesh[], [glow]);
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
}
/** Крыши кварталов: парапет, будки лифтов, баки, редкие неоновые вывески */
function makeRoofs(k: Kit) {
  const r = rnd(2078);
  for (const [x, z, w, d, h] of BLOCKS) {
    const y = blockBase(z, d) + h; k.box('dark', x, y + 0.15, z, w + 0.3, 0.3, d + 0.3);
    k.box('concrete', x + (r() - 0.5) * w * 0.4, y + 1.3, z + (r() - 0.5) * d * 0.4, 2.6, 2.3, 2.6);
    if (r() < 0.5) k.cyl('rust', x - w * 0.25, y + 1.2, z + d * 0.2, 1.1, 2.1, 1.1, 12);
    if (r() < 0.35) { const m: MK = r() < 0.5 ? 'goldN' : 'cyan'; k.box('steel', x - w / 2 + 0.4, y + 1.2, z, 0.2, 2.1, d * 0.6); k.box(m, x - w / 2 + 0.25, y + 1.6, z, 0.1, 0.9, d * 0.55); }
  }
}

const makeStatic = (k: Kit) => {
  k.add('rock', cliffGeo(), 0, 0, 0);
  makeGate(k); makeHatches(k); makeStation(k); makeCheckpoint(k);
  makeRamp(k, makeSerpentine(k)); makeRail(k); makeRim(k); makeTalus(k); makeRoofs(k);
};

// ——— 3D-АНСАМБЛЬ: застава внизу, обрыв, город наверху ———

/** Огни дальнего плана: Шпиль, колесо и кольцо «Космоса» видны ночью через всю долину (#052) */
const HALO = { teal: farGlow(PAL.neonTeal, 0.85), amber: farGlow(PAL.amber, 0.7), orb: farGlow(PAL.amber, 0.32), beacon: farGlow(PAL.neonRed, 1), wheel: farGlow(PAL.coral, 0.8), beam: farGlow(PAL.flash, 0.1), beamTeal: farGlow(PAL.neonTeal, 0.08) };
HALO.beam.side = HALO.beamTeal.side = THREE.DoubleSide;
const RIM_HALO = farGlow(PAL.cream, 0.6);
/** Ореолы фонарей стены и неоновые рамки щитов — одним мешем каждый */
const rimHaloGeo = () => mergeGeometries(RIM_LAMPS.map(([x, y, z]) => new THREE.SphereGeometry(1.1, 10, 8).translate(x, y, z)));
const boardFrameGeo = () => mergeGeometries(RIM_BOARDS.flatMap(([z]) => {
  const [x, y] = boardAt(z);
  return [[0, 2.25, 17.6, 0.22], [0, -2.25, 17.6, 0.22], [8.8, 0, 0.22, 4.7], [-8.8, 0, 0.22, 4.7]].map(([dz, dy, len, h]) => new THREE.BoxGeometry(0.1, h, len).translate(x - 0.12, y + dy, z + dz));
}));
export function ZavtraHorizon3D() {
  const wheelRef = useRef<THREE.Group>(null!);
  const ringRef = useRef<THREE.Mesh>(null!), haloRingRef = useRef<THREE.Mesh>(null!);
  const beamsRef = useRef<THREE.Group>(null!);
  const verRef = useRef(-1);

  const [visitors, setVisitors] = useState<number>(Number(net.legends.flags.visitors_count ?? ZAVTRA.startVisitors));
  const [blackout, setBlackout] = useState<boolean>(net.legends.flags.opening_outcome === 'blackout');

  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { proj: true, color: '#c8bfa8', soft: 0.4 }), []);
  const steel = useMemo(() => pbr('metal_plate', 2, { proj: true, color: '#9aa7b8', metal: 0.72, rough: 0.35 }), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { proj: true, color: '#9e4a38', metal: 0.55 }), []);
  const darkMetal = useMemo(() => std({ color: '#1d2430', metalness: 0.75, roughness: 0.42 }), []);
  const goldMat = useMemo(() => std({ color: '#e8b83a', metalness: 0.78, roughness: 0.25, emissive: '#6e4a08', emissiveIntensity: 0.35 }), []);
  const glassDome = useMemo(() => std({ color: '#38bdf8', transparent: true, opacity: 0.34, roughness: 0.15, metalness: 0.2, side: THREE.DoubleSide }), []);
  const clockTex = useMemo(() => makeClockTexture(), []);
  const rimHalo = useMemo(rimHaloGeo, []), boardFrames = useMemo(boardFrameGeo, []);
  const counterTex = useMemo(() => makeCounterTexture(visitors), [visitors]);
  const wheelCabins = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), []);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    if (net.legendsVersion !== verRef.current) {
      verRef.current = net.legendsVersion;
      const v = Number(net.legends.flags.visitors_count ?? ZAVTRA.startVisitors);
      if (v !== visitors) setVisitors(v);
      const b = net.legends.flags.opening_outcome === 'blackout';
      if (b !== blackout) setBlackout(b);
    }
    if (wheelRef.current && !blackout) wheelRef.current.rotation.z += delta * 0.14;
    if (ringRef.current && !blackout) ringRef.current.rotation.z = t * 0.45;
    if (haloRingRef.current) haloRingRef.current.rotation.z = t * 0.45;
    if (beamsRef.current && !blackout) beamsRef.current.rotation.y = t * 0.22;
    HALO.beacon.opacity = farGlowLevel() * (Math.sin(t * 3.1) > 0.2 ? 1 : 0.12);   // маяк на игле мигает
  });

  const glow = blackout ? 0.05 : 1;
  const [sx, sz] = ZAVTRA.spire;
  const [rx, rz] = ZAVTRA.cosmosRocket;
  const [wx, wz] = ZAVTRA.ferrisWheel;
  const [ax, az] = ZAVTRA.auroraTheater;
  const [hx, hz] = ZAVTRA.automaticsHall;
  const [ix, iz] = ZAVTRA.izobilieDome;
  const gx = edgeX(GATE_Z) + 4, W = -Math.PI / 2, E = Math.PI / 2;

  return (
    <group name="zavtra-eastern-plateau">
      <Built make={makeStatic} />
      <CityBlocks glow={glow} />
      {/* городская стена: ореолы фонарей и неоновые рамки щитов видны ночью через всю долину */}
      {!blackout && <mesh geometry={rimHalo} material={RIM_HALO} raycast={noRay} />}
      {!blackout && <mesh geometry={boardFrames} material={HALO.teal} raycast={noRay} />}
      {RIM_BOARDS.map(([z, text, sub]) => { const [x, y] = boardAt(z); return <Sign key={z} text={text} sub={sub} pos={[x - 0.05, y, z]} rot={W} w={16.6} color={PAL.vaultYellow} bg={PAL.navy} />; })}

      {/* Солнце в ладонях Арки и табло-счётчик под перемычкой */}
      <group position={SUN}>
        <mesh rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[2.35, 2.35, 0.7, 32]} />
          <meshStandardMaterial color={PAL.flash} emissive={PAL.amber} emissiveIntensity={2.2 * glow} roughness={0.25} metalness={0.4} />
        </mesh>
        <mesh rotation-y={Math.PI / 2}>
          <torusGeometry args={[2.6, 0.13, 10, 36]} />
          <meshStandardMaterial color={PAL.neonTeal} emissive={PAL.neonTeal} emissiveIntensity={2.2 * glow} />
        </mesh>
        {!blackout && <pointLight color={PAL.amber} intensity={40} distance={36} decay={1.7} />}
      </group>
      <mesh position={[G.x - 0.16, 7.7, 350]} rotation-y={W}>
        <planeGeometry args={[7.4, 1.85]} />
        <meshStandardMaterial map={counterTex} emissive={PAL.amber} emissiveMap={counterTex} emissiveIntensity={0.65 * glow} roughness={0.3} />
      </mesh>

      {/* Вывески заставы */}
      <Sign text="ЗАВТРА НАСТУПИЛО!" sub="ДОБРО ПОЖАЛОВАТЬ НА ВЫСТАВКУ · ВЪЕЗД ПО ПРОПУСКАМ" pos={[G.x - 0.52, 9.4, 350]} rot={W} w={10.4} color={PAL.vaultYellow} bg="#141a26" />
      <Sign text="ДО НОВЫХ ВСТРЕЧ!" sub="выход в долину" pos={[G.x + 0.52, 9.4, 350]} rot={E} w={6} color={PAL.vaultYellow} bg="#141a26" />
      <Sign text="ОРУЖИЕ — В КАМЕРУ ХРАНЕНИЯ" sub="выдача на выходе по латунному номерку" pos={[G.x - 0.84, 3.4, 334]} rot={W} w={6.4} color={PAL.cream} bg="#3b2a20" />
      <Sign text="НАС УЖЕ ПОЧТИ МИЛЛИОН!" sub="стань миллионным посетителем Выставки" pos={[G.x - 0.84, 3.4, 366]} rot={W} w={6.4} color={PAL.cream} bg="#3b2a20" />
      <Sign text="КПП «СЕРПАНТИН»" sub="въезд по пропускам · с транспортом · стоп" pos={[KPP.booth[0], 2.6, KPP.booth[1] + 1.16]} w={2.3} color={PAL.cream} bg={PAL.navy} />
      <Sign text="СТАНЦИЯ «ВЫСТАВКА»" sub="монорельс «Стрела» до Верхнего города" pos={[1433, G.plat.y + 4.02, G.plat.z1 + 0.44]} w={5.2} color={PAL.vaultYellow} bg={PAL.navy} />
      <Sign text="МИССИЯ СОЮЗА" sub="Союз Южных Общин · вода и бумаги" pos={[MISSION_TENT[0], 2.05, MISSION_TENT[1] + 1.24]} w={2.2} color={PAL.cream} bg={PAL.hedge} />
      <ExpoEntry />
      {/* бронзовые таблички на пилонах (#106: голые жёлтые прямоугольники читались непонятным пятном) */}
      <Sign text="ВОРОТА ВЫСТАВКИ" sub="заложены 1 мая 2077 года · строили всем Союзом" pos={[G.x - 1.57, 2.4, G.pylons[0]]} rot={W} w={2.2} color={PAL.vaultYellow} bg={PAL.bronze} />
      <Sign text="ЗАВТРА — ДЛЯ ВСЕХ" sub="кто-то дописал мелом: «по пропускам»" pos={[G.x - 1.57, 2.4, G.pylons[1]]} rot={W} w={2.2} color={PAL.vaultYellow} bg={PAL.bronze} />
      <Sign text="СЕРПАНТИН · 12 КМ" sub="только транспорт · пешеходам ход запрещён" pos={[1462.42, 5.25, 352]} rot={W} w={6.6} color={PAL.amber} bg="#141a26" />
      <Sign text="ПРОГРЕСС" sub="ВСЕСОЮЗНАЯ ВЫСТАВКА · 2077" pos={[gx + 0.15, TOP + 18.2, GATE_Z]} rot={W} w={26} color={PAL.amber} bg="#141a26" />
      <Sign text="ВЕРХНИЕ ВОРОТА" sub="проспект Республик" pos={[gx - 0.82, TOP + 9.6, GATE_Z]} rot={W} w={7.2} color={PAL.vaultYellow} bg="#141a26" />

      {/* Город на плато: всё стоит на краю обрыва, на TOP метров выше заставы */}
      <group position={[SH, TOP - 0.3, 0]}>
      {/* === 5. ШПИЛЬ ПРОГРЕССА — ГЛАВНЫЙ ОРИЕНТИР ВСЕЙ ДОЛИНЫ (945, 16) === */}
      <group position={[sx, 0, sz]}>
        {/* Ступенчатый стилобат и вестибюль */}
        <mesh position-y={4} material={concrete} castShadow><cylinderGeometry args={[15, 18, 8, 16]} /></mesh>
        <mesh position-y={14} material={darkMetal} castShadow><cylinderGeometry args={[10.5, 13.5, 14, 16]} /></mesh>
        {/* Игла башни (высотой 160 м в игровом масштабе) */}
        <mesh position-y={74} material={steel} castShadow>
          <cylinderGeometry args={[3.4, 8.8, 112, 16]} />
        </mesh>
        {/* Светящиеся вертикальные ребра неона по стволу Шпиля */}
        {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 5.6, 74, Math.sin(a) * 5.6]}>
            <boxGeometry args={[0.55, 108, 0.55]} />
            <meshStandardMaterial color="#38f2ff" emissive="#00e1ff" emissiveIntensity={2.2 * glow} />
          </mesh>
        ))}
        {!blackout && [0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => <mesh key={i} position={[Math.cos(a) * 5.7, 74, Math.sin(a) * 5.7]} material={HALO.teal} raycast={noRay}><boxGeometry args={[1.3, 108, 1.3]} /></mesh>)}
        {/* Панорамный ресторан «Орбита» (40-й этаж) */}
        <mesh position-y={104} material={darkMetal}><cylinderGeometry args={[10.5, 7.2, 5.5, 20]} /></mesh>
        <mesh position-y={104.5}>
          <cylinderGeometry args={[10.7, 10.7, 2.2, 24, 1, true]} />
          <meshStandardMaterial color="#ffe49e" emissive="#f59e0b" emissiveIntensity={1.9 * glow} side={THREE.DoubleSide} />
        </mesh>
        {!blackout && <mesh position-y={104.5} material={HALO.amber} raycast={noRay}><cylinderGeometry args={[11.2, 11.2, 2.6, 24, 1, true]} /></mesh>}
        {/* 60-й этаж — Светящийся Шар Директора с часами 09:47 и неоновым кольцом */}
        <group position={[0, 138, 0]}>
          <mesh>
            <sphereGeometry args={[10.5, 28, 22]} />
            <meshStandardMaterial color="#ffdf8a" emissive="#f59e0b" emissiveIntensity={1.6 * glow} metalness={0.35} roughness={0.22} />
          </mesh>
          {/* Циферблаты часов (застыли на 09:47), обращённые на запад (в долину) и юг */}
          <mesh position={[-10.65, 0, 0]} rotation-y={-Math.PI / 2}>
            <circleGeometry args={[7.4, 28]} />
            <meshStandardMaterial map={clockTex} emissive="#ffe599" emissiveMap={clockTex} emissiveIntensity={1.0 * glow} />
          </mesh>
          <mesh position={[0, 0, 10.65]}>
            <circleGeometry args={[7.4, 28]} />
            <meshStandardMaterial map={clockTex} emissive="#ffe599" emissiveMap={clockTex} emissiveIntensity={1.0 * glow} />
          </mesh>
          {/* Вращающееся бирюзово-золотое неоновое кольцо Шпиля */}
          <mesh ref={ringRef} rotation-x={Math.PI / 2.35}>
            <torusGeometry args={[15.2, 0.65, 12, 48]} />
            <meshStandardMaterial color="#38f2ff" emissive="#00e5ff" emissiveIntensity={2.8 * glow} />
          </mesh>
          {!blackout && <>
            <mesh material={HALO.orb} raycast={noRay}><sphereGeometry args={[11.4, 24, 16]} /></mesh>
            <mesh ref={haloRingRef} rotation-x={Math.PI / 2.35} material={HALO.teal} raycast={noRay}><torusGeometry args={[15.2, 1.4, 8, 48]} /></mesh>
            <mesh position-y={33.5} material={HALO.beacon} raycast={noRay}><sphereGeometry args={[3.2, 10, 8]} /></mesh>
          </>}
          {/* Верхняя игла-антенна с маяком */}
          <mesh position-y={21} material={goldMat}><cylinderGeometry args={[0.25, 1.3, 24, 10]} /></mesh>
          <mesh position-y={33.5}>
            <sphereGeometry args={[1.35, 12, 10]} />
            <meshStandardMaterial color="#fff8d6" emissive="#ff4d4d" emissiveIntensity={3.5 * glow} />
          </mesh>
          {/* Объёмные прожекторы Шпиля в небо (видны из Ржавого Брода!) */}
          {!blackout && (
            <group ref={beamsRef}>
              <mesh position={[0, 42, 0]}>
                <cylinderGeometry args={[1.8, 7.5, 95, 16, 1, true]} />
                <primitive object={HALO.beam} attach="material" />
              </mesh>
              <mesh position={[12, 34, 0]} rotation-z={-0.32}>
                <cylinderGeometry args={[0.8, 3.6, 82, 12, 1, true]} />
                <primitive object={HALO.beamTeal} attach="material" />
              </mesh>
              <pointLight color="#ffd370" intensity={120} distance={180} decay={1.5} />
            </group>
          )}
        </group>
      </group>

      {/* === 6. КАЗИНО «КОСМОС» — 70-МЕТРОВАЯ РАКЕТА НА ФЕРМЕ ПОД КУПОЛОМ (922, -6) === */}
      <group position={[rx, 0, rz]}>
        {/* Стеклянный купол зала «Космос» */}
        <mesh position-y={0.5} material={glassDome}>
          <sphereGeometry args={[18, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
        </mesh>
        <mesh position-y={1.2} rotation-x={Math.PI / 2}>
          <torusGeometry args={[18.1, 0.45, 8, 36]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={2.4 * glow} />
        </mesh>
        {!blackout && <mesh position-y={1.2} rotation-x={Math.PI / 2} material={HALO.teal} raycast={noRay}><torusGeometry args={[18.1, 1.1, 8, 36]} /></mesh>}
        {/* Красная стартовая ферма */}
        {[-4.2, 4.2].map((ox, i) => (
          <mesh key={i} position={[ox, 22, -4.2]} material={rust}>
            <boxGeometry args={[0.7, 44, 0.7]} />
          </mesh>
        ))}
        {[12, 24, 36].map((h, i) => (
          <mesh key={i} position={[0, h, -4.2]} material={rust}><boxGeometry args={[9.2, 0.6, 0.8]} /></mesh>
        ))}
        {/* Сама 70-метровая серебристая ракета (топливный бак — цель Z11!) */}
        <mesh position-y={26} material={std({ color: '#e2e8f0', metalness: 0.78, roughness: 0.22 })} castShadow>
          <cylinderGeometry args={[2.2, 3.6, 46, 20]} />
        </mesh>
        <mesh position-y={56} material={std({ color: '#f8fafc', metalness: 0.7, roughness: 0.2 })}>
          <coneGeometry args={[2.2, 14, 20]} />
        </mesh>
        {/* Стабилизаторы ракеты */}
        {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 4.0, 9.5, Math.sin(a) * 4.0]} rotation-y={-a} material={rust}>
            <boxGeometry args={[3.4, 9.5, 0.55]} />
          </mesh>
        ))}
        {/* VIP-иллюминаторы кабины Скарлетт на вершине */}
        <mesh position-y={46}>
          <cylinderGeometry args={[2.38, 2.38, 2.2, 20, 1, true]} />
          <meshStandardMaterial color="#38f2ff" emissive="#0ea5e9" emissiveIntensity={2.6 * glow} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* === 7. ВРАЩАЮЩЕЕСЯ «КОЛЕСО ОБОЗРЕНИЯ» БАРГУЗИНЫХ (936, 48) === */}
      <group position={[wx, 0, wz]} rotation-y={-0.35}>
        {/* Опоры А-образной рамы */}
        {[-1, 1].map((side) => (
          <group key={side} position={[0, 0, side * 3.8]}>
            <mesh position={[-7.5, 18, 0]} rotation-z={-0.34} material={darkMetal}><boxGeometry args={[1.1, 39, 1.1]} /></mesh>
            <mesh position={[7.5, 18, 0]} rotation-z={0.34} material={darkMetal}><boxGeometry args={[1.1, 39, 1.1]} /></mesh>
          </group>
        ))}
        {/* Вращающийся обод с 18 светящимися кабинками-столами */}
        <group ref={wheelRef} position={[0, 35, 0]}>
          <mesh>
            <torusGeometry args={[26, 0.75, 10, 48]} />
            <meshStandardMaterial color="#f97316" emissive="#fb923c" emissiveIntensity={1.8 * glow} metalness={0.5} />
          </mesh>
          {!blackout && <mesh material={HALO.wheel} raycast={noRay}><torusGeometry args={[26, 1.5, 8, 48]} /></mesh>}
          <mesh>
            <torusGeometry args={[17, 0.4, 8, 36]} />
            <meshStandardMaterial color="#ffd166" emissive="#f59e0b" emissiveIntensity={1.4 * glow} />
          </mesh>
          {wheelCabins.map((a, i) => (
            <group key={i}>
              {/* Спица */}
              <mesh rotation-z={a} material={steel}>
                <boxGeometry args={[52, 0.28, 0.28]} />
              </mesh>
              {/* Светящаяся кабинка */}
              <mesh position={[Math.cos(a) * 26, Math.sin(a) * 26, 0]}>
                <boxGeometry args={[2.5, 2.8, 3.2]} />
                <meshStandardMaterial color="#fde68a" emissive={i % 2 === 0 ? '#f59e0b' : '#ef4444'} emissiveIntensity={1.5 * glow} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* === 8. ПАВИЛЬОНЫ С КУПОЛАМИ: «АВРОРА», «АВТОМАТИКА», «ИЗОБИЛИЕ» === */}
      {/* Театр-казино «Аврора» */}
      <group position={[ax, 0, az]}>
        <mesh position-y={7.5} material={concrete} castShadow><boxGeometry args={[22, 15, 18]} /></mesh>
        <mesh position-y={15} material={std({ color: '#7f1d1d', metalness: 0.4, roughness: 0.45 })}>
          <sphereGeometry args={[10.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>
        <mesh position={[-11.2, 11.5, 0]} rotation-y={-Math.PI / 2}>
          <planeGeometry args={[14, 2.4]} />
          <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={2.0 * glow} />
        </mesh>
      </group>

      {/* Павильон «Автоматика» (Железный ринг) */}
      <group position={[hx, 0, hz]}>
        <mesh position-y={6} rotation-z={Math.PI / 2} material={std({ color: '#334155', metalness: 0.6, roughness: 0.4 })}>
          <cylinderGeometry args={[9.5, 9.5, 24, 16, 1, false, 0, Math.PI]} />
        </mesh>
        <mesh position-y={15.6}>
          <boxGeometry args={[22, 0.6, 0.6]} />
          <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={2.2 * glow} />
        </mesh>
      </group>

      {/* Павильон «Изобилие» (золотой купол-колос) */}
      <group position={[ix, 0, iz]}>
        <mesh position-y={6} material={concrete}><cylinderGeometry args={[13.5, 14.5, 12, 20]} /></mesh>
        <mesh position-y={12} material={goldMat}>
          <sphereGeometry args={[13.6, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        </mesh>
      </group>
      </group>
    </group>
  );
}
