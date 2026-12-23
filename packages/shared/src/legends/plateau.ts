// Город «Прогресс» на Восточном плато (M6.5 П18а): отдельный сектор мира 340 × 286 м — стена Выставки, Арка с турникетами,
// Проспект Республик, павильоны, Квартал Будущего, трущобы «Сто первый километр» и станция «Выставка».
// Сектор лежит далеко на востоке (X0 = 2400): это всё ещё поверхность (уровень 4) — небо, погода и время те же, а долина
// и плато друг друга не видят. Переходы — сценами rides.ts: Серпантин, канализация, монорельс (когда «Стрела» ходит).
// Здесь — раскладка, столкновения, точки E и маршруты толпы. Сервер — apps/server/src/Plateau.ts, вид — apps/client/src/Plateau.tsx.
// Документ: docs/locations/zavtra.md (план и «Техника»)
import { S } from '../stages.ts';
import type { Box, BoxKind } from '../world.ts';
import type { Interactable } from '../mission.ts';
import type { Ride } from '../rides.ts';
import type { ItemDef } from '../items.ts';
import { FERRIS, CAROUSEL, PARK_ITEMS, WHEEL_KASSA, WHEEL_DECK, WHEEL_DECK_Y, WHEEL_FARE, CAROUSEL_GATE, CAROUSEL_GATES, PLAYGROUND, ELECTRO_GATE, TIR_FARE, TREE_TRUNK, DIRECTOR_BENCHES, parkBoxes, treeKind } from './plateauPark.ts';

/** Начало координат сектора: всё ниже — в местных метрах (x — запад→восток, z — север→юг), в мир — плюс X0 */
export const PLATEAU_X0 = 2400;
/** Игрок на плато (а не в долине) — по координате X */
export const inPlateau = (x: number) => x > 1900 && x < 2780;

export const PLATEAU = {
  /** Край плато: дальше обрыв */
  edge: { x0: -170, x1: 170, z0: -50, z1: 236 },
  /** Плато по бокам стены Выставки обрезано обрывом (#092, #097: «за стеной пусто — выпиливай»): севернее южной стены плато только
   *  до |x| = flank, во всю ширину — лишь Сто первый километр. Внизу пустошь, на горизонте хребты (SlumOverhaul.tsx) */
  flank: 79,
  /** Стена Выставки (внутри — город, снаружи с юга — Сто первый километр). Город сжат ещё вчетверо 18.12.2026: 150 × 150 м
   *  вместо 300 × 275 — от Арки до Шпиля сорок секунд шагом, павильоны стоят фасад к фасаду (docs/locations/progress-v2.md, Р10).
   *  Большие павильоны рисуются по своим чертежам в масштабе s (Plateau.tsx, Kit.scaled), коробки здесь — настоящего размера.
   *  Южная стена идёт от обрыва до обрыва: за боковыми стенами — пустырь, туда не попасть */
  wall: { x0: -75, x1: 75, z0: -40, z1: 110, t: 3, h: 9 },
  /** Технические ворота в северной стене (закрыты) */
  techGate: -62,
  /** Проём Арки в южной стене и линия турникетов */
  arch: { x0: -16, x1: 16, z: 110 },
  /** Проспект Республик: ось и ширина */
  prospect: { z: 50, x0: -68, x1: 68, w: 30, tram: 6.5, walk: 11, beds: 14, lamps: 14.7 },   // поперёк: фонтаны |z|<4.5, колеи, тротуар толпы, клумбы и скамьи, фонари
  /** Аллея от Арки к Проспекту и фонтан «Дружба» (чертёж фонтана в масштабе 0,6) */
  alley: { x: 0, w: 14, z0: 66, z1: 106 },
  druzhba: [0, 86] as [number, number],
  druzhbaS: 0.6,
  /** Чаши фонтанов Проспекта (радиус 4,5) */
  fountains: [-46, -23, 23, 46],
  fountainR: 4.5,
  /** Павильоны: центр, размер, высота (местные метры) и масштаб чертежа s. Фасады северного ряда — на линии z = 28 */
  spire: { x: 0, z: 17, w: 22, d: 22, h: 4, s: 0.5, tower: 10, towerH: 150 },
  cosmos: { x: -35, z: 18, w: 25, d: 20, h: 7, s: 0.5 },
  rocket: [-35, -1] as [number, number],
  izobilie: { x: -62.5, z: 19, w: 19, d: 18, h: 9, s: 0.5 },
  aurora: { x: 33.5, z: 17.6, w: 26, d: 20.8, h: 8.3, s: 0.52 },
  wheel: { x: FERRIS.x, z: FERRIS.z, r: FERRIS.r, s: 0.5 },   // колесо, кабины, площадка и касса — plateauPark.ts (FERRIS)
  automatics: { x: -50, z: 82, w: 38.5, d: 24.2, h: 6.6, s: 0.55 },
  park: { x: 33, z: 82 },
  carousel: [CAROUSEL.x, CAROUSEL.z] as [number, number],   // карусель с лошадками — plateauPark.ts (CAROUSEL)
  carouselS: 0.65,
  electrodrome: { x: 56, z: 97, w: 18, d: 13, h: 3, s: 0.5 },
  depot: { x: -38, z: -29, w: 27.5, d: 14.3, h: 5.5, s: 0.55 },
  health: { x: -58, z: -10, w: 22, d: 16, h: 7, s: 1 },
  /** Квартал Будущего: 2 ряда по 4 домика за Шпилем и «Авророй» */
  houses: { x0: 10, dx: 15, rows: [-8, -30], n: 4, w: 10, d: 8, h: 6 },
  /** Парк Чудес: «Комета» (руина горок, чертёж в масштабе 0,5), тир, мороженое */
  kometa: [50, 76] as [number, number],
  kometaS: 0.5,
  tir: [38, 101] as [number, number],
  tirS: 0.8,
  icecream: [49, 69] as [number, number],
  /** Остановки трамвая: центры пар (северная на x − 10, южная на x + 10) */
  stops: [-34, 34],
  stopDx: 10,
  /** Сто первый километр (сжат так же, вдвое по каждой стороне) */
  station: { x: -115, z: 159, w: 30, d: 12, h: 7 },
  rail: { z: 150, h: 9 },
  tolkuchka: { x: -30, z: 167.5 },
  bar: { x: -65, z: 196, w: 14, d: 8, h: 6 },
  yama: { x: 20, z: 202.5, s: 22 },
  kotlovan: { x0: 60, x1: 112, z0: 152.5, z1: 200 },
  pipe: [57, 171] as [number, number],
  clinic: { x: -14, z: 216, w: 12, d: 8, h: 5 },
  chapel: { x: -102, z: 216, w: 14, d: 18, h: 8 },
  gvozd: { x: 50, z: 224, w: 14, d: 10, h: 5 },
  /** Главная улица трущоб: от Серпантина к Арке (свободна от лачуг) */
  road: { z: 141, w: 12 },
  /** Где выходят с Серпантина, из канализации и с монорельса */
  arriveSerp: [-163, 144] as [number, number],
  arriveSewer: [51, 173] as [number, number],
  arriveRail: [-115, 151.6] as [number, number],
  /** Где возвращаются в долину (у ворот Выставки на востоке долины) */
  surfSerp: [1454.5, 350] as [number, number],
  surfSewer: [1450.5, 360.5] as [number, number],
  surfRail: [1437.5, 338.5] as [number, number],
};
/** Чертёж павильона: тот же центр, размеры до сжатия. Рисуется в рамке Kit.scaled(s) — выходит настоящего размера */
export const design = <T extends { w: number; d: number; h: number; s: number }>(p: T): T => ({ ...p, w: p.w / p.s, d: p.d / p.s, h: p.h / p.s });
/** Местные → мировые координаты */
export const pw = (x: number, z: number): [number, number] => [PLATEAU_X0 + x, z];

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h: number): Box => ({ x: PLATEAU_X0 + x, z, w, d, h, kind });
/** Пилоны с шарами-фонарями на стене Выставки через 24 м (мировые координаты). Одно описание для вида и столкновений */
export function wallPylons(b: Box): { x: number; z: number; w: number; d: number; h: number }[] {
  const X = b.w > b.d, len = X ? b.w : b.d, out: { x: number; z: number; w: number; d: number; h: number }[] = [];
  for (let a = -len / 2 + 6; a < len / 2; a += 24) out.push({ x: b.x + (X ? a : 0), z: b.z + (X ? 0 : a), w: X ? 2 : b.w + 1, d: X ? b.d + 1 : 2, h: b.h + 1 });
  return out;
}
const P = PLATEAU;

