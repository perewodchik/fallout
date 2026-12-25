// Обитаемая пустошь (M6.5): места за пределами старой долины — деревня Сухой Ключ, логово рейдеров «Колесо», город
// Гора Мусора, трейлерный парк Тихая Гавань, рухнувший дирижабль «Буревестник», застава Хмыря и Хутор Пасечника.
// Здесь всё, что нужно и серверу, и клиенту: стены (столкновения), помещения (путь ИИ и укрытие от бури), жители и их
// диалоги, торговцы, контейнеры (свои и чужие), карманы, клетки с пленными, гарнизоны и дороги.
// Вид — apps/client/src/Places.tsx; кражи и розыск — apps/server/src/Towns.ts. Документы — docs/locations/*.md, docs/systems/crime.md
import { S } from './stages.ts';
import { RAD_SPOTS } from './rad.ts';
import { MAILBOXES, POSTMAN_BOOTH, MOWER_RECT, TRAFFIC_POS } from './routine.ts';
import { IZDELIE, IZDELIE_PATH, IZDELIE_FINE, IZDELIE_HUTS, IZDELIE_PROPS, IZDELIE_DWELLERS, IZDELIE_INTERACT, IZDELIE_CONTAINERS, IZDELIE_GUARDS, IZDELIE_DIALOGS } from './legends/izdelie.ts';
import { TAPE_INTERACT } from './legends/tapes.ts';
import { SHOW_HUT, SHOW_PROPS, SHOW_INTERACT } from './legends/show.ts';
import { L03_INTERACT, COURT_PROPS } from './legends/case.ts';
import { L04_INTERACT } from './legends/letters.ts';
import { L06_INTERACT } from './legends/growth.ts';
import { L09_POST_POS, L09_FUEL_POS, MEDNOGORSK_PLACES, MEDNOGORSK_INTERACT } from './legends/mednogorsk.ts';
import { VALLEY_LEGENDS_NPCS, HOMES_INTERACT, HOMES_DIALOGS } from './legends/homes.ts';
import { POST, POST_HUTS } from './legends/post3.ts';
import { ELEVATOR_PATH, UNION_PLACES, UNION_HUTS, UNION_PROPS, UNION_DWELLERS, UNION_INTERACT, UNION_CONTAINERS, UNION_GUARDS, UNION_DIALOGS } from './legends/union.ts';
import { SPOTS, SPOT_PATHS, SPOT_HUTS, SPOT_BOXES, SPOT_CONTAINERS, SPOT_WILD } from './legends/spots.ts';
import { PROP_BOXES } from './placeProps.ts';
import { TREE_BOXES, TREE_INTERACT, TREE_MITRICH } from './legends/bottletree.ts';
import { VOLNA_PEN, VOLNA_HUTS, VOLNA_BOXES, VOLNA_INTERACT, VOLNA_CONTAINERS, VOLNA_WILD, VOLNA_DWELLERS, VOLNA_DIALOGS } from './legends/volna.ts';
import { EFIR_INTERACT, EFIR_DIALOGS } from './legends/efir.ts';
import { M11_INTERACT, M11_DIALOGS } from './legends/m11.ts';
import { TALE_BOXES, TALE_CONTAINERS, TALE_DIALOGS, TALE_DWELLERS, TALE_INTERACT } from './legends/spotTales.ts';
import { TOWN_BOXES, TOWN_FOLK, TOWN_DIALOGS } from './legends/townlife.ts';
import { ZAVTRA_INTERACT, ZAVTRA_GATE_BOXES } from './legends/zavtra.ts';
import { PLATEAU_INTERACT } from './legends/plateau.ts';
import { PROSPEKT_INTERACT } from './legends/prospekt.ts';
import { HALL_DIALOGS, HALL_DWELLERS, HALL_INTERACT } from './legends/halls.ts';
import { EXPO_DIALOGS, EXPO_DWELLERS, EXPO_KPP_BOXES } from './legends/expo.ts';
import { EXPO_ROAD, EXPO_ENTRY_BOXES, EXPO_ENTRY_INTERACT } from './legends/expoEntry.ts';
import { PROGRESS_DIALOGS, PROGRESS_DWELLERS, PROGRESS_FOLK } from './legends/progress.ts';
import { UPRISING_DIALOGS, UPRISING_DWELLERS, UPRISING_EXT, UPRISING_INTERACT } from './legends/uprising.ts';
import { CITY_AFTER_DIALOGS, CITY_AFTER_DWELLERS, CITY_AFTER_EXT } from './legends/cityAfter.ts';
import { CAPER_DIALOGS, CAPER_DWELLERS, CAPER_EXT, CAPER_INTERACT } from './legends/capers.ts';
import { ENTRY_DIALOGS, ENTRY_DWELLERS, ENTRY_EXT, ENTRY_INTERACT, extendTalks } from './legends/entry.ts';
import { OPENING_DIALOGS, OPENING_DWELLERS, OPENING_INTERACT, withOpening } from './legends/opening.ts';
import { SLUM_DIALOGS, SLUM_FOLK } from './legends/slums.ts';
import { VAULT_BOXES, VAULT_INTERACT } from './vaults/vaultsData.ts';
import { FORT, FORT_HUTS, FORT_PROPS, FORT_DWELLERS, FORT_INTERACT, FORT_CONTAINERS, FORT_GUARDS, FORT_GUNNERS, FORT_REGION, PATROL_FOES, FORT_DIALOGS } from './legends/arsenal.ts';
import { V156_DWELLERS, V156_INTERACT, V156_DIALOGS, V156_MITRICH } from './vaults/v156.ts';
import { V189_DWELLERS, V189_INTERACT, V189_DIALOGS } from './vaults/v189.ts';
import { V163_DWELLERS, V163_INTERACT, V163_DIALOGS } from './vaults/v163.ts';
import { V12_DWELLERS, V12_INTERACT } from './vaults/v12.ts';
import { M14_DIALOGS, M14_DWELLERS, M14_INTERACT } from './legends/m14.ts';
import { M09_DIALOGS, M09_DWELLERS, M09_INTERACT } from './legends/m09.ts';
import { H3_DIALOGS, H3_DWELLERS, H3_INTERACT, H3_MARTA, H3_REGIONS } from './legends/h3.ts';
import { H1_DIALOGS, H1_DWELLERS, H1_INTERACT } from './legends/h1.ts';
import { H2_DIALOGS, H2_DWELLERS, H2_INTERACT, H2_MARTA, H2_REGIONS } from './legends/h2.ts';
import { M12_DIALOGS, M12_INTERACT } from './legends/m12.ts';
import { M10_DIALOGS, M10_DWELLERS, M10_INTERACT } from './legends/m10.ts';
import { M13_DIALOGS } from './legends/m13.ts';
import { V174_DWELLERS, V174_INTERACT, V174_DIALOGS } from './vaults/v174.ts';
import { STORY_BOXES, STORY_DWELLERS, STORY_INTERACT, STORY_DIALOGS } from './legends/storyMissions.ts';
import type { Box, BoxKind } from './world.ts';
import type { Interactable, Npc, NpcLook, DlgNode } from './mission.ts';
import type { Container } from './items.ts';

/** Поселения, где действует закон: кража на глазах — розыск, штраф платят старосте */
export type Town = 'klyuch' | 'gora' | 'hutor' | 'izdelie' | 'v156' | 'arsenal' | 'v189' | 'elevator';
export const TOWNS: Record<Town, { name: string; elder: string; fine: number }> = {
  klyuch: { name: 'Сухой Ключ', elder: 'agafya', fine: 100 },
  gora: { name: 'Гора Мусора', elder: 'gaika', fine: 150 },
  hutor: { name: 'Хутор Пасечника', elder: 'efim', fine: 80 },
  izdelie: { name: 'Изделие', elder: 'laptev', fine: IZDELIE_FINE },
  v156: { name: 'Убежище 156', elder: 'v156_vershinin', fine: 120 },
  arsenal: { name: 'Форт «Арсенал-9»', elder: 'voron', fine: 150 },
  v189: { name: 'Убежище 189', elder: 'v189_sema', fine: 100 },
  elevator: { name: 'Пост № 3', elder: 'u_duty', fine: 0 },                  // штрафа нет: дежурный в караульной (union.ts)
};
/** Флаг розыска в поселении (общий для отряда: «синих» запоминают всех вместе) */
export const wantedFlag = (t: Town) => `wanted_${t}`;

/** Места на карте: название при входе, метка на компасе, круг «здесь не устраивать событий» */
export interface WastePlace { id: string; name: string; sub: string; x: number; z: number; r: number; town?: Town }
export const PLACES: WastePlace[] = [
  { id: 'hills', name: 'Солнечные Холмы', sub: 'посёлок. Отбились три дня назад', x: 461, z: 96, r: 45 },
  { id: 'klyuch', name: 'Сухой Ключ', sub: 'деревня у пересохшего колодца', x: 330, z: 554, r: 46, town: 'klyuch' },
  { id: 'wheel', name: 'Колесо', sub: 'логово банды Короля Покрышек', x: 330, z: 0, r: 40 },
  { id: 'gora', name: 'Гора Мусора', sub: 'город, который сам себя собрал', x: 1330, z: 60, r: 62, town: 'gora' },
  { id: 'vault12', name: 'Белый портал', sub: 'дверь в холме, у которой нет ни ржавчины, ни следов', x: 1244, z: -170, r: 20 },
  { id: 'kupol', name: 'Башня «Купол-Строй»', sub: 'контора, которая продавала убежища. Лифт до десятого', x: 970, z: 330, r: 26 },
  { id: 'zenit', name: 'Отель «Зенит»', sub: 'гостиница для гостей Выставки. Гости ещё живут', x: 1336, z: 370, r: 24 },
  { id: 'dam', name: 'Плотина «Ясное»', sub: 'ГЭС, которую не успели включить', x: 1438, z: -240, r: 30 },
  { id: 'harbor', name: 'Тихая Гавань', sub: 'трейлерный парк. Тихо — потому что гули', x: 1010, z: 250, r: 26 },
  { id: 'zeppelin', name: 'Обломки «Буревестника»', sub: 'дирижабль «Купол-Строй»', x: 1260, z: 304, r: 34 },
  { id: 'hmyr', name: 'Застава Хмыря', sub: 'шлагбаум. Проезд — по договорённости', x: 1060, z: 46, r: 18 },
  { id: 'hutor', name: 'Хутор Пасечника', sub: 'мёд, пчёлы и ружьё', x: 1290, z: 600, r: 22, town: 'hutor' },
  { id: 'izdelie', name: 'Посёлок «Изделие»', sub: 'воронка вокруг «Изделия № 7» и Сторожа Тишины', x: IZDELIE.cx, z: IZDELIE.cz, r: IZDELIE.r, town: 'izdelie' },
  { id: 'arsenal', name: 'Форт «Арсенал-9»', sub: 'Орден Стального Купола', x: FORT.x, z: FORT.z, r: 84, town: 'arsenal' },
  ...MEDNOGORSK_PLACES,
  ...UNION_PLACES,
  ...SPOTS.map(({ id, name, sub, x, z, r }) => ({ id, name, sub, x, z, r })),
  { id: 'zavtra', name: 'Врата города «Прогресс»', sub: 'Восточное плато · Выставка-2077', x: 1446, z: 350, r: 22 },
];
/** Где приходит в себя выбывший наверху: ближайшее из безопасных мест, где отряд уже был. Точки — на дороге у входа, а не в центре:
 *  в центре поселений дома и костры. Холмы открыты всегда: через них проходит сюжет */
