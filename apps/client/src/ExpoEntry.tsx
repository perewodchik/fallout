// Район «ВЪЕЗД» (docs/locations/progress-audit/vezd.md): Выставочное шоссе к Арке, стоянка пеших у обочины, КПП «Серпантин»
// с навесом досмотра, шлагбаумом и распашными воротами (открываются в сцене Серпантина — net.serp), станция «Выставка»:
// лестница, платформа, турникет эстакады и тропа по балке. Раскладка и столкновения — packages/shared/src/legends/expoEntry.ts.
// Арку, обрыв, Серпантин и панораму рисует ZavtraCity.tsx.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EXPO_KPP as KPP } from '../../../packages/shared/src/legends/expo.ts';
import { serpGateOpen } from '../../../packages/shared/src/legends/serpentine.ts';
import { KPP_APRON, KPP_CANOPY, KPP_STOP_X, KPP_BUMP_X, KPP_NEST, KPP_LIGHT, KPP_PATROL, KPP_SEIZED, KPP_BOARD, EXPO_CAMP as C, EXPO_STATION as ST, STATION_STAIR as SS, STATION_LANDING as SL,
  STATION_BENCHES, RAIL_TURN, EXPO_LAMPS, EXPO_BOARDS } from '../../../packages/shared/src/legends/expoEntry.ts';
import { levelAt } from '@db/shared';
import { Fire, type Hearth } from './Fire';
import { net } from './net';
import { Sign } from './Surface';
import { Built, MT, clothGeo, bundleGeo, noRay, type Kit } from './PlateauKit';
import { SKY } from './Sky';
import { ZAVTRA_GATE as G } from '../../../packages/shared/src/legends/zavtra.ts';
import { CarShell } from './cars';
import { PAL } from './style/palette';

const W = -Math.PI / 2;
/** Брусок между двумя точками (тросы, перила, распорки) */
const bar = (k: Kit, m: Parameters<Kit['box']>[0], a: [number, number, number], b: [number, number, number], t: number) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  k.add(m, new THREE.BoxGeometry(t, t, len), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, [-Math.asin(dy / len), Math.atan2(dx, dz), 0]);
};