/** Детерминированный генератор (одинаковый на сервере и клиенте) */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Лачуга Лиды Воронец (Z03): поставлена руками, а не жребием, — к её двери ведут задание и карта. x, z, ширина, глубина, высота */
export const LIDA_SHACK: [number, number, number, number, number] = [-62, 156, 12, 6, 3];
/** Решётка старой пусковой шахты у ракеты «Космоса» (Z11): рядом с основанием ракеты, на земле */
export const PIT_GRATE: [number, number] = [-29.6, -1];
/** «Молот» — бойцовый робот мастера Ладыги, чемпион Ямы (Z06): стоит в северо-восточном углу арены, лицом к центру */
export const YAMA_MOLOT: [number, number, number] = [PLATEAU.yama.x + 6.5, PLATEAU.yama.z - 6.5, -Math.PI / 4];
/** Зрители кубка Ладыги (Z06) на нижних досках скамей Ямы: местные x, z и куда смотрят (на ринг). Скамьи — коробки 'bench' ниже */
export const YAMA_BENCH_SIT = 0.49;
export const YAMA_CROWD: [number, number, number][] = (() => { const { x, z, s } = PLATEAU.yama, b = s / 2 - 1.2;
  return ([[-5.2, -b], [-3.9, -b], [-1, -b], [0.4, -b], [2.6, -b], [-3.2, b], [-0.6, b], [0.8, b], [4.3, b], [b, -2.4], [b, 0.3], [b, 1.6]] as const)
    .map(([dx, dz]) => [x + dx, z + dz, Math.atan2(2 - dx, -dz)]); })();
/** Дверь лачуги Лиды: в северной стене, лицом к улице; точка E — в 2,3 м перед дверью (halls.ts) */
export const LIDA_DOOR: [number, number] = [LIDA_SHACK[0] + 1.5, LIDA_SHACK[1] - LIDA_SHACK[3] / 2 - 2.32];
/** Свободные полосы трущоб: здесь лачуг не ставим (улица, площадь Арки, места) */
export const SLUM_KEEP: [number, number, number, number][] = [
  [P.edge.x0, P.edge.x1, P.road.z - P.road.w / 2 - 2, P.road.z + P.road.w / 2 + 2],   // главная улица
  [-30, 30, 110, 150],                                                                   // площадь Арки
  [-132, -93, 148, 176],                                                                 // станция, лестница к перрону и караванный двор
  [P.edge.x0, -96, 147, 156],                                                            // опоры монорельса и остов под эстакадой
  [-54, -6, 150, 184],                                                                   // Толкучка
  [-75, -50, 188, 204],                                                                  // бар «Сто грамм»
  [6, 34, 189, 216],                                                                     // Яма
  [49, 118, 148, 205],                                                                   // Котлован и труба
  [-22, -6, 208, 223], [-111, -93, 204, 228], [40, 60, 216, 236],                        // клиника Ады, часовня, штаб Гвоздя
  [-5, 5, 150, P.edge.z1], [-93, -86, 176, P.edge.z1], [35, 41, 205, P.edge.z1],         // переулки к югу
  [-82, -74, 146, 191], [15, 24, 146, 191], [-140, -133, 146, P.edge.z1], [125, 132, 146, P.edge.z1],   // переулки: к бару, к Яме, у краёв
  [LIDA_SHACK[0] - LIDA_SHACK[2] / 2 - 2, LIDA_SHACK[0] + LIDA_SHACK[2] / 2 + 2, LIDA_SHACK[1] - LIDA_SHACK[3] / 2 - 4, LIDA_SHACK[1] + LIDA_SHACK[3] / 2 + 2],
];
/** Лачуги Сто первого: x, z, ширина, глубина, высота. Одна коробка — ряд из 2–3 лачуг, слепленных стенками (рисует клиент по частям) */
export const SLUM_SHACKS: [number, number, number, number, number][] = (() => {
  const r = rng(1010), out: [number, number, number, number, number][] = [LIDA_SHACK];
  for (let z = 152; z < 230; z += 11) for (let x = -160; x < 150; x += 19) {
    const w = 11 + r() * 6, d = 5 + r() * 2, cx = x + w / 2 + r() * 2, cz = z + r() * 3, h = 2.6 + r() * 1.4;
    if (r() < 0.15) continue;   // пустыри
    if (cx - w / 2 < P.edge.x0 + 3 || cx + w / 2 > P.edge.x1 - 3 || cz + d / 2 > P.edge.z1 - 3) continue;
    if (SLUM_KEEP.some(([x0, x1, z0, z1]) => cx + w / 2 > x0 && cx - w / 2 < x1 && cz + d / 2 > z0 && cz - d / 2 < z1)) continue;
    out.push([cx, cz, w, d, h]);
  }
  return out;
})();
/** Лотки Толкучки: 4 × 3, между рядами — проходы толпы */
export const TOLK_STALLS: [number, number][] = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) TOLK_STALLS.push([P.tolkuchka.x - 16.5 + i * 11, P.tolkuchka.z - 9 + j * 9]);
/** Опоры монорельса: от края плато к станции */
export const RAIL_PILLARS: number[] = [-162, -150, -138];
// Мелочь улиц — у неё есть столкновения, поэтому раскладка общая с сервером. Поперёк Проспекта у каждого своя полоса
// (фонтаны |z|<4.5, колеи, тротуар толпы, клумбы и скамьи, фонари), вдоль клумбы и скамьи чередуются и не встают на фонари
/** Двери фасадов северного ряда: перед ними клумб и скамей нет (Изобилие, Космос, «Луна», Шпиль, «Родник», Аврора) */
export const FACADE_DOORS = [P.izobilie.x, P.cosmos.x, -16.75, P.spire.x, 15.75, P.aurora.x];
export const PROSPECT_LAMPS: number[] = []; for (let x = -65; x <= 65; x += 10) { const d = FACADE_DOORS.find(d => Math.abs(d - x) < 1.2); PROSPECT_LAMPS.push(d === undefined ? x : x - 2.5); }   // не на оси двери: столб резал вывеску «Космоса»
export const PROSPECT_BEDS: [number, number][] = [], PROSPECT_BENCHES: [number, number][] = [];
for (const s of [-1, 1]) for (let i = 0, x = -62.5 + (s > 0 ? 2.5 : 0); x <= 63; i++, x += 5) { if (PROSPECT_LAMPS.some(l => Math.abs(l - x) < 2.2) || (s > 0 ? Math.abs(x) < P.alley.w / 2 + 1 : FACADE_DOORS.some(d => Math.abs(d - x) < 2.8))) continue; (i % 2 ? PROSPECT_BENCHES : PROSPECT_BEDS).push([x, s]); }
/** Партеры Выставки: газоны с бордюром из стриженых кустов и вазами на углах [x0, x1, z0, z1]. Вид — Plateau.tsx makeGreen, вазы сталкиваются (ниже).
 *  Внизу трава выгоревшая, здесь её поливают — первое неравенство, которое видно у Арки (docs/locations/progress-v2.md) */
export const PARTERRES: [number, number, number, number][] = [
  [-27, -14.2, 72, 94], [14.2, 20.5, 71, 77], [14.2, 20.5, 82, 94],                       // по сторонам аллеи у «Дружбы» (#192, #193: отступ под скамьи и проход к карусели)
  ...[[-72, -66], [-59, -53], [-47, -39], [-31, -23], [-10.5, -3.5], [3.5, 10.5], [21.5, 29.5], [37.5, 45.5], [52, 72]].map(([a, b]) => [a, b, 29.2, 32.8] as [number, number, number, number]),   // перед фасадами, двери между ними
  [-20, -6, -24, -2],                                                                   // сквер Дирекции за Шпилем
];
/** Вазы партеров: по углу в 1,2 м от края (у узких полос фасадов — только по краям) */
export const PARTERRE_VASES: [number, number][] = PARTERRES.flatMap(([x0, x1, z0, z1]) => (z1 - z0 < 5
  ? [[x0 + 0.8, (z0 + z1) / 2], [x1 - 0.8, (z0 + z1) / 2]]
  : [[x0 + 1.2, z0 + 1.2], [x1 - 1.2, z0 + 1.2], [x0 + 1.2, z1 - 1.2], [x1 - 1.2, z1 - 1.2]]) as [number, number][]);
