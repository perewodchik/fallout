// Город «Прогресс» на Восточном плато (M6.5 П18а): отдельный сектор мира 680 × 740 м — стена Выставки, Арка с турникетами,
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

/** Начало координат сектора: всё ниже — в местных метрах (x — запад→восток, z — север→юг), в мир — плюс X0 */
export const PLATEAU_X0 = 2400;
/** Игрок на плато (а не в долине) — по координате X */
export const inPlateau = (x: number) => x > 1900 && x < 2780;

export const PLATEAU = {
  /** Край плато: дальше обрыв */
  edge: { x0: -340, x1: 340, z0: -55, z1: 470 },
  /** Стена Выставки (внутри — город, снаружи с юга — Сто первый километр). Город сжат вдвое 19.12.2026: 300 × 275 м вместо
   *  600 × 460 — пешком от Арки до Шпиля полторы минуты, павильоны стоят плечом к плечу (docs/locations/progress-v2.md, Р8).
   *  Южная стена идёт от обрыва до обрыва: за боковыми стенами — пустырь, туда не попасть */
  wall: { x0: -150, x1: 150, z0: -45, z1: 230, t: 3, h: 9 },
  /** Технические ворота в северной стене (закрыты) */
  techGate: -110,
  /** Проём Арки в южной стене и линия турникетов */
  arch: { x0: -16, x1: 16, z: 230 },
  /** Проспект Республик: ось и ширина */
  prospect: { z: 120, x0: -140, x1: 140, w: 40, tram: 9.5, walk: 14, beds: 17.5, lamps: 19.5 },   // поперёк: фонтаны |z|<7, колеи, тротуар толпы, клумбы и скамьи, фонари
  /** Аллея от Арки к Проспекту и фонтан «Дружба» */
  alley: { x: 0, w: 24, z0: 140, z1: 226 },
  druzhba: [0, 186] as [number, number],
  /** Чаши фонтанов Проспекта */
  fountains: [-105, -55, 55, 105],
  /** Павильоны: центр, размер, высота (местные метры). Фасады Шпиля, «Космоса» и «Авроры» — в 12–16 м от Проспекта */
  spire: { x: 0, z: 62, w: 44, d: 44, h: 8, tower: 16, towerH: 160 },
  cosmos: { x: -72, z: 68, w: 50, d: 40, h: 14 },
  rocket: [-72, 32] as [number, number],
  izobilie: { x: -124, z: 70, w: 40, d: 36, h: 18 },
  aurora: { x: 72, z: 68, w: 50, d: 40, h: 16 },
  wheel: { x: 124, z: 66, r: 30 },
  automatics: { x: -85, z: 185, w: 70, d: 44, h: 12 },
  park: { x: 85, z: 185 },
  carousel: [62, 172] as [number, number],
  electrodrome: { x: 112, z: 200, w: 36, d: 26, h: 6 },
  depot: { x: -60, z: -28, w: 50, d: 26, h: 10 },
  health: { x: -120, z: 14, w: 36, d: 26, h: 9 },
  /** Квартал Будущего: 2 ряда по 6 домиков за «Авророй» */
  houses: { x0: 20, dx: 22, rows: [16, -12], n: 6, w: 12, d: 10, h: 6 },
  /** Парк Чудес: «Комета» (руина горок), тир, мороженое */
  kometa: [101, 160] as [number, number],
  tir: [66, 206] as [number, number],
  icecream: [84, 156] as [number, number],
  /** Остановки трамвая: центры пар (северная на x − 20, южная на x + 20) */
  stops: [-80, 80],
  /** Сто первый километр */
  station: { x: -230, z: 318, w: 44, d: 16, h: 8 },
  rail: { z: 300, h: 9 },
  tolkuchka: { x: -60, z: 335 },
  bar: { x: -130, z: 392, w: 18, d: 10, h: 7 },
  yama: { x: 40, z: 405, s: 32 },
  kotlovan: { x0: 120, x1: 225, z0: 305, z1: 400 },
  pipe: [114, 342] as [number, number],
  clinic: { x: -20, z: 432, w: 14, d: 10, h: 5 },
  chapel: { x: -205, z: 432, w: 16, d: 24, h: 9 },
  gvozd: { x: 100, z: 448, w: 18, d: 12, h: 6 },
  /** Главная улица трущоб: от Серпантина к Арке (свободна от лачуг) */
  road: { z: 282, w: 16 },
  /** Где выходят с Серпантина, из канализации и с монорельса */
  arriveSerp: [-322, 290] as [number, number],
  arriveSewer: [108, 346] as [number, number],
  arriveRail: [-230, 304] as [number, number],
  /** Где возвращаются в долину (у ворот Выставки на востоке долины) */
  surfSerp: [1454.5, 350] as [number, number],
  surfSewer: [1450.5, 360.5] as [number, number],
  surfRail: [1437.5, 338.5] as [number, number],
};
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

