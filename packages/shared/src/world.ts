// Убежище 67, уровень 1 (вход) — по схеме docs/level-layouts.md §1: атриум с гермодверью, пещера за ней,
// с юга — пост охраны, коридор (вход с жилого уровня) и офис смотрителя. Прямоугольники столкновений — общие для сервера и клиента.
export type BoxKind = 'wall' | 'pillar' | 'crate' | 'console' | 'door' | 'rock' | 'desk' | 'locker' | 'safe' | 'terminal' | 'bound' | 'bed' | 'server' | 'pipe' | 'vent' | 'reactor' | 'ladder' | 'core' | 'tape' | 'turbine' | 'tank' | 'valve' | 'frame' | 'bench2' | 'pool'   // frame — щеки круглого портала гермодвери
  // поверхность (surface.ts): руины домов, река (непроходима, невысокая — стрелять над ней можно), хаб на мосту
  | 'ruin' | 'water' | 'bus' | 'stall' | 'board' | 'bench' | 'shack' | 'barrel' | 'fence' | 'pump' | 'build' | 'prop'   // prop — вид рисует Hills.tsx; bound — невидимая граница
  // места пустоши (places.ts): избы, стены из машин и покрышек, трейлеры, гора хлама, палатки, клетки, обломки дирижабля…
  | 'hut' | 'tyres' | 'wreck' | 'container' | 'trailer' | 'pile' | 'tent' | 'cage' | 'hull' | 'scrap' | 'well' | 'kiosk' | 'tower'
  // посёлок «Изделие» (legends/izdelie.ts): бомба в воронке, вагоны-ворота
  | 'bomb' | 'wagon'
  // Убежище 174 (vaults/v174.ts)
  | 'mailbox' | 'shelf' | 'counter' | 'table' | 'bed2' | 'rug' | 'chest'
  // Убежище 163 и его сон (vaults/v163.ts)
  | 'capsule' | 'tree'
  // город «Прогресс» на плато (legends/plateau.ts): павильоны Выставки и дома квартала
  | 'pavilion'
  // Убежище 156 (vaults/v156.ts): кадка с растением
  | 'tub'
  // Убежище 189 (vaults/v189.ts): шкаф Автомата Судьбы, «однорукий бандит», бортик ипподрома, бетонные глыбы
  | 'automat' | 'slot' | 'rail' | 'concrete';
/** h — верх; y — низ (нет — от земли); pid — деталь базы; slab — плита: на неё заступают с колена */
export interface Box { x: number; z: number; w: number; d: number; h: number; kind: BoxKind; y?: number; pid?: number; slab?: boolean; /** ступени пологого склона: человек о них упирается сбоку, машина въезжает по groundAt */ drive?: boolean }

import { fortDoorBoxes } from './legends/arsenal.ts';
import { MODEL_PROP_BOXES } from './modelProps.ts';
import { postGateBoxes } from './legends/post3.ts';
import { BARREL_BOXES } from './redbarrels.ts';
import { BUILT, Grid, pieceBoxes, type Piece } from './building.ts';
import { M00_DOORS, m00Closed, type M00Door } from './prologue.ts';
import { rustDoorBoxes } from './rustford.ts';
import { SURFACE_BOXES, SURFACE_REGIONS, GATE_BOX } from './surface.ts';
import { V156_BOXES, V156_REGIONS, V156_PORTRAIT_BOX, V156_GATE_BOX, ceil156 } from './vaults/v156.ts';
import { V189_BOXES, V189_REGIONS, V189_PLUG_BOX, ceil189 } from './vaults/v189.ts';
import { GARAGE_DOOR, inGarage17 } from './hillhomes.ts';
import { VOLNA_DOOR, VOLNA_GATE, VOLNA_SIGN } from './legends/volna.ts';
import { V163_BOXES, V163_REGIONS, GRATE163, ISO_DOOR, ceil163, in163, inDream, setV163Flags } from './vaults/v163.ts';
import { PLATEAU_BOXES } from './legends/plateau.ts';
import { EXPO_TOP_BOXES } from './legends/expo.ts';
import { ENTRY_BOXES } from './legends/entry.ts';
import { OPENING_BOXES } from './legends/opening.ts';
import { SLUM_BOXES } from './legends/slums.ts';
import { PROSPEKT_BOXES } from './legends/prospekt.ts';
import { DERBY_BOXES } from './legends/derby.ts';
import { H4_BOXES, boxes4, ceil18, in18 } from './legends/h4.ts';
import { H3_BOXES, H3_DOORS, ceil17, h3Shut, in17 } from './legends/h3.ts';
import { REGIONS12T, T12_BOXES, KUPOL_BOXES, in15, in16 } from './legends/m12.ts';
import { HOTEL_BOXES, REGIONS14, ZENIT_BOXES, ceil14, in14 } from './legends/m10.ts';
import { H1_BOXES } from './legends/h1.ts';
import { H2_BOXES, H2_DOORS, h2Shut } from './legends/h2.ts';
import { DAM_BOXES, HALL13_BOXES, REGION13, ceil13, in13 } from './legends/m14.ts';
import { V12_BOXES, V12_REGIONS, GATES12, ceil12, in12 } from './vaults/v12.ts';
import { V174_BOXES, V174_REGIONS, NZ_DOOR, CRACK174, ceil174, in174 } from './vaults/v174.ts';
import { HALL_BOXES, HALL_REGIONS, ceilHall, inHalls } from './legends/halls.ts';