/** Аллея от Арки: фонари у обоих концов, кадки за ними; у «Дружбы» толпа обходит чашу — там пусто */
export const ALLEY_LAMPS: number[] = [P.alley.z0 + 4, P.alley.z1 - 4], ALLEY_PLANTS: number[] = [P.alley.z0 + 1.5, P.alley.z1 - 1.5];
/** Фонари аллеи и кадки у её концов — по краям дорожки */
export const ALLEY_LAMP_X = P.alley.w / 2 - 0.4, ALLEY_PLANT_X = P.alley.w / 2 - 0.5;
/** Сто первый: фонари и бочки вдоль главной улицы, жаровни, фургоны караванщиков во дворе станции */
export const SLUM_LAMPS: number[] = []; for (let x = -150; x < 150; x += 23) SLUM_LAMPS.push(x);
export const FIRE_BARRELS: number[] = []; for (let x = -147; x < 150; x += 19) if (Math.abs(x) > 32) FIRE_BARRELS.push(x);
/** Жаровни и фонари улицы стоят на этих полосах (ближе к домам — жаровни, у лачуг — фонари) */
export const SLUM_LAMP_Z = P.road.z + P.road.w / 2 + 1.5, FIRE_Z = P.road.z - P.road.w / 2 - 1.5;
export const SLUM_BARRELS: [number, number, number][] = (() => { const r = rng(9), out: [number, number, number][] = []; for (let i = 0; i < 22; i++) { const x = -150 + r() * 300, s = r() < 0.5 ? -1 : 1, z = (s > 0 ? SLUM_LAMP_Z : FIRE_Z) + s * r() * 0.6; const near = s > 0 ? SLUM_LAMPS : FIRE_BARRELS; if ((Math.abs(x) > 32 || s > 0) && near.every(n => Math.abs(n - x) > 1.6) && RAIL_PILLARS.every(n => Math.abs(n - x) > 2) && out.every(o => Math.hypot(o[0] - x, o[1] - z) > 1)) out.push([x, z, r() * 6]); } return out; })();
export const CARAVANS: [number, number][] = [0, 1, 2, 3].map(i => [-128 + i * 9, 170 + (i % 2) * 3]);

// ——— жизнь города: репродукторы, афиши, вербовщик, «Петрушки», гирлянды, быт трущоб ———
/** Репродукторы висят на каждом третьем фонаре Проспекта и на всех фонарях аллеи */
export const SPEAKERS: [number, number, number][] = [   // x, z, куда смотрит рупор (рад)
  ...PROSPECT_LAMPS.filter((_, i) => i % 3 === 1).flatMap(x => [[x, P.prospect.z - P.prospect.lamps, 0], [x, P.prospect.z + P.prospect.lamps, Math.PI]] as [number, number, number][]),
  ...ALLEY_LAMPS.flatMap(z => [[-ALLEY_LAMP_X, z, Math.PI / 2], [ALLEY_LAMP_X, z, -Math.PI / 2]] as [number, number, number][]),
];
/** Рекламные тумбы с афишами: за тротуаром Проспекта, у Арки и в Парке Чудес (#192) */
export const POSTER_POSTS: [number, number][] = [[11, 105], [68.5, 67.5], [-50, 31], [52, 26.2], [31.2, 101.2]];   // тумбы у стены автоматов убраны: там рекламный щит подальше от фасада (#139, prospekt.ts)
/** Вербовщик Союза Южных Общин с плакатом — у выхода аллеи на Проспект */
export const RECRUITER = { x: -11, z: 69, yaw: Math.PI, r: 5 };
/** Роботы-аниматоры «Петрушки» Парка Чудес: днём машут, ночью зовут играть */
export const PETRUSHKAS: [number, number, number][] = [[41, 73, 0.6], [48, 82, 0], [36, 92, -0.4]];
/** Радиус кольца гирлянд и скамеек вокруг карусели (сама карусель — 7,6 × 0,65 ≈ 5 м) */
export const GARLAND_R = 7.2, CAROUSEL_BENCH_R = 6.6;
/** Гирлянды парка: столбы вокруг карусели и вдоль южной аллеи парка; работает половина лампочек */
export const GARLAND_POLES: [number, number][] = [
  ...Array.from({ length: 8 }, (_, i) => [P.carousel[0] + Math.cos(i / 8 * Math.PI * 2) * GARLAND_R, P.carousel[1] + Math.sin(i / 8 * Math.PI * 2) * GARLAND_R] as [number, number]),
  ...[16, 23, 37, 44, 55, 62].map(x => [x, 68.6] as [number, number]),
];
/** Быт трущоб: у боковых стен лачуг — генераторы, баллоны, канистры, тачки, коробки; верёвки с бельём перед фасадами */
export type Clutter = 'portable_generator' | 'propane_tank' | 'metal_jerrycan' | 'hand_truck' | 'cardboard_box_01';
export const SLUM_CLUTTER: [number, number, number, Clutter][] = [];
export const LAUNDRY: [number, number, number][] = [];   // x0, x1, z — верёвка перед фасадом
{
  const r = rng(56), kinds: Clutter[] = ['portable_generator', 'propane_tank', 'metal_jerrycan', 'hand_truck', 'cardboard_box_01'];
  for (const [x, z, w, d] of SLUM_SHACKS) {
    if (r() < 0.55) { const s = r() < 0.5 ? -1 : 1; SLUM_CLUTTER.push([x + s * (w / 2 + 0.7), z - d / 4 + r() * d / 2, r() * 6, kinds[Math.floor(r() * kinds.length)]]); }
    if (r() < 0.4) LAUNDRY.push([x - w / 2 + 1, x + w / 2 - 1, z + d / 2 + 1.4]);
  }
}
/** Улица Сто первого, северная сторона: дома в 2–4 этажа фасадом на дорогу, между стеной Выставки и жаровнями (#040).
 *  Первый этаж — лавка с вывеской, выше живут. Площадь перед Аркой (|x| < 32) остаётся пустой. */
export const SLUM_FRONT_Z = P.road.z - P.road.w / 2 - 3;   // 132 — линия фасадов: перед ней жаровни и бочки, за ней дворы до стены
/** Половина ширины площади перед Аркой: здесь домов нет */
export const SLUM_PLAZA = 32;
/** Лавки первых этажей: вывеска, подпись, цвет букв; red — красный фонарь у двери, horseshoe — неоновая подкова */
export const SLUM_SHOPS: { name: string; sub: string; color: string; red?: boolean; horseshoe?: boolean }[] = [
  { name: 'ПОСЛЕДНИЙ ПРИВАЛ', sub: 'гостиница · койка 5 крышек', color: '#ffb347' },
  { name: 'ПАТРОНЫ · ПОЧИНКА', sub: 'отдал вечером — к утру стреляет', color: '#ffd890' },
  { name: 'ВОДА', sub: 'честный литр · фильтр меняли в среду', color: '#4fe0d0' },
  { name: 'РЮМОЧНАЯ «ОБОЧИНА»', sub: 'наливаем с семи утра', color: '#ffb347' },
  { name: 'ЛОМБАРД', sub: 'берём всё, кроме совести', color: '#ffd890' },
  { name: 'КАЗИНО «ПОДКОВА»', sub: 'кости · очко · «однорукий бандит»', color: '#ffb000', horseshoe: true },
  { name: 'НОМЕРА «УЮТ»', sub: 'на час и на ночь · без вопросов', color: '#ff5a3c', red: true },
  { name: 'ПАРИКМАХЕРСКАЯ', sub: 'стрижка, бритьё, зубы не рвём', color: '#d9ccae' },
  { name: 'КОНСЕРВЫ', sub: 'банка без этикетки — сюрприз', color: '#ffd890' },
  { name: 'РАДИОДЕТАЛИ', sub: 'лампы · провод · аккумуляторы', color: '#4fe0d0' },
  { name: 'АПТЕКА №101', sub: 'бинт, йод, антирад', color: '#7cff4f' },
  { name: 'ВИДЕОСАЛОН', sub: 'сегодня: «Завтра — это мы» (опять)', color: '#ff5a3c' },
  { name: 'ТАТУИРОВКИ', sub: 'набьём что угодно, сведём за двойную', color: '#d9ccae' },
  { name: 'ШИНОМОНТАЖ', sub: 'резина с Серпантина', color: '#ffb347' },
];
/** Дома: x, z — центр; ширина, глубина, этажей, лавка (индекс SLUM_SHOPS или -1 — жильё, витрина заколочена) */
export const SLUM_FRONT: [number, number, number, number, number, number][] = (() => {
  const r = rng(4040), out: [number, number, number, number, number, number][] = []; let shop = 0;
  for (let x = P.edge.x0 + 30; x < P.edge.x1 - 12;) {   // у западного края — верхний пост КПП (expo.ts)
    const w = 9 + Math.round(r() * 5), gap = 2 + Math.round(r() * 2), d = 8 + Math.round(r() * 3), f = r() < 0.2 ? 2 : r() < 0.6 ? 3 : 4;
    if (x + w > -SLUM_PLAZA && x < SLUM_PLAZA) { x = SLUM_PLAZA + 2; continue; }
    if (x + w > P.edge.x1 - 12) break;
    out.push([x + w / 2, SLUM_FRONT_Z - d / 2, w, d, f, shop < SLUM_SHOPS.length && r() < 0.8 ? shop++ : -1]);
    x += w + gap;
  }
  return out;
})();
/** Северный ряд фонарей Сто первого: у тротуара напротив просветов между домами, вразбежку с южным (SLUM_LAMPS) и не вплотную к жаровням */
export const SLUM_LAMPS_N: number[] = [-113, -82, -55.5, 49.4, 64.4, 93.5, 123.5];
/** Этаж: первый (лавка) выше остальных */
export const slumFrontH = (floors: number) => 3.8 + (floors - 1) * 3.1;
/** Дворы за домами: кучи хлама (x, z, радиус, высота) и остовы машин (x, z, поворот) */
export const SLUM_HEAPS: [number, number, number, number][] = [[-140, 116, 3, 2.2], [-75, 115.5, 3.4, 2.6], [-48, 116.5, 2.4, 1.8], [52, 116, 3.2, 2.4], [98, 116.5, 2.8, 2], [134, 115.5, 3, 2.4],
  [118, 168, 3.2, 2.4], [127, 176, 2.6, 1.9], [119, 192, 3.4, 2.6], [128, 200, 2.8, 2.0], [120, 207, 2.4, 1.6]];   // свалка Выставки у Котлована (#131): что выкинули сверху, внизу разбирают (prospekt.ts)
