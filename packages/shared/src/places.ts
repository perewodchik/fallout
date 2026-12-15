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
import { L03_INTERACT } from './legends/case.ts';
import { L04_INTERACT } from './legends/letters.ts';
import { L06_INTERACT } from './legends/growth.ts';
import { MEDNOGORSK_PLACES, MEDNOGORSK_INTERACT } from './legends/mednogorsk.ts';
import { VALLEY_LEGENDS_NPCS, HOMES_INTERACT, HOMES_DIALOGS } from './legends/homes.ts';
import { ELEVATOR_PATH, UNION_PLACES, UNION_HUTS, UNION_PROPS, UNION_DWELLERS, UNION_INTERACT, UNION_CONTAINERS, UNION_GUARDS, UNION_DIALOGS } from './legends/union.ts';
import { ZAVTRA_INTERACT } from './legends/zavtra.ts';
import { PLATEAU_INTERACT } from './legends/plateau.ts';
import { VAULT_BOXES, VAULT_INTERACT } from './vaults/vaultsData.ts';
import { FORT, FORT_HUTS, FORT_PROPS, FORT_DWELLERS, FORT_INTERACT, FORT_CONTAINERS, FORT_GUARDS, PATROL_FOES, FORT_DIALOGS } from './legends/arsenal.ts';
import { V156_DWELLERS, V156_INTERACT, V156_DIALOGS, V156_MITRICH } from './vaults/v156.ts';
import { V189_DWELLERS, V189_INTERACT, V189_DIALOGS } from './vaults/v189.ts';
import type { Box, BoxKind } from './world.ts';
import type { Interactable, Npc, NpcLook, DlgNode } from './mission.ts';
import type { Container } from './items.ts';

/** Поселения, где действует закон: кража на глазах — розыск, штраф платят старосте */
export type Town = 'klyuch' | 'gora' | 'hutor' | 'izdelie' | 'v156' | 'arsenal' | 'v189';
export const TOWNS: Record<Town, { name: string; elder: string; fine: number }> = {
  klyuch: { name: 'Сухой Ключ', elder: 'agafya', fine: 100 },
  gora: { name: 'Гора Мусора', elder: 'gaika', fine: 150 },
  hutor: { name: 'Хутор Пасечника', elder: 'efim', fine: 80 },
  izdelie: { name: 'Изделие', elder: 'laptev', fine: IZDELIE_FINE },
  v156: { name: 'Убежище 156', elder: 'v156_vershinin', fine: 120 },
  arsenal: { name: 'Форт «Арсенал-9»', elder: 'voron', fine: 150 },
  v189: { name: 'Убежище 189', elder: 'v189_sema', fine: 100 },
};
/** Флаг розыска в поселении (общий для отряда: «синих» запоминают всех вместе) */
export const wantedFlag = (t: Town) => `wanted_${t}`;

/** Места на карте: название при входе, метка на компасе, круг «здесь не устраивать событий» */
export interface WastePlace { id: string; name: string; sub: string; x: number; z: number; r: number; town?: Town }
export const PLACES: WastePlace[] = [
  { id: 'hills', name: 'Солнечные Холмы', sub: 'посёлок. Отбились три дня назад', x: 461, z: 96, r: 45 },
  { id: 'klyuch', name: 'Сухой Ключ', sub: 'деревня у пересохшего колодца', x: 330, z: 384, r: 46, town: 'klyuch' },
  { id: 'wheel', name: 'Колесо', sub: 'логово банды Короля Покрышек', x: 330, z: 0, r: 40 },
  { id: 'gora', name: 'Гора Мусора', sub: 'город, который сам себя собрал', x: 958, z: 60, r: 62, town: 'gora' },
  { id: 'harbor', name: 'Тихая Гавань', sub: 'трейлерный парк. Тихо — потому что гули', x: 820, z: 330, r: 26 },
  { id: 'zeppelin', name: 'Обломки «Буревестника»', sub: 'дирижабль «Купол-Строй»', x: 1004, z: 254, r: 34 },
  { id: 'hmyr', name: 'Застава Хмыря', sub: 'шлагбаум. Проезд — по договорённости', x: 838, z: 46, r: 18 },
  { id: 'hutor', name: 'Хутор Пасечника', sub: 'мёд, пчёлы и ружьё', x: 990, z: 532, r: 22, town: 'hutor' },
  { id: 'izdelie', name: 'Посёлок «Изделие»', sub: 'воронка вокруг «Изделия № 7» и Сторожа Тишины', x: IZDELIE.cx, z: IZDELIE.cz, r: IZDELIE.r, town: 'izdelie' },
  { id: 'arsenal', name: 'Форт «Арсенал-9»', sub: 'Орден Стального Купола', x: FORT.x, z: FORT.z, r: 74, town: 'arsenal' },
  ...MEDNOGORSK_PLACES,
  ...UNION_PLACES,
  { id: 'zavtra', name: 'Врата города «Завтра»', sub: 'Восточное плато · Выставка-2077', x: 1056, z: 150, r: 22 },
];
export const placeAt = (x: number, z: number) => PLACES.find(p => Math.hypot(x - p.x, z - p.z) < p.r);