import { caveBoxes } from './vaultCave.ts';

const W = (x: number, z: number, w: number, d: number, kind: BoxKind = 'wall', h = 7): Box => ({ x, z, w, d, h, kind });
/** Гермодверь: пока не открыта — стена в проёме северной стены атриума */
export const DOOR_BOX: Box = W(0, -11.1, 4, 0.9, 'door', 6.5);
/** Круглый портал двери: центр на высоте y, радиус проёма r (у пола остаётся проход шириной около 4 м) */
export const DOOR_HOLE = { y: 2.75, r: 3.35 };

/** Мебель: тело не проходит, пуля и камера — поверх */
const F = (x: number, z: number, w: number, d: number, h = 0.95) => W(x, z, w, d, 'bound', h);
/** Стены прямоугольного помещения с проёмами. gaps: [сторона, центр, ширина] — сторона n/s/w/e, центр — x для n/s, z для w/e */
function room(x0: number, x1: number, z0: number, z1: number, gaps: ['n' | 's' | 'w' | 'e', number, number][] = []): Box[] {
  const out: Box[] = [], t = 0.5;
  const side = (s: 'n' | 's' | 'w' | 'e') => {
    const horiz = s === 'n' || s === 's', a0 = horiz ? x0 : z0, a1 = horiz ? x1 : z1, fixed = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1;
    const cuts = gaps.filter(g => g[0] === s).map(g => [g[1] - g[2] / 2, g[1] + g[2] / 2]).sort((a, b) => a[0] - b[0]);
    let from = a0 - t / 2;
    for (const [c0, c1] of [...cuts, [a1 + t / 2, a1 + t / 2]]) {
      if (c0 - from > 0.05) { const mid = (from + c0) / 2, len = c0 - from; out.push(horiz ? W(mid, fixed, len, t) : W(fixed, mid, t, len)); }
      from = c1;
    }
  };
  (['n', 's', 'w', 'e'] as const).forEach(side);
  return out;
}