export const SLUM_WRECKS: [number, number, number][] = [[-116, 116, 0.15], [-94, 116.5, 1.65], [73, 116, 3.0], [116, 116.5, -0.12], [-144.5, 152.5, 1.5], [126.5, 186.5, 0.4], [117.5, 182, 1.9]];
/** Голос Директора по громкоговорителю: правила Выставки каждый час, с шутками */
export const DIRECTOR_HOURLY = [
  'Говорит Дирекция! Правило номер один: оружие — в камеру хранения. Кто пронёс пистолет — я его не вижу. Пока.',
  'Товарищи посетители! Правило номер два: не драться. Для драк есть Яма, там и билеты дешевле.',
  'Внимание! Фонтан «Дружба» — не касса. Бросайте крышки на удачу, но не ныряйте за ними. Особенно вы, в синем.',
  'Правило номер четыре: не мусорить, не плевать. Уборщик «Метёлка» уже идёт за вами. Он не устаёт. Никогда.',
  'Дорогие гости! Сегодня в «Авроре» — «Завтра — это мы». Билеты в кассе театра. Аплодисменты — бесплатно.',
  'Напоминаю: часы на Шпиле показывают девять сорок семь. Это не поломка. Это традиция!',
  'В зале «Автоматика» — новые автоматы «Спутник». Выигрыш гарантирован! Кому-нибудь. Когда-нибудь.',
  'Колесо обозрения работает! Высота — сорок метров, вид — на всю долину, страховка — за отдельную плату.',
  'Товарищи! Сберкасса меняет крышки на жетоны по честному курсу. Честность курса проверена Дирекцией.',
  'Правило номер три: деньги Выставки — только жетоны. Крышки оставьте для Сто первого километра, там их любят.',
  'Потерявшийся мальчик Вова ждёт маму у Справочного бюро. Вова, тебе сорок лет. Иди домой.',
  'Говорит Дирекция! Если вы слышите это объявление — вы всё ещё в будущем. Поздравляю!',
];
export const DIRECTOR_OPEN = 'Доброе утро, Выставка! Девять ноль-ноль, турникеты открыты. Завтра наступило — снова!';
export const DIRECTOR_CLOSE = 'Правило номер пять: Выставка закрывается в двадцать три ноль-ноль. Спасибо, что были в будущем. Выход — через Арку!';
export const PETRUSHKA_LINES = [
  'Ку-ку! Детки, идите играть! Карусель крутится всю ночь!',
  'Почему такой грустный, товарищ? В комнате смеха все смеются. Все. Всегда.',
  'Хи-хи. Билетик есть? А не нужен! Пойдём со мной, покажу секрет.',
  'Я видел, как ты смотришь на «Комету». Она тоже на тебя смотрит.',
  'Ночью в парке так хорошо! Никто не мешает. Никто не уходит.',
];
export const RECRUITER_LINES = [
  'Союз Южных Общин! Земля, вода и честный труд. Здесь вам только жетоны, а у нас — будущее без счётчиков.',
  'Брат, сестра! Бросай рулетку — бери лопату. Элеватор ждёт рабочие руки.',
  'Директор кормит вас огнями, Зинаида — хлебом. Выбирай сам.',
];
/** Домики Квартала Будущего: центры */
export const FUTURE_HOUSES: [number, number][] = P.houses.rows.flatMap(z => Array.from({ length: P.houses.n }, (_, i) => [P.houses.x0 + i * P.houses.dx, z] as [number, number]));
/** Облик домика: 0 — плоская крыша-козырёк, 1 — крыша-бабочка, 2 — два этажа с балконом. Цвет штукатурки по кругу.
 *  Одинаковые коробки в ряд читались казармой (STYLE §6.8: повтор прячем мелочами) */
export const HOUSE_KIND = (i: number) => [0, 1, 2, 1, 0, 2, 2, 0, 1, 2, 0, 1][i % 12];
export const houseH = (i: number) => HOUSE_KIND(i) === 2 ? 8.4 : P.houses.h;
/** Дворы Квартала (19.12.2026, второй заход): штакетник вдоль улицы от участка до участка, калитка у дорожки (x − 3).
 *  Шезлонг на газоне у каждого второго дома, урна у калитки, урна у каждой скамьи Проспекта — модели Poly Haven, вид — Plateau.tsx */
export const HOUSE_FENCE = (x: number): [number, number][] => { const dx = x - 3, half = P.houses.dx / 2; return [[x - half, dx - 0.8], [dx + 0.8, x + half]]; };   // пролёты штакетника по x, линия z = фасад + 4,2
/** Скамьи у газонов аллеи (вдоль дорожки с чистым отступом от изгороди — #193) и кольцом у карусели Парка: x, z, куда смотрит сидящий (0 — на +z) */
export const PARK_BENCHES: [number, number, number][] = [
  ...[75.5, 80.5, 85.5, 90.5].map(z => [-13.15, z, Math.PI / 2] as [number, number, number]),
  ...[72.6, 75.4, 85.5, 90.5].map(z => [13.15, z, -Math.PI / 2] as [number, number, number]),
  ...Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * Math.PI * 2; return [P.carousel[0] + Math.cos(a) * CAROUSEL_BENCH_R, P.carousel[1] + Math.sin(a) * CAROUSEL_BENCH_R, -a - Math.PI / 2] as [number, number, number]; }),
  ...DIRECTOR_BENCHES,   // у памятника в сквере Дирекции (plateauPark.ts)
];
/** Жители за делом (progress.ts, PROGRESS_FOLK) и вещи при них. Владелец 19.12.2026: «чтобы там чувствовалась жизнь и больше он
 *  не был пустым» — у каждого человека своё дело и своя вещь под рукой: тачка садовника, штатив фотографа, шахматный столик
 *  пенсионеров, лоток газет, мольберт, морозильный ларь, тележка дворника; за Аркой — таз прачки, ящик и коврик старьёвщика,
 *  инструмент механика, бочка водоноса, ящик чистильщика. x, z — местные; ry — куда смотрит лицевая сторона (0 — на +z) */
