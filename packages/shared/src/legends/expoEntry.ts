// Район «ВЪЕЗД» в долине (docs/locations/progress-audit/vezd.md): подъезд к Арке «Прогресса» от дорог долины, стоянка пеших у
// обочины, обстановка КПП «Серпантин» (навес досмотра, пулемётное гнездо с прожектором, патрульная «Комета», изъятое у будки),
// станция монорельса «Выставка» — по её лестнице поднимаются пешком, а с платформы по балке эстакады уходят наверх те, у кого
// есть пропуск (турникет эстакады). Здесь — раскладка и столкновения; вид — apps/client/src/ExpoEntry.tsx.
import type { Box } from '../world.ts';
import type { Interactable } from '../mission.ts';
import type { Ride } from '../rides.ts';
import { ramp } from '../ramps.ts';
import { S } from '../stages.ts';
import { SERP_RAMP, rampTop, xAt, SERP_TOP, sst } from './serpentine.ts';
import { PLATEAU_X0, PLATEAU } from './plateau.ts';

type P = [number, number];
const B = (x: number, z: number, w: number, d: number, h: number, y?: number): Box => y === undefined ? { x, z, w, d, h, kind: 'prop' } : { x, z, w, d, h, kind: 'prop', y };

/** «Выставочное шоссе»: асфальт от улицы Горы Мусора к Арке. Последние 20 м — прямо по оси Арки, чтобы Арка вставала в лобовом стекле */
export const EXPO_ROAD: P[] = [[1412, 110], [1424, 200], [1428, 296], [1416, 318], [1412, 336], [1418, 347], [1430, 350], [1436.5, 350]];

/** Асфальтовая площадка перед КПП и сквозь Арку до эстакады (вместо светлой плитки, #109): x0, x1, z0, z1 — встык, без наложения */
export const KPP_APRON: [number, number, number, number][] = [[1430.5, 1445.2, 340.6, 359.6], [1445.2, 1452, 344.2, 355.8]];
/** Точка на шоссе в d метрах от конца (от Арки назад) и направление дороги там */
export function roadAt(d: number): { x: number; z: number; dx: number; dz: number } {
  const L = EXPO_ROAD; let left = d;
  for (let i = L.length - 1; i > 0; i--) {
    const [bx, bz] = L[i], [ax, az] = L[i - 1], l = Math.hypot(bx - ax, bz - az);
    if (left <= l || i === 1) { const f = Math.min(1, left / l); return { x: bx + (ax - bx) * f, z: bz + (az - bz) * f, dx: (bx - ax) / l, dz: (bz - az) / l }; }
    left -= l;
  }
  return { x: L[0][0], z: L[0][1], dx: 0, dz: 1 };
}
/** Довоенные фонари Выставочного шоссе на последних 120 м (почти все мёртвые, один-два моргают): x, z, поворот к дороге, сломан */
export const EXPO_LAMPS: [number, number, number, boolean][] = Array.from({ length: 7 }, (_, i) => {
  const d = 26 + i * 15, p = roadAt(d), s = i % 2 ? 1 : -1, x = p.x + p.dz * 4.6 * s, z = p.z - p.dx * 4.6 * s;
  return [x, z, Math.atan2(p.x - x, p.z - z), i === 2 || i === 5];
});
/** Щиты вдоль шоссе: x, z, поворот (лицом к едущим к Арке), надпись, подпись */
export const EXPO_BOARDS: [number, number, number, string, string][] = [
  [1407.5, 300, Math.PI * 0.84, 'ВЫСТАВКА «ПРОГРЕСС-2077»', 'прямо 300 м · въезд через КПП «Серпантин»'],
  [1433.5, 262, Math.PI * 1.02, 'ЗАВТРА НАСТУПИЛО!', 'город, где каждый — первый посетитель'],
  [1406.6, 333, Math.PI * 0.62, 'КПП · 150 М', 'приготовьте пропуск · пешим проход запрещён'],
];
/** Навес досмотра над проездом: стойки и крыша */
export const KPP_CANOPY = { x0: 1436.6, x1: 1443.9, z0: 344.9, z1: 355.1, h: 4.5 };
/** Стоп-линия, «лежачий полицейский» */
export const KPP_STOP_X = 1438.4, KPP_BUMP_X = 1433.6;
/** Пулемётное гнездо из мешков у северного пилона, вышка с прожектором, патрульная «Комета», изъятое у будки, щит «РОЗЫСК» */
export const KPP_NEST: P = [1440.9, 358.4], KPP_LIGHT: P = [1443.9, 359.6], KPP_PATROL = { x: 1434.2, z: 357.6, yaw: Math.PI / 2 };
export const KPP_SEIZED: P = [1438.6, 340.5], KPP_BOARD: P = [1434.8, 341.2];

