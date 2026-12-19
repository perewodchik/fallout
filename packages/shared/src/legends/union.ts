// Линия «Союз Южных Общин» (M6.5 П15–П17):
// — П15: Пост № 3 «Элеватор», фракция СЮО, репутация, облигации и законы поста, 8 именных персонажей, громкоговоритель.
// — П16: Задания R01–R04 и переиспользуемые механики 16 (предвыборная кампания), 17 (курс и биржа), 18 (следопыт/погоня), 19 (межевание вдвоём).
// — П17: Задания R05–R07 и переиспользуемые механики 20 (шифр по плёнкам), 21 (КПП и документы), 22 (договор из пунктов).
// Документы: docs/locations/elevator.md, docs/content/union-characters.md, docs/missions/r01..r07, docs/systems/legends-mechanics.md#16-22
import { S } from '../stages.ts';
import { isBetween } from '../clock.ts';
import type { Box, BoxKind } from '../world.ts';
import type { Interactable, NpcLook, DlgNode } from '../mission.ts';
import type { ItemDef, Container } from '../items.ts';
import type { WastePlace } from '../places.ts';
import type { Shop } from '../economy.ts';
import type { FlagValue, WorldFlags } from './flags.ts';
import { VOICE_TAPES, tapeDisplayText } from './tapes.ts';
import { POST, POST_PROPS, inPost } from './post3.ts';

const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h = 3): Box => ({ x, z, w, d, h, kind });
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook =>
  ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.35, ...o });

// ============================================================================
// 1. ГЕОГРАФИЯ И ПЛАН ПОСТА «ЭЛЕВАТОР» (свободный южный сектор долины)
// ============================================================================
// Проверка соседей по places.ts и surface.ts:
// — Сухой Ключ: (330, 114, r=46), поля x=300..360, z=134..152
// — Отшельник Пахом (chapter2.ts): (418, 140)
// — Солнечные Холмы: x=430..490, z=75..115
// — Шоссе № 7: x≈512..516, z=130..172
// — Атом-Ойл: см. STATION в anchors.ts
// — Тихая Гавань: (681, 140, r=26) → x=655..707
// Сектор (576, 134, r=36) [x=540..612, z=98..170] ПОЛНОСТЬЮ СВОБОДЕН.

export interface ElevatorSilo {
  num: 1 | 2 | 3 | 4 | 5 | 6;
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  r: number;
  h: number;
}

export const ELEVATOR = {
  cx: 776,
  cz: 344,
  r: 36,
  x0: 742,
  x1: 810,
  z0: 312,
  z1: 376,
  /** Ворота КПП «Ворота» (выход на запад, к шоссе № 7) */
  gate: [POST.gate.x, POST.gate.z] as [number, number],
  /** Фотобудка моментального фото: снаружи, перед воротами */
  photobooth: [738.4, 332.2] as [number, number],
  /** Рынок «Две цены» и доска курса облигаций */
  market: [756, 320] as [number, number],
  /** Лагерь беженцев в нижнем городе */
  refugeeCamp: [752, 357] as [number, number],
  /** Мачта громкоговорителя Союза */
  loudspeaker: [780, 343] as [number, number],
  /** Зерновой ковшовый лифт на грузовом дворе у башни 5 */
  grainLift: [780, 361] as [number, number],
  /** Бронедрезина Союза на ж/д ветке вдоль южной стороны поста */
  drezina: [788, 369] as [number, number],
  /** Рельсовая ветка (от ж/д моста на юг-восток мимо Элеватора) */
  railTrack: [[742, 369], [810, 369]] as [[number, number], [number, number]],
  /** Внутренняя зона башен (здесь действуют законы: оружие в кобуре, комендантский час, только облигации) */
  towersZone: { x0: 766, x1: 806, z0: 326, z1: 360 },
  /** Шесть 40-метровых (в игровом масштабе 22–26 м) бетонных башен-силосов */
  silos: [
    { num: 1, id: 'silo_1', name: 'Башня 1 · Казарма', role: 'Казарма гарнизона и комната капитана Гуменюка', x: 774, z: 334, r: 4.3, h: 24 },
    { num: 2, id: 'silo_2', name: 'Башня 2 · Казначейство', role: 'Банк облигаций, печатный станок и золотое хранилище Шпака', x: 786, z: 334, r: 4.3, h: 25 },
    { num: 3, id: 'silo_3', name: 'Башня 3 · Комиссариат', role: 'Кабинет комиссара Бравиной, суд и избирком', x: 798, z: 334, r: 4.3, h: 26 },
    { num: 4, id: 'silo_4', name: 'Башня 4 · Школа и мастерская', role: 'Школа, клуб и мастерская Зинаиды «Плакат»', x: 774, z: 352, r: 4.3, h: 22 },
    { num: 5, id: 'silo_5', name: 'Башня 5 · Больница и лифт', role: 'Лазарет Союза и ковшовый зерновой лифт', x: 786, z: 352, r: 4.3, h: 23 },
    { num: 6, id: 'silo_6', name: 'Башня 6 · Архив Хартии', role: 'Архив Ефима Летописца и вышка Степных ходоков на крыше', x: 798, z: 352, r: 4.3, h: 26 },
  ] as ElevatorSilo[],
} as const;

/** Подъездная дорога от шоссе № 7 к КПП Поста «Элеватор» */
export const ELEVATOR_PATH: [number, number][] = [[554, 330], [600, 331], [680, 338], [744, 340]];

/** Сруб семьи Гречко у Сухого Ключа (R04: надел № 117 — восточнее полей Сухого Ключа, не пересекает r=46 и Пахома) */
export const GRECHKO_HOMESTEAD = {
  x: 388,
  z: 578,
  cabin: { x: 388, z: 578, w: 7, d: 6 },
  fieldCenter: [370, 584] as [number, number],
};

/** Пещера-укрытие дезертира Юрко у реки Медянки (R03) */
export const YURKO_HIDEOUT = {
  x: 452,
  z: -252,
  highwayIntercept: [508, 12] as [number, number],
};

/** Нейтральная баржа переговоров на Медянке (R07) + дублирующий стол переговоров в Комиссариате Элеватора */
export const TREATY_LOCATION = {
  barge: [534, -284] as [number, number],
  elevatorTable: [795.2, 335.5] as [number, number],
};

/** Места карты для подключения в PLACES (places.ts) */
export const UNION_PLACES: WastePlace[] = [
  {
    id: 'elevator',
    name: 'Пост № 3 «Элеватор»',
    sub: 'город Союза Южных Общин: шесть силосов, Хартия и облигации',
    x: ELEVATOR.cx,
    z: ELEVATOR.cz,
    r: ELEVATOR.r,
  },
];

export interface UnionHut {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  door: 'n' | 's' | 'w' | 'e';
  kind: BoxKind;
  h: number;
}

export const UNION_HUTS: UnionHut[] = [
  { id: 'u_grechko', name: 'Сруб семьи Гречко (надел № 117)', x: GRECHKO_HOMESTEAD.x, z: GRECHKO_HOMESTEAD.z, w: 7, d: 6, door: 'w', kind: 'hut', h: 3.1 },
];

/** Столкновения и основные пропы Поста «Элеватор» (все BoxKind валидны в world.ts) */
export const UNION_PROPS: Box[] = [
  ...POST_PROPS,
  B(1357.6, 78.5, 0.6, 2.2, 'prop', 2.3),                                     // менялы Горы Мусора
  // укрытие Юрко у Медянки: старая бетонная труба водостока, лежит на боку, вход к реке (вид — UnionYard.tsx: Hideout)
  B(YURKO_HIDEOUT.x - 3.2, YURKO_HIDEOUT.z - 0.4, 1.9, 3.4, 'prop', 1.7),
  // Сруб Гречко и сарай у Сухого Ключа
  B(GRECHKO_HOMESTEAD.x + 5.2, GRECHKO_HOMESTEAD.z + 2.4, 2.4, 2.2, 'crate', 1.6),
];

export const UNION_GUARDS = {
  id: 'elevator_guard',
  type: 'militia',
  at: [[740.4, 343.6], [745.6, 344.6], [767.4, 341], [783, 341.2], [803.6, 341], [766.6, 326.6], [776, 362.4]] as [number, number][],
  respawn: 480,
  town: 'elevator' as const,
};

// ============================================================================
// 2. ФРАКЦИЯ СЮО, РЕПУТАЦИЯ, ВАЛЮТА (ОБЛИГАЦИИ) И ЗАКОНЫ ПОСТА
// ============================================================================

export const UNION_FACTION = {
  id: 'union',
  name: 'Союз Южных Общин',
  short: 'СЮО',
  motto: 'Вода — общая. Голос — у каждого.',
  repFlag: 'union_rep',
  wantedFlag: 'wanted_elevator',
  currencyId: 'union_bond',
  baseRate: 1.0,             // стартовый курс: 1 облигация = 1.0 крышки
  minRate: 0.05,
  maxRate: 2.5,
  rateLagHours: 8,           // задержка обновления курса на Горе Мусора (для арбитража R02)
  citizenDiscount: 0.15,     // скидка гражданам Союза в облигациях
  jailRealSeconds: 60,       // явка: 1 минута реального времени (ускоренные сутки)
  curfew: { from: '22:00', to: '06:00' },
  repTiers: [
    { min: -100, id: 'enemy', name: 'Враг Союза', desc: 'Портреты на всех столбах. Патрули стреляют.' },
    { min: -25, id: 'suspect', name: 'Подозрительный', desc: 'Досмотр на КПП усилен, цены в облигациях +15%.' },
    { min: 0, id: 'temp', name: 'Временный житель', desc: 'Нейтральное отношение. Нужен пропуск в башни.' },
    { min: 35, id: 'citizen', name: 'Гражданин Союза', desc: 'Пропуск во все башни, скидка 15% в облигациях.' },
    { min: 75, id: 'charter_hero', name: 'Герой Хартии', desc: 'Слово банды имеет вес в Совете и на переговорах.' },
  ] as const,
} as const;

export function unionRepTier(rep: number) {
  let best: (typeof UNION_FACTION.repTiers)[number] = UNION_FACTION.repTiers[0];
  for (const t of UNION_FACTION.repTiers) if (rep >= t.min) best = t;
  return best;
}

export interface UnionLaw {
  id: 'holster' | 'curfew' | 'bonds_only' | 'surrender';
  title: string;
  desc: string;
}

export const UNION_LAWS: UnionLaw[] = [
  { id: 'holster', title: 'Оружие в кобуре', desc: 'В башнях и на Проспекте Хартии оружие убирают (X). Забудете — патруль напомнит, а потом уберёт сам.' },
  { id: 'curfew', title: 'Комендантский час 22:00–06:00', desc: 'Ночью на галереях патрули. Без дела не ходят и не шумят.' },
  { id: 'bonds_only', title: 'Облигации в башнях', desc: 'Внутри башен расплата только облигациями Союза. Крышки принимают только на рынке «Две цены» внизу.' },
  { id: 'surrender', title: 'Явка вместо штрафа', desc: 'За кражу и стрельбу объявят розыск. Крышками не откупиться: нужна явка дежурному (отсидеть ускоренную минуту) или поручительство гражданина.' },
];

export function isUnionCurfew(worldTime: number): boolean {
  return isBetween(worldTime, UNION_FACTION.curfew.from, UNION_FACTION.curfew.to);
}

export function inElevator(x: number, z: number): boolean {
  return Math.hypot(x - ELEVATOR.cx, z - ELEVATOR.cz) <= ELEVATOR.r;
}

export function inElevatorTowers(x: number, z: number): boolean {
  const z0 = ELEVATOR.towersZone;
  return x >= z0.x0 && x <= z0.x1 && z >= z0.z0 && z <= z0.z1;
}

// ============================================================================
// 3. ПРЕДМЕТЫ И ТОРГОВЦЫ СОЮЗА (UNION_ITEMS, UNION_SHOPS)
// ============================================================================