/** Асфальт к поселениям (кроме шоссе №7): машина идёт по нему на полном ходу */
export const PAVED: [number, number][][] = [
  [[508, 40], [560, 41], [640, 43], [730, 46], [800, 48], [838, 48], [880, 56], [904, 60]],       // Восточное шоссе: мимо Изделия и заставы Хмыря к Горе Мусора
  [[572, 430], [680, 424], [760, 440], [830, 452], [900, 470], [960, 484], [984, 496]],            // Южная дорога: к Хутору Пасечника
  ELEVATOR_PATH,                                                                                   // к Посту «Элеватор» (СЮО)
  [[548, 290], [500, 312], [450, 340], [412, 364], [392, 378]],                                    // Западная дорога: к Сухому Ключу
];
/** Дороги к местам (вид, случайные события, путь машин) — ломаные, как ROAD: сначала асфальт, потом грунтовки */
export const PATHS: [number, number][][] = [
  ...PAVED,
  [[418, 95], [396, 98], [380, 130], [384, 220], [396, 310], [392, 378], [375, 380], [296, 382]],  // старая тропа: Холмы — Сухой Ключ и его улица
  [[385, 115], [372, 60], [368, 10], [360, 0]],                                                    // к Колесу
  [[904, 60], [1010, 60], [1032, 96], [1038, 160], [1052, 180]],                                   // улица Горы Мусора и дальше к вратам «Завтра»
  [[766, 46], [784, 130], [776, 220], [794, 290], [811, 314]],                                     // к Тихой Гавани
  [[794, 290], [772, 350], [768, 441]],                                                            // от Гавани на Южную дорогу
  [[984, 496], [988, 518]],                                                                        // к Хутору
  [[1038, 160], [1050, 230], [1030, 274]],                                                         // к дирижаблю
  [[1030, 274], [1040, 380], [1006, 470], [984, 496]],                                             // от дирижабля к Хутору
  IZDELIE_PATH,                                                                                    // к посёлку «Изделие»
  [[296, 382], [283, 420], [300, 490], [340, 530], [374, 542]],                                    // в овраг за Сухим Ключом (Убежище 156)
  [[583, 512], [562, 530], [547, 524]],                                                            // к Убежищу 174
  [[595, 640], [660, 650], [716, 640]],                                                            // к Убежищу 163
  [[830, 452], [838, 530], [850, 600], [861, 616]],                                                // к Убежищу 189
  [[537, 232], [580, 240], [606, 234]],                                                            // к школе № 1
  [[559, 356], [548, 362], [534, 366], [503, 366], [503, 384], [489, 386]],                                                            // к форту «Арсенал-9»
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
  { id: 'k_luka', name: 'Дом Луки', x: 305, z: 370, w: 8, d: 7, door: 's', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_mitrich', name: 'Дом Митрича', x: 325, z: 370, w: 8, d: 7, door: 's', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_senka', name: 'Дом Сеньки', x: 345, z: 370, w: 8, d: 7, door: 's', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_south1', x: 315, z: 394, w: 8, d: 7, door: 'n', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_elder', name: 'Изба старосты', x: 335, z: 394, w: 10, d: 8, door: 'n', kind: 'hut', h: 3.4, town: 'klyuch' },
  { id: 'k_south3', x: 355, z: 394, w: 8, d: 7, door: 'n', kind: 'hut', h: 3, town: 'klyuch' },
  { id: 'k_barn', name: 'Амбар', x: 287, z: 369, w: 9, d: 8, door: 's', kind: 'hut', h: 4, town: 'klyuch' },
  // Гора Мусора: южнее улицы z = 60 — медпункт, бар «Шестерёнка», дом Головы
  { id: 'g_clinic', name: 'Медпункт', x: 930, z: 76, w: 10, d: 8, door: 'n', kind: 'scrap', h: 3, town: 'gora' },
  { id: 'g_bar', name: 'Бар «Шестерёнка»', x: 965, z: 76, w: 12, d: 9, door: 'n', kind: 'scrap', h: 3.4, town: 'gora' },
  { id: 'g_gaika', name: 'Дом Головы', x: 992, z: 80, w: 9, d: 8, door: 'n', kind: 'scrap', h: 3.2, town: 'gora' },
  // дирижабль: уцелевшая гондола, вход с юга
  { id: 'z_gondola', name: 'Гондола «Буревестника»', x: 1008, z: 262, w: 10, d: 5, door: 's', kind: 'hull', h: 3 },
  // хутор
  { id: 'h_house', name: 'Изба пасечника', x: 998, z: 538, w: 8, d: 7, door: 'w', kind: 'hut', h: 3, town: 'hutor' },
  // посёлок «Изделие» (M6.5 П1) + павильон «Медь-ТВ» + постройки Союза
  ...IZDELIE_HUTS,
  SHOW_HUT,
  ...UNION_HUTS,
  ...FORT_HUTS.map(h => ({ ...h, town: 'arsenal' as Town })),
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
/** Гора Мусора: стены, ворота на западе и востоке, улица z = 60 */
export const GORA = { x0: 906, x1: 1010, z0: 22, z1: 98, gate: [56, 64] as [number, number] };
/** Вышки Колеса: на площадке — стрелок (высота площадки — fly у raider_tower) */
export const TOWERS: [number, number][] = [[352, -11], [352, 11], [307, -23]];
/** Поля Сухого Ключа (изгородь и грядки) */
export const FIELDS = { x0: 300, x1: 360, z0: 404, z1: 422, gate: 330 };

export const PLACE_BOXES: Box[] = [
  ...HUTS.flatMap(h => walls(h.x, h.z, h.w, h.d, h.door, h.kind, h.h, h.dw)),
  ...FORT_PROPS,
  // ——— Сухой Ключ ———
  B(325, 383, 1.6, 1.6, 'well', 1.0),                                           // колодец посреди улицы
  B(352, 376.4, 3, 1, 'kiosk', 1.0),                                            // прилавок Луки
  B(337.5, 397.2, 1.4, 0.8, 'locker', 1.1),                                     // сундук старосты
  B(284, 366, 2.4, 1.2, 'crate', 1.2),                                           // закрома в амбаре
  B(302, 367.6, 1.4, 0.8, 'locker', 1.1), B(322, 367.6, 1.4, 0.8, 'locker', 1.1), B(348, 367.6, 1.2, 0.8, 'locker', 1.1),
  // изгородь полей: проход с севера у ворот
  B((FIELDS.x0 + FIELDS.gate - 1.5) / 2, FIELDS.z0, FIELDS.gate - 1.5 - FIELDS.x0, 0.2, 'fence', 1.1), B((FIELDS.gate + 1.5 + FIELDS.x1) / 2, FIELDS.z0, FIELDS.x1 - FIELDS.gate - 1.5, 0.2, 'fence', 1.1),
  B((FIELDS.x0 + FIELDS.x1) / 2, FIELDS.z1, FIELDS.x1 - FIELDS.x0, 0.2, 'fence', 1.1), B(FIELDS.x0, (FIELDS.z0 + FIELDS.z1) / 2, 0.2, FIELDS.z1 - FIELDS.z0, 'fence', 1.1), B(FIELDS.x1, (FIELDS.z0 + FIELDS.z1) / 2, 0.2, FIELDS.z1 - FIELDS.z0, 'fence', 1.1),
  // ——— Колесо ———
  ...junkWall(WHEEL.x0, WHEEL.z0, WHEEL.x1, WHEEL.z0), ...junkWall(WHEEL.x0, WHEEL.z1, WHEEL.x1, WHEEL.z1),
  ...junkWall(WHEEL.x0, WHEEL.z0 + 1.1, WHEEL.x0, WHEEL.z1 - 1.1), ...junkWall(WHEEL.x1, WHEEL.z0 + 1.1, WHEEL.x1, WHEEL.z1 - 1.1, [WHEEL.gate]),
  B(308, 0, 2.4, 3.2, 'tyres', 2.6),                                            // трон из покрышек
  B(322, -18, 4, 3, 'tent', 2.2), B(336, -18, 4, 3, 'tent', 2.2), B(322, 18, 4, 3, 'tent', 2.2), B(336, 18, 4, 3, 'tent', 2.2),
  B(312, -20, 2.6, 2.6, 'cage', 2.4), B(312, 20, 2.6, 2.6, 'cage', 2.4),           // клетки с пленными
  B(305.6, 7, 1.4, 0.9, 'locker', 1.0),                                         // сундук Короля
  B(343, -6, 1.2, 1.2, 'crate', 1.0), B(328, 12, 1.2, 1.2, 'crate', 1.0), B(346, 8, 2.4, 1.0, 'tyres', 1.2), B(318, -6, 2.2, 1.0, 'tyres', 1.2),
  ...TOWERS.map(([x, z]) => B(x, z, 1, 1, 'tower', 3.2)),
  // ——— Гора Мусора ———
  ...scrapWall(GORA.x0, GORA.z0, GORA.x1, GORA.z0), ...scrapWall(GORA.x0, GORA.z1, GORA.x1, GORA.z1),
  ...scrapWall(GORA.x0, GORA.z0 + 0.3, GORA.x0, GORA.z1 - 0.3, [GORA.gate]), ...scrapWall(GORA.x1, GORA.z0 + 0.3, GORA.x1, GORA.z1 - 0.3, [GORA.gate]),
  B(925, 52, 3, 1, 'kiosk', 1.0), B(940, 52, 3, 1, 'kiosk', 1.0), B(955, 52, 3, 1, 'kiosk', 1.0),          // Винтик, Клёпа, (Рита)
  B(985, 32, 14, 10, 'pile', 6),                                                // сама Гора: хлам до неба
  B(970, 40, 6, 2.4, 'container', 2.6), B(915, 34, 2.4, 6, 'container', 2.6), B(915, 88, 6, 2.4, 'container', 2.6), B(945, 90, 6, 2.4, 'container', 2.6), B(1000, 46, 2.4, 6, 'container', 2.6),
  B(965, 77.6, 6, 0.8, 'desk', 1.1),                                            // стойка бара
  B(934, 79.2, 1.2, 0.7, 'locker', 1.8), B(995.6, 83.2, 1, 0.8, 'safe', 1.2), B(968.6, 79.6, 1, 0.6, 'locker', 1.1),
  // ——— Тихая Гавань ———
  B(803, 324, 3, 7, 'trailer', 2.8), B(811, 327, 3, 7, 'trailer', 2.8), B(829, 324, 3, 7, 'trailer', 2.8), B(837, 327, 3, 7, 'trailer', 2.8), B(820, 342, 7, 3, 'trailer', 2.8),
  // ——— «Буревестник» ———
  B(996, 248, 40, 9, 'hull', 7),                                                // оболочка дирижабля (лежит на боку)
  B(986, 264, 2.4, 6, 'container', 2.6), B(1022, 266, 6, 2.4, 'container', 2.6), B(1018, 238, 2.4, 6, 'container', 2.6),
  B(1011, 261, 1, 0.8, 'safe', 1.2),
  // ——— Застава Хмыря: машины поперёк дороги, проезд посередине ———
  B(831, 41, 2.2, 5, 'wreck', 1.6), B(831, 55.5, 2.2, 5, 'wreck', 1.6), B(839, 41.5, 2, 2, 'tyres', 2.2), B(839, 54.5, 2, 2, 'tyres', 2.2),
  B(844, 37, 4, 3, 'tent', 2.2), B(842.4, 41.6, 1.2, 1.2, 'crate', 1.0),
  // ——— Хутор ———
  B(1000.6, 540.2, 1.2, 0.8, 'locker', 1.1),
  ...[0, 1, 2].flatMap(i => [0, 1].map(j => B(978 + i * 3, 540 + j * 3, 0.8, 0.8, 'hive', 1.0))),
  B(986, 530, 1, 2.6, 'kiosk', 1.0),                                            // стол с мёдом
  // ——— Посёлок «Изделие» (M6.5 П1) ———
  ...scrapWall(IZDELIE.x0, IZDELIE.z0, IZDELIE.x1, IZDELIE.z0),
  ...scrapWall(IZDELIE.x0, IZDELIE.z1, IZDELIE.x1, IZDELIE.z1, [IZDELIE.gate]),
  ...scrapWall(IZDELIE.x0, IZDELIE.z0 + 0.3, IZDELIE.x0, IZDELIE.z1 - 0.3),
  ...scrapWall(IZDELIE.x1, IZDELIE.z0 + 0.3, IZDELIE.x1, IZDELIE.z1 - 0.3),
  ...IZDELIE_PROPS,
  ...SHOW_PROPS,
  ...UNION_PROPS.filter(b => !(b.kind === 'shack' && b.x === 655.5 && b.z === 326.5)),
  ...VAULT_BOXES,
];

/** Помещения мест (путь ИИ через дверь; open — двор под открытым небом, от бури не спасает) */
export const PLACE_REGIONS: { id: string; x0: number; x1: number; z0: number; z1: number; door?: [number, number]; out?: [number, number]; open?: boolean }[] = [
  ...HUTS.map(h => {
    const o: [number, number] = h.door === 'n' ? [0, -1] : h.door === 's' ? [0, 1] : h.door === 'w' ? [-1, 0] : [1, 0];
    return { id: h.id, x0: h.x - h.w / 2, x1: h.x + h.w / 2, z0: h.z - h.d / 2, z1: h.z + h.d / 2, door: [h.x + o[0] * h.w / 2, h.z + o[1] * h.d / 2] as [number, number], out: o };
  }),
  { id: 'wheel', x0: WHEEL.x0, x1: WHEEL.x1, z0: WHEEL.z0, z1: WHEEL.z1, door: [WHEEL.x1, 0], out: [1, 0], open: true },
  { id: 'gora', x0: GORA.x0, x1: GORA.x1, z0: GORA.z0, z1: GORA.z1, door: [GORA.x0, 60], out: [-1, 0], open: true },
  { id: 'izdelie', x0: IZDELIE.x0, x1: IZDELIE.x1, z0: IZDELIE.z0, z1: IZDELIE.z1, door: [IZDELIE.cx, IZDELIE.z1], out: [0, 1], open: true },
];

// ——— жители ———
const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.55, ...o });
/** Житель места: разговор (talk — ключ диалога), торговля (shop, at — где стоит покупатель), карманы (pockets) */
export interface Dweller { id: string; name: string; x: number; z: number; yaw: number; town?: Town; look: NpcLook
  talk?: boolean; shop?: string; at?: [number, number]; pockets?: Record<string, number>; show?: string; gone?: string }
