// Город «Прогресс» на Восточном плато (П18а): стена Выставки и Арка с турникетами, Проспект Республик с фонтанами и трамвайчиком,
// Шпиль, «Космос» с ракетой, «Изобилие», «Аврора», Колесо, зал автоматов, Парк Чудес, Квартал Будущего, депо, «Здоровье»;
// снаружи — трущобы «Сто первый километр»: станция «Выставка» с эстакадой, Толкучка, бар в бетономешалке, Яма, Котлован.
// Всё процедурное (своих CC0-моделей города нет — вопрос №9 в STATUS.md), склеено в несколько мешей по материалам.
// Толпа: ближние прохожие — настоящие персонажи (пул), дальше 50 м — «ложная толпа» силуэтами одним InstancedMesh.
// Раскладка и столкновения — packages/shared/src/legends/plateau.ts (сервер и клиент считают одно и то же).
import { RingFight } from './RingFight';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clothGeo, Kit, Built, MT, rnd, W, noRay, type MK } from './PlateauKit';
import { PAL } from './style/palette';
import { PlateauLife } from './PlateauLife';
import { ExpoTop } from './ExpoGate';
import { OpeningScene } from './Opening';
import { EntryScene } from './Entry';
import { UprisingScene } from './Uprising';
import { CapersScene } from './Capers';
import { SlumStreet, makeMesas, wastelandLook, cityLook } from './SlumStreet';
import { PlateauPark, hedgeGeo, shrubGeo } from './PlateauPark';
import { COUNT_BOX, DIRECTOR_SQ, DAY_MINUTES, clockRateFor } from '@db/shared';
import { SlumOverhaul } from './SlumOverhaul';
import { Prospekt } from './Prospekt';
import {
  PLATEAU, PLATEAU_X0, PLATEAU_BOXES, PIT_GRATE, LIDA_DOOR, HOUSE7, PARTERRES, PARTERRE_VASES, HOUSE_KIND, HOUSE_FENCE, YARD_LOUNGE, STREET_CANS, PARK_BENCHES, PROSPECT_SHOPS, CAFE_TABLES, TOPIARY, SLUM_SHACKS, PROSPECT_LAMPS, PROSPECT_BEDS, PROSPECT_BENCHES, ALLEY_LAMPS, ALLEY_PLANTS, SLUM_LAMPS, SLUM_LAMPS_N, FIRE_BARRELS, CARAVANS, TOLK_STALLS, RAIL_PILLARS, FUTURE_HOUSES, CROWD_LOOPS, ZAVTRA,
  ARCH_KASSY, ARCH_BOOTHS, ROBOT_POSTS, PARK_SIGN, TOLK_SIGN, KVARTAL_SIGN, ALLEY_LAMP_X, ALLEY_PLANT_X, STELE_X, STELE_Z, SLUM_LAMP_Z, FIRE_Z, SERP_GATE_Z, GARLAND_R, CAROUSEL_BENCH_R, design,
  inPlateau, isBetween, wallPylons, TURNSTILES, TURN_ROTORS, turnstileX, SLUM_BOXES, KASSA, type Look,
} from '@db/shared';
import { flagOn, net } from './net';
import { Inst, Sign, PlateauNpcs, type P as InstP } from './Surface';
import { useCharacter } from './char/useCharacter';

const X0 = PLATEAU_X0, P = PLATEAU, Pr = P.prospect;
const LAWN = Pr.tram - 1.7;   // газон с фонтанами посреди Проспекта — до колей
const TER = 3.4;              // ширина уступа Котлована

// ——— земля, обрыв, стена, Арка ———
function makeGround(k: Kit) {
  const E = P.edge, Wl = P.wall, K = P.kotlovan;
  // плато: внутри стены — мощение, снаружи — утоптанный песок трущоб с грунтовкой улицы (wasteGround.ts); Котлован — вырез
  k.ground('paving', W(Wl.x0), Wl.z0, W(Wl.x1), Wl.z1);
  // по бокам стены — узкий карниз до обрыва (P.flank): дальше пустошь внизу (#092, #097)
  const FL = P.flank, zc = Wl.z1 - Wl.t / 2;
  k.ground('waste', W(-FL), E.z0, W(FL), Wl.z0); k.ground('waste', W(-FL), Wl.z0, W(Wl.x0), Wl.z1); k.ground('waste', W(Wl.x1), Wl.z0, W(FL), Wl.z1);
  for (const s of [-1, 1]) k.ground('waste', W(s > 0 ? FL : E.x0), zc, W(s > 0 ? E.x1 : -FL), Wl.z1);
  k.ground('waste', W(E.x0), Wl.z1, W(E.x1), K.z0); k.ground('waste', W(E.x0), K.z1, W(E.x1), E.z1);
  k.ground('waste', W(E.x0), K.z0, W(K.x0), K.z1); k.ground('waste', W(K.x1), K.z0, W(E.x1), K.z1);
  // Проспект, аллея, главная улица трущоб
  // Проспект: посередине газон с фонтанами, по бокам гранит и тротуары; лестница высот >= 2 см исключает мерцание (#195)
  k.ground('paving', W(Pr.x0 - 8), Pr.z - Pr.w / 2, W(Pr.x1 + 8), Pr.z + Pr.w / 2, 0.02); k.ground('lawn', W(Pr.x0 - 3), Pr.z - LAWN, W(Pr.x1 + 3), Pr.z + LAWN, 0.04);
  for (const s of [-1, 1]) k.box('paving', W(0), 0.08, Pr.z + s * (LAWN + 0.1), 2 * Pr.x1 + 6, 0.16, 0.3, 0, 2);   // бордюр газона — камень, а не голый крем (#146)
  // Парк Чудес и Квартал — на газоне (y=0.02), единая система прогулочных дорожек (y=0.04, под кругами «Дружбы» и Карусели на 0.06 — #192, #195)
  k.ground('lawn', W(P.alley.w / 2 + 2), Pr.z + Pr.w / 2 + 4, W(Wl.x1 - 1.5), Wl.z1 - 1.5, 0.02); k.ground('lawn', W(4), Wl.z0 + 1.5, W(Wl.x1 - 1.5), P.aurora.z - P.aurora.d / 2 - 2, 0.02);
  // северная променадная аллея Парка Чудес (вдоль Проспекта к мороженому и беседке)
  k.ground('paving', W(P.alley.w / 2 + 2), Pr.z + Pr.w / 2, W(Wl.x1 - 1.5), Pr.z + Pr.w / 2 + 5.6, 0.04);
  // парадный проход от круга «Дружбы» прямо к круглой площади Карусели
  k.ground('paving', W(10.5), 77.5, W(25.5), 81.5, 0.04);
  // южная аллея аттракционов: от Карусели к Тиру, площадка перед Тиром, переход к Электродрому и вокруг него
  k.ground('paving', W(34.5), 86.5, W(41.5), 99.5, 0.04);
  k.ground('paving', W(32), 96.5, W(44), 103.5, 0.04);
  k.ground('paving', W(43.5), 88.6, W(66), 91.4, 0.04);
  k.ground('paving', W(P.electrodrome.x - P.electrodrome.w / 2 - 1.6), P.electrodrome.z - P.electrodrome.d / 2 - 1.4, W(P.electrodrome.x + P.electrodrome.w / 2 + 1.6), P.electrodrome.z + P.electrodrome.d / 2 + 1.4, 0.04);
  // дорожка вдоль киоска мороженого, детской площадки и к беседке-ротонде
  k.ground('paving', W(45.5), 69.5, W(52.5), 83.2, 0.04);
  k.ground('paving', W(61.5), 70.4, W(68.2), 73.2, 0.04);
  k.ground('paving', W(P.kometa[0] - 0.5), P.kometa[1] - 1.6, W(P.kometa[0] + 15.5), P.kometa[1] + 1.6, 0.04);
  for (const z of [P.houses.rows[0] + P.houses.d / 2 + 4.2, P.houses.rows[1] + P.houses.d / 2 + 4.2]) k.ground('paving', W(-2), z - 2, W(Wl.x1 - 1.5), z + 2, 0.04);
  k.ground('paving', W(-2), P.houses.rows[1] - 6, W(2), P.aurora.z - P.aurora.d / 2 - 2, 0.04); k.ground('paving', W(47.5), P.houses.rows[1] - 6, W(51.5), P.aurora.z - P.aurora.d / 2 - 2, 0.04);
  // аллея — гранитные плиты (PlateauPark.tsx makeAlley)
  k.ground('plaza', W(Pr.x0 - 6), P.spire.z + P.spire.d / 2, W(Pr.x1 + 6), Pr.z - Pr.w / 2 - 0.05, 0.02);   // площадь перед фасадами
  // главная улица Сто первого и площадь перед Аркой — асфальт и бетонные плиты: SlumOverhaul.tsx (#110, #124)
  // бордюры Проспекта
  for (const s of [-1, 1]) k.box('white', W(0), 0.08, Pr.z + s * (Pr.w / 2 + 0.2), 2 * Pr.x1 + 16, 0.16, 0.4, 0, 2);
  // Котлован: уступы вниз, на дне — чёрная вода
  for (let i = 0; i < 6; i++) { const ins = i * TER, d = 2 + i * 2.6; const x0 = K.x0 + ins, x1 = K.x1 - ins, z0 = K.z0 + ins, z1 = K.z1 - ins;
    k.box('rock', W((x0 + x1) / 2), -d / 2 - (i ? 2.6 * (i - 1) : 0) + (i ? 0 : 0), z0 + TER / 2, x1 - x0, i ? 2.6 : 2, TER, 0, 6); k.box('rock', W((x0 + x1) / 2), -d / 2 - (i ? 2.6 * (i - 1) : 0), z1 - TER / 2, x1 - x0, i ? 2.6 : 2, TER, 0, 6);
    k.box('rock', W(x0 + TER / 2), -d / 2 - (i ? 2.6 * (i - 1) : 0), (z0 + z1) / 2, TER, i ? 2.6 : 2, z1 - z0, 0, 6); k.box('rock', W(x1 - TER / 2), -d / 2 - (i ? 2.6 * (i - 1) : 0), (z0 + z1) / 2, TER, i ? 2.6 : 2, z1 - z0, 0, 6); }
  k.ground('pit', W(K.x0 + 6 * TER - 2), K.z0 + 6 * TER - 2, W(K.x1 - 6 * TER + 2), K.z1 - 6 * TER + 2, -14.6);
  // край плато: многоярусный скальный обрыв в низину (верх вровень с поверхностью, без торчащего борта #186/#200; парапет — SlumOverhaul.tsx)
  const drop = 90, ring: [number, number, number, number][] = [[-FL - 8, E.z0 - 8, FL + 8, E.z0], [E.x0 - 8, E.z1, E.x1 + 8, E.z1 + 8], [E.x0 - 8, zc - 8, E.x0, E.z1], [E.x1, zc - 8, E.x1 + 8, E.z1],
    [-FL - 8, E.z0, -FL, zc], [FL, E.z0, FL + 8, zc], [E.x0, zc - 8, -FL, zc], [FL, zc - 8, E.x1, zc]];
  for (const [x0, z0, x1, z1] of ring) k.box('rock', W((x0 + x1) / 2), -drop / 2 - 0.05, (z0 + z1) / 2, x1 - x0, drop, z1 - z0, 0, 12);
  // нижний скальный уступ-основание на глубине -14..-90 м, чтобы плато читалось горой, а не столом в пустоте (#186, #200)
  const skirt: [number, number, number, number][] = [[-FL - 24, E.z0 - 24, FL + 24, E.z0 - 6], [E.x0 - 24, E.z1 + 6, E.x1 + 24, E.z1 + 24],
    [E.x0 - 24, zc - 20, E.x0 - 6, E.z1 + 10], [E.x1 + 6, zc - 20, E.x1 + 24, E.z1 + 10],
    [-FL - 24, E.z0 - 6, -FL - 6, zc - 6], [FL + 6, E.z0 - 6, FL + 24, zc - 6]];
  for (const [x0, z0, x1, z1] of skirt) k.box('rock', W((x0 + x1) / 2), -14 - (drop - 14) / 2, (z0 + z1) / 2, x1 - x0, drop - 14, z1 - z0, 0, 14);
  k.ground('waste', W(E.x0 - 1400), E.z0 - 1400, W(E.x1 + 1400), E.z1 + 1400, -drop);
  // скальные останцы-мезы в низине (силуэты на горизонте); Серпантин петлями по отрогу — SlumStreet.tsx
  makeMesas(k, drop);
}