export const SAFE_SPOTS: { id: string; x: number; z: number; town?: Town }[] = [
  { id: 'hills', x: 490, z: 101 }, { id: 'klyuch', x: 334.5, z: 555, town: 'klyuch' }, { id: 'gora', x: 1286, z: 60, town: 'gora' }, { id: 'hutor', x: 1284.5, z: 606, town: 'hutor' },
  { id: 'izdelie', x: 752.5, z: 8, town: 'izdelie' }, { id: 'arsenal', x: 548, z: 632, town: 'arsenal' }, { id: 'elevator', x: 736, z: 339, town: 'elevator' },
];
/** Флаг «отряд здесь был» */
export const beenFlag = (id: string) => `been_${id}`;
export const placeAt = (x: number, z: number) => PLACES.find(p => Math.hypot(x - p.x, z - p.z) < p.r);

/** Столы бара «Шестерёнка» на Горе Мусора */
export const GEAR_TABLES: [number, number][] = [[1333.2, 73.8], [1341, 73.8], [1332.8, 76.8]];
/** Асфальт к поселениям (кроме шоссе №7): машина идёт по нему на полном ходу */
export const PAVED: [number, number][][] = [
  [[508, 40], [560, 41], [640, 43], [730, 46], [800, 48], [900, 46], [1000, 48], [1060, 48], [1130, 52], [1200, 56], [1276, 60]],   // Восточное шоссе: мимо Изделия и заставы Хмыря к Горе Мусора
  [[604, 610], [700, 640], [800, 650], [900, 640], [1000, 626], [1100, 610], [1200, 596], [1260, 580], [1284, 564]],                // Южная дорога: к Хутору Пасечника
  [[612, 628], [580, 631], [548, 632], [534, 636]],                                                 // съезд с шоссе №7 к воротам форта «Арсенал-9»
  EXPO_ROAD,                                                                                       // Выставочное шоссе: от Горы Мусора к Арке «Прогресса» (#104)
  ELEVATOR_PATH,                                                                                   // к Посту № 3 «Элеватор» (СЮО)
  [[548, 290], [500, 300], [440, 324], [414, 380], [404, 470], [400, 520], [392, 548]],            // Западная дорога: к Сухому Ключу
];
/** Дороги к местам (вид, случайные события, путь машин) — ломаные, как ROAD: сначала асфальт, потом грунтовки */
export const PATHS: [number, number][][] = [
  ...PAVED,
  [[418, 95], [396, 98], [380, 130], [376, 200], [371, 264], [386, 330], [414, 380]],              // старая тропа: Холмы — радиовышка «Волна» — Западная дорога
  [[392, 548], [375, 550], [342, 551], [331, 549.8], [319, 550.2], [308, 552], [296, 552]],                                                            // улица Сухого Ключа
  [[385, 115], [372, 60], [368, 10], [360, 0]],                                                    // к Колесу
  [[1276, 60], [1382, 60], [1412, 110]],                                                          // улица Горы Мусора; дальше к вратам «Прогресса» — асфальт EXPO_ROAD
  [[740, 826], [734, 808], [716, 795], [698, 787]],                                                // от порога Убежища 67 к указателю у шоссе
  [[1276, 60], [1268, 0], [1262, -70], [1250, -130], [1244, -166]],                               // от Восточного шоссе к Убежищу 12
  [[1262, -70], [1310, -120], [1370, -160], [1420, -196], [1431, -218], [1432, -234]],               // к плотине «Ясное»
  [[1000, 48], [990, 130], [972, 190], [984, 216], [1001, 234]],                                   // к Тихой Гавани
  [[972, 190], [948, 280], [930, 380], [922, 450], [930, 530], [914, 590], [900, 640]],            // от Гавани мимо «Ока» на Южную дорогу
  [[1284, 564], [1288, 586]],                                                                      // к Хутору
  [[1428, 296], [1360, 322], [1286, 324]],                                                         // к дирижаблю
  [[1286, 324], [1316, 420], [1304, 500], [1284, 564]],                                            // от дирижабля к Хутору
  IZDELIE_PATH,                                                                                    // к посёлку «Изделие»
  [[296, 552], [283, 590], [300, 660], [340, 700], [374, 712]],                                    // в овраг за Сухим Ключом (Убежище 156)
  [[642, 700], [606, 750], [574, 786], [566, 799], [561, 805]],                                    // к Убежищу 174: мимо валуна, к пульту гермодвери
  [[690, 800], [760, 790], [816, 776], [856, 760]],                                                // к Убежищу 163
  [[1100, 610], [1088, 700], [1096, 800], [1098, 866], [1104, 886], [1111, 888]],                // к Убежищу 189: в обход вестибюля, к его двери с юга
  [[537, 232], [580, 240], [604, 250], [620, 248.6]],                                              // к школе № 1: к парадной двери, а не в глухую стену
  [[534, 636], [503, 636], [499, 645], [499, 654], [489, 656]],          // к форту «Арсенал-9» от шоссе №7
  ...SPOT_PATHS,                                                                                   // к малым местам пустоши
];