/** Бочка кваса на площади перед Аркой: центр; кран и полка с кружками — с востока, к дороге */
export const KVASS: [number, number] = [12, 127.4];   // внутри круга толпы у Арки (z 124–131), не на нём
/** Кружка кваса: цена в крышках, сколько лечит, что говорит квасница (по кругу) */
export const KVASS_CUP = { cost: 3, hp: 10, who: 'Квасница Раиса', lines: ['Пей у бочки. Кружку поставь на полку.', 'Холодный. Не торопись, зубы заломит.', 'Следующий. Кружку на полку.'] };
export type FolkProp = 'barrow' | 'tripod' | 'chess' | 'stool' | 'news' | 'easel' | 'cooler' | 'trolley' | 'tub' | 'crate' | 'rug' | 'tools' | 'water' | 'shine' | 'kvass';
export const FOLK_PROPS: [FolkProp, number, number, number][] = [
  ['barrow', -28.4, 86, 0], ['tripod', 7.2, 66.45, -0.35], ['chess', -16.5, -28.5, 0], ['stool', -16.5, -29.7, 0], ['stool', -16.5, -27.3, Math.PI],
  ['news', 33, 34.6, 0], ['easel', -40, 65.3, 0], ['cooler', 51.3, 66.2, Math.PI], ['trolley', -36.05, 36.4, -Math.PI / 2],
  ['tub', 39, 168.4, 0], ['crate', -3, 167.5, -Math.PI / 2], ['rug', -5.1, 167.5, -Math.PI / 2], ['tools', 74.5, 119.6, 0],
  ['water', 2, 195.6, 0], ['crate', 40.6, 223, Math.PI / 2], ['stool', -24, 122, Math.PI / 2], ['shine', -23.2, 122, Math.PI / 2],
  // площадь перед Аркой: бочка с квасом и табурет квасницы у крана
  ['kvass', KVASS[0], KVASS[1], 0], ['stool', KVASS[0] + 2.05, KVASS[1] + 0.2, 0],
];
/** Коробка вещи: ширина и глубина при ry = 0, высота. Коврик плоский — без коробки */
export const FOLK_BOX: Record<FolkProp, [number, number, number] | null> = {
  barrow: [0.7, 1.5, 0.8], tripod: [0.6, 0.6, 1.5], chess: [0.8, 0.8, 0.75], stool: [0.4, 0.4, 0.45], news: [1.4, 0.7, 1.1], easel: [0.8, 0.5, 1.7],
  cooler: [0.9, 0.6, 0.85], trolley: [0.7, 1.1, 1], tub: [0.9, 0.9, 0.45], crate: [0.6, 0.6, 0.42], rug: null, tools: [0.6, 0.35, 0.35], water: [1.4, 2, 1.3], shine: [0.5, 0.4, 0.35], kvass: [3.4, 1.7, 1.65],
};
export const YARD_LOUNGE: [number, number, number][] = FUTURE_HOUSES.filter((_, i) => i % 2 === 0).map(([x, z], k) => [x - 4.4, z + P.houses.d / 2 + 2.2, (k % 3 - 1) * 0.3]);
export const STREET_CANS: [number, number][] = [
  ...FUTURE_HOUSES.map(([x, z]) => [x - 5.4, z + P.houses.d / 2 + 4.7] as [number, number]),
  ...PROSPECT_BENCHES.map(([x, s]) => [x + 1.6, P.prospect.z + s * P.prospect.beds] as [number, number]),
];

// ——— плотность Проспекта (19.12.2026): лавки у Шпиля, террасы, стриженые деревья ———
/** Два двухэтажных дома-лавки по бокам площади Шпиля: первый этаж — витрина с неоном и терраса перед ней */
export const PROSPECT_SHOPS: { x: number; z: number; w: number; d: number; h: number; name: string; sub: string; color: 'pink' | 'cyan' }[] = [
  { x: -16.75, z: 21, w: 8.5, d: 14, h: 8, name: 'КАФЕ «ЛУНА»', sub: 'пломбир · кофе из настоящих зёрен', color: 'pink' },
  { x: 15.75, z: 21, w: 7.5, d: 14, h: 8, name: 'ВОДЫ «РОДНИК»', sub: 'газировка с сиропом · без сиропа — даром', color: 'cyan' },
];
/** Столики под зонтами: x, z (круглый стол на четверых — 1,8 × 1,8 м) */
export const CAFE_TABLES: [number, number][] = [[-20, 30.8], [-13.5, 30.8], [-16.75, 33.6], [13.4, 30.8], [18.1, 30.8], [15.75, 33.6]];
/** Парковые деревья (многоярусные липы, клёны и стройные тополя — #192): полосы перед фасадами, партеры аллеи, сквер Дирекции, дворы Квартала и Парк Чудес */
export const TOPIARY: [number, number][] = [
  ...PARTERRES.filter(([, , z0, z1]) => z1 - z0 < 5).flatMap(([x0, x1, z0, z1]) => { const n = Math.max(1, Math.round((x1 - x0) / 14)); return Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * (i + 0.5) / n, (z0 + z1) / 2] as [number, number]); }),
  [-24.0, 75.0], [-17.2, 75.0], [-24.0, 91.0], [-17.2, 91.0], [17.35, 83.4], [17.35, 92.6],
  [-17, -20], [-9, -20], [-17, -6], [-9, -6],
  ...FUTURE_HOUSES.map(([x, z]) => [x + 3.5, z + P.houses.d / 2 + 2.6] as [number, number]),
  // Парк Чудес по краю у стены и газон за автоматами
  ...[79, 86, 93].map(z => [71.5, z] as [number, number]), ...[-66, -56, -44, -34].map(x => [x, 100] as [number, number]),
  [24.5, 93.2], [52.5, 81], [60, 70.5], [63.5, 89.0],   // раскидистые липы в Парке Чудес (беседка на [67.8, 71.8] свободна)
  ...FUTURE_HOUSES.filter(([x]) => x + P.houses.dx / 2 < P.wall.x1 - 4).map(([x, z]) => [x + P.houses.dx / 2, z - 1] as [number, number]),   // деревья между участками
];

/** Стелы-плакаты по бокам входа на аллею с Проспекта */
export const STELE_X = 8.5, STELE_Z = 70;
/** Турникеты Арки: 12 тумб от x −15 до 15, открыты 4-я, 6-я и 8-я; проход 0,7 м — справа от открытой тумбы (вид — Plateau.tsx makeWall).
 *  Вход — через середину открытых (6-я), выход — через левую (4-я) */