export const UNION_ITEMS: Record<string, ItemDef> = {
  union_bond: {
    id: 'union_bond', name: 'Облигация Союза', cat: 'money', w: 0, price: 1,
    desc: 'Бумажная купюра Союза Южных Общин с портретом Ани Зотовой. Обеспечена хлебом и водой — пока верят.',
  },
  union_gold_bar: {
    id: 'union_gold_bar', name: 'Золотой слиток Союза', cat: 'junk', w: 8, price: 900,
    desc: 'Тяжёлый слиток из золотого запаса казначейства. Единственное настоящее золото в долине.',
  },
  union_pass_temp: {
    id: 'union_pass_temp', name: 'Пропуск временного жителя', cat: 'key', w: 0, price: 0,
    desc: 'Бесплатный пропуск через КПП «Ворота» с моментальной фотографией. Пускает в нижний город и днём к башням.',
  },
  union_pass_night: {
    id: 'union_pass_night', name: 'Ночной пропуск Элеватора', cat: 'key', w: 0, price: 0,
    desc: 'Разрешение находиться на галереях во время комендантского часа (22:00–06:00).',
  },
  union_pass_officer: {
    id: 'union_pass_officer', name: 'Пропуск офицера СЮО', cat: 'key', w: 0, price: 0,
    desc: 'Открывает казарму, оружейную гарнизона и ночные галереи. Подпись капитана Гуменюка.',
  },
  union_citizen_card: {
    id: 'union_citizen_card', name: 'Удостоверение гражданина СЮО', cat: 'key', w: 0, price: 0,
    desc: 'Полные права гражданина Союза: вход во все башни, скидка 15% в облигациях, право голоса.',
  },
  union_photo: {
    id: 'union_photo', name: 'Фотография отряда (Элеватор)', cat: 'key', w: 0, price: 0,
    desc: 'Чёрно-белый снимок из довоенной фотобудки у КПП. Можно повесить на стене базы.',
  },
  union_grain_sack: {
    id: 'union_grain_sack', name: 'Мешок южного зерна', cat: 'aid', w: 6, price: 85,
    desc: 'Тяжёлый мешок отборной пшеницы Союза. Дорого ценится в Изделии и Сухом Ключе. +30 ХП при готовке.', heal: 30, healTime: 5,
  },
  union_rifle: {
    id: 'union_rifle', name: 'Винтовка Союза обр. 2140', cat: 'weapon', w: 5.5, price: 520,
    desc: 'Штатная затворная винтовка с южного завода. Простая, точная, без лишних деталей.',
  },
  union_secret_order: {
    id: 'union_secret_order', name: 'Секретный приказ Совета СЮО', cat: 'key', w: 0, price: 0,
    desc: 'Из сейфа Бравиной: «Если долина не подпишет договор до осени — взять водохранилище Ясное силой».',
  },
  union_assault_plan: {
    id: 'union_assault_plan', name: 'План штурма «Ясного»', cat: 'key', w: 0, price: 0,
    desc: 'Из стола капитана Гуменюка: маршруты штурмовых рот и дата выдвижения без ведома комиссара.',
  },
  union_death_notices: {
    id: 'union_death_notices', name: 'Неотправленные похоронки (23 шт.)', cat: 'key', w: 0, price: 0,
    desc: 'Похоронки на погибших солдат гарнизона, которые Гуменюк так и не решился отправить семьям.',
  },
  polyn_deserter_list: {
    id: 'polyn_deserter_list', name: 'Список троп Полыни', cat: 'key', w: 0, price: 0,
    desc: 'Тайный список дезертиров, которым Полынь помогла уйти. Если попадёт к Гуменюку — её расстреляют.',
  },
  union_emission_book: {
    id: 'union_emission_book', name: 'Настоящая книга эмиссии', cat: 'key', w: 0, price: 0,
    desc: 'Доказательство из хранилища Шпака: облигаций напечатано втрое больше, чем хлеба и воды в запасах.',
  },
  union_print_plate: {
    id: 'union_print_plate', name: 'Печатная форма облигации', cat: 'key', w: 0.8, price: 0,
    desc: 'Медное клише с портретом Ани Зотовой. Позволяет печатать фальшивые облигации на базе (R02).',
  },
  shpak_abacus_code: {
    id: 'shpak_abacus_code', name: 'Запись кода со счётов Шпака', cat: 'key', w: 0, price: 0,
    desc: 'Костяшки на счётах казначея выставлены на сегодняшний код хранилища-силоса.',
  },
  sornyak_posters: {
    id: 'sornyak_posters', name: 'Плакаты «Сорняка» и трафарет', cat: 'key', w: 0.2, price: 0,
    desc: 'Злые ночные карикатуры на Совет Союза из мастерской Зинаиды.',
  },
  yurko_soldier_book: {
    id: 'yurko_soldier_book', name: 'Солдатская книжка Юрко', cat: 'key', w: 0, price: 0,
    desc: 'Учётная книжка рядового Юрко. На обороте карандашом — чёрточки счёта каравана.',
  },
  land_deed_117: {
    id: 'land_deed_117', name: 'Свидетельство о наделе № 117', cat: 'key', w: 0, price: 0,
    desc: 'Бумага Союза с тремя печатями, закрепляющая поле у Сухого Ключа за семьёй Гречко.',
  },
  theodolite: {
    id: 'theodolite', name: 'Теодолит Евсея', cat: 'key', w: 1.5, price: 140,
    desc: 'Оптический геодезический прибор: снимает точный азимут и дистанцию до межевых столбов (R04).',
  },
  anya_diary: {
    id: 'anya_diary', name: 'Дневник Ани Зотовой (оригинал)', cat: 'key', w: 0.3, price: 0,
    desc: 'Реликвия архива Хартии. Последняя страница исписана столбцами цифр «плёнка-секунда-слово».',
  },
  anya_diary_copy: {
    id: 'anya_diary_copy', name: 'Копия дневника Ани Зотовой', cat: 'key', w: 0.2, price: 0,
    desc: 'Дар архивариуса Ефима. 12 страниц пути от Медногорска до канала. +5 к Красноречию.',
  },
  commissar_stamp: {
    id: 'commissar_stamp', name: 'Печать комиссариата СЮО', cat: 'key', w: 0.1, price: 0,
    desc: 'Круглая печать с колосом и каплей. Ключ к подделке пропусков на КПП (R06).',
  },
  fake_papers: {
    id: 'fake_papers', name: 'Поддельные документы КПП', cat: 'key', w: 0, price: 0,
    desc: 'Справка и пропуск с оттиском печати комиссариата. Проведут беженцев мимо патруля (R06).',
  },
};

export interface UnionShop extends Shop {
  currency: 'caps' | 'union_bond' | 'both';
  inTowers?: boolean;
}

export const UNION_SHOPS: Record<string, UnionShop> = {
  union_market: {
    id: 'union_market',
    name: 'Торговка Дуся',
    title: 'РЫНОК «ДВЕ ЦЕНЫ» · НИЖНИЙ ГОРОД',
    caps: 450,
    currency: 'both',
    stock: { union_grain_sack: 6, water: 14, stew: 10, bandage: 8, cloth: 12, camp_kit: 4, ammo308: 20, ammo10: 96 },
    buys: ['aid', 'junk', 'part', 'ammo'],
    bonus: { aid: 1.2 },
  },
  union_tools: {
    id: 'union_tools',
    name: 'Скобяной ряд Сени',
    title: 'СКОБЯНОЙ РЯД · КРЫШКИ И ОБЛИГАЦИИ',
    caps: 320,
    currency: 'both',
    stock: { steel: 16, screw: 24, spring: 10, wood: 20, glue: 6, copper: 8, concrete: 12 },
    buys: ['part', 'junk', 'weapon'],
    bonus: { part: 1.15 },
  },
  union_quartermaster: {
    id: 'union_quartermaster',
    name: 'Каптенармус Зосим',
    title: 'ИНТЕНДАНТ СЮО · ТОЛЬКО ОБЛИГАЦИИ',
    caps: 650,
    currency: 'union_bond',
    inTowers: true,
    stock: { union_rifle: 2, ammo308: 40, ammo556: 90, stim: 6, radshield: 4, pins: 6, steel: 20 },
    buys: ['weapon', 'ammo', 'part'],
  },
  union_apothecary: {
    id: 'union_apothecary',
    name: 'Фельдшер Ася',
    title: 'БОЛЬНИЦА СОЮЗА · ТОЛЬКО ОБЛИГАЦИИ',
    caps: 400,
    currency: 'union_bond',
    inTowers: true,
    stock: { stim: 12, bandage: 16, radaway: 6, radshield: 6, water: 12, chem: 8 },
    buys: ['aid', 'part'],
  },
};

// ============================================================================
// 4. 8 ИМЕННЫХ ПЕРСОНАЖЕЙ СОЮЗА, КОНТЕЙНЕРЫ И ДИАЛОГИ
// ============================================================================

export interface UnionDweller {
  id: string;
  name: string;
  title: string;
  x: number;
  z: number;
  yaw: number;
  tower?: number;
  look: NpcLook;
  talk?: boolean;
  shop?: string;
  at?: [number, number];
  pockets?: Record<string, number>; back?: number;
  show?: string;
  gone?: string;
  /** Чьи: карманы и вещи жителей Поста — кража на глазах объявляет розыск (Towns.witness) */
  town?: 'elevator';
}

const UNION_DWELLERS_RAW: UnionDweller[] = [
  {
    id: 'bravina', name: 'Комиссар Лидия Бравина', title: 'Комиссар Поста «Элеватор» (башня 3)',
    x: 798, z: 330.2, yaw: 0, tower: 3, talk: true,
    pockets: { union_pass_night: 1, union_bond: 45 },
    look: L('f', 1, 'Hair_BuzzedFemale', '#8b8378', '#5b6166', '#d8b43c', { mood: 'calm', height: 0.99, build: 0.45, dirt: 0.15 }),
  },
  {
    id: 'gumenyuk', name: 'Капитан Тарас Гуменюк', title: 'Командир гарнизона (башня 1)',
    x: 774, z: 330.4, yaw: 0, tower: 1, talk: true,
    pockets: { union_pass_officer: 1, union_bond: 30, ammo44: 12 },
    look: L('m', 2, 'Hair_Buzzed', '#5a4e44', '#635c46', '#c9a227', { mood: 'stern', beard: true, height: 1.04, build: 0.85, dirt: 0.35 }),
  },
  {
    id: 'polyn', name: 'Полынь, Степная ходок', title: 'Разведчица Союза (вышка башни 6)',
    x: 805.6, z: 352, yaw: -Math.PI * 0.6, tower: 6, talk: true,
    pockets: { ammo308: 10, water: 2, union_bond: 20 },
    look: L('f', 2, 'Hair_Long', '#3a2c1e', '#5a4630', '#a69668', { mood: 'stern', height: 1.03, build: 0.45, dirt: 0.65 }),
  },
  {
    id: 'shpak', name: 'Казначей Эммануил Шпак', title: 'Глава казначейства (башня 2)',
    x: 785, z: 333.8, yaw: 0, tower: 2, talk: true,
    pockets: { shpak_abacus_code: 1, union_bond: 80 },
    look: L('m', 0, '', '#b8b0a0', '#3f474f', '#d8b43c', { mood: 'calm', height: 0.93, build: 0.35, dirt: 0.1 }),
  },
  {
    id: 'zinaida', name: 'Зинаида «Плакат»', title: 'Художница-агитатор (башня 4)',
    x: 772.4, z: 354.6, yaw: Math.PI, tower: 4, talk: true,
    pockets: { cloth: 2, glue: 1, union_bond: 25 },
    look: L('f', 1, 'Hair_Long', '#7a3320', '#4d6558', '#e2b548', { mood: 'smile', height: 0.96, build: 0.45, dirt: 0.5 }),
  },
  {
    id: 'efim_arch', name: 'Архивариус Ефим Летописец', title: 'Хранитель архива Хартии (башня 6)',
    x: 798, z: 354.8, yaw: Math.PI, tower: 6, talk: true,
    pockets: { commissar_stamp: 1, union_bond: 15 },
    look: L('m', 0, 'Hair_Long', '#e6e2d8', '#685e4c', '#e6e2d8', { mood: 'calm', beard: true, height: 0.94, build: 0.25, dirt: 0.15 }),
  },
  {
    id: 'yurko', name: 'Юрко, дезертир', title: 'Беглый рядовой гарнизона (укрытие у реки)',
    x: YURKO_HIDEOUT.x, z: YURKO_HIDEOUT.z, yaw: Math.PI * 0.4, talk: true,
    show: 'r03_started', gone: 'r03_yurko_gone',
    pockets: { yurko_soldier_book: 1 },
    look: L('m', 1, 'Hair_Buzzed', '#6e5034', '#7a6c4c', '#8a7e5c', { mood: 'worried', height: 0.95, build: 0.3, dirt: 0.75 }),
  },
  {
    id: 'grechko', name: 'Остап Гречко', title: 'Переселенец Союза (надел № 117 у Сухого Ключа)',
    x: GRECHKO_HOMESTEAD.x - 5, z: GRECHKO_HOMESTEAD.z, yaw: -Math.PI / 2, talk: true,
    pockets: { land_deed_117: 1, union_grain_sack: 1 },
    look: L('m', 2, 'Hair_SimpleParted', '#543c22', '#6e6442', '#d2b458', { mood: 'worried', beard: true, height: 1.0, build: 0.7, dirt: 0.55 }),
  },
  {
    id: 'u_sergeant', name: 'Сержант Груша', title: 'Старшая смены на воротах',
    x: 735, z: 336.4, yaw: -Math.PI / 2, talk: true, pockets: { union_bond: 12, ammo308: 5 },
    look: L('f', 2, 'Hair_Long', '#3a2a20', '#635c46', '#c9a227', { mood: 'stern', height: 1.0, build: 0.6, dirt: 0.3 }),
  },
  {
    id: 'u_cashier', name: 'Кассирша Нюра', title: 'Обменная касса у рынка',
    x: 760.4, z: 329.9, yaw: 0, talk: true,   // за сплошной стойкой: в карман к ней не залезть
    look: L('f', 0, 'Hair_Long', '#a08a70', '#4d6558', '#e2b548', { mood: 'smile', height: 0.94, build: 0.5, dirt: 0.15 }),
  },
  {
    id: 'u_fedor', name: 'Повар казармы Фёдор', title: 'Столовая Поста',
    x: 761, z: 353, yaw: Math.PI, talk: true, pockets: { stew: 2 }, back: 0.6,
    look: L('m', 1, '', '#5a4e44', '#e4dec8', '#c9a227', { mood: 'smile', beard: true, height: 0.97, build: 0.95, dirt: 0.35 }),
  },
  {
    id: 'u_ignat', name: 'Старейшина лагеря Игнат', title: 'Лагерь беженцев у стены',
    x: 754.4, z: 356.6, yaw: -Math.PI / 2, talk: true, pockets: { cloth: 1 },
    look: L('m', 2, 'Hair_Long', '#d8d2c4', '#5d5648', '#8a7e5c', { mood: 'worried', beard: true, height: 0.95, build: 0.25, dirt: 0.75 }),
  },
  // продавцы и служащие: у каждого своё место за прилавком или стойкой
  { id: 'u_dusya', name: 'Торговка Дуся', title: 'Прилавок с припасами', x: 753.5, z: 315.4, yaw: 0, shop: 'union_market', at: [753.5, 318.4], pockets: { caps: 14 },
    look: L('f', 1, 'Hair_Long', '#a8502a', '#8a3a3a', '#e8d7b0', { mood: 'smile', height: 0.95, build: 0.85, dirt: 0.3 }) },
  { id: 'u_senya', name: 'Скобарь Сеня', title: 'Скобяной ряд', x: 758.5, z: 315.4, yaw: 0, shop: 'union_tools', at: [758.5, 318.4], pockets: { screw: 4, caps: 8 },
    look: L('m', 3, 'Hair_Buzzed', '#2a2018', '#5a4a3a', '#c9a227', { mood: 'calm', beard: true, height: 1.02, build: 0.8, dirt: 0.6 }) },
  { id: 'u_zhorik', name: 'Жорик Сарафан', title: 'Сплетник базара', x: 763.5, z: 324.8, yaw: Math.PI, talk: true, pockets: { caps: 22 },
    look: L('m', 1, 'Hair_SimpleParted', '#7a5a30', '#6a2f4a', '#e2b548', { mood: 'smile', height: 0.96, build: 0.3, dirt: 0.3 }) },
  { id: 'u_kapten', name: 'Каптенармус Зосим', title: 'Склад казармы (башня 1)', x: 778.3, z: 335.2, yaw: -Math.PI / 2, shop: 'union_quartermaster', at: [775.9, 335.2], pockets: { ammo308: 6 }, back: 0.45,
    look: L('m', 2, '', '#5a4e44', '#635c46', '#c9a227', { mood: 'stern', height: 0.95, build: 0.75, dirt: 0.25 }) },
  { id: 'u_lekar', name: 'Фельдшер Ася', title: 'Лазарет (башня 5)', x: 786, z: 355.4, yaw: Math.PI, shop: 'union_apothecary', at: [786, 352.9], pockets: { bandage: 1 },
    look: L('f', 0, 'Hair_Long', '#3a2a20', '#e4dec8', '#b8322a', { mood: 'calm', height: 0.98, build: 0.35, dirt: 0.1 }) },
];
/** Все, кто живёт за стеной Поста, — жители поселения: обчистить карман у них на глазах значит попасть в розыск.
 *  сержант у ворот — тоже. Юрко (у реки) и Гречко (на своём наделе) — сами по себе */