/** Скруглённый в плане брусок w × d (радиус углов r), высота h от y = 0: тумбы турникетов */
function rbox(w: number, d: number, r: number, h: number) {
  const x = w / 2, z = d / 2, sh = new THREE.Shape();
  sh.moveTo(-x + r, -z); sh.lineTo(x - r, -z); sh.quadraticCurveTo(x, -z, x, -z + r); sh.lineTo(x, z - r); sh.quadraticCurveTo(x, z, x - r, z);
  sh.lineTo(-x + r, z); sh.quadraticCurveTo(-x, z, -x, z - r); sh.lineTo(-x, -z + r); sh.quadraticCurveTo(-x, -z, -x + r, -z);
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 3 }); g.rotateX(-Math.PI / 2); return g;
}
/** Доля стриженой кроны: икосаэдр, вершины сдвинуты шумом (детерминированно, от rnd места) — бугристая шапка вместо ровного шара */
function lobe(R: number, r: () => number, detail = 1) {
  const g = new THREE.IcosahedronGeometry(R, detail), p = g.attributes.position, ph = r() * 10, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(), k = 1 + 0.09 * Math.sin(n.x * 5 + ph) * Math.cos(n.z * 4 - ph) + 0.05 * Math.sin(n.y * 9 + ph * 2);
    v.copy(n).multiplyScalar(R * k); if (v.y < -R * 0.7) v.y = -R * 0.7 - (v.y + R * 0.7) * 0.3; p.setXYZ(i, v.x, v.y, v.z); }   // низ подстрижен плоско, но ниже верха штамба: крона сидит на стволе (check:world «висит»)
  const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * R * 6, t.getY(i) * R * 3);
  g.deleteAttribute('normal'); const m = mergeVertices(g); m.computeVertexNormals(); return m;   // гладкие нормали: грани икосаэдра не видны
}
function makeWall(k: Kit) {
  const Wl = P.wall;
  for (const b of PLATEAU_BOXES) if (b.kind === 'wall') {
    k.box('ashlar', b.x, b.h / 2, b.z, b.w, b.h, b.d);   // стена Выставки — тот же тёсаный камень, что Арка: один ансамбль (и один материал на кит)
    const X = b.w > b.d, len = (X ? b.w : b.d) - 0.04;   // на 2 см короче стены: торец карниза не ложится в грань башни (мерцание)
    k.box('gold', b.x, b.h + 0.15, b.z, X ? len : b.w + 0.4, 0.3, X ? b.d + 0.4 : len);   // золотой карниз
    k.box('white', b.x, 1.6, b.z, X ? len : b.w + 0.1, 0.4, X ? b.d + 0.1 : len);
    // пилоны с шарами-фонарями через 24 м
    for (const p of wallPylons(b)) { k.box('white', p.x, p.h / 2, p.z, p.w, p.h, p.d); k.cyl('dark', p.x, b.h + 1.2, p.z, 0.28, 0.4, 0.4, 10); k.sphere('lampN', p.x, b.h + 1.9, p.z, 0.6); }   // шар сидит на чашке, а не парит над пилоном
  }
  // Арка «Прогресс» (#188): парадный портал в духе Выставки 50-х — каменные устои с капителями, флагштоками, чистым фризом для вывески (ничто не перекрывает буквы!) и лучистым Солнцем
  const z = Wl.z1;
  for (const s of [-1, 1]) {
    const ax = W(s * 20);
    k.box('ashlar', ax, 15, z, 8, 30, 8);
    k.box('white', ax, 30.3, z, 8.8, 0.6, 8.8); k.box('gold', ax, 30.72, z, 9.1, 0.24, 9.1);   // ступенчатый парадный венец устоя
    k.box('plinth', ax, 0.69, z, 8.3, 1.38, 8.3); k.box('plinth', ax, 1.46, z, 8.2, 0.16, 8.2);
    for (const y of [10, 18]) k.box('ashlar', ax, y, z, 8.2, 0.35, 8.2);
    for (const f of [-1, 1]) for (let i = 0; i < 4; i++) { const px = ax + (i - 1.5) * 2, pz = z + f * 4.04;
      for (const [y0, y1] of [[1.56, 9.825], [10.175, 17.825], [18.175, 29.9]]) k.box('ashlar', px, (y0 + y1) / 2, pz, 0.6, y1 - y0, 0.16); }
    // свод-ладонь, держащая солнце, с аккуратной золотой окантовкой
    k.box('ashlar', W(s * 15), 34.2, z, 4.2, 12.2, 5.2); k.box('gold', W(s * 15), 30.8, z, 4.6, 0.3, 5.6);
    k.add('ashlar', new THREE.BoxGeometry(3.5, 14.2, 4.6), W(s * 10.5), 42.2, z, [0, 0, s * 0.62]);
    k.add('gold', new THREE.BoxGeometry(0.65, 9.2, 4.8), W(s * 7.5), 47.1, z, [0, 0, s * 0.9]);
    // флагштоки на вершинах устоев с парадными стягами
    for (const fx of [-2.4, 2.4]) {
      k.cyl('gold', ax + fx, 33.8, z + 3.2, 0.08, 6.2, 0.06, 8); k.sphere('gold', ax + fx, 37.0, z + 3.2, 0.18);
      k.box(fx < 0 ? 'red' : 'teal', ax + fx + 1.0, 35.6, z + 3.2, 1.9, 1.15, 0.05);
    }
    for (let i = 0; i < 3; i++) k.box('goldN', W(s * (19.5 + i * 0.01)), 6 + i * 8, z - 4.1, 0.25, 5, 0.2);
  }
  // центральное лучистое солнце с двойным орбитальным кольцом
  k.cyl('goldN', W(0), 47, z, 6.0, 1.3, 6.0, 40, [Math.PI / 2, 0, 0]);
  k.torus('cyan', W(0), 47, z, 7.6, 0.34, [0, 0, 0]);
  k.torus('gold', W(0), 47, z, 8.4, 0.16, [0.35, 0.2, 0]);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.add('gold', new THREE.BoxGeometry(0.28, 2.2, 0.24), W(Math.cos(a) * 6.9), 47 + Math.sin(a) * 6.9, z, [0, 0, a - Math.PI / 2]); }
  // парадный антаблемент-перемычка: высокий фриз, верхний и нижний карнизы ВНЕ зоны букв вывески (#188 — никакая палка больше не режет буквы!)
  k.box('ashlar', W(0), 26.2, z, 32.4, 7.2, 3.2);
  k.box('dark', W(0), 26.2, z, 31.2, 6.6, 3.34);
  k.box('gold', W(0), 29.95, z, 33.4, 0.45, 3.9); k.box('white', W(0), 30.35, z, 33.8, 0.35, 4.1);
  k.box('gold', W(0), 22.45, z, 33.2, 0.42, 3.85);
  // линейка тёплых прожекторов под нижним и над верхним карнизом перемычки
  for (const f of [-1, 1]) for (let i = -12; i <= 12; i += 2) {
    k.sphere('lampN', W(i * 1.2), 22.15, z + f * 1.82, 0.18);
    k.sphere('goldN', W(i * 1.2), 30.65, z + f * 1.9, 0.15);
  }
  // турникеты (#082, #188): 12 скруглённых тумб 50-х; индикаторы «стрелка / крест» видны с ОБЕИХ сторон (с юга и с севера!)
  for (let i = 0; i < TURNSTILES.n; i++) {
    const x = turnstileX(i), open = TURNSTILES.open.includes(i), wx = W(x);
    k.add('dark', rbox(0.42, 1.16, 0.16, 0.06), wx, 0, z); k.add('steel', rbox(0.32, 1.1, 0.14, 0.9), wx, 0.06, z);
    k.add('teal', rbox(0.336, 1.116, 0.148, 0.14), wx, 0.66, z);   // эмалевый пояс
    for (const y of [0.3, 0.36, 0.42]) k.box('dark', wx, y + 0.007, z, 0.328, 0.014, 0.8);   // три тёмные полосы скорости по прямым бокам
    k.add('white', rbox(0.34, 1.12, 0.15, 0.04), wx, 0.94, z); k.cyl('white', wx, 0.98, z, 0.15, 0.94, 0.15, 14, [Math.PI / 2, 0, 0]);   // кремовый капот
    k.box('dark', wx, 1.02, z + 0.5, 0.24, 0.15, 0.09); k.box('gold', wx, 1.06, z + 0.55, 0.13, 0.015, 0.012);   // валидатор билетов с юга
    k.sphere(open ? 'greenN' : 'redN', wx + 0.08, 1.06, z + 0.55, 0.018);   // индикатор валидатора
    k.cyl('steel', wx, 1.32, z - 0.15, 0.025, 0.42, 0.025, 8); k.cyl('dark', wx, 1.56, z - 0.15, 0.15, 0.08, 0.15, 18, [Math.PI / 2, 0, 0]);   // круглое табло
    k.cyl('steel', wx, 1.56, z - 0.15, 0.168, 0.065, 0.168, 18, [Math.PI / 2, 0, 0]);   // хромовый обод табло
    for (const f of [-1, 1]) {
      const tz = z - 0.15 + f * 0.044;
      if (open) { k.box('greenN', wx, 1.56, tz, 0.13, 0.03, 0.01); k.add('greenN', new THREE.BoxGeometry(0.075, 0.03, 0.01), wx + 0.045, 1.585, tz, [0, 0, -Math.PI / 4]); k.add('greenN', new THREE.BoxGeometry(0.075, 0.03, 0.01), wx + 0.045, 1.535, tz, [0, 0, Math.PI / 4]); }
      else for (const a of [-1, 1]) k.add('redN', new THREE.BoxGeometry(0.16, 0.03, 0.01), wx, 1.56, tz, [0, 0, a * Math.PI / 4]);
    }
    if (i === TURNSTILES.n - 1) continue;
    // ротор: ось наклонена к входящим, три штанги по 120°; верхняя — горизонтально поперёк прохода
    const hx = wx + 0.2, hy = 0.95, c = Math.SQRT1_2; if (!Object.values(TURN_ROTORS).includes(i)) k.cyl('steel', hx, hy, z, 0.07, 0.12, 0.07, 12, [Math.PI / 4, 0, 0]);   // роторы проходов со сценой крутятся: SlumOverhaul.tsx
    for (let j = 0; j < 3 && !Object.values(TURN_ROTORS).includes(i); j++) { const f = j * Math.PI * 2 / 3 + (open ? 0.35 : 0), dx = Math.cos(f), dy = -Math.sin(f) * c, dz = -Math.sin(f) * c, L = 0.5;
      const g = new THREE.CylinderGeometry(0.018, 0.018, L, 8); g.rotateX(Math.PI / 2); g.lookAt(new THREE.Vector3(dx, dy, dz)); k.add('steel', g, hx + dx * L / 2, hy + dy * L / 2, z + dz * L / 2); }
    // поручень и стеклянный барьер в латунной окантовке от конца штанги до соседней тумбы: проход остаётся 0,7 м
    const r0 = x + 0.16 + 0.7, r1 = turnstileX(i + 1) - 0.16; for (const px of [r0, r1]) k.cyl('steel', W(px), 0.48, z, 0.025, 0.96, 0.025, 8); k.cyl('gold', W((r0 + r1) / 2), 0.96, z, 0.032, r1 - r0, 0.032, 8, [0, 0, Math.PI / 2]);
    k.box('glass', W((r0 + r1) / 2), 0.55, z, r1 - r0 - 0.06, 0.7, 0.02); k.box('steel', W((r0 + r1) / 2), 0.18, z, r1 - r0 - 0.04, 0.04, 0.04);
  }
  // лишняя чёрная арка-рамка металлодетектора убрана (#191)
  // кассы снаружи — будки с окошком и кассиршей: SlumOverhaul.tsx (#121)
  // внутри у Арки — справочное бюро и Сберкасса: открытые будки, прилавок с окошком на юг, внутри человек (legends/progress.ts).
  // Столкновения — те же стенки в plateau.ts
  for (const [x, bz, m] of ARCH_BOOTHS.map(([x, z], i) => [x, z, i ? 'paintMustard' : 'paintMint']) as [number, number, MK][]) {   // штукатурка, а не голый цвет (#137); задняя стенка — Prospekt.tsx
    k.box(m, W(x), 1.7, bz - 1.85, 7, 3.4, 0.3); for (const s of [-1, 1]) k.box(m, W(x + s * 3.35), 1.7, bz, 0.3, 3.4, 4);
    k.box(m, W(x), 0.525, bz + 1.85, 7, 1.05, 0.3); k.box('dark', W(x), 1.09, bz + 1.95, 7.2, 0.06, 0.6);   // прилавок и полка
    for (const s of [-1, 1]) k.box(m, W(x + s * 2.6), 2.2, bz + 1.85, 1.2, 2.3, 0.3);
    k.box('glass', W(x), 2.0, bz + 1.85, 4, 1.3, 0.04); k.box('steel', W(x), 1.32, bz + 1.85, 4, 0.06, 0.08);   // стекло окошка с полукруглой щелью внизу
    k.box(m, W(x), 3.0, bz + 1.85, 7, 0.8, 0.3);
    k.box('white', W(x), 3.6, bz, 7.8, 0.4, 4.8); k.box('goldN', W(x), 3.85, bz + 2.42, 6, 0.1, 0.1);
    k.box('dark', W(x), 0.035, bz, 6.4, 0.05, 3.4); k.box('dark', W(x + 2.4), 0.5, bz - 1.2, 1.2, 1.0, 0.7);   // пол и шкафчик с кассой
  }
  // технические ворота на севере (закрыты) и депо за ними
  k.box('shutter', W(P.techGate), 4, Wl.z0 + 1.7, 12, 8, 0.3, 0, 2); k.box('paintMustard', W(P.techGate), 8.3, Wl.z0 + 1.7, 13, 0.6, 0.5);
}

function makeProspect(k: Kit) {
  const r = rnd(5);
  // фонтаны Проспекта и «Дружба» — PlateauPark.tsx (вода, струи, брызги; круглые столкновения — plateauPark.ts)
  // фонари-шары вдоль Проспекта и аллеи
  // фонари-торшеры с чугунной тумбой и плафоном — Prospekt.tsx (#132, #146)
  // трамвай с рельсами и остановками убран (#145, #163); павильоны отдыха и гранитные полосы на их месте — Prospekt.tsx
  // клумбы и скамьи
  for (const [x, s] of PROSPECT_BEDS) { const z = Pr.z + s * Pr.beds; k.box('paving', W(x), 0.3, z, 3, 0.6, 1.4); k.box('flowers', W(x), 0.63, z, 2.7, 0.08, 1.1); }   // поверх — цветы gazania (Props)
  // плакаты «Прогресса»: стелы на перекрёстке аллеи
  for (const s of [-1, 1]) k.cyl('steel', W(PARK_SIGN[0] + s * 2.6), 2.45, PARK_SIGN[1] + 0.2, 0.09, 4.9, 0.11, 8);   // стойки вывески «ПАРК ЧУДЕС»
  for (const s of [-1, 1]) k.cyl('rust', W(TOLK_SIGN[0] + s * 3.6), 2.55, TOLK_SIGN[1] + 0.2, 0.1, 5.1, 0.12, 8);   // стойки вывески «ТОЛКУЧКА»: трубы
  for (const s of [-1, 1]) k.cyl('steel', W(KVARTAL_SIGN[0] + s * 3.6), 2.55, KVARTAL_SIGN[1] - 0.15, 0.09, 5.1, 0.11, 8);   // стойки вывески «КВАРТАЛ БУДУЩЕГО»
  for (const s of [-1, 1]) { k.box('dark', W(s * STELE_X), 4, STELE_Z, 0.8, 8, 3); k.box(s < 0 ? 'cyan' : 'pinkN', W(s * STELE_X), 4, STELE_Z, 0.85, 7.4, 0.12); }
}


// ——— зелень Выставки: партеры ———
/** Газоны с бордюром из стриженых кустов (0,35 м — перешагнуть, столкновений не нужно), цветник посередине и вазы по углам.
 *  Внизу в долине трава выгоревшая; здесь её поливают каждый день — первое, что видно у Арки (docs/locations/progress-v2.md) */

function makeGreen(k: Kit) {
  for (const [x0, x1, z0, z1] of PARTERRES) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    k.ground('lawn', W(x0), z0, W(x1), z1, 0.03);
    // бордюр: гранитный поребрик и стриженый кустарник поверх
    const sq = Math.abs(cx - DIRECTOR_SQ.x) < 0.1 && Math.abs(cz - DIRECTOR_SQ.z) < 0.1, gap = sq ? DIRECTOR_SQ.gap : 0;   // в сквере Дирекции — проходы посередине сторон
    for (const [x, z, bw, bd] of [[cx, z0, w, 0.5], [cx, z1, w, 0.5], [x0, cz, 0.5, d], [x1, cz, 0.5, d]] as const) { const along = bw > bd, L = along ? bw : bd;
      for (const [o, l] of (gap ? [[-(L + gap) / 4, (L - gap) / 2], [(L + gap) / 4, (L - gap) / 2]] : [[0, L]]) as [number, number][]) { const px = along ? x + o : x, pz = along ? z : z + o, pw = along ? l : bw, pd = along ? bd : l;
        k.box('cream', W(px), 0.05, pz, pw + 0.1, 0.1, pd + 0.1); k.add('hedge', hedgeGeo(pw - 0.1, 0.42, pd - 0.1, px * 7 + pz), W(px), 0.31, pz); } }   // изгородь со скруглёнными кромками и стрижкой (PlateauPark.tsx hedgeGeo, #100)
    // цветник: только для узких фасадных полос (в партерах аллеи стоят объёмные овальные клумбы FLOWER_BEDS и пергола — #192)
    const fw = Math.max(2, w - 8), fd = Math.max(1.4, d - 8), alleyBed = z0 >= 70 && z1 <= 95;
    if (!sq && !alleyBed) k.ground('flowers', W(cx - fw / 2), cz - fd / 2, W(cx + fw / 2), cz + fd / 2, 0.05);
    // гранитные вазы на углах (у узких полос перед фасадами — по краям; там же, где их столкновения)
    for (const [x, z] of PARTERRE_VASES) if (x > x0 && x < x1 && z > z0 && z < z1) { k.cyl('cream', W(x), 0.35, z, 0.32, 0.7, 0.22, 12); k.cyl('cream', W(x), 0.8, z, 0.55, 0.22, 0.4, 14); k.add('hedge', shrubGeo(0.5, x + z), W(x), 1.05, z); }   // в вазе — куст подушкой, а не зелёный диск
  }
}

