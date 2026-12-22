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
/** Пулемётное гнездо из мешков у северного пилона, вышка с прожектором, патрульная «Комета», изъятое у будки, щит «РОЗЫСК», тент миссии Союза */
export const KPP_NEST: P = [1440.9, 358.4], KPP_LIGHT: P = [1443.9, 359.6], KPP_PATROL = { x: 1434.2, z: 357.6, yaw: Math.PI / 2 };
export const KPP_SEIZED: P = [1443.3, 339.4], KPP_BOARD: P = [1431.6, 341.2], MISSION_TENT: P = [1428.0, 341.4];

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

/** Станция «Выставка» в долине: широкая лестница со ступенями и верхней поворотной площадкой, прямо от подхода КПП (#176–#180) */
export const EXPO_STATION = { x0: 1422, x1: 1444, z0: 331.6, z1: 335.4, y: 8.4 };
export const STATION_STAIR = { x0: 1425.5, x1: 1439.5, z0: 335.4, z1: 337.8 };
export const STATION_LANDING = { x0: 1423.1, x1: 1425.5, z0: 335.4, z1: 337.8, y: 8.4 };
/** Скамьи на платформе (x) */
export const STATION_BENCHES = [1428.0, 1438.2];
/** Посадка на поезд «Стрела» на нижней платформе: прямо перед дверями вагона */
export const RAIL_TURN: P = [1433.0, 332.5];

/** Верхняя станция «Выставка» на плато (#184): перрон у балки и честная двухмаршевая лестница вниз к вестибюлю (местные координаты плато) */
export const TOP_STATION_PLAT = { x0: -129, x1: -97.4, z0: 151.3, z1: 155.3, y: 9.0 };
export const TOP_STATION_STAIRS = {
  upper: { x0: -99.8, x1: -97.4, z0: 155.3, z1: 164.3, y0: 9.0, y1: 4.5 },
  mid: { x0: -99.8, x1: -94.8, z0: 164.3, z1: 166.7, y: 4.5 },
  lower: { x0: -97.2, x1: -94.8, z0: 153.3, z1: 164.3, y0: 0, y1: 4.5 },
};
/** Коробки верхней платформы и двухмаршевой лестницы станции «Выставка» (мировые координаты плато; подключает slums.ts) */
export const TOP_STATION_BOXES: Box[] = (() => {
  const X0 = PLATEAU_X0, TP = TOP_STATION_PLAT, TS = TOP_STATION_STAIRS, out: Box[] = [];
  const wb = (x: number, z: number, w: number, d: number, h: number, y?: number, slab?: boolean, kind: Box['kind'] = 'prop'): Box =>
    ({ x: X0 + x, z, w, d, h, kind, ...(y !== undefined ? { y } : {}), ...(slab ? { slab: true } : {}) });
  // перрон: плита + колонны-опоры до земли (впереди здания и у восточного края)
  out.push(wb((TP.x0 + TP.x1) / 2, (TP.z0 + TP.z1) / 2, TP.x1 - TP.x0, TP.z1 - TP.z0, TP.y, TP.y - 0.45, true));
  for (const x of [-126, -118, -108, -98.6]) out.push(wb(x, 152.2, 0.75, 0.75, TP.y - 0.45));
  // перила перрона: север (вдоль поезда), запад, восток, юг с проёмом над верхним маршем (x -99.8..-97.4)
  out.push(wb((TP.x0 + TP.x1) / 2, TP.z0 + 0.06, TP.x1 - TP.x0, 0.12, TP.y + 1.1, TP.y, false, 'bound'));
  out.push(wb(TP.x0 + 0.06, (TP.z0 + TP.z1) / 2, 0.12, TP.z1 - TP.z0, TP.y + 1.1, TP.y, false, 'bound'));
  out.push(wb(TP.x1 - 0.06, (TP.z0 + TP.z1) / 2, 0.12, TP.z1 - TP.z0, TP.y + 1.1, TP.y, false, 'bound'));
  out.push(wb((TP.x0 + TS.upper.x0) / 2, TP.z1 - 0.06, TS.upper.x0 - TP.x0, 0.12, TP.y + 1.1, TP.y, false, 'bound'));
  // скамьи на верхнем перроне
  for (const x of [-123, -106]) out.push(wb(x, TP.z1 - 0.55, 1.7, 0.55, TP.y + 0.5, TP.y));
  // верхний марш (вдоль восточной стены вестибюля: спускается от перрона к промежуточной площадке)
  out.push(...ramp({ x0: X0 + TS.upper.x0, x1: X0 + TS.upper.x1, z0: TS.upper.z0, z1: TS.upper.z1, axis: 'z', a: TS.upper.y0, b: TS.upper.y1 }));
  // промежуточная площадка на y = 4.5 + угловые опоры до земли + ограждения по трём сторонам
  out.push(wb((TS.mid.x0 + TS.mid.x1) / 2, (TS.mid.z0 + TS.mid.z1) / 2, TS.mid.x1 - TS.mid.x0, TS.mid.z1 - TS.mid.z0, TS.mid.y, TS.mid.y - 0.35, true));
  for (const x of [TS.mid.x0 + 0.3, TS.mid.x1 - 0.3]) out.push(wb(x, TS.mid.z1 - 0.3, 0.45, 0.45, TS.mid.y - 0.35));
  out.push(wb((TS.mid.x0 + TS.mid.x1) / 2, TS.mid.z1 - 0.06, TS.mid.x1 - TS.mid.x0, 0.12, TS.mid.y + 1.1, TS.mid.y, false, 'bound'));
  out.push(wb(TS.mid.x0 + 0.06, (TS.mid.z0 + TS.mid.z1) / 2, 0.12, TS.mid.z1 - TS.mid.z0, TS.mid.y + 1.1, TS.mid.y, false, 'bound'));
  out.push(wb(TS.mid.x1 - 0.06, (TS.mid.z0 + TS.mid.z1) / 2, 0.12, TS.mid.z1 - TS.mid.z0, TS.mid.y + 1.1, TS.mid.y, false, 'bound'));
  // нижний марш (выходит на северную площадь перед станцией)
  out.push(...ramp({ x0: X0 + TS.lower.x0, x1: X0 + TS.lower.x1, z0: TS.lower.z0, z1: TS.lower.z1, axis: 'z', a: TS.lower.y0, b: TS.lower.y1 }));
  // боковые перила маршей (разделитель между маршами и наружное ограждение нижнего марша)
  out.push(wb(TS.lower.x1 + 0.05, (TS.lower.z0 + TS.lower.z1) / 2, 0.1, TS.lower.z1 - TS.lower.z0, TS.mid.y + 1.1, 0, false, 'bound'));
  out.push(wb((TS.upper.x1 + TS.lower.x0) / 2, (TS.upper.z0 + TS.upper.z1) / 2, 0.16, TS.upper.z1 - TS.upper.z0, TP.y + 1.1, 0, false, 'bound'));
  return out;
})();