// ——— стены и постройки ———
const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h = 3): Box => ({ x, z, w, d, h, kind });
type Side = 'n' | 's' | 'w' | 'e';
/** Стены прямоугольной постройки с дверным проёмом (как дома пригорода) */
function walls(x: number, z: number, w: number, d: number, door: Side, kind: BoxKind, h: number, dw = 1.8): Box[] {
  const out: Box[] = [], t = 0.3, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  for (const s of ['n', 's', 'w', 'e'] as const) {
    const horiz = s === 'n' || s === 's', a0 = horiz ? x0 : z0, a1 = horiz ? x1 : z1, fixed = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1;
    const mid0 = horiz ? x : z, cut = s === door ? [mid0 - dw / 2, mid0 + dw / 2] : null;
    const parts = cut ? [[a0 - t / 2, cut[0]], [cut[1], a1 + t / 2]] : [[a0 - t / 2, a1 + t / 2]];
    for (const [p0, p1] of parts) { const m = (p0 + p1) / 2, len = p1 - p0; out.push(horiz ? B(m, fixed, len, t, kind, h) : B(fixed, m, t, len, kind, h)); }
  }
  return out;
}
/** Постройка: стены, помещение для ИИ (вход через дверь) и укрытие от бури */
export interface Hut { id: string; name?: string; x: number; z: number; w: number; d: number; door: Side; kind: BoxKind; h: number; /** ширина проёма */ dw?: number; town?: Town }
export const HUTS: Hut[] = [
  // Сухой Ключ: северный ряд (двери на юг, к улице z = 112), южный ряд (двери на север), амбар
  { id: 'k_luka', name: 'Дом Луки', x: 305, z: 540, w: 8, d: 7, door: 's', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_mitrich', name: 'Дом Митрича', x: 325, z: 540, w: 8, d: 7, door: 's', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_senka', name: 'Дом Сеньки', x: 345, z: 540, w: 8, d: 7, door: 's', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_south1', x: 315, z: 564, w: 8, d: 7, door: 'n', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_elder', name: 'Изба старосты', x: 335, z: 564, w: 10, d: 8, door: 'n', kind: 'hut', h: 3.4, town: 'klyuch' },
  { id: 'k_south3', x: 355, z: 564, w: 8, d: 7, door: 'n', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_barn', name: 'Амбар', x: 287, z: 539, w: 9, d: 8, door: 's', kind: 'hut', h: 4, town: 'klyuch' },
  // Гора Мусора: южнее улицы z = 60 — медпункт, бар «Шестерёнка», дом Головы
  { id: 'g_clinic', name: 'Медпункт', x: 1302, z: 76, w: 10, d: 8, door: 'n', kind: 'scrap', h: 3, town: 'gora' },
  { id: 'g_bar', name: 'Бар «Шестерёнка»', x: 1337, z: 76, w: 12, d: 9, door: 'n', kind: 'scrap', h: 3.4, town: 'gora' },
  { id: 'g_gaika', name: 'Дом Головы', x: 1364, z: 80, w: 9, d: 8, door: 'n', kind: 'scrap', h: 3.2, town: 'gora' },
  // дирижабль: уцелевшая гондола, вход с юга
  { id: 'z_gondola', name: 'Гондола «Буревестника»', x: 1264, z: 312, w: 10, d: 5, door: 's', kind: 'hull', h: 3 },
  // Колесо: барак налётчиков у южной стены и мастерская у северной — двор у ворот больше не пустырь
  { id: 'w_bunk', name: 'Барак «Колеса»', x: 342, z: -22, w: 8, d: 6, door: 's', kind: 'scrap', h: 2.8 },
  { id: 'w_shop', name: 'Мастерская «Колеса»', x: 346, z: 22, w: 8, d: 6, door: 'n', kind: 'scrap', h: 2.8 },
  // хутор
  { id: 'h_house', name: 'Изба пасечника', x: 1298, z: 606, w: 8, d: 7, door: 'w', kind: 'hut', h: 3, town: 'hutor' },
  // посёлок «Изделие» (M6.5 П1) + павильон «Медь-ТВ» + постройки Союза
  ...IZDELIE_HUTS,
  SHOW_HUT,
  ...UNION_HUTS,
  ...SPOT_HUTS,
  ...VOLNA_HUTS,
  ...FORT_HUTS.map(h => ({ ...h, town: 'arsenal' as Town })),
  ...POST_HUTS.map(h => ({ ...h, town: 'elevator' as Town })),
];

/** Стена из чередующихся машин и покрышек от (ax,az) до (bx,bz), вдоль оси; gaps — проёмы [от, до] по этой оси */
function junkWall(ax: number, az: number, bx: number, bz: number, gaps: [number, number][] = []): Box[] {
  const out: Box[] = [], alongX = az === bz, a0 = alongX ? Math.min(ax, bx) : Math.min(az, bz), a1 = alongX ? Math.max(ax, bx) : Math.max(az, bz), fixed = alongX ? az : ax;
  const runs: [number, number][] = []; let from = a0;
  for (const [g0, g1] of [...gaps].sort((a, b) => a[0] - b[0])) { runs.push([from, g0]); from = g1; }
  runs.push([from, a1]);
  for (const [r0, r1] of runs) {
    let a = r0, i = 0;
    while (r1 - a > 0.1) {
      const car = i++ % 2 === 0, len = Math.min(car ? 5 : 2, r1 - a), kind: BoxKind = car && len >= 3.5 ? 'wreck' : 'tyres';
      const m = a + len / 2, thick = kind === 'wreck' ? 2.2 : 2;
      out.push(alongX ? B(m, fixed, len, thick, kind, kind === 'wreck' ? 1.6 : 2.2) : B(fixed, m, thick, len, kind, kind === 'wreck' ? 1.6 : 2.2));
      a += len;
    }
  }
  return out;
}
/** Стена из листов железа и контейнеров (Гора Мусора) */
function scrapWall(ax: number, az: number, bx: number, bz: number, gaps: [number, number][] = []): Box[] {
  const out: Box[] = [], alongX = az === bz, a0 = alongX ? Math.min(ax, bx) : Math.min(az, bz), a1 = alongX ? Math.max(ax, bx) : Math.max(az, bz), fixed = alongX ? az : ax;
  let from = a0; const runs: [number, number][] = [];
  for (const [g0, g1] of gaps) { runs.push([from, g0]); from = g1; }
  runs.push([from, a1]);
  for (const [r0, r1] of runs) {
    let a = r0, i = 0;
    while (r1 - a > 0.1) {
      const cont = i++ % 3 === 1, len = Math.min(cont ? 6 : 8, r1 - a), kind: BoxKind = cont && len >= 5 ? 'container' : 'scrap', m = a + len / 2, thick = kind === 'container' ? 2.4 : 0.5, h = kind === 'container' ? 2.6 : 3.2;
      out.push(alongX ? B(m, fixed, len, thick, kind, h) : B(fixed, m, thick, len, kind, h));
      a += len;
    }
  }
  return out;
}

/** Колесо: прямоугольник из машин и покрышек, ворота на востоке */
export const WHEEL = { x0: 302, x1: 358, z0: -28, z1: 28, gate: [-3, 3] as [number, number] };
/** Где стоит привратник Ржавый: снаружи, у южного столба ворот, лицом к дороге */
export const WHEEL_RZHAVY: [number, number] = [361.4, -3.9];
/** Застава Хмыря: сам Хмырь перед шлагбаумом и граница самого поста */
export const HMYR_BOSS_POS: [number, number] = [1049.4, 45.8];
export const HMYR_ZONE = { x0: 1052.5, x1: 1074, z0: 32, z1: 62 };
/** Гора Мусора: стены, ворота на западе и востоке, улица z = 60 */
export const GORA = { x0: 1278, x1: 1382, z0: 22, z1: 98, gate: [56, 64] as [number, number] };
/** Вышки Колеса: на площадке — стрелок (высота площадки — fly у raider_tower) */
export const TOWERS: [number, number][] = [[352, -11], [352, 11], [307, -23]];
/** Поля Сухого Ключа (изгородь и грядки) */
export const FIELDS = { x0: 300, x1: 360, z0: 574, z1: 592, gate: 330 };

/** Железные шкафчики тайников (вид — Points.tsx cabinet, 0,72 × 0,44 × 1,5 м; поворот — как у Local: yaw ±π/2 кладёт шкаф поперёк) */
export const PLACE_LOCKERS: { x: number; z: number; yaw: number; color: 'green' | 'cream' | 'teal' }[] = [
  { x: 1287, z: 86.1, yaw: Math.PI, color: 'green' }, { x: 994.6, z: 244.6, yaw: Math.PI / 2, color: 'cream' }, { x: 1017.3, z: 244.6, yaw: -Math.PI / 2, color: 'teal' }];
const lockerBox = (l: typeof PLACE_LOCKERS[number]): Box => { const t = Math.abs(Math.sin(l.yaw)) > 0.5; return B(l.x, l.z, t ? 0.48 : 0.76, t ? 0.76 : 0.48, 'prop', 1.6); };

/** Записки на колышке (вид — Points.tsx note): x, z, поворот */
export const PLACE_NOTES: [number, number, number][] = [[1056, 44, 0.5], [760, -14, -0.4], [1258, 308, Math.PI]];
export const PLACE_BOXES: Box[] = [
  ...PLACE_LOCKERS.map(lockerBox),
  ...PLACE_NOTES.map(([x, z]) => B(x, z, 0.3, 0.3, 'prop', 1.3)), B(956, 489.6, 1.5, 0.7, 'prop', 1.45),   // колышки записок; пульт «Ока» (Points.tsx)
  ...HUTS.flatMap(h => walls(h.x, h.z, h.w, h.d, h.door, h.kind, h.h, h.dw)),
  ...FORT_PROPS,
  // ——— Сухой Ключ ———
  B(325, 553, 1.6, 1.6, 'well', 1.0),                                           // колодец посреди улицы
  B(352, 546.4, 3, 1, 'kiosk', 1.0),                                            // прилавок Луки
  B(337.5, 567.2, 1.4, 0.8, 'locker', 1.1),                                     // сундук старосты
  B(284, 536, 2.4, 1.2, 'crate', 1.2),                                           // закрома в амбаре
  B(302, 537.6, 1.4, 0.8, 'locker', 1.1), B(322, 537.6, 1.4, 0.8, 'locker', 1.1), B(348, 537.6, 1.2, 0.8, 'locker', 1.1),
  // изгородь полей: проход с севера у ворот
  B((FIELDS.x0 + FIELDS.gate - 1.5) / 2, FIELDS.z0, FIELDS.gate - 1.5 - FIELDS.x0, 0.2, 'fence', 1.1), B((FIELDS.gate + 1.5 + FIELDS.x1) / 2, FIELDS.z0, FIELDS.x1 - FIELDS.gate - 1.5, 0.2, 'fence', 1.1),
  B((FIELDS.x0 + FIELDS.x1) / 2, FIELDS.z1, FIELDS.x1 - FIELDS.x0, 0.2, 'fence', 1.1), B(FIELDS.x0, (FIELDS.z0 + FIELDS.z1) / 2, 0.2, FIELDS.z1 - FIELDS.z0, 'fence', 1.1), B(FIELDS.x1, (FIELDS.z0 + FIELDS.z1) / 2, 0.2, FIELDS.z1 - FIELDS.z0, 'fence', 1.1),
  // ——— Колесо ———
  ...junkWall(WHEEL.x0, WHEEL.z0, WHEEL.x1, WHEEL.z0), ...junkWall(WHEEL.x0, WHEEL.z1, WHEEL.x1, WHEEL.z1),
  ...junkWall(WHEEL.x0, WHEEL.z0 + 1.1, WHEEL.x0, WHEEL.z1 - 1.1), ...junkWall(WHEEL.x1, WHEEL.z0 + 1.1, WHEEL.x1, WHEEL.z1 - 1.1, [WHEEL.gate]),
  B(L09_POST_POS.x, L09_POST_POS.z, 1.3, 1.95, 'prop', 2.3),                        // будка привратника с журналом — сбоку от ворот
  B(L09_FUEL_POS.x + 0.4, L09_FUEL_POS.z, 1.7, 4.8, 'prop', 1.6),                   // две цистерны с топливом машин (рисует Points.tsx) — раньше сквозь них проходили
  B(308, 0, 2.4, 3.2, 'tyres', 2.6),                                            // трон из покрышек
  B(322, -18, 4, 3, 'tent', 2.2), B(336, -18, 4, 3, 'tent', 2.2), B(322, 18, 4, 3, 'tent', 2.2), B(336, 18, 4, 3, 'tent', 2.2),
  B(312, -20, 2.6, 2.6, 'cage', 2.4), B(312, 20, 2.6, 2.6, 'cage', 2.4),           // клетки с пленными
  B(312.45, -14.6, 2.3, 4.1, 'cage', 2.3),                                     // пустая клетка с запертой дверцей (Points.tsx)
  B(305.6, 7, 1.4, 0.9, 'locker', 1.0),                                         // сундук Короля
  B(343, -6, 1.2, 1.2, 'crate', 1.0), B(328, 12, 1.2, 1.2, 'crate', 1.0), B(346, 8, 2.4, 1.0, 'tyres', 1.2), B(318, -6, 2.2, 1.0, 'tyres', 1.2),
  ...TOWERS.map(([x, z]) => B(x, z, 1, 1, 'tower', 3.2)),
  // ——— Гора Мусора ———
  ...scrapWall(GORA.x0, GORA.z0, GORA.x1, GORA.z0), ...scrapWall(GORA.x0, GORA.z1, GORA.x1, GORA.z1),
  ...scrapWall(GORA.x0, GORA.z0 + 0.3, GORA.x0, GORA.z1 - 0.3, [GORA.gate]), ...scrapWall(GORA.x1, GORA.z0 + 0.3, GORA.x1, GORA.z1 - 0.3, [GORA.gate]),
  // столбы ворот с перекладиной и вывеской (вид — Places.tsx)
  ...[GORA.x0 - 0.5, GORA.x1 + 0.5].flatMap(x => [GORA.gate[0] - 0.3, GORA.gate[1] + 0.3].map(z => B(x, z, 0.44, 0.44, 'prop', 4.8))),
  B(1297, 52, 3, 1, 'kiosk', 1.0), B(1312, 52, 3, 1, 'kiosk', 1.0), B(1327, 52, 3, 1, 'kiosk', 1.0),          // Винтик, Клёпа, (Рита)
  B(1357, 32, 14, 10, 'pile', 6),                                                // сама Гора: хлам до неба
  B(1342, 40, 6, 2.4, 'container', 2.6), B(1287, 34, 2.4, 6, 'container', 2.6), B(1287, 88, 6, 2.4, 'container', 2.6), B(1317, 90, 6, 2.4, 'container', 2.6), B(1372, 46, 2.4, 6, 'container', 2.6),
  B(1337, 77.6, 6, 0.8, 'prop', 1.1), B(1336.4, 80.14, 4.6, 0.42, 'prop', 2.1),   // стойка бара и полки с бутылками (вид — GearBar.tsx)
  ...GEAR_TABLES.map(([x, z]) => B(x, z, 0.9, 0.9, 'prop', 0.78)), B(1332.3, 79.4, 1.1, 0.7, 'prop', 1.6),   // столы и музыкальный автомат
  B(1306, 79.2, 1.2, 0.7, 'locker', 1.8), B(1367.6, 83.2, 1, 0.8, 'safe', 1.2), B(1340.6, 79.6, 1, 0.6, 'locker', 1.1),
  // ——— Тихая Гавань ———
  B(993, 244, 3, 7, 'trailer', 2.8), B(1001, 247, 3, 7, 'trailer', 2.8), B(1019, 244, 3, 7, 'trailer', 2.8), B(1027, 247, 3, 7, 'trailer', 2.8), B(1010, 262, 7, 3, 'trailer', 2.8),
  B(1016.2, 248.4, 1.0, 0.8, 'crate', 0.8), B(1010.0, 259.8, 1.2, 0.7, 'desk', 0.78), B(1029.0, 256.4, 0.9, 0.7, 'safe', 0.8),
  // ——— «Буревестник» ———
  // оболочка дирижабля 40 × 9 м лежит брюхом (рисует Envelope в Places.tsx по середине коробки hull); столкновения — по сечению эллипсоида, хвост — каркас
  B(1252, 298, 22, 8.8, 'hull', 6.5), B(1266.5, 298, 7, 7, 'prop', 5.5), B(1272, 298, 4, 4.2, 'prop', 3.8), B(1237.5, 298, 7, 7, 'prop', 5.5), B(1233.3, 298, 2.2, 5, 'prop', 4),
  B(1263, 306.7, 1.4, 1.4, 'prop', 1.2), B(1270.4, 312, 2.4, 4.6, 'prop', 3), B(1258.3, 312, 1.4, 3.6, 'prop', 2.4), B(1275, 304, 0.4, 0.4, 'prop', 8),   // мотор в песке, нос и корма гондолы, мачта (рисуют Envelope и GondolaShell в Places.tsx)
  B(1242, 314, 2.4, 6, 'container', 2.6), B(1278, 316, 6, 2.4, 'container', 2.6), B(1274, 288, 2.4, 6, 'container', 2.6),
  B(1267, 311, 1, 0.8, 'safe', 1.2),
  // ——— стоянка Почтаря (Points.tsx: postBooth, повёрнута лицом к дороге): задняя стенка, щиток, тумба для писем (у полок стоит бочка); середина свободна для робота ———
  B(POSTMAN_BOOTH[0] - 0.95, POSTMAN_BOOTH[1], 0.2, 2.8, 'prop', 2.4), B(POSTMAN_BOOTH[0] - 0.74, POSTMAN_BOOTH[1] - 0.86, 0.34, 0.5, 'prop', 1.3), B(POSTMAN_BOOTH[0] + 0.62, POSTMAN_BOOTH[1] - 1.05, 0.44, 0.48, 'prop', 1.05),
  // ——— Застава Хмыря: машины поперёк дороги, будка поста и шлагбаум посередине ———
  B(1053, 41, 2.2, 5, 'wreck', 1.6), B(1053, 55.5, 2.2, 5, 'wreck', 1.6), B(1061, 41.5, 2, 2, 'tyres', 2.2), B(1061, 54.5, 2, 2, 'tyres', 2.2),
  B(1050.6, 43.6, 1.4, 1.4, 'prop', 2.4),
  B(1066, 37, 4, 3, 'tent', 2.2), B(1064.4, 41.6, 1.2, 1.2, 'crate', 1.0),
  // ——— Хутор ———
  B(1300.6, 608.2, 1.2, 0.8, 'locker', 1.1),
  B(1286, 598, 1, 2.6, 'kiosk', 1.0),                                            // стол с мёдом
  // ——— Посёлок «Изделие» (M6.5 П1) ———
  ...scrapWall(IZDELIE.x0, IZDELIE.z0, IZDELIE.x1, IZDELIE.z0),
  ...scrapWall(IZDELIE.x0, IZDELIE.z1, IZDELIE.x1, IZDELIE.z1, [IZDELIE.gate]),
  ...scrapWall(IZDELIE.x0, IZDELIE.z0 + 0.3, IZDELIE.x0, IZDELIE.z1 - 0.3),
  ...scrapWall(IZDELIE.x1, IZDELIE.z0 + 0.3, IZDELIE.x1, IZDELIE.z1 - 0.3),
  ...IZDELIE_PROPS,
  ...SHOW_PROPS, ...COURT_PROPS,
  ...UNION_PROPS.filter(b => !(b.kind === 'shack' && b.x === 655.5 && b.z === 326.5)),
  ...VAULT_BOXES,
  ...SPOT_BOXES, ...TALE_BOXES,
  ...VOLNA_BOXES, ...TREE_BOXES, ...PROP_BOXES,
  ...TOWN_BOXES,
  ...ZAVTRA_GATE_BOXES, ...EXPO_KPP_BOXES, ...EXPO_ENTRY_BOXES,
  ...STORY_BOXES,
];

/** Помещения мест (путь ИИ через дверь; open — двор под открытым небом, от бури не спасает) */
export const PLACE_REGIONS: { id: string; x0: number; x1: number; z0: number; z1: number; door?: [number, number]; out?: [number, number]; open?: boolean }[] = [
  ...H2_REGIONS, ...H3_REGIONS,
  ...HUTS.map(h => {
    const o: [number, number] = h.door === 'n' ? [0, -1] : h.door === 's' ? [0, 1] : h.door === 'w' ? [-1, 0] : [1, 0];
    return { id: h.id, x0: h.x - h.w / 2, x1: h.x + h.w / 2, z0: h.z - h.d / 2, z1: h.z + h.d / 2, door: [h.x + o[0] * h.w / 2, h.z + o[1] * h.d / 2] as [number, number], out: o };
  }),
  { id: 'wheel', x0: WHEEL.x0, x1: WHEEL.x1, z0: WHEEL.z0, z1: WHEEL.z1, door: [WHEEL.x1, 0], out: [1, 0], open: true },
  { id: 'gora', x0: GORA.x0, x1: GORA.x1, z0: GORA.z0, z1: GORA.z1, door: [GORA.x0, 60], out: [-1, 0], open: true },
  { id: 'izdelie', x0: IZDELIE.x0, x1: IZDELIE.x1, z0: IZDELIE.z0, z1: IZDELIE.z1, door: [IZDELIE.cx, IZDELIE.z1], out: [0, 1], open: true },
  FORT_REGION,
  { id: 'volna_pen', x0: VOLNA_PEN.x0, x1: VOLNA_PEN.x1, z0: VOLNA_PEN.z0, z1: VOLNA_PEN.z1, door: VOLNA_PEN.gate, out: [1, 0], open: true },
  { id: 'post3', x0: POST.x0, x1: POST.x1, z0: POST.z0, z1: POST.z1, door: [POST.gate.x, POST.gate.z], out: [-1, 0], open: true },
];

// ——— жители ———
const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.55, ...o });
/** Житель места: разговор (talk — ключ диалога), торговля (shop, at — где стоит покупатель), карманы (pockets) */
export interface Dweller { id: string; name: string; x: number; z: number; yaw: number; town?: Town; look: NpcLook
  talk?: boolean; /** стоит выше земли (гребень плотины) */ y?: number; shop?: string; at?: [number, number]; pockets?: Record<string, number>; /** сколько места за спиной, м: у стены меньше метра */ back?: number; show?: string; gone?: string; /** поза: 'sit' — сидит на высоте sit, м */ idle?: string; sit?: number }