// ——— павильоны ———
function makePavilions(k: Kit) {
  // Шпиль Прогресса: стилобат ступенями, игла с рёбрами, шар с часами (шар и кольцо — отдельно, светятся)
  // большие павильоны нарисованы по чертежу прежнего размера (design) и ужаты Kit.scaled до своего s (Р10, 18.12.2026)
  const S = { ...design(P.spire), tower: P.spire.tower / P.spire.s, towerH: P.spire.towerH / P.spire.s };
  k.scaled(W(S.x), S.z, P.spire.s, () => {
  for (let i = 0; i < 3; i++) k.box(i ? 'cream' : 'concrete', W(S.x), (i + 0.5) * S.h / 3, S.z, S.w - i * 8, S.h / 3, S.d - i * 8, 0, 3);
  for (let i = 0; i < 8; i++) k.box('white', W(S.x - 16 + i * 4.6), S.h / 2 + 3, S.z + S.d / 2 - 12.5, 1.2, S.h - 2, 1.2);
  // ствол уступами: на каждой грани — ленты окон тёмного стекла между светлыми лопатками, по уступам латунный карниз
  const segs = 8; for (let i = 0; i < segs; i++) {
    const h = S.towerH / segs, y = S.h + h * (i + 0.5), w = S.tower * (1 - i / segs * 0.62);
    k.box('white', W(S.x), y, S.z, w, h, w); k.box('gold', W(S.x), y + h / 2, S.z, w + 0.6, 0.35, w + 0.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('steel', W(S.x + sx * w / 2), y, S.z + sz * w / 2, 0.56, h + 0.02, 0.56);
    const n = Math.max(2, Math.round(w / 3.2)), sw = w / n * 0.55;
    for (let j = 0; j < n; j++) { const o = -w / 2 + (j + 0.5) * w / n;
      for (const f of [-1, 1]) { k.box('dark', W(S.x + o), y, S.z + f * (w / 2 + 0.03), sw, h - 1.4, 0.06); k.box('dark', W(S.x + f * (w / 2 + 0.03)), y, S.z + o, 0.06, h - 1.4, sw); } }
  }
  // корона: латунный венец, шпиль-игла и звезда-антенна
  const top = S.h + S.towerH, tw = S.tower * 0.38;
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box('gold', W(S.x + Math.cos(a) * tw * 0.45), top + 2.4, S.z + Math.sin(a) * tw * 0.45, 0.5, 4.8, 0.5); }
  k.cyl('gold', W(S.x), top + 5, S.z, tw * 0.5, 0.5, tw * 0.5, 16); k.cyl('steel', W(S.x), top + 14, S.z, 0.25, 18, 0.9, 10); k.sphere('redN', W(S.x), top + 23.4, S.z, 0.7);
  k.box('cyan', W(S.x), S.h + S.towerH / 2, S.z + S.tower / 2 + 0.05, 0.3, S.towerH - 12, 0.1);
  // вход в Шпиль: портик с колоннами, бронзовые двери, лестница и парадная ось — Prospekt.tsx (#154)
  });
  // «Космос»: корпус со стеклянным фасадом, купол, ракета на ферме
  const C = design(P.cosmos);
  k.scaled(W(C.x), C.z, P.cosmos.s, () => {
  k.box('dark', W(C.x), C.h / 2, C.z, C.w, C.h, C.d, 0, 3); k.box('glass', W(C.x), C.h / 2, C.z + C.d / 2 + 0.1, C.w - 6, C.h - 3, 0.1);
  for (let i = 0; i < 9; i++) k.box('gold', W(C.x - C.w / 2 + 3 + i * (C.w - 6) / 8), C.h / 2, C.z + C.d / 2 + 0.25, 0.3, C.h - 3, 0.3);
  k.sphere('glass', W(C.x), C.h, C.z, 14, true); k.torus('pinkN', W(C.x), C.h + 0.2, C.z, 14, 0.3, [Math.PI / 2, 0, 0]);
  k.box('pinkN', W(C.x), C.h - 1.2, C.z + C.d / 2 + 0.15, C.w - 4, 0.3, 0.2); k.box('cyan', W(C.x), 1.0, C.z + C.d / 2 + 0.12, C.w - 4, 0.2, 0.16);   // неон на самой стене, не в воздухе перед ней
  });
  const [rx, rz] = P.rocket; k.scaled(W(rx), rz, P.cosmos.s, () => { k.box('concrete', W(rx), 2.5, rz, 14, 5, 14, 0, 3);
  k.cyl('white', W(rx), 5 + 20, rz, 3, 40, 3, 24); k.cyl('red', W(rx), 5 + 40 + 5, rz, 3, 10, 0.2, 24); k.cyl('red', W(rx), 5 + 12, rz, 3.05, 3, 3.05, 24);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.add('red', new THREE.BoxGeometry(0.4, 9, 5), W(rx + Math.cos(a) * 4.5), 9.5, rz + Math.sin(a) * 4.5, [0, -a, 0]); }
  for (const s of [-1, 1]) { k.box('steel', W(rx + s * 6.5), 22, rz, 0.6, 44, 0.6); k.box('steel', W(rx + s * 6.5), 22, rz + 2, 0.6, 44, 0.6); } for (let y = 8; y < 44; y += 6) k.box('steel', W(rx), y, rz + 1, 13.6, 0.3, 0.3); });
  // «Изобилие» (#094, #129): разомкнутый с юга барабан (свободный вход в торговый зал!), стеклянный купол и крылья
  const I = design(P.izobilie); k.scaled(W(I.x), I.z, P.izobilie.s, () => {
    const drum = new THREE.CylinderGeometry(I.d / 2, I.d / 2, 8, 40, 1, false, 0.24, Math.PI * 2 - 0.48), uv = drum.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * I.d, uv.getY(i) * 8);
    k.add('paintMustard', drum, W(I.x), 4, I.z);
    // верхняя перемычка барабана над открытым парадным входом (в scaled 0.5: y 6.2..8 → 3.1..4.0 м)
    const lintel = new THREE.CylinderGeometry(I.d / 2, I.d / 2, 1.8, 8, 1, true, -0.25, 0.5);
    k.add('paintMustard', lintel, W(I.x), 7.1, I.z);
    k.sphere('glass', W(I.x), 8, I.z, I.d / 2 - 1, true); k.torus('goldN', W(I.x), 8.2, I.z, I.d / 2 - 0.5, 0.25, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 16; i++) { if (i === 4) continue; const a = i / 16 * Math.PI * 2; k.box('white', W(I.x + Math.cos(a) * (I.d / 2 + 0.4)), 4, I.z + Math.sin(a) * (I.d / 2 + 0.4), 0.6, 8, 0.6, -a); }
    for (const s of [-1, 1]) k.box('paintCream', W(I.x + s * (I.w / 2 - 6)), 3, I.z, 8, 6, I.d - 8, 0, 3);
  });
  // «Аврора»: театр с колоннадой и фронтоном
  const A = design(P.aurora); k.scaled(W(A.x), A.z, P.aurora.s, () => { k.box('white', W(A.x), A.h / 2, A.z - 4, A.w, A.h, A.d - 8, 0, 3);
  for (let i = 0; i < 10; i++) k.cyl('white', W(A.x - A.w / 2 + 4 + i * (A.w - 8) / 9), (A.h - 1.1) / 2, A.z + A.d / 2 - 2, 1, A.h - 1.1, 1.1, 14); // колонны до карниза (раньше не доставали 0.9 м)
  k.box('white', W(A.x), A.h - 0.5, A.z + A.d / 2 - 3.75, A.w + 0.4, 1.2, 8.5); // фронтон: треугольная призма шириной во весь фасад, 7 м высотой, лежит на карнизе (раньше вставала на ребро и торчала на 45 м)
  k.add('white', new THREE.CylinderGeometry(1, 1, 5, 3, 1).rotateX(-Math.PI / 2).scale(A.w / 2 / 0.866, 7 / 1.5, 1).translate(0, 7 / 3, 0), W(A.x), A.h, A.z + A.d / 2 - 2);
  for (let i = 0; i < 3; i++) k.box('cream', W(A.x), 0.1 + i * 0.2, A.z + A.d / 2 + 1 - i * 0.7, A.w - 6, 0.2, 1.4); });
  // колесо обозрения с площадкой, лесенкой и кассой — PlateauPark.tsx
  // зал автоматов: ангар с полукруглой крышей
  const Au = design(P.automatics); k.scaled(W(Au.x), Au.z, P.automatics.s, () => { k.box('cream', W(Au.x), 3, Au.z, Au.w, 6, Au.d, 0, 3);
  { const g = new THREE.CylinderGeometry(Au.d / 2, Au.d / 2, Au.w, 32, 1, false, 0, Math.PI), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * Au.d / 2, uv.getY(i) * Au.w);   // UV в метрах: k.add их не пересчитывает, и одна картинка тянулась на 70 м
    g.rotateZ(Math.PI / 2); g.scale(1, (Au.h - 6) / (Au.d / 2), 1); k.add('vaultMint', g, W(Au.x), 6, Au.z);   // свод — пологий, мятный профлист
    for (let i = 0; i < 7; i++) { const t = new THREE.TorusGeometry(Au.d / 2, 0.12, 6, 32, Math.PI); t.rotateY(Math.PI / 2); t.scale(1, (Au.h - 6) / (Au.d / 2), 1); const rx = Au.x - Au.w / 2 + 2 + i * (Au.w - 4) / 6; k.add('gold', t, W(rx), 5.95, Au.z); for (const sd of [-1, 1]) k.box('gold', W(rx), 3.02, Au.z + sd * (Au.d / 2 + 0.1), 0.4, 6.04, 0.2); } }   // рёбра свода спускаются по стенам латунными лопатками до земли
  k.box('glass', W(Au.x), 3, Au.z - Au.d / 2 - 0.1, Au.w - 10, 4.6, 0.1); k.box('goldN', W(Au.x), 5.9, Au.z - Au.d / 2 - 0.09, Au.w - 6, 0.25, 0.2);
  for (let i = 0; i < 12; i++) k.box(i % 3 === 0 ? 'pinkN' : i % 3 === 1 ? 'cyan' : 'goldN', W(Au.x - 33 + i * 6), 1.6, Au.z - Au.d / 2 - 0.25, 1.2, 2.2, 0.1);
  // бок зала к аллее от Арки (глухая стена была первым, что видно с аллеи): три витрины, за стеклом — светящиеся автоматы, латунные лопатки
  { const fx = Au.x + Au.w / 2;
    for (const oz of [-13, 0, 13]) { k.box('dark', W(fx + 0.03), 2.4, Au.z + oz, 0.06, 3.6, 5.2); k.box('glass', W(fx + 0.07), 2.4, Au.z + oz, 0.03, 3.5, 5.1);
      for (const s2 of [-1, 1]) k.box('gold', W(fx + 0.11), 2.4, Au.z + oz + s2 * 2.65, 0.1, 3.8, 0.14); k.box('gold', W(fx + 0.11), 4.25, Au.z + oz, 0.1, 0.14, 5.4); k.box('white', W(fx + 0.16), 0.55, Au.z + oz, 0.3, 0.1, 5.6);
      for (let j = 0; j < 3; j++) { const mz = Au.z + oz - 1.6 + j * 1.6; k.box('red', W(fx - 0.6), 1.0, mz, 0.7, 2.0, 1.0); k.box(j === 1 ? 'cyan' : j ? 'goldN' : 'pinkN', W(fx - 0.24), 1.45, mz, 0.02, 0.55, 0.7); } }
    for (const oz of [-19.5, -6.5, 6.5, 19.5]) k.box('gold', W(fx + 0.08), 3, Au.z + oz, 0.16, 6, 0.4); } });
  // депо и пневмопочта
  const D = design(P.depot); k.scaled(W(D.x), D.z, P.depot.s, () => { k.box('concrete', W(D.x), D.h / 2, D.z, D.w, D.h, D.d, 0, 3); for (let i = 0; i < 4; i++) k.box('shutter', W(D.x - 21 + i * 14), 3, D.z + D.d / 2 + 0.1, 9, 6, 0.2);   /* ворота в пределах фасада: крайние раньше торчали за угол */
  // трубы с крыши депо идут на восток к мачтам и там коленом уходят вниз, в бетонный коллектор у земли — дальше под землёй к павильонам
  // (раньше обрывались в воздухе за мачтой, #167: «непонятно, куда идут»)
  for (let i = 0; i < 3; i++) { const tz = D.z - 10 + i * 8; k.cyl('glass', W(D.x + 17.4), D.h + 4, tz, 0.7, 54.8, 0.7, 10, [0, 0, Math.PI / 2]); k.torus('glass', W(D.x + 44.8), D.h + 1.8, tz, 2.2, 0.7, [0, 0, 0], Math.PI / 2);
    k.cyl('glass', W(D.x + 47), (D.h + 1.8 + 2.6) / 2, tz, 0.7, D.h + 1.8 - 2.6, 0.7, 10); for (const y of [D.h + 4, 6]) k.cyl('gold', W(y > 7 ? D.x + 40 : D.x + 47), y, tz, 0.85, 0.5, 0.85, 12, y > 7 ? [0, 0, Math.PI / 2] : undefined); }
  k.box('concrete', W(D.x - 12), D.h + 3, D.z - 2, 4.4, 6, 22); k.box('mustard', W(D.x - 12), D.h + 6.1, D.z - 2, 4.8, 0.25, 22.4);   // на крыше — будка отправки, из неё выходят трубы
  k.box('concrete', W(D.x + 47), 1.4, D.z - 2, 3.4, 2.8, 22); k.box('mustard', W(D.x + 47), 2.85, D.z - 2, 3.6, 0.2, 22.2);   // коллектор: в него ныряют трубы
  for (let i = 0; i < 3; i++) { const tz = D.z - 10 + i * 8; k.cyl('gold', W(D.x + 48.75), 1.6, tz + 2.5, 0.5, 0.08, 0.5, 14, [0, 0, Math.PI / 2]); k.box('redN', W(D.x + 48.75), 2.3, tz + 2.5, 0.06, 0.25, 0.25); }   // манометры и сигнальные лампы
  // трубы держит мачта с поперечиной (коллайдер в PLATEAU_BOXES)
  for (let i = 0; i < 3; i++) k.cyl('steel', W(D.x + 47), (D.h + 3.3) / 2, D.z - 10 + i * 8, 0.22, D.h + 3.3, 0.26, 8);
  k.box('steel', W(D.x + 47), D.h + 3.2, D.z - 2, 0.35, 0.3, 18); });
  // «Здоровье»: белый павильон с зелёным крестом
  const H = P.health; k.box('white', W(H.x), H.h / 2, H.z, H.w, H.h, H.d, 0, 3); k.box('greenN', W(H.x), H.h - 2.1, H.z + H.d / 2 + 0.04, 1.1, 3.6, 0.1); k.box('greenN', W(H.x), H.h - 2.1, H.z + H.d / 2 + 0.04, 3.6, 1.1, 0.1);   // крест выше двери: иначе низ креста и стекло двери в одной плоскости мерцают
  // Парк Чудес: электродром, «Комета» (руина горок), тир, мороженое; карусель крутится отдельно
  const El = design(P.electrodrome); k.scaled(W(El.x), El.z, P.electrodrome.s, () => { k.box('steel', W(El.x), 0.3, El.z, El.w, 0.6, El.d); for (const s of [-1, 1]) { k.box('dark', W(El.x), 3, El.z + s * El.d / 2, El.w, 0.3, 0.3); k.box('dark', W(El.x + s * El.w / 2), 3, El.z, 0.3, 0.3, El.d); }
  k.box('steel', W(El.x), El.h, El.z, El.w, 0.15, El.d); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl('steel', W(El.x + sx * El.w / 2), El.h / 2, El.z + sz * El.d / 2, 0.25, El.h, 0.25, 8);
  // машинки ездят: PlateauPark.tsx Electro (сеанс по времени сервера, в них садятся — ParkRides.ts); здесь — сетка токосъёма под крышей и мягкий борт
  { const top = El.h - 0.2;
    for (let i = -8; i <= 8; i++) k.box('dark', W(El.x + i * 2), top, El.z, 0.06, 0.06, El.d - 0.6);
    for (let j = -6; j <= 6; j++) k.box('dark', W(El.x), top, El.z + j * 2, El.w - 0.6, 0.06, 0.06);
    for (const s of [-1, 1]) { k.box('mustard', W(El.x), 0.9, El.z + s * (El.d / 2 - 0.3), El.w - 0.4, 0.6, 0.25); k.box('mustard', W(El.x + s * (El.w / 2 - 0.3)), 0.9, El.z, 0.25, 0.6, El.d - 0.4); }   // мягкий борт
  } });
  // тир — PlateauPark.tsx makeTir, киоск мороженого — makeIcecream, «Комета» (руина горок) — makeKometa
  // «Здоровье»: стеклянная дверь под козырьком (вход в зал clinic) и пандус
  { const z = H.z + H.d / 2; k.box('glass', W(H.x), 1.4, z + 0.06, 3.2, 2.8, 0.06); for (const s of [-1, 0, 1]) k.box('steel', W(H.x + s * 1.65), 1.45, z + 0.09, 0.12, 2.9, 0.1); k.box('steel', W(H.x), 2.9, z + 0.09, 3.4, 0.12, 0.1);
    k.box('white', W(H.x), 3.4, z + 1.2, 6, 0.25, 2.4); for (const s of [-1, 1]) k.cyl('steel', W(H.x + s * 2.8), 1.65, z + 2.2, 0.07, 3.3, 0.07, 8); }   // площадка у двери — Prospekt.tsx (гранит)
  makeHouses(k);
}