/** Свободные полосы трущоб: здесь лачуг не ставим (улица, площадь Арки, места) */
const SLUM_KEEP: [number, number, number, number][] = [
  [P.edge.x0, P.edge.x1, P.road.z - P.road.w / 2 - 2, P.road.z + P.road.w / 2 + 2],   // главная улица
  [-60, 60, 230, 300],                                                                   // площадь Арки
  [-262, -198, 300, 346],                                                                // станция и караванный двор
  [-340, -198, 295, 305],                                                                // опоры монорельса
  [-96, -24, 312, 362],                                                                  // Толкучка
  [-150, -110, 380, 406],                                                                // бар «Сто грамм»
  [14, 66, 379, 431],                                                                    // Яма
  [98, 236, 296, 410],                                                                   // Котлован и труба
  [-34, -6, 420, 446], [-222, -188, 412, 452], [84, 116, 434, 462],                      // клиника Ады, часовня, штаб Гвоздя
  [-18, 18, 300, 470], [-210, -190, 346, 470], [70, 84, 410, 470],                       // переулки к югу
  [-140, -120, 292, 382], [30, 50, 292, 382], [-280, -264, 292, 470], [250, 266, 292, 470],   // переулки: к бару, к Яме, у краёв
];
/** Лачуги Сто первого: x, z, ширина, глубина, высота. Одна коробка — ряд из 2–4 лачуг, слепленных стенками (рисует клиент по частям) */
export const SLUM_SHACKS: [number, number, number, number, number][] = (() => {
  const r = rng(1010), out: [number, number, number, number, number][] = [];
  for (let z = 304; z < 462; z += 20) for (let x = -318; x < 300; x += 34) {
    const w = 18 + r() * 10, d = 6 + r() * 3, cx = x + w / 2 + r() * 4, cz = z + r() * 5, h = 2.6 + r() * 1.4;
    if (r() < 0.2) continue;   // пустыри
    if (SLUM_KEEP.some(([x0, x1, z0, z1]) => cx + w / 2 > x0 && cx - w / 2 < x1 && cz + d / 2 > z0 && cz - d / 2 < z1)) continue;
    out.push([cx, cz, w, d, h]);
  }
  return out;
})();
/** Лотки Толкучки */
export const TOLK_STALLS: [number, number][] = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) TOLK_STALLS.push([P.tolkuchka.x - 27 + i * 18, P.tolkuchka.z - 16 + j * 16]);
/** Опоры монорельса: от края плато к станции */
export const RAIL_PILLARS: number[] = [-334, -312, -290, -268];
// Мелочь улиц — у неё есть столкновения, поэтому раскладка общая с сервером. Поперёк Проспекта у каждого своя полоса
// (фонтаны |z|<7, колеи, тротуар толпы, клумбы и скамьи, фонари), вдоль клумбы и скамьи чередуются и не встают на фонари
export const PROSPECT_LAMPS: number[] = []; for (let x = -135; x <= 135; x += 18) PROSPECT_LAMPS.push(x);
export const PROSPECT_BEDS: [number, number][] = [], PROSPECT_BENCHES: [number, number][] = [];
for (const s of [-1, 1]) for (let i = 0, x = -132 + (s > 0 ? 6 : 0); x <= 132; i++, x += 9) { if (PROSPECT_LAMPS.some(l => Math.abs(l - x) < 3)) continue; (i % 2 ? PROSPECT_BENCHES : PROSPECT_BEDS).push([x, s]); }
/** аллея от Арки: фонари и кадки не встают в чашу «Дружбы» и друг на друга */
/** Партеры Выставки: газоны с бордюром из стриженых кустов и вазами на углах [x0, x1, z0, z1]. Вид — Plateau.tsx makeGreen, вазы сталкиваются (ниже).
 *  Внизу трава выгоревшая, здесь её поливают — первое неравенство, которое видно у Арки (docs/locations/progress-v2.md) */
