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
  edge: { x0: -340, x1: 340, z0: -270, z1: 470 },
  /** Стена Выставки (внутри — город, снаружи с юга — Сто первый километр) */
  wall: { x0: -300, x1: 300, z0: -230, z1: 230, t: 3, h: 9 },
  /** Проём Арки в южной стене и линия турникетов */
  arch: { x0: -16, x1: 16, z: 230 },
  /** Проспект Республик: ось и ширина */
  prospect: { z: 0, x0: -280, x1: 280, w: 40, tram: 9.5, walk: 14, beds: 17.5, lamps: 19.5 },   // поперёк: фонтаны |z|<7, колеи, тротуар толпы, клумбы и скамьи, фонари
  /** Аллея от Арки к Проспекту и фонтан «Дружба» */
  alley: { x: 0, w: 24, z0: 20, z1: 226 },
  druzhba: [0, 110] as [number, number],
  /** Чаши фонтанов Проспекта */
  fountains: [-210, -140, -70, 70, 140, 210],
  /** Павильоны: центр, размер, высота (местные метры) */
  spire: { x: 0, z: -90, w: 50, d: 50, h: 8, tower: 16, towerH: 160 },
  cosmos: { x: -110, z: -80, w: 56, d: 44, h: 14 },
  rocket: [-110, -118] as [number, number],
  izobilie: { x: -220, z: -75, w: 60, d: 50, h: 18 },
  aurora: { x: 110, z: -80, w: 60, d: 44, h: 16 },
  wheel: { x: 220, z: -80, r: 30 },
  automatics: { x: -170, z: 110, w: 90, d: 60, h: 12 },
  park: { x: 170, z: 110 },
  carousel: [135, 80] as [number, number],
  electrodrome: { x: 205, z: 135, w: 40, d: 30, h: 6 },
  depot: { x: -200, z: -170, w: 70, d: 40, h: 10 },
  health: { x: 255, z: -170, w: 40, d: 30, h: 9 },
  /** Квартал Будущего: 3 ряда по 8 домиков */
  houses: { x0: 30, dx: 24, rows: [-145, -175, -205], n: 8, w: 12, d: 10, h: 6 },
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
export const PROSPECT_LAMPS: number[] = []; for (let x = -270; x <= 270; x += 18) PROSPECT_LAMPS.push(x);
export const PROSPECT_BEDS: [number, number][] = [], PROSPECT_BENCHES: [number, number][] = [];
for (const s of [-1, 1]) for (let i = 0, x = -264 + (s > 0 ? 6 : 0); x <= 264; i++, x += 12) { if (PROSPECT_LAMPS.some(l => Math.abs(l - x) < 3)) continue; (i % 2 ? PROSPECT_BENCHES : PROSPECT_BEDS).push([x, s]); }
/** аллея от Арки: фонари и кадки не встают в чашу «Дружбы» и друг на друга */
export const ALLEY_LAMPS: number[] = [], ALLEY_PLANTS: number[] = [];
for (let z = 30; z < 222; z += 16) if (Math.abs(z - P.druzhba[1]) > 15) ALLEY_LAMPS.push(z);
for (let z = 38; z < 220; z += 12) if (Math.abs(z - P.druzhba[1]) > 32 && ALLEY_LAMPS.every(l => Math.abs(l - z) > 5)) ALLEY_PLANTS.push(z);
/** Сто первый: фонари и бочки вдоль главной улицы, жаровни, фургоны караванщиков во дворе станции */
export const SLUM_LAMPS: number[] = []; for (let x = -300; x < 300; x += 46) SLUM_LAMPS.push(x);
export const FIRE_BARRELS: number[] = []; for (let x = -294; x < 300; x += 38) if (Math.abs(x) > 62) FIRE_BARRELS.push(x);
export const SLUM_BARRELS: [number, number, number][] = (() => { const r = rng(9), out: [number, number, number][] = []; for (let i = 0; i < 30; i++) { const x = -300 + r() * 600, z = P.road.z + (r() < 0.5 ? -1 : 1) * (8.6 + r()); const near = z > P.road.z ? SLUM_LAMPS : FIRE_BARRELS; if ((Math.abs(x) > 62 || z > P.road.z) && near.every(n => Math.abs(n - x) > 1.6) && out.every(o => Math.hypot(o[0] - x, o[1] - z) > 1)) out.push([x, z, r() * 6]); } return out; })();
export const CARAVANS: [number, number][] = [0, 1, 2, 3].map(i => [-252 + i * 12, 333 + (i % 2) * 6]);