export const DWELLERS: Dweller[] = [
  // Сухой Ключ
  { id: 'agafya', name: 'Староста Агафья', x: 336.5, z: 565.4, yaw: Math.PI, town: 'klyuch', talk: true, pockets: { barn_key: 1, caps: 12 },
    look: L('f', 1, 'Hair_Long', '#c8c0b0', '#5a3a4a', '#d8c8a0', { mood: 'stern', height: 0.94, build: 0.4 }) },
  { id: 'luka', name: 'Фермер Лука', x: 352, z: 545.2, yaw: 0, town: 'klyuch', shop: 'luka', at: [352, 547.6], pockets: { caps: 30, water: 1 },
    look: L('m', 2, 'Hair_SimpleParted', '#6a4a2a', '#6d7a3a', '#c9b28a', { mood: 'smile', beard: true, build: 0.8 }) },
  { id: 'mitrich', name: 'Дед Митрич', x: 327.6, z: 553, yaw: -Math.PI / 2, town: 'klyuch', talk: true, pockets: { clock: 1, caps: 6 },
    look: L('m', 0, 'Hair_Long', '#e8e8e8', '#4a4030', '#8a7a5a', { mood: 'smile', beard: true, height: 0.93, build: 0.3, dirt: 0.7 }) },
  { id: 'senka', name: 'Сенька', x: 318, z: 553.5, yaw: Math.PI / 2, town: 'klyuch', talk: true, show: 'freed_senka',
    look: L('m', 1, 'Hair_Buzzed', '#8a5a2a', '#5a5a3a', '#a8a080', { mood: 'worried', height: 0.88, build: 0.2, dirt: 0.8 }) },
  // Колесо: пленники в клетках (уходят, когда их освободили)
  { id: 'senka_cage', name: 'Сенька (в клетке)', x: 312, z: -20, yaw: Math.PI / 2, look: L('m', 1, 'Hair_Buzzed', '#8a5a2a', '#5a5a3a', '#a8a080', { mood: 'worried', height: 0.88, build: 0.2, dirt: 0.9 }), gone: 'freed_senka' },
  { id: 'rita_cage', name: 'Торговка Рита (в клетке)', x: 312, z: 20, yaw: Math.PI / 2, look: L('f', 3, 'Hair_Long', '#2a1a10', '#8a4a2a', '#e8d7b0', { mood: 'worried', build: 0.5, dirt: 0.8 }), gone: 'freed_rita' },
  // Колесо: привратник у ворот. С ним говорят, а не перекрикиваются через трубу: пароль, кличка пса Сыча, расспросы о лагере
  { id: 'wheel_rzhavy', name: 'Ржавый, привратник «Колеса»', x: WHEEL_RZHAVY[0], z: WHEEL_RZHAVY[1], yaw: Math.PI / 2, talk: true, gone: 'kingDead', pockets: { ammo10: 8, caps: 9 },
    look: L('m', 3, 'Hair_Buzzed', '#3a2410', '#4a3a2a', '#8a3a1a', { mood: 'stern', beard: true, height: 1.03, build: 0.8, dirt: 0.85 }) },
  // Застава Хмыря: начальник заставы стоит у шлагбаума — с ним можно договориться вместо безальтернативной стрельбы
  { id: 'hmyr_boss', name: 'Хмырь, начальник заставы', x: HMYR_BOSS_POS[0], z: HMYR_BOSS_POS[1], yaw: -Math.PI / 2, talk: true, gone: 'hmyr_hostile', pockets: { caps: 35, ammo10: 12 },
    look: L('m', 3, 'Hair_Buzzed', '#2a1d14', '#4d3a2c', '#d8822a', { mood: 'stern', beard: true, height: 1.04, build: 0.85, dirt: 0.8 }) },
  // Гора Мусора
  { id: 'vintik', name: 'Механик Винтик', x: 1297, z: 50.6, yaw: 0, town: 'gora', shop: 'vintik', at: [1297, 53.8], pockets: { spring: 2, ammo10: 12, caps: 25 },
    look: L('m', 3, 'Hair_Buzzed', '#1a1008', '#3a3a3a', '#c9a227', { mood: 'stern', build: 0.6, dirt: 0.8 }) },
  { id: 'klepa', name: 'Старьёвщица Клёпа', x: 1312, z: 50.6, yaw: 0, town: 'gora', shop: 'klepa', at: [1312, 53.8], pockets: { fuse: 1, copper: 2, caps: 18 },
    look: L('f', 0, 'Hair_BuzzedFemale', '#b8322a', '#6a5a3a', '#4a8a8a', { mood: 'smile', build: 0.4 }) },
  { id: 'rita', name: 'Торговка Рита', x: 1327, z: 50.6, yaw: 0, town: 'gora', shop: 'rita', at: [1327, 53.8], show: 'freed_rita',
    look: L('f', 3, 'Hair_Long', '#2a1a10', '#8a4a2a', '#e8d7b0', { mood: 'smile', build: 0.5 }) },
  { id: 'bint', name: 'Фельдшер Бинт', x: 1302, z: 77.6, yaw: Math.PI, town: 'gora', shop: 'bint', at: [1302, 75.6], pockets: { stim: 1, bandage: 1 },
    look: L('m', 1, 'Hair_SimpleParted', '#3a2a1a', '#d8d0c0', '#b8322a', { mood: 'calm', build: 0.3, dirt: 0.2 }) },
  { id: 'lyusya', name: 'Барменша Люся', x: 1337, z: 78.9, yaw: Math.PI, town: 'gora', shop: 'lyusya', at: [1337, 76.2], pockets: { caps: 40, cola: 1 },
    look: L('f', 2, 'Hair_Long', '#d8a050', '#7a2a3a', '#e8d7b0', { mood: 'smile', build: 0.6 }) },
  { id: 'gaika', name: 'Голова Гайка', x: 1364, z: 81.4, yaw: Math.PI, town: 'gora', talk: true, pockets: { safe_key: 1, caps: 20 },
    look: L('f', 4, 'Hair_BuzzedFemale', '#1a1a1a', '#2a4a5a', '#c9a227', { mood: 'stern', height: 1.04, build: 0.7, dirt: 0.3 }) },
  { id: 'osya', name: 'Мальчишка Ося', x: 1347, z: 53, yaw: Math.PI / 2, town: 'gora', talk: true,
    look: L('m', 2, 'Hair_Buzzed', '#3a2a1a', '#6a4a3a', '#a8a080', { mood: 'smile', height: 0.82, build: 0.15, dirt: 0.9 }) },
  // Хутор
  { id: 'efim', name: 'Пасечник Ефим', x: 1287.6, z: 598, yaw: -Math.PI / 2, town: 'hutor', shop: 'efim', at: [1284.6, 598], pockets: { honey: 1, caps: 15 },
    look: L('m', 0, 'Hair_Long', '#b8a888', '#c9b28a', '#5a5040', { mood: 'calm', beard: true, build: 0.7 }) },
  // Посёлок «Изделие» (M6.5 П1), персонажи долины (П13) и Пост «Элеватор» (П15)
  ...IZDELIE_DWELLERS,
  ...VALLEY_LEGENDS_NPCS.filter(n => !n.existingInIzdelie).map(n => ({ id: n.id, name: n.name, x: n.x, z: n.z, yaw: n.yaw, town: n.town, talk: true, look: n.look, pockets: n.pockets, gone: n.gone })),
  ...UNION_DWELLERS,
  ...FORT_DWELLERS,
  // Убежище 156 «Тихий Эфир» (В1): жители внутри (town v156), после совета — у двери и в Сухом Ключе
  ...V156_DWELLERS.map(d => ({ ...d, town: (d.id === 'v156_zahar_out' ? undefined : d.id === 'v156_tamara_klyuch' ? 'klyuch' : 'v156') as Town | undefined })),
  // Убежище 189 «Чёт-Нечет» (В4): жители и гости (town v189; штраф за кражу берёт управляющий Сёма)
  ...V189_DWELLERS.map(d => ({ ...d, town: 'v189' as Town })),
  ...VOLNA_DWELLERS,
  ...TOWN_FOLK, ...TALE_DWELLERS,
  // люди сна Убежища 163: закона и карманов у них нет
  ...V163_DWELLERS,
  ...V174_DWELLERS,
  ...V12_DWELLERS, ...M14_DWELLERS, ...H1_DWELLERS, ...H2_DWELLERS, ...H3_DWELLERS, ...M09_DWELLERS, ...M10_DWELLERS,
  // залы города «Прогресс»
  ...HALL_DWELLERS,
  // КПП «Серпантин» внизу и верхний пост на плато (въезд только на машине, по пропуску)
  ...EXPO_DWELLERS,
  // люди «Прогресса» вместо окон: кассы, меняла, экскурсовод, лифтёр (legends/progress.ts)
  ...PROGRESS_DWELLERS, ...PROGRESS_FOLK,
  // финал линии «Прогресс»: счётный пост у Арки и помост Открытия (legends/opening.ts, Z12 и Z14)
  ...OPENING_DWELLERS,
  // Z01: Старшина Кнутов у турникетов и Пятак у трубы (legends/entry.ts)
  ...ENTRY_DWELLERS, ...UPRISING_DWELLERS, ...CAPER_DWELLERS, ...CITY_AFTER_DWELLERS,
  // Сто первый: кассирша Арки и барахольщики у Арки (legends/slums.ts, #121, #126)
  ...SLUM_FOLK,
  // Сюжетные задания M03, M06, M07 (storyMissions.ts)
  ...STORY_DWELLERS,
];
/** Дети и пленники: карманов нет */
const behind = (d: Dweller, k = d.back ?? 1): [number, number] => [d.x - Math.sin(d.yaw) * k, d.z - Math.cos(d.yaw) * k];
const front = (d: Dweller, k = 1.2): [number, number] => [d.x + Math.sin(d.yaw) * k, d.z + Math.cos(d.yaw) * k];