export const PARTERRES: [number, number, number, number][] = [
  [-46, -24, 164, 206], [24, 44, 164, 206],                                             // по сторонам аллеи у «Дружбы»
  ...[[-96, -80], [-64, -48], [-21, -7], [7, 21], [48, 64], [80, 96], [-143, -106], [102, 146]].map(([a, b]) => [a, b, 90, 97] as [number, number, number, number]),   // перед фасадами, двери между ними
  [-40, -8, 4, 34],                                                                     // сквер Дирекции за Шпилем
];
/** Вазы партеров: по углу в 1,2 м от края */
export const PARTERRE_VASES: [number, number][] = PARTERRES.flatMap(([x0, x1, z0, z1]) => [[x0 + 1.2, z0 + 1.2], [x1 - 1.2, z0 + 1.2], [x0 + 1.2, z1 - 1.2], [x1 - 1.2, z1 - 1.2]] as [number, number][]);
export const ALLEY_LAMPS: number[] = [], ALLEY_PLANTS: number[] = [];
for (let z = P.alley.z0 + 8; z < 222; z += 12) if (Math.abs(z - P.druzhba[1]) > 24) ALLEY_LAMPS.push(z);   // у «Дружбы» толпа обходит чашу по диагонали — там пусто
for (let z = P.alley.z0 + 14; z < 220; z += 6) if (Math.abs(z - P.druzhba[1]) > 26 && ALLEY_LAMPS.every(l => Math.abs(l - z) > 3)) ALLEY_PLANTS.push(z);
/** Сто первый: фонари и бочки вдоль главной улицы, жаровни, фургоны караванщиков во дворе станции */
export const SLUM_LAMPS: number[] = []; for (let x = -300; x < 300; x += 46) SLUM_LAMPS.push(x);
export const FIRE_BARRELS: number[] = []; for (let x = -294; x < 300; x += 38) if (Math.abs(x) > 62) FIRE_BARRELS.push(x);
export const SLUM_BARRELS: [number, number, number][] = (() => { const r = rng(9), out: [number, number, number][] = []; for (let i = 0; i < 30; i++) { const x = -300 + r() * 600, z = P.road.z + (r() < 0.5 ? -1 : 1) * (8.6 + r()); const near = z > P.road.z ? SLUM_LAMPS : FIRE_BARRELS; if ((Math.abs(x) > 62 || z > P.road.z) && near.every(n => Math.abs(n - x) > 1.6) && out.every(o => Math.hypot(o[0] - x, o[1] - z) > 1)) out.push([x, z, r() * 6]); } return out; })();
export const CARAVANS: [number, number][] = [0, 1, 2, 3].map(i => [-252 + i * 12, 333 + (i % 2) * 6]);