/** Уровень 3 (технический, сдвиг по X = 80): серверная «Опекун-узел» и техтоннель к лестнице на жилой уровень — старт побега (M01, стадия 1) */
const LEVEL3: Box[] = [
  ...room(68, 84, 4, 14, [['e', 10, 2.4]]),
  ...room(84, 104, 8.5, 11.5, [['w', 10, 2.4], ['s', 94, 2.4], ['e', 10, 2.4], ['n', 94, 2.4]]),
  // тир охраны (M00): дверь из тоннеля, стойка с оружием, стол дежурного, барьер, за ним мишени
  W(87, -0.5, 0.5, 18), W(101, -0.5, 0.5, 18), W(94, -9.5, 14.5, 0.5),
  W(94, 2, 13.5, 0.7, 'desk', 1.0), W(87.7, 4.8, 0.8, 2.2, 'locker', 2), W(88.4, 7.6, 1.8, 0.8, 'desk', 0.85),
  // лестничный марш на жилой уровень: по ступеням поднимаются сами, дверь наверху ведёт на жилой уровень
  W(106.4, 8.55, 4.8, 0.5), W(106.4, 11.45, 4.8, 0.5), W(108.9, 10, 0.5, 3.4), 
  ...Array.from({ length: 12 }, (_, i): Box => { const x0 = 104.5 + i * 0.3; return { x: (x0 + 108.65) / 2, z: 10, w: 108.65 - x0, d: 2.4, h: Math.round((i + 1) * 2) / 10, kind: 'bound', slab: true }; }),
  // санпропускник: из тоннеля к реактору — душевые кабины, скамья, шкафы с костюмами
  ...room(88, 100, 11.5, 17.5, [['n', 94, 2.4], ['s', 94, 3]]),
  W(88.7, 14.6, 0.8, 3.6, 'locker', 2.1), W(98.6, 13.2, 2.2, 0.16, 'bench2', 2.1), W(98.6, 15.6, 2.2, 0.16, 'bench2', 2.1), W(91.2, 14.6, 0.5, 2.2, 'bench2', 0.5),
  // реакторный зал: активная зона в бассейне, турбины на западе, теплообменники на востоке, грузовой подъёмник на уровень 1 — в южной стене
  ...room(80, 108, 17.5, 41, [['n', 94, 3], ['s', 104, 3]]),
  W(94, 29.5, 3.4, 3.4, 'reactor', 8), W(94, 29.5, 6, 6, 'pool', 1.1), W(84, 24, 3, 6.4, 'turbine', 2.5), W(84, 34.4, 3, 6.4, 'turbine', 2.5), W(105.2, 22.2, 2.6, 2.6, 'tank', 5.2), W(105.2, 26.6, 2.6, 2.6, 'tank', 5.2),
  W(87, 18.6, 4.4, 0.9, 'terminal', 1.1), W(94, 40.2, 3, 0.9, 'valve', 1.5), W(81, 29.2, 0.9, 1.6, 'valve', 1.5), W(107, 31.6, 0.9, 1.6, 'valve', 1.5),
  W(99.6, 20.4, 1.6, 1.2, 'crate', 1.1), W(89, 37.4, 1.4, 1.4, 'crate', 1.0), W(99.4, 37, 2.2, 1.0, 'crate', 0.9), W(101.6, 33.6, 1.0, 1.6, 'crate', 1.2), W(88.6, 21.8, 1.2, 1.0, 'crate', 0.9),
  // кабина подъёмника
  W(102.2, 42.6, 0.4, 3), W(105.8, 42.6, 0.4, 3), W(104, 44.2, 4, 0.4),
  // стойки серверов, пульт, трубы и ящики в тоннеле
  // серверная: два ряда стоек вдоль стен, в центре — ядро «Опекуна», у западной стены пульт оператора, у выхода ленточные накопители
  W(75.6, 4.8, 11.2, 1.0, 'server', 2.2), W(79.6, 13.25, 6.4, 1.0, 'server', 2.2), W(77.6, 8.8, 2.2, 2.2, 'core', 4.2),
  W(69.1, 8.6, 1.0, 3.6, 'terminal', 1.1), W(83.2, 6.6, 0.8, 2.7, 'tape', 2),
  W(99.5, 9.2, 1.2, 0.9, 'crate', 1.0),
  F(70.7, 7.6, 0.55, 0.55), F(70.9, 9.4, 0.55, 0.55),   // кресла операторов
  // пультовая у входа в серверную: стеллаж с лентами отгораживает рабочее место оператора
  W(72.4, 12.9, 3, 0.7, 'desk', 0.85),
];
/** Уровень 2 (жилой, сдвиг по X = 140…182): коридор, комнаты А1/А2/Б1/Б2, медотсек, кафетерий с вентиляцией (M01, стадии 2–4) */
const LEVEL2: Box[] = [
  ...room(140, 182, -2, 2, [['w', 0, 2.4], ['e', 0, 2.4], ['n', 159.5, 3], ['s', 143, 1.6], ['s', 149, 1.6], ['s', 155, 1.6], ['s', 161, 1.6], ['s', 169, 2.4]]),
  // запад — лестница вниз в техтоннели, восток — кабина лифта (в неё заходят)
  W(137.6, -1.45, 4.4, 0.5), W(137.6, 1.45, 4.4, 0.5), W(135.4, 0, 0.5, 3.4), W(139.5, 0, 0.4, 2.4, 'bound', 6),
  W(183.4, -1.45, 2.4, 0.5), W(183.4, 1.45, 2.4, 0.5), W(184.75, 0, 0.5, 3.4),
  // комнаты к югу от коридора (стены перегородок; северная — общая с коридором)
  W(146, 5.6, 0.5, 6.8), W(152, 5.6, 0.5, 6.8), W(158, 5.6, 0.5, 6.8), W(164, 5.6, 0.5, 6.8), W(174, 5.6, 0.5, 6.8), W(140, 5.6, 0.5, 6.8), W(157, 9.25, 34.5, 0.5),
  // кафетерий к северу
  W(150, -7.1, 0.5, 10.2), W(170, -7.1, 0.5, 10.2), W(160, -12.25, 20.5, 0.5),
  // мебель: койки и шкафчики в комнатах, медотсек, столы кафетерия, ящик у вентиляции (подставить — соло)
  W(141, 7.8, 1.0, 2.0, 'bed', 0.55), W(147, 7.8, 1.0, 2.0, 'bed', 0.55), W(153, 7.8, 1.0, 2.0, 'bed', 0.55), W(159, 7.8, 1.0, 2.0, 'bed', 0.55),
  W(145.4, 4, 0.6, 1.2, 'locker', 2), W(151.4, 4, 0.6, 1.2, 'locker', 2), W(157.4, 4, 0.6, 1.2, 'locker', 2), W(163.4, 4, 0.6, 1.2, 'locker', 2),
  W(166.5, 7.8, 1.0, 2.0, 'bed', 0.6), W(167.75, 7.66, 0.3, 2.0, 'frame', 1.6), W(154.6, -11.65, 0.85, 0.7, 'locker', 2),   // + ширма у койки медпункта, шкаф (Vault.tsx)
  W(172.6, 7.2, 1.6, 0.8, 'desk', 0.9), W(173.3, 4, 0.7, 1.6, 'locker', 2),
  W(154, -6, 2.4, 1.2, 'desk', 0.8), W(160, -6, 2.4, 1.2, 'desk', 0.8), W(154, -9.5, 2.4, 1.2, 'desk', 0.8), W(160, -9.5, 2.4, 1.2, 'desk', 0.8), W(150.65, -8, 0.8, 5.5, 'desk', 1.05),   // раздача у западной стены
  F(176.4, 1.3, 1.9, 0.8), F(146.2, -1.3, 1.9, 0.8), F(170, 8.85, 1.1, 0.6, 1.2), F(165, 3.2, 0.7, 0.9),
  W(168.5, -11.9, 1.4, 0.3, 'vent', 1.8), W(166.6, -11.2, 1.0, 1.0, 'crate', 0.8),
];