export const PLACE_NPCS: Npc[] = DWELLERS.map(d => ({ y: d.y, id: d.id, name: d.name, x: d.x, z: d.z, yaw: d.yaw, stages: SURF_ST, look: d.look, town: d.town, show: d.show, gone: d.gone, idle: d.idle, sit: d.sit }));

type PlaceUse = Interactable
export const PLACE_INTERACT: PlaceUse[] = [
  ...DWELLERS.flatMap(d => {
    const out: PlaceUse[] = [];
    if (d.talk) out.push({ id: `talk_${d.id}`, name: d.name, x: d.x, z: d.z, r: 2.2, hold: 0, npc: d.id, stages: SURF_ST, needs: d.show, gone: d.gone, place: true, town: d.town });
    if (d.shop) { const [x, z] = d.at ?? front(d); out.push({ id: `shop_${d.shop}`, name: d.name, x, z, r: 1.8, hold: 0, shop: d.shop, stages: SURF_ST, needs: d.show, place: true, town: d.town }); }
    if (d.pockets) { const [x, z] = behind(d); out.push({ id: `pocket_${d.id}`, name: `Обчистить карманы: ${d.name}`, x, z, r: 1.15, hold: 2.5, stages: SURF_ST, needs: d.show, place: true, town: d.town }); }
    return out;
  }),
  // клетки на Колесе: Взлом 25 — тихо; без навыка — сбить замок (громко: гарнизон поднимается)
  { id: 'cage_senka', name: 'Клетка: Сенька', x: 314, z: -20, r: 1.6, hold: 3, skill: ['Взлом', 25], fallback: { hold: 8, label: 'Сбить замок прикладом', alarm: true }, stages: SURF_ST, place: true, gone: 'freed_senka' },
  { id: 'cage_rita', name: 'Клетка: торговка Рита', x: 314, z: 20, r: 1.6, hold: 3, skill: ['Взлом', 25], fallback: { hold: 8, label: 'Сбить замок прикладом', alarm: true }, stages: SURF_ST, place: true, gone: 'freed_rita' },
  // колодец желаний: бросить крышку
  { id: 'wish_well', name: 'Бросить крышку в колодец', x: 325, z: 554.6, r: 1.4, hold: 1, stages: SURF_ST, place: true },
  // Тихая Гавань: четыре страницы дневника смотрителя на столах и ящиках (точка E — вплотную перед мебелью; открывают сейф у бочки)
  { id: 'harbor_note_1', name: 'Записка № 1: журнал смотрителя (на столе)', x: 1002.4, z: 255.0, r: 2.2, hold: 0.4, stages: SURF_ST, place: true },
  { id: 'harbor_note_2', name: 'Записка № 2: список жильцов (на ящике)', x: 1015.1, z: 248.4, r: 1.8, hold: 0.4, stages: SURF_ST, place: true },
  { id: 'harbor_note_3', name: 'Записка № 3: последняя запись (на столике)', x: 1010.0, z: 258.9, r: 1.8, hold: 0.4, stages: SURF_ST, place: true },
  { id: 'harbor_note_4', name: 'Записка № 4: схема тайника (в тележке)', x: 996.0, z: 257.3, r: 2.2, hold: 0.4, stages: SURF_ST, place: true },
  // светящиеся лужи: набрать грязной воды во флягу (А1)
  ...RAD_SPOTS.filter(s => s.kind === 'puddle').map(s => ({ id: `puddle_${s.id}`, name: 'Набрать грязной воды', x: s.x, z: s.z, r: 2.2, hold: 1.2, stages: SURF_ST, place: true })),
  // почтовые ящики Солнечных Холмов и гражданские роботы (А3)
  ...MAILBOXES.map(m => ({ id: m.id, name: m.label, x: m.x, z: m.z, r: 1.6, hold: 0.8, stages: SURF_ST, place: true })),
  { id: 'bot_postman', name: 'Почтарь: сменить маршрут', x: POSTMAN_BOOTH[0], z: POSTMAN_BOOTH[1], r: 2.2, hold: 1.5, skill: ['Наука', 30], hack: true, fallback: { hold: 0.6, label: 'Получить письмо у робота-почтальона (под роспись)', alarm: false }, stages: SURF_ST, place: true },
  { id: 'bot_mower', name: 'Газонокос: пусть стрижёт чужаков, а не траву', x: MOWER_RECT.x0 + 4, z: MOWER_RECT.z0 + 2, r: 2.2, hold: 1.5, skill: ['Наука', 25], hack: true, stages: SURF_ST, place: true },
  { id: 'bot_traffic', name: 'Регулировщик Жезл: отменить штрафы', x: TRAFFIC_POS[0], z: TRAFFIC_POS[1], r: 2.4, hold: 1.5, skill: ['Наука', 35], hack: true, fallback: { hold: 0.8, label: 'Оспорить штраф (Красноречие 35)', alarm: false }, stages: SURF_ST, place: true },
  // Посёлок «Изделие», «Голоса Медногорска», Шоу, П4–П23 и Убежища 156/174/189/163
  ...IZDELIE_INTERACT,
  ...TAPE_INTERACT,
  ...SHOW_INTERACT,
  ...L03_INTERACT,
  ...L04_INTERACT,
  ...L06_INTERACT,
  ...MEDNOGORSK_INTERACT,
  ...HOMES_INTERACT,
  ...UNION_INTERACT,
  ...FORT_INTERACT,
  ...VOLNA_INTERACT, ...EFIR_INTERACT, ...TREE_INTERACT,
  ...ZAVTRA_INTERACT,
  ...EXPO_ENTRY_INTERACT,
  ...PLATEAU_INTERACT, ...PROSPEKT_INTERACT, ...OPENING_INTERACT, ...ENTRY_INTERACT, ...UPRISING_INTERACT, ...CAPER_INTERACT,
  ...HALL_INTERACT,
  ...M11_INTERACT,
  ...VAULT_INTERACT,
  ...V156_INTERACT,
  ...V189_INTERACT,
  ...V163_INTERACT,
  ...V174_INTERACT,
  ...V12_INTERACT, ...M14_INTERACT, ...M09_INTERACT, ...M10_INTERACT, ...M12_INTERACT, ...H1_INTERACT, ...H2_INTERACT, ...H3_INTERACT,
  ...STORY_INTERACT, ...TALE_INTERACT,
];

/** Что лежит в карманах (у каждого игрока — своя попытка) */
export const POCKETS: Record<string, Record<string, number>> = Object.fromEntries(DWELLERS.filter(d => d.pockets).map(d => [`pocket_${d.id}`, d.pockets!]));
export const dwellerOf = (useId: string) => DWELLERS.find(d => useId === `pocket_${d.id}` || useId === `talk_${d.id}` || (d.shop && useId === `shop_${d.shop}`));