// ——— жизнь города: репродукторы, афиши, вербовщик, «Петрушки», гирлянды, быт трущоб ———
/** Репродукторы висят на каждом третьем фонаре Проспекта и на всех фонарях аллеи */
export const SPEAKERS: [number, number, number][] = [   // x, z, куда смотрит рупор (рад)
  ...PROSPECT_LAMPS.filter((_, i) => i % 3 === 1).flatMap(x => [[x, P.prospect.z - P.prospect.lamps, 0], [x, P.prospect.z + P.prospect.lamps, Math.PI]] as [number, number, number][]),
  ...ALLEY_LAMPS.filter((_, i) => i % 2 === 0).flatMap(z => [[-13, z, Math.PI / 2], [13, z, -Math.PI / 2]] as [number, number, number][]),
];
/** Рекламные тумбы с афишами: за тротуаром Проспекта, по обе стороны */
export const POSTER_POSTS: [number, number][] = [[-130, 143.5], [-62, 143.5], [62, 143.5], [130, 143.5], [-101, 97], [101, 82]];
/** Вербовщик Союза Южных Общин с плакатом — у выхода аллеи на Проспект */
export const RECRUITER = { x: -28, z: 147, yaw: Math.PI, r: 6 };
/** Роботы-аниматоры «Петрушки» Парка Чудес: днём машут, ночью зовут играть */
export const PETRUSHKAS: [number, number, number][] = [[72, 156, 0.6], [100, 174, 0], [70, 186, -0.4]];
/** Гирлянды парка: столбы вокруг карусели и вдоль южной аллеи парка; работает половина лампочек */
export const GARLAND_POLES: [number, number][] = [
  ...Array.from({ length: 8 }, (_, i) => [P.carousel[0] + Math.cos(i / 8 * Math.PI * 2) * 12, P.carousel[1] + Math.sin(i / 8 * Math.PI * 2) * 12] as [number, number]),
  ...[34, 48, 62, 76, 90, 104, 118, 132].map(x => [x, 150.5] as [number, number]),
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
 *  Первый этаж — лавка с вывеской, выше живут. Площадь перед Аркой (|x| < 64) остаётся пустой. */
export const SLUM_FRONT_Z = P.road.z - P.road.w / 2 - 3;   // 271 — линия фасадов: перед ней жаровни и бочки, за ней дворы до стены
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
  for (let x = -312; x < 300;) {
    const w = 12 + Math.round(r() * 8), gap = 3 + Math.round(r() * 3), d = 9 + Math.round(r() * 4), f = r() < 0.2 ? 2 : r() < 0.6 ? 3 : 4;
    if (x + w > -64 && x < 64) { x = 66; continue; }
    if (x + w > 300) break;
    out.push([x + w / 2, SLUM_FRONT_Z - d / 2, w, d, f, shop < SLUM_SHOPS.length && r() < 0.8 ? shop++ : -1]);
    x += w + gap;
  }
  return out;
})();
/** Этаж: первый (лавка) выше остальных */
export const slumFrontH = (floors: number) => 3.8 + (floors - 1) * 3.1;
/** Дворы за домами: кучи хлама (x, z, радиус, высота) и остовы машин (x, z, поворот) */
export const SLUM_HEAPS: [number, number, number, number][] = [[-280, 246, 5, 2.6], [-150, 241, 6, 3.2], [-96, 249, 4, 2], [104, 244, 5.5, 2.8], [196, 248, 4.5, 2.4], [268, 242, 5, 3]];
export const SLUM_WRECKS: [number, number, number][] = [[-232, 250, 0.15], [-188, 238, 1.65], [146, 240, 3.0], [232, 252, -0.12], [-300, 296, 1.5]];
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
/** Скамьи у газонов аллеи (вдоль дорожки, лицом к ней) и кольцом у карусели Парка: x, z, куда смотрит сидящий (0 — на +z) */
export const PARK_BENCHES: [number, number, number][] = [
  ...[-1, 1].flatMap(s => [168, 177, 195, 204].map(z => [s * 22.4, z, s > 0 ? -Math.PI / 2 : Math.PI / 2] as [number, number, number])),
  ...Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * Math.PI * 2; return [P.carousel[0] + Math.cos(a) * 11.5, P.carousel[1] + Math.sin(a) * 11.5, -a - Math.PI / 2] as [number, number, number]; }),
];
export const YARD_LOUNGE: [number, number, number][] = FUTURE_HOUSES.filter((_, i) => i % 2 === 0).map(([x, z], k) => [x - 4.4, z + P.houses.d / 2 + 2.2, (k % 3 - 1) * 0.3]);
export const STREET_CANS: [number, number][] = [
  ...FUTURE_HOUSES.map(([x, z]) => [x - 5.4, z + P.houses.d / 2 + 4.9] as [number, number]),
  ...PROSPECT_BENCHES.map(([x, s]) => [x + 1.6, P.prospect.z + s * P.prospect.beds] as [number, number]),
];