const STATIC: Box[] = [
  ...LEVEL3, ...LEVEL2, ...SURFACE_BOXES, ...H1_BOXES, ...H2_BOXES, ...H3_BOXES, ...H4_BOXES, ...DERBY_BOXES, ...PLATEAU_BOXES, ...PROSPEKT_BOXES, ...OPENING_BOXES, ...ENTRY_BOXES, ...SLUM_BOXES, ...EXPO_TOP_BOXES, ...V156_BOXES, ...V189_BOXES, ...V163_BOXES, ...HALL_BOXES, ...V174_BOXES, ...V12_BOXES, ...DAM_BOXES, ...HALL13_BOXES, ...ZENIT_BOXES, ...HOTEL_BOXES, ...KUPOL_BOXES, ...T12_BOXES, ...BARREL_BOXES,
  // атриум 36 × 22: северная стена с проёмом гермодвери (x −3,6…3,6)
  W(-11.05, -11.25, 14.9, 0.5), W(11.05, -11.25, 14.9, 0.5), ...[-1, 1].map(s => W(s * 4.95, -10.6, 0.7, 1.1, 'pillar', 7)),   // пилоны у гермодвери с трубами (Vault.tsx)
  W(-17.75, 5.2, 0.5, 0.6, 'console', 1.1), W(6.1, 18.3, 0.7, 0.7, 'pillar', 1.4),   // щиток у западной стены, глобус смотрителя
  W(-7, -10.72, 2.5, 0.5, 'locker', 2.2), W(17.5, -0.5, 0.8, 2.5, 'locker', 2.1), W(9.5, 7.4, 1.0, 1.0, 'desk', 0.8), W(-8.8, 6.6, 1.0, 1.0, 'desk', 0.8),
  W(-2.8, -11.25, 1.6, 0.5, 'frame'), W(2.8, -11.25, 1.6, 0.5, 'frame'),
  // южная стена атриума с проходами: пост охраны (x −11…−9), коридор (−2…2), офис (9…11)
  W(-14.75, 11.25, 7.5, 0.5), W(-5.5, 11.25, 7, 0.5), W(5.5, 11.25, 7, 0.5), W(14.75, 11.25, 7.5, 0.5),
  // внешние стены (атриум + южные помещения)
  W(-18.25, 4.1, 0.5, 31.2), W(18.25, 4.1, 0.5, 31.2),
  // южная стена: кабина грузового подъёмника (пост) и кабина лифта (коридор)
  W(-16.75, 19.5, 3.5, 0.5), W(-6.6, 19.5, 10.8, 0.5), W(9.85, 19.5, 17.3, 0.5),
  W(-15.2, 21.1, 0.4, 2.8), W(-11.8, 21.1, 0.4, 2.8), W(-13.5, 22.6, 3.8, 0.4), W(-1.4, 20.8, 0.4, 2.2), W(1.4, 20.8, 0.4, 2.2), W(0, 22, 3.2, 0.4),
  // перегородки южных помещений
  W(-4.25, 15.4, 0.5, 7.7), W(4.25, 15.4, 0.5, 7.7),
  // колонны атриума (укрытия)
  W(-5.5, -4, 0.9, 0.9, 'pillar'), W(5.5, -4, 0.9, 0.9, 'pillar'), W(-5.5, 4, 0.9, 0.9, 'pillar'), W(5.5, 4, 0.9, 0.9, 'pillar'),
  // пульт с рычагом у двери и терминал двери у западной стены
  W(4.6, -9.8, 1.1, 0.7, 'console', 1.2), W(-17.6, -2, 0.8, 1.2, 'terminal', 1.3),
  // терминал управления турелями у восточной стены
  W(17.6, -6, 0.8, 1.2, 'terminal', 1.3),
  // ящики-укрытия
  W(-6.6, -6.2, 1.2, 0.8, 'crate', 1.1), W(-5.4, -6.9, 1.0, 0.6, 'crate', 0.6), W(7.2, -7.4, 1.6, 1.6, 'crate', 0.9),
  W(-9, 2, 1.2, 1.2, 'crate', 1.0), W(10, 5, 2.0, 1.0, 'crate', 0.8), W(-12, -3, 1.0, 2.4, 'crate', 1.2), W(12.5, -2.5, 1.4, 1.4, 'crate', 1.0),
  // пост охраны: стол дежурного, шкафчики, оружейная пирамида
  W(-11, 15, 3, 1, 'desk', 0.9), W(-17.6, 13.5, 0.7, 2.6, 'locker', 2.1), W(-17.6, 17.5, 0.7, 2.6, 'locker', 2.1), W(-6.5, 18.8, 3, 0.7, 'locker', 2.1),
  F(-13.5, 10.45, 2.1, 0.85), F(6.2, 10.45, 2.1, 0.85), F(14.5, 10.45, 2.1, 0.85), F(-14.2, 12.3, 1.5, 0.75, 0.8), F(-12, -10, 1.2, 0.8, 0.8), F(12.6, -9.9, 1.4, 0.8, 0.9), F(7.2, 18.9, 1.1, 0.5, 1.2),   // диваны, стол, генератор, бочки, тележка
  // офис смотрителя: стол с терминалом, сейф, шкаф
  W(10, 17.3, 3.2, 1.1, 'desk', 0.85), W(16.8, 18.6, 1.1, 0.9, 'safe', 1.3), W(17.6, 13.5, 0.7, 2.4, 'locker', 2.1),
  // пещера за гермодверью: каменные стены и валуны, выход на поверхность на севере
  ...caveBoxes(),   // стены по своду из vaultCave.ts: к выходу пещера сужается с 6,7 до 2,9 м
  ...[-16, -20, -24].flatMap(z => [-5.7, 5.7].map(x => W(x, z, 0.4, 0.4, 'pillar', 4.8))),   // стойки крепи (Vault.tsx: пещера)
  W(-7.2, -27.2, 1.4, 4, 'bound', 6), W(7.2, -27.2, 1.4, 4, 'bound', 6),   // бока выхода: между валунами и границей можно было выйти за карту
  W(0, -28.6, 14, 1, 'bound', 6),   // за выходом — поверхность (следующая миссия), дальше не пройти
  W(-4.8, -14.5, 1.6, 1.4, 'rock', 1.4), W(4.2, -19, 1.8, 1.6, 'rock', 1.1), W(-3.5, -21.5, 1.4, 1.2, 'rock', 0.9),
];
// столы, шкафы, бочки и генераторы из моделей (modelProps.ts); где коробку уже поставили руками, вторую не кладём.
// «Уже стоит» — только твёрдая коробка на той же высоте: крыша или перекрытие (slab, y над полом) над шкафом его не держат —
// из-за них 31 модель из 115 оставалась без коробки и сквозь шкафы форта ходили
STATIC.push(...MODEL_PROP_BOXES.filter(b => !STATIC.some(o => o.kind !== 'bound' && !o.slab && (o.y ?? -1e9) < b.h * 0.5 && o.h >= b.h * 0.8 && Math.abs(o.x - b.x) < o.w / 2 && Math.abs(o.z - b.z) < o.d / 2)));

