// Шоу «Счастливый билет» (Ш1–Ш4): телепавильон «Медь-ТВ» в посёлке «Изделие»,
// статистика героя HeroStats + ответы Г.О.С.Т., ведущий Лев Улыбин, билеты и ставки Варвары,
// 4 кооп-раунда (вопросы о напарнике, горячая картошка, колесо мутаторов, три двери Монти Холла),
// призы, финал 2077 года (конверт Гордея Зотова и «Метеор-77»), расписание по часам долины.
// Документ: docs/locations/lucky-ticket-show.md
import { S } from '../stages.ts';
import { isBetween, DAY_MINUTES } from '../clock.ts';
import { BACKGROUNDS } from '../profile.ts';
import { GOST } from '../gost.ts';
import { WEAPONS } from '../combat.ts';
import type { Box, BoxKind } from '../world.ts';
import type { Interactable } from '../mission.ts';
import type { ItemDef } from '../items.ts';
import type { IzHut } from './izdelie.ts';

// ══════════════════════════════════════════════════════════════════════════════
// Ш1. СТАТИСТИКА ГЕРОЯ (для CharSave, вопросов Раунда 1 и «Доски позора»)
// ══════════════════════════════════════════════════════════════════════════════

export type DownCause = 'enemy' | 'rad' | 'ally' | 'fall';

export const DOWN_CAUSE_LABELS: Record<DownCause, string> = {
  enemy: 'Враги пустоши',
  rad: 'Радиация',
  ally: 'Граната напарника',
  fall: 'Падение с высоты',
};

export const EMOTE_LABELS: Record<string, string> = {
  wave: 'Помахать рукой',
  salute: 'Отдать честь',
  cheer: 'Победный жест',
  dance: 'Танец пустоши',
  shrug: 'Пожать плечами',
  point: 'Указать вперёд',
  laugh: 'Смех',
  sit: 'Посидеть на земле',
  bow: 'Поклон',
  five: 'Дать «пять»',
  pat: 'Похлопать по спине',
  way: 'Показать дорогу',
  hush: 'Палец к губам',
  wings: 'Руки в стороны',
  curtain: 'Поклон со сцены',
  doze: 'Спать на ходу',
};

export interface HeroStats {
  /** Убийства по id оружия (pistol10, rifle, nade, melee, car…) */
  killsBy: Record<string, number>;
  /** Всего падений без сознания */
  downs: number;
  /** Падения по причинам */
  downsBy: Record<DownCause, number>;
  /** Сколько раз поднимал напарников */
  revivesGiven: number;
  /** Сколько раз лечил/поднимал себя стимулятором */
  revivesSelf: number;
  /** Потрачено крышек на химию (стимуляторы, Рад-Вон, Рад-Щит) */
  capsOnChems: number;
  /** Количество автомобильных аварий */
  carCrashes: number;
  /** Сколько раз попадал в розыск в поселениях */
  wanted: number;
  /** Использования эмоций по ключу */
  emotes: Record<string, number>;
  /** Ответы теста Г.О.С.Т. (6 вопросов, индекс 0..3 или -1 если не пройдено) */
  gostAnswers: number[];
}

export function emptyHeroStats(): HeroStats {
  return {
    killsBy: {},
    downs: 0,
    downsBy: { enemy: 0, rad: 0, ally: 0, fall: 0 },
    revivesGiven: 0,
    revivesSelf: 0,
    capsOnChems: 0,
    carCrashes: 0,
    wanted: 0,
    emotes: {},
    gostAnswers: GOST.map(() => -1),
  };
}

const posInt = (v: unknown, max = 999999): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;

function sanitizeCountMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = posInt(v);
    if (k.length > 0 && k.length <= 32 && n > 0) out[k] = n;
  }
  return out;
}

export function sanitizeHeroStats(raw: unknown): HeroStats {
  const base = emptyHeroStats();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  base.killsBy = sanitizeCountMap(r.killsBy);
  base.downs = posInt(r.downs);
  if (r.downsBy && typeof r.downsBy === 'object') {
    const db = r.downsBy as Record<string, unknown>;
    base.downsBy = {
      enemy: posInt(db.enemy),
      rad: posInt(db.rad),
      ally: posInt(db.ally),
      fall: posInt(db.fall),
    };
  }
  base.revivesGiven = posInt(r.revivesGiven);
  base.revivesSelf = posInt(r.revivesSelf);
  base.capsOnChems = posInt(r.capsOnChems);
  base.carCrashes = posInt(r.carCrashes);
  base.wanted = posInt(r.wanted);
  base.emotes = sanitizeCountMap(r.emotes);
  if (Array.isArray(r.gostAnswers)) {
    base.gostAnswers = GOST.map((q, i) => {
      const a = r.gostAnswers && (r.gostAnswers as unknown[])[i];
      return Number.isInteger(a) && (a as number) >= 0 && (a as number) < q.a.length ? (a as number) : -1;
    });
  }
  return base;
}

export interface HeroStatSnapshot {
  id: string;
  name: string;
  bg: number;
  stats: HeroStats;
}

export function recordHeroKill(stats: HeroStats, weaponId: string) {
  const key = weaponId || 'melee';
  stats.killsBy[key] = (stats.killsBy[key] ?? 0) + 1;
}

export function recordHeroDown(stats: HeroStats, cause: DownCause) {
  stats.downs += 1;
  stats.downsBy[cause] = (stats.downsBy[cause] ?? 0) + 1;
}

export function recordHeroEmote(stats: HeroStats, emoteId: string) {
  if (!emoteId) return;
  stats.emotes[emoteId] = (stats.emotes[emoteId] ?? 0) + 1;
}

// ══════════════════════════════════════════════════════════════════════════════
// Ш2. ПАВИЛЬОН «МЕДЬ-ТВ», ВЕДУЩИЙ ЛЕВ УЛЫБИН, БИЛЕТЫ, СТАВКИ, РАСПИСАНИЕ
// ══════════════════════════════════════════════════════════════════════════════

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h = 3): Box => ({ x, z, w, d, h, kind });
const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];

/**
 * Координаты телепавильона «Медь-ТВ» внутри Изделия (x0=584..664, z0=-56..20).
 * Занимает x=[588..602], z=[-34..-24] — чистое окно между часовней (z=-22..-14),
 * лавкой Пыля (z=-43.5..-36.5) и западной стеной (x=584), без единого пересечения с IZDELIE_HUTS.
 */