// ——— КПП: асфальт, разметка, навес досмотра, будка, гнездо, прожектор, изъятое, щит ———
function makeKpp(k: Kit) {
  // асфальт вместо светлой плитки (#109): площадка и проезд сквозь Арку, бордюр по краю, латки темнее полотна
  for (const [x0, x1, z0, z1] of KPP_APRON) k.box('road', (x0 + x1) / 2, -0.03, (z0 + z1) / 2, x1 - x0, 0.12, z1 - z0);
  const [ax0, ax1, az0, az1] = KPP_APRON[0];
  for (const z of [az0, az1]) k.box('concrete', (ax0 + ax1) / 2, 0.06, z, ax1 - ax0, 0.18, 0.25);
  for (const [z0, z1] of [[az0, 346.6], [353.4, az1]]) k.box('concrete', ax0, 0.06, (z0 + z1) / 2, 0.25, 0.18, z1 - z0);
  for (const [x, z, w, d] of [[1433.2, 343.1, 2.2, 1.4], [1441.6, 357.6, 1.8, 1.1], [1435.8, 352.4, 1.2, 0.9]]) k.box('dark', x, 0.035, z, w, 0.01, d);   // латки
  // разметка: стоп-линия, ось с пунктиром, «зебра» для пеших у стоянки, «лежачий полицейский» в жёлто-чёрную полосу
  k.box('cream', KPP_STOP_X, 0.036, 350, 0.4, 0.01, 9.2);
  for (let x = ax0 + 0.6; x < KPP_STOP_X - 1.4; x += 2.4) k.box('cream', x + 0.6, 0.036, 350, 1.2, 0.01, 0.14);
  for (let z = 347.3; z < 353; z += 1) k.box('cream', 1431.6, 0.036, z, 1.8, 0.01, 0.5);
  for (let i = 0; i < 12; i++) k.box(i % 2 ? 'dark' : 'mustard', KPP_BUMP_X, 0.06, 346.85 + i * 0.53 + 0.265, 0.6, 0.07, 0.53);
  // навес досмотра: стойки, балки, профлист, жёлтая полоса по кромке, лампы под навесом
  const { x0, x1, z0, z1, h } = KPP_CANOPY;
  for (const x of [x0, x1]) for (const z of [z0, z1]) { k.box('dark', x, h / 2, z, 0.3, h, 0.3); k.box('concrete', x, 0.2, z, 0.55, 0.4, 0.55); }
  for (const x of [x0, x1]) k.box('dark', x, h - 0.15, (z0 + z1) / 2, 0.3, 0.3, z1 - z0 + 0.3);
  k.box('shutter', (x0 + x1) / 2, h + 0.08, (z0 + z1) / 2, x1 - x0 + 1.2, 0.14, z1 - z0 + 1.2);
  for (const x of [x0 - 0.62, x1 + 0.62]) k.box('mustard', x, h - 0.1, (z0 + z1) / 2, 0.06, 0.5, z1 - z0 + 1.2);
  for (const z of [z0 - 0.62, z1 + 0.62]) k.box('mustard', (x0 + x1) / 2, h - 0.1, z, x1 - x0 + 1.2, 0.5, 0.06);
  for (const z of [347.2, 350, 352.8]) { k.box('dark', (x0 + x1) / 2, h - 0.04, z, x1 - x0 - 0.8, 0.08, 0.22); k.box('lampN', (x0 + x1) / 2, h - 0.09, z, x1 - x0 - 1, 0.02, 0.14); }
  // будка сержанта: бетонный цоколь, крашеный лист, окошко на север к проезду, плоская крыша со свесом, дверь на запад
  const [hx, hz] = KPP.booth;
  k.box('concrete', hx, 0.15, hz, 2.5, 0.3, 2.3); k.box('stucCream', hx, 1.62, hz, 2.4, 2.6, 2.2);   // низ стены на 2 см выше цоколя: общая плоскость мерцала
  k.box('stucTeal', hx, 1.6, hz, 2.42, 0.9, 2.22); k.box('rust', hx, 0.45, hz, 2.43, 0.3, 2.23);
  k.box('dark', hx, 2.98, hz, 2.9, 0.16, 2.7); k.box('steel', hx, 3.08, hz, 2.6, 0.06, 2.4);
  k.box('glass', hx, 1.85, hz + 1.115, 1.5, 0.8, 0.04); for (const dx of [-0.77, 0, 0.77]) k.box('steel', hx + dx, 1.85, hz + 1.12, 0.06, 0.86, 0.07);
  k.box('dark', hx, 1.38, hz + 1.25, 1.6, 0.05, 0.3);   // полка под окошком: туда кладут пропуск
  k.box('glass', hx - 1.215, 1.85, hz - 0.5, 0.04, 0.6, 0.6);
  k.box('rust', hx - 1.22, 1.05, hz + 0.45, 0.05, 1.95, 0.85); k.box('gold', hx - 1.25, 1.0, hz + 0.15, 0.04, 0.04, 0.12);
  k.cyl('steel', hx + 0.7, 3.4, hz - 0.6, 0.05, 0.7, 0.05, 8); k.cyl('dark', hx + 0.7, 3.78, hz - 0.6, 0.14, 0.08, 0.14, 10);   // печная труба
  k.cyl('dark', hx - 0.8, 4.1, hz - 0.7, 0.015, 2.1, 0.015, 6);   // антенна рации
  // мешки с песком полукругом у будки, со стороны проезда
  for (let i = 0; i < 7; i++) { const a = -0.3 + i * 0.32, r = 2.0; for (let j = 0; j < 2; j++) k.box('sand', hx + 1.2 + Math.cos(a) * r * 0.5, 0.16 + j * 0.3, hz - 0.6 + Math.sin(a) * r * 0.3 - 1.2, 0.62, 0.28, 0.4, a + j * 0.2); }
  // тумба шлагбаума с противовесом и столб светофора (сама стрела — KppGates, качается)
  const bx = KPP.x - 0.35;
  k.box('dark', bx, 0.55, KPP.z0 + 0.35, 0.45, 1.1, 0.5); k.box('mustard', bx - 0.23, 0.75, KPP.z0 + 0.35, 0.02, 0.4, 0.4);
  k.box('dark', bx, 0.5, KPP.z1 - 0.3, 0.12, 1.0, 0.12); k.box('dark', bx, 0.98, KPP.z1 - 0.3, 0.3, 0.06, 0.12);   // рогатка у северного пилона
  k.cyl('dark', bx - 0.6, 1.3, KPP.z0 + 0.1, 0.06, 2.6, 0.07, 8); k.box('dark', bx - 0.6, 2.85, KPP.z0 + 0.1, 0.3, 0.8, 0.3);
  // пулемётное гнездо: кольцо мешков в два ряда с проходом к стене, пулемёт на треноге стволом в долину, ящик лент
  const [nx, nz] = KPP_NEST;
  for (let i = 0; i < 11; i++) { const a = Math.PI * 0.35 + i * Math.PI * 1.3 / 10; for (let j = 0; j < 2; j++) k.box('sand', nx + Math.cos(a) * 1.15, 0.17 + j * 0.31, nz + Math.sin(a) * 1.05, 0.66, 0.3, 0.42, -a + Math.PI / 2 + j * 0.25); }
  for (const a of [0, 2.1, 4.2]) bar(k, 'dark', [nx + Math.cos(a) * 0.35, 0.02, nz + Math.sin(a) * 0.35], [nx, 0.95, nz], 0.04);
  k.cyl('dark', nx - 0.45, 1.0, nz, 0.06, 1.1, 0.05, 8, [0, 0, Math.PI / 2]); k.box('dark', nx + 0.1, 1.0, nz, 0.4, 0.18, 0.14); k.box('rust', nx + 0.55, 0.2, nz + 0.4, 0.4, 0.26, 0.25);
  // вышка с прожектором: четыре ноги, распорки, площадка, бочонок прожектора смотрит на проезд
  const [lx, lz] = KPP_LIGHT, lh = 4.5;
  for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) k.box('dark', lx + dx, lh / 2, lz + dz, 0.08, lh, 0.08);
  for (const y of [1.4, 2.9]) for (const [a, b] of [[[-0.4, -0.4], [0.4, -0.4]], [[-0.4, 0.4], [0.4, 0.4]], [[-0.4, -0.4], [-0.4, 0.4]], [[0.4, -0.4], [0.4, 0.4]]] as [number[], number[]][]) bar(k, 'dark', [lx + a[0], y, lz + a[1]], [lx + b[0], y + 0.6, lz + b[1]], 0.04);
  k.box('planks', lx, lh + 0.05, lz, 1.1, 0.1, 1.1); k.cyl('dark', lx - 0.1, lh + 0.45, lz - 0.1, 0.32, 0.55, 0.32, 14, [0, 0, Math.PI / 2 + 0.3]); k.cyl('lampN', lx - 0.4, lh + 0.36, lz - 0.1, 0.27, 0.02, 0.27, 14, [0, 0, Math.PI / 2 + 0.3]);
  // изъятое у будки: ящики штабелем под брезентом, прислонённые стволы
  const [sx, sz] = KPP_SEIZED;
  k.box('planks', sx - 0.4, 0.3, sz, 0.8, 0.6, 1.0, 0.05); k.box('planks', sx + 0.45, 0.3, sz + 0.05, 0.8, 0.6, 0.9, -0.08); k.box('planks', sx, 0.85, sz, 0.75, 0.5, 0.8, 0.12);
  k.box('canvasG', sx - 0.1, 0.62, sz - 0.05, 1.8, 0.03, 1.15, 0.05);
  for (const dz of [-0.35, -0.1, 0.2]) bar(k, 'dark', [sx - 0.95, 0.02, sz + dz], [sx - 0.82, 1.05, sz + dz + 0.05], 0.05);
  // щит «РОЗЫСК» на двух столбах (надписи — в ExpoEntry)
  const [bdx, bdz] = KPP_BOARD;
  for (const s of [-1, 1]) k.box('planks', bdx + s * 0.9, 1.1, bdz, 0.12, 2.2, 0.12);
  k.box('planks', bdx, 1.45, bdz, 2.0, 1.2, 0.06);
  for (const x of [-0.74, -0.25, 0.25, 0.74]) k.box('rust', bdx + x, 1.79, bdz + 0.045, 0.03, 0.03, 0.03);   // гвозди; сами листки — Wanted
  // конусы на кромке проезда
  for (const [x, z] of [[1436.2, 346.3], [1436.2, 353.7], [1434.4, 346.6], [1434.4, 353.4]]) { k.cyl('red', x, 0.28, z, 0.17, 0.5, 0.02, 10); k.box('dark', x, 0.02, z, 0.38, 0.04, 0.38); }
}