// ——— Квартал Будущего: три облика, пять штукатурок; у каждого — цоколь, окна в рамах, крыльцо, двор за штакетником ———
// Второй заход 19.12.2026 (владелец: «дома примитивные»): коробка с кругом-окном заменена домом, собранным из деталей STYLE §6 —
// кирпичный цоколь, окна с рамой, подоконником и ставнями, черепичная крыша со свесом и фронтонами, водосток, труба, крыльцо.
const HOUSE_EAVE = [3.4, 4.2, 6.0];   // карниз: двускатный, «бабочка», два этажа (коробка столкновений — houseH, выше)
/** Окна фасада домика: смещение по x от центра, ширина, высота, низ — общее для вида и ящиков с цветами под окнами */
function houseWindows(kind: number): [number, number, number, number][] {
  if (kind === 0) return [[0.4, 1.5, 1.5, 0.9], [3.8, 1.5, 1.5, 0.9]];
  if (kind === 1) return [[2.6, 4.2, 1.9, 0.8]];
  return [[1.6, 6.0, 2.2, 0.55], [-2.2, 1.4, 1.4, 3.9], [1.2, 1.4, 1.4, 3.9], [4.2, 1.4, 1.4, 3.9]];
}
/** Окно на грани: тёмное стекло, белая рама с импостом, подоконник; ставни — по желанию. ax: 'z' — грань смотрит по ±z, 'x' — по ±x */
/** Какие окна Квартала горят ночью: шесть из десяти, всегда одни и те же */
let winR = rnd(1947);
function windowOn(k: Kit, ax: 'z' | 'x', sg: number, face: number, c: number, y0: number, w: number, h: number, shutter?: MK) {
  const P2 = (along: number, out: number, y: number, a: number, b: number, d: number, m: MK) => ax === 'z' ? k.box(m, W(c + along), y, face + sg * out, a, b, d) : k.box(m, W(face + sg * out), y, c + along, d, b, a);
  const yc = y0 + h / 2;
  const on = winR() < 0.6; P2(0, 0.03, yc, w, h, 0.03, on ? 'winLit' : 'dark'); P2(0, 0.055, yc, w - 0.1, h - 0.1, 0.01, on ? 'winLit' : 'glass');   // горящее окно светится само, а не из-за голубого стекла; слои через зазор: тёмный 1,5–4,5 см, стекло 5–6, импост 8–12 (мерцание)
  for (const s of [-1, 1]) { P2(s * (w / 2 - 0.04), 0.08, yc, 0.09, h, 0.08, 'cream'); P2(0, 0.08, yc + s * (h / 2 - 0.04), w, 0.09, 0.08, 'cream'); }
  P2(0, 0.1, yc, 0.06, h - 0.1, 0.04, 'cream'); if (h > 1.3) P2(0, 0.1, y0 + h * 0.68, w - 0.1, 0.06, 0.04, 'cream');
  P2(0, 0.15, y0 - 0.05, w + 0.3, 0.08, 0.3, 'white');   // подоконник
  if (shutter) for (const s of [-1, 1]) { P2(s * (w * 0.75 + 0.08), 0.05, yc, w / 2, h + 0.1, 0.05, shutter); for (let j = 0; j < 5; j++) P2(s * (w * 0.75 + 0.08), 0.085, y0 + 0.2 + j * (h - 0.3) / 4, w / 2 - 0.12, 0.05, 0.03, 'cream'); }
}
/** Треугольник фронтона (стена под скатом): основание по оси u от −b/2 до b/2 на высоте y, вершина на y + hh. Толщина t по нормали */
function gable(k: Kit, m: MK, ax: 'z' | 'x', face: number, c: number, y: number, b: number, hh: number, t: number) {
  const sh = new THREE.Shape(); sh.moveTo(-b / 2, 0); sh.lineTo(b / 2, 0); sh.lineTo(0, hh); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false });
  if (ax === 'x') { g.rotateY(Math.PI / 2); k.add(m, g, W(face), y, c); } else k.add(m, g, W(c), y, face);
}
function makeHouses(k: Kit) {
  winR = rnd(1947);
  const Hh = P.houses, doors: MK[] = ['red', 'blue', 'teal', 'mustard', 'pink', 'sky'], walls: MK[] = ['paintCream', 'paintTeal', 'paintMint', 'paintCoral', 'paintMustard'];
  FUTURE_HOUSES.forEach(([x, z], i) => {
    const kind = HOUSE_KIND(i), wm = walls[(i * 3) % walls.length], acc = doors[i % doors.length], door = doors[(i + 2) % doors.length];
    const fz = z + Hh.d / 2, bz = z - Hh.d / 2, dx = x - 3, He = HOUSE_EAVE[kind], hw = Hh.w / 2;
    // цоколь из кирпича: на 6 см шире стен со всех сторон, уходит в землю
    k.box('brick', W(x), 0.25, z, Hh.w + 0.12, 0.7, Hh.d + 0.12);
    if (kind === 2) {   // два этажа: низ кирпичный со стеклом во двор, верх — штукатурка, плита перекрытия выносом — балкон
      k.box('brick', W(x), 1.55, z, Hh.w, 3.1, Hh.d); k.box(wm, W(x), 4.55, z - 0.6, Hh.w, 2.9, Hh.d - 1.2);
      k.box('white', W(x), 3.2, z + 0.4, Hh.w + 0.5, 0.25, Hh.d + 1.3);   // плита: сзади на 25 см, спереди — балкон 1,4 м
      for (let j = 0; j <= 24; j++) k.box('steel', W(x - hw + 0.1 + j * (Hh.w - 0.2) / 24), 3.78, fz + 1.0, 0.03, 0.9, 0.03); k.box('steel', W(x), 4.25, fz + 1.0, Hh.w, 0.06, 0.08);
      for (const sd of [-1, 1]) k.box('steel', W(x + sd * (hw - 0.05)), 3.78, fz + 0.4, 0.04, 0.95, 1.2);
      k.box('white', W(x), He + 0.2, z - 0.3, Hh.w + 0.9, 0.4, Hh.d + 0.3); k.box(acc, W(x), He + 0.2, fz - 0.13, Hh.w + 0.92, 0.3, 0.04);   // полоса на торце кровли, а не в воздухе перед ним   // плоская кровля, цветная полоса по свесу
      for (const [ox, ww, hh, y0] of houseWindows(2)) windowOn(k, 'z', 1, y0 < 2 ? fz : fz - 1.2, x + ox, y0 + (y0 < 2 ? 0.2 : 0), ww, hh);
      k.box(acc, W(x - 4.6), 4.25, fz - 1.17, 1.0, 2.1, 0.06);   // балконная дверь
      for (const s of [-1, 1]) { windowOn(k, 'x', s, x + s * hw, z - 1, 4.0, 1.4, 1.3); windowOn(k, 'x', s, x + s * hw, z + 1.6, 1.0, 1.4, 1.4); }
      for (const ox of [-3, 1.5]) windowOn(k, 'z', -1, bz, x + ox, 4.0, 1.4, 1.3);
    } else {
      k.box(wm, W(x), He / 2, z, Hh.w, He, Hh.d);
      if (kind === 0) {   // двускатная черепичная крыша, конёк вдоль улицы, свес 0,5 м, фронтоны в цвет стен
        const run = Hh.d / 2 + 0.5, th = 0.56, rise = Math.tan(th) * Hh.d / 2, Hr = He + rise, L = run / Math.cos(th);
        for (const sd of [-1, 1]) {
          k.add('roofTile', new THREE.BoxGeometry(Hh.w + 1.0, 0.16, L), W(x), Hr - Math.tan(th) * run / 2 + 0.02, z + sd * run / 2, [sd * th, 0, 0]);
          k.add('white', new THREE.BoxGeometry(0.06, 0.28, L), W(x + sd * (hw + 0.5)), Hr - Math.tan(th) * run / 2, z + run / 2, [th, 0, 0]);   // ветровые доски
          k.add('white', new THREE.BoxGeometry(0.06, 0.28, L), W(x + sd * (hw + 0.5)), Hr - Math.tan(th) * run / 2, z - run / 2, [-th, 0, 0]);
          k.cyl('steel', W(x), He - 0.32, z + sd * (run - 0.05), 0.08, Hh.w + 0.9, 0.08, 8, [0, 0, Math.PI / 2], true);   // жёлоб
          gable(k, wm, 'x', x + sd * hw - (sd > 0 ? 0.2 : 0), z, He, Hh.d, rise, 0.2);
          k.cyl('steel', W(x + sd * (hw - 0.15)), (He - 0.3) / 2, fz + 0.14, 0.05, He - 0.3, 0.05, 8);   // водосточная труба
        }
        k.cyl('brick', W(x), Hr + 0.08, z, 0.12, Hh.w + 1.0, 0.12, 8, [0, 0, Math.PI / 2]);   // конёк
        k.box('brick', W(x + 3.2), (He + Hr + 1.2) / 2, z - 1.6, 0.9, Hr + 1.2 - He, 0.9); k.box('concrete', W(x + 3.2), Hr + 1.25, z - 1.6, 1.1, 0.12, 1.1);   // труба над задним скатом
        // круглое окно на фронтоне над крыльцом — дом с улицы узнают по нему
        for (const sd of [-1, 1]) { k.cyl('dark', W(x + sd * (hw + 0.03)), He + rise * 0.4, z, 0.45, 0.06, 0.45, 18, [0, 0, Math.PI / 2]); k.torus('white', W(x + sd * (hw + 0.06)), He + rise * 0.4, z, 0.48, 0.06, [0, Math.PI / 2, 0]); }
      } else {   // крыша-бабочка: два ската к середине, под скатами — треугольные окна-фрамуги, широкий свес
        for (const sd of [-1, 1]) k.add(acc, new THREE.BoxGeometry(hw + 1.0, 0.22, Hh.d + 1.6), W(x + sd * (hw / 2 + 0.25)), He + 0.75, z, [0, 0, sd * 0.2]);
        for (const sd of [-1, 1]) for (const [ff, fs] of [[fz, 1], [bz, -1]] as const) { const g = new THREE.Shape(); g.moveTo(0, 0); g.lineTo(sd * hw, 0); g.lineTo(sd * hw, Math.tan(0.2) * hw); g.closePath();   // до низа ската, не насквозь
          const ge = new THREE.ExtrudeGeometry(g, { depth: 0.05, bevelEnabled: false }); k.add('dark', ge, W(x), He, ff + (fs > 0 ? 0 : -0.05)); }
        k.box('white', W(dx), 2.55, fz + 1.1, 2.4, 0.12, 2.2); for (const sd of [-1, 1]) k.add('steel', new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), W(dx + sd * 1.0), 1.27, fz + 2.0, [0.12, 0, 0]);
        k.box('brick', W(x + hw - 0.5), (He + 1.6) / 2, z - 0.1, 1.1, He + 1.6, 1.4);   // кирпичная труба по стене, выше ската
      }
      for (const [ox, ww, hh, y0] of houseWindows(kind)) windowOn(k, 'z', 1, fz, x + ox, y0, ww, hh, kind === 0 ? acc : undefined);
      for (const s of [-1, 1]) for (const oz of [-2.2, 2.0]) windowOn(k, 'x', s, x + s * hw, z + oz, 0.9, 1.3, 1.3, kind === 0 ? acc : undefined);
      for (const ox of [-3.5, 2]) windowOn(k, 'z', -1, bz, x + ox, 0.9, 1.3, 1.3);
    }
    // дверь: рама, створка с ручкой, две ступени, козырёк на кронштейнах, фонарь у двери и латунный номер
    k.box('white', W(dx), 1.1, fz + 0.05, 1.3, 2.35, 0.08); k.box(door, W(dx), 1.05, fz + 0.1, 1.0, 2.1, 0.06); k.box('gold', W(dx + 0.35), 1.05, fz + 0.15, 0.06, 0.06, 0.06);
    k.box('dark', W(dx), 1.55, fz + 0.14, 0.5, 0.5, 0.02);   // окошко в двери
    for (let j = 0; j < 2; j++) k.box('concrete', W(dx), 0.08 + j * 0.15, fz + 0.75 - j * 0.3, 1.8 - j * 0.3, 0.16 + j * 0.15, 1.2 - j * 0.6);
    if (kind === 0) { k.box('white', W(dx), 2.45, fz + 0.6, 1.9, 0.1, 1.2); for (const sd of [-1, 1]) k.add('dark', new THREE.BoxGeometry(0.05, 0.05, 0.9), W(dx + sd * 0.8), 2.2, fz + 0.4, [-0.6, 0, 0]); }
    k.box('dark', W(dx + 0.95), 1.9, fz + 0.1, 0.08, 0.3, 0.12); k.cyl('lampN', W(dx + 0.95), 1.8, fz + 0.2, 0.09, 0.22, 0.09, 10);
    k.box('gold', W(dx - 0.95), 1.9, fz + 0.07, 0.3, 0.22, 0.03);
    // двор: газон, дорожка кирпичом ёлочкой к калитке, штакетник от участка до участка, почтовый ящик и садовый фонарик
    k.ground('lawn', W(x - Hh.dx / 2), fz + 0.1, W(x + Hh.dx / 2), fz + 4.2, 0.03); k.ground('path', W(dx - 0.6), fz + 1.35, W(dx + 0.6), fz + 4.3, 0.05);
    k.ground('flowers', W(x - hw), fz + 0.12, W(x + hw), fz + 1.1, 0.042);   // клумба вдоль фасада
    for (const [a, b] of HOUSE_FENCE(x)) {
      const fzz = fz + 4.2; for (const y of [0.35, 0.75]) k.box('cream', W((a + b) / 2), y, fzz, b - a, 0.07, 0.04);
      for (let px = a + 0.06; px < b - 0.03; px += 0.16) k.box('cream', W(px), 0.45, fzz + 0.04, 0.08, 0.9, 0.025);
      for (const px of [a, b]) k.box('cream', W(px), 0.5, fzz, 0.12, 1.0, 0.12);
    }
    k.cyl('steel', W(dx - 1.3), 0.55, fz + 4.7, 0.04, 1.1, 0.04, 6); k.box(acc, W(dx - 1.3), 1.2, fz + 4.7, 0.3, 0.25, 0.45);
    k.cyl('dark', W(dx + 1.3), 0.45, fz + 3.6, 0.04, 0.9, 0.05, 6); k.sphere('lampN', W(dx + 1.3), 0.98, fz + 3.6, 0.12);
  });
  // дом № 7 (зал house7): латунная табличка с номером у двери и коврик
  { const [x, z] = HOUSE7; k.box('gold', W(x - 4.2), 1.7, z + Hh.d / 2 + 0.06, 0.4, 0.4, 0.04); k.box('canvasR', W(x - 3), 0.06, z + Hh.d / 2 + 0.7, 1.2, 0.02, 0.7); }
}

