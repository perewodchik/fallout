// Мир, который не знает, что умер (А3): остановившиеся часы 9:47, расписание старого мира (сирена в полдень,
// разбрызгиватели, гараж, телевизор, фонари, светофор), письма и гражданские роботы (Почтарь, Газонокос, Жезл).
// Документ — docs/systems/old-world-routine.md

export const STOPPED_CLOCK = '9:47';

/** Три мачты-громкоговорителя гражданской обороны (Солнечные Холмы, развилка шоссе №7, Ржавый Брод) */
export const SIREN_MASTS: [number, number][] = [[458.5, 89.2], [515.5, 34], [489, -255]];

/** Перекрёсток шоссе №7 и дороги на восток: светофор и регулировщик Жезл */
export const TRAFFIC_POS: [number, number] = [513, 38];

/** Цикл светофора 90 с: 0–42 зелёный, 42–48 жёлтый, 48–90 красный */
export type TrafficColor = 'green' | 'yellow' | 'red';
export function trafficState(worldSec: number): TrafficColor {
  const c = ((worldSec % 90) + 90) % 90;
  if (c < 42) return 'green';
  if (c < 48) return 'yellow';
  return 'red';
}

export type RoutineKind = 'siren' | 'sprinklers' | 'garage' | 'tv' | 'lamps';

export interface RoutineDef {
  id: string;
  at: string;        // ЧЧ:ММ начала
  duration: number;  // реальных секунд (или условно для фонарей — по времени суток)
  kind: RoutineKind;
  where: [number, number][];
}

export const ROUTINES: RoutineDef[] = [
  { id: 'sprinklers', at: '06:00', duration: 40, kind: 'sprinklers', where: [[430, 86], [450, 86], [470, 86], [430, 104], [450, 104], [470, 104], [490, 104]] },
  { id: 'garage_am', at: '07:00', duration: 24, kind: 'garage', where: [[450, 85]] },
  { id: 'siren', at: '12:00', duration: 60, kind: 'siren', where: SIREN_MASTS },
  { id: 'tv', at: '18:00', duration: 45, kind: 'tv', where: [[430, 80]] },
  { id: 'garage_pm', at: '19:00', duration: 24, kind: 'garage', where: [[450, 85]] },
  { id: 'lamps', at: '20:00', duration: 600, kind: 'lamps', where: [[425, 90.5], [455, 90.5], [485, 90.5]] },
];

/** Почтовые ящики Солнечных Холмов (дома №11–17) и центральный ящик у шоссе */
export interface MailboxDef { id: string; house: number; label: string; x: number; z: number }
export const MAILBOXES: MailboxDef[] = [
  { id: 'mailbox_hw', house: 0, label: 'Почтовый ящик у шоссе', x: 508.5, z: 91 },
  { id: 'mailbox_17', house: 17, label: 'Почтовый ящик · дом №17', x: 492.4, z: 102.5 },
  { id: 'mailbox_15', house: 15, label: 'Почтовый ящик · дом №15', x: 472.4, z: 102.5 },
  { id: 'mailbox_13', house: 13, label: 'Почтовый ящик · дом №13', x: 452.4, z: 102.5 },
  { id: 'mailbox_11', house: 11, label: 'Почтовый ящик · дом №11', x: 430, z: 102.5 },
  { id: 'mailbox_12', house: 12, label: 'Почтовый ящик · дом №12', x: 430, z: 87.5 },
  { id: 'mailbox_14', house: 14, label: 'Почтовый ящик · дом №14', x: 450, z: 87.5 },
  { id: 'mailbox_16', house: 16, label: 'Почтовый ящик · дом №16', x: 470, z: 87.5 },
];

export const POSTMAN_BOOTH: [number, number] = [507, 102];
export const MOWER_RECT = { x0: 998, x1: 1022, z0: 249, z1: 257 };

/** Остановившиеся часы (9:47) в мире */
export const STOPPED_CLOCK_SPOTS: { x: number; y: number; z: number; ry: number }[] = [
  { x: 491.51, y: 2.0, z: 109.6, ry: -Math.PI / 2 },   // дом №17
  { x: 431.2, y: 2.0, z: 80.09, ry: 0 },            // дом №12
  { x: 500, y: 2.5, z: -345.6, ry: 0 },          // салун «Ржавый Якорь»
  { x: 1337, y: 2.5, z: 80.2, ry: Math.PI },      // бар «Шестерёнка» на Горе Мусора
];

/** Шаблоны довоенных писем, которые Почтарь кладёт в ящики */
export interface PrewarLetter { id: string; title: string; body: string }
export const LETTERS: PrewarLetter[] = [
  { id: 'l_dome_bill', title: 'Счёт за место в Убежище 67', body: '«Купол-Строй» напоминает: последний взнос за семейную каюту — 450 рублей. Просрочка аннулирует бронь.' },
  { id: 'l_vacation', title: 'Открытка с Чёрного моря', body: '«Море тёплое, солнце жарит! Вернёмся 25 октября — завезём варенье. Обнимаем, Коля и Света.»' },
  { id: 'l_vaccine', title: 'Напоминание о прививке', body: 'Поликлиника №3 Медногорска-7 ждёт вас в понедельник на плановую вакцинацию от осеннего гриппа.' },
  { id: 'l_neighbor', title: 'Записка соседу из дома №14', body: '«Виктор, твои разбрызгиватели опять бьют на мой забор! Перенастрой таймер, или отключу сам.»' },
  { id: 'l_draft', title: 'Повестка на сборы', body: 'Явиться в пункт гражданской обороны 24 октября к 09:00 с противогазом и сухим пайком на двое суток.' },
  { id: 'l_lottery', title: 'Билет «Счастливый билет»', body: '«Субботний прямой эфир 23 октября в 9:00! Главный приз сезона — автомобиль «Метеор-77»!»' },
  { id: 'l_library', title: 'Из библиотеки Медногорска', body: 'Вы не вернули книгу «Мирный атом в быту». Штраф — 2 копейки за каждый день просрочки.' },
  { id: 'l_clock', title: 'Квитанция часовой мастерской', body: '«Ваш будильник «Заря» готов. Забирайте в субботу после десяти. Мастер Селезнёв.»' },
];

export const TV_NEWS_LINES = [
  'Диктор ТВ (дом №12): «Добрый вечер, Медногорск! Временные перебои с электроснабжением будут устранены к утру.»',
  'Диктор ТВ (дом №12): «Граждане, сохраняйте спокойствие! Продуктовые магазины работают по обычному графику.»',
  'Диктор ТВ (дом №12): «А завтра — солнечная погода, +18, слабый ветер с юга. Приятного вечера!»',
];

export const SIREN_VILLAGER_LINES = [
  'Полдень.',
  'Опять воет…',
  'Говорят, раньше по ней прятались.',
  'Двести лет проверяют — всё работает, зараза.',
];