export const WORLD = {
  name: 'Убежище 67 · уровень 1',
  halfW: 18, halfD: 11,
  /** Точки входа: коридор с жилого уровня (лицом на север, к атриуму) */
  spawn: [[-1.2, 15.5], [1.2, 15.5], [-1.2, 17.5], [1.2, 17.5]] as [number, number][],
  /** Вентиляционные решётки атриума — в режиме арены отсюда лезут гули */
  vents: [[-17.2, -8], [17.2, -8], [-17.2, 8.5], [17.2, 8.5], [-11, -10.4], [11, -10.4]] as [number, number][],
  /** Проходы из южных помещений в атриум — путевые точки для ИИ (идти в проход, потом к цели) */
  gaps: [[-10, 10.4], [0, 10.4], [10, 10.4]] as [number, number][],
  /** Текущий набор столкновений (гермодверь убирается, когда открыта — setDoorOpen) */
  boxes: [...STATIC, ...rustDoorBoxes(''), ...fortDoorBoxes(false), ...postGateBoxes(false), { x: -10, z: 11.25, w: 2, d: 0.3, h: 3.1, kind: 'door' }, DOOR_BOX, GATE_BOX, V156_PORTRAIT_BOX, V156_GATE_BOX, V189_PLUG_BOX, GRATE163, VOLNA_DOOR, VOLNA_SIGN, GARAGE_DOOR, ...Object.values(H2_DOORS), ...h3Shut({}).map(d => H3_DOORS[d])] as Box[],
  doorOpen: false,
  gateOpen: false,
  /** Закрытые двери пролога (prologue.ts) */
  m00: [] as M00Door[],
  /** Гермодверь поста охраны: заперта изнутри, пока кто-нибудь не поднимется в пост грузовым подъёмником */
  post: true,
  /** Убежище 156: поворотный портрет архива и гермоворота изнутри (открыты ли) */
  v156: { portrait: false, gate: false },
  /** Убежище 189: бетонная пробка в двери кабинета куратора снята */
  v189: { plug: false },
  /** Убежище 163: решётка Кречета открыта, засов изолятора опущен */
  v163: { grate: false, iso: false },
  /** Убежище 174: ворота склада НЗ открыты, фальш-стена пробита */
  v174: { nz: false, crack: false },
  /** Убежище 12: какие двери уже открыты (GATES12) */
  v12: '',
  /** «Первый Атомный»: закрытые двери */
  h2: h2Shut({}),
  /** «Арсенал-9»: закрытые двери шахты и снятая крышка люка */
  h3: h3Shut({}),
  /** хранилище Смотрителей: неделя и двери — ключ, коробки — по нему */
  h4: '', h4Boxes: boxes4(0, {}),
  /** Радиовышка «Волна»: завал в двери студии разобран */
  volna: false, mast: false, /** ворота танцплощадки закрыты */ pen: false, garage: false,
  /** Форт: ворота ангара открыты */
  fort: false,
  post3: false,
  /** Ржавый Брод: открытые двери кают, «,id,id,» */
  rust: '',
};
const POST_DOOR: Box = { x: -10, z: 11.25, w: 2, d: 0.3, h: 3.1, kind: 'door' };
let wild: Box[] = [];
/** Камни и столбы пустоши (terrain.ts): добавляются один раз, когда посчитан рельеф */
export function addWild(b: Box[]) { wild = b; rebuild(); }
/** Коробка стоит всегда? Двери, ворота и решётки — нет: их вид рисует само место, а общий рисовальщик (Surface.tsx SurfaceBoxes) собирается один раз
 *  при входе и раньше ставил в проём ангара форта вечную бетонную плиту, даже когда ворота открыты */