/** Стоянка пеших — дальше от шлагбаума, на южной обочине шоссе (#109, #105): палатки, костёр с котелком, тележка, бочка, бельё */
export const EXPO_CAMP = {
  fire: [1420.6, 357.2] as P,
  /** палатки: x, z, поворот */
  tents: [[1414.6, 360.4, 0.35], [1420.4, 362.6, -0.15], [1426.4, 361.6, 0.2]] as [number, number, number][],
  cart: [1424.9, 356.2] as P, barrel: [1416.9, 356.2] as P, sign: [1428.6, 354.6] as P,
  /** верёвка с бельём между кольями */
  line: [[1413.6, 364.6], [1418.4, 365.2]] as P[],
  /** на чём сидят у костра: x, z, поворот (лицом к огню) */
  seats: [[1419.2, 356.5], [1422, 356.3], [1420.9, 358.7], [1418.9, 358.1]] as P[],
};
/** Лицом к огню */
export const faceFire = ([x, z]: P) => Math.atan2(EXPO_CAMP.fire[0] - x, EXPO_CAMP.fire[1] - z);

/** Станция «Выставка»: лестница теперь — ступени, по которым поднимаются (#108). Низ — у Арки на востоке, верх — на западе */
export const EXPO_STATION = { x0: 1422, x1: 1444, z0: 331.6, z1: 335.4, y: 8.4 };
export const STATION_STAIR = { x0: 1427, x1: 1441.5, z0: 335.5, z1: 337.5 };
/** Скамьи на платформе (x) */
export const STATION_BENCHES = [1425.6, 1435.4];
/** Турникет эстакады в восточном конце платформы: дальше по балке — наверх, в Сто первый */
export const RAIL_TURN: P = [1443.1, 332.4];

const st = EXPO_STATION, ss = STATION_STAIR;
export const EXPO_ENTRY_BOXES: Box[] = [
  // навес досмотра: четыре стойки
  ...[KPP_CANOPY.x0, KPP_CANOPY.x1].flatMap(x => [KPP_CANOPY.z0, KPP_CANOPY.z1].map(z => B(x, z, 0.32, 0.32, KPP_CANOPY.h))),
  // гнездо, вышка прожектора, патрульная машина, ящики изъятого, щит
  B(KPP_NEST[0], KPP_NEST[1], 2.8, 2.6, 0.95), B(KPP_LIGHT[0], KPP_LIGHT[1], 0.9, 0.9, 4.8), B(KPP_PATROL.x, KPP_PATROL.z, 4.5, 1.9, 1.4),
  B(KPP_SEIZED[0], KPP_SEIZED[1], 1.7, 1.1, 1.0), B(KPP_BOARD[0], KPP_BOARD[1], 2.0, 0.2, 2.2),
  // стоянка пеших: палатки, тележка, бочка, колья с бельём
  ...EXPO_CAMP.tents.map(([x, z]) => B(x, z, 2.4, 2.4, 1.6)), B(EXPO_CAMP.cart[0], EXPO_CAMP.cart[1], 1.6, 1.0, 1.0), B(EXPO_CAMP.barrel[0], EXPO_CAMP.barrel[1], 0.7, 0.7, 1.0),
  ...EXPO_CAMP.line.map(([x, z]) => B(x, z, 0.12, 0.12, 1.9)), B(EXPO_CAMP.fire[0], EXPO_CAMP.fire[1], 0.9, 0.9, 0.35),
  // фонари и щиты вдоль шоссе
  ...EXPO_LAMPS.map(([x, z]) => B(x, z, 0.3, 0.3, 5)), ...EXPO_BOARDS.flatMap(([x, z, a]) => [-1, 1].map(s => B(x + Math.cos(a) * 2.6 * s, z - Math.sin(a) * 2.6 * s, 0.3, 0.3, 3.4))),
  // на платформе: скамьи у южных перил, касса в западном конце
  ...STATION_BENCHES.map(x => B(x, 334.85, 1.7, 0.55, EXPO_STATION.y + 0.5, EXPO_STATION.y)), B(1423.3, 332.7, 1.6, 1.8, EXPO_STATION.y + 2.5, EXPO_STATION.y),
  // станция: ступени (сбоку не войти), плита платформы, перила по краям, кроме выхода с лестницы
  ...ramp({ x0: ss.x0, x1: ss.x1, z0: ss.z0, z1: ss.z1, axis: 'x', a: st.y, b: 0 }),
  { x: (ss.x0 + ss.x1) / 2, z: ss.z1 + 0.06, w: ss.x1 - ss.x0, d: 0.12, h: st.y + 1, kind: 'bound' },
  { ...B((st.x0 + st.x1) / 2, (st.z0 + st.z1) / 2, st.x1 - st.x0, st.z1 - st.z0, st.y, st.y - 0.4), slab: true },
  { x: (st.x0 + st.x1) / 2, z: st.z0 + 0.05, w: st.x1 - st.x0, d: 0.1, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: st.x0 + 0.05, z: (st.z0 + st.z1) / 2, w: 0.1, d: st.z1 - st.z0, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: st.x1 - 0.05, z: (st.z0 + st.z1) / 2, w: 0.1, d: st.z1 - st.z0, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: (ss.x0 + 1.7 + st.x1) / 2, z: st.z1 - 0.05, w: st.x1 - ss.x0 - 1.7, d: 0.1, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: (st.x0 + ss.x0) / 2, z: st.z1 - 0.05, w: ss.x0 - st.x0, d: 0.1, h: st.y + 1.1, y: st.y, kind: 'bound' },
  B(RAIL_TURN[0] - 0.9, RAIL_TURN[1], 0.3, 1.4, st.y + 1.05, st.y),   // тумба турникета
  // эстакада за Аркой: от земли сразу за воротами до подножия Серпантина (вид — ExpoEntry.tsx); край долины x 1480 не переходим
  ...ramp({ x0: SERP_RAMP.x0, x1: 1479.9, z0: SERP_RAMP.z0, z1: SERP_RAMP.z1, axis: 'x', a: 0, b: rampTop(1479.9) }),
];