const st = EXPO_STATION, ss = STATION_STAIR, sl = STATION_LANDING;
export const EXPO_ENTRY_BOXES: Box[] = [
  // навес досмотра: четыре стойки
  ...[KPP_CANOPY.x0, KPP_CANOPY.x1].flatMap(x => [KPP_CANOPY.z0, KPP_CANOPY.z1].map(z => B(x, z, 0.32, 0.32, KPP_CANOPY.h))),
  // гнездо, вышка прожектора, патрульная машина, ящики изъятого, щит, стол миссии Союза
  B(KPP_NEST[0], KPP_NEST[1], 2.8, 2.6, 0.95), B(KPP_LIGHT[0], KPP_LIGHT[1], 0.9, 0.9, 4.8), B(KPP_PATROL.x, KPP_PATROL.z, 4.5, 1.9, 1.4),
  B(KPP_SEIZED[0], KPP_SEIZED[1], 1.5, 1.1, 1.0), B(KPP_BOARD[0], KPP_BOARD[1], 2.0, 0.2, 2.2),
  B(MISSION_TENT[0], MISSION_TENT[1] - 0.4, 1.7, 0.8, 0.95),
  // стоянка пеших: палатки, тележка, бочка, колья с бельём
  ...EXPO_CAMP.tents.map(([x, z]) => B(x, z, 2.4, 2.4, 1.6)), B(EXPO_CAMP.cart[0], EXPO_CAMP.cart[1], 1.6, 1.0, 1.0), B(EXPO_CAMP.barrel[0], EXPO_CAMP.barrel[1], 0.7, 0.7, 1.0),
  ...EXPO_CAMP.line.map(([x, z]) => B(x, z, 0.12, 0.12, 1.9)), B(EXPO_CAMP.fire[0], EXPO_CAMP.fire[1], 0.9, 0.9, 0.35),
  // фонари и щиты вдоль шоссе
  ...EXPO_LAMPS.map(([x, z]) => B(x, z, 0.3, 0.3, 5)), ...EXPO_BOARDS.flatMap(([x, z, a]) => [-1, 1].map(s => B(x + Math.cos(a) * 2.6 * s, z - Math.sin(a) * 2.6 * s, 0.3, 0.3, 3.4))),
  // на платформе: скамьи у южных перил, касса в западном конце (не мешает входу с поворотной площадки)
  ...STATION_BENCHES.map(x => B(x, 334.85, 1.7, 0.55, EXPO_STATION.y + 0.5, EXPO_STATION.y)), B(1422.75, 332.65, 1.2, 1.6, EXPO_STATION.y + 2.5, EXPO_STATION.y),
  // станция: ступени марша, верхняя поворотная площадка (slab), плита платформы и перила без перекрытия выхода (#176, #178)
  ...ramp({ x0: ss.x0, x1: ss.x1, z0: ss.z0, z1: ss.z1, axis: 'x', a: st.y, b: 0 }),
  { x: (ss.x0 + ss.x1) / 2, z: ss.z1 + 0.06, w: ss.x1 - ss.x0, d: 0.12, h: st.y + 1.1, kind: 'bound' },
  // верхняя поворотная площадка вплотную к платформе + перила площадки по западному и южному краям
  { ...B((sl.x0 + sl.x1) / 2, (sl.z0 + sl.z1) / 2, sl.x1 - sl.x0, sl.z1 - sl.z0, sl.y, sl.y - 0.4), slab: true },
  B(sl.x0 + 0.35, sl.z1 - 0.35, 0.55, 0.55, sl.y - 0.4), B(sl.x1 - 0.35, sl.z1 - 0.35, 0.55, 0.55, sl.y - 0.4),
  { x: sl.x0 + 0.06, z: (sl.z0 + sl.z1) / 2, w: 0.12, d: sl.z1 - sl.z0, h: sl.y + 1.1, y: sl.y, kind: 'bound' },
  { x: (sl.x0 + sl.x1) / 2, z: sl.z1 - 0.06, w: sl.x1 - sl.x0, d: 0.12, h: sl.y + 1.1, y: sl.y, kind: 'bound' },
  // плита платформы и её перила (южный край: открытый проём 2,4 м напротив поворотной площадки x = 1423.1..1425.5)
  { ...B((st.x0 + st.x1) / 2, (st.z0 + st.z1) / 2, st.x1 - st.x0, st.z1 - st.z0, st.y, st.y - 0.4), slab: true },
  { x: (st.x0 + st.x1) / 2, z: st.z0 + 0.06, w: st.x1 - st.x0, d: 0.12, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: st.x0 + 0.06, z: (st.z0 + st.z1) / 2, w: 0.12, d: st.z1 - st.z0, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: st.x1 - 0.06, z: (st.z0 + st.z1) / 2, w: 0.12, d: st.z1 - st.z0, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: (st.x0 + sl.x0) / 2, z: st.z1 - 0.06, w: sl.x0 - st.x0, d: 0.12, h: st.y + 1.1, y: st.y, kind: 'bound' },
  { x: (sl.x1 + st.x1) / 2, z: st.z1 - 0.06, w: st.x1 - sl.x1, d: 0.12, h: st.y + 1.1, y: st.y, kind: 'bound' },
  B(RAIL_TURN[0], st.z0 + 0.22, 0.55, 0.34, st.y + 1.05, st.y),   // тумба валидатора посадки у дверей вагона
  // эстакада за Аркой: от земли сразу за воротами до подножия Серпантина (вид — ZavtraCity.tsx); край долины x 1480 не переходим
  ...ramp({ x0: SERP_RAMP.x0, x1: 1479.9, z0: SERP_RAMP.z0, z1: SERP_RAMP.z1, axis: 'x', a: 0, b: rampTop(1479.9) }),
];