let fixed: Set<Box> | null = null;
export const isFixedBox = (b: Box) => (fixed ??= new Set(STATIC)).has(b);
const rebuild = () => { WORLD.boxes = [...STATIC, ...wild, ...WORLD.h2.map(d => H2_DOORS[d]), ...WORLD.h3.map(d => H3_DOORS[d]), ...WORLD.h4Boxes, ...(WORLD.doorOpen ? [] : [DOOR_BOX]), ...(WORLD.gateOpen ? [] : [GATE_BOX]), ...rustDoorBoxes(WORLD.rust), ...fortDoorBoxes(WORLD.fort), ...postGateBoxes(WORLD.post3), ...WORLD.m00.map(d => M00_DOORS[d]), ...(WORLD.post ? [POST_DOOR] : []), ...(WORLD.v156.portrait ? [] : [V156_PORTRAIT_BOX]), ...(WORLD.v156.gate ? [] : [V156_GATE_BOX]), ...(WORLD.v189.plug ? [] : [V189_PLUG_BOX]), ...(WORLD.v163.grate ? [] : [GRATE163]), ...(WORLD.v163.iso ? [ISO_DOOR] : []), ...(WORLD.v174.nz ? [] : [NZ_DOOR]), ...(WORLD.v174.crack ? [] : [CRACK174]), ...GATES12.filter(g => !WORLD.v12.split(",").includes(g.flag)).map(g => g.box), ...(WORLD.volna ? [] : [VOLNA_DOOR]), ...(WORLD.mast ? [] : [VOLNA_SIGN]), ...(WORLD.pen ? [VOLNA_GATE] : []), ...(WORLD.garage ? [] : [GARAGE_DOOR]), ...BUILT.boxes]; };
/** Постройки базы изменились: столкновения, лестницы, путь врагов */
export function setBuilt(list: Iterable<Piece>) {
  BUILT.grid = new Grid(list); BUILT.boxes = BUILT.grid.list.flatMap(pieceBoxes); BUILT.stairs = BUILT.grid.list.filter(p => p.t === 'stairs'); BUILT.rev++; rebuild();
}
/** Открыть/закрыть гермодверь для столкновений. Вызывают и сервер, и клиент — по состоянию миссии. */
export function setDoorOpen(open: boolean) {
  if (WORLD.doorOpen === open) return;
  WORLD.doorOpen = open; rebuild();
}
/** Двери пролога M00: закрыты по флагам миссии — вызывают и сервер, и клиент */
export function setPrologueDoors(flags: Record<string, boolean>) {
  const want = m00Closed(flags), post = !flags.post_open; if (want.join() === WORLD.m00.join() && post === WORLD.post) return;
  WORLD.m00 = want; WORLD.post = post; rebuild();
}
/** Ворота Ржавого Брода (автобусы разъезжаются, когда стража пускает) */
export function setGateOpen(open: boolean) {
  if (WORLD.gateOpen === open) return;
  WORLD.gateOpen = open; rebuild();
}
/** Между этими точками — закрытые ворота гаража дома №17: машину внутри снаружи не достать */
export const garageShut = (a: { x: number; z: number }, b: { x: number; z: number }) => !WORLD.garage && inGarage17(a.x, a.z) !== inGarage17(b.x, b.z);
/** Пожарный пикап у «Атом-Ойл» (первая стоянка в PARKING). До ремонта в М03 не заводится ни у кого; в старых сохранениях с пройденным М03 — на ходу. knows — Mission.knows или flagOn */
export const FIRE_CAR = 1;
export const fireCarDead = (id: number, knows: (flag: string) => boolean) => id === FIRE_CAR && !knows('m03_fixed') && !knows('m03_done');
export const FIRE_CAR_DEAD = 'Пожарный пикап не заводится: нет колеса, аккумулятора и бензина. Спросите Михалыча на заправке';
/** Двери кают Ржавого Брода (флаги rd_<id>) и ворота гаража в Холмах (garage17) — вызывают и сервер, и клиент */
export function setRustDoors(flags: Record<string, unknown>) {
  if (WORLD.garage !== !!flags.garage17) { WORLD.garage = !!flags.garage17; rebuild(); }
  const open = `,${Object.keys(flags).filter(k => k.startsWith('rd_') && flags[k]).map(k => k.slice(3)).sort().join()},`;
  if (WORLD.rust === open) return;
  WORLD.rust = open; rebuild();
}
/** Убежище 156: портрет и гермоворота — по флагам (вызывают и сервер, и клиент) */
export function setV156Doors(portrait: boolean, gate: boolean) {
  if (WORLD.v156.portrait === portrait && WORLD.v156.gate === gate) return;
  WORLD.v156 = { portrait, gate }; rebuild();
}
/** Убежище 189: бетонная пробка кабинета куратора — по флагу (вызывают и сервер, и клиент) */
export function setV189Doors(plug: boolean) {
  if (WORLD.v189.plug === plug) return;
  WORLD.v189 = { plug }; rebuild();
}
/** Студия «Волны»: дверь разобрана; mast — щит у лестницы отодвинут */
export function setVolna(open: boolean, mast = WORLD.mast, pen = WORLD.pen) { if (WORLD.volna === open && WORLD.mast === mast && WORLD.pen === pen) return; WORLD.volna = open; WORLD.mast = mast; WORLD.pen = pen; rebuild(); }
/** Убежище 163: решётка, засов и кто где стоит во сне — по флагам (вызывают и сервер, и клиент) */
export function setV163(flags: Record<string, unknown>) {
  setV163Flags(flags); const grate = !!flags.v163_grate, iso = !!flags.v163_iso_shut;
  if (WORLD.v163.grate === grate && WORLD.v163.iso === iso) return;
  WORLD.v163 = { grate, iso }; rebuild();
}
/** Форт «Арсенал-9»: ворота ангара брони — по флагу order_in (вызывают и сервер, и клиент) */
export function setFort(open: boolean) { if (WORLD.fort === open) return; WORLD.fort = open; rebuild(); }
/** Пост № 3: ворота — по флагу post3_pass (вызывают и сервер, и клиент) */
export function setPost3(open: boolean) { if (WORLD.post3 === open) return; WORLD.post3 = open; rebuild(); }
/** Убежище 174: ворота склада и фальш-стена — по флагам (вызывают и сервер, и клиент) */
/** Двери Убежища 12 по флагам миссии */
export function setV12(flags: Record<string, unknown>) {
  const open = GATES12.filter(g => flags[g.flag]).map(g => g.flag).join(); if (WORLD.v12 === open) return; WORLD.v12 = open; rebuild();
}
/** «Первый Атомный»: двери банка — по флагам (вызывают и сервер, и клиент) */
export function setH2(flags: Record<string, unknown>) { const shut = h2Shut(flags); if (shut.join() === WORLD.h2.join()) return; WORLD.h2 = shut; rebuild(); }
/** «Арсенал-9»: двери шахты — по флагам (вызывают и сервер, и клиент) */
export function setH3(flags: Record<string, unknown>) { const shut = h3Shut(flags); if (shut.join() === WORLD.h3.join()) return; WORLD.h3 = shut; rebuild(); }
/** Хранилище Смотрителей: обстановка недели и закрытые двери (вызывают и сервер, и клиент) */
export function setH4(week: number, flags: Record<string, unknown>) { const key = `${week}:${[0, 1, 2, 3, 4, 5].map(i => +!!flags[`h4_d${i}`]).join('')}`; if (key === WORLD.h4) return; WORLD.h4 = key; WORLD.h4Boxes = boxes4(week, flags); rebuild(); }
export function setV174(flags: Record<string, unknown>) {
  const nz = !!flags.v174_nz_open, crack = !!flags.v174_crack; if (WORLD.v174.nz === nz && WORLD.v174.crack === crack) return;
  WORLD.v174 = { nz, crack }; rebuild();
}
/** Уровень по координате X: 1 — вход (−20…20), 3 — технический (60…110), 2 — жилой (135…185), 4 — поверхность (400…600), 6 — Убежище 156 (1505…1760), 7 — Убежище 189 (1760…1910), 8 — Убежище 163 (2800…2900), 9 — сон, лагерь «Утро» (3000…3100).
 *  ИИ не видит и не ходит сквозь уровни */