export const TURNSTILES = { n: 12, x0: -15, x1: 15, open: [4, 6, 8] };
export const turnstileX = (i: number) => TURNSTILES.x0 + i * (TURNSTILES.x1 - TURNSTILES.x0) / (TURNSTILES.n - 1);
/** Середина прохода у открытой тумбы i: между тумбой и поручнем соседней */
const turnGap = (i: number) => turnstileX(i) + 0.16 + 0.35;
export const TURN_IN_X = turnGap(6), TURN_OUT_X = turnGap(4);
/** Роторы, что проворачиваются на глазах при проходе (сцена → номер тумбы): их рисует SlumOverhaul.tsx (TurnRotors), не общий кит Арки */
export const TURN_ROTORS: Record<string, number> = { zp_turn_in: 6, zp_turn_out: 4 };
/** Точка E входа у турникетов (мировые): на неё же ведёт метка M11 */
export const TURN_IN_AT = pw(TURN_IN_X, P.wall.z1 + 2.3);
/** Кассы Арки снаружи и будки Справочного бюро и Сберкассы внутри (центры) */
export const ARCH_KASSY: [number, number][] = [[-30, P.wall.z1 + 10], [30, P.wall.z1 + 10]];
export const ARCH_BOOTHS: [number, number][] = [[-26, P.wall.z1 - 12], [26, P.wall.z1 - 12]];
/** Роботы-охранники у Арки: x, z, куда смотрят (внутри — на юг к турникетам, снаружи — на север к очереди) */
export const ROBOT_POSTS: [number, number, number][] = [[-9, P.wall.z1 - 6, Math.PI], [9, P.wall.z1 - 6, Math.PI], [-24, P.wall.z1 + 6, 0], [24, P.wall.z1 + 6, 0]];
/** Ворота Серпантина на западном краю: середина проёма */
/** Вывеска «ПАРК ЧУДЕС» над входом в парк с аллеи — на двух стойках [x, z] */
export const PARK_SIGN: [number, number] = [19.5, 68.6];
/** Вывеска «ТОЛКУЧКА» над входом с улицы: щит 8 × 1,7 м на двух стойках */
export const TOLK_SIGN: [number, number] = [P.tolkuchka.x, P.tolkuchka.z - 16.5];
/** Вывеска «КВАРТАЛ БУДУЩЕГО» над началом ограды первого ряда, на двух стойках (висела в воздухе) */
export const KVARTAL_SIGN: [number, number] = [P.houses.x0 - 4, 0.6];
export const SERP_GATE_Z = P.road.z + 3;
/** Столкновения сектора (мировые координаты). Проёмы: Арка (турникеты пропускают по билету — сценой), ворота павильонов — нет (пока фасады) */
export const PLATEAU_BOXES: Box[] = (() => {
  const out: Box[] = [], E = P.edge, Wl = P.wall, t = Wl.t;
  const box = (x: number, z: number, w: number, d: number, kind: BoxKind, h: number) => out.push(B(x, z, w, d, kind, h));
  // край плато — обрыв
  const zc = Wl.z1 - t / 2;   // южная стена: севернее неё плато уже, обрыв по бокам — на |x| = flank
  for (const s of [-1, 1]) { box(s * (E.x1 + 0.7), (zc + E.z1) / 2, 2.6, E.z1 - zc + 4, 'bound', 8); box(s * (P.flank + 0.7), (E.z0 + zc) / 2, 2.6, zc - E.z0 + 4, 'bound', 8); }
  box(0, E.z0 - 0.7, 2 * P.flank + 4, 2.6, 'bound', 8); box(0, E.z1 + 0.7, E.x1 - E.x0 + 4, 2.6, 'bound', 8);
  // стена Выставки: север, запад, восток, юг с проёмом Арки
  box(0, Wl.z0, Wl.x1 - Wl.x0 + t, t, 'wall', Wl.h);
  box(Wl.x0, (Wl.z0 + Wl.z1) / 2, t, Wl.z1 - Wl.z0, 'wall', Wl.h); box(Wl.x1, (Wl.z0 + Wl.z1) / 2, t, Wl.z1 - Wl.z0, 'wall', Wl.h);   // боковые стены от северной до южной (стояли от z = 0 в обе стороны: у Арки была дыра в пустырь)
  box(P.techGate, Wl.z0 + 1.7, 13, 0.6, 'frame', 8);   // технические ворота на севере (закрыты; вид — Plateau.tsx; не 'wall' — стены Plateau.tsx рисует сам)
  for (const s of [-1, 1]) box(s * STELE_X, STELE_Z, 0.9, 3, 'pillar', 8);   // стелы-плакаты у входа на аллею
  for (const s of [-1, 1]) box(PARK_SIGN[0] + s * 2.6, PARK_SIGN[1] + 0.2, 0.3, 0.3, 'pillar', 4.9);   // стойки вывески «ПАРК ЧУДЕС»
  for (const s of [-1, 1]) box(TOLK_SIGN[0] + s * 3.6, TOLK_SIGN[1] + 0.2, 0.3, 0.3, 'pillar', 5.1);   // стойки вывески «ТОЛКУЧКА»
  for (const s of [-1, 1]) box(KVARTAL_SIGN[0] + s * 3.6, KVARTAL_SIGN[1] - 0.15, 0.3, 0.3, 'pillar', 5.1);   // стойки вывески «КВАРТАЛ БУДУЩЕГО»
  const sw = (P.arch.x0 - E.x0); box(E.x0 + sw / 2, Wl.z1, sw, t, 'wall', Wl.h); box(E.x1 - sw / 2, Wl.z1, sw, t, 'wall', Wl.h);
  // устои Арки и линия турникетов (через неё — только сценой, с билетом; лишняя чёрная арка-рамка убрана — #191)
  for (const s of [-1, 1]) box(s * 20, Wl.z1, 8.3, 8.3, 'pillar', 30);   // по цоколю облицовки (Plateau.tsx)
  box(0, Wl.z1, P.arch.x1 - P.arch.x0, 1.2, 'frame', 2.6);
  for (const [x, z] of ROBOT_POSTS) box(x, z, 1.2, 1.2, 'pillar', 2.8);   // тумбы роботов-охранников (были без столкновений — check:world «насквозь»)
  // кассы снаружи, Справочное бюро Гида-7 и Сберкасса внутри
  // кассы снаружи — стенами с окошком и кассиршей внутри: slums.ts (SLUM_BOXES, #121)
  // будки у Арки изнутри — пустые: задняя стенка, бока и прилавок с окошком на юг, внутри кассир и экскурсовод (legends/progress.ts)
  for (const [kx, kz] of ARCH_BOOTHS) { box(kx, kz - 1.85, 7, 0.3, 'kiosk', 3.4); for (const s of [-1, 1]) box(kx + s * 3.35, kz, 0.3, 4, 'kiosk', 3.4); box(kx, kz + 1.85, 7, 0.3, 'kiosk', 1.05); box(kx + 2.4, kz - 1.2, 1.2, 0.7, 'kiosk', 1); }   // + шкафчик с кассой в углу
  // фонтаны Проспекта и «Дружба», колесо обозрения, карусель, детская площадка — круглое кругом (#134): plateauPark.ts parkBoxes
  out.push(...parkBoxes(P.fountains, P.prospect.z));
  // павильоны (пока — коробки фасадов: внутрь заходят панелью у входа)
  const pav = (p: { x: number; z: number; w: number; d: number; h: number }) => box(p.x, p.z, p.w, p.d, 'pavilion', p.h);
  const Sp = P.spire;
  pav(Sp); box(Sp.x, Sp.z, Sp.tower, Sp.tower, 'tower', Sp.towerH);    // портик с колоннами и торшеры — prospekt.ts (#154)
  pav(P.cosmos); box(P.rocket[0], P.rocket[1], 14 * P.cosmos.s, 14 * P.cosmos.s, 'pillar', 5 * P.cosmos.s);
  // «Изобилие» открыт для входа: стены, проём парадной двери и прилавки торгового зала — prospekt.ts (#094, #129)
  pav(P.aurora); pav(P.automatics); box(P.depot.x, P.depot.z + 0.15, P.depot.w, P.depot.d + 0.3, 'pavilion', P.depot.h);   /* депо: +0,3 м на ворота-жалюзи фасада */ pav(P.health); pav(P.electrodrome);
  { const D = P.depot, ds = D.s; for (let i = 0; i < 3; i++) box(D.x + 47 * ds, D.z + (-10 + i * 8) * ds, 0.6, 0.6, 'frame', (D.h / ds + 3.3) * ds); box(D.x + 47 * ds, D.z - 2 * ds, 3.6 * ds, 22.2 * ds, 'kiosk', 2.95 * ds); }   // мачты пневмопочты и коллектор у земли, куда ныряют трубы
  // Парк Чудес: «Комета» (руина), тир, киоск мороженого; колесо и карусель — выше, в parkBoxes
  // «Комета» — руина горок, её опоры и вагонетка: plateauPark.ts parkBoxes
  box(P.tir[0], P.tir[1], 12 * P.tirS, 4 * P.tirS, 'stall', 2.6); box(P.icecream[0], P.icecream[1], 4, 4, 'kiosk', 3);
  // Квартал Будущего
  FUTURE_HOUSES.forEach(([x, z], i) => box(x, z, P.houses.w, P.houses.d, 'pavilion', houseH(i)));
  for (const [x, z] of FUTURE_HOUSES) for (const [a, b] of HOUSE_FENCE(x)) box((a + b) / 2, z + P.houses.d / 2 + 4.2, b - a, 0.12, 'frame', 1);   // штакетник
  for (const [x, z] of YARD_LOUNGE) box(x, z, 0.9, 1.3, 'bench', 0.7);
  for (const [x, z, a] of PARK_BENCHES) { const c = Math.abs(Math.cos(a)); box(x, z, c > 0.92 ? 2.2 : c < 0.39 ? 0.8 : 1.7, c > 0.92 ? 0.8 : c < 0.39 ? 2.2 : 1.7, 'bench', 0.9); }   // скамья 2,1 м: вдоль оси — узкая коробка, наискось — квадрат
  for (const [x, z] of STREET_CANS) box(x, z, 0.6, 0.6, 'barrel', 0.95);
  for (const [k, x, z, ry] of FOLK_PROPS) { const b = FOLK_BOX[k]; if (!b) continue; const side = Math.abs(Math.sin(ry)) > 0.7; box(x, z, side ? b[1] : b[0], side ? b[0] : b[1], k === 'chess' || k === 'stool' || k === 'crate' ? 'bench' : 'prop', b[2]); }   // вещи жителей
  // кафе «Луна» и «Родник»: зал первого этажа с дверью (#153) — prospekt.ts
  // столик со стульями (outdoor_table_chair_set_01, 0,8 × 1,7 м), повёрнут на i·1,3 рад — как Plateau.tsx (cafe)
  CAFE_TABLES.forEach(([x, z], i) => { const c = Math.abs(Math.cos(i * 1.3)), s = Math.abs(Math.sin(i * 1.3)); box(x, z, 0.8 * c + 1.7 * s, 0.8 * s + 1.7 * c, 'bench', 0.8); });
  for (const [x, z] of TOPIARY) { const t = TREE_TRUNK[treeKind(x, z)]; box(x, z, t, t, 'pillar', 2); }   // ствол: у липы толще, у шара — штамб
  // Сто первый: станция и эстакада монорельса, Толкучка, бар-бетономешалка, Яма, Котлован, клиника, часовня, штаб
  box(P.station.x, P.station.z, P.station.w, P.station.d, 'pavilion', P.station.h);
  for (const x of RAIL_PILLARS) box(x, P.rail.z, 2.2, 2.2, 'pillar', P.rail.h);
  for (const [x, z] of TOLK_STALLS) box(x, z, 5, 3, 'stall', 2.4);
  // мелочь улиц: клумбы и скамьи, столбы фонарей, кадки, бочки, жаровни, фургоны — сквозь них не пройти
  const Pr = P.prospect;
  for (const [x, s] of PROSPECT_BEDS) box(x, Pr.z + s * Pr.beds, 3, 1.4, 'bench', 0.95);   // клумба с кустом поверху
  for (const [x, z] of PARTERRE_VASES) box(x, z, 1.1, 1.1, 'barrel', 1.1);
  for (const s of [-1, 1]) box(P.health.x + s * 2.8, P.health.z + P.health.d / 2 + 2.2, 0.2, 0.2, 'pillar', 3.3);   // стойки козырька «Здоровья»
  for (const [x, s] of PROSPECT_BENCHES) box(x, Pr.z + s * Pr.beds - s * 0.05, 2.2, 0.8, 'bench', 0.9);   // скамья 2,1 × 0,6 м со спинкой
  // остановки трамвая: задняя стеклянная стенка навеса (вид — Plateau.tsx, павильоны вдоль проспекта)
  // трамвай с рельсами и остановками убран (#145, #163): на месте остановок — павильоны отдыха, их столкновения в prospekt.ts
  for (const x of PROSPECT_LAMPS) for (const s of [-1, 1]) box(x, Pr.z + s * Pr.lamps, 0.4, 0.4, 'pillar', 6);
  for (const z of ALLEY_LAMPS) for (const s of [-1, 1]) box(s * ALLEY_LAMP_X, z, 0.4, 0.4, 'pillar', 6);
  for (const z of ALLEY_PLANTS) for (const s of [-1, 1]) box(s * ALLEY_PLANT_X, z, 1, 1, 'barrel', 1.1);
  for (const x of SLUM_LAMPS) box(x, SLUM_LAMP_Z, 0.4, 0.4, 'pillar', 5);
  for (const x of SLUM_LAMPS_N) box(x, FIRE_Z, 0.4, 0.4, 'pillar', 5);
  for (const x of FIRE_BARRELS) box(x, FIRE_Z, 0.9, 0.9, 'barrel', 1);
  for (const [x, z] of CARAVANS) box(x, z, 7, 3.2, 'stall', 2.6);
  for (const [x, z] of POSTER_POSTS) box(x, z, 1.8, 1.8, 'pillar', 3.4);
  box(RECRUITER.x, RECRUITER.z, 0.8, 0.8, 'barrel', 1.8);
  for (const [x, z] of PETRUSHKAS) box(x, z, 1, 1, 'barrel', 2);
  for (const [x, z] of GARLAND_POLES) box(x, z, 0.3, 0.3, 'pillar', 5);
  for (const [x, z, , k] of SLUM_CLUTTER) box(x, z, k === 'cardboard_box_01' ? 0.8 : 1, 1, 'barrel', 1);
  // бар «Сто грамм» (барабан бетономешалки, тамбур, грузовик-кухня) — slums.ts BAR_BOXES (#117)
  const Y = P.yama, hs = Y.s / 2;
  for (const mx of [-1, 1]) for (const mz of [-1, 1]) box(Y.x + mx * (hs + 2), Y.z + mz * (hs + 2), 0.55, 0.55, 'pillar', 10);   // мачты прожекторов по углам Ямы
  box(Y.x, Y.z - hs, Y.s, 0.6, 'fence', 2.8); box(Y.x, Y.z + hs, Y.s, 0.6, 'fence', 2.8); box(Y.x + hs, Y.z, 0.6, Y.s, 'fence', 2.8);
  box(Y.x - hs, Y.z - hs / 2 - 2, 0.6, hs - 4, 'fence', 2.8); box(Y.x - hs, Y.z + hs / 2 + 2, 0.6, hs - 4, 'fence', 2.8);   // проход с запада
  for (const s of [-1, 1]) box(Y.x - hs, Y.z + s * 3.55, 0.55, 0.55, 'pillar', 4.6);   // стойки входной арки вывески «ЯМА» (#187)
  box(Y.x - hs - 1.5, Y.z - 5.6, 1.3, 0.8, 'desk', 0.95);   // стол букмекера у входа в Яму
  // зрительские скамьи-помосты вдоль северной, восточной и южной стен внутри Ямы (с зазором от стен)
  box(Y.x + 1, Y.z - hs + 1.2, Y.s - 6, 1.1, 'bench', 0.85); box(Y.x + 1, Y.z + hs - 1.2, Y.s - 6, 1.1, 'bench', 0.85); box(Y.x + hs - 1.2, Y.z, 1.1, Y.s - 6, 'bench', 0.85);
  box(YAMA_MOLOT[0], YAMA_MOLOT[1], 1.6, 1.4, 'prop', 2.6);   // «Молот» Ладыги в своём углу (Plateau.tsx)
  const K = P.kotlovan, kw = K.x1 - K.x0, kd = K.z1 - K.z0;
  box((K.x0 + K.x1) / 2, K.z0, kw, 0.3, 'fence', 1.8); box((K.x0 + K.x1) / 2, K.z1, kw, 0.3, 'fence', 1.8);   // толщина — по дощатому забору (Prospekt.tsx makeKotlovan), не метр: иначе невидимая стенка вдоль досок
  box(K.x0, (K.z0 + K.z1) / 2, 0.3, kd, 'fence', 1.8); box(K.x1, (K.z0 + K.z1) / 2, 0.3, kd, 'fence', 1.8);
  box((K.x0 + K.x1) / 2, (K.z0 + K.z1) / 2, kw - 2, kd - 2, 'bound', 4);   // яма: внутрь пока не спуститься
  box(P.pipe[0], P.pipe[1], 5, 7, 'pipe', 3.2);
  pav(P.clinic); pav(P.chapel); pav(P.gvozd);
  // лачуги и дома вдоль улицы — в slums.ts (SLUM_BOXES): у части клетушек и у лавок теперь есть вход (#113, slumRooms.ts)
  // дома вдоль улицы, кучи хлама и остовы во дворах
  for (const s of [-1, 1]) box(E.x0 + 2.5, SERP_GATE_Z + s * 5, 0.6, 0.6, 'pillar', 6.4);   // ворота Серпантина
  for (const [x, z, rad, h] of SLUM_HEAPS) box(x, z, rad * 2, rad * 2, 'pile', h);   // куча сложена стенкой (SlumStreet.tsx)
  // остов: чётные — фермерский пикап (2,1 × 5 м), нечётные — песчаный багги (1,7 × 3,7 м, центр сдвинут назад) — как SlumStreet.tsx (i % 2)
  SLUM_WRECKS.forEach(([x, z, a], i) => {
    const [w, l, oz] = i % 2 ? [1.7, 3.7, -0.22] : [2.05, 4.95, 0.07], c = Math.cos(a), s = Math.sin(a);
    box(x + s * oz, z + c * oz, w * Math.abs(c) + l * Math.abs(s), l * Math.abs(c) + w * Math.abs(s), 'wreck', 1.5);
  });
  // пилоны стены: те же, что рисует Plateau.tsx (makeWall), — выступают из стены на полметра
  for (const w of out.filter(b => b.kind === 'wall')) for (const p of wallPylons(w)) out.push({ ...p, kind: 'frame' });
  return out;
})();