export const UNION_DWELLERS: UnionDweller[] = UNION_DWELLERS_RAW.map(d => inPost(d.x, d.z, 10) ? { ...d, town: 'elevator' as const } : d);

export const UNION_CONTAINERS: Container[] = [
  { id: 'u_bravina_safe', name: 'Сейф комиссара Бравиной (башня 3)', x: 802.4, z: 330.3, items: { union_secret_order: 1, union_bond: 500 }, lock: ['Взлом', 70], owner: 'elevator' },
  { id: 'u_gumenyuk_desk', name: 'Стол капитана Гуменюка (башня 1)', x: 775.8, z: 331.4, items: { union_assault_plan: 1, revolver44: 1, ammo44: 18 }, lock: ['Взлом', 55], key: 'union_pass_officer', owner: 'elevator' },
  { id: 'u_gumenyuk_chest', name: 'Сундук казармы (башня 1)', x: 770.2, z: 330.2, items: { union_death_notices: 1, stim: 2, ammo308: 20 }, lock: ['Взлом', 40], owner: 'elevator' },
  { id: 'u_polyn_stash', name: 'Бочка-тайник Полыни (башня 6)', x: 806.8, z: 354.2, items: { polyn_deserter_list: 1, water: 3, venison: 2 } },
  // ящик учёта у хранилища: книга эмиссии и мелочь на сдачу. Золото и пачки — за дверью силоса, их берут ограблением (R02, Union.r02HeistAction)
  { id: 'u_shpak_vault', name: 'Ящик учёта у хранилища (башня 2)', x: 789.6, z: 330.4, items: { union_bond: 400, union_emission_book: 1 }, lock: ['Взлом', 80], key: 'shpak_abacus_code', owner: 'elevator' },
  { id: 'u_shpak_desk', name: 'Стол казначея Шпака (башня 2)', x: 782.6, z: 332.2, items: { shpak_abacus_code: 1, union_print_plate: 1 }, lock: ['Взлом', 50], owner: 'elevator' },
  { id: 'u_zinaida_stash', name: 'Мольберт под тряпкой (башня 4)', x: 770.4, z: 354.9, items: { sornyak_posters: 1, glue: 3, cloth: 4 }, lock: ['Взлом', 30], owner: 'elevator' },
  { id: 'u_archive_vitrine', name: 'Витрина архива Хартии (башня 6)', x: 801, z: 350, items: { anya_diary: 1 }, lock: ['Взлом', 70], owner: 'elevator' },
  { id: 'u_grechko_chest', name: 'Сундук семьи Гречко (надел № 117)', x: GRECHKO_HOMESTEAD.x + 2.5, z: GRECHKO_HOMESTEAD.z, items: { land_deed_117: 1, union_grain_sack: 1 } },
];