// ——— плотность Проспекта: лавки у Шпиля, террасы с зонтами, стриженые деревья, флаги и гирлянды над улицей ———
function makeDense(k: Kit) {
  const r = rnd(77);
  for (const sh of PROSPECT_SHOPS) {
    const fz = sh.z + sh.d / 2, nm: MK = sh.color === 'pink' ? 'pinkN' : 'cyan';
    // первый этаж — зал с дверью, прилавком и столиками: Prospekt.tsx makeCafes (#153); здесь — второй этаж, карниз, маркиза
    k.box(sh.color === 'pink' ? 'paintCoral' : 'paintTeal', W(sh.x), 6.1, sh.z, sh.w, 3.8, sh.d, 0, 3);
    k.box('white', W(sh.x), 8.15, sh.z, sh.w + 0.8, 0.3, sh.d + 0.8); k.box('gold', W(sh.x), 4.25, fz + 0.12, sh.w + 0.2, 0.18, 0.24);
    k.box(nm, W(sh.x), 3.75, fz + 0.1, sh.w - 1.4, 0.12, 0.08);
    for (let j = 0; j < 3; j++) { const wx = W(sh.x + (j - 1) * sh.w / 3); k.box('cream', wx, 6.1, fz + 0.03, 1.34, 1.94, 0.06).box('winLit', wx, 6.1, fz + 0.05, 1.1, 1.7, 0.06).box('cream', wx, 6.1, fz + 0.09, 0.06, 1.7, 0.03); }   // окна второго этажа
    for (let j = 0; j < Math.round(sh.w / 1.2); j++) k.add(j % 2 ? 'cream' : sh.color === 'pink' ? 'red' : 'teal', new THREE.BoxGeometry(1.2, 0.06, 2.2), W(sh.x - sh.w / 2 + 0.6 + j * 1.2), 3.75, fz + 1.05, [0.3, 0, 0]);   // полосатая маркиза
  }
  // скамьи: чугунные боковины, деревянные рейки сиденья и спинки; рядом урна (STREET_CANS). Модель painted_wooden_bench
  // (деревенская крашеная лавка) на стенде выбивалась из выставочного города — отказались
  const bench = (x: number, z: number, ry: number) => {   // ry: куда смотрит сидящий (0 — на +z)
    const c = Math.cos(ry), s2 = Math.sin(ry), at = (u: number, v: number): [number, number] => [x + u * c + v * s2, z - u * s2 + v * c];
    const put = (m: MK, u: number, y: number, v: number, w: number, h: number, d: number, tilt = 0) => { const [px, pz] = at(u, v); k.add(m, new THREE.BoxGeometry(w, h, d), W(px), y, pz, [tilt, ry, 0]); };
    for (const u of [-0.9, 0.9]) { put('dark', u, 0.22, 0, 0.08, 0.44, 0.6); put('dark', u, 0.68, -0.3, 0.08, 0.5, 0.08); }
    for (let j = 0; j < 4; j++) put('planks', 0, 0.46, -0.21 + j * 0.14, 2.1, 0.05, 0.11);
    for (let j = 0; j < 2; j++) put('planks', 0, 0.68 + j * 0.2, -0.32, 2.1, 0.12, 0.04, -0.12);
  };
  for (const [x, sd] of PROSPECT_BENCHES) bench(x, Pr.z + sd * Pr.beds, sd > 0 ? 0 : Math.PI);   // спинкой к газону, лицом к тротуару
  for (const [x, z, a] of PARK_BENCHES) bench(x, z, a);
  // глухие бока и спины павильонов (теперь до них десять шагов): лопатки, высокие окна, латунный пояс
  const dress = (cx: number, cz: number, w: number, d: number, h: number, faces: ('n' | 'e' | 'w')[], doorAt = -1) => {
    // деталь на стене: u — вдоль стены от середины проёма, out — середина толщины от стены. Каждая утоплена в стену на свою глубину: задние грани в одной плоскости мерцали
    let deep = 0;
    const on = (f: 'n' | 'e' | 'w', wx: number, wz: number) => (m: MK, u: number, y: number, a: number, b: number, t0: number, out0 = t0 / 2) => { const e = out0 === t0 / 2 ? 0.02 + (deep++ % 9) * 0.012 : 0, t = t0 + e, out = out0 - e / 2, s = f === 'e' ? 1 : -1; f === 'n' ? k.box(m, W(wx + u), y, wz - out, a, b, t) : k.box(m, W(wx + s * out), y, wz + u, t, b, a); };
    for (const f of faces) { const X = f === 'n', len = X ? w : d, n = Math.floor(len / 5);
      for (let i = 0; i <= n; i++) { const o = -len / 2 + (len - n * 5) / 2 + i * 5, px = X ? cx + o : cx + (f === 'e' ? 1 : -1) * (w / 2 + 0.09), pz = X ? cz - d / 2 - 0.09 : cz + o;
        k.box('white', W(px), h / 2, pz, X ? 0.8 : 0.2, h - 0.6, X ? 0.2 : 0.8);   // лопатка не дальше 0,2 м от стены: дальше игрок входит в неё (check:world «насквозь»)
        if (i < n) {
          const q = on(f, X ? px + 2.5 : cx + (f === 'e' ? 1 : -1) * w / 2, X ? cz - d / 2 : pz + 2.5), gate = X && i === doorAt, y0 = gate ? 3.3 : h * 0.225, y1 = h * 0.775, H = y1 - y0, ym = (y0 + y1) / 2;
          // окно лежит на стене: стекло (часть горит вечером), рама, переплёт, подоконник. Голая чёрная плита читалась дырой
          q((i * 5 + f.charCodeAt(0)) % 3 ? 'winHall' : 'dark', 0, ym, 2, H, 0.06); for (const s of [-1, 1]) q('white', s * 1.02, ym, 0.14, H + 0.14, 0.12); for (const y of [y0, y1]) q('white', 0, y, 2.18, 0.14, 0.12);
          q('white', 0, ym, 0.07, H, 0.09); for (let j = 1; j < Math.round(H / 1.15); j++) q('white', 0, y0 + j * H / Math.round(H / 1.15), 2, 0.06, 0.09); q('concrete', 0, y0 - 0.12, 2.5, 0.12, 0.2);
          if (gate) {   // служебные ворота декораций: две створки, порог, козырёк, лампа
            q('dark', 0, 1.3, 2.6, 2.6, 0.05); for (const s of [-1, 1]) { q('shutter', s * 0.62, 1.28, 1.2, 2.46, 0.1); q('steel', s * 0.14, 1.15, 0.05, 0.4, 0.05, 0.14); q('white', s * 1.34, 1.35, 0.16, 2.7, 0.14); }
            q('white', 0, 2.68, 2.84, 0.16, 0.14); q('red', 0, 2.95, 3.2, 0.08, 0.9); q('lampN', 0, 2.84, 0.5, 0.08, 0.14, 0.3); q('mustard', 0, 0.06, 2.6, 0.1, 0.18); } } }
      k.box('gold', W(X ? cx : cx + (f === 'e' ? 1 : -1) * (w / 2 + 0.2)), h - 0.9, X ? cz - d / 2 - 0.2 : cz, X ? w : 0.3, 0.25, X ? 0.3 : d); }
  };
  { const A = P.aurora; dress(A.x, A.z - 4 * A.s, A.w, A.d - 8 * A.s, A.h, ['n', 'e', 'w'], 1);
    for (const o of [-7.5, 2.5]) { const px = W(A.x + o + 0.62), pz = A.z - A.d / 2 - 0.1; k.cyl('steel', px, A.h / 2 - 0.4, pz, 0.07, A.h - 1.1, 0.07, 8); for (const y of [1.4, 3.6, 5.8]) k.box('dark', px, y, pz, 0.2, 0.06, 0.18); }   // водостоки у лопаток
    const H = P.health; dress(H.x, H.z, H.w, H.d, H.h, ['n', 'e', 'w']); }
  const tops: MK[] = ['red', 'teal', 'mustard', 'cream'];
  CAFE_TABLES.forEach(([x, z], i) => {
    // стол и два стула — модель outdoor_table_chair_set_01 (Props); здесь зонт: стойка сквозь стол и купол
    k.cyl('steel', W(x - 0.08), 1.4, z + 0.07, 0.03, 2.3, 0.03, 6); k.cyl('gold', W(x - 0.08), 2.85, z + 0.07, 0.05, 0.12, 0.05, 6); k.cyl(tops[i % tops.length], W(x - 0.08), 2.55, z + 0.07, 1.35, 0.45, 0.06, 14);
  });
  // деревья трёх пород (липа, тополь, стриженый шар) — PlateauPark.tsx Trees
  // флаги на фонарях Проспекта: полотнище с латунной перекладиной, цвета по кругу
  const flags: MK[] = ['red', 'cream', 'teal', 'mustard'];
  PROSPECT_LAMPS.forEach((x, i) => { for (const s of [-1, 1]) { const z = Pr.z + s * Pr.lamps; k.box('gold', W(x), 5.55, z - s * 0.45, 0.06, 0.06, 0.8); k.box(flags[(i + (s > 0 ? 2 : 0)) % 4], W(x), 4.6, z - s * 0.5, 0.04, 1.8, 0.7); } });
  // гирлянды поперёк Проспекта и аллеи: провод провисает, лампочки через полтора метра (ночью — главное, что светится)
  const garland = (x0: number, z0: number, x1: number, z1: number, y: number, sag: number) => {
    const n = Math.max(6, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5)); let px = x0, pz = z0, py = y;
    for (let j = 1; j <= n; j++) { const t = j / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, yy = y - sag * 4 * t * (1 - t);
      const L = Math.hypot(x - px, yy - py, z - pz), g = new THREE.BoxGeometry(0.03, 0.03, L); g.lookAt(new THREE.Vector3(x - px, yy - py, z - pz));
      k.add('dark', g, W((x + px) / 2), (yy + py) / 2, (z + pz) / 2); if (j < n) k.box(j % 3 ? 'lampN' : 'goldN', W(x), yy - 0.1, z, 0.12, 0.16, 0.12); px = x; pz = z; py = yy; }
  };
  PROSPECT_LAMPS.forEach((x, i) => { if (i % 2 === 0) garland(x, Pr.z - Pr.lamps, x, Pr.z + Pr.lamps, 6.0, 1.6); });
  for (const z of ALLEY_LAMPS) garland(-ALLEY_LAMP_X, z, ALLEY_LAMP_X, z, 6.0, 0.6);
}