// ——— стоянка пеших у обочины: палатки, костёр с котелком, тележка, бельё, плакат ———
function makeCamp(k: Kit) {
  const [fx, fz] = C.fire;
  for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; k.box('rock', fx + Math.cos(a) * 0.42, 0.08, fz + Math.sin(a) * 0.42, 0.2, 0.16, 0.16, a); }
  for (const a of [0.4, 1.6, 2.9]) k.cyl('planks', fx, 0.09, fz, 0.05, 0.6, 0.05, 6, [Math.PI / 2, a, 0]);
  k.box('redN', fx, 0.05, fz, 0.42, 0.03, 0.42);   // угли
  for (const a of [0.3, 2.4, 4.5]) bar(k, 'dark', [fx + Math.cos(a) * 0.55, 0, fz + Math.sin(a) * 0.55], [fx, 1.15, fz], 0.035);
  k.cyl('dark', fx, 0.72, fz, 0.17, 0.24, 0.15, 12); bar(k, 'dark', [fx, 1.15, fz], [fx, 0.86, fz], 0.012);   // котелок на крюке
  // сиденья у костра: ящики и бревно, на них сидят (высота 0,42)
  C.seats.forEach(([x, z], i) => i === 3 ? k.cyl('planks', x, 0.21, z, 0.21, 1.4, 0.21, 10, [0, Math.atan2(fx - x, fz - z) + Math.PI / 2, Math.PI / 2]) : k.box('planks', x, 0.21, z, 0.55, 0.42, 0.42, Math.atan2(fx - x, fz - z)));
  // палатки: двускатная из брезента, навес из профлиста с тряпкой, латаная палатка
  C.tents.forEach(([x, z, a], i) => {
    const sn = Math.sin(a), cs = Math.cos(a), at = (u: number, v: number): [number, number] => [x + cs * u + sn * v, z - sn * u + cs * v];
    if (i === 1) {   // навес-шалаш: лист профлиста на кольях и брезент сбоку
      k.add('iron', new THREE.BoxGeometry(2.3, 0.04, 2.2), x, 1.05, z, [0.42, a, 0]); for (const [u, v] of [[-1.05, -0.9], [1.05, -0.9]]) { const [px, pz] = at(u, v); k.cyl('planks', px, 0.75, pz, 0.04, 1.5, 0.04, 6); }
      const [qx, qz] = at(-1.1, 0.1), [mx, mz] = at(0.2, 0.3), [jx, jz] = at(-0.4, 0.6);
      k.add('canvasR', clothGeo(1.3, 2.1, 0.08, 2).rotateZ(Math.PI / 2), qx, 0.62, qz, [0, a, 0.1]);
      k.box('canvasG', mx, 0.03, mz, 1.6, 0.06, 1.2, a).box('planks', jx, 0.15, jz, 0.5, 0.3, 0.4, a);   // подстилка и ящик
      return;
    }
    const m = i ? 'canvasR' : 'canvasG';
    for (const s of [-1, 1]) { const [px, pz] = at(s * 0.55, 0); k.add(m, clothGeo(1.55, 2.2, s * -0.09, i).rotateZ(Math.PI / 2), px, 0.67, pz, [0, a, s * 0.62]); }   // скаты провисают внутрь
    { const g = new THREE.Shape(); g.moveTo(-0.94, 0.03); g.lineTo(0.94, 0.03); g.lineTo(0, 1.26); g.closePath(); const [px, pz] = at(0, 1.02); k.add(m, new THREE.ShapeGeometry(g), px, 0, pz, [0, a, 0]); }   // задняя стенка
    { const [px, pz] = at(0.12, 0); k.box(i ? 'canvasG' : 'canvasR', px, 0.03, pz, 1.1, 0.06, 1.8, a); const [qx, qz] = at(0.1, 0.62); k.add('cream', bundleGeo(0.2, i + 4), qx, 0.16, qz, [0, a, 0]); }   // подстилка и узел под голову
    const [ex, ez] = at(0, -1.1), [bx2, bz2] = at(0, 1.1); bar(k, 'planks', [ex, 1.3, ez], [bx2, 1.3, bz2], 0.05);
    for (const [u, v] of [[0, -1.12], [0, 1.12]]) { const [px, pz] = at(u, v); k.cyl('planks', px, 0.65, pz, 0.03, 1.3, 0.03, 6); }
    for (const s of [-1, 1]) { const [px, pz] = at(s * 1.5, -1.6), [qx, qz] = at(0, -1.12); bar(k, 'cream', [qx, 1.28, qz], [px, 0.02, pz], 0.012); }   // растяжки
    if (i === 2) for (const [u, v] of [[0.4, 0.2], [-0.3, -0.5]]) { const [px, pz] = at(u, v); k.box('canvasG', px, 0.92 - Math.abs(u) * 0.3, pz, 0.5, 0.36, 0.02, a); }   // заплаты
  });
  // тележка с узлами, бочка с водой, верёвка с бельём, плакат на колу
  const [cx, cz] = C.cart;
  k.box('planks', cx, 0.62, cz, 1.4, 0.08, 0.85); for (const s of [-1, 1]) k.box('planks', cx, 0.8, cz + s * 0.42, 1.4, 0.3, 0.04);
  for (const s of [-1, 1]) k.cyl('dark', cx + 0.2, 0.38, cz + s * 0.5, 0.36, 0.06, 0.36, 14, [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) bar(k, 'planks', [cx - 0.7, 0.62, cz + s * 0.35], [cx - 1.55, 0.25, cz + s * 0.38], 0.05);
  for (const [dx, dz, s] of [[-0.3, -0.15, 0.5], [0.25, 0.1, 0.45], [0, 0.05, 0.38]]) { k.add(s > 0.47 ? 'canvasG' : s > 0.4 ? 'canvasR' : 'cream', bundleGeo(s * 0.62, s * 20), cx + dx, 0.7 + s * 0.34, cz + dz); k.torus('dark', cx + dx, 0.7 + s * 0.34 + s * 0.44, cz + dz, s * 0.13, 0.012, [Math.PI / 2, 0, 0]); }
  const [rx, rz] = C.barrel; k.cyl('rust', rx, 0.5, rz, 0.3, 1.0, 0.3, 14); k.cyl('water', rx, 0.97, rz, 0.27, 0.02, 0.27, 14); k.cyl('dark', rx + 0.05, 1.02, rz, 0.06, 0.08, 0.06, 8);
  const [[l0x, l0z], [l1x, l1z]] = C.line;
  for (const [x, z] of C.line) k.cyl('planks', x, 0.95, z, 0.05, 1.9, 0.05, 6);
  bar(k, 'cream', [l0x, 1.8, l0z], [l1x, 1.8, l1z], 0.012);
  for (let i = 0; i < 4; i++) { const f = 0.18 + i * 0.2, x = l0x + (l1x - l0x) * f, z = l0z + (l1z - l0z) * f; k.add((['canvasR', 'cream', 'canvasG', 'cream'] as const)[i], new THREE.BoxGeometry(0.5 - (i % 2) * 0.15, 0.55, 0.015), x, 1.5, z, [0, Math.atan2(l1x - l0x, l1z - l0z) + Math.PI / 2, 0]); }
  const [px, pz] = C.sign; k.cyl('planks', px, 0.9, pz, 0.04, 1.8, 0.04, 6);
}