// ——— жизнь города: репродукторы, афиши, вербовщик, «Петрушки», гирлянды, быт трущоб ———
/** Репродукторы висят на каждом третьем фонаре Проспекта и на всех фонарях аллеи */
export const SPEAKERS: [number, number, number][] = [   // x, z, куда смотрит рупор (рад)
  ...PROSPECT_LAMPS.filter((_, i) => i % 3 === 1).flatMap(x => [[x, -P.prospect.lamps, 0], [x, P.prospect.lamps, Math.PI]] as [number, number, number][]),
  ...ALLEY_LAMPS.filter((_, i) => i % 2 === 0).flatMap(z => [[-13, z, Math.PI / 2], [13, z, -Math.PI / 2]] as [number, number, number][]),
];
/** Рекламные тумбы с афишами: за тротуаром Проспекта, по обе стороны */
export const POSTER_POSTS: [number, number][] = [-245, -175, -105, -35, 35, 105, 175, 245].flatMap(x => [[x, 25], [x + 20, -25]] as [number, number][]);
/** Вербовщик Союза Южных Общин с плакатом — у выхода аллеи на Проспект */
export const RECRUITER = { x: -28, z: 27, yaw: Math.PI, r: 6 };
/** Роботы-аниматоры «Петрушки» Парка Чудес: днём машут, ночью зовут играть */
export const PETRUSHKAS: [number, number, number][] = [[152, 94, 0.6], [180, 112, 0], [206, 112, -0.4]];
/** Гирлянды парка: столбы вокруг карусели и вдоль южной аллеи парка; работает половина лампочек */
export const GARLAND_POLES: [number, number][] = [
  ...Array.from({ length: 8 }, (_, i) => [P.carousel[0] + Math.cos(i / 8 * Math.PI * 2) * 12, P.carousel[1] + Math.sin(i / 8 * Math.PI * 2) * 12] as [number, number]),
  ...[150, 164, 178, 192, 206, 220, 234, 248].map(x => [x, 58] as [number, number]),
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
  box(-200, Wl.z0 + 1.7, 13, 0.6, 'frame', 8);   // технические ворота на севере (закрыты; вид — Plateau.tsx; не 'wall' — стены Plateau.tsx рисует сам)
  for (const s of [-1, 1]) box(s * 22, 24, 0.9, 3, 'pillar', 8);   // стелы-плакаты на перекрёстке аллеи
  const sw = (P.arch.x0 - Wl.x0); box(Wl.x0 + sw / 2 - t / 2, Wl.z1, sw + t, t, 'wall', Wl.h); box(Wl.x1 - sw / 2 + t / 2, Wl.z1, sw + t, t, 'wall', Wl.h);
  // устои Арки и линия турникетов (через неё — только сценой, с билетом)
  for (const s of [-1, 1]) box(s * 20, Wl.z1, 8, 8, 'pillar', 30);
  box(0, Wl.z1, P.arch.x1 - P.arch.x0, 1.2, 'frame', 2.6);
  // кассы снаружи, Справочное бюро Гида-7 и Сберкасса внутри
  box(-30, 240, 7, 4, 'kiosk', 3.2); box(30, 240, 7, 4, 'kiosk', 3.2);
  box(-36, 214, 7, 4, 'kiosk', 3.4); box(36, 214, 7, 4, 'kiosk', 3.4);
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
  for (let i = 0; i < 6; i++) box(220 + i * 5, 86, 0.6, 0.6, 'frame', 7); box(246, 98, 0.6, 0.6, 'frame', 4.5);
  box(148, 152, 12, 4, 'stall', 2.6); box(118, 136, 4, 4, 'kiosk', 3);
  // Квартал Будущего
  for (const [x, z] of FUTURE_HOUSES) box(x, z, P.houses.w, P.houses.d, 'pavilion', P.houses.h);
  // Сто первый: станция и эстакада монорельса, Толкучка, бар-бетономешалка, Яма, Котлован, клиника, часовня, штаб
  box(P.station.x, P.station.z, P.station.w, P.station.d, 'pavilion', P.station.h);
  for (const x of RAIL_PILLARS) box(x, P.rail.z, 2.2, 2.2, 'pillar', P.rail.h);
  for (const [x, z] of TOLK_STALLS) box(x, z, 5, 3, 'stall', 2.4);
  // мелочь улиц: клумбы и скамьи, столбы фонарей, кадки, бочки, жаровни, фургоны — сквозь них не пройти
  const Pr = P.prospect;
  for (const [x, s] of PROSPECT_BEDS) box(x, s * Pr.beds, 3, 1.4, 'bench', 0.7);
  for (const [x, s] of PROSPECT_BENCHES) box(x, s * Pr.beds, 2.2, 1.8, 'bench', 0.8);
  // остановки трамвая: задняя стеклянная стенка навеса (вид — Plateau.tsx, павильоны вдоль проспекта)
  for (const x of [-180, -60, 60, 180]) for (const s of [-1, 1]) box(x + s * 30, s * (Pr.tram + 2.5), 8, 0.1, 'frame', 2.8);
  for (const x of PROSPECT_LAMPS) for (const s of [-1, 1]) box(x, s * Pr.lamps, 0.4, 0.4, 'pillar', 6);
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
  // долина → плато
  I('zp_up', 'Серпантин на Восточное плато → «Сто первый километр»', P.surfSerp, 2.4, 0, at(...P.arriveSerp)),
  I('zp_sewer_in', 'Спуститься в канализацию → Котлован', P.surfSewer, 1.8, 1.2, at(...P.arriveSewer)),
  I('zp_rail_up', 'Монорельс «Стрела» → станция «Выставка»', P.surfRail, 2.2, 0, at(...P.arriveRail)),
  // плато → долина
  I('zp_down', 'Серпантин вниз, в долину', at(-328, 290), 3.6, 0, P.surfSerp),
  I('zp_sewer_out', 'Труба коллектора → канализация, в долину', at(P.pipe[0] - 4.2, P.pipe[1]), 1.8, 1.2, P.surfSewer),
  I('zp_rail_down', 'Монорельс «Стрела» → в долину', at(-246, 306), 2.2, 0, P.surfRail),
  // Арка
  I('zp_kassa', 'Касса Арки: суточный билет (100 крышек или 25 жетонов)', at(-30, 244.2), 1.8, 0),
  I('zp_turn_in', 'Турникет Арки: войти на Выставку (билет, досмотр оружия)', at(0, 236.5), 3, 0, at(0, 222)),
  I('zp_turn_out', 'Турникет Арки: выйти и забрать вещи из камеры хранения', at(0, 223.5), 3, 0, at(0, 238)),
  // панели Выставки у своих мест
  I('zavtra_p_guide7', 'Справочное бюро · Робот Гид-7', at(-36, 218.2), 1.8, 0),
  I('zavtra_p_sber', 'Сберкасса Выставки · обмен жетонов', at(36, 218.2), 1.8, 0),
  I('zavtra_p_station', 'Станция «Выставка» · миссия Союза', at(-214, P.station.z - P.station.d / 2 - 3.6), 2, 0),
  I('zavtra_p_tolk', 'Толкучка · меняла жетонов', at(P.tolkuchka.x, P.tolkuchka.z + 2), 2.2, 0),
];