export const UNION_DIALOGS: Record<string, Record<string, DlgNode>> = {
  u_sergeant: {
    stop: { who: 'Сержант Груша', text: 'Здравствуйте, новые лица. Город закрытый, вход по пропускам. Не пугайтесь: пропуск бесплатный, и никто в вас не целится.',
      options: [{ text: 'Что нужно для пропуска?', ok: 'how' }, { text: 'Почему город закрыт?', ok: 'why' }, { text: 'Зайдём позже.', ok: 'later' }] },
    how: { who: 'Сержант Груша', text: 'Снимок. Видите синюю будку у меня за спиной? Сядьте, улыбнитесь, принесите карточку мне. Я приклею, поставлю печать и подниму ворота.', end: 'post3_start' },
    why: { who: 'Сержант Груша', text: 'Внутри зерно на четыреста ртов, а по степи ходят люди с пустыми мешками. Плюс через пять дней выборы, плюс капитан с комиссаром не разговаривают. Все на нервах.',
      options: [{ text: 'Понятно. Что нужно для пропуска?', ok: 'how' }, { text: 'Зайдём позже.', ok: 'later' }] },
    later: { who: 'Сержант Груша', text: 'Ворота никуда не денутся. Я, похоже, тоже.', end: 'bye' },
    again: { who: 'Сержант Груша', text: 'Карточки пока нет. Синяя будка за моей спиной: зайти, сесть, не моргать.', end: 'bye' },
    photo: { who: 'Сержант Груша', text: 'Ну-ка… Глаза открыты, уши на месте. Годится! Печать, подпись, готово: вы временные жители Поста № 3.',
      options: [{ text: 'К кому нам идти?', ok: 'whom' }, { text: 'Спасибо, дальше сами.', ok: 'open' }] },
    whom: { who: 'Сержант Груша', text: 'К комиссару Бравиной, третья башня: прямо по проспекту, слева. Она расскажет, что тут творится. И оружие у башен уберите, люди пугаются.', end: 'post3_pass' },
    open: { who: 'Сержант Груша', text: 'Поднимаю ворота. Оружие у башен держите в кобуре.', end: 'post3_pass' },
    start: { who: 'Сержант Груша', text: 'Стой, кто идёт. Шучу, вижу, кто. Пропуск бесплатный, делается в синей будке за моей спиной. Оружие в башнях — в кобуру. Вопросы?',
      options: [{ text: 'Что здесь за город?', ok: 'town' }, { text: 'Помочь вам на воротах?', ok: 'work' }, { text: 'Вопросов нет.', ok: 'bye' }] },
    town: { who: 'Сержант Груша', text: 'Шесть башен из-под зерна, в них четыреста человек. Слева рынок и обменник, справа лагерь беженцев, прямо площадь. Кто чем живёт, написано на доске дел, она у меня за шлагбаумом.', end: 'union_open_board' },
    work: { who: 'Сержант Груша', text: 'Садитесь за стол. Сверяете бумаги с указом дня, смотрите телегу, говорите «проходи» или «стоять». За верное решение платят сразу.', end: 'union_open_r06' },
    bye: { who: 'Сержант Груша', text: 'Тогда не стойте под шлагбаумом. Он падает.', end: 'bye' },
  },
  u_cashier: {
    start: { who: 'Кассирша Нюра', text: 'Крышки — в левое окошко, бумага — из правого. Внизу на рынке берут и то и другое, а в башнях только облигации. Менять будем?',
      options: [{ text: 'Будем.', ok: 'go' }, { text: 'Почему курс всё время разный?', ok: 'why' }, { text: 'Позже.', ok: 'bye' }] },
    go: { who: 'Кассирша Нюра', text: 'Считайте не отходя от кассы.', end: 'union_open_r02' },
    why: { who: 'Кассирша Нюра', text: 'А это слухи. Сказали в баре, что едет хлеб, — бумага дорожает. На Горе Мусора узнают часов на восемь позже, вот умные люди и ездят туда-сюда.', end: 'bye' },
    bye: { who: 'Кассирша Нюра', text: 'Перерыв через пять минут. Он у меня всегда через пять минут.', end: 'bye' },
  },
  u_zhorik: {
    start: { who: 'Жорик Сарафан', text: 'Тише, тут базар слушает. Я не вру, я дую на курс. Скажу на Посту, что едет хлеб, и к утру облигация толще. Скажу, что не едет, и она тоньше.',
      options: [{ text: 'Пустите слух для нас.', ok: 'go' }, { text: 'И на этом зарабатывают?', ok: 'how' }, { text: 'Мы такого не слышали.', ok: 'bye' }] },
    go: { who: 'Жорик Сарафан', text: 'Выбирайте сказку. Деньги вперёд, совесть не входит.', end: 'union_open_rumors' },
    how: { who: 'Жорик Сарафан', text: 'Купили бумагу, подождали моего слуха, продали. Касса через дорогу, менялы на Горе Мусора. Я беру только за голос.', end: 'bye' },
    bye: { who: 'Жорик Сарафан', text: 'Вот и молодцы. Я вас тоже не видел.', end: 'bye' },
  },
  u_fedor: {
    start: { who: 'Повар казармы Фёдор', text: 'Суп сегодня с мясом. С чьим — военная тайна. Солдату что нужно? Горячее, письмо из дома и чтобы печь не дымила.',
      options: [{ text: 'За кого голосуют солдаты?', ok: 'vote' }, { text: 'Где тут заработать честному человеку?', ok: 'job' }, { text: 'Приятного аппетита.', ok: 'bye' }] },
    vote: { who: 'Повар казармы Фёдор', text: 'За Гуменюка, по привычке. Но пообещай отпуск домой и защиту от рейдеров, и послушают тебя. А ещё у меня печь сломана. Намекаю.', end: 'bye' },
    job: { who: 'Повар казармы Фёдор', text: 'На зерновом лифте, у пятой башни. Грузи мешки в ковш, платят за каждый. Больше четырёх в день не дают: спина казённая.', end: 'bye' },
    bye: { who: 'Повар казармы Фёдор', text: 'Аппетит тут строевой.', end: 'bye' },
  },
  u_ignat: {
    start: { who: 'Старейшина лагеря Игнат', text: 'Мы шли за хлебом, а пришли к шлагбауму. Мальчишек забирают в гарнизон, остальных держат у стены. Вы за кого, добрые люди?',
      options: [{ text: 'Чем вам помочь?', ok: 'help' }, { text: 'За кого проголосует лагерь?', ok: 'vote' }, { text: 'Мы просто мимо.', ok: 'bye' }] },
    help: { who: 'Старейшина лагеря Игнат', text: 'Последней на воротах пойдёт телега с сеном. Под сеном двадцать человек. Окажетесь за столом — просто скажите «проходи». Выговор переживёте, а они нет.', end: 'bye' },
    vote: { who: 'Старейшина лагеря Игнат', text: 'За того, кто говорит про хлеб, закон и мир. Про защиту от рейдеров нам уже говорили, спасибо.', end: 'bye' },
    bye: { who: 'Старейшина лагеря Игнат', text: 'Мимо тоже дорога.', end: 'bye' },
  },
  bravina: {
    intro: { who: 'Комиссар Лидия Бравина', text: 'Новые пропуска, чернила ещё блестят. Я Бравина, комиссар. Присядьте: за пять минут расскажу, во что вы вошли, чтобы потом не удивляться.',
      options: [{ text: 'Что у вас происходит?', ok: 'city' }, { text: 'Нам бы работу.', ok: 'jobs' }] },
    city: { mark: 'u_dam', who: 'Комиссар Лидия Бравина', text: 'Союз держится на хлебе и на бумаге. Хлеба меньше, чем написано, бумаги больше. Капитан Гуменюк хочет взять плотину силой, пока солдаты сыты. Я хочу договор. Через пять дней город решит, кого слушать.',
      options: [{ text: 'А чего хотите от нас?', ok: 'jobs' }] },
    jobs: { who: 'Комиссар Лидия Бравина', text: 'Вы чужие, вам поверят и те, и эти. У меня выборы. У капитана очередь на воротах и беглый солдат. У казначея Шпака беда с деньгами. Выберите, чьим делом заняться: от этого зависит, чей будет город.', end: 'bye' },
    start: {
      who: 'Комиссар Лидия Бравина',
      text: 'Подпишите здесь, здесь и здесь. Нет, не крестиком. Я не прошу вас любить Союз — я прошу прочитать Хартию. Одну страницу. По какому вы вопросу?',
      options: [
        { text: 'Расскажите о выборах коменданта.', ok: 'r01' },
        { text: 'Мы хотим допуск в архив Хартии к дневнику Ани.', needFlag: 'case_diary', check: { skill: 'Красноречие', req: 50 }, ok: 'r05_ok', fail: 'r05_no' },
        { text: 'Пора говорить о Водном договоре долины.', needFlag: ['case_treaty', 'u_dam'], ok: 'r07' },
        { text: 'Напомните, что тут происходит.', ok: 'city' },
        { text: 'Просто знакомимся с Постом.', ok: 'bye' },
      ],
    },
    r01: {
      who: 'Комиссар Лидия Бравина',
      text: 'Через пять дней считаем фасоль в бидонах. Капитан Гуменюк хочет закрыть долину шлагбаумами. Я верю в договор и хлеб. Помогите с кампанией — или выдвигайтесь сами, Хартия не запрещает.',
      end: 'union_open_r01',
    },
    r05_ok: {
      who: 'Комиссар Лидия Бравина',
      text: 'У вас внятный голос. Выписываю пропуск в шестую башню — архивариус Ефим ждёт тех, кто умеет слушать старые плёнки.',
      end: 'union_archive_pass',
    },
    r05_no: {
      who: 'Комиссар Лидия Бравина',
      text: 'Дневник Матери Хартии — святыня. Проявите себя на выборах или докажите, что вам можно доверять.',
      end: 'bye',
    },
    r07: {
      who: 'Комиссар Лидия Бравина',
      text: 'Стол на барже готов. Соберите не меньше девяти пунктов, под которыми подпишутся общины долины. Только поторопитесь — у Совета на юге кончается терпение.',
      end: 'union_open_r07',
    },
    bye: { who: 'Комиссар Лидия Бравина', text: 'Хлеб — не подарок. Это обещание. Не нарушайте устав в башнях.', end: 'bye' },
  },
  gumenyuk: {
    start: {
      who: 'Капитан Тарас Гуменюк',
      text: 'Хартия хорошая. Хартию пули не берут. А меня берут. Шагом марш — говорите по делу.',
      options: [
        { text: 'Пропал ваш солдат? Поможем Полыни со следом.', ok: 'r03' },
        { text: 'Нам нужна работа на КПП по призыву.', ok: 'r06' },
        { text: 'Чего вы хотите для города?', ok: 'side' },
        { text: 'Говорят, вы собираетесь штурмовать Ясное…', needFlag: ['u_dam', 'case_treaty'], ok: 'assault' },
        { text: 'Вольно, капитан.', ok: 'bye' },
      ],
    },
    r03: { mark: 'u_yurko',
      who: 'Капитан Тарас Гуменюк',
      text: 'Рядовой Юрко ушёл с поста. Полынь уже на следу, но одной пары глаз мало. Найдите беглеца — и верните в казарму. За это получите пропуск офицера.',
      end: 'union_open_r03',
    },
    r06: {
      who: 'Капитан Тарас Гуменюк',
      text: 'Беженцы едят наш хлеб, а людей на постах не хватает. Встаньте за стол КПП инспекторами — плачу облигациями и званием.',
      end: 'union_open_r06',
    },
    side: { who: 'Капитан Тарас Гуменюк', text: 'Чтобы к зиме никто не хоронил детей. Бравина напишет договор на девяти листах, а воду перекроют на десятом. Мне нужны люди на воротах и солдаты в строю. Один сбежал, за ним побегут другие.',
      options: [{ text: 'Расскажите про беглеца.', ok: 'r03' }, { text: 'Поможем на воротах.', ok: 'r06' }, { text: 'Мы подумаем.', ok: 'bye' }] },
    assault: {
      who: 'Капитан Тарас Гуменюк',
      text: 'Я не люблю войну, сынок. Я её просто умею. Если политики за неделю не поделят воду — я возьму плотину за одну ночь.',
      end: 'bye',
    },
    bye: { who: 'Капитан Тарас Гуменюк', text: 'Оружие в кобуре, пропуск на видном месте. Идите.', end: 'bye' },
  },
  polyn: {
    start: {
      who: 'Полынь, Степная ходок',
      text: 'В степи нет флагов. Есть ветер и вода. Союз — это люди. Когда забывают — остаётся флаг.',
      options: [
        { text: 'Пойдём по следу Юрко вместе.', needFlag: ['case_walker', 'u_yurko'], ok: 'r03' },
        { text: 'Ты знаешь, где старые межевые столбы у Сухого Ключа?', needFlag: 'case_boundary', ok: 'r04' },
        { text: 'Увидимся на вышке.', ok: 'bye' },
      ],
    },
    r03: {
      who: 'Полынь, Степная ходок',
      text: 'Следу три часа. Он хромает. Он боится. Смотрите под ноги внимательно — и не верьте всему, что написано в рапортах.',
      end: 'union_open_r03',
    },
    r04: {
      who: 'Полынь, Степная ходок',
      text: 'Довоенные столбики совхоза «Рассвет» ещё торчат из глины. Один — прямо под сараем Гречко. Колодец всегда был деревни.',
      end: 'union_r04_hint',
    },
    bye: { who: 'Полынь, Степная ходок', text: 'Ветер с юга несёт пыль. Будьте осторожны.', end: 'bye' },
  },
  shpak: {
    start: {
      who: 'Казначей Эммануил Шпак',
      text: 'Деньги — это доверие, напечатанное на бумаге. Крышка круглая — её можно потерять. Облигацию можно только обесценить. Менять будете?',
      options: [
        { text: 'Открыть табло обменника и биржи.', ok: 'r02' },
        { text: 'Бравина говорит, у вас беда с деньгами.', needFlag: 'post3_met', ok: 'job' },
        { text: 'Говорят, облигаций больше, чем хлеба…', needFlag: ['u_dam', 'case_money'], ok: 'secret' },
        { text: 'Пока просто смотрим курс.', ok: 'bye' },
      ],
    },
    r02: {
      who: 'Казначей Эммануил Шпак',
      text: 'Курс обновляется от новостей долины. Хотите помочь бумаге победить металлолом Тёти Гайки — заглядывайте чаще.',
      end: 'union_open_r02',
    },
    job: { who: 'Казначей Эммануил Шпак', text: 'Гора Мусора не берёт нашу бумагу, и люди тащат хлеб туда, за крышки. Помогите бумаге победить, и казна не забудет. А если кто-то предложит вам обратное… я предпочёл бы узнать первым.', end: 'union_open_money' },
    secret: {
      who: 'Казначей Эммануил Шпак',
      text: 'Клевета с Горы Мусора! В хранилище за моей спиной — полный резерв и три слитка золота. Мои счёты не врут!',
      end: 'bye',
    },
    bye: { who: 'Казначей Эммануил Шпак', text: 'Каждая облигация — мера хлеба. До встречи.', end: 'bye' },
  },
  zinaida: {
    start: {
      who: 'Зинаида «Плакат»',
      text: 'Плакат должен быть понятен за две секунды. Как выстрел. Хочешь, нарисую тебя героем? Хочешь — дураком? Цена одинаковая.',
      options: [
        { text: 'Нам нужны агитационные плакаты для выборов.', ok: 'posters' },
        { text: 'Красивые краски. Что прячешь под тряпкой?', ok: 'sornyak' },
        { text: 'Не мешаем творить.', ok: 'bye' },
      ],
    },
    posters: {
      who: 'Зинаида «Плакат»',
      text: 'Сто облигаций или сотня крышек — и к утру Проспект Хартии будет в ваших лицах. Выбирайте в штабе выборов.',
      end: 'union_open_r01',
    },
    sornyak: {
      who: 'Зинаида «Плакат»',
      text: 'Тише ты… Это так, эскизы для мозаик «Стрелы». И ни слова Гуменюку.',
      end: 'bye',
    },
    bye: { who: 'Зинаида «Плакат»', text: 'Берегитесь свежей краски!', end: 'bye' },
  },
  efim_arch: {
    start: {
      who: 'Архивариус Ефим Летописец',
      text: 'Бумага помнит дольше людей. Но только если её кто-то читает. Вы пришли посмотреть на последнюю страницу дневника Матери Хартии?',
      options: [
        { text: 'Давайте расшифруем страницу Ани по плёнкам Медногорска.', ok: 'r05' },
        { text: 'Расскажите об Ане Зотовой.', ok: 'lore' },
        { text: 'Не будем шуметь в архиве.', ok: 'bye' },
      ],
    },
    r05: {
      who: 'Архивариус Ефим Летописец',
      text: 'На полях детский рисунок — тарелка радиотелескопа и подпись «папин голос — ключ». Каждая тройка цифр ведёт к плёнке из долины!',
      end: 'union_open_r05',
    },
    lore: {
      who: 'Архивариус Ефим Летописец',
      text: 'Её вывезли семилетней последним поездом «Стрелы» в 2077-м. Она построила канал, написала Хартию и до смерти повторяла слова отца: «Мы почти зажгли солнце».',
      end: 'bye',
    },
    bye: { who: 'Архивариус Ефим Летописец', text: 'Ступайте тихо. Часы любят покой.', end: 'bye' },
  },
  yurko: {
    start: {
      who: 'Юрко, дезертир',
      text: 'Не подходите… Там были дети. Я считал. Я не мог не считать — семь голосов за брезентом. Отделение приняло их за Шиномонтажников. Я больше не возьму винтовку.',
      options: [
        { text: 'Мы не выдадим тебя. Решим, как вывести тебя с Полынью.', ok: 'r03' },
        { text: 'Пойдёшь к Бравиной свидетелем — она остановит Гуменюка.', ok: 'r03' },
        { text: 'Сиди тихо, мы скоро.', ok: 'bye' },
      ],
    },
    r03: { who: 'Юрко, дезертир', text: 'Если Полынь рядом — я пойду, куда скажете. Только не обратно под расстрел.', end: 'union_open_r03' },
    bye: { who: 'Юрко, дезертир', text: 'Семь палочек на стене…', end: 'bye' },
  },
  grechko: {
    start: {
      who: 'Остап Гречко',
      text: 'Мы привезли брёвна за двести вёрст, поставили сруб, люльку сколотили… Союз дал свидетельство № 117. А староста Агафья говорит — уходите. Проведите честную межу, прошу!',
      options: [
        { text: 'Берём теодолит и рейку — размечаем межу.', ok: 'r04' },
        { text: 'Посмотрим, что скажет Сухой Ключ.', ok: 'bye' },
      ],
    },
    r04: { who: 'Остап Гречко', text: 'Шесть столбов по описи. Мы согласимся с любой честной картой, лишь бы детей не гнали.', end: 'union_open_r04' },
    bye: { who: 'Остап Гречко', text: 'Хлеб на всех вырастет, если по совести.', end: 'bye' },
  },
};



// ============================================================================
// 5. ГРОМКОГОВОРИТЕЛЬ СОЮЗА (РЕАКЦИИ НА ФЛАГИ МИРА)
// ============================================================================

export interface LoudspeakerRule {
  id: string;
  flag: string;
  value: FlagValue;
  priority: number;
  line: string;
}

export const UNION_LOUDSPEAKER: LoudspeakerRule[] = [
  { id: 'ls_bank_robbed', flag: 'union_bank_robbed', value: true, priority: 100,
    line: 'ВНИМАНИЕ ВСЕМ ПОСТАМ! Совершено нападение на Казначейство Союза! Портреты преступников вывешены на Проспекте Хартии!' },
  { id: 'ls_bomb_blown', flag: 'izdelie_bomb', value: 'blown', priority: 95,
    line: 'Сводка Комиссариата: посёлок Изделие уничтожен взрывом. Мы пришли слишком поздно для одного города — не опоздаем для остальных. Курс облигаций пересмотрен.' },
  { id: 'ls_bomb_sun', flag: 'izdelie_bomb', value: 'sun', priority: 90,
    line: 'Граждане Союза! Над востоком долины горит «Солнце-2» — свет города Матери Хартии! Архивариус Ефим подтвердил подлинность чуда.' },
  { id: 'ls_treaty_signed', flag: 'union_treaty', value: 'signed_all', priority: 88,
    line: 'Водный договор подписан всеми общинами долины! Облигации Союза признаны законным средством платежа в Ржавом Броде.' },
  { id: 'ls_treaty_assault', flag: 'union_treaty', value: 'assault_union', priority: 87,
    line: 'Приказ штаба: водохранилище «Ясное» взято под охрану гарнизона. Вводится единый водный налог двадцать процентов.' },
  { id: 'ls_r05_bravina', flag: 'r05_diary', value: 'bravina', priority: 82,
    line: 'Оглашена последняя страница дневника Анны Зотовой: «Придите с хлебом. Уйдите, если не позовут». Силовой вариант отменён решением гарнизона.' },
  { id: 'ls_r01_gang', flag: 'r01_winner', value: 'gang', priority: 78,
    line: 'Итоги подсчёта фасоли: новым комендантом Поста «Элеватор» избрана банда из Убежища 67. Портрет утверждён на Проспекте Хартии.' },
  { id: 'ls_r01_gumenyuk', flag: 'r01_winner', value: 'gumenyuk', priority: 76,
    line: 'Комендант капитан Гуменюк вводит усиленный режим. Всем временным жителям пройти перерегистрацию на КПП «Ворота».' },
  { id: 'ls_ark', flag: 'ark_alive', value: true, priority: 68,
    line: 'Вести с полей: в долине восстановлен семенной Ковчег. Переселенцам разрешён обмен зерна с Сухим Ключом.' },
  { id: 'ls_wheel', flag: 'wheel_destroyed', value: true, priority: 65,
    line: 'Банда Колеса разбита! Караваны с южным хлебом вновь идут без потерь.' },
];