export const SHOW_PAVILION = {
  x: 721,
  z: -29,
  w: 14,
  d: 10,
  h: 4.4,
  door: 'e' as const,
  /** Крышная мачта с красной лампой «МЕДЬ-ТВ · 7 КАНАЛ» */
  mast: [721, -29] as [number, number],
  /** Вход с верхнего кольца (восточная дверь) */
  entrance: [728.4, -29] as [number, number],
  /** Касса билетов (Пыль) */
  kiosk: [726.6, -32.2] as [number, number],
  /** Окно ставок (Варвара) */
  betWindow: [726.6, -25.8] as [number, number],
  /** Зрительный зал (манекены + жители) */
  hall: [722.8, -29] as [number, number],
  /** Сцена */
  stage: [717.2, -29] as [number, number],
  /** Ведущий Лев Улыбин */
  host: [719, -29] as [number, number],
  /** Кабины Раунда 1 и «Яма уныния» под ними */
  boothA: [718, -32] as [number, number],
  boothB: [718, -26] as [number, number],
  pit: [718, -29] as [number, number],
  /** Колесо удачи/мутаторов */
  wheel: [716.4, -29] as [number, number],
  /** Три двери супер-игры */
  doors: [
    [714.8, -31.8] as [number, number],
    [714.8, -29] as [number, number],
    [714.8, -26.2] as [number, number],
  ],
  /** Аппаратная (журнал ведущего, Наука 50) */
  controlRoom: [716.6, -33.2] as [number, number],
  /** Склад призов (сейф, Взлом 75) */
  prizeSafe: [716.6, -24.8] as [number, number],
  /** Площадка гаража павильона («Метеор-77» под брезентом до финала 2077) */
  garageSpot: [731.8, -29] as [number, number],
  /** Телевизор в баре «Последний звонок» (x=600, z=4) */
  barTv: [725.2, 7.2] as [number, number],
  /** Доска славы / позора в баре «Последний звонок» */
  barBoard: [729.4, 7.6] as [number, number],
};

/** Постройка павильона для включения в HUTS / IZDELIE_HUTS (places.ts) */
export const SHOW_HUT: IzHut = {
  id: 'iz_medtv',
  name: 'Телепавильон «Медь-ТВ»',
  x: SHOW_PAVILION.x,
  z: SHOW_PAVILION.z,
  w: SHOW_PAVILION.w,
  d: SHOW_PAVILION.d,
  door: SHOW_PAVILION.door,
  kind: 'scrap',
  h: SHOW_PAVILION.h,
  town: 'izdelie',
};

/** Коллизионные пропсы павильона для places.ts */
export const SHOW_PROPS: Box[] = [
  B(SHOW_PAVILION.kiosk[0], SHOW_PAVILION.kiosk[1], 1.4, 2.2, 'kiosk', 1.15),
  B(SHOW_PAVILION.betWindow[0], SHOW_PAVILION.betWindow[1], 1.4, 2.2, 'desk', 1.15),
  B(SHOW_PAVILION.controlRoom[0], SHOW_PAVILION.controlRoom[1], 2.2, 0.9, 'desk', 1.1),
  B(SHOW_PAVILION.prizeSafe[0], SHOW_PAVILION.prizeSafe[1], 1.1, 0.9, 'safe', 1.3),
  // три двери супер-игры у западной стены: рама и полотно от стены до рамы
  ...SHOW_PAVILION.doors.map(([x, z]) => B(x - 0.2, z, 1.2, 1.72, 'prop', 2.6)),
  // «Метеор-77» под брезентом у гаража
  B(SHOW_PAVILION.garageSpot[0], SHOW_PAVILION.garageSpot[1], 4.8, 2.15, 'prop', 1.4),
];

/** Предметы шоу «Счастливый билет» для подключения в ITEMS (packages/shared/src/items.ts) */
export const SHOW_ITEMS: Record<string, ItemDef> = {
  lucky_ticket: {
    id: 'lucky_ticket',
    name: 'Билет «Счастливого билета»',
    cat: 'key',
    w: 0,
    price: 60,
    desc: 'Довоенный лотерейный билет Медногорска-7 со штрихкодом. Пропуск на сцену «Медь-ТВ».',
  },
  lucky_ticket_fake: {
    id: 'lucky_ticket_fake',
    name: 'Билет «Счастливого билета» (сомнит.)',
    cat: 'junk',
    w: 0,
    price: 10,
    desc: 'Штрихкод подрисован тушью от руки. Наука 30 сразу выдаст подделку Аристарха Пыля.',
  },
  show_badge: {
    id: 'show_badge',
    name: 'Значок «Участник „Счастливого билета“»',
    cat: 'key',
    w: 0,
    price: 25,
    desc: 'Эмалевый значок 7-го канала. ХАР +1 в разговорах с жителями Изделия.',
  },
  sequin_jacket: {
    id: 'sequin_jacket',
    name: 'Пиджак ведущего в блёстках',
    cat: 'key',
    w: 1.4,
    price: 180,
    desc: 'Сияет даже в пыльной буре. ХАР +1, Красноречие +5.',
  },
  polyus_fridge: {
    id: 'polyus_fridge',
    name: 'Холодильник «Полюс» (чертёж/блок)',
    cat: 'part',
    w: 4.5,
    price: 240,
    desc: 'Довоенный холодильный агрегат для базы: еда внутри не портится.',
  },
  young_tech_kit: {
    id: 'young_tech_kit',
    name: 'Набор «Юный техник»',
    cat: 'key',
    w: 0.8,
    price: 120,
    desc: 'Паяльник, отвёртки и справочник 2075 года. Ремонт +5.',
  },
  sanatorium_pass: {
    id: 'sanatorium_pass',
    name: 'Путёвка «в санаторий»',
    cat: 'aid',
    w: 0,
    price: 90,
    desc: 'Одноразовый талон на идеальный привал у костра: полный отдых без ночных гостей.',
  },
  studio_potato: {
    id: 'studio_potato',
    name: 'Студийная картофелина',
    cat: 'weapon',
    w: 0.5,
    price: 45,
    desc: 'Пиротехническая граната шоу с конфетти. Оглушает врагов на 2 с и оставляет сажу.',
  },
  faience_cat: {
    id: 'faience_cat',
    name: 'Фаянсовый кот',
    cat: 'junk',
    w: 1.2,
    price: 30,
    desc: 'Утешительный приз 7-го канала. Ничего не делает, зато гордо смотрит с полки на базе.',
  },
  kinescope_tube: {
    id: 'kinescope_tube',
    name: 'Лампа-кинескоп «Радуга-7»',
    cat: 'part',
    w: 1.6,
    price: 85,
    desc: 'Уцелевшая электронно-лучевая лампа из подвалов «Солнца-2». Починит телевизор в баре «Последний звонок».',
  },
  meteor77_keys: {
    id: 'meteor77_keys',
    name: 'Ключи от «Метеора-77»',
    cat: 'key',
    w: 0,
    price: 0,
    desc: 'Брелок в виде хромированной ракеты с номером билета 0947-23. Приз сезона 2077 года. Сама машина осталась в гараже павильона: мотор двухсот лет не пережил.',
  },
};