/** Сцены переходов (rides.ts). Точка «to» сцены совпадает с it.to — там сервер ставит героя */
const R = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
const serpIn = pw(...P.arriveSerp), sewerIn = pw(...P.arriveSewer), railIn = pw(...P.arriveRail);
export const PLATEAU_RIDES: Record<string, Ride> = {
  zp_up: { in: 3.2, out: 2.2, from: [R(1458.5, 0.4, 350), R(1464, 2.5, 348)], to: [R(serpIn[0] - 22, 0, serpIn[1] + 4), R(serpIn[0] - 10, 0, serpIn[1] + 1), R(serpIn[0], 0, serpIn[1])], pose: 'walk', label: 'Серпантин на Восточное плато' },
  zp_down: { in: 3.2, out: 2.2, from: [R(pw(-336, 0)[0], 0, 291), R(pw(-346, 0)[0], -2, 292)], to: [R(1464, 2.5, 348), R(1459, 0.4, 350), R(P.surfSerp[0], 0, P.surfSerp[1])], pose: 'walk', label: 'Серпантин вниз, в долину' },
  zp_sewer_in: { in: 2.6, out: 1.4, from: [R(1450.5, -0.6, 360.8), R(1450.5, -1.6, 361)], to: [R(sewerIn[0] + 3.5, 0.6, sewerIn[1] - 4), R(sewerIn[0] + 1, 0, sewerIn[1] - 1.2), R(sewerIn[0], 0, sewerIn[1])], pose: 'crawl', pose2: 'walk', label: 'Канализация Гранд-Сити → Котлован' },
  zp_sewer_out: { in: 2.6, out: 1.4, from: [R(pw(P.pipe[0] - 2.4, 0)[0], 0.4, P.pipe[1]), R(pw(P.pipe[0], 0)[0], 0.6, P.pipe[1])], to: [R(1450.5, -1.4, 361), R(1450.5, 0, 360.6), R(P.surfSewer[0], 0, P.surfSewer[1])], pose: 'crawl', pose2: 'walk', label: 'Коллектор → канализация, в долину' },
  zp_rail_up: { in: 3.6, out: 1.6, from: [R(1437.5, 0, 336)], to: [R(railIn[0], 0, railIn[1] + 5), R(railIn[0], 0, railIn[1] + 2), R(railIn[0], 0, railIn[1])], pose: 'stand', pose2: 'walk', face: Math.PI, label: 'Монорельс «Стрела» до станции «Выставка»' },
  zp_rail_down: { in: 3.6, out: 1.6, from: [R(pw(-246, 0)[0], 0, 310)], to: [R(1437.5, 0, 336), R(1437.5, 0, 337.5), R(P.surfRail[0], 0, P.surfRail[1])], pose: 'stand', pose2: 'walk', face: 0, label: 'Монорельс «Стрела» в долину' },
  zp_turn_in: { in: 1.6, out: 1.4, from: [R(pw(0, 0)[0], 0, 233.5), R(pw(0, 0)[0], 0, 230)], to: [R(pw(0, 0)[0], 0, 228), R(pw(0, 0)[0], 0, 225), R(pw(0, 0)[0], 0, 222)], pose: 'walk', label: 'Турникет Арки «Прогресс»' },
  zp_turn_out: { in: 1.6, out: 1.4, from: [R(pw(0, 0)[0], 0, 226.5), R(pw(0, 0)[0], 0, 230)], to: [R(pw(0, 0)[0], 0, 232), R(pw(0, 0)[0], 0, 235), R(pw(0, 0)[0], 0, 238)], pose: 'walk', label: 'Турникет Арки на выход' },
};