export const UNION_DEFAULT_BROADCASTS: string[] = [
  'Пост № 3 «Элеватор». Раздача хлеба в нижнем городе — в 12:00. Предъявляйте пропуск временного жителя.',
  'Напоминание: на Проспекте Хартии и в башнях оружие держите в кобуре. Расплата внутри башен — только облигациями Союза.',
  'Хартия гласит: «Вода — общая. Голос — у каждого». Комендантский час действует с 22:00 до 06:00.',
  'Рынок «Две цены» открыт у подножия башен. Сверьте курс облигаций перед обменом!',
];

export function unionBroadcastLine(flags: WorldFlags, seed = 0): string {
  let best: LoudspeakerRule | null = null;
  for (const r of UNION_LOUDSPEAKER) {
    if (flags[r.flag] === r.value && (!best || r.priority > best.priority)) best = r;
  }
  if (best && seed % 2 === 0) return best.line;
  return UNION_DEFAULT_BROADCASTS[Math.abs(seed) % UNION_DEFAULT_BROADCASTS.length];
}

// ============================================================================
// 6. МЕХАНИКА 16 · ПРЕДВЫБОРНАЯ КАМПАНИЯ — ЗАДАНИЕ R01 «ФАСОЛЬ В БИДОНЕ»
// ============================================================================

export type R01CandidateId = 'bravina' | 'gumenyuk' | 'gang';
export type R01Concern = 'bread' | 'home' | 'land' | 'safety' | 'law' | 'peace';

export interface R01VoterGroup {
  id: 'soldiers' | 'settlers' | 'refugees';
  name: string;
  size: number;
  concerns: R01Concern[];
  antiConcerns: R01Concern[];
  leaderName: string;
  favorDesc: string;
}

export const R01_CONCERNS: Record<R01Concern, string> = {
  bread: 'Хлеб и пайки без очередей',
  home: 'Отпуск и дорога домой на юг',
  land: 'Честные наделы земли',
  safety: 'Защита от рейдеров Колеса',
  law: 'Единый закон и права беженцев',
  peace: 'Мирный договор без штурма',
};

export const R01_GROUPS: R01VoterGroup[] = [
  {
    id: 'soldiers', name: 'Солдаты гарнизона', size: 42,
    concerns: ['home', 'safety'], antiConcerns: ['land'],
    leaderName: 'Повар казармы Фёдор', favorDesc: 'Починить полевую печь в казарме (Ремонт 30 или 2 стали)',
  },
  {
    id: 'settlers', name: 'Переселенцы-фермеры', size: 38,
    concerns: ['land', 'bread'], antiConcerns: ['home'],
    leaderName: 'Марьяна Гречко', favorDesc: 'Принести лекарство детям (1 бинт или 1 стимулятор)',
  },
  {
    id: 'refugees', name: 'Беженцы долины', size: 40,
    concerns: ['bread', 'law', 'peace'], antiConcerns: ['safety'],
    leaderName: 'Старейшина лагеря Игнат', favorDesc: 'Заступиться перед патрулём у КПП (Красноречие 35 или 25 облигаций)',
  },
];

export const R01_CANDIDATES: Record<R01CandidateId, { name: string; slogan: string; baseSupport: Record<R01VoterGroup['id'], number> }> = {
  bravina: {
    name: 'Комиссар Лидия Бравина', slogan: 'Договор, Хартия и хлеб для всех',
    baseSupport: { soldiers: 35, settlers: 52, refugees: 58 },
  },
  gumenyuk: {
    name: 'Капитан Тарас Гуменюк', slogan: 'Порядок, броня и быстрый конец войны',
    baseSupport: { soldiers: 62, settlers: 40, refugees: 22 },
  },
  gang: {
    name: 'Банда из Убежища 67', slogan: 'Свободная долина без лишних печатей',
    baseSupport: { soldiers: 28, settlers: 34, refugees: 48 },
  },
};

export interface R01Decree {
  id: 'low_tax' | 'open_granary' | 'allow_caps' | 'amnesty_deserters' | 'cancel_draft';
  name: string;
  desc: string;
  flag: string;
}

export const R01_DECREES: R01Decree[] = [
  { id: 'low_tax', name: 'Снизить налог до 5%', desc: 'Цены на рынке падают, репутация +8.', flag: 'union_decree_low_tax' },
  { id: 'open_granary', name: 'Открыть зерновой склад беженцам', desc: 'Беженцы сыты, бунт невозможен, +10 репутации.', flag: 'union_decree_granary' },
  { id: 'allow_caps', name: 'Разрешить крышки в башнях', desc: 'Торговцы башен принимают крышки наравне с облигациями.', flag: 'union_decree_caps' },
  { id: 'amnesty_deserters', name: 'Амнистия дезертирам', desc: 'Юрко и ходоки в безопасности, патрули мягче.', flag: 'union_decree_amnesty' },
  { id: 'cancel_draft', name: 'Отменить призыв беженцев', desc: 'Останавливает мобилизацию R06 (Совет пришлёт проверяющего).', flag: 'union_decree_no_draft' },
];

export const R01_CONFIG = {
  durationDays: 5,
  debateDayOffset: 3, // на 4-й день (dayStart + 3)
  xpReward: 1000,
  posterCost: 60,
  rigLockSkill: 50,
};

/** Переиспользуемый расчёт эффекта предвыборной речи (Механика 16) */
export function scoreSpeech(
  group: R01VoterGroup,
  theses: R01Concern[],
  speechSkill: number,
  claqueBonus = false,
): { delta: number; hits: number; misses: number } {
  const uniq = [...new Set(theses)].slice(0, 3);
  let hits = 0, misses = 0;
  for (const t of uniq) {
    if (group.concerns.includes(t)) hits++;
    else if (group.antiConcerns.includes(t)) misses++;
  }
  const skillMul = 0.7 + Math.min(100, Math.max(0, speechSkill)) / 120;
  const raw = (hits * 9 - misses * 6 + (claqueBonus ? 6 : 0)) * skillMul;
  return { delta: Math.round(raw), hits, misses };
}

/** Подсчёт фасолин в бидонах по 3 группам (Механика 16) */
export function tallyElection(
  scores: Record<R01CandidateId, Record<R01VoterGroup['id'], number>>,
  rigged?: { target: R01CandidateId; bonus: number } | null,
): { winner: R01CandidateId; beans: Record<R01CandidateId, number> } {
  const beans: Record<R01CandidateId, number> = { bravina: 0, gumenyuk: 0, gang: 0 };
  for (const g of R01_GROUPS) {
    const sb = Math.max(1, scores.bravina[g.id]);
    const sg = Math.max(1, scores.gumenyuk[g.id]);
    const sp = Math.max(1, scores.gang[g.id]);
    const tot = sb + sg + sp;
    beans.bravina += Math.round((sb / tot) * g.size);
    beans.gumenyuk += Math.round((sg / tot) * g.size);
    beans.gang += Math.round((sp / tot) * g.size);
  }
  if (rigged) beans[rigged.target] += rigged.bonus;
  let winner: R01CandidateId = 'bravina';
  for (const c of ['bravina', 'gumenyuk', 'gang'] as R01CandidateId[]) {
    if (beans[c] > beans[winner]) winner = c;
  }
  return { winner, beans };
}

// ============================================================================
// 7. МЕХАНИКА 17 · КУРС И БИРЖА — ЗАДАНИЕ R02 «БУМАГА ПРОТИВ КРЫШЕК»
// ============================================================================

export interface R02Rumor {
  id: string;
  title: string;
  bar: string;
  costCaps: number;
  rateDelta: number;
  desc: string;
}

export const R02_RUMORS: R02Rumor[] = [
  { id: 'grain_convoy', title: '«Идёт тройной обоз с южным хлебом!»', bar: 'Бар «Последний звонок»', costCaps: 40, rateDelta: 0.22, desc: 'Поднимает курс облигаций через 1 игровой день.' },
  { id: 'printer_leak', title: '«Шпак крутит печатный станок ночами!»', bar: 'Бар «Шестерёнка»', costCaps: 45, rateDelta: -0.28, desc: 'Уроняет доверие к облигациям через 1 игровой день.' },
  { id: 'fake_caps', title: '«На Горе Мусора штампуют фальшивые крышки!»', bar: 'Рынок «Две цены»', costCaps: 50, rateDelta: 0.25, desc: 'Ослабляет крышки — облигации растут.' },
  { id: 'yasnoe_deal', title: '«Ясное вот-вот перейдёт под контроль Союза!»', bar: 'Салун «Ржавый Якорь»', costCaps: 60, rateDelta: 0.35, desc: 'Резкий скачок спроса на облигации.' },
];

export type R02HeistStep = 'idle' | 'scouted' | 'distracted' | 'lift_jammed' | 'vault_open' | 'escaped' | 'failed';

export const R02_HEIST_ROLES = [
  { id: 'client', name: 'Клиент в очереди', desc: 'Отвлекает кассиров у окошек казначейства (Красноречие 35).' },
  { id: 'mechanic', name: 'Механик лифта', desc: 'Глушит зерновой лифт башни 5, чтобы охрана не спустилась быстро (Ремонт 40).' },
  { id: 'safecracker', name: 'Взломщик силоса', desc: 'Вскрывает хранилище башни 2 (код со счётов Шпака или Взлом 80).' },
  { id: 'driver', name: 'Машинист дрезины', desc: 'Заводит бронедрезину Союза на южной ж/д ветке для ухода.' },
] as const;

export const R02_CONFIG = {
  xpReward: 1300,
  counterfeitBatchBonds: 250,
  counterfeitRateHit: -0.12,
  counterfeitHeatStep: 25,
  ruinCapsCost: 600,
};

/** Переиспользуемый расчёт актуального курса 1 облигация = N крышек (Механика 17) */
export function calcBondRate(flags: WorldFlags, rumorOffset = 0, counterfeitDrops = 0): number {
  let r = UNION_FACTION.baseRate + rumorOffset + counterfeitDrops;
  if (flags.izdelie_bomb === 'blown') r -= 0.25;
  if (flags.izdelie_bomb === 'sun') r += 0.1;
  if (flags.wheel_destroyed) r += 0.15;
  if (flags.union_treaty === 'signed_all') r += 0.45;
  if (flags.union_treaty === 'assault_union') r += 0.3;
  if (flags.union_bank_robbed) r -= 0.45;
  if (flags.r02_outcome === 'ruin_caps') r += 0.7;
  if (flags.r02_outcome === 'bonds_crash') r = UNION_FACTION.minRate;
  return Math.round(Math.max(UNION_FACTION.minRate, Math.min(UNION_FACTION.maxRate, r)) * 100) / 100;
}

export function convertCapsToBonds(caps: number, rate: number): { bonds: number; spentCaps: number } {
  const safeRate = Math.max(UNION_FACTION.minRate, rate);
  const bonds = Math.floor(Math.max(0, caps) / safeRate);
  const spentCaps = Math.ceil(bonds * safeRate);
  return { bonds, spentCaps: Math.min(caps, spentCaps) };
}

export function convertBondsToCaps(bonds: number, rate: number): { caps: number; spentBonds: number } {
  const safeRate = Math.max(UNION_FACTION.minRate, rate);
  const spentBonds = Math.max(0, Math.floor(bonds));
  const caps = Math.floor(spentBonds * safeRate);
  return { caps, spentBonds };
}

// ============================================================================
// 8. МЕХАНИКА 18 · СЛЕДОПЫТ И ПОГОНЯ ПО ШОССЕ — ЗАДАНИЕ R03 «ХОДОК»
// ============================================================================

export interface R03TrackClue {
  id: string;
  order: number;
  title: string;
  x: number;
  z: number;
  trait: string;
  /** Ложный след (подброшен Полынью — распознаётся Выживанием 40) */
  decoy?: boolean;
  /** Заметить, что Полынь стирает следы (Восприятие >= 7) */
  polynSuspicion?: boolean;
  /** Сколько игровых часов след остаётся свежим */
  maxAgeHours: number;
}

export const R03_CLUES: R03TrackClue[] = [
  { id: 'c1_gate', order: 1, title: 'След ботинка у КПП', x: 736, z: 338, trait: 'Хромает на левую ногу — шёл в темноте.', maxAgeHours: 6 },
  { id: 'c2_highway', order: 2, title: 'Обочина шоссе № 7', x: 514, z: 96, trait: 'Бежал вдоль асфальта на север, прятался от прожектора.', maxAgeHours: 5 },
  { id: 'c3_decoy', order: 3, title: 'Сломанная ветка у поля', x: 472, z: 102, trait: 'Ложный след: ветка сломана ножом — кто-то уводил погоню.', decoy: true, polynSuspicion: true, maxAgeHours: 4 },
  { id: 'c4_road_chase', order: 4, title: 'Колея у перекрёстка шоссе', x: 508, z: 14, trait: 'Несёт разряженную винтовку, шёл не один — рядом следы ходока!', polynSuspicion: true, maxAgeHours: 4 },
  { id: 'c5_campfire', order: 5, title: 'Остывший костёр у оврага', x: 478, z: -26, trait: 'Сидел здесь два часа назад, считал палочки на земле.', maxAgeHours: 3.5 },
  { id: 'c6_riverbank', order: 6, title: 'Тропа к пещере у Медянки', x: 458, z: -248, trait: 'Свежие следы ведут прямо в укрытие Юрко у реки.', maxAgeHours: 3 },
];