// ——— плотность Проспекта (19.12.2026): лавки у Шпиля, террасы, стриженые деревья ———
/** Два двухэтажных дома-лавки по бокам площади Шпиля: первый этаж — витрина с неоном и терраса перед ней */
export const PROSPECT_SHOPS: { x: number; z: number; w: number; d: number; h: number; name: string; sub: string; color: 'pink' | 'cyan' }[] = [
  { x: -35, z: 72, w: 18, d: 26, h: 8, name: 'КАФЕ «ЛУНА»', sub: 'пломбир · кофе из настоящих зёрен', color: 'pink' },
  { x: 32, z: 72, w: 16, d: 26, h: 8, name: 'ВОДЫ «РОДНИК»', sub: 'газировка с сиропом · без сиропа — даром', color: 'cyan' },
];
/** Столики под зонтами: x, z (круглый стол на четверых — 1,8 × 1,8 м) */
export const CAFE_TABLES: [number, number][] = [[-42, 89.5], [-35, 92.5], [-28, 89.5], [-42, 95.5], [-28, 95.5], [28, 90], [36, 90], [32, 95.5]];
/** Стриженые деревья (шар на штамбе) в газонах: середины полос перед фасадами, аллея, сквер Дирекции, дворы Квартала */
export const TOPIARY: [number, number][] = [
  ...PARTERRES.filter(([, , z0, z1]) => z1 - z0 < 10).flatMap(([x0, x1, z0, z1]) => { const n = Math.max(1, Math.round((x1 - x0) / 14)); return Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * (i + 0.5) / n, (z0 + z1) / 2] as [number, number]); }),
  ...[-1, 1].flatMap(s => [170, 185, 200].map(z => [s * 35, z] as [number, number])),
  [-32, 10], [-16, 10], [-32, 28], [-16, 28],
  ...FUTURE_HOUSES.map(([x, z]) => [x + 4.5, z + P.houses.d / 2 + 2.6] as [number, number]),
  // Парк Чудес по краям и газон за автоматами
  ...[150, 162, 174, 186, 198, 210, 222].map(z => [140, z] as [number, number]), ...[50, 82, 98, 114].map(x => [x, 222] as [number, number]),
  ...[166, 180, 194, 208, 222].map(z => [-140, z] as [number, number]),
  ...[26, 50, 62, 74, 86, 98, 110, 140].map(x => [x, 40] as [number, number]),   // аллея между Кварталом и «Авророй»
  ...FUTURE_HOUSES.filter(([x]) => x + P.houses.dx / 2 < P.wall.x1 - 4).map(([x, z]) => [x + P.houses.dx / 2, z - 1] as [number, number]),   // деревья между участками
];