// ——— Сто первый километр ———
/** Прилавок Толкучки: столешница одна (верх 1,1 м, на ней товар), низ и навес у каждого хозяина свои */
function tolkStall(k: Kit, x: number, z: number, i: number) {
  const kind = i % 4, X = W(x);
  k.box(kind === 2 ? 'steel' : 'planks', X, 1.06, z, 5, 0.08, 3);
  if (kind === 0) { k.box('planks', X, 0.51, z, 4.7, 1.02, 2.7); for (let c = -2; c <= 2; c++) k.box('rust', X + c * 1.15, 0.51, z + 1.37, 0.08, 1.02, 0.04); }   // сколоченный ларь
  if (kind === 1) { for (let c = 0; c < 6; c++) for (const s of [-1, 1]) k.cyl((['rust', 'teal', 'iron'] as MK[])[(c + (s > 0 ? 1 : 0) + i) % 3], X - 2.1 + c * 0.84, 0.51, z + s * 1.02, 0.36, 1.02, 0.36, 14); k.box('dark', X, 0.5, z, 4.4, 1.0, 1.3); }   // бочки, на них доски
  if (kind === 2) { k.box('iron', X, 0.51, z, 4.8, 1.02, 2.8); for (const y of [0.3, 0.75]) k.box('rust', X, y, z + 1.43, 4.8, 0.08, 0.05); for (const s of [-1, 1]) k.cyl('dark', X + s * 1.5, 0.42, z + 1.46, 0.42, 0.12, 0.42, 18, [Math.PI / 2, 0, 0]); }   // борт грузовика с колёсами
  if (kind === 3) { k.box('dark', X, 0.5, z, 4.4, 1.0, 2.4); for (let c = 0; c < 5; c++) for (const s of [-1, 1]) { const h = c % 2 ? 1.02 : 0.98; k.box(c % 2 ? 'planks' : 'shutter', X - 1.96 + c * 0.98, h / 2, z + s * 1.15, 0.92, h, 0.6); k.box('rust', X - 1.96 + c * 0.98, 0.72, z + s * 1.46, 0.92, 0.05, 0.03); } }   // ящики стеной
  // навес: у одних брезент провис, у других — лист железа на жердях; наклон к покупателю
  const sheet = i % 5 === 3, tilt = 0.12, y = 2.62 + (i % 3) * 0.12, m: MK = i % 5 === 0 ? 'canvasR' : i % 5 === 2 ? 'cream' : 'canvasG';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const top = y - sz * 1.4 * Math.sin(tilt) - 0.03; k.cyl(i % 2 ? 'planks' : 'steel', X + sx * 2.4, top / 2, z + sz * 1.4, 0.06, top, 0.06, 6); }
  if (sheet) for (let c = 0; c < 5; c++) k.add(c % 2 ? 'rust' : 'iron', new THREE.BoxGeometry(1.16, 0.04, 3.5 - (c % 3) * 0.15), X - 2.24 + c * 1.12, y + (c % 2) * 0.03, z, [tilt, 0, 0]);
  else { k.add(m, clothGeo(5.6, 3.6, 0.2, i), X, y, z, [tilt, 0, 0]);
    for (let c = 0; c < 8; c++) k.box(m, X - 2.45 + c * 0.7, y - 1.8 * Math.sin(tilt) - 0.14, z + 1.79, 0.66, 0.26 - (c % 3) * 0.05, 0.02); }   // подзор лоскутами
}
function makeSlum(k: Kit) {
  const r = rnd(101), walls: MK[] = ['iron', 'rust', 'planks', 'iron', 'shutter'];
  // лачуги: ряд из 2–4 клетушек из жести и досок, у каждой своя крыша-скат
  // клетушки лачуг — листы на каркасе, у трети вход и обжитое нутро: SlumOverhaul.tsx (#115, #116)
  void r; void walls;
  // лачуга Воронец (зал shack): дверь на дорогу из старой двери от холодильника, крыльцо из поддона, ведро у входа
  { const [lx, lz] = LIDA_DOOR, fz = LIDA_DOOR[1] + 2.32;   // дверь на северной стене лачуги, точка входа — в 2,3 м перед ней
    k.cyl('dark', W(lx + 0.95), 2.3, fz - 0.12, 0.03, 0.3, 0.03, 6, [Math.PI / 2, 0, 0]); k.sphere('lampN', W(lx + 0.95), 2.2, fz - 0.26, 0.08);   // лампа над входом
    k.box('planks', W(lx), 1.0, fz, 1.0, 2.0, 0.08); k.box('rust', W(lx), 2.05, fz - 0.02, 1.3, 0.12, 0.12); for (const s of [-1, 1]) k.box('rust', W(lx + s * 0.58), 1.02, fz - 0.02, 0.1, 2.05, 0.1);
    k.box('planks', W(lx), 0.06, fz - 0.7, 1.4, 0.12, 1.0); k.cyl('steel', W(lx + 1.1), 0.2, fz - 0.5, 0.18, 0.4, 0.15, 10); void lz; }
  // Толкучка: лотки под тентами
  TOLK_STALLS.forEach(([x, z], i) => { tolkStall(k, x, z, i); });
  // товар на прилавках Толкучки (Р11): у каждого прилавка своё — консервы пирамидой, бутылки, банки с соленьями, радиодетали, ветошь стопкой,
  // инструмент, покрышка, лампы; перед товаром картонка с ценой. Всё лежит на столешнице (верх 1,1 м), за край не свисает
  { const top = 1.1, r = rnd(311), goods = ['cans', 'bottles', 'jars', 'radio', 'rags', 'tools', 'tire', 'lamps'] as const;
    TOLK_STALLS.forEach(([x, z], i) => {
      const g = goods[(i * 5 + 3) % goods.length], wx = W(x), j = () => (r() - 0.5);
      if (g === 'cans') { for (let row = 0; row < 3; row++) for (let c = 0; c < 4 - row; c++) k.cyl(c % 2 ? 'rust' : 'steel', wx - 1.2 + c * 0.24 + row * 0.12, top + 0.07 + row * 0.14, z - 0.4, 0.1, 0.14, 0.1, 10);
        for (let c = 0; c < 5; c++) k.cyl('iron', wx + 0.6 + j() * 1.4, top + 0.06, z + 0.3 + j() * 0.8, 0.09, 0.12, 0.09, 10); }
      if (g === 'bottles') for (let c = 0; c < 14; c++) { const bx = wx - 1.8 + (c % 7) * 0.5 + j() * 0.1, bz = z - 0.6 + Math.floor(c / 7) * 0.7;
        k.cyl(c % 3 ? 'glass' : 'teal', bx, top + 0.14, bz, 0.07, 0.28, 0.07, 8); k.cyl(c % 3 ? 'glass' : 'teal', bx, top + 0.33, bz, 0.025, 0.1, 0.03, 6); }
      if (g === 'jars') for (let c = 0; c < 12; c++) { const bx = wx - 1.6 + (c % 6) * 0.6, bz = z - 0.5 + Math.floor(c / 6) * 0.8;
        k.cyl('glass', bx, top + 0.11, bz, 0.1, 0.22, 0.1, 10); k.cyl(c % 2 ? 'mint' : 'red', bx, top + 0.1, bz, 0.085, 0.16, 0.085, 10); k.cyl('gold', bx, top + 0.23, bz, 0.105, 0.03, 0.105, 10); }
      if (g === 'radio') { k.box('dark', wx - 1, top + 0.2, z - 0.3, 0.7, 0.4, 0.35); k.box('cream', wx - 1, top + 0.25, z - 0.12, 0.5, 0.18, 0.01); k.cyl('gold', wx - 0.8, top + 0.12, z - 0.11, 0.04, 0.02, 0.04, 8, [Math.PI / 2, 0, 0]);
        for (let c = 0; c < 10; c++) k.box(c % 2 ? 'dark' : 'teal', wx + j() * 3, top + 0.03, z + 0.2 + j() * 1.2, 0.08 + r() * 0.12, 0.05, 0.06 + r() * 0.1); k.cyl('rust', wx + 1.2, top + 0.05, z - 0.4, 0.25, 0.1, 0.25, 12); }   // приёмник, лампы и платы, моток провода
      if (g === 'rags') for (let c = 0; c < 4; c++) for (let h = 0; h < 3 + (c % 2); h++) k.box((['canvasR', 'canvasG', 'cream', 'blue', 'mustard'] as MK[])[(c + h) % 5], wx - 1.5 + c * 1, top + 0.05 + h * 0.09, z + j() * 0.3, 0.8 + j() * 0.1, 0.08, 0.6 + j() * 0.1, j() * 0.3);
      if (g === 'tools') { for (let c = 0; c < 6; c++) { k.box('steel', wx - 1.6 + c * 0.6, top + 0.02, z + j() * 0.6, 0.05, 0.03, 0.45, j()); k.box('planks', wx - 1.6 + c * 0.6, top + 0.03, z + 0.35, 0.07, 0.05, 0.18); }
        k.box('rust', wx + 1.4, top + 0.12, z - 0.5, 0.6, 0.24, 0.3); k.box('red', wx + 1.4, top + 0.25, z - 0.5, 0.62, 0.03, 0.32); }   // ящик для инструмента
      if (g === 'tire') { k.cyl('dark', wx - 0.8, top + 0.12, z, 0.55, 0.24, 0.55, 16); k.cyl('iron', wx - 0.8, top + 0.125, z, 0.3, 0.25, 0.3, 12); for (let c = 0; c < 4; c++) k.cyl('steel', wx + 0.8 + j() * 1.2, top + 0.02, z + j() * 1, 0.14, 0.04, 0.14, 8); }   // покрышка и колпаки
      if (g === 'lamps') for (let c = 0; c < 5; c++) { const bx = wx - 1.8 + c * 0.9; k.cyl('steel', bx, top + 0.03, z, 0.12, 0.06, 0.15, 10); k.cyl('dark', bx, top + 0.3, z, 0.015, 0.5, 0.015, 6);
        k.cyl(c % 2 ? 'cream' : 'mint', bx, top + 0.6, z, 0.12, 0.2, 0.2, 12, undefined, true); }   // настольные лампы с абажуром
      k.box('planks', wx + 2.1, top + 0.12, z + 1.2, 0.5, 0.24, 0.02, -0.15); k.box('dark', wx + 2.1, top + 0.14, z + 1.21, 0.36, 0.06, 0.005, -0.15);   // картонка «цена» у края
    }); }
  // бар «Сто грамм»: лежачий барабан бетономешалки с прорезанной дверью и кабина грузовика
  // бар «Сто грамм» — SlumOverhaul.tsx makeBar (#117)
  // Яма (арена, сетка, входная арка, трибуны, мачты прожекторов — #187) — SlumOverhaul.tsx makeYama
  // решётка старой пусковой шахты у основания ракеты «Космоса» (Z11): рама, прутья, ржавый замок сорван
  { const [gx, gz] = PIT_GRATE; k.box('concrete', W(gx), 0.06, gz, 1.8, 0.12, 1.8); k.box('dark', W(gx), 0.125, gz, 1.4, 0.01, 1.4); for (let i = -3; i <= 3; i++) k.box('rust', W(gx + i * 0.19), 0.15, gz, 0.05, 0.05, 1.4); k.box('rust', W(gx + 0.75), 0.2, gz - 0.35, 0.08, 0.12, 0.08); }
  // «Молот» мастера Ладыги, чемпион Ямы (Z06) — RingFight.tsx: он выезжает на бой
  // труба коллектора на краю Котлована (выход канализации)
  k.cyl('concrete', W(P.pipe[0]), 1.6, P.pipe[1], 1.8, 7, 1.8, 18, [Math.PI / 2, 0, 0], true); k.cyl('black', W(P.pipe[0]), 1.6, P.pipe[1] - 3.4, 1.6, 0.05, 1.6, 18, [Math.PI / 2, 0, 0]);
  // клиника Ады, часовня, штаб Гвоздя (#185) и верхняя станция «Выставка» с перроном, лестницей и поездом «Стрела» (#184) — SlumOverhaul.tsx
  for (const x of RAIL_PILLARS) k.box('concrete', W(x), P.rail.h / 2, P.rail.z, 2.2, P.rail.h, 2.2, 0, 3);
  // фургоны караванщиков — SlumOverhaul.tsx makeCaravans (#079)
  // дым и свет: бочки-жаровни вдоль улицы
  for (const x of FIRE_BARRELS) { k.cyl('rust', W(x), 0.5, FIRE_Z, 0.45, 1, 0.45, 12); k.cyl('goldN', W(x), 1.02, FIRE_Z, 0.38, 0.05, 0.38, 10); }
}

// ——— то, что движется: шар Шпиля (трамвай убран, #145) (колесо, карусель и фонтаны — PlateauPark.tsx) ———
function Movers() {
  const orb = useRef<THREE.Group>(null!);
  const M = MT();
  const clock = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#f3e9c8'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = '#2a2a2a'; g.lineWidth = 6;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116); g.stroke(); }
    const hand = (a: number, l: number, w: number) => { g.lineWidth = w; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); };
    const [hh, mm] = ZAVTRA.frozenClock.split(':').map(Number); hand((hh % 12 + mm / 60) / 12 * Math.PI * 2, 64, 10); hand(mm / 60 * Math.PI * 2, 96, 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, []);
  useFrame(({ clock: c }) => {
    const t = c.elapsedTime, dark = net.legends.flags.opening_outcome === 'blackout' || net.legends.flags.m11_sun === 'dark';   // аттракционы встали
    if (!dark) { orb.current.rotation.y = t * 0.3; }
  });
  const S = P.spire, top = S.h + S.towerH;
  return (
    <>
      {/* шар Шпиля с часами 09:47 и неоновое кольцо */}
      <group ref={orb} position={[W(S.x), top + 6 * S.s, S.z]} scale={S.s}>
        <mesh material={M.gold}><sphereGeometry args={[6, 32, 20]} /></mesh>
        <mesh rotation-x={Math.PI / 2}><torusGeometry args={[9, 0.35, 8, 64]} /><primitive object={M.cyan} attach="material" /></mesh>
      </group>
      <mesh position={[W(S.x), top + 6 * S.s, S.z + 6.05 * S.s]}><circleGeometry args={[4.2 * S.s, 32]} /><meshStandardMaterial map={clock} emissive="#ffe9b0" emissiveMap={clock} emissiveIntensity={0.5} /></mesh>
      <pointLight position={[W(S.x), top + 6 * S.s, S.z + 10 * S.s]} color="#ffd98a" intensity={60} distance={60} decay={1.6} />
    </>
  );
}