const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const ARRIVE = PLATEAU.arriveRail, DOWN_AT: P = [ARRIVE[0] + 2.5, ARRIVE[1] + 0.6];
/** Пешком по эстакаде: вверх — с пропуском (турникет), вниз — от станции Сто первого. Сервер — Mission.canUse */
export const EXPO_ENTRY_INTERACT: Interactable[] = [
  { id: 'expo_rail_up', name: 'Турникет эстакады: наверх пешком по балке', x: RAIL_TURN[0], z: RAIL_TURN[1], r: 1.4, hold: 0, y: st.y, place: true, stages: SURF_ST, to: [PLATEAU_X0 + ARRIVE[0], ARRIVE[1]] },
  { id: 'expo_rail_down', name: 'Эстакада монорельса: вниз в долину пешком', x: PLATEAU_X0 + DOWN_AT[0], z: DOWN_AT[1], r: 1.6, hold: 0, place: true, stages: SURF_ST, to: PLATEAU.surfRail },
];
/** Путь по балке: с платформы на балку, над Аркой, к обрыву и вверх вдоль стены (как лезет балка, ZavtraCity makeRail) */
const beam = (i: number): [number, number, number] => { const z = 326 - 81 * i / 16, y = 8 + (SERP_TOP + 0.6 - 8) * sst(i / 16, 0, 1); return [xAt(Math.min(y, SERP_TOP - 0.01), z) - 2, y + 0.5, z]; };
const BY = 8.5;
export const EXPO_RIDES: Record<string, Ride> = {
  expo_rail_up: { in: 9, out: 1.6, from: [[RAIL_TURN[0] + 0.6, st.y, 331.9], [1444.8, BY, 330.2], [1462, BY, 330], [1477, BY, 329.6], beam(1), beam(2)],
    to: [[PLATEAU_X0 + ARRIVE[0] - 3.5, 0, ARRIVE[1] + 0.4], [PLATEAU_X0 + ARRIVE[0], 0, ARRIVE[1]]], pose: 'walk', label: 'По балке эстакады · сорок минут вверх по скале' },
  expo_rail_down: { in: 1.4, out: 5.2, from: [[PLATEAU_X0 + DOWN_AT[0], 0, DOWN_AT[1] + 0.8]],
    to: [[ss.x0 + 0.6, st.y, (ss.z0 + ss.z1) / 2], [ss.x1 - 0.3, 0, (ss.z0 + ss.z1) / 2], [ss.x1 + 0.9, 0, 338.5], [PLATEAU.surfRail[0], 0, PLATEAU.surfRail[1]]],
    pose: 'walk', label: 'По балке эстакады · вниз, в долину' },
};