export const levelAt = (x: number) => x < 40 ? 1 : x < 120 ? 3 : x < 250 ? 2 : x >= 1505 && x < 1760 ? 6 : x >= 1760 && x < 1910 ? 7 : in163(x) ? 8 : inDream(x) ? 9 : inHalls(x) ? 10 : in174(x) ? 11 : in12(x) ? 12 : in13(x) ? 13 : in14(x) ? 14 : in15(x) ? 15 : in16(x) ? 16 : in17(x) ? 17 : in18(x) ? 18 : 4;
/** Потолок уровня (для лучей и гранат): под открытым небом — нет */
export const ceilAt = (x: number, z = 0) => { const l = levelAt(x); return l === 6 ? ceil156(x, z) : l === 7 ? ceil189(x, z) : l === 8 ? ceil163(x, z) : l === 9 ? 80 : l === 10 ? ceilHall(x) : l === 18 ? ceil18(x) : l === 17 ? ceil17(x) : l === 16 ? 80 : l === 15 ? 3.6 : l === 14 ? ceil14(x) : l === 13 ? ceil13() : l === 12 ? ceil12(x, z) : l === 11 ? ceil174(x, z) : l === 3 && z > 17.5 ? 8 : [7, 7, 3.6, 4.2, 80][l]; };

/** Помещения с дверными проёмами — для путевых точек ИИ: из комнаты — через её проём, в комнату — через проём цели.
 *  hub — общее пространство уровня (атриум, коридор, тоннель); door — точка в проёме, out — шаг наружу (в хаб) */