export const R03_HIGHWAY_ENCOUNTER = {
  title: 'Перехват на шоссе № 7',
  x: YURKO_HIDEOUT.highwayIntercept[0],
  z: YURKO_HIDEOUT.highwayIntercept[1],
  desc: 'Патрульная группа Гуменюка перехватывает дорогу. Можно сдать Юрко, провести его мимо патруля с Полынью по шоссе или доставить под охрану к комиссару Бравиной.',
  xpReward: 900,
};

/** Какие признаки видит игрок (дуэт: делим чётные/нечётные по детерминированному сиду; соло: все) */
export function visibleCluesFor(playerIdx: number, totalPlayers: number, seed: number): R03TrackClue[] {
  if (totalPlayers <= 1) return R03_CLUES;
  const parity = (playerIdx + seed) % 2;
  return R03_CLUES.filter((_, i) => i % 2 === parity || i === R03_CLUES.length - 1);
}

// ============================================================================
// 9. МЕХАНИКА 19 · МЕЖЕВАНИЕ ВДВОЁМ — ЗАДАНИЕ R04 «МЕЖА»
// ============================================================================

export interface R04SurveyStake {
  id: string;
  num: number;
  name: string;
  x: number;
  z: number;
  landmark: string;
  trueAngle: number;
  trueDist: number;
}

export const R04_STAKES: R04SurveyStake[] = [
  { id: 'st_1', num: 1, name: 'Столб 1 · Северо-западный камень', x: 362, z: 572, landmark: 'Бетонный столбик совхоза «Рассвет» в траве', trueAngle: 28, trueDist: 18 },
  { id: 'st_2', num: 2, name: 'Столб 2 · Старая верба', x: 368, z: 570, landmark: 'Зарубка 1998 года на коре вербы', trueAngle: 64, trueDist: 22 },
  { id: 'st_3', num: 3, name: 'Столб 3 · Под сараем Гречко', x: 382, z: 580, landmark: 'Спрятан под углом сарая (подсказка Полыни)', trueAngle: 112, trueDist: 16 },
  { id: 'st_4', num: 4, name: 'Столб 4 · Южная канава', x: 379, z: 590, landmark: 'Остаток довоенной трубы орошения', trueAngle: 168, trueDist: 21 },
  { id: 'st_5', num: 5, name: 'Столб 5 · Край колодца', x: 364, z: 591, landmark: 'Спорная точка: определяет, кому отойдёт колодец', trueAngle: 224, trueDist: 19 },
  { id: 'st_6', num: 6, name: 'Столб 6 · Могилы предков', x: 361, z: 581, landmark: 'Каменная ограда старой деревни Сухой Ключ', trueAngle: 305, trueDist: 14 },
];

export const R04_CONFIG = {
  xpReward: 600,
  detectCheatPer: 6,
};

/** Переиспользуемая оценка итоговой межи по сумме смещений рейки (Механика 19) */
export function evaluateBoundary(biases: Record<string, number>): { outcome: 'fair' | 'klyuch' | 'grechko'; netShiftMeters: number } {
  const sum = Object.values(biases).reduce((s, v) => s + v, 0);
  // Отрицательный сдвиг = в пользу Сухого Ключа; положительный = в пользу Гречко; |sum| <= 1 = честная межа
  const netShiftMeters = sum * 8;
  if (sum <= -2) return { outcome: 'klyuch', netShiftMeters };
  if (sum >= 2) return { outcome: 'grechko', netShiftMeters };
  return { outcome: 'fair', netShiftMeters };
}

// ============================================================================
// 10. МЕХАНИКА 20 · ШИФР ПО ПЛЁНКАМ — ЗАДАНИЕ R05 «ДНЕВНИК ОСНОВАТЕЛЬНИЦЫ»
// ============================================================================

export interface R05CipherToken {
  id: string;
  order: number;
  /** Код на странице дневника: «номерПлёнки-секунда-слово» */
  code: string;
  tapeId: string;
  tapeNum: number;
  sec: number;
  wordIndex: number;
  /** Расшифрованный фрагмент завещания Ани Зотовой */
  phrase: string;
}

export const R05_CIPHER_TOKENS: R05CipherToken[] = [
  { id: 'tk_01', order: 1, code: '1-08-3', tapeId: 'voice_01', tapeNum: 1, sec: 8, wordIndex: 3, phrase: 'Мои дети.' },
  { id: 'tk_02', order: 2, code: '2-14-5', tapeId: 'voice_02', tapeNum: 2, sec: 14, wordIndex: 5, phrase: 'Если Союз когда-нибудь вернётся' },
  { id: 'tk_03', order: 3, code: '3-09-2', tapeId: 'voice_03', tapeNum: 3, sec: 9, wordIndex: 2, phrase: 'в долину — не берите её.' },
  { id: 'tk_04', order: 4, code: '0-12-4', tapeId: 'zotov_tape', tapeNum: 0, sec: 12, wordIndex: 4, phrase: 'Папа остановил бомбу,' },
  { id: 'tk_05', order: 5, code: '4-19-7', tapeId: 'voice_04', tapeNum: 4, sec: 19, wordIndex: 7, phrase: 'чтобы там жили люди,' },
  { id: 'tk_06', order: 6, code: '5-21-1', tapeId: 'voice_05', tapeNum: 5, sec: 21, wordIndex: 1, phrase: 'а не флаги.' },
  { id: 'tk_07', order: 7, code: '7-11-6', tapeId: 'voice_07', tapeNum: 7, sec: 11, wordIndex: 6, phrase: 'Придите с хлебом.' },
  { id: 'tk_08', order: 8, code: '6-18-2', tapeId: 'voice_06', tapeNum: 6, sec: 18, wordIndex: 2, phrase: 'Уйдите, если не позовут.' },
  { id: 'tk_09', order: 9, code: '8-07-4', tapeId: 'voice_08', tapeNum: 8, sec: 7, wordIndex: 4, phrase: 'Вода — общая.' },
  { id: 'tk_10', order: 10, code: '11-10-3', tapeId: 'voice_11', tapeNum: 11, sec: 10, wordIndex: 3, phrase: 'Голос — у каждого.' },
  { id: 'tk_11', order: 11, code: '12-26-8', tapeId: 'voice_12', tapeNum: 12, sec: 26, wordIndex: 8, phrase: 'Даже у тех, кто против нас.' },
];

export const R05_CONFIG = {
  xpReward: 1400,
  minTokensToDecide: 6,
};

/** Переиспользуемый декодер шифра по коллекции плёнок (Механика 20) */
export function decodeAnyaPage(foundTapes: string[], repairedTapes: string[], decodedIds: string[]) {
  const foundSet = new Set(foundTapes);
  const repairedSet = new Set(repairedTapes);
  const decodedSet = new Set(decodedIds);
  const tokens = R05_CIPHER_TOKENS.map(tk => {
    const tape = VOICE_TAPES.find(t => t.id === tk.tapeId);
    const hasTape = foundSet.has(tk.tapeId);
    const needsRepair = !!(tape?.damaged && !repairedSet.has(tk.tapeId));
    const canDecode = hasTape && !needsRepair;
    const solved = decodedSet.has(tk.id);
    return {
      ...tk,
      tapeTitle: tape?.title ?? tk.tapeId,
      tapePreview: tape ? tapeDisplayText(tape, !needsRepair).slice(0, 72) : '',
      hasTape,
      needsRepair,
      canDecode,
      solved,
    };
  });
  const solvedCount = tokens.filter(t => t.solved).length;
  const text = tokens.map(t => (t.solved ? t.phrase : `[${t.code}]`)).join(' ');
  return {
    tokens,
    solvedCount,
    total: tokens.length,
    complete: solvedCount === tokens.length,
    canDecide: solvedCount >= R05_CONFIG.minTokensToDecide,
    text,
  };
}

// ============================================================================
// 11. МЕХАНИКА 21 · КПП И ДОКУМЕНТЫ — ЗАДАНИЕ R06 «ПРИЗЫВ»
// ============================================================================

export interface R06DailyRule {
  id: string;
  title: string;
  desc: string;
  requireStamp?: boolean;
  draftMenAge?: [number, number];
  forbidContraband?: boolean;
  checkExpiry?: boolean;
}

export const R06_DAILY_RULES: R06DailyRule[] = [
  { id: 'rule_stamp', title: 'Указ дня 1: Печать комиссариата', desc: 'Без круглой печати комиссариата в башни не пускать. Просроченные пропуска задерживать.', requireStamp: true, checkExpiry: true },
  { id: 'rule_draft', title: 'Указ дня 2: Призыв мужчин 16–40 лет', desc: 'Мужчин 16–40 лет без брони направлять в призывной пункт. Контрабанду изымать.', draftMenAge: [16, 40], forbidContraband: true, requireStamp: true },
  { id: 'rule_lockdown', title: 'Указ дня 3: Усиленный досмотр телег', desc: 'Проверять все повозки и документы на подделку: ожидается массовый побег из лагеря беженцев.', requireStamp: true, draftMenAge: [16, 40], forbidContraband: true, checkExpiry: true },
];

export interface R06Traveler {
  id: string;
  name: string;
  sex: 'm' | 'f';
  age: number;
  origin: string;
  docType: 'Пропуск' | 'Свидетельство о наделе' | 'Справка о годности' | 'Разрешение на оружие';
  hasStamp: boolean;
  stampQuality: 'valid' | 'smudged' | 'missing';
  expiryDay: number;
  hasExemption?: boolean;
  cargo: string;
  hiddenCargo?: string;
  story: string;
  bribeBonds?: number;
  /** Мать с младшим сыном (сюжетная развилка R06) или большой прорыв */
  isDraftTarget?: boolean;
  isBreakout?: boolean;
}

export const R06_TRAVELERS: R06Traveler[] = [
  {
    id: 'tr_settler', name: 'Степан Колос', sex: 'm', age: 47, origin: 'Южный канал',
    docType: 'Свидетельство о наделе', hasStamp: true, stampQuality: 'valid', expiryDay: 99,
    cargo: '2 мешка пшеницы', story: 'Везу зерно на рынок «Две цены», все печати на месте.',
  },
  {
    id: 'tr_smuggler', name: 'Хитрый Вася', sex: 'm', age: 34, origin: 'Гора Мусора',
    docType: 'Пропуск', hasStamp: true, stampQuality: 'smudged', expiryDay: 99,
    cargo: 'Старые радиодетали', hiddenCargo: 'Мешочек контрабандных крышек и обрез',
    story: 'Обычный торговец, начальник! Хочешь сорок облигаций — и закроем глаза?', bribeBonds: 40,
  },
  {
    id: 'tr_boy16', name: 'Митя (младший сын беженки)', sex: 'm', age: 16, origin: 'Лагерь беженцев',
    docType: 'Справка о годности', hasStamp: false, stampQuality: 'missing', expiryDay: 99,
    cargo: 'Узелок с хлебом', story: 'Мама просила вывести меня в Сухой Ключ… Старших уже забрали в гарнизон.',
    isDraftTarget: true,
  },
  {
    id: 'tr_expired', name: 'Григорий Лом', sex: 'm', age: 29, origin: 'Ржавый Брод',
    docType: 'Разрешение на оружие', hasStamp: true, stampQuality: 'valid', expiryDay: 0,
    cargo: 'Ящик патронов', story: 'Пропуск вчерашний, но я спешу к интенданту!', bribeBonds: 30,
  },
  {
    id: 'tr_breakout', name: 'Обоз беженцев (20 человек)', sex: 'f', age: 41, origin: 'Лагерь беженцев',
    docType: 'Пропуск', hasStamp: true, stampQuality: 'smudged', expiryDay: 99,
    cargo: 'Телега с сеном и посудой', hiddenCargo: '20 беженцев под двойным дном телеги',
    story: 'Везут сено в Сухой Ключ. Если проводник не помог с бумагами и отвлечением — досмотр раскроет тайник.',
    isBreakout: true,
  },
];

export const R06_CONFIG = {
  xpReward: 900,
  inspectorPayPerCase: 45,
  penaltyFine: 30,
};

/** Проверка путешественника на соответствие правилу дня (Механика 21) */
export function checkPaperAgainstRule(
  t: R06Traveler,
  rule: R06DailyRule,
  currentDay: number,
  forgedClean = false,
): { violations: string[]; shouldApprove: boolean } {
  const violations: string[] = [];
  if (rule.requireStamp && !forgedClean && (!t.hasStamp || t.stampQuality !== 'valid')) {
    violations.push(t.stampQuality === 'smudged' ? 'Подозрительная смазанная печать' : 'Отсутствует печать комиссариата');
  }
  if (rule.checkExpiry && !forgedClean && t.expiryDay < currentDay) {
    violations.push(`Пропуск просрочен (до дня ${t.expiryDay})`);
  }
  if (rule.draftMenAge && t.sex === 'm' && t.age >= rule.draftMenAge[0] && t.age <= rule.draftMenAge[1] && !t.hasExemption && !forgedClean) {
    violations.push(`Призывной возраст (${t.age} лет) без брони`);
  }
  if (rule.forbidContraband && t.hiddenCargo) {
    violations.push(`Обнаружен тайник: ${t.hiddenCargo}`);
  }
  return { violations, shouldApprove: violations.length === 0 };
}

// ============================================================================
// 12. МЕХАНИКА 22 · ДОГОВОР ИЗ ПУНКТОВ — ЗАДАНИЕ R07 «ВОДНЫЙ ДОГОВОР»
// ============================================================================