const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const ARRIVE = PLATEAU.arriveRail, DOWN_AT: P = [ARRIVE[0] + 2.5, ARRIVE[1] + 0.6];
/** Поезд монорельса «Стрела»: снизу от дверей вагона (по пропуску) — наверх в Сто первый; наверху — как на перроне у вагона, так и у входа в вестибюль (#180, #184) */
export const EXPO_ENTRY_INTERACT: Interactable[] = [
  { id: 'expo_rail_up', name: 'Монорельс «Стрела»: поехать наверх (в Сто первый)', x: RAIL_TURN[0], z: RAIL_TURN[1], r: 2.6, hold: 0, y: st.y, place: true, stages: SURF_ST, to: [PLATEAU_X0 + ARRIVE[0], ARRIVE[1]] },
  { id: 'expo_rail_down', name: 'Станция «Выставка»: на поезде «Стрела» вниз, в долину', x: PLATEAU_X0 + DOWN_AT[0], z: DOWN_AT[1], r: 2.0, hold: 0, place: true, stages: SURF_ST, to: PLATEAU.surfRail },
  { id: 'expo_rail_down_plat', name: 'Монорельс «Стрела»: поехать вниз, в долину', x: PLATEAU_X0 - 115, z: 152.3, r: 2.6, hold: 0, y: TOP_STATION_PLAT.y, place: true, stages: SURF_ST, to: PLATEAU.surfRail },
];
/** Путь поезда «Стрела»: посадка на нижней платформе → эстакада вверх по скале → верхний перрон и спуск по честной лестнице к площади Сто первого */
const beam = (i: number): [number, number, number] => { const z = 326 - 81 * i / 16, y = 8 + (SERP_TOP + 0.6 - 8) * sst(i / 16, 0, 1); return [xAt(Math.min(y, SERP_TOP - 0.01), z) - 2, y + 1.4, z]; };
const BY = 9.6, TX0 = PLATEAU_X0, TY = TOP_STATION_PLAT.y, TM = TOP_STATION_STAIRS.mid.y;
const LAND_MID_X = (sl.x0 + sl.x1) / 2, STAIR_MID_Z = (ss.z0 + ss.z1) / 2;
export const EXPO_RIDES: Record<string, Ride> = {
  expo_rail_up: { in: 6.5, out: 5.5,
    from: [[RAIL_TURN[0], st.y, 332.4], [1433, BY, 330.0], [1455, BY, 330.0], [1477, BY, 329.6], beam(1), beam(3)],
    to: [[TX0 - 112, TY, 153.2], [TX0 - 98.6, TY, 154.0], [TX0 - 98.6, TM, 165.4], [TX0 - 96.0, TM, 165.4], [TX0 - 96.0, 0, 152.6], [TX0 + ARRIVE[0], 0, ARRIVE[1]]],
    pose: 'walk', label: 'Монорельс «Стрела» · подъём на Восточное плато' },
  expo_rail_down: { in: 3.5, out: 4.5,
    from: [[TX0 + DOWN_AT[0], 0, DOWN_AT[1]], [TX0 - 96.0, 0, 153.3], [TX0 - 96.0, TM, 165.4], [TX0 - 98.6, TY, 154.0], [TX0 - 115, TY, 152.3]],
    to: [[RAIL_TURN[0], st.y, 333.2], [LAND_MID_X, st.y, STAIR_MID_Z], [ss.x1 + 0.2, 0, STAIR_MID_Z], [PLATEAU.surfRail[0], 0, PLATEAU.surfRail[1]]],
    pose: 'walk', label: 'Монорельс «Стрела» · спуск в долину' },
  expo_rail_down_plat: { in: 2.2, out: 4.5,
    from: [[TX0 - 115, TY, 152.3], [TX0 - 125, TY + 0.5, 150.0], [TX0 - 148, TY + 0.5, 150.0]],
    to: [[RAIL_TURN[0], st.y, 333.2], [LAND_MID_X, st.y, STAIR_MID_Z], [ss.x1 + 0.2, 0, STAIR_MID_Z], [PLATEAU.surfRail[0], 0, PLATEAU.surfRail[1]]],
    pose: 'walk', label: 'Монорельс «Стрела» · спуск в долину' },
};