// ——— шоссе: мёртвые фонари Выставки, щиты на опорах ———
function makeRoad(k: Kit) {
  for (const [x, z, a, broke] of EXPO_LAMPS) {
    k.cyl('concrete', x, 0.15, z, 0.28, 0.3, 0.32, 10);
    if (broke) { k.cyl('steel', x, 1.1, z, 0.07, 2.2, 0.09, 8); k.add('steel', new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), x + Math.sin(a + 1) * 1.7, 0.12, z + Math.cos(a + 1) * 1.7, [Math.PI / 2, a + 1, 0]); continue; }   // столб переломлен, верх лежит
    k.cyl('steel', x, 2.5, z, 0.07, 5, 0.1, 8); bar(k, 'steel', [x, 4.9, z], [x + Math.sin(a) * 1.4, 5.15, z + Math.cos(a) * 1.4], 0.06);
    k.cyl('dark', x + Math.sin(a) * 1.5, 5.05, z + Math.cos(a) * 1.5, 0.22, 0.18, 0.1, 12); k.cyl('cream', x + Math.sin(a) * 1.5, 4.95, z + Math.cos(a) * 1.5, 0.16, 0.03, 0.16, 12);
  }
  for (const [x, z, a] of EXPO_BOARDS) {
    for (const s of [-1, 1]) { const px = x + Math.cos(a) * 2.6 * s, pz = z - Math.sin(a) * 2.6 * s; k.box('steel', px, 1.7, pz, 0.24, 3.4, 0.24, a); k.box('concrete', px, 0.15, pz, 0.6, 0.3, 0.6, a); }
    k.add('dark', new THREE.BoxGeometry(6.4, 1.6, 0.12), x - Math.sin(a) * 0.04, 3.0, z - Math.cos(a) * 0.04, [0, a, 0]);
  }
}