function Signs() {
  const S = P.spire, C = P.cosmos, A = P.aurora, I = P.izobilie, Au = P.automatics, z = P.wall.z1;
  return (
    <>
      <Sign text="ЗАВТРА НАСТУПИЛО!" sub="ВЫСТАВКА «ПРОГРЕСС-2077» · ВХОД ПО БИЛЕТАМ" pos={[W(0), 26.2, z + 1.88]} w={29} color={PAL.vaultYellow} bg={PAL.navy} />
      <Sign text="ЗАВТРА НАСТУПИЛО!" sub="ВЫ — В БУДУЩЕМ, ТОВАРИЩИ" pos={[W(0), 26.2, z - 1.88]} rot={Math.PI} w={29} color={PAL.vaultYellow} bg={PAL.navy} />
      <Sign text="ПРАВИЛА ПОСЕЩЕНИЯ" sub="1. Оружие — в камеру хранения · 2. Не драться · 5. Закрыто с 23:00" pos={[W(-8), 3.4, z + 6]} w={7} color="#38e8ff" bg="#0d1520" />
      <Sign text="КАССА" sub="Суточный билет: 100 крышек / 25 жетонов" pos={[W(ARCH_KASSY[0][0]), KASSA.h + 0.95, ARCH_KASSY[0][1] + KASSA.d / 2 + 0.36]} w={5} />
      <Sign text="КАССА" sub="Почётный посетитель — 2 000 крышек" pos={[W(ARCH_KASSY[1][0]), KASSA.h + 0.95, ARCH_KASSY[1][1] + KASSA.d / 2 + 0.36]} w={5} />
      <Sign text="СПРАВОЧНОЕ БЮРО" sub="экскурсии по Выставке · бесплатно" pos={[W(ARCH_BOOTHS[0][0]), 4.25, ARCH_BOOTHS[0][1] + 2.43]} w={5.4} color="#9affd8" bg="#0d1a18" />
      <Sign text="СБЕРКАССА" sub="жетон — 4 крышки · обмен без комиссии" pos={[W(ARCH_BOOTHS[1][0]), 4.25, ARCH_BOOTHS[1][1] + 2.43]} w={5.4} />
      <Sign text="КОСМОС" sub="КАЗИНО · РУЛЕТКА · ОЧКО · КОСТИ" pos={[W(C.x), C.h + 3.4 * C.s, C.z + C.d / 2 + 0.6 * C.s]} w={24 * C.s} color="#ff6fb8" bg="#1a0d18" />
      <Sign text="ШПИЛЬ ПРОГРЕССА" sub="ДИРЕКЦИЯ ВЫСТАВКИ · ЛИФТ НА 60 ЭТАЖЕЙ" pos={[W(S.x), 7.65, 29.34]} w={9.6} color="#ffe38a" bg="#141a26" />
      <Sign text="АВРОРА" sub="ТЕАТР · СЕГОДНЯ: «ЗАВТРА — ЭТО МЫ»" pos={[W(A.x), A.h + 1.2 * A.s, A.z + A.d / 2 + 0.8 * A.s]} w={18 * A.s} color="#ffd0e0" bg="#2a1420" />
      <Sign text="ИЗОБИЛИЕ" sub="ГАСТРОНОМ · УНИВЕРМАГ ДОСТАТКА · ОТКРЫТО" pos={[W(I.x), 5.05, I.z + I.d / 2 + 0.55]} w={15 * I.s} color={PAL.vaultYellow} bg={PAL.navy} />
      <Sign text="ИГРОВЫЕ АВТОМАТЫ" sub="«СПУТНИК» · «ЭЛЕКТРОИППОДРОМ»" pos={[W(Au.x), 5.18, Au.z - Au.d / 2 - 0.25]} rot={Math.PI} w={20 * Au.s} color="#ffe38a" bg="#141a26" />
      <Sign text="АВТОМАТЫ" sub="вход с Проспекта · жетоны в Сберкассе" pos={[W(Au.x + Au.w / 2 + 0.15 * Au.s), 5.1 * Au.s, Au.z]} rot={Math.PI / 2} w={9 * Au.s} color={PAL.vaultYellow} bg={PAL.rustDark} />
      <Sign text="ПАРК ЧУДЕС" sub="КАРУСЕЛЬ · ЭЛЕКТРОДРОМ · ТИР" pos={[W(PARK_SIGN[0]), 4.2, PARK_SIGN[1]]} rot={Math.PI} w={6} color="#38e8ff" bg="#0d1520" />
      {PROSPECT_SHOPS.map(sh => <Sign key={sh.name} text={sh.name} sub={sh.sub} pos={[W(sh.x), 4.95, sh.z + sh.d / 2 + 0.12]} w={sh.w - 3} color={sh.color === 'pink' ? PAL.neonRed : PAL.neonTeal} bg={PAL.rustDark} />)}
      <Sign text="КВАРТАЛ БУДУЩЕГО" sub="образцовые дома для образцовых семей" pos={[W(KVARTAL_SIGN[0]), 4.2, KVARTAL_SIGN[1]]} w={8} />
      <Sign text="ЗДОРОВЬЕ" sub="поликлиника · радоновые ванны" pos={[W(P.health.x), P.health.h + 1.36, P.health.z + P.health.d / 2 - 0.3]} w={12} color="#9dff8a" bg="#10200c" />
      <Sign text="СТАНЦИЯ «ВЫСТАВКА»" sub="монорельс «Стрела»" pos={[W(-113), 5.6, 151.75]} rot={Math.PI} w={12} color="#38e8ff" bg="#0d1520" />
      <Sign text="СТО ГРАММ" sub="бар · слухи · сто грамм и огурец" pos={[W(P.bar.x), P.bar.h + 0.8, P.bar.z - P.bar.d / 2 - 0.6]} rot={Math.PI} w={7} color="#ffb347" bg="#1a0f06" />
      <Sign text="ТОЛКУЧКА" sub="меняем всё на всё" pos={[W(TOLK_SIGN[0]), 4.2, TOLK_SIGN[1]]} rot={Math.PI} w={8} color="#ffb347" bg="#1a0f06" />
      {/* вывеска Ямы — на входной арке в SlumOverhaul.tsx (#187) */}
      <Sign text="«МОЛОТ»" sub="чемпион Ямы три года · Кубок Ладыги" pos={[W(P.yama.x + 2.5), 2.3, P.yama.z - P.yama.s / 2 + 0.45]} w={3.6} color="#ff6a4a" bg="#1a0806" />
    </>
  );
}

/** Невидимые коробки для луча камеры: за павильоном камера не проваливается внутрь */
function Colliders() {
  const m = useMemo(() => {
    const gs = [...PLATEAU_BOXES, ...SLUM_BOXES].filter(b => b.kind !== 'bound' && b.kind !== 'water' && b.kind !== 'fence' && b.h > 2.5).map(b => { const y = b.y ?? 0, g = new THREE.BoxGeometry(b.w, b.h - y, b.d); g.translate(b.x, (b.h + y) / 2, b.z); return g; });
    return new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ visible: false }));
  }, []);
  return <primitive object={m} />;
}

// ——— толпа ———
interface Walker { loop: number; off: number; sp: number; lat: number; inside: boolean; look: Look; color: THREE.Color }
const LOOPS = CROWD_LOOPS.map(l => { const pts = l.pts, seg: number[] = []; let len = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; seg.push(Math.hypot(b[0] - a[0], b[1] - a[1])); len += seg[i]; } return { ...l, seg, len }; });
const WALKERS: Walker[] = (() => { const r = rnd(2077), out: Walker[] = []; LOOPS.forEach((l, li) => { for (let i = 0; i < l.n; i++) { const look = l.inside ? cityLook(out.length) : wastelandLook(out.length); out.push({ loop: li, off: (i + r() * 0.8) / l.n, sp: (0.9 + r() * 0.6) * (r() < 0.5 ? 1 : -1), lat: (r() - 0.5) * 3.2, inside: l.inside, look, color: new THREE.Color(look.suit) }); } }); return out; })();
/** Где прохожий в момент t (местные координаты): позиция и направление */
function walkerAt(w: Walker, t: number, out: { x: number; z: number; yaw: number }) {
  const l = LOOPS[w.loop]; let s = ((w.off * l.len + w.sp * t) % l.len + l.len) % l.len, i = 0;
  while (s > l.seg[i] && i < l.seg.length - 1) s -= l.seg[i++];
  const a = l.pts[i], b = l.pts[(i + 1) % l.pts.length], f = s / Math.max(0.01, l.seg[i]), dx = (b[0] - a[0]) / l.seg[i], dz = (b[1] - a[1]) / l.seg[i];
  out.x = a[0] + (b[0] - a[0]) * f - dz * w.lat; out.z = a[1] + (b[1] - a[1]) * f + dx * w.lat; out.yaw = Math.atan2(dx * Math.sign(w.sp), dz * Math.sign(w.sp));
}
/** Секунды толпы по часам долины (без перехода через полночь), одни на всех */
export const crowdTime = () => { const c = net.clock; return (c.day * DAY_MINUTES + c.t + (c.at ? (performance.now() - c.at) / 1000 * c.rate : 0)) / clockRateFor(); };
/** Ближние прохожие — настоящие персонажи (SLOTS), силуэты — только дальше SIL м: столбик-человек в пяти шагах был на снимке 19.12 (STYLE §12) */
const NEAR = 50, SLOTS = 16, SIL = 30;
const crowd = { x: new Float32Array(WALKERS.length), z: new Float32Array(WALKERS.length), yaw: new Float32Array(WALKERS.length), on: new Uint8Array(WALKERS.length), slot: new Int16Array(SLOTS).fill(-1) };
/** Силуэт прохожего вдали: ноги, корпус, голова — низкополигонный, цвет одежды — на экземпляр */
function silhouette() {
  const parts = [new THREE.CylinderGeometry(0.09, 0.08, 0.85, 6).translate(-0.1, 0.43, 0), new THREE.CylinderGeometry(0.09, 0.08, 0.85, 6).translate(0.1, 0.43, 0),
    new THREE.CylinderGeometry(0.2, 0.16, 0.65, 8).translate(0, 1.18, 0), new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.64, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5).translate(-0.25, 1.15, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5).translate(0.25, 1.15, 0)];
  return mergeGeometries(parts.map(g => g.toNonIndexed()));
}
function Crowd() {
  const im = useMemo(() => { const m = new THREE.InstancedMesh(silhouette(), new THREE.MeshStandardMaterial({ roughness: 0.9 }), WALKERS.length); WALKERS.forEach((w, i) => m.setColorAt(i, w.color)); m.castShadow = false; m.raycast = noRay; m.frustumCulled = false; m.userData.passable = true; return m; }, []);   // толпа — люди, а не стены: проверка мира её не считает
  const tmp = useMemo(() => ({ o: { x: 0, z: 0, yaw: 0 }, m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), e: new THREE.Euler() }), []);
  const next = useRef(0), walk = useRef(-1e6);
  useFrame(({ clock }, dt) => {
    // шаг толпы — по часам долины: у обоих игроков прохожий в одном месте. Мелкое расхождение догоняем шагом чуть быстрее, скачок часов (привал) — сразу
    const goal = crowdTime(); walk.current += dt; const off = goal - walk.current; const even = Math.abs(net.clock.rate - clockRateFor()) < 0.01;   // часы стоят или бегут (привал) — толпа идёт своим шагом
    if (walk.current < dt || (even && Math.abs(off) > 4)) walk.current = goal; else if (even) walk.current += Math.max(-0.2 * dt, Math.min(0.2 * dt, off));
    const t = walk.current, night = isBetween(net.worldTimeNow(), '23:00', '07:00'), mx = net.me.x - X0, mz = net.me.z;
    let n = 0;
    WALKERS.forEach((w, i) => {
      walkerAt(w, t, tmp.o); const on = !(night && w.inside); crowd.x[i] = tmp.o.x; crowd.z[i] = tmp.o.z; crowd.yaw[i] = tmp.o.yaw; crowd.on[i] = on ? 1 : 0;
      if (!on || crowd.slot.includes(i) || (tmp.o.x - mx) ** 2 + (tmp.o.z - mz) ** 2 < SIL * SIL) return;
      tmp.p.set(W(tmp.o.x), Math.abs(Math.sin(t * 6 + i)) * 0.05, tmp.o.z); tmp.q.setFromEuler(tmp.e.set(0, tmp.o.yaw, 0)); tmp.s.setScalar(0.95 + (i % 7) * 0.02);
      im.setMatrixAt(n, tmp.m.compose(tmp.p, tmp.q, tmp.s)); im.setColorAt(n, w.color); n++;
    });
    im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    // раз в 0,3 с: ближайшие прохожие получают настоящих персонажей (кто ушёл дальше — отдаёт место)
    if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.3;
    const d2 = (i: number) => (crowd.x[i] - mx) ** 2 + (crowd.z[i] - mz) ** 2;
    for (let s = 0; s < SLOTS; s++) { const i = crowd.slot[s]; if (i >= 0 && (!crowd.on[i] || d2(i) > (NEAR + 6) ** 2)) crowd.slot[s] = -1; }
    const want = WALKERS.map((_, i) => i).filter(i => crowd.on[i] && !crowd.slot.includes(i) && d2(i) < NEAR * NEAR).sort((a, b) => d2(a) - d2(b));
    for (let s = 0; s < SLOTS && want.length; s++) if (crowd.slot[s] < 0) crowd.slot[s] = want.shift()!;
  });
  return <primitive object={im} />;
}
const EXTRA = { in: { bracelet: false, weapon: false, outfit: 'city' as const }, out: { bracelet: false, weapon: false, outfit: 'work' as const } };   // не комбинезоны Убежища
/** Один из ближних прохожих — настоящий персонаж; кого он изображает, решает Crowd */
function Passer({ slot }: { slot: number }) {
  const [who, setWho] = useState(-1), w = WALKERS[who];   // облик — у прохожего, а не у места: раньше один и тот же человек менял лицо
  const ch = useCharacter(w?.look, 'walk', w?.inside ? EXTRA.in : EXTRA.out);
  const g = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    const i = crowd.slot[slot]; if (i >= 0 && i !== who) setWho(i);
    if (!ch || !g.current) return; g.current.visible = i >= 0 && i === who; if (i < 0) return;
    g.current.position.set(W(crowd.x[i]), 0, crowd.z[i]); ch.root.rotation.y = crowd.yaw[i];
    if (ch.anim !== 'walk') ch.play('walk', { fade: 0.2 }); ch.update(dt);
  });
  return <group ref={g} visible={false}>{ch && <primitive object={ch.root} />}</group>;
}