/** Латунный номерок камеры хранения: пока он у вас, сданные стволы ждут на выходе */
export const PLATEAU_ITEMS: Record<string, ItemDef> = {
  zavtra_locker_tag: { id: 'zavtra_locker_tag', name: 'Номерок камеры хранения', cat: 'key', w: 0, price: 0, desc: 'Латунный жетончик с номером ячейки у Арки «Прогресс». Отдайте на выходе — вернут сданное оружие.' },
};
/** Чем можно пройти турникет: суточный билет, Почётный пропуск, удостоверение прессы, Генеральный пропуск */
export const TURNSTILE_PASSES = ['zavtra_vip_pass', 'gen_pass_1', 'press_pass', 'zavtra_ticket'] as const;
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
  { pts: [[-270, -14], [270, -14], [270, 14], [-270, 14]], inside: true, n: 46 },
  // аллея от Арки к Проспекту вокруг «Дружбы»
  { pts: [[-8, 218], [-8, 140], [-19, 126], [-19, 94], [-8, 80], [-8, 24], [8, 24], [8, 80], [19, 94], [19, 126], [8, 140], [8, 218]], inside: true, n: 22 },
  // Парк Чудес и автоматы
  { pts: [[30, 40], [110, 40], [112, 112], [176, 160], [262, 160], [262, 40], [30, 40]], inside: true, n: 12 },
  { pts: [[-30, 40], [-110, 40], [-110, 150], [-230, 150], [-240, 40], [-30, 40]], inside: true, n: 10 },
  // Квартал Будущего
  { pts: [[18, -130], [220, -130], [220, -160], [18, -160], [18, -190], [220, -190], [220, -222], [18, -222]], inside: true, n: 10 },
  // главная улица Сто первого: от Серпантина к Арке и к Котловану
  { pts: [[-320, 282], [300, 282], [300, 288], [-320, 288]], inside: false, n: 26 },
  { pts: [[-40, 250], [40, 250], [40, 270], [-40, 270]], inside: false, n: 10 },
  { pts: [[-92, 314], [-28, 314], [-28, 327], [-92, 327], [-92, 343], [-28, 343], [-28, 360], [-92, 360]], inside: false, n: 12 },   // змейкой по проходам между лотками
];