export const DWELLERS: Dweller[] = [
  // Сухой Ключ
  { id: 'agafya', name: 'Староста Агафья', x: 336.5, z: 395.4, yaw: Math.PI, town: 'klyuch', talk: true, pockets: { barn_key: 1, caps: 12 },
    look: L('f', 1, 'Hair_Long', '#c8c0b0', '#5a3a4a', '#d8c8a0', { mood: 'stern', height: 0.94, build: 0.4 }) },
  { id: 'luka', name: 'Фермер Лука', x: 352, z: 375.2, yaw: 0, town: 'klyuch', shop: 'luka', at: [352, 377.6], pockets: { caps: 30, water: 1 },
    look: L('m', 2, 'Hair_SimpleParted', '#6a4a2a', '#6d7a3a', '#c9b28a', { mood: 'smile', beard: true, build: 0.8 }) },
  { id: 'mitrich', name: 'Дед Митрич', x: 327.6, z: 383, yaw: -Math.PI / 2, town: 'klyuch', talk: true, pockets: { clock: 1, caps: 6 },
    look: L('m', 0, 'Hair_Long', '#e8e8e8', '#4a4030', '#8a7a5a', { mood: 'smile', beard: true, height: 0.93, build: 0.3, dirt: 0.7 }) },
  { id: 'senka', name: 'Сенька', x: 318, z: 383.5, yaw: Math.PI / 2, town: 'klyuch', talk: true, show: 'freed_senka',
    look: L('m', 1, 'Hair_Buzzed', '#8a5a2a', '#5a5a3a', '#a8a080', { mood: 'worried', height: 0.88, build: 0.2, dirt: 0.8 }) },
  // Колесо: пленники в клетках (уходят, когда их освободили)
  { id: 'senka_cage', name: 'Сенька (в клетке)', x: 312, z: -20, yaw: Math.PI / 2, look: L('m', 1, 'Hair_Buzzed', '#8a5a2a', '#5a5a3a', '#a8a080', { mood: 'worried', height: 0.88, build: 0.2, dirt: 0.9 }), gone: 'freed_senka' },
  { id: 'rita_cage', name: 'Торговка Рита (в клетке)', x: 312, z: 20, yaw: Math.PI / 2, look: L('f', 3, 'Hair_Long', '#2a1a10', '#8a4a2a', '#e8d7b0', { mood: 'worried', build: 0.5, dirt: 0.8 }), gone: 'freed_rita' },
  // Гора Мусора
  { id: 'vintik', name: 'Механик Винтик', x: 925, z: 50.6, yaw: 0, town: 'gora', shop: 'vintik', at: [925, 53.8], pockets: { spring: 2, ammo10: 12, caps: 25 },
    look: L('m', 3, 'Hair_Buzzed', '#1a1008', '#3a3a3a', '#c9a227', { mood: 'stern', build: 0.6, dirt: 0.8 }) },
  { id: 'klepa', name: 'Старьёвщица Клёпа', x: 940, z: 50.6, yaw: 0, town: 'gora', shop: 'klepa', at: [940, 53.8], pockets: { fuse: 1, copper: 2, caps: 18 },
    look: L('f', 0, 'Hair_BuzzedFemale', '#b8322a', '#6a5a3a', '#4a8a8a', { mood: 'smile', build: 0.4 }) },
  { id: 'rita', name: 'Торговка Рита', x: 955, z: 50.6, yaw: 0, town: 'gora', shop: 'rita', at: [955, 53.8], show: 'freed_rita',
    look: L('f', 3, 'Hair_Long', '#2a1a10', '#8a4a2a', '#e8d7b0', { mood: 'smile', build: 0.5 }) },
  { id: 'bint', name: 'Фельдшер Бинт', x: 930, z: 77.6, yaw: Math.PI, town: 'gora', shop: 'bint', at: [930, 75.6], pockets: { stim: 1, bandage: 1 },
    look: L('m', 1, 'Hair_SimpleParted', '#3a2a1a', '#d8d0c0', '#b8322a', { mood: 'calm', build: 0.3, dirt: 0.2 }) },
  { id: 'lyusya', name: 'Барменша Люся', x: 965, z: 78.9, yaw: Math.PI, town: 'gora', shop: 'lyusya', at: [965, 76.2], pockets: { caps: 40, cola: 1 },
    look: L('f', 2, 'Hair_Long', '#d8a050', '#7a2a3a', '#e8d7b0', { mood: 'smile', build: 0.6 }) },
  { id: 'gaika', name: 'Голова Гайка', x: 992, z: 81.4, yaw: Math.PI, town: 'gora', talk: true, pockets: { safe_key: 1, caps: 20 },
    look: L('f', 4, 'Hair_BuzzedFemale', '#1a1a1a', '#2a4a5a', '#c9a227', { mood: 'stern', height: 1.04, build: 0.7, dirt: 0.3 }) },
  { id: 'osya', name: 'Мальчишка Ося', x: 975, z: 53, yaw: Math.PI / 2, town: 'gora', talk: true,
    look: L('m', 2, 'Hair_Buzzed', '#3a2a1a', '#6a4a3a', '#a8a080', { mood: 'smile', height: 0.82, build: 0.15, dirt: 0.9 }) },
  // Хутор
  { id: 'efim', name: 'Пасечник Ефим', x: 987.6, z: 530, yaw: -Math.PI / 2, town: 'hutor', shop: 'efim', at: [984.6, 530], pockets: { honey: 1, caps: 15 },
    look: L('m', 0, 'Hair_Long', '#b8a888', '#c9b28a', '#5a5040', { mood: 'calm', beard: true, build: 0.7 }) },
  // Посёлок «Изделие» (M6.5 П1), персонажи долины (П13) и Пост «Элеватор» (П15)
  ...IZDELIE_DWELLERS,
  ...VALLEY_LEGENDS_NPCS.filter(n => !n.existingInIzdelie).map(n => ({ id: n.id, name: n.name, x: n.x, z: n.z, yaw: n.yaw, town: n.town, talk: true, look: n.look, pockets: n.pockets })),
  ...UNION_DWELLERS,
  ...FORT_DWELLERS,
  // Убежище 156 «Тихий Эфир» (В1): жители внутри (town v156), после совета — у двери и в Сухом Ключе
  ...V156_DWELLERS.map(d => ({ ...d, town: (d.id === 'v156_zahar_out' ? undefined : d.id === 'v156_tamara_klyuch' ? 'klyuch' : 'v156') as Town | undefined })),
  // Убежище 189 «Чёт-Нечет» (В4): жители и гости (town v189; штраф за кражу берёт управляющий Сёма)
  ...V189_DWELLERS.map(d => ({ ...d, town: 'v189' as Town })),
];
/** Дети и пленники: карманов нет */
const behind = (d: Dweller, k = 1.0): [number, number] => [d.x - Math.sin(d.yaw) * k, d.z - Math.cos(d.yaw) * k];
const front = (d: Dweller, k = 1.2): [number, number] => [d.x + Math.sin(d.yaw) * k, d.z + Math.cos(d.yaw) * k];