// ——— контейнеры: свои у каждого игрока; owner — чужое (кража на глазах — розыск), lock — навык или ключ, needs — флаг ———
export const PLACE_CONTAINERS: Container[] = [
  ...SPOT_CONTAINERS, ...TALE_CONTAINERS,
  ...VOLNA_CONTAINERS,
  // Сухой Ключ
  { id: 'k_barn', name: 'Амбарные закрома', x: 284, z: 537.4, items: { stew: 4, water: 4, cloth: 6, wood: 10, caps: 30 }, owner: 'klyuch', lock: ['Взлом', 40], key: 'barn_key' },
  { id: 'k_luka', name: 'Погреб Луки', x: 302, z: 538.6, items: { venison: 2, water: 3, caps: 25, glue: 1 }, owner: 'klyuch' },
  { id: 'k_mitrich', name: 'Сундучок Митрича', x: 322, z: 538.6, items: { tube_radio: 1, cola: 2, clock: 1 }, owner: 'klyuch' },
  { id: 'k_senka', name: 'Сундук Сеньки', x: 348, z: 538.6, items: { caps: 15, bandage: 2, pins: 2 }, owner: 'klyuch' },
  // Колесо
  { id: 'w_crate1', name: 'Рейдерский ящик', x: 343, z: -4.8, items: { ammo10: 24, shell12: 8, stew: 2 } },
  { id: 'w_crate2', name: 'Ящик с хабаром', x: 328, z: 13.2, items: { caps: 40, pipe: 1, toaster: 1, cola: 1 } },
  // Гора Мусора
  { id: 'g_vintik', name: 'Инструментальный ящик Винтика', x: 1295.4, z: 50.6, items: { elec: 2, spring: 3, ammo10: 30 }, owner: 'gora' },
  { id: 'g_klepa', name: 'Жестянка Клёпы', x: 1310.4, z: 50.6, items: { caps: 40, fuse: 2, copper: 3 }, owner: 'gora' },
  { id: 'g_clinic', name: 'Аптечный шкаф', x: 1306, z: 78.4, items: { stim: 3, bandage: 4, chem: 2, radshield: 2, radaway: 1 }, owner: 'gora', lock: ['Взлом', 25] },
  { id: 'g_bar', name: 'Касса «Шестерёнки»', x: 1340.6, z: 79, items: { caps: 90, cola: 2 }, owner: 'gora' },
  { id: 'g_home', name: 'Шкафчик в контейнере', x: 1287, z: 86.4, items: { cola: 1, stew: 1, caps: 12 }, owner: 'gora' },
  { id: 'g_pile', name: 'Склон Горы (хлам)', x: 1357, z: 38, items: { steel: 6, screw: 4, spring: 2, plastic: 3, copper: 2 } },
  // Тихая Гавань
  { id: 'h_tr1', name: 'Шкафчик в трейлере', x: 995, z: 244, items: { cola: 1, stew: 2, caps: 20 } },
  { id: 'h_tr2', name: 'Бардачок трейлера', x: 1003, z: 247, items: { ammo10: 12, pins: 2, clock: 1 } },
  { id: 'h_tr3', name: 'Шкафчик в трейлере', x: 1017, z: 244, items: { bandage: 2, rags: 2, phone: 1 } },
  { id: 'h_rita', name: 'Тайник Риты', x: 1029, z: 247, items: { caps: 120, hunting: 1, ammo308: 10, stim: 2 }, needs: 'freed_rita' },
  { id: 'h_keeper_stash', name: 'Сейф смотрителя Тихой Гавани', x: 1029.0, z: 257.3, items: { caps: 140, revolver44: 1, ammo44: 18, stim: 2, radaway: 2 }, needs: 'harbor_stash_open' },
  // «Буревестник»
  { id: 'z_safe', name: 'Сейф с электронным замком', x: 1267, z: 311.8, items: { caps: 120, elec: 3, servo: 1, stim: 2, rifle: 1, radshield: 2, radaway: 1 }, lock: ['Наука', 35] },
  { id: 'z_cargo1', name: 'Грузовой контейнер «Купол-Строй»', x: 1243.6, z: 314, items: { steel: 8, screw: 6, servo: 1 } },
  { id: 'z_cargo2', name: 'Грузовой контейнер «Купол-Строй»', x: 1275.6, z: 288, items: { chem: 4, glue: 2, elec: 2, stew: 3 } },
  // Застава Хмыря
  { id: 'hm_crate', name: 'Ящик Хмыря', x: 1064.4, z: 42.8, items: { caps: 60, ammo10: 24, sawnoff: 1, shell12: 12 } },
  // Хутор
  { id: 'hu_store', name: 'Кладовая пасечника', x: 1300.6, z: 607.4, items: { honey: 4, caps: 40, ammo308: 10 }, owner: 'hutor', lock: ['Взлом', 20] },
  // Посёлок «Изделие» и Пост «Элеватор»
  ...IZDELIE_CONTAINERS,
  ...UNION_CONTAINERS,
  ...FORT_CONTAINERS,
];

/** Гарнизоны и ополчение: группы как у зверей (Fauna WILD). town — ополчение (мирное, пока нет розыска); respawn 0 — один раз */
export const PLACE_WILD: { id: string; type: string; at: [number, number][]; respawn: number; town?: Town }[] = [
  ...SPOT_WILD,
  ...VOLNA_WILD,
  { id: 'klyuch_guard', type: 'militia', at: [[296, 548.6], [377, 554], [338, 557.6]], respawn: 600, town: 'klyuch' },
  { id: 'gora_guard', type: 'militia', at: [[1281.6, 53], [1281.6, 67], [1378.4, 53], [1322, 64]], respawn: 600, town: 'gora' },
  { id: 'hutor_guard', type: 'militia', at: [[1282, 590]], respawn: 600, town: 'hutor' },
  IZDELIE_GUARDS,
  UNION_GUARDS,
  FORT_GUARDS, FORT_GUNNERS, PATROL_FOES,
  { id: 'wheel_gate', type: 'raider_smg', at: [[354, -5], [354, 5]], respawn: 900 },
  { id: 'wheel_in', type: 'raider', at: [[338, 9], [326, -8]], respawn: 900 },
  { id: 'wheel_shot', type: 'raider_shot', at: [[320, 6], [332, -12]], respawn: 900 },
  { id: 'wheel_pipe', type: 'raiderb', at: [[316, -12], [340, 18]], respawn: 900 },
  { id: 'wheel_tower', type: 'raider_tower', at: TOWERS, respawn: 900 },
  { id: 'wheel_king', type: 'tireking', at: [[311, 0]], respawn: 0 },
  { id: 'harbor', type: 'ghoul', at: [[1005, 251], [1013, 253], [1009, 257], [998, 256], [1022, 256]], respawn: 400 },
  { id: 'zep_s', type: 'sentry', at: [[1246, 318], [1272, 320]], respawn: 900 },
  { id: 'zep_d', type: 'drone', at: [[1256, 322], [1268, 288]], respawn: 600 },
  { id: 'zep_l', type: 'loader', at: [[1282, 304]], respawn: 900 },
  { id: 'hmyr', type: 'raider', at: [[1058, 44], [1057, 51]], respawn: 600 },
  { id: 'hmyr_s', type: 'raider_rifle', at: [[1067, 34]], respawn: 600 },
  { id: 'hmyr_b', type: 'raider_shot', at: [[1061, 48]], respawn: 600 },
];
/** Группы Колеса — их поднимает тревога у клеток */
export const WHEEL_GROUPS = PLACE_WILD.filter(g => g.id.startsWith('wheel')).map(g => g.id);