/** Столкновения сектора (мировые координаты). Проёмы: Арка (турникеты пропускают по билету — сценой), ворота павильонов — нет (пока фасады) */
export const PLATEAU_BOXES: Box[] = (() => {
  const out: Box[] = [], E = P.edge, Wl = P.wall, t = Wl.t;
  const box = (x: number, z: number, w: number, d: number, kind: BoxKind, h: number) => out.push(B(x, z, w, d, kind, h));
  // край плато — обрыв
  box(E.x0 - 1, (E.z0 + E.z1) / 2, 2, E.z1 - E.z0 + 4, 'bound', 8); box(E.x1 + 1, (E.z0 + E.z1) / 2, 2, E.z1 - E.z0 + 4, 'bound', 8);
  box(0, E.z0 - 1, E.x1 - E.x0 + 4, 2, 'bound', 8); box(0, E.z1 + 1, E.x1 - E.x0 + 4, 2, 'bound', 8);
  // стена Выставки: север, запад, восток, юг с проёмом Арки
  box(0, Wl.z0, Wl.x1 - Wl.x0 + t, t, 'wall', Wl.h);
  box(Wl.x0, 0, t, Wl.z1 - Wl.z0, 'wall', Wl.h); box(Wl.x1, 0, t, Wl.z1 - Wl.z0, 'wall', Wl.h);
  box(P.techGate, Wl.z0 + 1.7, 13, 0.6, 'frame', 8);   // технические ворота на севере (закрыты; вид — Plateau.tsx; не 'wall' — стены Plateau.tsx рисует сам)
  for (const s of [-1, 1]) box(s * 22, P.prospect.z + 24, 0.9, 3, 'pillar', 8);   // стелы-плакаты на перекрёстке аллеи
  const sw = (P.arch.x0 - E.x0); box(E.x0 + sw / 2, Wl.z1, sw, t, 'wall', Wl.h); box(E.x1 - sw / 2, Wl.z1, sw, t, 'wall', Wl.h);
  // устои Арки и линия турникетов (через неё — только сценой, с билетом)
  for (const s of [-1, 1]) box(s * 20, Wl.z1, 8, 8, 'pillar', 30);
  box(0, Wl.z1, P.arch.x1 - P.arch.x0, 1.2, 'frame', 2.6);
  // кассы снаружи, Справочное бюро Гида-7 и Сберкасса внутри
  box(-30, 240, 7, 4, 'kiosk', 3.2); box(30, 240, 7, 4, 'kiosk', 3.2);
  // будки у Арки изнутри — пустые: задняя стенка, бока и прилавок с окошком на юг, внутри кассир и экскурсовод (legends/progress.ts)
  for (const kx of [-36, 36]) { box(kx, 212.15, 7, 0.3, 'kiosk', 3.4); for (const s of [-1, 1]) box(kx + s * 3.35, 214, 0.3, 4, 'kiosk', 3.4); box(kx, 215.85, 7, 0.3, 'kiosk', 1.05); }
  // Проспект: чаши фонтанов (вода — не пройти, стрелять над ней можно)
  for (const x of P.fountains) box(x, P.prospect.z, 14, 14, 'water', 0.8);
  // фонтан «Дружба» и его скульптура
  box(P.druzhba[0], P.druzhba[1], 26, 26, 'water', 0.9); box(P.druzhba[0], P.druzhba[1], 5, 5, 'pillar', 12);
  // павильоны (пока — коробки фасадов: внутрь заходят панелью у входа)
  const pav = (p: { x: number; z: number; w: number; d: number; h: number }) => box(p.x, p.z, p.w, p.d, 'pavilion', p.h);
  pav(P.spire); box(P.spire.x, P.spire.z, P.spire.tower, P.spire.tower, 'tower', P.spire.towerH); for (const s of [-1, 1]) box(P.spire.x + s * 7.2, P.spire.z + P.spire.d / 2 + 0.62, 0.6, 1.2, 'pillar', 5);   // пилоны портала
  pav(P.cosmos); box(P.rocket[0], P.rocket[1], 14, 14, 'pillar', 5);
  pav(P.izobilie); pav(P.aurora); pav(P.automatics); pav(P.depot); pav(P.health); pav(P.electrodrome);
  for (let i = 0; i < 3; i++) box(P.depot.x + 47, P.depot.z - 10 + i * 8, 0.6, 0.6, 'frame', P.depot.h + 3.3);   // мачты пневмопочты
  // Колесо обозрения: четыре наклонные ноги
  // по коробке на каждую наклонную ногу (низ у x = ±9, z = ±5), а не глухой блок 3 × 12 между ними
  for (const s of [-1, 1]) for (const f of [-1, 1]) box(P.wheel.x + s * 8, P.wheel.z + f * 4.7, 2.6, 1.4, 'frame', 8);
  box(P.wheel.x, P.wheel.z + 12, 6, 4, 'kiosk', 3);
  // Парк Чудес: карусель, «Комета» (руина), тир, киоск мороженого
  // карусель круглая (радиус 7,6): крест из двух прямоугольников вместо квадрата 16 × 16 с невидимыми углами
  box(P.carousel[0], P.carousel[1], 15.2, 10.6, 'pavilion', 3.5); box(P.carousel[0], P.carousel[1], 10.6, 15.2, 'pavilion', 3.5);
  // «Комета»: балка на шести стойках и вторая на одной — сталкиваются стойки, под балками проходят (раньше сплошная невидимая стена)
  const [kx, kz] = P.kometa; for (let i = 0; i < 6; i++) box(kx + 3 + i * 5, kz, 0.6, 0.6, 'frame', 7); box(kx + 29, kz + 12, 0.6, 0.6, 'frame', 4.5);
  box(P.tir[0], P.tir[1], 12, 4, 'stall', 2.6); box(P.icecream[0], P.icecream[1], 4, 4, 'kiosk', 3);
  // Квартал Будущего
  FUTURE_HOUSES.forEach(([x, z], i) => box(x, z, P.houses.w, P.houses.d, 'pavilion', houseH(i)));
  for (const [x, z] of FUTURE_HOUSES) for (const [a, b] of HOUSE_FENCE(x)) box((a + b) / 2, z + P.houses.d / 2 + 4.2, b - a, 0.12, 'frame', 1);   // штакетник
  for (const [x, z] of YARD_LOUNGE) box(x, z, 0.9, 1.3, 'bench', 0.7);
  for (const [x, z, a] of PARK_BENCHES) { const c = Math.abs(Math.cos(a)); box(x, z, c > 0.92 ? 2.2 : c < 0.39 ? 0.8 : 1.7, c > 0.92 ? 0.8 : c < 0.39 ? 2.2 : 1.7, 'bench', 0.9); }   // скамья 2,1 м: вдоль оси — узкая коробка, наискось — квадрат
  for (const [x, z] of STREET_CANS) box(x, z, 0.6, 0.6, 'barrel', 0.95);
  for (const sh of PROSPECT_SHOPS) box(sh.x, sh.z, sh.w, sh.d, 'pavilion', sh.h);
  for (const [x, z] of CAFE_TABLES) box(x, z, 1.5, 1.5, 'bench', 0.8);   // стол и три табурета вокруг (круг ⌀2 м)
  for (const [x, z] of TOPIARY) box(x, z, 0.4, 0.4, 'pillar', 2);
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
  for (const x of P.stops) for (const s of [-1, 1]) box(x + s * 20, Pr.z + s * (Pr.tram + 2.5), 8, 0.1, 'frame', 2.8);
  for (const x of PROSPECT_LAMPS) for (const s of [-1, 1]) box(x, Pr.z + s * Pr.lamps, 0.4, 0.4, 'pillar', 6);
  for (const z of ALLEY_LAMPS) for (const s of [-1, 1]) box(s * 13, z, 0.4, 0.4, 'pillar', 6);
  for (const z of ALLEY_PLANTS) for (const s of [-1, 1]) box(s * 11, z, 1, 1, 'barrel', 1.1);
  for (const x of SLUM_LAMPS) box(x, P.road.z + 9.5, 0.4, 0.4, 'pillar', 5);
  for (const x of FIRE_BARRELS) box(x, P.road.z - 9, 0.9, 0.9, 'barrel', 1);
  for (const [x, z] of CARAVANS) box(x, z, 7, 3.2, 'stall', 2.6);
  for (const [x, z] of POSTER_POSTS) box(x, z, 1.8, 1.8, 'pillar', 3.4);
  box(RECRUITER.x, RECRUITER.z, 0.8, 0.8, 'barrel', 1.8);
  for (const [x, z] of PETRUSHKAS) box(x, z, 1, 1, 'barrel', 2);
  for (const [x, z] of GARLAND_POLES) box(x, z, 0.3, 0.3, 'pillar', 5);
  for (const [x, z, , k] of SLUM_CLUTTER) box(x, z, k === 'cardboard_box_01' ? 0.8 : 1, 1, 'barrel', 1);
  box(P.bar.x, P.bar.z, P.bar.w, P.bar.d, 'pavilion', P.bar.h);
  box(P.bar.x + P.bar.w / 2 + 2.5, P.bar.z, 4, P.bar.d - 1, 'prop', 3.6);   // кабина грузовика у бара
  const Y = P.yama, hs = Y.s / 2;
  box(Y.x, Y.z - hs, Y.s, 0.6, 'fence', 1.6); box(Y.x, Y.z + hs, Y.s, 0.6, 'fence', 1.6); box(Y.x + hs, Y.z, 0.6, Y.s, 'fence', 1.6);
  box(Y.x - hs, Y.z - hs / 2 - 3, 0.6, hs - 6, 'fence', 1.6); box(Y.x - hs, Y.z + hs / 2 + 3, 0.6, hs - 6, 'fence', 1.6);   // проход с запада
  const K = P.kotlovan, kw = K.x1 - K.x0, kd = K.z1 - K.z0;
  box((K.x0 + K.x1) / 2, K.z0, kw, 1, 'fence', 1.8); box((K.x0 + K.x1) / 2, K.z1, kw, 1, 'fence', 1.8);
  box(K.x0, (K.z0 + K.z1) / 2, 1, kd, 'fence', 1.8); box(K.x1, (K.z0 + K.z1) / 2, 1, kd, 'fence', 1.8);
  box((K.x0 + K.x1) / 2, (K.z0 + K.z1) / 2, kw - 2, kd - 2, 'bound', 4);   // яма: внутрь пока не спуститься
  box(P.pipe[0], P.pipe[1], 5, 7, 'pipe', 3.2);
  pav(P.clinic); pav(P.chapel); pav(P.gvozd);
  for (const [x, z, w, d, h] of SLUM_SHACKS) box(x, z, w, d, 'shack', h);
  // дома вдоль улицы, кучи хлама и остовы во дворах
  for (const s of [-1, 1]) box(E.x0 + 2.5, 289 + s * 6.6, 0.6, 0.6, 'pillar', 6.4);   // ворота Серпантина
  for (const [x, z, w, d, f] of SLUM_FRONT) box(x, z, w, d, 'pavilion', slumFrontH(f) + 0.6);
  for (const [x, z, rad, h] of SLUM_HEAPS) box(x, z, rad * 2, rad * 2, 'pile', h);   // куча сложена стенкой (SlumStreet.tsx)
  for (const [x, z, a] of SLUM_WRECKS) { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); box(x, z, 2 * c + 4.6 * s, 4.6 * c + 2 * s, 'wreck', 1.5); }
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
  I('zp_kassa', 'Касса Арки: суточный билет (100 крышек или 25 жетонов)', at(-30, 244.2), 1.8, 0),
  I('zp_turn_in', 'Турникет Арки: войти на Выставку (билет, досмотр оружия)', at(0, 236.5), 3, 0, at(0, 222)),
  I('zp_turn_out', 'Турникет Арки: выйти и забрать вещи из камеры хранения', at(0, 223.5), 3, 0, at(0, 238)),
  // окон города больше нет: Сберкасса, экскурсовод и меняла — люди (legends/progress.ts)
];