// ——— станция «Выставка»: подход от площади, скамьи, касса, перила с проёмами к дверям поезда и валидатор посадки ———
function makeStation(k: Kit) {
  const y = ST.y;
  // удобная мощёная дорожка от асфальта КПП (z=340.6) прямо к нижней ступени лестницы (#177) — и никакой лишней калитки (#174)
  k.box('concrete', SS.x1 + 0.9, 0.03, 338.1, 3.2, 0.08, 5.2);
  k.box('concrete', SS.x1 + 0.9, 0.06, 335.45, 3.2, 0.14, 0.18);
  // аккуратный указатель у начала лестницы (сбоку, проход не загораживает)
  k.cyl('steel', SS.x1 + 1.8, 1.45, SS.z1 + 0.65, 0.05, 2.9, 0.06, 8);
  k.box('concrete', SS.x1 + 1.8, 0.1, SS.z1 + 0.65, 0.38, 0.2, 0.38);
  k.box('dark', SS.x1 + 1.8, 2.5, SS.z1 + 0.65, 1.75, 0.6, 0.06);
  // скамьи на платформе у южного края
  for (const x of STATION_BENCHES) { k.box('planks', x, y + 0.45, 334.85, 1.6, 0.06, 0.45); k.box('planks', x, y + 0.8, 335.08, 1.6, 0.4, 0.05); for (const s of [-1, 1]) k.box('dark', x + s * 0.7, y + 0.22, 334.85, 0.06, 0.44, 0.4); }
  // касса в западном углу платформы (не перекрывает выход с поворотной площадки SL)
  k.box('stucCream', 1422.75, y + 1.19, 332.65, 1.2, 2.4, 1.6); k.box('dark', 1422.75, y + 2.46, 332.65, 1.45, 0.12, 1.85);
  k.box('glass', 1423.36, y + 1.4, 332.65, 0.04, 0.85, 1.05); k.box('steel', 1423.38, y + 0.96, 332.65, 0.18, 0.05, 1.15);
  // перила платформы: северный край с двумя посадочными проёмами напротив дверей вагона «Стрела», западный и восточный края
  const railSeg = (x0: number, x1: number, z: number) => {
    if (x1 - x0 < 0.2) return;
    k.box('steel', (x0 + x1) / 2, y + 1.0, z, x1 - x0, 0.05, 0.05);
    k.box('steel', (x0 + x1) / 2, y + 0.52, z, x1 - x0, 0.035, 0.035);
    const n = Math.max(1, Math.round((x1 - x0) / 1.5));
    for (let i = 0; i <= n; i++) k.box('steel', x0 + (x1 - x0) * i / n, y + 0.5, z, 0.05, 1.0, 0.05);
  };
  railSeg(ST.x0 + 0.06, 1429.2, ST.z0 + 0.06);
  railSeg(1431.7, 1434.3, ST.z0 + 0.06);
  railSeg(1436.8, ST.x1 - 0.06, ST.z0 + 0.06);
  for (const x of [ST.x0 + 0.06, ST.x1 - 0.06]) {
    k.box('steel', x, y + 1.0, (ST.z0 + ST.z1) / 2, 0.05, 0.05, ST.z1 - ST.z0);
    k.box('steel', x, y + 0.52, (ST.z0 + ST.z1) / 2, 0.035, 0.035, ST.z1 - ST.z0);
    for (const z of [ST.z0 + 0.1, 333.5, ST.z1 - 0.1]) k.box('steel', x, y + 0.5, z, 0.05, 1.0, 0.05);
  }
  // тумба валидатора посадки у дверей вагона «Стрела» (зелёный глазок — челнок работает, #180)
  const tx = RAIL_TURN[0], tz = ST.z0 + 0.22;
  k.box('steel', tx, y + 0.52, tz, 0.55, 1.04, 0.34);
  k.box('dark', tx, y + 1.06, tz, 0.6, 0.06, 0.38);
  k.box('greenN', tx - 0.12, y + 0.96, tz + 0.18, 0.1, 0.06, 0.02);
  k.box('gold', tx + 0.12, y + 0.96, tz + 0.18, 0.14, 0.03, 0.02);
  // тёплые лампы под навесом платформы (вечером и ночью перрон освещён)
  for (const x of [1426, 1433, 1440]) { k.box('dark', x, y + 3.12, 333.5, 1.6, 0.08, 0.24); k.box('lampN', x, y + 3.07, 333.5, 1.4, 0.03, 0.14); }
  void SL;
}