/** in — id помещения, через которое в это входят (анфилада: комната за комнатой), если оно не охватывает это по границам */
export interface Region { id: string; x0: number; x1: number; z0: number; z1: number; door?: [number, number]; out?: [number, number]; in?: string }
export const REGIONS: Region[] = [
  // уровень 1: хаб — атриум
  { id: 'post', x0: -18, x1: -4.25, z0: 11.4, z1: 22.6, door: [-10, 11.25], out: [0, -1] },
  { id: 'corr1', x0: -4.25, x1: 4.25, z0: 11.4, z1: 22, door: [0, 11.25], out: [0, -1] },
  { id: 'office', x0: 4.25, x1: 18, z0: 11.4, z1: 19, door: [10, 11.25], out: [0, -1] },
  { id: 'cargo1', x0: -15, x1: -12, z0: 19.7, z1: 22.5, door: [-13.5, 19.5], out: [0, -1] },
  { id: 'lift1', x0: -1.2, x1: 1.2, z0: 19.7, z1: 21.9, door: [0, 19.5], out: [0, -1] },
  { id: 'cave', x0: -7, x1: 7, z0: -28, z1: -11.4, door: [0, -11.2], out: [0, 1] },
  // уровень 3: хаб — тоннель
  { id: 'server', x0: 68, x1: 84, z0: 4, z1: 14, door: [84, 10], out: [1, 0] },
  { id: 'range', x0: 87, x1: 101, z0: -9.5, z1: 8.3, door: [94, 8.5], out: [0, 1] },
  { id: 'hall3', x0: 79.9, x1: 108.1, z0: 11.7, z1: 44.2, door: [94, 11.5], out: [0, -1] },
  { id: 'reactor', x0: 80, x1: 108, z0: 17.7, z1: 44.1, door: [94, 17.5], out: [0, -1] },
  { id: 'cargo3', x0: 102.4, x1: 105.6, z0: 41.2, z1: 44, door: [104, 41], out: [0, -1] },
  // уровень 2: хаб — коридор
  { id: 'lift', x0: 182.2, x1: 184.6, z0: -1.2, z1: 1.2, door: [182, 0], out: [-1, 0] },
  { id: 'a1', x0: 140, x1: 146, z0: 2.25, z1: 9.25, door: [143, 2.25], out: [0, -1] },
  { id: 'a2', x0: 146, x1: 152, z0: 2.25, z1: 9.25, door: [149, 2.25], out: [0, -1] },
  { id: 'b1', x0: 152, x1: 158, z0: 2.25, z1: 9.25, door: [155, 2.25], out: [0, -1] },
  { id: 'b2', x0: 158, x1: 164, z0: 2.25, z1: 9.25, door: [161, 2.25], out: [0, -1] },
  { id: 'med', x0: 164, x1: 174, z0: 2.25, z1: 9.25, door: [169, 2.25], out: [0, -1] },
  { id: 'cafe', x0: 150, x1: 170, z0: -12, z1: -2.25, door: [159.5, -2.25], out: [0, 1] },
  // поверхность: дома пригорода и салун
  ...SURFACE_REGIONS,
  // Убежище 156: хабы — атриум и коридоры ярусов
  ...V156_REGIONS,
  // Убежище 189: хабы — холл гостиницы, коридоры ярусов, прорубленный ход
  ...V189_REGIONS,
  // Убежище 163: хаб — зал капсул; во сне хаб — сам лагерь
  ...V163_REGIONS,
  // залы города «Прогресс»
  ...HALL_REGIONS,
  // Убежище 174
  ...V174_REGIONS,
  ...V12_REGIONS, REGION13, ...REGIONS14, ...REGIONS12T,
];
export const regionAt = (x: number, z: number) => REGIONS.find(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
/** Вложенные помещения (изба во дворе города): в чьих границах лежит помещение — тот двор его «родитель» */
const within = (o: Region, r: Region) => o !== r && o.x0 <= r.x0 && r.x1 <= o.x1 && o.z0 <= r.z0 && r.z1 <= o.z1;
const PARENT = new Map(REGIONS.map(r => [r, r.in ? REGIONS.find(o => o.id === r.in) : REGIONS.find(o => within(o, r))]));
const insideOf = (outer: Region, r: Region | undefined) => { for (let p = r; p; p = PARENT.get(p)) if (p === outer) return true; return false; };
/** Следующая точка пути от (x,z) к цели (tx,tz) на одном уровне, с учётом дверных проёмов (и вложенных помещений) */
export function pathStep(x: number, z: number, tx: number, tz: number): [number, number] {
  const re = regionAt(x, z), rt = regionAt(tx, tz);
  if (re === rt) return [tx, tz];
  // у самого проёма (ближе 1,2 м к его центру) — проходить насквозь, иначе на границе путь «дрожит» туда-обратно
  if (re?.door && !insideOf(re, rt)) {   // выйти из своей комнаты (если цель не внутри неё): к проёму, у проёма — наружу
    const [dx, dz] = re.door, [ox, oz] = re.out!;
    return Math.hypot(x - dx, z - dz) < 1.2 ? [dx + ox * 1.6, dz + oz * 1.6] : [dx - ox * 0.5, dz - oz * 0.5];
  }
  // войти: в ближайшее к нам помещение по цепочке «двор → изба»
  let e = rt; while (e && PARENT.get(e) && PARENT.get(e) !== re) e = PARENT.get(e);
  if (e?.door) {   // войти в комнату цели: к проёму снаружи, у проёма — внутрь
    const [dx, dz] = e.door, [ox, oz] = e.out!;
    return Math.hypot(x - dx, z - dz) < 1.2 ? [dx - ox * 1.6, dz - oz * 1.6] : [dx + ox * 0.6, dz + oz * 0.6];
  }
  return [tx, tz];
}

/** Где находится точка: для путевых точек ИИ и проверки выхода */
export const inSouthRooms = (z: number) => z > 11.4;
export const inCave = (z: number) => z < -11.6;
export const EXIT_Z = -22;          // дальше этой линии в пещере — «вышли на поверхность»