/** Сцены переходов (rides.ts). Точка «to» сцены совпадает с it.to — там сервер ставит героя */
const R = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
export const PLATEAU_RIDES: Record<string, Ride> = {
  zp_turn_in: { in: 1.6, out: 1.4, from: [R(pw(0, 0)[0], 0, 233.5), R(pw(0, 0)[0], 0, 230)], to: [R(pw(0, 0)[0], 0, 228), R(pw(0, 0)[0], 0, 225), R(pw(0, 0)[0], 0, 222)], pose: 'walk', label: 'Турникет Арки «Прогресс»' },
  zp_turn_out: { in: 1.6, out: 1.4, from: [R(pw(0, 0)[0], 0, 226.5), R(pw(0, 0)[0], 0, 230)], to: [R(pw(0, 0)[0], 0, 232), R(pw(0, 0)[0], 0, 235), R(pw(0, 0)[0], 0, 238)], pose: 'walk', label: 'Турникет Арки на выход' },
};

/** Латунный номерок камеры хранения: пока он у вас, сданные стволы ждут на выходе */
export const PLATEAU_ITEMS: Record<string, ItemDef> = {
  zavtra_locker_tag: { id: 'zavtra_locker_tag', name: 'Номерок камеры хранения', cat: 'key', w: 0, price: 0, desc: 'Латунный жетончик с номером ячейки у Арки «Прогресс». Отдайте на выходе — вернут сданное оружие.' },
};
/** Чем можно пройти турникет: суточный билет (его продаёт и сержант КПП), пропуск представителя конструктора, Почётный, пресса, Генеральный */
export const TURNSTILE_PASSES = ['zavtra_vip_pass', 'gen_pass_1', 'press_pass', 'zavtra_ticket', 'expo_guest_pass'] as const;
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
  { pts: [[-136, 106], [136, 106], [136, 134], [-136, 134]], inside: true, n: 56 },
  // аллея от Арки к Проспекту вокруг «Дружбы»
  { pts: [[-8, 218], [-8, 210], [-20, 202], [-20, 170], [-8, 162], [-8, 144], [8, 144], [8, 162], [20, 170], [20, 202], [8, 210], [8, 218]], inside: true, n: 18 },
  // Парк Чудес и площадь перед автоматами
  { pts: [[20, 148], [96, 148], [86, 184], [60, 199], [20, 199]], inside: true, n: 20 },
  { pts: [[-14, 152], [-146, 152], [-146, 159], [-14, 159]], inside: true, n: 12 },
  // Квартал Будущего
  { pts: [[5, 29.5], [145, 29.5], [145, 1], [5, 1]], inside: true, n: 14 },
  // главная улица Сто первого: от Серпантина к Арке и к Котловану
  { pts: [[-320, 282], [300, 282], [300, 288], [-320, 288]], inside: false, n: 26 },
  { pts: [[-40, 250], [40, 250], [40, 270], [-40, 270]], inside: false, n: 10 },
  { pts: [[-92, 314], [-28, 314], [-28, 327], [-92, 327], [-92, 343], [-28, 343], [-28, 360], [-92, 360]], inside: false, n: 12 },   // змейкой по проходам между лотками
];