const LOCAL = 0;   // распашные части строятся в своих осях — вращаются вокруг петель
/** Стрела шлагбаума (от оси вдоль +z) и створка ворот из сетки (от петли вдоль +z) */
const makeArm = (k: Kit) => { for (let i = 0; i < 14; i++) k.box(i % 2 ? 'cream' : 'red', LOCAL, 0, 0.6 + i * 0.74 + 0.37 - 0.35, 0.1, 0.12, 0.74); k.box('iron', LOCAL, 0, -0.6, 0.3, 0.3, 0.7); k.box('red', -0.09, -0.15, 5.15, 0.02, 0.22, 0.42); k.box('cream', -0.1, -0.15, 5.15, 0.01, 0.12, 0.3); };
const LEAF = (KPP.z1 - KPP.z0) / 2;
const makeLeaf = (k: Kit) => {
  for (const z of [0.06, LEAF - 0.06]) k.box('steel', 0, 1.2, z, 0.1, 2.4, 0.1);
  for (const y of [0.15, 2.35]) k.box('steel', 0, y, LEAF / 2, 0.08, 0.08, LEAF);
  bar(k, 'steel', [0, 0.2, 0.1], [0, 2.3, LEAF - 0.1], 0.05);
  for (let z = 0.3; z < LEAF - 0.15; z += 0.25) k.box('iron', 0, 1.25, z, 0.02, 2.2, 0.02);
  for (let y = 0.45; y < 2.3; y += 0.3) k.box('iron', 0, y, LEAF / 2, 0.02, 0.02, LEAF - 0.2);
  for (let z = 0.3; z < LEAF; z += 0.6) k.torus('iron', 0, 2.55, z, 0.17, 0.012, [0, Math.PI / 2, 0]);
};
/** Сколько открыты шлагбаум и ворота: по всем идущим сценам Серпантина, со сдвигом на задержку интерполяции и точкой старта from (#181) */
export function kppOpen() { let o = 0; const now = performance.now() - net.delay; for (const v of net.serp.values()) o = Math.max(o, serpGateOpen(v.dir, (now - v.at) / 1000, v.from)); return o; }
function KppGates() {
  const arm = useRef<THREE.Group>(null!), a = useRef<THREE.Group>(null!), b = useRef<THREE.Group>(null!);
  const red = useMemo(() => MT().redN.clone(), []), green = useMemo(() => MT().greenN.clone(), []), off = useMemo(() => MT().dark, []);
  useFrame(() => {
    const o = kppOpen(), arm01 = Math.min(1, o * 1.6), gate = Math.max(0, Math.min(1, (o - 0.15) / 0.85)), e = gate * gate * (3 - 2 * gate);
    arm.current.rotation.x = -arm01 * 1.45; a.current.rotation.y = e * Math.PI / 2; b.current.rotation.y = -e * Math.PI / 2;
    red.visible = o < 0.5; green.visible = o >= 0.5;
  });
  const bx = KPP.x - 0.35;
  return <group name="kpp-gates">
    <group ref={arm} position={[bx, 1.05, KPP.z0 + 0.35]}><Built make={makeArm} /></group>
    <group ref={a} position={[KPP.x + 0.15, 0, KPP.z0]}><Built make={makeLeaf} /></group>
    <group position={[KPP.x + 0.15, 0, KPP.z1]} rotation-y={Math.PI}><group ref={b}><Built make={makeLeaf} />
      <Sign text="ПЕШИМ ПРОХОДА НЕТ" sub="суточный пропуск на машину — 150 крышек" pos={[0.08, 1.75, 1.6]} rot={Math.PI / 2} w={2.4} color={PAL.cream} bg={PAL.rustDark} />
    </group></group>
    {/* светофор: красный, пока закрыто; зелёный — шлагбаум поднят */}
    <mesh position={[bx - 0.76, 3.05, KPP.z0 + 0.1]} material={red}><sphereGeometry args={[0.1, 12, 8]} /></mesh>
    <mesh position={[bx - 0.76, 2.65, KPP.z0 + 0.1]} material={green}><sphereGeometry args={[0.1, 12, 8]} /></mesh>
    <mesh position={[bx - 0.75, 3.05, KPP.z0 + 0.1]} material={off}><sphereGeometry args={[0.095, 12, 8]} /></mesh>
    <mesh position={[bx - 0.75, 2.65, KPP.z0 + 0.1]} material={off}><sphereGeometry args={[0.095, 12, 8]} /></mesh>
  </group>;
}