/** Точки взаимодействия шоу для подключения в INTERACT / IZDELIE_INTERACT */
export const SHOW_INTERACT: Interactable[] = [
  {
    id: 'show_kiosk',
    name: 'Касса «Медь-ТВ» (билет / «Я участник»)',
    x: SHOW_PAVILION.kiosk[0] + 0.97,
    z: SHOW_PAVILION.kiosk[1],
    r: 2.2,
    hold: 0.6,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  {
    id: 'show_bets',
    name: 'Окно ставок Варвары',
    x: SHOW_PAVILION.betWindow[0] + 0.97,
    z: SHOW_PAVILION.betWindow[1],
    r: 2.2,
    hold: 0.6,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  {
    id: 'show_stage',
    name: 'Сцена «Счастливого билета» (Лев Улыбин)',
    x: SHOW_PAVILION.host[0] + 1.1,
    z: SHOW_PAVILION.host[1],
    r: 3.0,
    hold: 0.5,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  {
    id: 'show_log',
    name: 'Журнал ведущего в аппаратной (Наука 50)',
    x: SHOW_PAVILION.controlRoom[0],
    z: SHOW_PAVILION.controlRoom[1] + 0.9,
    r: 2.0,
    hold: 1.2,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  {
    id: 'show_safe',
    name: 'Сейф склада призов (Взлом 75)',
    x: SHOW_PAVILION.prizeSafe[0],
    z: SHOW_PAVILION.prizeSafe[1] - 0.9,
    r: 2.0,
    hold: 1.8,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  {
    id: 'show_meteor',
    name: 'Гараж павильона («Метеор-77»)',
    x: SHOW_PAVILION.garageSpot[0],
    z: SHOW_PAVILION.garageSpot[1] + 1.8,
    r: 2.6,
    hold: 0.8,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  {
    id: 'show_bar_tv',
    name: 'Телевизор «Медь-ТВ» в баре',
    x: SHOW_PAVILION.barTv[0],
    z: SHOW_PAVILION.barTv[1] - 0.9,
    r: 2.2,
    hold: 0.8,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  {
    id: 'show_bar_board',
    name: 'Доска славы и позора «Счастливого билета»',
    x: SHOW_PAVILION.barBoard[0],
    z: SHOW_PAVILION.barBoard[1] - 1.1,
    r: 2.2,
    hold: 0.5,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
];

/** Характеристики главного приза 2077 года «Метеор-77» (для vehicle-catalog.md / vehicles.ts) */
export const METEOR77_SPEC = {
  id: 'meteor77',
  name: 'Кабриолет «Метеор-77»',
  seats: 2,
  speed: 150,
  hp: 350,
  trunk: 20,
  fuel: 'атом-ячейка',
  quirk: 'При запуске играет джингл «Счастливого билета», клаксон звучит фанфарами.',
};

/** Ведущий шоу Лев Улыбин и его фразы */
export const SHOW_HOST = {
  id: 'lev_ulybin',
  name: 'Лев Улыбин',
  model: 'Конферансье-3',
  channel: 'МЕДЬ-ТВ · 7 КАНАЛ',
  greeting2077:
    'Добрый вечер, Медногорск! В эфире «Счастливый билет», наш выпуск 23 октября 2077 года немного затянулся, но мы непременно его закончим! Аплодисменты!',
  greeting2078:
    'Добрый вечер, Медногорск! Сезон 2078 года объявляется открытым! В эфире «Счастливый билет», и у нас новые участники! Аплодисменты!',
  fakeTicket:
    'Секундочку, дорогие зрители! Штрихкод нарисован тушью! Охрана… то есть смех в студию! Подделка от Пыля — вон со сцены!',
  quietHour:
    'Внимание, телезрители! В полдень на 7-м канале техническая профилактика по договорённости с Сестрой Миррой. Возвращайтесь после звона!',
  banned:
    'ВНИМАНИЕ! Нарушители посягнули на склад призов! Выпуск закрыт, банда дисквалифицирована пожизненно!',
  turretBreak:
    'Технический перерыв! Напоминаю: лотерея «Счастливый билет» — это честно, весело и абсолютно безопасно!',
  pitLines: [
    'Ой, наш участник упал в Яму уныния! Не переживайте, дорогие зрители, вода там почти тёплая!',
    'Бульк! Открылся люк истины! Забирайтесь по лестнице, у нас прямой эфир!',
    'Мимо! Яма уныния принимает нового гостя — аплодисменты мокрому герою!',
  ],
  doorsDiscord:
    'Ого, напарники выбрали разные двери! Камеры, крупный план семейного разлада! Подойдите к ОДНОЙ двери, друзья!',
  montyOffer:
    'Я открыл пустую дверь! Остались две — ваша и соседняя. Хотите поменять выбор, пока зал кричит подсказки?',
  finale2077Intro:
    'Дорогие телезрители… Прошу прощения за технический перерыв. Мы наконец можем объявить победителя сезона 2077 года. Главный приз, автомобиль «Метеор-77», получает билет номер 0947-23… Гордей Зотов! Гордей Ильич, поднимитесь на сцену!',
  finale2077Transfer:
    'Победитель не может подняться на сцену. По правилам лотереи приз передаётся финалистам выпуска. Поздравляем! Аплодисменты! Ворота гаража открыты! Выпуск окончен. Спасибо, что были с нами.',
  mirraWin: 'Вы смешные. Бомбе, наверное, тоже нравится.',
  mirraBell: 'Сестра Мирра молча подходит к «Метеору-77» и вешает на зеркало колокольчик Сторожей Тишины.',
  logText:
    'ЖУРНАЛ КОНФЕРАНСЬЕ-3: 80 000 записей «09:47 — эфир прерван, ждём сигнала». В конце служебная карточка победителя билета №0947-23: Зотов Гордей Ильич, инженер объекта «Солнце-2», квартира в жилом корпусе Медногорска-7 (зацепка к L02).',
};

// ── Расписание эфиров по часам долины ───────────────────────────────────────

export const SHOW_SCHEDULE = {
  /** Эфир каждые N игровых суток (день 3, 6, 9…) */
  everyDays: 3,
  /** За час до эфира зажигается красная лампа на мачте и объявляет DJ Кривой Лёня */
  beaconFrom: '20:00',
  /** Начало планового эфира (после вечернего звона в 20:00) */
  airFrom: '21:00',
  /** Конец планового окна */
  airTo: '23:00',
  /** Тихий час (полдень — профилактика Мирры) */
  quietFrom: '11:45',
  quietTo: '12:30',
  /** Автостарт лобби через 60 с после нажатия «Я участник» */
  lobbyCountdownSec: 60,
  /** Цена билета у Пыля */
  ticketPrice: 60,
  /** Порог Науки для распознавания поддельного билета */
  fakeDetectScience: 30,
  /** Порог Науки для чтения журнала в аппаратной */
  logScienceReq: 50,
  /** Порог Взлома для сейфа склада призов */
  safeLockpickReq: 75,
};

export function isShowDay(day: number): boolean {
  return Math.max(1, Math.floor(day)) % SHOW_SCHEDULE.everyDays === 0;
}

export function isShowQuietHour(worldTime: number): boolean {
  return isBetween(worldTime, SHOW_SCHEDULE.quietFrom, SHOW_SCHEDULE.quietTo);
}

export function isShowAirWindow(day: number, worldTime: number): boolean {
  return isShowDay(day) && isBetween(worldTime, SHOW_SCHEDULE.airFrom, SHOW_SCHEDULE.airTo);
}

export function isShowBeaconLit(day: number, worldTime: number, live: boolean): boolean {
  if (live) return true;
  return isShowDay(day) && isBetween(worldTime, SHOW_SCHEDULE.beaconFrom, SHOW_SCHEDULE.airTo);
}

export function nextShowScheduleLabel(day: number, worldTime: number, banned: boolean): string {
  if (banned) return 'Эфиры закрыты навсегда (дисквалификация)';
  if (isShowQuietHour(worldTime)) return 'Профилактика (тихий час до 12:30)';
  if (isShowAirWindow(day, worldTime)) return 'Плановый эфир идёт сейчас (21:00–23:00)!';
  const d = Math.max(1, Math.floor(day));
  const rem = (SHOW_SCHEDULE.everyDays - (d % SHOW_SCHEDULE.everyDays)) % SHOW_SCHEDULE.everyDays;
  const targetDay = rem === 0 && worldTime < 21 * 60 ? d : d + (rem === 0 ? SHOW_SCHEDULE.everyDays : rem);
  const daysLeft = targetDay - d;
  const minsLeft = daysLeft === 0 ? Math.max(0, Math.round(21 * 60 - worldTime)) : Math.round((daysLeft * DAY_MINUTES) + (21 * 60 - worldTime));
  const hrs = Math.floor(minsLeft / 60);
  return `След. плановый эфир: День ${targetDay} в 21:00 (через ~${hrs} ч) · или по билетам в кассе`;
}

// ── Ставки Варвары ────────────────────────────────────────────────────────────

export type ShowBetKind = 'reach_final' | 'first_pit' | 'pick_turrets';

export const SHOW_MAX_BET = 200;

export const SHOW_BET_META: Record<ShowBetKind, { title: string; desc: string; baseOdds: number }> = {
  reach_final: {
    title: 'Дойдут до супер-игры (600+)',
    desc: 'Выигрывает, если банда наберёт 600+ баллов и выйдет к трём дверям.',
    baseOdds: 1.9,
  },
  first_pit: {
    title: 'Кто первым упадёт в Яму уныния',
    desc: 'Угадайте первого ныряльщика в Раунде 1.',
    baseOdds: 2.3,
  },
  pick_turrets: {
    title: 'Выберут дверь с турелями',
    desc: 'Рисковая ставка на «путёвку в вечность» в супер-игре.',
    baseOdds: 3.1,
  },
};

export interface ShowBet {
  playerId: string;
  playerName: string;
  kind: ShowBetKind;
  amount: number;
  targetId?: string;
  odds: number;
}

export interface ShowBetResult extends ShowBet {
  won: boolean;
  payout: number;
}

/** Динамический коэффициент Варвары по прошлым выступлениям банды */
export function calcBetOdds(kind: ShowBetKind, pastShows: number, pastWins: number): number {
  const base = SHOW_BET_META[kind].baseOdds;
  if (pastShows <= 0) return base;
  const winRate = pastWins / pastShows;
  let k = base;
  if (kind === 'reach_final') k = base + (0.5 - winRate) * 0.7;
  else if (kind === 'pick_turrets') k = base + (winRate - 0.3) * 0.6;
  return Math.round(Math.max(1.25, Math.min(4.5, k)) * 100) / 100;
}

// ══════════════════════════════════════════════════════════════════════════════
// Ш3. ЧИСТАЯ ЛОГИКА 4 РАУНДОВ И ПРИЗОВ
// ══════════════════════════════════════════════════════════════════════════════

// ── Раунд 1: «Знаешь ли ты напарника?» ────────────────────────────────────────

export const SHOW_R1_SEC = 240;
export const SHOW_R1_QUESTIONS = 5;
export const SHOW_R1_SCORE = 100;
export const SHOW_PIT_CLIMB_SEC = 5;
export const SHOW_WET_SEC = 120;

export interface ShowQuestion {
  id: string;
  key: string;
  targetId: string;
  targetName: string;
  askerId: string;
  prompt: string;
  options: [string, string, string];
  correctIndex: number;
  /** Пояснение из реальной статистики для реплики Льва Улыбина */
  statSummary: string;
}

function pickDistinct<T>(arr: T[], n: number, rnd: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

function weaponLabel(id: string): string {
  if (WEAPONS[id]) return WEAPONS[id].name;
  if (id === 'nade') return 'Осколочная граната';
  if (id === 'baton') return 'Дубинка охраны';
  if (id === 'melee' || id === 'fist') return 'Кулаки и ближний бой';
  if (id === 'car') return 'Бампер машины';
  return id;
}

/** Проверка, что лидер превышает второго минимум на 20% */
function clearLeader(entries: [string, number][]): [string, number] | null {
  const sorted = entries.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const [top, second] = sorted;
  if (top[1] >= second[1] * 1.2 && top[1] - second[1] >= 1) return top;
  return null;
}

function shuffleOptions(correct: string, wrongs: [string, string], rnd: () => number): { options: [string, string, string]; correctIndex: number } {
  const arr = [
    { text: correct, ok: true },
    { text: wrongs[0], ok: false },
    { text: wrongs[1], ok: false },
  ];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return {
    options: [arr[0].text, arr[1].text, arr[2].text],
    correctIndex: arr.findIndex(x => x.ok),
  };
}

/**
 * Генератор вопросов Раунда 1 по статистике и профилю напарника.
 * Выбирает только однозначные вопросы (разрыв ≥20% по счётчикам) и не повторяет ключи за выпуск.
 */
export function showQuestions(
  subject: HeroStatSnapshot,
  askerId: string,
  rnd: () => number,
  count = SHOW_R1_QUESTIONS,
  usedKeys = new Set<string>(),
): ShowQuestion[] {
  const st = subject.stats;
  const candidates: Omit<ShowQuestion, 'id' | 'targetId' | 'targetName' | 'askerId'>[] = [];

  // 1. Любимое оружие (killsBy, разрыв >= 20%)
  const topWpn = clearLeader(Object.entries(st.killsBy));
  if (topWpn) {
    const correct = weaponLabel(topWpn[0]);
    const pool = ['pistol10', 'revolver44', 'smg', 'rifle', 'shotgun', 'hunting', 'nade', 'melee']
      .map(weaponLabel)
      .filter(l => l !== correct);
    const wrongs = pickDistinct(pool, 2, rnd) as [string, string];
    const sh = shuffleOptions(correct, wrongs, rnd);
    candidates.push({
      key: 'killsBy',
      prompt: `Каким оружием ${subject.name} отправил(а) на покой больше всего врагов?`,
      ...sh,
      statSummary: `${correct} — ${topWpn[1]} раз!`,
    });
  }

  // 2. Количество падений без сознания
  {
    const d = st.downs;
    const buckets: [string, boolean][] = [
      ['Меньше 5 раз', d < 5],
      ['От 5 до 15 раз', d >= 5 && d <= 15],
      ['Больше 15 раз', d > 15],
    ];
    const ok = buckets.find(b => b[1])![0];
    const wrongs = buckets.filter(b => !b[1]).map(b => b[0]) as [string, string];
    const sh = shuffleOptions(ok, wrongs, rnd);
    candidates.push({
      key: 'downs',
      prompt: `Сколько раз ${subject.name} падал(а) без сознания за последнее время?`,
      ...sh,
      statSummary: `ровно ${d} раз!`,
    });
  }

  // 3. Главная причина падений (разрыв >= 20%)
  const topDown = clearLeader(Object.entries(st.downsBy));
  if (topDown) {
    const cause = topDown[0] as DownCause;
    const correct = DOWN_CAUSE_LABELS[cause] ?? cause;
    const wrongs = pickDistinct(
      (Object.keys(DOWN_CAUSE_LABELS) as DownCause[]).filter(k => k !== cause).map(k => DOWN_CAUSE_LABELS[k]),
      2,
      rnd,
    ) as [string, string];
    const sh = shuffleOptions(correct, wrongs, rnd);
    candidates.push({
      key: 'downsBy',
      prompt: `От чего ${subject.name} падал(а) чаще всего?`,
      ...sh,
      statSummary: `«${correct}» — ${topDown[1]} раз, дорогие зрители!`,
    });
  }

  // 4. Крышки, потраченные на химию
  {
    const c = st.capsOnChems;
    const buckets: [string, boolean][] = [
      ['Меньше 100 крышек', c < 100],
      ['От 100 до 400 крышек', c >= 100 && c <= 400],
      ['Больше 400 крышек', c > 400],
    ];
    const ok = buckets.find(b => b[1])![0];
    const wrongs = buckets.filter(b => !b[1]).map(b => b[0]) as [string, string];
    const sh = shuffleOptions(ok, wrongs, rnd);
    candidates.push({
      key: 'capsOnChems',
      prompt: `Сколько крышек ${subject.name} спустил(а) на химию и стимуляторы?`,
      ...sh,
      statSummary: `${c} крышек в аптечку!`,
    });
  }

  // 5. Кого чаще поднимал: напарника или себя (разрыв >= 20%)
  if (st.revivesGiven > 0 || st.revivesSelf > 0) {
    const revTop = clearLeader([
      ['ally', st.revivesGiven],
      ['self', st.revivesSelf],
    ]);
    if (revTop) {
      const correct = revTop[0] === 'ally' ? 'Чаще поднимал(а) напарников' : 'Чаще колол(а) стимулятор себе';
      const other = revTop[0] === 'ally' ? 'Чаще колол(а) стимулятор себе' : 'Чаще поднимал(а) напарников';
      const sh = shuffleOptions(correct, [other, 'Никого — лечился(ась) только водой'], rnd);
      candidates.push({
        key: 'revives',
        prompt: `Кого ${subject.name} чаще спасал(а) в бою?`,
        ...sh,
        statSummary: `напарников: ${st.revivesGiven}, себя: ${st.revivesSelf}!`,
      });
    }
  }

  // 6. Аварии на машине
  {
    const cr = st.carCrashes;
    const buckets: [string, boolean][] = [
      ['Аккуратный водитель (0–2 аварии)', cr <= 2],
      ['Бывало пару столбов (3–8 аварий)', cr >= 3 && cr <= 8],
      ['Гроза бамперов (9+ аварий)', cr >= 9],
    ];
    const ok = buckets.find(b => b[1])![0];
    const wrongs = buckets.filter(b => !b[1]).map(b => b[0]) as [string, string];
    const sh = shuffleOptions(ok, wrongs, rnd);
    candidates.push({
      key: 'carCrashes',
      prompt: `Сколько раз ${subject.name} разбивал(а) машину в пустоши?`,
      ...sh,
      statSummary: `${cr} зафиксированных столкновений!`,
    });
  }

  // 7. Тест Г.О.С.Т. — вопрос про соседа-гуля (GOST[0])
  const gost0 = st.gostAnswers[0];
  if (Number.isInteger(gost0) && gost0 >= 0 && gost0 < GOST[0].a.length) {
    const correct = GOST[0].a[gost0].text;
    const wrongs = pickDistinct(
      GOST[0].a.filter((_, idx) => idx !== gost0).map(a => a.text),
      2,
      rnd,
    ) as [string, string];
    const sh = shuffleOptions(correct, wrongs, rnd);
    candidates.push({
      key: 'gost0',
      prompt: `Что ${subject.name} ответил(а) в тесте Г.О.С.Т. про облучённого соседа по блоку?`,
      ...sh,
      statSummary: `«${correct}»!`,
    });
  }

  // 8. Любимая эмоция (разрыв >= 20%)
  const topEmote = clearLeader(Object.entries(st.emotes));
  if (topEmote) {
    const correct = EMOTE_LABELS[topEmote[0]] ?? topEmote[0];
    const pool = Object.values(EMOTE_LABELS).filter(v => v !== correct);
    const wrongs = pickDistinct(pool, 2, rnd) as [string, string];
    const sh = shuffleOptions(correct, wrongs, rnd);
    candidates.push({
      key: 'emotes',
      prompt: `Какую эмоцию ${subject.name} включает чаще всего?`,
      ...sh,
      statSummary: `«${correct}» — ${topEmote[1]} раз!`,
    });
  }

  // 9. Предыстория персонажа (всегда однозначна)
  const bgIdx = Math.max(0, Math.min(BACKGROUNDS.length - 1, subject.bg || 0));
  {
    const correct = BACKGROUNDS[bgIdx][0];
    const wrongs = pickDistinct(
      BACKGROUNDS.filter((_, i) => i !== bgIdx).map(b => b[0]),
      2,
      rnd,
    ) as [string, string];
    const sh = shuffleOptions(correct, wrongs, rnd);
    candidates.push({
      key: 'background',
      prompt: `Как называется предыстория ${subject.name} из личного дела Убежища 67?`,
      ...sh,
      statSummary: `«${correct}»!`,
    });
  }

  // 10. Резервный однозначный вопрос по розыску (если не хватает до 5)
  {
    const w = st.wanted;
    const buckets: [string, boolean][] = [
      ['Образцовый гражданин (0 раз)', w === 0],
      ['Мелкий нарушитель (1–3 раза)', w >= 1 && w <= 3],
      ['Звезда доски розыска (4+ раза)', w >= 4],
    ];
    const ok = buckets.find(b => b[1])![0];
    const wrongs = buckets.filter(b => !b[1]).map(b => b[0]) as [string, string];
    const sh = shuffleOptions(ok, wrongs, rnd);
    candidates.push({
      key: 'wanted',
      prompt: `Как часто ${subject.name} попадал(а) в розыск у ополчения долины?`,
      ...sh,
      statSummary: `${w} протоколов у шерифов!`,
    });
  }

  const fresh = candidates.filter(c => !usedKeys.has(c.key));
  const picked = pickDistinct(fresh, count, rnd);
  picked.forEach(q => usedKeys.add(q.key));

  return picked.map((q, idx) => ({
    ...q,
    id: `q_${subject.id}_${q.key}_${idx}`,
    targetId: subject.id,
    targetName: subject.name,
    askerId,
  }));
}

// ── Раунд 2: «Горячая картошка» ───────────────────────────────────────────────

export const SHOW_R2_SEC = 180;
export const POTATO_TIMER_SEC = 10;
export const POTATO_HOLD_MAX_SEC = 4;
export const POTATO_DELIVER_SCORE = 150;
export const POTATO_SOOT_SEC = 300;
export const POTATO_CONVEYOR_PUSH = 3.2; // % в секунду назад против хода ленты

export interface PotatoState {
  holderId: string;
  holderName: string;
  /** Прогресс по полосе препятствий 0..100% (100% = кастрюля) */
  progress: number;
  /** Остаток 10-секундного таймера гранаты (сбрасывается при передаче!) */
  fuse: number;
  /** Сколько секунд держит текущий игрок (макс 4 с — потом жжёт и падает!) */
  holdT: number;
  /** Сколько картофелин уже доставили в кастрюлю */
  delivered: number;
  /** Активное препятствие на участке */
  obstacle: 'conveyor' | 'boxers' | 'stairs';
  /** Последнее событие полосы */
  event?: string;
}

export function potatoObstacleAt(progress: number): PotatoState['obstacle'] {
  if (progress < 34) return 'conveyor';
  if (progress < 68) return 'boxers';
  return 'stairs';
}

// ── Раунд 3: «Колесо мутаторов» (12 секторов) ─────────────────────────────────

export type ShowMutator = 'bighead' | 'lowgrav' | 'ragdoll';

export type WheelEffectKind =
  | 'points'
  | 'bankrupt'
  | 'gift'
  | 'double'
  | 'mutator'
  | 'swap_looks'
  | 'instant_prize'
  | 'spin_again';

export interface WheelSector {
  index: number;
  id: string;
  label: string;
  short: string;
  color: string;
  kind: WheelEffectKind;
  points?: number;
  mutator?: ShowMutator;
  desc: string;
}

export const WHEEL_SECTORS: WheelSector[] = [
  { index: 0, id: 'pts_200', label: '+200 баллов', short: '+200', color: '#2e6f56', kind: 'points', points: 200, desc: 'Чистая прибавка на табло команды.' },
  { index: 1, id: 'mut_bighead', label: 'Большие головы', short: 'ГОЛОВЫ', color: '#8e5128', kind: 'mutator', mutator: 'bighead', desc: 'Мутатор шоу на 10 минут (статистика работает).' },
  { index: 2, id: 'pts_300', label: '+300 баллов', short: '+300', color: '#2e5d7a', kind: 'points', points: 300, desc: 'Уверенный рывок к супер-игре!' },
  { index: 3, id: 'bankrupt', label: 'Банкрот', short: 'БАНКРОТ', color: '#7a2522', kind: 'bankrupt', desc: 'Баллы команды сгорают наполовину!' },
  { index: 4, id: 'gift', label: 'Подарок зрителю', short: 'ПОДАРОК', color: '#6b4978', kind: 'gift', desc: 'Случайный предмет уходит жителю в зал; репутация Изделия +5.' },
  { index: 5, id: 'pts_500', label: '+500 баллов', short: '+500', color: '#b58422', kind: 'points', points: 500, desc: 'Джекпот колеса!' },
  { index: 6, id: 'mut_lowgrav', label: 'Низкая гравитация', short: 'ГРАВИТ.', color: '#395f82', kind: 'mutator', mutator: 'lowgrav', desc: 'Прыжки как на Луне на 10 минут после эфира.' },
  { index: 7, id: 'double', label: 'Удвоение ×2', short: '×2', color: '#c49828', kind: 'double', desc: 'Баллы команды умножаются на два!' },
  { index: 8, id: 'swap_looks', label: 'Смена ролей', short: 'ОБМЕН', color: '#7a455a', kind: 'swap_looks', desc: 'Игроки меняются внешностью до конца эфира — ведущий путает имена!' },
  { index: 9, id: 'mut_ragdoll', label: 'Рэгдолл от всего', short: 'РЭГДОЛЛ', color: '#85432e', kind: 'mutator', mutator: 'ragdoll', desc: 'Комичные падения на 10 минут после эфира.' },
  { index: 10, id: 'instant_prize', label: 'Приз в студию!', short: 'ПРИЗ!', color: '#3e7a48', kind: 'instant_prize', desc: 'Сразу довоенный приз со склада павильона!' },
  { index: 11, id: 'spin_again', label: 'Ещё раз', short: 'ЕЩЁ РАЗ', color: '#4d616b', kind: 'spin_again', desc: 'Крутите колесо снова!' },
];

export const SHOW_MUTATOR_SEC = 600; // 10 минут после эфира

export function wheelSectorAt(angleDeg: number): WheelSector {
  const norm = ((angleDeg % 360) + 360) % 360;
  const idx = Math.floor(norm / (360 / WHEEL_SECTORS.length)) % WHEEL_SECTORS.length;
  return WHEEL_SECTORS[idx];
}

export function spinWheelAngle(currentAngle: number, holdSec: number, rnd: () => number): number {
  const clamped = Math.max(0.15, Math.min(3.0, holdSec));
  const turns = 2 + Math.floor(clamped * 2.5); // 2..9 полных оборотов
  const extra = rnd() * 360;
  return Math.round((currentAngle + turns * 360 + extra) * 10) / 10;
}

// ── Раунд 4: Супер-игра «Три двери» (честный Монти Холл) ──────────────────────

export type DoorContent = 'grand' | 'consolation' | 'turrets';

export const SHOW_FINAL_THRESHOLD = 600;
export const SHOW_TURRET_FIGHT_SEC = 60;
export const SHOW_2077_SILENCE_SEC = 10;

export function setupDoors(rnd: () => number): [DoorContent, DoorContent, DoorContent] {
  const arr: DoorContent[] = ['grand', 'consolation', 'turrets'];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return [arr[0], arr[1], arr[2]];
}

/**
 * Ведущий открывает ОДНУ из оставшихся дверей, за которой точно нет главного приза.
 * При смене выбора шанс на главный приз ровно 2/3 (честный парадокс Монти Холла).
 */
export function hostRevealDoor(doors: [DoorContent, DoorContent, DoorContent], pickedIdx: number, rnd: () => number): number {
  const candidates = [0, 1, 2].filter(i => i !== pickedIdx && doors[i] !== 'grand');
  return candidates[Math.floor(rnd() * candidates.length)];
}

// ── Призы ─────────────────────────────────────────────────────────────────────

export const SHOW_PRIZE_POOL = [
  'sequin_jacket',
  'polyus_fridge',
  'young_tech_kit',
  'sanatorium_pass',
  'studio_potato',
  'faience_cat',
] as const;

export const SHOW_REPEAT_GRAND_PRIZES: { label: string; items: Record<string, number> }[] = [
  { label: 'Ящик довоенных патронов', items: { ammo556: 60, ammo44: 30, shell12: 24, caps: 150 } },
  { label: 'Комплект атом-ячеек и электроники', items: { elec: 6, fuse: 4, radaway: 2, caps: 200 } },
  { label: 'Подарочный набор оружейника', items: { spring: 6, screw: 8, steel: 8, studio_potato: 2, caps: 180 } },
];

export type PrizeTier = 'low' | 'mid' | 'final';

export function evaluatePrizeTier(score: number): PrizeTier {
  if (score >= SHOW_FINAL_THRESHOLD) return 'final';
  if (score >= 300) return 'mid';
  return 'low';
}

// ══════════════════════════════════════════════════════════════════════════════
// Ш4. ПРОТОКОЛ СЕТИ (MsgShow / ShowCmd) И СОХРАНЕНИЯ (ShowSave)
// ══════════════════════════════════════════════════════════════════════════════

export type ShowPhase =
  | 'idle'
  | 'lobby'
  | 'r1'
  | 'r2'
  | 'r3'
  | 'final_pick'
  | 'final_switch'
  | 'final_turrets'
  | 'final_2077'
  | 'prizes';

export interface ShowParticipant {
  id: string;
  name: string;
  pair: 0 | 1;
  isKlod?: boolean;
  /** Провалился в Яму уныния — секунд до подъёма */
  pitSec: number;
  /** Эффект «Мокрый» (2 мин, без урона) */
  wet: boolean;
  /** Эффект «Сажа на лице» (5 мин, без урона) */
  soot: boolean;
  /** Сколько вращений колеса осталось в Раунде 3 */
  spinsLeft: number;
}

export interface ShowHallEntry {
  names: string[];
  score: number;
  season: number;
  grandPrize: string;
  day: number;
}

export interface ShowShamePhoto {
  names: string[];
  score: number;
  episode: number;
}

export interface ShowSave {
  episode: number;
  done2077: boolean;
  banned: boolean;
  tvFixed: boolean;
  pastShows: number;
  pastWins: number;
  fameUntilDay: number;
  izdelieRep: number;
  shamePhoto: ShowShamePhoto | null;
  hallOfFame: ShowHallEntry[];
  heroStats: Record<string, HeroStats>;
}

/** Вид вопроса Раунда 1, безопасный для отправки клиенту (скрывает ответ до раскрытия) */
export interface ShowQuestionView {
  index: number;
  total: number;
  prompt: string;
  options: [string, string, string];
  askerId: string;
  askerName: string;
  targetId: string;
  targetName: string;
  myChoice: number | null;
  askerDone: boolean;
  targetDone: boolean;
  revealed?: {
    askerChoice: number;
    targetChoice: number;
    correctIndex: number;
    matched: boolean;
    statSummary: string;
  };
}

/** Состояние шоу, отправляемое клиенту сообщением 'show' */
export interface MsgShow {
  open: boolean;
  /** Какое окно открыто вне эфира (касса, ставки, тв в баре, доска, журнал) */
  panel: 'none' | 'kiosk' | 'bets' | 'stage' | 'tv' | 'board' | 'log';
  phase: ShowPhase;
  seasonYear: 2077 | 2078;
  episode: number;
  done2077: boolean;
  banned: boolean;
  tvFixed: boolean;
  beaconLit: boolean;
  quietHour: boolean;
  scheduleLabel: string;
  /** Идут ли очки по парам (3–4 игрока) или одна команда */
  score: number;
  pairScores: [number, number];
  /** Секунд до конца текущей фазы/таймера */
  timeLeft: number;
  /** Текущая реплика Льва Улыбина */
  hostLine: string;
  /** Фонограмма (смех / аплодисменты / тишина) */
  crowdFx: 'none' | 'applause' | 'laugh' | 'gasp' | 'silence';
  /** Заглушён ли командный чат (кабины Раунда 1) */
  chatMuted: boolean;
  /** Обмен внешностью в Раунде 3 */
  roleSwapped: boolean;
  /** Активные мутаторы шоу (не выключают статистику!) */
  mutators: { kind: ShowMutator; timeLeft: number }[];
  participants: ShowParticipant[];
  /** Ставки Варвары на текущий выпуск */
  bets: ShowBet[];
  betOdds: Record<ShowBetKind, number>;
  /** Раунд 1 */
  r1?: ShowQuestionView;
  /** Раунд 2 */
  r2?: PotatoState;
  /** Раунд 3 */
  wheelAngle: number;
  wheelSpinning: boolean;
  wheelLastSector?: { label: string; desc: string; by: string };
  /** Раунд 4 */
  doorPicks: Record<string, number>;
  agreedDoor: number | null;
  revealedDoor: number | null;
  revealedContent?: DoorContent;
  finalDoor: number | null;
  finalOutcome?: DoorContent;
  crowdShouts: { who: string; text: 'Меняй!' | 'Не меняй!' }[];
  /** Финал 2077 (0 = конверт, 1 = 10с тишина, 2 = передача «Метеора-77») */
  finale2077Step: 0 | 1 | 2;
  /** Итоги и призы */
  prizes?: {
    tier: PrizeTier;
    summary: string;
    items: string[];
    betResults: ShowBetResult[];
    fame: boolean;
    shame: boolean;
  };
  /** Доска славы и позора */
  hallOfFame: ShowHallEntry[];
  shamePhoto: ShowShamePhoto | null;
  fameActive: boolean;
  pylDiscountPct: number;
  izdelieRep: number;
  /** Покупка у Пыля: предупреждение по Науке 30, если билет поддельный */
  pylOffer?: { genuine: boolean; spottedFake: boolean; price: number } | null;
}

export const EMPTY_SHOW_MSG: MsgShow = {
  open: false,
  panel: 'none',
  phase: 'idle',
  seasonYear: 2077,
  episode: 1,
  done2077: false,
  banned: false,
  tvFixed: false,
  beaconLit: false,
  quietHour: false,
  scheduleLabel: 'След. плановый эфир: День 3 в 21:00 · или по билетам в кассе',
  score: 0,
  pairScores: [0, 0],
  timeLeft: 0,
  hostLine: SHOW_HOST.greeting2077,
  crowdFx: 'none',
  chatMuted: false,
  roleSwapped: false,
  mutators: [],
  participants: [],
  bets: [],
  betOdds: { reach_final: 1.9, first_pit: 2.3, pick_turrets: 3.1 },
  wheelAngle: 0,
  wheelSpinning: false,
  doorPicks: {},
  agreedDoor: null,
  revealedDoor: null,
  finalDoor: null,
  crowdShouts: [],
  finale2077Step: 0,
  hallOfFame: [],
  shamePhoto: null,
  fameActive: false,
  pylDiscountPct: 0,
  izdelieRep: 0,
  pylOffer: null,
};

/** Сетевые команды клиента → серверу ('show') */
export type ShowCmd =
  | { do: 'open'; panel: MsgShow['panel'] }
  | { do: 'close' }
  | { do: 'inspect_pyl' }
  | { do: 'buy_ticket'; demandReal?: boolean }
  | { do: 'join' }
  | { do: 'start_now' }
  | { do: 'bet'; kind: ShowBetKind; amount: number; targetId?: string }
  | { do: 'r1_answer'; choice: number }
  | { do: 'r2_move' }
  | { do: 'r2_pass' }
  | { do: 'r2_deliver' }
  | { do: 'r3_spin'; holdSec: number }
  | { do: 'r4_pick'; door: number }
  | { do: 'r4_decide'; switchDoor: boolean }
  | { do: 'r4_shout'; shout: 'Меняй!' | 'Не меняй!' }
  | { do: 'read_log' }
  | { do: 'steal_safe' }
  | { do: 'fix_tv' }
  | { do: 'attack_host' }
  | { do: 'finish_prizes' };