export const PLACE_NPCS: Npc[] = DWELLERS.map(d => ({ id: d.id, name: d.name, x: d.x, z: d.z, yaw: d.yaw, stages: SURF_ST, look: d.look, town: d.town, show: d.show, gone: d.gone }));

type PlaceUse = Interactable
export const PLACE_INTERACT: PlaceUse[] = [
  ...DWELLERS.flatMap(d => {
    const out: PlaceUse[] = [];
    if (d.talk) out.push({ id: `talk_${d.id}`, name: d.name, x: d.x, z: d.z, r: 2.2, hold: 0, npc: d.id, stages: SURF_ST, needs: d.show, gone: d.gone, place: true, town: d.town });
    if (d.shop) { const [x, z] = d.at ?? front(d); out.push({ id: `shop_${d.shop}`, name: d.name, x, z, r: 1.8, hold: 0, shop: d.shop, stages: SURF_ST, needs: d.show, place: true, town: d.town }); }
    if (d.pockets) { const [x, z] = behind(d); out.push({ id: `pocket_${d.id}`, name: `Обчистить карманы: ${d.name}`, x, z, r: 0.9, hold: 2.5, stages: SURF_ST, needs: d.show, place: true, town: d.town }); }
    return out;
  }),
  // клетки на Колесе: Взлом 25 — тихо; без навыка — сбить замок (громко: гарнизон поднимается)
  { id: 'cage_senka', name: 'Клетка: Сенька', x: 314, z: -20, r: 1.6, hold: 3, skill: ['Взлом', 25], fallback: { hold: 8, label: 'Сбить замок прикладом', alarm: true }, stages: SURF_ST, place: true, gone: 'freed_senka' },
  { id: 'cage_rita', name: 'Клетка: торговка Рита', x: 314, z: 20, r: 1.6, hold: 3, skill: ['Взлом', 25], fallback: { hold: 8, label: 'Сбить замок прикладом', alarm: true }, stages: SURF_ST, place: true, gone: 'freed_rita' },
  // колодец желаний: бросить крышку
  { id: 'wish_well', name: 'Бросить крышку в колодец', x: 325, z: 384.6, r: 1.4, hold: 1, stages: SURF_ST, place: true },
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
  ...ZAVTRA_INTERACT,
  ...PLATEAU_INTERACT,
  ...VAULT_INTERACT,
  ...V156_INTERACT,
  ...V189_INTERACT,
];