/** Плакат-надпись на земле («СТОП» у стоп-линии) */
function GroundText({ text, pos, w, rot = 0 }: { text: string; pos: [number, number, number]; w: number; rot?: number }) {
  const map = useMemo(() => { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d')!; g.fillStyle = PAL.cream; g.font = '700 130px Oswald, Bahnschrift, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 84); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, [text]);
  return <mesh position={pos} rotation={[-Math.PI / 2, 0, rot]}><planeGeometry args={[w, w * 160 / 512]} /><meshStandardMaterial map={map} transparent alphaTest={0.4} roughness={0.9} polygonOffset polygonOffsetFactor={-2} /></mesh>;
}

/** Листки «РОЗЫСК»: портрет углём, вознаграждение и отрывные уголки. Рисуются кодом, у каждого своё лицо */
function wantedTex(i: number, sum: string) {
  const c = document.createElement('canvas'); c.width = 192; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = [PAL.cream, PAL.sand, PAL.cream, PAL.concrete][i]; g.fillRect(0, 0, 192, 256);
  g.globalAlpha = 0.12; g.fillStyle = PAL.rust; for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse((k * 73 + i * 31) % 192, (k * 97 + i * 53) % 256, 14 + k * 3, 8 + k * 2, k, 0, 7); g.fill(); } g.globalAlpha = 1;
  g.strokeStyle = g.fillStyle = PAL.rustDark; g.lineWidth = 3; g.strokeRect(18, 16, 156, 158); g.save(); g.beginPath(); g.rect(18, 16, 156, 158); g.clip();
  const E = (x: number, y: number, a: number, b: number, fill = true) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, Math.PI * 2); if (fill) g.fill(); else g.stroke(); }, L = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], p[k + 1]); g.stroke(); };
  E(96, 196, 66, 44);   // плечи
  if (i === 3) { g.fillStyle = PAL.steel; g.fillRect(58, 52, 76, 84); g.strokeRect(58, 52, 76, 84); g.fillStyle = PAL.rustDark; E(78, 84, 10, 10); E(114, 84, 10, 10); for (let k = 0; k < 5; k++) L(70 + k * 13, 108, 70 + k * 13, 124); L(96, 52, 96, 28); E(96, 28, 6, 6); }   // беглый робот
  else {
    g.fillStyle = PAL.sand; E(96, 98, 36, 46); E(96, 98, 36, 46, false); g.fillStyle = PAL.rustDark;
    E(82, 92, 4, 4); E(110, 92, 4, 4); L(74, 82, 90, 84 + (i % 2) * 3); L(102, 84 + (i % 2) * 3, 118, 82); L(96, 94, 92, 110, 99, 111); L(84, 124, 108, 123);
    if (i === 0) { g.fillRect(48, 58, 96, 8); g.fillRect(64, 34, 64, 28); }   // шляпа
    if (i === 1) { E(96, 62, 38, 20); g.fillRect(56, 62, 12, 58); g.fillRect(124, 62, 12, 58); L(112, 100, 122, 122); }   // длинные волосы, шрам
    if (i === 2) { E(96, 60, 34, 12); E(96, 132, 26, 16); g.fillRect(70, 86, 24, 13); L(60, 82, 132, 88); }   // борода и повязка на глазу
  }
  g.restore(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 40px Oswald, Bahnschrift, Arial Narrow, sans-serif'; g.fillText(sum, 96, 202, 156); g.font = '500 20px Roboto Condensed, Arial, sans-serif'; g.fillText('КРЫШЕК', 96, 234, 156);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function Wanted() {
  const maps = useMemo(() => ['300', '800', '1200', '500'].map((s, i) => new THREE.MeshStandardMaterial({ map: wantedTex(i, s), roughness: 0.95 })), []), [x, z] = KPP_BOARD;
  return <>{maps.map((m, i) => <mesh key={i} material={m} raycast={noRay} position={[x - 0.74 + i * 0.493, 1.52 + (i % 2) * 0.03, z + 0.042 + i * 0.001]} rotation-z={[0.03, -0.04, 0.05, -0.02][i]}><planeGeometry args={[0.41, 0.547]} /></mesh>)}</>;
}
/** Ночь на КПП: лампа под навесом светит по-настоящему, под шарами башен и прожектором — мягкие пятна на земле */
const KPP_POOLS: [number, number, number][] = [...G.towers.map((z): [number, number, number] => [G.x - 3.5, z, 6]), [KPP_LIGHT[0] - 4.5, KPP_LIGHT[1] - 4, 4.5], [KPP_STOP_X - 5, 350, 6.5]];
function KppNight() {
  const lamps = useRef<(THREE.PointLight | null)[]>([]), pools = useRef<THREE.Group>(null!);
  const mat = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.MeshBasicMaterial({ color: PAL.lampWarm, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); }, []);
  useFrame(() => { const n = net.legends.flags.opening_outcome === 'blackout' ? 0 : SKY.night; lamps.current.forEach((l, i) => { if (l) l.intensity = n * (i ? 16 : 30); }); mat.opacity = 0.3 * n; pools.current.visible = n > 0.05; });
  return <>
    <pointLight ref={l => { lamps.current[0] = l; }} position={[(KPP_CANOPY.x0 + KPP_CANOPY.x1) / 2 - 1.5, KPP_CANOPY.h - 0.7, 350]} color={PAL.lampCold} intensity={0} distance={18} decay={1.5} />
    <pointLight ref={l => { lamps.current[1] = l; }} position={[KPP_BUMP_X - 1, 4.6, 343.6]} color={PAL.lampWarm} intensity={0} distance={15} decay={1.5} />
    <group ref={pools}>{KPP_POOLS.map(([x, z, r], i) => <mesh key={i} material={mat} position={[x, 0.075 + i * 0.002, z]} rotation-x={-Math.PI / 2} raycast={noRay} renderOrder={2}><circleGeometry args={[r, 28]} /></mesh>)}</group>
  </>;
}