// ——— диалоги жителей ———
/** Штраф старосте: общий кусок для трёх поселений */
const wanted = (who: string, text: string, fine: number, req: number): Record<string, DlgNode> => ({
  wanted: { who, text, options: [
    { text: `[Заплатить ${fine} крышек] Виноваты. Вот.`, pay: fine, ok: 'paid' },
    { text: 'Это недоразумение — мы же вам помогаем!', check: { skill: 'Красноречие', req }, ok: 'talked', fail: 'nope' },
    { text: 'Ещё посмотрим.', ok: 'threat' },
  ] },
  paid: { who, text: 'Ладно. Забыто. Ополчение опустит стволы. Но я за вами смотрю.', end: 'fine' },
  talked: { who, text: '…Может, и недоразумение. Скажу своим, чтоб не стреляли. В последний раз.', end: 'fine' },
  nope: { who, text: 'Языком чесать — не крышки платить. Проваливайте, пока целы.', end: 'bye' },
  threat: { who, text: 'Посмотрим. Только смотреть будете через прицел ополченца.', end: 'bye' },
  broke: { who, text: 'Пустые карманы? Тогда и чужие не трогайте.', end: 'bye' },
});
const RZ = 'Ржавый';
/** Пароль ворот: верный и два похожих. Верный стоит не на одном месте, чтобы его не угадывали по кнопке */
const pass = (ok: string, bad: string, at: number) => { const o = [{ text: '«Колесо спит, шина крутится.»', ok: bad }, { text: '«Крути колесо, пока шина спит.»', ok: bad }]; o.splice(at, 0, { text: '«Шина спит, колесо крутится.»', ok }); return o; };
const WHEEL_GATE_DIALOG: Record<string, DlgNode> = {
  start: { who: RZ, text: 'Стой где стоишь! Это «Колесо». Чужим тут не рады, а стрелять у нас любят. Кто такие и чего надо?', options: [
    { text: 'Нам нужен «самогонный аппарат» из старого грузовика. Вызовем Короля на гонку.', ok: 'catalyst', hideFlag: ['m07_done', 'wheel_ally', 'm07_race_active'] },
    { text: 'Кто у вас главный?', ok: 'king' },
    { text: 'Нам бы внутрь. Поторговать.', ok: 'trade' },
    { text: 'Кто такой Сыч?', ok: 'sych_who', needFlag: 'wheel_sych' },
    { text: 'Чем живёт «Колесо»?', ok: 'life' },
    { text: 'Уходим.', ok: 'bye' },
    { text: '[Вскинуть оружие]', ok: 'fight' },
  ] },
  catalyst: { who: RZ, text: 'Аппарат из грузовика Степана? Ха! От него одного башка с утра не трещит. Король просто так не отдаст, но скорость и наглость он уважает. Проедете круг по Кольцу быстрее его рекорда — заберёте железку с почестями. Или можем решить по-тихому, за двести пятьдесят крышек.', mark: 'm07_started', options: [
    { text: 'Вызываем Короля на гонку по Кольцу! Показывайте трассу.', check: { skill: 'Красноречие', req: 30 }, ok: 'race_go', fail: 'race_bold' },
    { text: '[Нагло] Пусть Король ставит свой «аппарат» на кон — объедем его хоть на телеге.', ok: 'race_bold' },
    { text: '[Заплатить 250 крышек] Двести пятьдесят за мир и «аппарат», без лишней крови.', check: { skill: 'Красноречие', req: 40 }, pay: 250, ok: 'deal_ok', fail: 'deal_no' },
    { text: 'Подумаем ещё.', ok: 'bye' },
  ] },
  race_go: { who: RZ, text: 'Красиво зашли! Король аж с трона привстал. Правила простые: круг по Кольцу вокруг «Колеса» через три вешки и обратно к воротам. Уложитесь в две минуты — «аппарат» ваш, и «Колесо» вас не тронет. По машинам!', end: 'm07_race_start' },
  race_bold: { who: RZ, text: 'А ты наглый, синий! Король таких любит. Ладно: три вешки по Кольцу вокруг «Колеса» и финиш тут, у ворот. Две минуты на круг — уложитесь, заберёте «аппарат» с миром. Старт!', end: 'm07_race_start' },
  deal_ok: { who: RZ, text: 'Двести пятьдесят крышек и ни одного выстрела? Король ворчит, но берёт — говорит, на эти деньги мы целый завод спирта купим. Проходите во двор к грузовику, наши стволы опустили.', end: 'm07_deal' },
  deal_no: { who: RZ, text: 'Король сказал: за одни крышки без уважения не отдаст. Либо гонка по Кольцу, либо идите своей дорогой.', options: [
    { text: 'Тогда гонка по Кольцу!', ok: 'race_bold' }, { text: 'Уходим.', ok: 'bye' },
  ] },
  broke: { who: RZ, text: 'Двести пятьдесят — не десять. Накопите крышек или садитесь за руль на гонку.', options: [
    { text: 'Ладно, едем гонку по Кольцу!', ok: 'race_bold' }, { text: 'Вернёмся позже.', ok: 'bye' },
  ] },
  race_on: { who: RZ, text: 'Время тикает! Объезжайте три вешки вокруг «Колеса» и гоните к воротам!', end: 'bye' },
  ally: { who: RZ, text: 'Своим — дорога открыта! Проходите на «Колесо», вышки вас не тронут. А «аппарат» в старом грузовике, если ещё не забрали.', end: 'bye' },
  king: { who: RZ, text: 'Король Покрышек. Сидит на троне из шин, ключ от общака носит на шее. Говорит громко, стреляет ещё громче. Тебе к нему не надо, поверь.', options: [
    { text: 'А если надо?', ok: 'trade' }, { text: 'Чем живёт «Колесо»?', ok: 'life' }, { text: 'Понятно. Уходим.', ok: 'bye' },
  ] },
  trade: { who: RZ, text: 'Торговля у нас через Сыча. Он курьер, возит дань с Заставы раз в неделю. Его знаю, вас нет. Внутрь только своим.', mark: 'wheel_sych', options: [
    { text: 'Кто такой Сыч?', ok: 'sych_who' }, { text: 'Ладно. Уходим.', ok: 'bye' },
  ] },
  sych_who: { who: RZ, text: 'Курьер с Заставы. Ходит в противогазе, рожу его толком никто не видел. С ним вечно пёс, злой как чёрт. Пароль на воротах помнит лучше меня. Задерживается он что-то, третий день жду.', mark: 'wheel_sych', options: [
    { text: 'Где он ходит обычно?', ok: 'sych_road' }, { text: 'Ясно. Уходим.', ok: 'bye' },
  ] },
  sych_road: { who: RZ, text: 'По южной дороге, от Заставы к нам. Если увидишь, скажи, чтобы поторопился. Король без дани злой.', options: [{ text: 'Скажем.', ok: 'bye' }] },
  life: { who: RZ, text: 'Берём налог с Сухого Ключа, держим пару пленных на обмен, гоняем бензин. Всё как у людей, только честнее: мы не прикидываемся добрыми.', options: [
    { text: 'Кто у вас главный?', ok: 'king' }, { text: 'Уходим.', ok: 'bye' },
  ] },
  bye: { who: RZ, text: 'Вот и иди. Через ворота не лезь: на вышках не спят.', end: 'wheel_turn' },
  fight: { who: RZ, text: 'Ах вот как. Ребята, гости!', end: 'wheel_fight' },
  // в куртке и противогазе Сыча
  sych: { who: RZ, text: 'О, Сыч! Голос у тебя что-то сел. Ладно, порядок есть порядок: пароль.', options: [...pass('sych_dog', 'sych_wrong', 1), { text: '[Уйти]', ok: 'sych_later' }] },
  sych_wrong: { who: RZ, text: 'Ты чего, Сыч? Ты этот пароль во сне говоришь. Ещё раз, медленно.', options: [...pass('sych_dog', 'sych_blown', 2), { text: '[Уйти]', ok: 'sych_later' }] },
  sych_dog: { who: RZ, text: 'Вот, другое дело. А пёс твой где? Как его звать-то, напомни, я опять забыл.', options: [
    { text: '«Гайка. Спит в будке.»', ok: 'sych_doubt' },
    { text: '«Протектор. Стережёт заправку.»', ok: 'sych_in' },
    { text: '«Какой пёс? Не было у меня пса.»', ok: 'sych_doubt' },
  ] },
  sych_in: { who: RZ, text: 'Протектор, точно. Ну, заходи.', end: 'l09_gate' },
  sych_doubt: { who: RZ, text: 'Протектором его звали, дурья голова. Что-то ты сам на себя не похож. Заходи, но я пригляжу.', end: 'l09_gate_doubt' },
  sych_blown: { who: RZ, text: 'Сыч пароль не путает. Ты кто такой?! Ребята, это не Сыч!', end: 'l09_gate_blown' },
  sych_later: { who: RZ, text: 'Ну иди, проветрись. Король ждать не любит.', end: 'bye' },
  // раскрыли вчера: пароль сменили, пускают со второго раза дороже и с подозрением с порога
  again: { who: RZ, text: 'Опять Сыч? Вчера тут один уже был Сычом. Пароль мы сменили, старый не говори. Почему я должен поверить тебе?', options: [
    { text: 'Вчера с меня куртку сняли. Я за ней полночи по степи бегал!', check: { skill: 'Красноречие', req: 45 }, ok: 'again_in', fail: 'sych_blown' },
    { text: '[Отдать 100 крышек] Это тебе за вчерашний шум.', pay: 100, ok: 'again_in' },
    { text: '[Уйти]', ok: 'sych_later' },
  ] },
  again_in: { who: RZ, text: 'Ладно. Заходи, но ходи там, где я тебя вижу. Ещё раз ошибусь — Король с меня шкуру снимет, а я с тебя.', end: 'l09_gate_again' },
  // куртка Сыча, а лицо открыто
  face: { who: RZ, text: 'Куртка Сыча, а лицо чужое. Где Сыч? Говори, пока я добрый.', mark: 'wheel_sych', options: [
    { text: 'Купили куртку на рынке.', ok: 'face_lie' }, { text: '[Уйти]', ok: 'bye' },
  ] },
  face_lie: { who: RZ, text: 'На рынке. Ага. Иди отсюда, пока я не передумал. И передай Сычу, что Король ждёт.', end: 'wheel_turn' },
  // уже внутри или уже раскрыт
  inside: { who: RZ, text: 'Чего вернулся, Сыч? Дань отнёс? Не крутись у ворот, Король не любит.', end: 'bye' },
  blown: { who: RZ, text: 'Опять ты?! Огонь по нему!', end: 'wheel_fight' },
};
const HMYR = 'Хмырь';
const HMYR_DIALOG: Record<string, DlgNode> = {
  start: { who: HMYR, text: 'Стой, не спеши. Застава Хмыря. Шоссе до Горы Мусора нынче платное — двадцать крышек с отряда, и шлагбаум вверх.', options: [
    { text: '[Заплатить 20 крышек] Держи, поднимай шлагбаум.', pay: 20, ok: 'paid' },
    { text: 'Мы идём к Голове Гайке с делом. Пропусти по-хорошему.', check: { skill: 'Красноречие', req: 35 }, ok: 'talked', fail: 'fail_talk' },
    { text: '[Посмотреть в глаза] Сними руку со ствола и подними шлагбаум.', check: { skill: 'СИЛ', req: 7 }, ok: 'scared', fail: 'fail_str' },
    { text: 'У вас генератор за будкой троит. Подкручу карбюратор — и пройдём даром.', check: { skill: 'Ремонт', req: 30 }, ok: 'fixed', fail: 'fail_fix' },
    { text: 'Что слышно на дороге?', ok: 'road' },
    { text: 'Обойдёмся без пошлины. [В бой]', ok: 'fight' },
    { text: 'Подумаем. Пока отойдём.', ok: 'bye' },
  ] },
  road: { who: HMYR, text: 'На восток — Гора Мусора, там торгуют и чинят стволы. На юг — Тихая Гавань, только в трейлеры без нужды не суйтесь: гули там нервные. Ну что, платить будете?', options: [
    { text: '[Заплатить 20 крышек] Держи, открывай.', pay: 20, ok: 'paid' },
    { text: 'А курьер Сыч здесь не проходил?', ok: 'sych', needFlag: 'wheel_sych' },
    { text: 'Пока отойдём.', ok: 'bye' },
  ] },
  sych: { who: HMYR, text: 'Проходил три дня назад, в противогазе и с псом. Пошёл к старой заправке на юго-запад, да так и не вернулся. Если его найдёте — привет от меня не передавайте.', options: [
    { text: '[Заплатить 20 крышек] Ладно, открывай проезд.', pay: 20, ok: 'paid' },
    { text: 'Ясно. Отойдём.', ok: 'bye' },
  ] },
  paid: { who: HMYR, text: 'Вот это по-деловому. Ребята, не трогать синих! Проезд открыт, доброй дороги.', end: 'hmyr_pay' },
  talked: { who: HMYR, text: 'От Головы, говорите? С Гайкой ссориться мне не с руки — у неё ополченцы меткие. Ладно, проходите, шлагбаум поднимаю.', end: 'hmyr_talk' },
  scared: { who: HMYR, text: 'Тихо, тихо… Вижу, вы люди серьёзные, мне лишних дырок в будке не надо. Поднимаю шлагбаум, идите с миром.', end: 'hmyr_talk' },
  fixed: { who: HMYR, text: 'Слышь, ровно заурчал! Две недели с ним мучились. Слово держу — проходите свободно, и на обратном пути не тронем.', end: 'hmyr_fix' },
  fail_talk: { who: HMYR, text: 'Гайка сюда не ходит, а я тут стою. Двадцать крышек — или разворот.', options: [
    { text: '[Заплатить 20 крышек] Ладно, держи.', pay: 20, ok: 'paid' },
    { text: 'Тогда поговорим иначе. [В бой]', ok: 'fight' },
    { text: 'Отойдём.', ok: 'bye' },
  ] },
  fail_str: { who: HMYR, text: 'Пугать вздумали? У меня за бочками трое с дробовиками. Лучше платите.', options: [
    { text: '[Заплатить 20 крышек] Ладно, вот.', pay: 20, ok: 'paid' },
    { text: 'Проверим, кто быстрее. [В бой]', ok: 'fight' },
    { text: 'Отойдём.', ok: 'bye' },
  ] },
  fail_fix: { who: HMYR, text: 'Нет уж, после таких мастеров генератор вообще встанет. Платите крышками.', options: [
    { text: '[Заплатить 20 крышек] Вот двадцать крышек.', pay: 20, ok: 'paid' },
    { text: 'Отойдём.', ok: 'bye' },
  ] },
  broke: { who: HMYR, text: 'Двадцати крышек нет? Тогда разворачивайтесь или ищите тропу в обход.', end: 'hmyr_turn' },
  bye: { who: HMYR, text: 'Вот и правильно. За шлагбаум без спросу не лезьте.', end: 'hmyr_turn' },
  fight: { who: HMYR, text: 'Зайцы, значит! Ребята, к бою!', end: 'hmyr_fight' },
  pass: { who: HMYR, text: 'Проезд для вас открыт. Свои стволы держите в покое — и мы вас не тронем.', end: 'bye' },
};
export const PLACE_DIALOGS: Record<string, Record<string, DlgNode>> = extendTalks(extendTalks(extendTalks(extendTalks(withOpening({
  wheel_rzhavy: WHEEL_GATE_DIALOG,
  hmyr_boss: HMYR_DIALOG,
  ...VOLNA_DIALOGS,
  ...EFIR_DIALOGS,
  ...TOWN_DIALOGS, ...TALE_DIALOGS,
  agafya: {
    start: { who: 'Староста Агафья', text: 'Путники? Да ещё в синем. Воду пейте, кур не трогайте — кур у нас нет, но всё равно не трогайте. Чего надо?', options: [
      { text: 'Что это за место?', ok: 'about', hideFlag: 'kl_water' },
      { text: 'Как вам вода?', ok: 'wet', needFlag: 'kl_water' },
      { text: 'Говорят, у вас беда.', ok: 'senka', hideFlag: ['freed_senka', 'senka_paid'] },
      { text: 'Вам передали банку мёда с Хутора Пасечника.', ok: 'hutor_honey', needFlag: 'hutor_honey_sent', hideFlag: 'hutor_done' },
      { text: 'Ничего. Хорошего дня.', ok: 'bye' },
    ] },
    about: { who: 'Староста Агафья', text: 'Сухой Ключ. Колодец без воды да три грядки. Живём тихо, пока рейдеры с Колеса не придут за «налогом». Лука торгует, Митрич болтает, я за всех отвечаю.', options: [
      { text: 'А что за Колесо?', ok: 'wheel' },
      { text: 'Говорят, из вашего колодца кто-то ругается.', ok: 'well_hint' },
      { text: 'Понятно.', ok: 'bye' },
    ] },
    well_hint: { who: 'Староста Агафья', text: 'Это Митрич балуется — крышки туда кидает. Говорит, если накидать десяток крышек, снизу сначала ругаются, а потом за южным домом старый люк отпирается. Чудит старик, но проверьте, коли крышек не жалко.', options: [
      { text: 'Проверим. Спасибо.', ok: 'bye' },
    ] },
    wet: { who: 'Староста Агафья', text: 'Я тридцать лет носила воду из чужих луж. А вы постучали по бутылкам. Не знаю, смеяться или плакать. Пейте сколько влезет, вам тут всегда нальют.', options: [
      { text: 'А что за Колесо?', ok: 'wheel' },
      { text: 'Говорят, в колодце раньше кто-то ругался.', ok: 'well_hint' },
      { text: 'Спасибо.', ok: 'bye' },
    ] },
    wheel: { who: 'Староста Агафья', text: 'Логово к северу отсюда, по тропе: стена из машин и покрышек. Главный там — Король Покрышек, сидит на троне из шин, ключ от сундука на шее носит. Голова Гайка с Горы Мусора за его голову крышки обещала.', options: [
      { text: 'Учтём.', ok: 'bye' },
    ] },
    senka: { who: 'Староста Агафья', text: 'Внука моего, Сеньку, рейдеры увели — за недоимку. Держат в клетке на Колесе. Вытащите мальчишку — отдам, что скопила.', options: [
      { text: 'Вытащим.', ok: 'senka_ok' },
      { text: 'Не наше дело.', ok: 'bye' },
    ] },
    senka_ok: { who: 'Староста Агафья', text: 'Храни вас Ключ. Клетки у них в западном углу. Замок хлипкий, но если бить — сбежится вся банда.', end: 'senka_job' },
    senka_back: { who: 'Староста Агафья', text: 'Сенька дома! Живой, только тощий. Вот, берите: сто двадцать крышек и стимулятор. Больше нет, хоть режьте.', end: 'senka_reward' },
    hutor_honey: { who: 'Староста Агафья', text: 'От Ефима и Ульки? Вот радость-то! Пахнет чистым лугом, будто войны и не было. Держите восемьдесят крышек и два стимулятора за дорогу. Передайте им поклон от всего Ключа.', end: 'hutor_deliver' },
    bye: { who: 'Староста Агафья', text: 'Ступайте. И в колодец не плюйте — он и так сухой.', end: 'bye' },
    ...wanted('Староста Агафья', 'Вы! Мне всё про вас рассказали. Воров в Ключе не жалуют: штраф — сто крышек, или ополченцы проводят вас за околицу. Насовсем.', TOWNS.klyuch.fine, 50),
  },
  mitrich: {
    start: { who: 'Дед Митрич', text: 'А, синенькие! Знаете, почему колодец зовут Сухим Ключом? Воды в нём нет с позапрошлой войны. А мы всё равно черпаем. Из принципа.', options: [
      { text: 'Что это за дерево в бутылках?', ok: 'tree', hideFlag: 'kl_water' },
      { text: 'Что слышно в округе?', ok: 'rumors' },
      { text: 'Бывай, дед.', ok: 'bye' },
    ] },
    rumors: { who: 'Дед Митрич', text: 'Король Покрышек ключ от сундука на шее носит, на верёвочке. В Тихой Гавани, в трейлерах, живут гули: мирные, пока не проголодаются. А на востоке с неба упал дирижабль «Буревестник», железные сторожа до сих пор его стерегут.', options: [
      { text: 'Дирижабль?', ok: 'zep' },
      { text: 'А в овраге за деревней что?', ok: 'v156' },
      { text: 'Спасибо.', ok: 'bye' },
    ] },
    zep: { who: 'Дед Митрич', text: 'Купол-Строевский. Летел, гудел, упал. В гондоле, говорят, сейф с электрическим замком: учёному человеку сам откроется. А ещё на дороге к Горе Мусора — застава Хмыря. Хмырь берёт пошлину. Свинцом.', options: [
      { text: 'Учтём.', ok: 'bye' },
    ] },
    bye: { who: 'Дед Митрич', text: 'Заходите. Я тут всегда. Мне идти некуда.', end: 'bye' },
    ...V156_MITRICH, ...TREE_MITRICH,
  },
  senka: {
    start: { who: 'Сенька', text: 'Спасибо, что вытащили! Король там орал про какую-то «налоговую реформу», а по ночам из старого грузовика во дворе что-то булькает — рейдеры говорят, самогонный аппарат, от которого голова не болит. Бабушка вам что-то приготовила, зайдите к ней.', mark: 'm07_started', end: 'bye' },
  },
  gaika: {
    start: { who: 'Голова Гайка', text: 'Добро пожаловать на Гору Мусора, единственный город, который сам себя собрал. Правило одно: чужое не трогать. Остальное обсудим.', options: [
      { text: 'Что у вас есть?', ok: 'about' },
      { text: 'Кто такой Король Покрышек?', ok: 'king', hideFlag: ['kingDead', 'king_paid'] },
      { text: 'Пока.', ok: 'bye' },
    ] },
    about: { who: 'Голова Гайка', text: 'Винтик продаёт и чинит стволы, Клёпа — хлам, Бинт штопает, у Люси в «Шестерёнке» наливают. Тронете чужое — ополчение дважды не спрашивает.', options: [{ text: 'Понял.', ok: 'bye' }] },
    king: { who: 'Голова Гайка', text: 'Сидит в Колесе, к северу от Сухого Ключа, по тропе. Его ребята сожгли наш обоз. Принесёте весть, что Король больше не король, — двести крышек из городской кассы.', options: [
      { text: 'Берёмся.', ok: 'king_ok' },
      { text: 'Подумаем.', ok: 'bye' },
    ] },
    king_ok: { who: 'Голова Гайка', text: 'Вот и славно. Только не лезьте в ворота в лоб: у них вышки по углам и стрелки на них.', end: 'king_job' },
    bounty: { who: 'Голова Гайка', text: 'Говорят, трон на Колесе опустел. Город держит слово: двести крышек. И выпейте у Люси за счёт города.', end: 'king_bounty' },
    bye: { who: 'Голова Гайка', text: 'Не трогайте чужого — и живите сколько влезет.', end: 'bye' },
    ...wanted('Голова Гайка', 'Воры в моём городе? Штраф — сто пятьдесят крышек. Или будете объясняться с ополчением.', TOWNS.gora.fine, 60),
  },
  osya: {
    start: { who: 'Мальчишка Ося', text: 'Дядь, дай крышку! Ну дай. Я за это кое-что знаю.', options: [
      { text: '[Дать 5 крышек] Держи.', pay: 5, ok: 'tip' },
      { text: 'Иди играй.', ok: 'bye' },
    ] },
    tip: { who: 'Мальчишка Ося', text: 'Винтик после обеда спит прямо за прилавком, спиной к улице. А у Головы ключ от сейфа в кармане, она его щупает, когда врёт. Я ничего не говорил!', end: 'bye' },
    bye: { who: 'Мальчишка Ося', text: 'Жадина-говядина!', end: 'bye' },
    broke: { who: 'Мальчишка Ося', text: 'Сами без крышек? Эх, синие…', end: 'bye' },
  },
  efim: {
    start: { who: 'Пасечник Ефим', text: 'Пчёлы злые, я добрый. Мёд будете?', end: 'bye' },
    bye: { who: 'Пасечник Ефим', text: 'Мёд от всех хворей. Кроме пули.', end: 'bye' },
    ...wanted('Пасечник Ефим', 'Вы у меня мёд таскали! Восемьдесят крышек — и забудем. Иначе сын стреляет без предупреждения.', TOWNS.hutor.fine, 40),
  },
  ...IZDELIE_DIALOGS,
  ...HOMES_DIALOGS,
  ...UNION_DIALOGS,
  ...FORT_DIALOGS,
  ...V156_DIALOGS,
  ...V189_DIALOGS,
  ...V163_DIALOGS,
  ...V174_DIALOGS,
  ...M13_DIALOGS, ...M14_DIALOGS, ...M09_DIALOGS, ...M10_DIALOGS, ...M12_DIALOGS, ...H1_DIALOGS, ...H2_DIALOGS, ...H3_DIALOGS, h1_marta: { ...H1_DIALOGS.h1_marta, ...H2_MARTA, ...H3_MARTA },
  ...HALL_DIALOGS,
  ...M11_DIALOGS,
  ...EXPO_DIALOGS,
  ...PROGRESS_DIALOGS,
  ...OPENING_DIALOGS, ...ENTRY_DIALOGS, ...UPRISING_DIALOGS, ...CAPER_DIALOGS, ...CITY_AFTER_DIALOGS,
  ...SLUM_DIALOGS,
  ...STORY_DIALOGS,
  v156_vershinin: { ...V156_DIALOGS.v156_vershinin, ...wanted('Смотритель Платон Вершинин', 'Кража в моём убежище? Сто двадцать крышек в фонд порядка. Или Дымов проводит вас к люку.', TOWNS.v156.fine, 55) },
  v189_sema: { ...V189_DIALOGS.v189_sema, ...wanted('Сёма «Чёт» Бубнов', 'Ой-ой, у гостей пропадают вещи, а банкомёты всё пишут. Сто крышек в кассу — и я ничего не видел.', TOWNS.v189.fine, 50) },
  // торговый обоз (случайное событие): поторговать, отнять груз или разойтись
  convoy: {
    start: { who: 'Обозник Савва', text: 'Обоз «Медный путь». Торгуем, не грабим. Пока что. Чего изволите?', options: [
      { text: 'Покажи товар.', ok: 'trade' },
      { text: 'Отдавай груз, и разойдёмся живыми.', check: { skill: 'Красноречие', req: 45 }, ok: 'yield', fail: 'fight' },
      { text: '[Хрустнуть пальцами] Груз — нам.', check: { skill: 'СИЛ', req: 7 }, ok: 'yield', fail: 'fight' },
      { text: 'Счастливого пути.', ok: 'bye' },
    ] },
    trade: { who: 'Обозник Савва', text: 'Вот это разговор. Смотрите, только руками не трогайте.', end: 'convoy_trade' },
    yield: { who: 'Обозник Савва', text: 'Ладно, ладно! Забирайте тюк, жизнь дороже. Ребята, уходим!', end: 'convoy_yield' },
    fight: { who: 'Обозник Савва', text: 'Ах вот вы как. Охрана, к бою!', end: 'convoy_fight' },
    bye: { who: 'Обозник Савва', text: 'И вам не хворать.', end: 'bye' },
  },
}), ENTRY_EXT, 'Вход'), UPRISING_EXT, 'Сто первый'), CAPER_EXT, 'Ящики и бак'), CITY_AFTER_EXT, 'После дел');
/** Что достаётся за ограбленный без боя обоз */
export const CONVOY_PACK = { caps: 120, stim: 2, ammo556: 30, chem: 3, elec: 2, copper: 4 };
/** Шанс обчистить карманы: Проворство, присевшему легче */
export const pocketChance = (agility: number, crouch: boolean) => Math.max(0.1, Math.min(0.95, 0.35 + agility / 100 + (crouch ? 0.25 : 0)));
/** Свидетели: жители видят на 12 м (присевшего — на 6), ополчение — на 16 м (присевшего — на 8) */
export const WITNESS = { npc: 12, npcCrouch: 6, guard: 16, guardCrouch: 8 };