/** Что лежит в карманах (у каждого игрока — своя попытка) */
export const POCKETS: Record<string, Record<string, number>> = Object.fromEntries(DWELLERS.filter(d => d.pockets).map(d => [`pocket_${d.id}`, d.pockets!]));
export const dwellerOf = (useId: string) => DWELLERS.find(d => useId === `pocket_${d.id}` || useId === `talk_${d.id}` || (d.shop && useId === `shop_${d.shop}`));

// ——— контейнеры: свои у каждого игрока; owner — чужое (кража на глазах — розыск), lock — навык или ключ, needs — флаг ———
export const PLACE_CONTAINERS: Container[] = [
  // Сухой Ключ
  { id: 'k_barn', name: 'Амбарные закрома', x: 284, z: 367.4, items: { stew: 4, water: 4, cloth: 6, wood: 10, caps: 30 }, owner: 'klyuch', lock: ['Взлом', 40], key: 'barn_key' },
  { id: 'k_elder', name: 'Сундук старосты', x: 337.5, z: 396.2, items: { caps: 80, stim: 1, ammo44: 12, pins: 3 }, owner: 'klyuch', lock: ['Взлом', 30] },
  { id: 'k_luka', name: 'Погреб Луки', x: 302, z: 368.6, items: { venison: 2, water: 3, caps: 25, glue: 1 }, owner: 'klyuch' },
  { id: 'k_mitrich', name: 'Сундучок Митрича', x: 322, z: 368.6, items: { tube_radio: 1, cola: 2, clock: 1 }, owner: 'klyuch' },
  { id: 'k_senka', name: 'Сундук Сеньки', x: 348, z: 368.6, items: { caps: 15, bandage: 2, pins: 2 }, owner: 'klyuch' },
  // Колесо
  { id: 'w_king', name: 'Сундук Короля Покрышек', x: 305.6, z: 8, items: { caps: 200, smg: 1, ammo10: 60, stim: 3, chem: 4 }, lock: ['Взлом', 50], key: 'king_key' },
  { id: 'w_crate1', name: 'Рейдерский ящик', x: 343, z: -4.8, items: { ammo10: 24, shell12: 8, stew: 2 } },
  { id: 'w_crate2', name: 'Ящик с хабаром', x: 328, z: 13.2, items: { caps: 40, pipe: 1, toaster: 1, cola: 1 } },
  // Гора Мусора
  { id: 'g_vintik', name: 'Инструментальный ящик Винтика', x: 923.4, z: 50.6, items: { elec: 2, spring: 3, ammo10: 30 }, owner: 'gora' },
  { id: 'g_klepa', name: 'Жестянка Клёпы', x: 938.4, z: 50.6, items: { caps: 40, fuse: 2, copper: 3 }, owner: 'gora' },
  { id: 'g_clinic', name: 'Аптечный шкаф', x: 934, z: 78.4, items: { stim: 3, bandage: 4, chem: 2, radshield: 2, radaway: 1 }, owner: 'gora', lock: ['Взлом', 25] },
  { id: 'g_bar', name: 'Касса «Шестерёнки»', x: 968.6, z: 79, items: { caps: 90, cola: 2 }, owner: 'gora' },
  { id: 'g_safe', name: 'Сейф Головы', x: 995.6, z: 82.4, items: { caps: 150, ammo556: 30, elec: 2, stim: 2 }, owner: 'gora', lock: ['Взлом', 45], key: 'safe_key' },
  { id: 'g_home', name: 'Шкафчик в контейнере', x: 915, z: 86.4, items: { cola: 1, stew: 1, caps: 12 }, owner: 'gora' },
  { id: 'g_pile', name: 'Склон Горы (хлам)', x: 985, z: 38, items: { steel: 6, screw: 4, spring: 2, plastic: 3, copper: 2 } },
  // Тихая Гавань
  { id: 'h_tr1', name: 'Шкафчик в трейлере', x: 805, z: 324, items: { cola: 1, stew: 2, caps: 20 } },
  { id: 'h_tr2', name: 'Бардачок трейлера', x: 813, z: 327, items: { ammo10: 12, pins: 2, clock: 1 } },
  { id: 'h_tr3', name: 'Шкафчик в трейлере', x: 827, z: 324, items: { bandage: 2, rags: 2, phone: 1 } },
  { id: 'h_rita', name: 'Тайник Риты', x: 839, z: 327, items: { caps: 120, hunting: 1, ammo308: 10, stim: 2 }, needs: 'freed_rita' },
  // «Буревестник»
  { id: 'z_safe', name: 'Сейф с электронным замком', x: 1011, z: 261.8, items: { caps: 120, elec: 3, servo: 1, stim: 2, rifle: 1, radshield: 2, radaway: 1 }, lock: ['Наука', 35] },
  { id: 'z_cargo1', name: 'Грузовой контейнер «Купол-Строй»', x: 987.6, z: 264, items: { steel: 8, screw: 6, servo: 1 } },
  { id: 'z_cargo2', name: 'Грузовой контейнер «Купол-Строй»', x: 1019.6, z: 238, items: { chem: 4, glue: 2, elec: 2, stew: 3 } },
  // Застава Хмыря
  { id: 'hm_crate', name: 'Ящик Хмыря', x: 842.4, z: 42.8, items: { caps: 60, ammo10: 24, sawnoff: 1, shell12: 12 } },
  // Хутор
  { id: 'hu_store', name: 'Кладовая пасечника', x: 1000.6, z: 539.4, items: { honey: 4, caps: 40, ammo308: 10 }, owner: 'hutor', lock: ['Взлом', 20] },
  // Посёлок «Изделие» и Пост «Элеватор»
  ...IZDELIE_CONTAINERS,
  ...UNION_CONTAINERS,
  ...FORT_CONTAINERS,
];