// ——— роботы Выставки: детализированные ретро-постовые ПС-4 у Арки (#189, #082) ———
function Robots() {
  const M = MT(), heads = useRef<THREE.Group[]>([]), rArms = useRef<THREE.Group[]>([]), beacons = useRef<THREE.Mesh[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ROBOT_POSTS.forEach(([x, z, face], i) => {
      const h = heads.current[i], ra = rArms.current[i], b = beacons.current[i];
      if (h) {
        const dx = net.me.x - W(x), dz = net.me.z - z;
        const near = Math.hypot(dx, dz) < 10;
        const rel = Math.atan2(dx, dz) - face;
        const guard = i === 1 && flagOn('z12_heard') && !flagOn('z12_last') && !flagOn('z12_done');   // этот сторожит шкаф датчика (Z12): взгляд — с сервера
        const want = guard ? (flagOn('z12_eye') ? Math.atan2(COUNT_BOX[0] - x, COUNT_BOX[1] - z) - face : 0.6) : near ? Math.max(-1.05, Math.min(1.05, Math.atan2(Math.sin(rel), Math.cos(rel)))) : Math.sin(t * 0.55 + i * 2) * 0.75;
        h.rotation.y += (want - h.rotation.y) * 0.07;
      }
      if (ra) ra.rotation.x = -0.35 + Math.sin(t * 1.6 + i * 1.4) * 0.22;
      if (b) b.rotation.y = t * 4.5 + i;
    });
  });
  const post = (x: number, z: number, i: number, face: number) => (
    <group key={i} position={[W(x), 0, z]} rotation-y={face}>
      {/* стабилизированная трёхопорная ходовая база с роликами, резиновым бампером и амортизаторами (не конус!) */}
      <mesh position-y={0.09} material={M.dark} castShadow><cylinderGeometry args={[0.52, 0.56, 0.14, 18]} /></mesh>
      <mesh position-y={0.18} material={M.gold}><cylinderGeometry args={[0.53, 0.53, 0.04, 18]} /></mesh>
      <mesh position-y={0.3} material={M.blue} castShadow><cylinderGeometry args={[0.42, 0.5, 0.22, 16]} /></mesh>
      {[0, 1, 2].map(k => { const a = k * Math.PI * 2 / 3 + Math.PI / 6; return (
        <group key={k} position={[Math.cos(a) * 0.44, 0, Math.sin(a) * 0.44]} rotation-y={-a}>
          <mesh position={[0, 0.06, 0]} rotation-z={Math.PI / 2} material={M.black}><cylinderGeometry args={[0.07, 0.07, 0.12, 10]} /></mesh>
          <mesh position={[0, 0.06, 0]} rotation-z={Math.PI / 2} material={M.steel}><cylinderGeometry args={[0.035, 0.035, 0.13, 8]} /></mesh>
          <mesh position={[-0.1, 0.62, 0]} rotation-z={0.22} material={M.steel} castShadow><cylinderGeometry args={[0.04, 0.05, 0.72, 8]} /></mesh>
        </group>
      ); })}
      {/* телескопическая стойка с гофрой и кабелями */}
      <mesh position-y={0.78} material={M.steel} castShadow><cylinderGeometry args={[0.2, 0.26, 0.82, 14]} /></mesh>
      {[0.55, 0.72, 0.89, 1.04].map(y => <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={M.dark}><torusGeometry args={[0.22, 0.022, 6, 16]} /></mesh>)}
      {/* фигурный корпус-будка регулировщика в эмали с рельефными панелями, динамиком и гербом */}
      <mesh position-y={1.2} material={M.gold}><cylinderGeometry args={[0.38, 0.3, 0.14, 16]} /></mesh>
      <mesh position-y={1.68} material={M.blue} castShadow><cylinderGeometry args={[0.44, 0.36, 0.86, 12]} /></mesh>
      <mesh position-y={1.32} material={M.dark}><cylinderGeometry args={[0.385, 0.375, 0.09, 16]} /></mesh>
      <mesh position={[0, 1.32, 0.37]} material={M.gold}><boxGeometry args={[0.18, 0.11, 0.04]} /></mesh>
      {/* нагрудная панель с хромированной решёткой громкоговорителя, звездой и фонарём */}
      <mesh position={[0, 1.72, 0.36]} material={M.cream}><boxGeometry args={[0.44, 0.56, 0.1]} /></mesh>
      <mesh position={[0, 1.72, 0.415]} material={M.dark}><boxGeometry args={[0.36, 0.46, 0.02]} /></mesh>
      {[-0.08, 0, 0.08].map(dy => <mesh key={dy} position={[0, 1.62 + dy, 0.43]} material={M.steel}><boxGeometry args={[0.28, 0.024, 0.02]} /></mesh>)}
      <mesh position={[0, 1.88, 0.43]} rotation-x={Math.PI / 2} material={M.gold}><cylinderGeometry args={[0.09, 0.09, 0.03, 5]} /></mesh>
      <mesh position={[0.16, 1.88, 0.43]} material={M.cyan}><sphereGeometry args={[0.035, 8, 6]} /></mesh>
      <mesh position={[-0.16, 1.88, 0.43]} material={M.goldN}><sphereGeometry args={[0.035, 8, 6]} /></mesh>
      {/* плечевой пояс и сочленённые руки на шарнирах с заклёпками; в правой — полосатый жезл регулировщика */}
      <mesh position-y={2.12} material={M.steel} castShadow><boxGeometry args={[0.96, 0.14, 0.46]} /></mesh>
      {[-1, 1].map(s => (
        <group key={s} position={[s * 0.52, 2.06, 0]} ref={el => { if (s > 0 && el) rArms.current[i] = el; }}>
          <mesh position={[0, 0.08, 0]} material={M.blue} castShadow><sphereGeometry args={[0.16, 12, 8]} /></mesh>
          <mesh position={[0, 0.17, 0]} material={M.gold}><boxGeometry args={[0.18, 0.03, 0.12]} /></mesh>
          <mesh position={[0, -0.02, 0]} material={M.dark}><sphereGeometry args={[0.11, 10, 8]} /></mesh>
          <mesh position={[s * 0.04, -0.22, 0.04]} rotation-x={-0.18} material={M.steel} castShadow><cylinderGeometry args={[0.065, 0.075, 0.36, 10]} /></mesh>
          <mesh position={[s * 0.06, -0.4, 0.09]} material={M.dark}><sphereGeometry args={[0.08, 10, 8]} /></mesh>
          <mesh position={[s * 0.06, -0.58, 0.2]} rotation-x={-0.55} material={M.cream} castShadow><cylinderGeometry args={[0.055, 0.065, 0.34, 10]} /></mesh>
          {/* кисть-манипулятор */}
          <mesh position={[s * 0.06, -0.72, 0.32]} material={M.dark}><boxGeometry args={[0.11, 0.09, 0.12]} /></mesh>
          {[-0.03, 0.03].map(fx => <mesh key={fx} position={[s * 0.06 + fx, -0.76, 0.39]} material={M.steel}><boxGeometry args={[0.024, 0.04, 0.07]} /></mesh>)}
          {/* полосатый жезл регулировщика в правой руке */}
          {s > 0 && (
            <group position={[0.06, -0.7, 0.55]} rotation-x={Math.PI / 2 - 0.35}>
              <mesh position-y={-0.14} material={M.dark}><cylinderGeometry args={[0.024, 0.024, 0.18, 8]} /></mesh>
              {[0, 1, 2, 3, 4].map(st => <mesh key={st} position-y={-0.01 + st * 0.08} material={st % 2 ? M.cream : M.dark}><cylinderGeometry args={[0.028, 0.028, 0.078, 8]} /></mesh>)}
              <mesh position-y={0.39} material={M.redN}><sphereGeometry args={[0.036, 8, 6]} /></mesh>
            </group>
          )}
        </group>
      ))}
      {/* гофрированная шея и купольная голова-шлем с фуражкой, визором и маячком */}
      <mesh position-y={2.26} material={M.dark}><cylinderGeometry args={[0.14, 0.17, 0.16, 12]} /></mesh>
      <group position-y={2.58} ref={el => { if (el) heads.current[i] = el; }}>
        <mesh material={M.steel} castShadow><sphereGeometry args={[0.29, 18, 12]} /></mesh>
        <mesh position={[0, -0.1, 0]} material={M.dark}><cylinderGeometry args={[0.27, 0.24, 0.12, 16]} /></mesh>
        {/* панорамный тёмный визор со светящейся бирюзовой полосой сканера */}
        <mesh position={[0, 0.01, 0.21]} material={M.dark}><boxGeometry args={[0.38, 0.15, 0.14]} /></mesh>
        <mesh position={[0, 0.01, 0.285]} material={M.cyan}><boxGeometry args={[0.32, 0.055, 0.02]} /></mesh>
        <mesh position={[0, 0.01, 0.295]} material={M.goldN}><boxGeometry args={[0.08, 0.06, 0.015]} /></mesh>
        {/* ушные антенны-локаторы */}
        {[-1, 1].map(s => (
          <group key={s} position={[s * 0.29, 0.02, 0]}>
            <mesh rotation-z={Math.PI / 2} material={M.gold}><cylinderGeometry args={[0.07, 0.07, 0.06, 10]} /></mesh>
            <mesh position={[s * 0.03, 0.18, 0]} material={M.steel}><cylinderGeometry args={[0.012, 0.015, 0.32, 6]} /></mesh>
            <mesh position={[s * 0.03, 0.35, 0]} material={M.gold}><sphereGeometry args={[0.028, 8, 6]} /></mesh>
          </group>
        ))}
        {/* фуражка постового с лаковым козырьком, золотой кокардой и проблесковым маячком */}
        <mesh position={[0, 0.21, 0]} material={M.blue} castShadow><cylinderGeometry args={[0.31, 0.26, 0.16, 16]} /></mesh>
        <mesh position={[0, 0.14, 0]} material={M.gold}><cylinderGeometry args={[0.275, 0.275, 0.04, 16]} /></mesh>
        <mesh position={[0, 0.12, 0.22]} rotation-x={0.28} material={M.dark}><cylinderGeometry args={[0.22, 0.24, 0.03, 14]} /></mesh>
        <mesh position={[0, 0.22, 0.28]} rotation-x={Math.PI / 2} material={M.gold}><cylinderGeometry args={[0.05, 0.05, 0.03, 5]} /></mesh>
        <group position={[0, 0.33, 0]} ref={el => { if (el) beacons.current[i] = el as unknown as THREE.Mesh; }}>
          <mesh material={M.dark}><cylinderGeometry args={[0.07, 0.08, 0.06, 10]} /></mesh>
          <mesh position-y={0.07} material={M.redN}><cylinderGeometry args={[0.055, 0.065, 0.09, 10]} /></mesh>
          <mesh position-y={0.12} material={M.gold}><sphereGeometry args={[0.045, 8, 6]} /></mesh>
        </group>
      </group>
    </group>
  );
  return (
    <>
      {ROBOT_POSTS.map(([x, z, face], i) => post(x, z, i, face))}
      {/* роботы-уборщики ездили по трамвайной колее сквозь людей (#163) — убраны вместе с рельсами */}
    </>
  );
}

// ——— готовые CC0-предметы: фонари, бочки, ящики, покрышки, отбойники ———
function Props() {
  const r = rnd(9);
  const lamps: InstP[] = [], tyres: InstP[] = [], crates: InstP[] = [], barriers: InstP[] = [], plants: InstP[] = [];
  for (const x of SLUM_LAMPS) lamps.push([W(x), SLUM_LAMP_Z, 0]); for (const x of SLUM_LAMPS_N) lamps.push([W(x), FIRE_Z, Math.PI]);
  for (let a = 0; a < Math.PI * 2; a += 0.35) tyres.push([W(P.yama.x + Math.cos(a) * (P.yama.s / 2 - 1.2)), P.yama.z + Math.sin(a) * (P.yama.s / 2 - 1.2), a]);
  for (const [x, z] of TOLK_STALLS) { crates.push([W(x - 1.5), z + 2.1, r() * 3]); if (r() < 0.6) crates.push([W(x + 1.6), z + 2.2, r() * 3]); }
  for (let i = 0; i < 7; i++) barriers.push([W(P.edge.x0 + 6 + i * 2.4), SERP_GATE_Z + 9.6, 0]);
  for (const z of ALLEY_PLANTS) plants.push([W(-ALLEY_PLANT_X), z, 0, 1.6], [W(ALLEY_PLANT_X), z, 0, 1.6]);
  // модели Poly Haven в городе (19.12.2026): скамьи, урны, столики кафе, кусты и цветы дворов, ящики с цветами под окнами, шезлонги
  const cans: InstP[] = STREET_CANS.map(([x, z]) => [W(x), z, r() * 6.28]);   // урна без крышки рядом: крышка на земле — для пустоши, здесь урны чистят
  const cafe: InstP[] = CAFE_TABLES.map(([x, z], i) => [W(x), z, i * 1.3]);
  const lounges: InstP[] = YARD_LOUNGE.map(([x, z, a]) => [W(x), z, a]);
  const bushes: InstP[] = [], flowers: InstP[] = [], planters: InstP[] = [];
  FUTURE_HOUSES.forEach(([x, z], i) => { const kind = HOUSE_KIND(i), fz = z + P.houses.d / 2, dx = x - 3;
    for (let bx = x - P.houses.w / 2 + 0.6; bx <= x + P.houses.w / 2 - 0.5; bx += 1.35) if (Math.abs(bx - dx) > 1.4) bushes.push([W(bx), fz + 0.6, r() * 6.28, 0.62 + r() * 0.12]);
    flowers.push([W(x + 0.8), fz + 2.7, r() * 6.28, 1.3], [W(x + 2.4), fz + 3.4, r() * 6.28, 1.2], [W(x - P.houses.w / 2 + 0.6), fz + 3.5, r() * 6.28, 1.2]);
    if (kind < 2) for (const [ox, ww, , y0] of houseWindows(kind)) for (let j = 0; j < Math.max(1, Math.floor(ww / 1.4)); j++) { const px = W(x + ox - ww / 2 + ww * (j + 0.5) / Math.max(1, Math.floor(ww / 1.4))); planters.push([px, fz + 0.27, 0, 1, y0 - 0.01]); flowers.push([px, fz + 0.27, r() * 6.28, 0.75, y0 + 0.3]); }   // в ящике — герань
  });
  for (const [x, s2] of PROSPECT_BEDS) for (const o of [-0.7, 0.7]) flowers.push([W(x + o), Pr.z + s2 * Pr.beds, r() * 6.28, 1.15, 0.6]);
  // цветники партеров аллеи — овальные клумбы с вазой: PlateauPark.tsx Beds (#136); здесь — кольцо у карусели
  for (let a = 0; a < Math.PI * 2; a += 0.34) flowers.push([W(P.carousel[0] + Math.cos(a) * 8), P.carousel[1] + Math.sin(a) * 8, r() * 6.28, 1.7]);
  return <>
    <Inst name="metal_trash_can" list={cans} /><Inst name="outdoor_table_chair_set_01" list={cafe} />
    <Inst name="mid_century_lounge_chair" list={lounges} /><Inst name="shrub_02" list={bushes} /><Inst name="flower_gazania" list={flowers} shadow={false} /><Inst name="planter_box_01" list={planters} />
    <Inst name="street_lamp_01" list={lamps} /><Inst name="old_tyre" list={tyres} />
    <Inst name="wooden_military_crate" list={crates} /><Inst name="concrete_road_barrier" list={barriers} /><Inst name="potted_plant_02" list={plants} />
  </>;
}

/** Свет Выставки: неон Арки, фонари Проспекта, прожектора Ямы — в бюджет ламп попадут ближайшие */
function Lights() {
  const front = (p: { x: number; z: number; d: number }, y: number): [number, number, number] => [p.x, y, p.z + p.d / 2 + 6];
  const L: [number, number, number, string, number][] = [[0, 12, P.wall.z1 + 6, '#ffd98a', 40], [0, 10, P.wall.z1 - 10, '#9ff0ff', 26], [...front(P.cosmos, 6), '#ff6fb8', 30], [...front(P.spire, 8), '#ffe38a', 30], [...front(P.aurora, 6), '#ffd0e0', 22],
    [P.automatics.x, 5, P.automatics.z - P.automatics.d / 2 - 6, '#ffe38a', 22], [P.druzhba[0], 6, P.druzhba[1], '#cfeeff', 22], [P.carousel[0], 5, P.carousel[1], PAL.lampWarm, 18], [P.yama.x, 9, P.yama.z, '#ffe8c4', 30], [P.bar.x, 4, P.bar.z - P.bar.d / 2 - 4, '#ffb347', 16], [P.tolkuchka.x, 4, P.tolkuchka.z, '#ffb347', 16], [P.station.x, 6, P.station.z - P.station.d / 2 - 8, '#9ff0ff', 18], [P.edge.x0 + 18, 4, SERP_GATE_Z, '#ffb347', 14]];
  return <>{L.map(([x, y, z, c, k], i) => <pointLight key={i} position={[W(x), y, z]} color={c} intensity={k} distance={30} decay={1.6} />)}</>;
}

/** Весь город. Монтируется, когда герой подходит к восточному краю долины (≥ 820 м) — дальше остаётся */
export function Plateau() {
  const [ready, setReady] = useState(false);
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { if (!ready && net.me.x > 820) setReady(true); if (g.current) g.current.visible = inPlateau(net.me.x); });
  const ground = useMemo(() => makeGround, []), dense = useMemo(() => makeDense, []), green = useMemo(() => makeGreen, []), wall = useMemo(() => makeWall, []), pros = useMemo(() => makeProspect, []), pav = useMemo(() => makePavilions, []), slum = useMemo(() => makeSlum, []);
  if (!ready) return <group ref={g} />;
  return (
    <group ref={g} name="plateau">
      <Built make={ground} /><Built make={green} /><Built make={dense} /><Built make={wall} /><Built make={pros} /><Built make={pav} /><Built make={slum} />
      <Movers /><RingFight /><OpeningScene /><EntryScene /><UprisingScene /><CapersScene /><PlateauPark /><Prospekt /><Signs /><Colliders /><Crowd /><Robots /><Props /><Lights /><PlateauLife /><SlumStreet /><SlumOverhaul /><ExpoTop /><PlateauNpcs />
      {Array.from({ length: SLOTS }, (_, i) => <Passer key={i} slot={i} />)}
    </group>
  );
}
/** Долина (Surface) не рисуется, пока герой на плато: они в полутора километрах и друг друга не видят */
export function OffPlateau({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { if (g.current) g.current.visible = !inPlateau(net.me.x); });
  return <group ref={g}>{children}</group>;
}