const STATIC = (k: Kit) => { makeKpp(k); makeCamp(k); makeRoad(k); makeStation(k); };
const CAMP_FIRE: Hearth[] = [[C.fire[0], 0.08, C.fire[1], 0.6, 0.7]];
export function ExpoEntry() {
  const spin = useRef(0), [bdx, bdz] = KPP_BOARD, [px, pz] = C.sign, [lx, lz] = KPP_LIGHT;
  return <group name="expo-entry">
    <Built make={STATIC} />
    <KppGates /><Wanted /><KppNight />
    <Fire at={CAMP_FIRE} level={() => levelAt(net.me.x) === 4 ? 1 : 0} />   {/* костёр пеших; свет от него — в lights.tsx */}
    <GroundText text="СТОП" pos={[KPP_STOP_X - 1.4, 0.04, 348.1]} w={2.4} rot={-Math.PI / 2} />
    <GroundText text="СТОП" pos={[KPP_STOP_X - 1.4, 0.04, 351.9]} w={2.4} rot={-Math.PI / 2} />
    {/* патрульная «Комета» охраны Выставки, носом в долину */}
    <group position={[KPP_PATROL.x, 0, KPP_PATROL.z]} rotation-y={-Math.PI / 2}><CarShell type="kometa" a={PAL.navy} b={PAL.cream} spin={spin} /></group>
    <Sign text="ДОСМОТР ТРАНСПОРТА" sub="стоп · заглушите мотор · пропуск — в окошко" pos={[KPP_CANOPY.x0 - 0.66, KPP_CANOPY.h - 0.1, 350]} rot={W} w={2.3} color={PAL.navy} bg={PAL.mustard} />
    <Sign text="РОЗЫСК" sub="Дирекция платит за сведения" pos={[bdx, 2.25, bdz + 0.04]} w={1.9} color={PAL.cream} bg={PAL.navy} />
    <Sign text="ИЗЪЯТО" sub="вернут на выезде · по описи" pos={[KPP_SEIZED[0], 0.86, KPP_SEIZED[1] - 0.42]} rot={Math.PI} w={0.9} color={PAL.rustDark} bg={PAL.cream} />
    <Sign text="ПУСТИТЕ К ДОЧКЕ" sub="третью неделю жду · Федот" pos={[px, 1.62, pz + 0.05]} rot={W + 0.4} w={1.1} color={PAL.rustDark} bg={PAL.cream} />
    <Sign text="ПОСТ ОХРАНЫ" sub="стой · стрелять буду" pos={[lx - 0.45, 4.1, lz]} rot={W} w={1.0} color={PAL.cream} bg={PAL.rustDark} />
    {EXPO_BOARDS.map(([x, z, a, t, s]) => <Sign key={t} text={t} sub={s} pos={[x + Math.sin(a) * 0.08, 3.0, z + Math.cos(a) * 0.08]} rot={a} w={6.2} color={PAL.vaultYellow} bg={PAL.navy} />)}
    <Sign text="СТАНЦИЯ «ВЫСТАВКА» ▲" sub="посадка в «Стрелу» · по пропускам КПП" pos={[SS.x1 + 1.8, 2.5, SS.z1 + 0.69]} w={1.7} color={PAL.vaultYellow} bg={PAL.navy} />
    <Sign text="ПОСАДКА · «СТРЕЛА»" sub="[E] у дверей вагона · по пропуску" pos={[RAIL_TURN[0], ST.y + 0.65, ST.z0 + 0.41]} w={0.75} color={PAL.cream} bg={PAL.navy} />
    <Sign text="КАССА" sub="билеты на Выставку — наверху у Арки" pos={[1423.39, ST.y + 2.08, 332.65]} rot={Math.PI / 2} w={1.15} color={PAL.vaultYellow} bg={PAL.navy} />
  </group>;
}