/** Гарнизоны и ополчение: группы как у зверей (Fauna WILD). town — ополчение (мирное, пока нет розыска); respawn 0 — один раз */
export const PLACE_WILD: { id: string; type: string; at: [number, number][]; respawn: number; town?: Town }[] = [
  { id: 'klyuch_guard', type: 'militia', at: [[296, 378.6], [377, 384], [338, 387.6]], respawn: 600, town: 'klyuch' },
  { id: 'gora_guard', type: 'militia', at: [[909.6, 53], [909.6, 67], [1006.4, 53], [950, 64]], respawn: 600, town: 'gora' },
  { id: 'hutor_guard', type: 'militia', at: [[982, 522]], respawn: 600, town: 'hutor' },
  IZDELIE_GUARDS,
  UNION_GUARDS,
  FORT_GUARDS, PATROL_FOES,
  { id: 'wheel_gate', type: 'raider_smg', at: [[354, -5], [354, 5]], respawn: 900 },
  { id: 'wheel_in', type: 'raider', at: [[338, 9], [326, -8]], respawn: 900 },
  { id: 'wheel_shot', type: 'raider_shot', at: [[320, 6], [332, -12]], respawn: 900 },
  { id: 'wheel_pipe', type: 'raiderb', at: [[316, -12], [340, 18]], respawn: 900 },
  { id: 'wheel_tower', type: 'raider_tower', at: TOWERS, respawn: 900 },
  { id: 'wheel_king', type: 'tireking', at: [[311, 0]], respawn: 0 },
  { id: 'harbor', type: 'ghoul', at: [[815, 331], [823, 333], [819, 337], [808, 336], [832, 336]], respawn: 400 },
  { id: 'zep_s', type: 'sentry', at: [[990, 268], [1016, 270]], respawn: 900 },
  { id: 'zep_d', type: 'drone', at: [[1000, 272], [1012, 238]], respawn: 600 },
  { id: 'zep_l', type: 'loader', at: [[1026, 254]], respawn: 900 },
  { id: 'hmyr', type: 'raider', at: [[836, 44], [835, 51]], respawn: 600 },
  { id: 'hmyr_s', type: 'raider_rifle', at: [[845, 34]], respawn: 600 },
  { id: 'hmyr_b', type: 'raider_shot', at: [[839, 48]], respawn: 600 },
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
export const PLACE_DIALOGS: Record<string, Record<string, DlgNode>> = {
  agafya: {
    start: { who: 'Староста Агафья', text: 'Путники? Да ещё в синем. Воду пейте, кур не трогайте — кур у нас нет, но всё равно не трогайте. Чего надо?', options: [
      { text: 'Что это за место?', ok: 'about' },
      { text: 'Говорят, у вас беда.', ok: 'senka' },
      { text: 'Ничего. Хорошего дня.', ok: 'bye' },
    ] },
    about: { who: 'Староста Агафья', text: 'Сухой Ключ. Колодец без воды да три грядки. Живём тихо, пока рейдеры с Колеса не придут за «налогом». Лука торгует, Митрич болтает, я за всех отвечаю.', options: [
      { text: 'А что за Колесо?', ok: 'wheel' },
      { text: 'Понятно.', ok: 'bye' },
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
    bye: { who: 'Староста Агафья', text: 'Ступайте. И в колодец не плюйте — он и так сухой.', end: 'bye' },
    ...wanted('Староста Агафья', 'Вы! Мне всё про вас рассказали. Воров в Ключе не жалуют: штраф — сто крышек, или ополченцы проводят вас за околицу. Насовсем.', TOWNS.klyuch.fine, 50),
  },
  mitrich: {
    start: { who: 'Дед Митрич', text: 'А, синенькие! Знаете, почему колодец зовут Сухим Ключом? Воды в нём нет с позапрошлой войны. А мы всё равно черпаем. Из принципа.', options: [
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
    ...V156_MITRICH,
  },
  senka: {
    start: { who: 'Сенька', text: 'Спасибо, что вытащили! Король там орал про какую-то «налоговую реформу». Бабушка вам что-то приготовила, зайдите к ней.', end: 'bye' },
  },
  gaika: {
    start: { who: 'Голова Гайка', text: 'Добро пожаловать на Гору Мусора, единственный город, который сам себя собрал. Правило одно: чужое не трогать. Остальное обсудим.', options: [
      { text: 'Что у вас есть?', ok: 'about' },
      { text: 'Кто такой Король Покрышек?', ok: 'king' },
      { text: 'Пока.', ok: 'bye' },
    ] },
    about: { who: 'Голова Гайка', text: 'Винтик продаёт и чинит стволы, Клёпа — хлам, Бинт штопает, у Люси в «Шестерёнке» наливают. Тронете чужое — ополчение дважды не спрашивает.', options: [{ text: 'Понял.', ok: 'bye' }] },
    king: { who: 'Голова Гайка', text: 'Сидит в Колесе, южнее Сухого Ключа. Его ребята сожгли наш обоз. Принесёте весть, что Король больше не король, — двести крышек из городской кассы.', options: [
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
};
/** Что достаётся за ограбленный без боя обоз */
export const CONVOY_PACK = { caps: 120, stim: 2, ammo556: 30, chem: 3, elec: 2, copper: 4 };
/** Шанс обчистить карманы: Проворство, присевшему легче */
export const pocketChance = (agility: number, crouch: boolean) => Math.max(0.1, Math.min(0.95, 0.35 + agility / 100 + (crouch ? 0.25 : 0)));
/** Свидетели: жители видят на 12 м (присевшего — на 6), ополчение — на 16 м (присевшего — на 8) */
export const WITNESS = { npc: 12, npcCrouch: 6, guard: 16, guardCrouch: 8 };