const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const at = (x: number, z: number) => pw(x, z);
const I = (id: string, name: string, [x, z]: [number, number], r: number, hold: number, to?: [number, number], extra: Partial<Interactable> = {}): Interactable =>
  ({ id, name, x, z, r, hold, stages: SURF_ST, place: true, ...(to ? { to } : {}), ...extra });

/** Точки E: переходы (zp_*), Арка, и панели города в своих павильонах (zavtra_p_* — открывают терминал Выставки) */
export const PLATEAU_INTERACT: Interactable[] = [
  // Пеших переходов долина ↔ плато нет: въезд только на машине через КПП «Серпантин» (legends/expo.ts, решение Р1)
  // Арка
  I('zp_kassa', 'Касса Арки: суточный билет (100 крышек или 25 жетонов)', at(ARCH_KASSY[0][0], ARCH_KASSY[0][1] + 4.2), 1.8, 0),
  I('zp_kvass', `Бочка «Квас»: кружка за ${KVASS_CUP.cost} крышки`, at(KVASS[0] + 1.1, KVASS[1] + 1.4), 1.5, 0),
  // точки — у самих открытых проходов (#123: точка стояла в 6,5 м перед линией, и у турникета подсказка уже гасла)
  I('zp_turn_in', 'Турникет Арки: войти на Выставку (билет, досмотр оружия)', TURN_IN_AT, 3.3, 0, at(0, P.wall.z1 - 8)),
  I('zp_turn_out', 'Турникет Арки: выйти и забрать вещи из камеры хранения', at(TURN_OUT_X, P.wall.z1 - 2.3), 3.3, 0, at(0, P.wall.z1 + 8)),
  // Парк Чудес (plateauPark.ts, сервер ParkRides.ts): касса колеса у подножия лестницы, дверь нижней кабины на площадке, вход на карусель, качели
  I('zp_wheel_kassa', `Касса колеса обозрения: билет за ${WHEEL_FARE} жетона`, at(WHEEL_KASSA[0], WHEEL_KASSA[1] + 1.7), 1.4, 0),
  I('zp_wheel', 'Колесо обозрения: сесть в кабину (по билету)', at(FERRIS.x, WHEEL_DECK.z0 + 1.1), 1.6, 0, undefined, { y: WHEEL_DECK_Y }),
  I('zp_carousel', 'Прокатиться на карусели', at(CAROUSEL_GATE[0], CAROUSEL_GATE[1]), 2.6, 0),
  ...CAROUSEL_GATES.slice(1).map((g, i) => I(`zp_carousel_${i + 1}`, 'Прокатиться на карусели', at(g[0], g[1]), 2.6, 0)),
  I('zp_swing', 'Качели: покачаться', at(PLAYGROUND.swing[0], PLAYGROUND.swing[1] + 1.9), 1.5, 0),
  I('zp_electro', 'Электродром: сесть в машинку', at(ELECTRO_GATE[0], ELECTRO_GATE[1]), 1.6, 0),
  I('zp_tir', `Тир: пять пулек за ${TIR_FARE} жетон`, at(P.tir[0], P.tir[1] - 2.4), 1.8, 0),
  // окон города больше нет: Сберкасса, экскурсовод и меняла — люди (legends/progress.ts)
  // Z11: решётка старой пусковой шахты у основания ракеты «Космоса» — вход в бак снизу
  I('zq_pit', 'Решётка пусковой шахты: спуститься', at(PIT_GRATE[0], PIT_GRATE[1]), 1.6, 0, [3220 + 3.1, 1], { needs: 'z11_heard', gone: 'z11_done' }),
  // Z06: бой собранного у Ладыги робота против «Молота» (legends/ProgressQuests.ts)
  I('zq_ring', 'Яма: выставить «Метёлку» против «Молота»', at(P.yama.x - 3, P.yama.z), 3, 0, undefined, { needs: 'z06_built', gone: 'z06_done' }),
];