export type R07ClauseId =
  | 'shared_yasnoe'
  | 'water_tariff_10'
  | 'union_garrison_dam'
  | 'bonds_legal_tender'
  | 'deserter_amnesty'
  | 'wheel_recognized'
  | 'zhivitsa_joint_vote'
  | 'free_grain_klyuch'
  | 'caravan_transit'
  | 'open_archives'
  | 'no_draft_valley'
  | 'joint_border_posts';

export type R07DelegationId = 'union' | 'rustford' | 'gora' | 'izdelie' | 'klyuch' | 'wheel';

export interface R07Clause {
  id: R07ClauseId;
  title: string;
  desc: string;
  category: 'water' | 'economy' | 'security' | 'rights';
}

export const R07_CLAUSES: R07Clause[] = [
  { id: 'shared_yasnoe', title: '«Ясное» под общим управлением', desc: 'Совет всех общин управляет шлюзами водохранилища.', category: 'water' },
  { id: 'water_tariff_10', title: 'Пошлина 10% на воду', desc: 'Оплата обслуживания каналов и насосов в общий фонд.', category: 'economy' },
  { id: 'union_garrison_dam', title: 'Гарнизон Союза у плотины', desc: 'Солдаты СЮО держат охрану на дамбе Ясного.', category: 'security' },
  { id: 'bonds_legal_tender', title: 'Облигации — законные деньги', desc: 'Облигации Союза принимаются в Ржавом Броде и долине наравне с крышками.', category: 'economy' },
  { id: 'deserter_amnesty', title: 'Амнистия дезертирам и беженцам', desc: 'Все беглые солдаты и уклонисты прощены.', category: 'rights' },
  { id: 'wheel_recognized', title: 'Колесо признаётся общиной', desc: 'Клану Короля Покрышек дают квоту на воду взамен на мир на дорогах.', category: 'security' },
  { id: 'zhivitsa_joint_vote', title: 'ЖИВИЦА — только по общему решению', desc: 'Ни одна сторона не запускает установку ЖИВИЦА в одиночку.', category: 'water' },
  { id: 'free_grain_klyuch', title: 'Бесплатное зерно для Сухого Ключа', desc: 'Юг поставляет семенное зерно деревне и признаёт их колодец.', category: 'economy' },
  { id: 'caravan_transit', title: 'Свободный проезд караванов', desc: 'Беспошлинный транзит хлеба и воды по трактам долины.', category: 'economy' },
  { id: 'open_archives', title: 'Открытый доступ к Медногорску', desc: 'Архивы Хартии и наукоград открыты учёным всех общин.', category: 'rights' },
  { id: 'no_draft_valley', title: 'Запрет призыва среди местных', desc: 'Союз обязуется не призывать жителей долины в армию.', category: 'rights' },
  { id: 'joint_border_posts', title: 'Смешанная стража на столбах', desc: 'Общие пограничные посты с двумя флагами вместо КПП Союза.', category: 'security' },
];

export interface R07Delegation {
  id: R07DelegationId;
  name: string;
  leader: string;
  wants: R07ClauseId[];
  redLines: R07ClauseId[];
  favorTitle: string;
  favorCostCaps: number;
}

export const R07_DELEGATIONS: R07Delegation[] = [
  {
    id: 'union', name: 'Союз Южных Общин', leader: 'Комиссар Лидия Бравина',
    wants: ['bonds_legal_tender', 'water_tariff_10', 'open_archives', 'caravan_transit'],
    redLines: ['wheel_recognized'],
    favorTitle: 'Передать досье по караванам и гарантии хлеба', favorCostCaps: 80,
  },
  {
    id: 'rustford', name: 'Ржавый Брод', leader: 'Мэр Ковыль и Шериф Колт',
    wants: ['shared_yasnoe', 'joint_border_posts', 'no_draft_valley'],
    redLines: ['union_garrison_dam'],
    favorTitle: 'Обеспечить охрану моста на время переговоров', favorCostCaps: 70,
  },
  {
    id: 'gora', name: 'Гора Мусора', leader: 'Голова Гайка',
    wants: ['zhivitsa_joint_vote', 'no_draft_valley', 'caravan_transit'],
    redLines: ['water_tariff_10'],
    favorTitle: 'Закрепить квоту на крышки в торговом приложении', favorCostCaps: 90,
  },
  {
    id: 'izdelie', name: 'Посёлок «Изделие»', leader: 'Шериф Лаптев / Сестра Мирра',
    wants: ['zhivitsa_joint_vote', 'open_archives', 'shared_yasnoe'],
    redLines: ['union_garrison_dam'],
    favorTitle: 'Включить пункт о неприкосновенности воронки', favorCostCaps: 60,
  },
  {
    id: 'klyuch', name: 'Сухой Ключ', leader: 'Староста Агафья',
    wants: ['free_grain_klyuch', 'shared_yasnoe', 'no_draft_valley'],
    redLines: ['union_garrison_dam'],
    favorTitle: 'Доставить саженцы и воду на стол делегации', favorCostCaps: 50,
  },
  {
    id: 'wheel', name: 'Банда «Колесо»', leader: 'Король Покрышек',
    wants: ['wheel_recognized', 'deserter_amnesty', 'joint_border_posts'],
    redLines: ['union_garrison_dam'],
    favorTitle: 'Угостить делегацию топливом и снять напряжённость', favorCostCaps: 100,
  },
];

export interface R07FlagModifier {
  flag: string;
  valueLabel: string;
  effect: string;
  tone: 'good' | 'warn' | 'bad';
}

export interface R07Evaluation {
  modifiers: R07FlagModifier[];
  unionCannotDemandGarrison: boolean;
  assaultBlocked: boolean;
  assaultDaysTotal: number;
  gangActsAsUnion: boolean;
  delegations: Record<R07DelegationId, {
    present: boolean;
    stance: 'agree' | 'think' | 'walkout' | 'absent';
    score: number;
    hitRedLine: R07ClauseId | null;
    wantsMet: number;
  }>;
  selectedCount: number;
  minClauses: number;
  allPresentAgree: boolean;
  canSignFull: boolean;
  canSignPartial: boolean;
  presentCount: number;
  agreeCount: number;
}

export const R07_CONFIG = {
  minClauses: 9,
  baseAssaultDays: 7,
  gumenyukAssaultDays: 4,
  xpReward: 2500,
};

/** Таблица влияния флагов мира на переговоры по Водному договору (Механика 22 / R07) */
export function evaluateTreaty(
  selected: R07ClauseId[],
  flags: WorldFlags,
  favors: Partial<Record<R07DelegationId, boolean>> = {},
  lobbied: Partial<Record<R07DelegationId, boolean>> = {},
): R07Evaluation {
  const sel = new Set<R07ClauseId>(selected);
  const modifiers: R07FlagModifier[] = [];

  const izdelieBomb = flags.izdelie_bomb;
  const arkAlive = !!flags.ark_alive;
  const r01Winner = String(flags.r01_winner ?? '');
  const r04Border = String(flags.r04_border ?? '');
  const r05Diary = String(flags.r05_diary ?? '');
  const r02Outcome = String(flags.r02_outcome ?? '');
  const wheelDead = !!flags.wheel_destroyed;

  let assaultDaysTotal = R07_CONFIG.baseAssaultDays;
  let unionCannotDemandGarrison = false;
  let assaultBlocked = false;
  const gangActsAsUnion = r01Winner === 'gang';

  // 1. izdelie_bomb
  if (izdelieBomb === 'sun') {
    modifiers.push({ flag: 'izdelie_bomb', valueLabel: '«Солнце-2» горит', effect: 'Изделие — сильная сторона (+2 к согласию при общем управлении; южане уважают свет).', tone: 'good' });
  } else if (izdelieBomb === 'blown') {
    modifiers.push({ flag: 'izdelie_bomb', valueLabel: 'Изделие взорвано', effect: 'Делегация Изделия выбывает; Союз ужесточает требования (-2 к доверию долины).', tone: 'bad' });
  } else if (izdelieBomb === 'dead') {
    modifiers.push({ flag: 'izdelie_bomb', valueLabel: 'Бомба обезврежена', effect: 'Изделие мирно настроено (+1 к согласию на столе).', tone: 'good' });
  }

  // 2. ark_alive
  if (arkAlive) {
    modifiers.push({ flag: 'ark_alive', valueLabel: 'Ковчег семян жив', effect: 'Долина меньше зависит от южного хлеба: Сухой Ключ и Ржавый Брод +2, Союз уступчивее.', tone: 'good' });
  }

  // 4. r01_winner
  if (r01Winner === 'bravina') {
    modifiers.push({ flag: 'r01_winner', valueLabel: 'Комендант Бравина', effect: 'Мягкий старт переговоров (+2 к согласию Союза, +1 день к таймеру штурма).', tone: 'good' });
    assaultDaysTotal += 1;
  } else if (r01Winner === 'gumenyuk') {
    assaultDaysTotal = R07_CONFIG.gumenyukAssaultDays;
    modifiers.push({ flag: 'r01_winner', valueLabel: 'Комендант Гуменюк', effect: 'Угроза штурма с первого дня! Таймер сокращён до 4 дней, Союз жёстче.', tone: 'bad' });
  } else if (r01Winner === 'gang') {
    modifiers.push({ flag: 'r01_winner', valueLabel: 'Комендант — банда', effect: 'Банда сидит за столом сразу как Союз и посредник — красные линии Союза сняты!', tone: 'good' });
  }

  // 5. r04_border
  if (r04Border === 'fair') {
    modifiers.push({ flag: 'r04_border', valueLabel: 'Честная межа (R04)', effect: 'Сухой Ключ доверяет Союзу (+2 к согласию Агафьи).', tone: 'good' });
  } else if (r04Border === 'grechko') {
    modifiers.push({ flag: 'r04_border', valueLabel: 'Межа в пользу Гречко', effect: 'Сухой Ключ потерял колодец (-3 к согласию Агафьи).', tone: 'bad' });
  } else if (r04Border === 'klyuch') {
    modifiers.push({ flag: 'r04_border', valueLabel: 'Межа в пользу деревни', effect: 'Переселенцы недовольны (-1 к согласию Союза).', tone: 'warn' });
  }

  // 6. r05_diary
  if (r05Diary === 'bravina' || r05Diary === 'radio') {
    unionCannotDemandGarrison = true;
    assaultBlocked = true;
    modifiers.push({ flag: 'r05_diary', valueLabel: r05Diary === 'radio' ? 'Дневник Ани в эфире' : 'Дневник Ани оглашён', effect: 'Союз не может требовать гарнизон у плотины; приказ о штурме заблокирован!', tone: 'good' });
  } else if (r05Diary === 'gumenyuk' || r05Diary === 'syndicate') {
    assaultDaysTotal = Math.max(2, assaultDaysTotal - 2);
    modifiers.push({ flag: 'r05_diary', valueLabel: r05Diary === 'syndicate' ? 'Фальшивка Синдиката' : 'Дневник сожжён', effect: 'Гарнизон рвётся в бой: таймер штурма ускорен на 2 дня!', tone: 'bad' });
  }

  // Дополнительный модификатор R02 (крах облигаций) и разоблачённый приказ Совета
  if (r02Outcome === 'bonds_crash') {
    modifiers.push({ flag: 'r02_outcome', valueLabel: 'Облигации обрушены', effect: 'Союз в кризисе и согласен почти на любые условия ради воды и хлеба (+3 Союзу).', tone: 'warn' });
  }
  if (flags.union_order_exposed) {
    assaultBlocked = true;
    modifiers.push({ flag: 'union_order_exposed', valueLabel: 'Приказ Совета раскрыт', effect: 'Гуменюк лишён прикрытия — таймер штурма остановлен!', tone: 'good' });
  }

  const delegations = {} as R07Evaluation['delegations'];
  let presentCount = 0;
  let agreeCount = 0;

  for (const d of R07_DELEGATIONS) {
    const absent = (d.id === 'izdelie' && izdelieBomb === 'blown') || (d.id === 'wheel' && wheelDead);
    if (absent) {
      delegations[d.id] = { present: false, stance: 'absent', score: 0, hitRedLine: null, wantsMet: 0 };
      continue;
    }
    presentCount++;

    // Динамические красные линии с учётом флагов
    let redLines = [...d.redLines];
    if (d.id === 'union' && (gangActsAsUnion || r02Outcome === 'bonds_crash')) redLines = [];

    const hitRedLine = redLines.find(c => sel.has(c)) ?? null;
    const wantsMet = d.wants.filter(c => sel.has(c)).length;

    let score = wantsMet * 2 - 3; // чтобы согласиться (>= 1), нужно минимум 2 желания или 1 желание + бонусы
    if (favors[d.id]) score += 2;
    if (lobbied[d.id]) score += 1;
    if (izdelieBomb === 'blown' && d.id !== 'union') score -= 1;

    if (d.id === 'union') {
      if (r01Winner === 'bravina') score += 2;
      if (r01Winner === 'gumenyuk') score -= 2;
      if (gangActsAsUnion) score += 4;
      if (r02Outcome === 'bonds_crash') score += 3;
      if (arkAlive) score += 1;
      if (r04Border === 'klyuch') score -= 1;
      if (unionCannotDemandGarrison && sel.has('union_garrison_dam')) score -= 3;
      if (!unionCannotDemandGarrison && sel.has('union_garrison_dam')) score += 2;
    }
    if (d.id === 'izdelie') {
      if (izdelieBomb === 'sun') score += sel.has('shared_yasnoe') ? 2 : 0;
      if (izdelieBomb === 'dead') score += 1;
    }
    if (d.id === 'klyuch') {
      if (arkAlive) score += 2;
      if (r04Border === 'fair') score += 2;
      if (r04Border === 'grechko') score -= 3;
    }
    if (d.id === 'rustford' && arkAlive) score += 2;

    let stance: 'agree' | 'think' | 'walkout' = 'think';
    if (hitRedLine) stance = 'walkout';
    else if (score >= 1) stance = 'agree';
    else if (score <= -3) stance = 'walkout';

    if (stance === 'agree') agreeCount++;
    delegations[d.id] = { present: true, stance, score, hitRedLine, wantsMet };
  }

  const selectedCount = sel.size;
  const allPresentAgree = presentCount > 0 && agreeCount === presentCount;
  const canSignFull = selectedCount >= R07_CONFIG.minClauses && allPresentAgree;
  const canSignPartial = selectedCount >= R07_CONFIG.minClauses && agreeCount >= Math.max(3, presentCount - 2) && delegations.union.stance === 'agree';

  return {
    modifiers,
    unionCannotDemandGarrison,
    assaultBlocked,
    assaultDaysTotal,
    gangActsAsUnion,
    delegations,
    selectedCount,
    minClauses: R07_CONFIG.minClauses,
    allPresentAgree,
    canSignFull,
    canSignPartial,
    presentCount,
    agreeCount,
  };
}