/** Сцены переходов (rides.ts). Точка «to» сцены совпадает с it.to — там сервер ставит героя */
const R = (x: number, y: number, z: number): [number, number, number] => [x, y, z], AX = pw(0, 0)[0], AZ = P.wall.z1;
export const PLATEAU_RIDES: Record<string, Ride> = {
  // без затемнения: герой на глазах проходит открытый турникет (ротор провернётся), на входе — сквозь рамку металлоискателя (#081).
  // Раньше путь шёл по x = 0, то есть сквозь стекло между закрытыми тумбами
  zp_turn_in: { in: 1.6, out: 1.4, from: [R(AX + TURN_IN_X, 0, AZ + 1.8), R(AX + TURN_IN_X, 0, AZ)], to: [R(AX + TURN_IN_X, 0, AZ), R(AX + TURN_IN_X, 0, AZ - 1.2), R(AX, 0, AZ - 2.2), R(AX, 0, AZ - 5), R(AX, 0, AZ - 8)], pose: 'walk', open: true, label: 'Турникет Арки «Прогресс»' },
  zp_turn_out: { in: 1.6, out: 1.4, from: [R(AX + TURN_OUT_X, 0, AZ - 1.8), R(AX + TURN_OUT_X, 0, AZ)], to: [R(AX + TURN_OUT_X, 0, AZ), R(AX + TURN_OUT_X, 0, AZ + 2), R(AX, 0, AZ + 5), R(AX, 0, AZ + 8)], pose: 'walk', open: true, label: 'Турникет Арки на выход' },
};

/** Латунный номерок камеры хранения: пока он у вас, сданные стволы ждут на выходе */
export const PLATEAU_ITEMS: Record<string, ItemDef> = {
  ...PARK_ITEMS,
  zavtra_locker_tag: { id: 'zavtra_locker_tag', name: 'Номерок камеры хранения', cat: 'key', w: 0, price: 0, desc: 'Латунный жетончик с номером ячейки у Арки «Прогресс». Отдайте на выходе — вернут сданное оружие.' },
};
/** Чем можно пройти турникет: суточный билет (его продаёт и сержант КПП), пропуск представителя конструктора, Почётный, пресса, Генеральный */
export const TURNSTILE_PASSES = ['zavtra_vip_pass', 'gen_pass_1', 'press_pass', 'zavtra_ticket', 'expo_guest_pass', 'mission_list'] as const;
/** Без досмотра оружия: Почётный, Генеральный и пресса */
export const NO_FRISK_PASSES = ['zavtra_vip_pass', 'gen_pass_1', 'press_pass'] as const;
/** Выставка закрыта для входа: с 23:00 до 09:00 (Правило 5) */
export const PLATEAU_CLOSED: [string, string] = ['23:00', '09:00'];
/** Внутри стены Выставки (местные координаты) */
export const insideExpo = (x: number, z: number) => inPlateau(x) && Math.abs(x - PLATEAU_X0) < P.wall.x1 && z > P.wall.z0 && z < P.wall.z1;

// ——— толпа: маршруты прохожих (местные координаты). Клиент ведёт по ним людей детерминированно по времени ———
/** Узлы маршрутов: петли по Проспекту, аллее, кварталу и главной улице трущоб */
export const CROWD_LOOPS: { pts: [number, number][]; inside: boolean; n: number }[] = [
  // Проспект: по северной и южной стороне, туда и обратно
  { pts: [[-66, 39], [66, 39], [66, 61], [-66, 61]], inside: true, n: 40 },
  // аллея от Арки к Проспекту вокруг «Дружбы»
  { pts: [[-4, 104], [-4, 101], [-10.2, 96], [-10.2, 76], [-4, 71], [-4, 67], [4, 67], [4, 71], [10.2, 76], [10.2, 96], [4, 101], [4, 104]], inside: true, n: 14 },
  // Парк Чудес вокруг карусели
  { pts: [[22.5, 69.6], [44.5, 69.6], [44.5, 89.2], [22.5, 89.2]], inside: true, n: 12 },
  // Квартал Будущего
  { pts: [[0, 3.1], [66, 3.1], [66, -17.6], [0, -17.6]], inside: true, n: 12 },
  // главная улица Сто первого: от Серпантина к Арке и к Котловану
  { pts: [[-158, 138.5], [150, 138.5], [150, 143.5], [-158, 143.5]], inside: false, n: 20 },
  { pts: [[-20, 124], [20, 124], [20, 131], [-20, 131]], inside: false, n: 8 },
  { pts: [[-51, 155], [-9, 155], [-9, 163], [-51, 163], [-51, 172], [-9, 172], [-9, 180], [-51, 180]], inside: false, n: 10 },   // змейкой по проходам между лотками
];