// ============================================================================
// 13. СЕТЕВОЙ ПРОТОКОЛ И СОХРАНЕНИЕ СОСТОЯНИЯ СОЮЗА
// ============================================================================

export type UnionTab = 'exchange' | 'elections' | 'kpp' | 'diary' | 'treaty' | 'walker' | 'boundary' | 'laws' | 'board' | 'heist' | 'photo' | 'rumors' | 'money';

/** Доска дел: что происходит на Посту, зачем это игроку, кто даёт и куда идти */
export const UNION_CASES: { tab: UnionTab; title: string; /** две строки для листка на доске */ short: string; why: string; who: string; at: [number, number]; gain: string }[] = [
  { tab: 'kpp', title: 'Призыв', short: 'Нужен человек за стол у ворот: проверять бумаги. Пять путников, плата за каждого.', why: 'У ворот очередь. Решите, кого пропустить в город: служить по уставу или помочь беженцам уйти.', who: 'Капитан Гуменюк, ворота', at: [740.2, 336.6], gain: '45 облигаций за верное решение, пропуск офицера' },
  { tab: 'elections', title: 'Выборы коменданта', short: 'Через пять дней выбираем коменданта. Кандидатам нужны помощники. Или сами кандидаты.', why: 'Через пять дней город выбирает, кто им правит. Кандидатом можете быть и вы.', who: 'Комиссар Бравина, избирком', at: [800.4, 335.6], gain: 'Гражданство, ночной пропуск, указы, если победите сами' },
  { tab: 'money', title: 'Бумага против крышек', short: 'Облигация или крышка? Казначей ищет тех, кто поможет решить спор.', why: 'В городе два вида денег, и курс между ними гуляет. На этом можно заработать или обрушить одну из валют.', who: 'Казначей Шпак, башня 2', at: [785, 335.8], gain: '1500 облигаций или 1500 крышек' },
  { tab: 'walker', title: 'Ходок', short: 'Пропал рядовой Юрко. Капитан заплатит за вести. Следопыт Полынь просит не спешить.', why: 'Из гарнизона сбежал рядовой Юрко. Найдите его по следам и решите его судьбу.', who: 'Следопыт Полынь, башня 6', at: [805.6, 352], gain: '900 опыта, пропуск офицера или спутница Полынь' },
  { tab: 'boundary', title: 'Межа', short: 'Спор за поле с колодцем. Нужны честные люди с рейкой.', why: 'Семья Гречко и деревня Сухой Ключ спорят о поле с колодцем. Обойдите шесть столбов и проведите границу.', who: 'Остап Гречко, надел № 117', at: [370, 584], gain: 'Теодолит, отношения с деревней и Союзом' },
  { tab: 'diary', title: 'Дневник основательницы', short: 'Последнюю страницу дневника Ани Зотовой никто не прочёл. Нужны плёнки с голосами.', why: 'Последняя страница дневника Ани Зотовой зашифрована. Ключ — плёнки с голосами из долины.', who: 'Архивариус Ефим, башня 6', at: [794.8, 349], gain: 'Может остановить войну за воду' },
  { tab: 'treaty', title: 'Водный договор', short: 'Одна плотина, шесть общин. Кто усадит всех за стол, пока не начали стрелять?', why: 'Союз готов взять плотину силой. Соберите договор, который подпишут все общины.', who: 'Комиссар Бравина, стол на площади', at: [792, 344.2], gain: '2500 опыта, судьба всей долины' },
];

export interface R06Verdict { name: string; ok: boolean; text: string; pay: number }

export interface UnionView {
  openTab: UnionTab | null;
  rep: number;
  repTier: string;
  wanted: boolean;
  inCurfew: boolean;
  jailLeftSec: number;
  loudspeaker: string;
  // R02
  bondRate: number;
  goraBondRate: number;
  counterfeitHeat: number;
  heistStep: R02HeistStep;
  heistRoles: Record<string, string>;
  // R01
  r01: {
    active: boolean;
    done: boolean;
    winner: R01CandidateId | 'cancelled' | null;
    daysLeft: number;
    dayIndex: number;
    myCandidate: R01CandidateId | null;
    scores: Record<R01CandidateId, Record<R01VoterGroup['id'], number>>;
    actionsToday: number;
    postersUp: R01CandidateId[];
    favorsDone: string[];
    debateDone: boolean;
    activeDecree: string | null;
  };
  // R03
  r03: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    visibleClues: (R03TrackClue & { inspected: boolean; stale: boolean })[];
    inspectedCount: number;
    polynSuspected: boolean;
    highwayReady: boolean;
    polynCompanion: boolean;
  };
  // R04
  r04: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    myRole: 'rod' | 'theodolite' | 'solo' | null;
    stakesDone: string[];
    currentStake: number;
    detectedCheat: boolean;
    /** Скрытый сдвиг виден только игроку с рейкой (или в соло) */
    myBiases?: Record<string, number>;
  };
  // R05
  r05: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    decoded: ReturnType<typeof decodeAnyaPage>;
  };
  // R06
  r06: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    myRole: 'inspector' | 'guide' | 'solo' | null;
    shiftDay: number;
    rule: R06DailyRule;
    travelerIndex: number;
    traveler: R06Traveler | null;
    forgedCurrent: boolean;
    hiddenSearched: boolean;
    distracted: boolean;
    score: number;
    warnings: number;
    escapedRefugees: number;
    /** Чем кончилось предыдущее решение: игрок видит, прав ли он был и почему */
    last: R06Verdict | null;
  };
  // R07
  r07: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    daysLeft: number;
    selectedClauses: R07ClauseId[];
    revealedRedLines: R07DelegationId[];
    favors: Partial<Record<R07DelegationId, boolean>>;
    lobbied: Partial<Record<R07DelegationId, boolean>>;
    evaluation: R07Evaluation;
    assaultStarted: boolean;
  };
}

export interface UnionSave {
  rep: number;
  bondRate: number;
  goraBondRate: number;
  rumorOffset: number;
  counterfeitDrops: number;
  counterfeitHeat: number;
  heistStep: R02HeistStep;
  heistLooted: boolean;
  r01: {
    active: boolean;
    done: boolean;
    winner: R01CandidateId | 'cancelled' | null;
    startDay: number;
    candidate: R01CandidateId | null;
    scores: Record<R01CandidateId, Record<R01VoterGroup['id'], number>>;
    actionsDay: number;
    actionsCount: number;
    postersUp: R01CandidateId[];
    favorsDone: string[];
    debateDone: boolean;
    rigged: { target: R01CandidateId; bonus: number } | null;
    activeDecree: string | null;
  };
  r03: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    startDay: number;
    startMin: number;
    seed: number;
    inspected: string[];
    polynSuspected: boolean;
    highwayReady: boolean;
  };
  r04: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    stakesDone: string[];
    biases: Record<string, number>;
    detectedCheat: boolean;
  };
  r05: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    decodedIds: string[];
  };
  r06: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    shiftDay: number;
    travelerIndex: number;
    forgedCurrent: boolean;
    hiddenSearched: boolean;
    distracted: boolean;
    score: number;
    warnings: number;
    escapedRefugees: number;
  };
  r07: {
    active: boolean;
    done: boolean;
    outcome: string | null;
    startDay: number;
    selectedClauses: R07ClauseId[];
    revealedRedLines: R07DelegationId[];
    favors: Partial<Record<R07DelegationId, boolean>>;
    lobbied: Partial<Record<R07DelegationId, boolean>>;
    assaultStarted: boolean;
  };
}

/** Интерактивные точки Поста «Элеватор» и заданий R01–R07 */
export const UNION_INTERACT: Interactable[] = [
  // Специальные механики и объекты Элеватора
  { id: 'union_board', name: 'Доска дел Поста № 3: что здесь происходит', x: 750.5, z: 344.2, r: 2.2, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_kpp', name: 'Стол проверки документов на воротах', x: 740.2, z: 336.6, r: 2.4, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_photobooth', name: 'Фотобудка: снимок для пропуска', x: ELEVATOR.photobooth[0] - 0.4, z: ELEVATOR.photobooth[1] + 0.9, r: 1.9, hold: 1.2, stages: SURF_ST, place: true, stand: [ELEVATOR.photobooth[0] - 0.4, ELEVATOR.photobooth[1]], face: [ELEVATOR.photobooth[0] + 0.5, ELEVATOR.photobooth[1]] },
  { id: 'union_exchange', name: 'Обменник: крышки на облигации и обратно', x: 763.4, z: 331.8, r: 2, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_gora', name: 'Менялы Горы Мусора: крышки на облигации и обратно', x: 1356.5, z: 78.5, r: 2.2, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_elections', name: 'Избирком: выборы коменданта, бидоны с фасолью', x: 800.4, z: 335.6, r: 2.2, hold: 0, stages: SURF_ST, place: true },
  // R02, ограбление: каждый шаг — у своего предмета. Шаги открывают флаги легенд r02_heist_* (Union.r02HeistAction); подписи по шагу — MissionHud.interactHidden
  { id: 'union_vault', name: 'Дверь хранилища казначейства: осмотреть', x: 787.6, z: 330.4, r: 1.6, hold: 0, stages: SURF_ST, place: true, gone: 'r02_heist_ready' },
  { id: 'union_cashier', name: 'Окошко казначейства: затеять скандал в очереди (Красноречие 35)', x: 785, z: 336.3, r: 1.5, hold: 2, stages: SURF_ST, place: true, needs: 'r02_heist_scouted', gone: 'r02_heist_ready', stand: [785, 336.1], face: [785, 334.8], work: 'hands' },
  { id: 'union_vault_lock', name: 'Замок хранилища: набрать код со счётов Шпака (или Взлом 80)', x: 788.2, z: 330.1, r: 1.3, hold: 3.5, stages: SURF_ST, place: true, needs: 'r02_heist_ready', gone: 'r02_heist_open', stand: [788.2, 330.05], face: [788.2, 329.3], hand: [788.2, 1.25, 329.45], work: 'safe' },
  { id: 'union_lift', name: 'Зерновой лифт: отправить мешок наверх (работа за облигации)', x: ELEVATOR.grainLift[0], z: ELEVATOR.grainLift[1] - 1.6, r: 2.0, hold: 2.5, stages: SURF_ST, place: true, stand: [ELEVATOR.grainLift[0], ELEVATOR.grainLift[1] - 1.45], face: [ELEVATOR.grainLift[0], ELEVATOR.grainLift[1]] },
  { id: 'union_water', name: 'Теплица: полить грядки (работа за облигации)', x: 797, z: 320.4, r: 2.2, hold: 3, stages: SURF_ST, place: true },
  { id: 'union_archive', name: 'Архив Хартии: дневник Ани Зотовой', x: 794.8, z: 349, r: 2, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_drezina', name: 'Бронедрезина Союза: осмотреть', x: ELEVATOR.drezina[0], z: ELEVATOR.drezina[1] - 2.2, r: 2.5, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_treaty_table', name: 'Стол переговоров: Водный договор', x: TREATY_LOCATION.elevatorTable[0], z: TREATY_LOCATION.elevatorTable[1] + 1.2, r: 2.2, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_boundary_post', name: 'Теодолит: межа надела № 117', x: GRECHKO_HOMESTEAD.fieldCenter[0], z: GRECHKO_HOMESTEAD.fieldCenter[1], r: 2.8, hold: 0, stages: SURF_ST, place: true },
  { id: 'union_surrender_post', name: 'Дежурный по караулу: законы Поста', x: 747, z: 332.4, r: 2.2, hold: 0, stages: SURF_ST, place: true },
  // Следы Юрко и межевые столбы стоят в мире: к ним идут ногами, а не выбирают из списка
  ...R03_CLUES.map(c => ({ id: `union_track_${c.id}`, name: `След: ${c.title.toLowerCase().replace(' (обманка)', '')}`, x: c.x, z: c.z, r: 2.4, hold: 1.2, stages: SURF_ST, place: true })),
  ...R04_STAKES.map(c => ({ id: `union_stake_${c.id}`, name: `Измерить: ${c.name.toLowerCase()}`, x: c.x, z: c.z, r: 2.2, hold: 0.6, stages: SURF_ST, place: true })),
];
