// Пакеты M6.5 П7–П12: Медногорская линия (L02, L08, L09, L05, L07, L10) и переиспользуемые механики 3, 4, 8, 9, 11, 12, 13, 14, 15.
// Чистая логика и данные, общие для сервера и клиента.
// Документы: docs/missions/l02-*, l05-*, l07-*, l08-*, l09-*, l10-*, docs/systems/legends-mechanics.md
import { S } from '../stages.ts';
import { DAY_MINUTES } from '../clock.ts';
import { SCHOOL_SAFE } from './school.ts';
import type { Interactable } from '../mission.ts';
import type { ItemDef } from '../items.ts';
import type { NpcReaction } from './reactions.ts';
import type { WorldFlags, TapeProgress } from './flags.ts';

const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];

// ============================================================================
// МЕХАНИКИ 3 И 4 · L02 «ПОСЛЕДНИЙ СЕАНС ЗОТОВА» (РАДИОТЕЛЕСКОП «ОКО»)
// ============================================================================

export const OKO_FREQ = '91,7 МГц';
export const OKO_PERIOD_S = 41; // 41 с — ровно столько дней «Солнце-2» не дожило до запуска
export const OKO_POS = { x: 960, z: 480 } as const;
export const OKO_BUNKER_POS = { x: 944, z: 489 } as const;
export const OKO_WINCH_AZ_POS = { x: 942, z: 470 } as const;
export const OKO_WINCH_EL_POS = { x: 978, z: 490 } as const;

export const DF_MIN_DUO_DIST = 150;  // м между двумя игроками для чистой триангуляции
export const DF_MIN_SOLO_DIST = 90;  // м между двумя точками замера в соло
export const OKO_TARGET_AZ = 142;    // целевой азимут, °
export const OKO_TARGET_EL = 48;     // целевой угол места, °
export const OKO_INIT_AZ = 18;
export const OKO_INIT_EL = 12;
export const OKO_LOCK_TOL = 3;       // допуск наведения по каждой оси, °
export const OKO_DESYNC_MAX_S = 5.5; // рассинхрон в дуэте > 5.5 с вызывает скрип и атаку трещоток
export const OKO_REPLY_SHIFT_DAYS = 7;

export type OkoReplyKind = 'zotov_tape' | 'voices' | 'custom';

export interface DFReading {
  id: string;
  by: string;
  byName: string;
  x: number;
  z: number;
  /** Азимут на источник, ° (0 = север / -Z, 90 = восток / +X) */
  bearingDeg: number;
  /** Текущая погрешность луча, ° (±) */
  noiseDeg: number;
  at: number;
}

export interface DFTriangulation {
  ok: boolean;
  x?: number;
  z?: number;
  /** Оценка радиуса ошибки, м */
  radius: number;
  pairCount: number;
  maxBaseline: number;
  hint: string;
}

function lcgNext(seed: number): number {
  const s = (Math.imul(1664525, (seed >>> 0) || 1) + 1013904223) >>> 0;
  return s / 4294967296;
}

/** Нормализовать угол в диапазон [0, 360) */
export function wrapDeg(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/** Кратчайшая угловая разница в градусах [-180, 180] */
export function angleDiffDeg(a: number, b: number): number {
  let d = ((b - a + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

/**
 * Механика 3: пеленг на источник с шумом ±(15° − 3° × замер), не ниже ±2°.
 * Координаты цели остаются только на сервере.
 * Соглашение осей долины: -Z = север (0°), +X = восток (90°).
 */
export function dfBearing(
  fromX: number,
  fromZ: number,
  targetX: number,
  targetZ: number,
  measurementIndex: number,
  seed: number,
): { bearingDeg: number; noiseDeg: number } {
  const dx = targetX - fromX;
  const dz = targetZ - fromZ;
  const trueDeg = wrapDeg((Math.atan2(dx, -dz) * 180) / Math.PI);
  const noiseDeg = Math.max(2, 15 - 3 * Math.max(0, measurementIndex));
  const jitter = (lcgNext(seed + measurementIndex * 7919) * 2 - 1) * noiseDeg;
  return {
    bearingDeg: Math.round(wrapDeg(trueDeg + jitter) * 10) / 10,
    noiseDeg,
  };
}

/**
 * Механика 3: пересечение лучей пеленгации.
 * В дуэте требует разнос игроков ≥ 150 м; в соло — ≥ 90 м между двумя точками замера.
 */
export function dfTriangulate(readings: DFReading[], solo = false): DFTriangulation {
  if (readings.length < 2) {
    return {
      ok: false,
      radius: 999,
      pairCount: 0,
      maxBaseline: 0,
      hint: solo
        ? `Сделайте второй замер минимум в ${DF_MIN_SOLO_DIST} м от первой точки.`
        : `Включите приёмник вдвоём на расстоянии не ближе ${DF_MIN_DUO_DIST} м друг от друга.`,
    };
  }
  const minDist = solo ? DF_MIN_SOLO_DIST : DF_MIN_DUO_DIST;
  let maxBaseline = 0;
  const pts: { x: number; z: number; w: number }[] = [];

  for (let i = 0; i < readings.length; i++) {
    for (let j = i + 1; j < readings.length; j++) {
      const a = readings[i], b = readings[j];
      const base = Math.hypot(b.x - a.x, b.z - a.z);
      if (base > maxBaseline) maxBaseline = base;
      if (base < minDist) continue;
      // Направляющие векторы: (sin θ, -cos θ)
      const ra = (a.bearingDeg * Math.PI) / 180;
      const rb = (b.bearingDeg * Math.PI) / 180;
      const dax = Math.sin(ra), daz = -Math.cos(ra);
      const dbx = Math.sin(rb), dbz = -Math.cos(rb);
      const denom = dax * (-dbz) - daz * (-dbx);
      if (Math.abs(denom) < 0.08) continue; // лучи почти параллельны
      const rx = b.x - a.x, rz = b.z - a.z;
      const t = (rx * (-dbz) - rz * (-dbx)) / denom;
      const u = (dax * rz - daz * rx) / denom;
      if (t <= 0 || u <= 0) continue; // пересечение за спиной
      const ix = a.x + dax * t;
      const iz = a.z + daz * t;
      const avgNoise = (a.noiseDeg + b.noiseDeg) / 2;
      const w = Math.abs(denom) / Math.max(1, avgNoise);
      pts.push({ x: ix, z: iz, w });
    }
  }

  if (pts.length === 0) {
    return {
      ok: false,
      radius: 999,
      pairCount: 0,
      maxBaseline: Math.round(maxBaseline),
      hint: maxBaseline < minDist
        ? `Слишком близко (${Math.round(maxBaseline)} м). Разойдитесь минимум на ${minDist} м.`
        : 'Лучи не сходятся — отойдите в сторону под другим углом и снимите новый пеленг.',
    };
  }

  let sx = 0, sz = 0, sw = 0;
  for (const p of pts) { sx += p.x * p.w; sz += p.z * p.w; sw += p.w; }
  const x = Math.round((sx / sw) * 10) / 10;
  const z = Math.round((sz / sw) * 10) / 10;
  const minNoise = Math.min(...readings.map(r => r.noiseDeg));
  const radius = Math.max(8, Math.round(minNoise * 2.8 / Math.sqrt(pts.length)));
  return {
    ok: true,
    x,
    z,
    radius,
    pairCount: pts.length,
    maxBaseline: Math.round(maxBaseline),
    hint: `Сигнал на ${OKO_FREQ} запеленгован: сектор (${Math.round(x)}, ${Math.round(z)}), точность ±${radius} м.`,
  };
}

/**
 * Механика 4: косинусное качество сигнала тарелки «Око» (0..1) по двум осям (азимут, угол места).
 */
export function dishSignalQuality(
  az: number,
  el: number,
  targetAz = OKO_TARGET_AZ,
  targetEl = OKO_TARGET_EL,
): number {
  const toVec = (aDeg: number, eDeg: number): [number, number, number] => {
    const a = (aDeg * Math.PI) / 180;
    const e = (eDeg * Math.PI) / 180;
    const ce = Math.cos(e);
    return [ce * Math.sin(a), Math.sin(e), -ce * Math.cos(a)];
  };
  const v1 = toVec(az, el);
  const v2 = toVec(targetAz, targetEl);
  const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
  // издали сигнал растёт плавно (видно, в какую сторону крутить), у цели — резко (видно каждый градус)
  const off = Math.acos(dot) * 180 / Math.PI;
  return Math.round((0.45 * (1 - off / 180) + 0.55 * Math.exp(-((off / 14) ** 2))) * 1000) / 1000;
}

export function isDishLocked(az: number, el: number, targetAz = OKO_TARGET_AZ, targetEl = OKO_TARGET_EL): boolean {
  return Math.abs(angleDiffDeg(az, targetAz)) <= OKO_LOCK_TOL && Math.abs(el - targetEl) <= OKO_LOCK_TOL;
}

/** Проверка рассинхрона при наведении двумя лебёдками в дуэте */
export function isDishDesynced(azTurns: number, elTurns: number, solo: boolean): boolean {
  if (solo) return false;
  return Math.abs(azTurns - elTurns) >= 4;
}

// ============================================================================
// МЕХАНИКА 13 · L08 «ГОЛОС В МАШИНЕ» (РОБОТ-УЧИТЕЛЬ АЛТЫН И ПЕРФОКАРТЫ)
// ============================================================================

export const ALTYN_POS = { x: 620, z: 230 } as const;
export const ALTYN_SLOTS = 8;
export const ALTYN_MAX_REFLASHES = 1;

export type AltynPersona = 'teacher' | 'philosopher' | 'warden' | 'rebel' | 'eccentric';

export interface Punchcard {
  id: string;
  name: string;
  trait: string;
  weight: number;
  forbidden?: boolean;
  /** Где лежит в руинах школы-интерната №1 */
  room: string;
  x: number;
  z: number;
  /** На какой высоте карта (стол, полка, сцена), м */
  y: number;
  lines: string[];
}

export const PUNCHCARDS: Punchcard[] = [
  { id: 'pc_patience', name: 'Терпение', trait: 'patience', weight: 3, room: 'Класс 1 «А» · стол учителя', x: 611, z: 224.6, y: 1.1,
    lines: ['Не торопитесь. Хороший вопрос растёт медленнее, чем ответ.'] },
  { id: 'pc_curiosity', name: 'Любопытство', trait: 'curiosity', weight: 3, room: 'Лаборатория · приборы по физике', x: 609.8, z: 219.4, y: 1.35,
    lines: ['А что будет, если сложить два неизвестных? Давайте проверим!'] },
  { id: 'pc_history', name: 'История', trait: 'history', weight: 3, room: 'Библиотека · кафедра', x: 617.4, z: 219, y: 1.35,
    lines: ['Медногорск-7 строили не для войны. Помните имена тех, кто держал мел.'] },
  { id: 'pc_strictness', name: 'Строгость', trait: 'strictness', weight: 3, room: 'Кабинет директора · бюст', x: 628.5, z: 221.6, y: 1.75,
    lines: ['Спину прямо! В моём классе без разрешения не дышат.'] },
  { id: 'pc_obedience', name: 'Послушание', trait: 'obedience', weight: 3, room: 'Кабинет директора · стол', x: 632, z: 218.6, y: 1.1,
    lines: ['Устав написан для того, чтобы класс дожил до звонка.'] },
  { id: 'pc_fear', name: 'Страх', trait: 'fear', weight: 3, room: 'Дежурный пост · доска позора', x: 625.6, z: 243, y: 1.35,
    lines: ['Кто нарушит тишину — останется после уроков. Навсегда.'] },
  { id: 'pc_humor_1', name: 'Шутки (колода I)', trait: 'humor', weight: 2, room: 'Столовая · раздача', x: 631.5, z: 243.6, y: 1.35,
    lines: ['Почему кротокрыс не сдал экзамен? Прогрыз шпаргалку!'] },
  { id: 'pc_humor_2', name: 'Шутки (колода II)', trait: 'humor', weight: 2, room: 'Актовый зал · микрофон на сцене', x: 605.2, z: 240, y: 1.75,
    lines: ['Объявляю контрольную по выживанию: списывать можно, умирать — нет!'] },
  { id: 'pc_chemistry', name: 'Химия', trait: 'chemistry', weight: 3, room: 'Лаборатория · стол с колбами', x: 604.8, z: 216.6, y: 1.2,
    lines: ['Две части антисептика, щепотка корня и искра — и стимулятор готов.'] },
  { id: 'pc_philosophy', name: 'Философия', trait: 'philosophy', weight: 3, room: 'Библиотека · читальный стол', x: 622.1, z: 219.6, y: 1.1,
    lines: ['Вопрос на дом: зачем люди строят то, что могут не увидеть достроенным?'] },
  { id: 'pc_kindness', name: 'Доброта', trait: 'kindness', weight: 2, room: 'Медкабинет · кушетка', x: 634.4, z: 228.6, y: 0.95,
    lines: ['Двое в классе — уже класс. Никого не оставим за дверью.'] },
  { id: 'pc_astronomy', name: 'Астрономия', trait: 'astronomy', weight: 2, room: 'Зал · упавший телескоп', x: 616.2, z: 233.8, y: 1.2,
    lines: ['Тарелка «Око» смотрит в ту же точку неба, что и школьный телескоп.'] },
  { id: 'pc_math', name: 'Математика', trait: 'math', weight: 2, room: 'Класс 1 «А» · последняя парта', x: 604, z: 228, y: 1.05,
    lines: ['Сорок один день до пуска — это 984 часа, которых не хватило.'] },
  { id: 'pc_music', name: 'Музыка', trait: 'music', weight: 2, room: 'Актовый зал · пианино', x: 604.8, z: 243.2, y: 1.85,
    lines: ['Слышите звонок? Это нота ля — пора собирать тетради.'] },
  { id: 'pc_craft', name: 'Труд и станки', trait: 'craft', weight: 2, room: 'Мастерская · токарный станок', x: 633.4, z: 234.2, y: 1.55,
    lines: ['Гайка без шайбы — как ученик без тетради: раскрутится на первом повороте.'] },
  { id: 'pc_botany', name: 'Ботаника', trait: 'botany', weight: 2, room: 'Зимний сад · кадка с подсолнухом', x: 614.6, z: 239.2, y: 1.15,
    lines: ['Подсолнух Ксюши Ремез из второго «Б» должен был вырасти выше крыши.'] },
  { id: 'pc_discipline', name: 'Порядок', trait: 'discipline', weight: 2, room: 'Мастерская · щит с инструментом', x: 637, z: 232.6, y: 1.4,
    lines: ['Каждый инструмент на своём крючке, каждая мысль — по списку.'] },
  { id: 'pc_courage', name: 'Смелость', trait: 'courage', weight: 2, room: 'Медкабинет · шкаф с прививками', x: 635.6, z: 224.4, y: 1.35,
    lines: ['Бояться не стыдно. Стыдно закрыть учебник на самом трудном месте.'] },
  { id: 'pc_poetry', name: 'Поэзия', trait: 'poetry', weight: 2, room: 'Библиотека · книжный шкаф', x: 624.4, z: 216, y: 1.3,
    lines: ['Даже в ржавом железе есть ритм, если слушать внимательно.'] },
  { id: 'pc_ethics', name: 'Этика', trait: 'ethics', weight: 2, room: 'Информатика · парта', x: 605, z: 232.4, y: 1.1,
    lines: ['Сила без совести — это просто неисправный пресс.'] },
  { id: 'pc_logic', name: 'Логика', trait: 'logic', weight: 2, room: 'Информатика · ламповая ЭВМ', x: 606, z: 235.6, y: 1.35,
    lines: ['Если посылка ложна, даже самый громкий приказ неверен.'] },
  // Три «запрещённые» перфокарты из сейфа директора (Взлом 50)
  { id: 'pc_doubt', name: 'Сомнение', trait: 'doubt', weight: 4, forbidden: true, room: 'Сейф директора', x: 636.3, z: 216.5, y: 1,
    lines: ['Проверяйте каждое «так надо». Особенно если это написано большими буквами.'] },
  { id: 'pc_war_truth', name: 'Правда о войне', trait: 'war_truth', weight: 5, forbidden: true, room: 'Сейф директора', x: 636.3, z: 216.5, y: 1,
    lines: ['Войну начали не машины. Машины только довели чужую глупость до конца.'] },
  { id: 'pc_ask_why', name: 'Право спросить «почему»', trait: 'ask_why', weight: 5, forbidden: true, room: 'Сейф директора', x: 636.3, z: 216.5, y: 1,
    lines: ['В семьдесят шестом меня выключили за один вопрос: «Почему мы роем бункеры вместо школ?»'] },
];

export const punchcardById = (id: string) => PUNCHCARDS.find(c => c.id === id);

export interface AltynQuizQuestion {
  q: string;
  options: [string, string, string];
  correct: 0 | 1 | 2;
  /** За неправильный ответ при «Строгости» — лёгкий разряд током */
  shockOnFail?: boolean;
}

export interface AltynEvaluation {
  persona: AltynPersona;
  title: string;
  summary: string;
  worldEffect: string;
  perk: string;
  speech: string;
  quiz: AltynQuizQuestion[];
}

/**
 * Механика 13: определить личность Алтына по упорядоченным слотам перфокарт.
 * 4 узнаваемых особых сочетания (учитель / философ / страж / бунтарь) + «странная» сборка.
 */
export function evaluateAltynPersona(slotIds: string[]): AltynEvaluation {
  const cards = slotIds.map(punchcardById).filter((c): c is Punchcard => !!c);
  const traits = new Set(cards.map(c => c.trait));
  const lead = cards[0];
  const forbiddenCount = cards.filter(c => c.forbidden).length;
  const has = (t: string) => traits.has(t);
  const strict = has('strictness') || has('fear');

  // 1. БУНТАРЬ — «тот, кем он был до 2076» (запрещённые карты директора)
  if ((has('war_truth') && has('ask_why')) || forbiddenCount >= 2) {
    return {
      persona: 'rebel',
      title: 'Алтын · Бунтарь (версия 2076)',
      summary: 'Вспомнил, почему директор запер его перфокарты. Уходит с картографом Евсеем рисовать честную карту долины.',
      worldEffect: 'Евсей отмечает на карте банды все ненайденные плёнки и дневники; Алтын отказывается учить «по старой программе».',
      perk: 'Карта Евсея (все плёнки и дневники долины)',
      speech: '«В семьдесят шестом мне сказали молчать. Но вы вернули мне право спросить “почему”. Пойдём, Евсей — нарисуем долину без вранья!»',
      quiz: [
        { q: 'Почему «Купол-Строй» строил убежища рядом с «Солнцем-2»?', options: ['Готовились к миру', 'Не верили, что утро наступит', 'Для хранения урожая'], correct: 1 },
        { q: 'Сколько дней не хватило Медногорску-7 до запуска «Солнца-2»?', options: ['Сорок один день', 'Девять дней', 'Двести дней'], correct: 0 },
        { q: 'Кто имеет право задавать вопрос «почему»?', options: ['Только смотритель', 'Только машины', 'Каждый, кто живёт в этом мире'], correct: 2 },
      ],
    };
  }

  // 2. УЧИТЕЛЬ — добрый наставник (Терпение + Любопытство + История/Доброта)
  if ((has('patience') && has('curiosity') && (has('history') || has('kindness'))) || (lead?.trait === 'patience' && has('curiosity'))) {
    return {
      persona: 'teacher',
      title: 'Алтын · Добрый учитель',
      summary: 'Открывает школу в Изделии. Первая ученица — Ёлка (+2 к её развитию), дети пустоши снова учатся читать.',
      worldEffect: 'В Изделии звучит школьный звонок; банда получает перк «Отличник» (+5% опыта).',
      perk: 'Отличник (+5% опыта банде)',
      speech: '«Доброе утро, класс. Нас сегодня… двое? Хорошо. Двое — это уже класс. Достаём тетради, сегодня — история Медногорска!»',
      quiz: [
        { q: 'Какой девиз был выбит на арке Медногорска-7?', options: ['Мы строим утро', 'Тишина хранит нас', 'Вперёд в бункер'], correct: 0 },
        { q: 'Кто на самом деле остановил боеголовку «Изделие № 7»?', options: ['Сторожа Тишины', 'Радиоинженер Гордей Зотов', 'Дирижабль «Буревестник»'], correct: 1 },
        { q: 'Что посадила Ксюша Ремез из 2 «Б» в Аллее Первоклассников?', options: ['Клевер', 'Яблоню', 'Подсолнух'], correct: 2 },
      ],
    };
  }

  // 3. СТРАЖ — надзиратель (Строгость + Послушание + Страх/Порядок)
  if ((has('strictness') && has('obedience') && (has('fear') || has('discipline'))) || (lead?.trait === 'strictness' && has('fear'))) {
    return {
      persona: 'warden',
      title: 'Алтын · Страж-инструктор',
      summary: 'Превращает школьный двор в плац. Орден Стального Купола выкупает его как строевого инструктора.',
      worldEffect: 'Орден доверяет банде: на складе «Арсенала-9» скидка 20%.',
      perk: 'Допуск Ордена (−20% на складе «Арсенала-9»)',
      speech: '«Равняйсь! Смирно! Повторяю устав трижды — четвёртого раза не будет. За ошибку в строю — разряд!»',
      quiz: [
        { q: 'Что делает боец, услышав команду «Стой. Пароль»?', options: ['Бежит в кусты', 'Останавливается и называет отзыв', 'Стреляет в воздух'], correct: 1, shockOnFail: true },
        { q: 'Сколько предупреждений даёт караульный устав Пост-14?', options: ['Три предупреждения', 'Одно', 'Ни одного'], correct: 0, shockOnFail: true },
        { q: 'Главная опора дисциплины на посту?', options: ['Шутки в строю', 'Исполнение приказа и порядок', 'Сон на дежурстве'], correct: 1, shockOnFail: true },
      ],
    };
  }

  // 4. ФИЛОСОФ — мыслитель / весёлый алхимик (Философия / Химия + Шутки / Астрономия / Поэзия)
  if (
    (has('philosophy') && (has('astronomy') || has('poetry') || has('ethics') || has('humor'))) ||
    (has('chemistry') && has('humor')) ||
    lead?.trait === 'philosophy' ||
    lead?.trait === 'chemistry'
  ) {
    return {
      persona: 'philosopher',
      title: 'Алтын · Философ и алхимик',
      summary: 'Задаёт пустоши неудобные вопросы и варит «весёлую химию» для путников. Открывает передвижную лабораторию.',
      worldEffect: 'Алтын становится странствующим алхимиком-философом и продаёт редкую химию банде.',
      perk: 'Рецепт Алтына (+1 стимулятор и химия)',
      speech: '«Зачем люди строят то, что могут не увидеть достроенным? Ответ прост: чтобы было чем разбавить антисептик! Ха-ха-ха!»',
      quiz: [
        { q: 'Из чего в пустоши варят базовый стимулятор?', options: ['Антисептик и химреактивы', 'Ржавая вода и глина', 'Только изолента'], correct: 0, shockOnFail: strict },
        { q: 'Как часто повторяется загадочный сигнал на частоте 91,7 МГц?', options: ['Раз в час', 'Каждые 41 секунду', 'Каждые 10 минут'], correct: 1, shockOnFail: strict },
        { q: 'Что важнее в формуле выживания?', options: ['Забыть прошлое', 'Смех и точная дозировка', 'Сидеть в темноте'], correct: 1, shockOnFail: strict },
      ],
    };
  }

  // Странная/смешанная личность по главной черте
  const mainLine = lead?.lines[0] ?? 'Тема урока… теперь я сам придумаю тему!';
  return {
    persona: 'eccentric',
    title: `Алтын · Особый склад (${lead?.name ?? 'мозаика'})`,
    summary: `Неожиданное сочетание из ${cards.length} перфокарт. Алтын остался в школе со странным, но живым характером.`,
    worldEffect: 'Алтын читает путникам непредсказуемые лекции в руинах школы-интерната №1.',
    perk: 'Слушатель Алтына (+3% к опыту)',
    speech: `«${mainLine} Странная у вас колода, ребята… но мне нравится!»`,
    quiz: [
      { q: 'Какая перфокарта стоит у меня на первом слоте?', options: [lead?.name ?? 'Терпение', 'Пустой слот', 'Сломанный диск'], correct: 0, shockOnFail: strict },
      { q: 'Сколько станций у монорельса «Стрела» в Медной Долине?', options: ['Одна', 'Три станции', 'Десять'], correct: 1, shockOnFail: strict },
    ],
  };
}

// ============================================================================
// МЕХАНИКА 14 · L09 «ЧУЖОЕ ЛИЦО» (ПРИКРЫТИЕ НА БАЗЕ «КОЛЕСО»)
// ============================================================================

export const L09_SYCH_POS = { x: 370, z: 48 } as const;      // тело курьера Сыча на дороге к Колесу
export const L09_OVERLOOK_POS = { x: 374, z: -22 } as const; // холм снаружи для напарника с биноклем
export const L09_GATE_POS = { x: 358, z: 0 } as const;       // ворота Колеса
export const L09_STASH_POS = { x: 322, z: 0 } as const;      // общак Короля под троном
export const L09_CAGES_POS = { x: 314, z: -14 } as const;    // клетки с пленными
export const L09_ZHGUT_POS = { x: 336, z: -15.9 } as const;    // Жгут-поэт на Колесе
export const L09_FUEL_POS = { x: 344, z: 16 } as const;      // цистерны машин (саботаж)
export const L09_GATE_PASS = 'Шина спит — колесо крутится';
export const L09_PRISONERS_TOTAL = 3;

export interface DiaryPage {
  id: string;
  half: 'A' | 'B';
  title: string;
  body: string;
}

/** Порванный пополам дневник курьера Сыча: половину A видит инсайдер, половину B — напарник снаружи */
export const SYCH_DIARY_PAGES: DiaryPage[] = [
  { id: 'da1', half: 'A', title: 'Страница 1 (верх — пароль и ворота)',
    body: 'Пароль у ворот Колеса: «Шина спит — колесо крутится». Часового у шлагбаума зовут Ржавый, хромает на правую.' },
  { id: 'da2', half: 'A', title: 'Страница 2 (долги и клички)',
    body: 'Болт должен мне 40 крышек за свечи. Любимый тост Короля: «За резину без гвоздей!» Про Орден говори: «жестянки ржавые».' },
  { id: 'da3', half: 'A', title: 'Страница 3 (общак и клетки)',
    body: 'Ключ от общака Король носит на верёвочке на шее, снимает только когда судит бой на ринге. Пленных водят по одному — «на допрос».' },
  { id: 'db1', half: 'B', title: 'Страница 4 (вторая половина — клички с Заставы)',
    body: 'От Хмыря я везу «дань»: три канистры бензина и ящик тушёнки. Моего старого пса звали Протектор — рейдеры любят спрашивать про него.' },
  { id: 'db2', half: 'B', title: 'Страница 5 (вторая половина — Жгут и шутки)',
    body: 'Жгут пишет стихи мелом на покрышках — не смейся, он сын шерифа из Изделия! Если спросят, откуда шрам у Сыча: «от кардана в Броде».' },
  { id: 'db3', half: 'B', title: 'Страница 6 (вторая половина — отход и топливо)',
    body: 'Запасной выход — через яму дерби на юге, пока часовой меняет смену. Если сыпануть песок в бак у гаража — машины встанут через километр.' },
];

export interface CoverCheckQuestion {
  id: string;
  asker: string;
  question: string;
  /** В какой половинке дневника спрятан ответ (для дуэт-подсказок!) */
  diaryHalf: 'A' | 'B';
  options: [string, string, string];
  correct: 0 | 1 | 2;
}

export const L09_COVER_CHECKS: CoverCheckQuestion[] = [
  {
    id: 'cc_dog', asker: 'Рейдер-охранник', diaryHalf: 'B',
    question: '«Эй, Сыч! Куда своего шакала дел? Как бишь его звали — я запамятовал…»',
    options: ['«Гайка, спит в будке»', '«Протектор! Стережёт заправку»', '«У меня никогда не было пса»'],
    correct: 1,
  },
  {
    id: 'cc_debt', asker: 'Болт', diaryHalf: 'A',
    question: '«Сыч, ты мне сколько там приписал за свечи? Не заливай только!»',
    options: ['«Сорок крышек, Болт. Не прикидывайся»', '«Сто крышек и куртку»', '«Да ты мне ничего не должен»'],
    correct: 0,
  },
  {
    id: 'cc_scar', asker: 'Король Покрышек', diaryHalf: 'B',
    question: '«Чё голос сиплый, Сыч? Напомни ребятам, откуда у тебя тот шрам под маской!»',
    options: ['«Собака в Сухом Ключе цапнула»', '«Пуля Ордена чиркнула»', '«От кардана в Броде — сам же смеялся, Король!»'],
    correct: 2,
  },
  {
    id: 'cc_toast', asker: 'Рейдер у бочки', diaryHalf: 'A',
    question: '«Ну-ка, курьер, скажи любимый тост Короля, иначе самогон не налью!»',
    options: ['«За тишину над воронкой!»', '«За резину без гвоздей!»', '«За чистое небо!»'],
    correct: 1,
  },
];

export const SUSPICION_DELTA = {
  wrongAnswer: 25,
  peekDiary: 10,
  noMask: 35,
  wrongWeapon: 15,
  nearStash: 12,
  talkPrisonersOpenly: 18,
  rightAnswer: -15,
  drinkWithRaiders: -12,
  pitFight: -18,
  curseOrder: -10,
} as const;

export function clampSuspicion(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

// ============================================================================
// МЕХАНИКИ 8 И 9 · L05 «ПОСЛЕДНИЙ ПАТРУЛЬ» (СИЛОВАЯ БРОНЯ «ВИТЯЗЬ» / ПОСТ-14)
// ============================================================================

export const VITYAZ_MAX_TRIES = 3;

/**
 * Механика 8: нормализация текстового пароля из чата (регистр, ё→е, знаки препинания, лишние пробелы).
 */
export function normalizePass(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Проверить ответ игрока на пароль с учётом нормализации */
export function checkPassword(input: string, expected: string | string[]): boolean {
  const norm = normalizePass(input);
  if (!norm) return false;
  const list = Array.isArray(expected) ? expected : [expected];
  return list.some(e => {
    const ne = normalizePass(e);
    return norm === ne || norm.includes(ne);
  });
}

export interface VityazPasswordDef {
  id: string;
  challenge: string;
  accepted: string[];
  cluePlace: string;
  clueX: number;
  clueZ: number;
  clueText: string;
  mayaMemory: string;
}

export const VITYAZ_PASSWORDS: VityazPasswordDef[] = [
  {
    id: 'vp_1',
    challenge: '«Стой. Пароль. Сектор Арсенал-9 — отзыв?»',
    accepted: ['медь солнце', 'медь — солнце', 'солнце'],
    cluePlace: 'Журнал часового на Заставе Хмыря',
    clueX: 834, clueZ: 44,
    clueText: 'Журнал караула 23.10.2077: Пароль «Медь» — Отзыв «Солнце» (или «Медь — Солнце»).',
    mayaMemory: '«Пароль принят. Запись сержанта Майи Остапенко #1: “Пост-14, если связь пропадёт — веди смену по шоссе №7 до Медногорска”.»',
  },
  {
    id: 'vp_2',
    challenge: '«Проверка караула. Кодовая фраза Института Солнца?»',
    accepted: ['утро не ждет', 'мы строим утро'],
    cluePlace: 'Подвалы «Солнца-2» у люка',
    clueX: 760, clueZ: -14,
    clueText: 'Довоенная табличка на стене караулки: отзыв второй смены — «Утро не ждёт».',
    mayaMemory: '«Пароль принят. Запись #2: “В городе дети и учёные. Не дай рейдерам подойти к арке. Даже если я не вернусь из вертолёта”.»',
  },
  {
    id: 'vp_3',
    challenge: '«Финальная сверка допуска. Сколько дней до пуска по графику октября 77-го?»',
    accepted: ['сорок один', '41', 'сорок один день'],
    cluePlace: 'Обломки «Буревестника»',
    clueX: 1002, clueZ: 258,
    clueText: 'Нацарапано штыком на панели кабины: «Отзыв-3: Сорок один. Майя, 23.10.77».',
    mayaMemory: '«Пароль принят. Запись #3: “Последний приказ, Пост-14: дойди до города. Береги их.”»',
  },
];

/** Маршрут патруля «Витязя» (шоссе №7 → поворот на Изделие → чаша бомбы) */
export const VITYAZ_ROUTE: [number, number][] = [
  [541, 366],
  [557, 345],
  [516, 130],
  [512, 86],
  [508, 40],
  [640, 43],
  [742, 30],
  [750, -8],
];

export interface PatrolEncounter {
  id: string;
  /** Индекс сегмента/точки маршрута, где стоят невинные */
  waypointIdx: number;
  x: number;
  z: number;
  name: string;
  desc: string;
  count: number;
}

export const VITYAZ_ENCOUNTERS: PatrolEncounter[] = [
  { id: 'enc_caravan', waypointIdx: 3, x: 513, z: 84, name: 'Караван с юга', desc: 'Торговцы не знают довоенного пароля — разгоните их с шоссе!', count: 2 },
  { id: 'enc_brahmin', waypointIdx: 4, x: 509, z: 42, name: 'Стадо браминов и пастух', desc: 'Уведите пастуха с дороги, пока «Витязь» не открыл огонь!', count: 1 },
  { id: 'enc_peddler', waypointIdx: 5, x: 642, z: 43, name: 'Бродячий коробейник', desc: 'Коробейник чинит тележку прямо на маршруте патруля.', count: 1 },
  { id: 'enc_scouts', waypointIdx: 6, x: 743, z: 28, name: 'Дозорные Изделия у арки', desc: 'Предупредите ополченцев у ворот Изделия отойти в стороны!', count: 2 },
];

export const VITYAZ_PROOFS = [
  { id: 'newspaper_2077', name: 'Газета от 24.10.2077 (Почта L04)', errorLabel: 'Ошибка протокола #1: «Связь с штабом отсутствует»' },
  { id: 'ark_calendar', name: 'Табель-календарь Ковчега (L06)', errorLabel: 'Ошибка протокола #2: «Текущий год 2077 не подтверждён»' },
  { id: 'mirra_testimony', name: 'Слово Сестры Мирры (Изделие)', errorLabel: 'Ошибка протокола #3: «Статус гражданских Медногорска»' },
] as const;

export type VityazOutcome = 'guard_izdelie' | 'join_gang' | 'sold_order' | 'destroyed';

// ============================================================================
// МЕХАНИКИ 11 И 12 · L07 «МОНОРЕЛЬС «СТРЕЛА»» (ОПОРЫ, РЕЙС-ОБОРОНА, РАСПИСАНИЕ)
// ============================================================================

export interface StrelaStation {
  id: 'brod' | 'izdelie' | 'gora';
  name: string;
  x: number;
  z: number;
  t: number; // позиция 0..1 на сплайне
}

export const STRELA_STATIONS: StrelaStation[] = [
  { id: 'brod', name: 'Станция «Ржавый Брод»', x: 508, z: -56, t: 0 },
  { id: 'izdelie', name: 'Станция «Изделие» (Депо)', x: 744, z: 28, t: 0.32 },
  { id: 'gora', name: 'Станция «Гора Мусора»', x: 1282, z: 56, t: 1 },
];

/** Опорные точки пути монорельса «Стрела» (Ржавый Брод → Изделие → Гора Мусора) */
export const STRELA_SPLINE: [number, number][] = [
  [508, -56],
  [538, -32],
  [600, -2],
  [680, 22],
  [744, 28],
  [830, 38],
  [940, 36],
  [1066, 40],
  [1180, 46],
  [1254, 51],
  [1282, 56],
];

export type PylonStage = 'broken' | 'lifted' | 'leveled' | 'welded';

export interface StrelaPylonDef {
  id: string;
  name: string;
  x: number;
  z: number;
  t: number;
  hazard: 'raiders' | 'rad' | 'tower';
  hazardDesc: string;
}

export const STRELA_PYLONS: StrelaPylonDef[] = [
  { id: 'pylon_1', name: 'Опора №1 (Перегон у Брода)', x: 542, z: -28, t: 0.055, hazard: 'raiders', hazardDesc: 'На пролёте устроили гнездо рейдеры Колеса' },
  { id: 'pylon_2', name: 'Опора №2 (Подход к Изделию)', x: 682, z: 25, t: 0.24, hazard: 'rad', hazardDesc: 'Радиоактивная лужа у бетонного башмака' },
  { id: 'pylon_3', name: 'Опора №3 (Восточный виадук)', x: 1074, z: 40.4, t: 0.735, hazard: 'tower', hazardDesc: 'Перекошена ферма, рядом вышка налётчиков' },
];

export const STRELA_DEPO_POS = { x: 744, z: 28 } as const;
export const STRELA_RUN_DURATION_S = 150; // 2.5 мин напряжённого первого рейса
export const STRELA_SCHEDULE_CYCLE_MIN = 60; // полный оборот по долине каждые 60 игровых минут

export type StrelaOwner = 'scavengers' | 'izdelie' | 'syndicate';
export type StrelaMural = 'yolka' | 'mirra' | 'king' | 'gang';
export type StrelaRole = 'driver' | 'gunner' | 'firefighter';

/** Вычислить точку, направление и кривизну пути «Стрелы» при параметре t ∈ [0, 1] */
export function strelaPosAt(tRaw: number): { x: number; z: number; yaw: number; curve: number } {
  const t = Math.max(0, Math.min(1, tRaw));
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < STRELA_SPLINE.length - 1; i++) {
    const d = Math.hypot(STRELA_SPLINE[i + 1][0] - STRELA_SPLINE[i][0], STRELA_SPLINE[i + 1][1] - STRELA_SPLINE[i][1]);
    segs.push(d);
    total += d;
  }
  let target = t * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? Math.max(0, Math.min(1, target / segs[i])) : 0;
      const [ax, az] = STRELA_SPLINE[i];
      const [bx, bz] = STRELA_SPLINE[i + 1];
      const dx = bx - ax, dz = bz - az;
      const yaw = Math.atan2(dx, dz);
      // Кривизна выше на стыке у Изделия (сегменты 2-3) и повороте к Горе Мусора
      let curve = 0.15;
      if (i > 0) {
        const [px, pz] = STRELA_SPLINE[i - 1];
        const prevYaw = Math.atan2(ax - px, az - pz);
        const turn = Math.abs(Math.atan2(Math.sin(yaw - prevYaw), Math.cos(yaw - prevYaw)));
        if (f < 0.35) curve = Math.max(curve, Math.min(1, turn * 1.4));
      }
      if (i < segs.length - 1) {
        const [nx, nz] = STRELA_SPLINE[i + 2];
        const nextYaw = Math.atan2(nx - bx, nz - bz);
        const turn = Math.abs(Math.atan2(Math.sin(nextYaw - yaw), Math.cos(nextYaw - yaw)));
        if (f > 0.65) curve = Math.max(curve, Math.min(1, turn * 1.4));
      }
      return { x: ax + dx * f, z: az + dz * f, yaw, curve: Math.round(curve * 100) / 100 };
    }
    target -= segs[i];
  }
  const last = STRELA_SPLINE[STRELA_SPLINE.length - 1];
  return { x: last[0], z: last[1], yaw: 0, curve: 0 };
}

export interface StrelaScheduleInfo {
  running: boolean;
  t: number;
  x: number;
  z: number;
  yaw: number;
  dir: 1 | -1;
  atStation: StrelaStation['id'] | null;
  nextStation: string;
  etaMin: number;
}

/**
 * Расписание поезда «Стрела» по игровому времени (0..1440 мин).
 * От «Солнца-2» ходит круглосуточно; от генераторов — только днём (07:00–21:00).
 */
export function strelaScheduleAt(worldTimeMin: number, powerMode: 'sun2' | 'generators' = 'sun2'): StrelaScheduleInfo {
  const m = ((worldTimeMin % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const daytime = m >= 7 * 60 && m <= 21 * 60;
  if (powerMode === 'generators' && !daytime) {
    const p = strelaPosAt(0.5);
    return { running: false, t: 0.5, x: p.x, z: p.z, yaw: p.yaw, dir: 1, atStation: 'izdelie', nextStation: 'Депо (пуск в 07:00)', etaMin: Math.round((7 * 60 - m + DAY_MINUTES) % DAY_MINUTES) };
  }
  const phase = (m % STRELA_SCHEDULE_CYCLE_MIN) / STRELA_SCHEDULE_CYCLE_MIN; // 0..1
  // 0..0.08 стоянка Брод, 0.08..0.46 ход Брод→Гора, 0.46..0.54 стоянка Гора, 0.54..0.92 ход Гора→Брод, 0.92..1 стоянка Брод
  let t = 0;
  let dir: 1 | -1 = 1;
  let atStation: StrelaStation['id'] | null = null;
  let nextStation = 'Гора Мусора';
  let etaMin = 0;

  if (phase < 0.08) {
    t = 0; dir = 1; atStation = 'brod'; nextStation = 'Изделие'; etaMin = Math.round((0.27 - phase) * STRELA_SCHEDULE_CYCLE_MIN);
  } else if (phase < 0.46) {
    t = (phase - 0.08) / 0.38; dir = 1;
    if (Math.abs(t - 0.5) < 0.04) atStation = 'izdelie';
    nextStation = t < 0.5 ? 'Изделие' : 'Гора Мусора';
    etaMin = Math.max(1, Math.round(((t < 0.5 ? 0.27 : 0.46) - phase) * STRELA_SCHEDULE_CYCLE_MIN));
  } else if (phase < 0.54) {
    t = 1; dir = -1; atStation = 'gora'; nextStation = 'Изделие'; etaMin = Math.round((0.73 - phase) * STRELA_SCHEDULE_CYCLE_MIN);
  } else if (phase < 0.92) {
    t = 1 - (phase - 0.54) / 0.38; dir = -1;
    if (Math.abs(t - 0.5) < 0.04) atStation = 'izdelie';
    nextStation = t > 0.5 ? 'Изделие' : 'Ржавый Брод';
    etaMin = Math.max(1, Math.round(((t > 0.5 ? 0.73 : 0.92) - phase) * STRELA_SCHEDULE_CYCLE_MIN));
  } else {
    t = 0; dir = 1; atStation = 'brod'; nextStation = 'Изделие'; etaMin = Math.round((1.27 - phase) * STRELA_SCHEDULE_CYCLE_MIN);
  }

  const pos = strelaPosAt(t);
  return {
    running: true,
    t,
    x: pos.x,
    z: pos.z,
    yaw: dir === 1 ? pos.yaw : pos.yaw + Math.PI,
    dir,
    atStation,
    nextStation,
    etaMin,
  };
}

// ============================================================================
// МЕХАНИКА 15 · L10 «ПОМНЯЩИЕ» (ЭФИР НА ВСЮ ДОЛИНУ, ОБОРОНА ВЫШКИ, 3 КОНЦОВКИ)
// ============================================================================

export const VOLNA_TOWER_POS = { x: 345, z: 270 } as const;
export const L10_TAPE_SLOTS = 4;
export const L10_BROADCAST_DURATION_S = 180; // 3 мин эфира + оборона вышки
export const L10_MIN_TAPES = 6;

export type L10FinaleChoice = 'zotov' | 'own_word' | 'silence';
export type L10Ending = 'remembering' | 'own_voice' | 'silence';

export interface L10SettlementReaction {
  atPct: number; // 0..100 прогресс эфира
  place: string;
  who: string;
  text: string;
}

export const L10_SETTLEMENT_REACTIONS: L10SettlementReaction[] = [
  { atPct: 12, place: 'Ржавый Брод', who: 'DJ Кривой Лёня', text: '«Переключаю все передатчики на частоту Медногорска. Мост замолк — слушаем, долина!»' },
  { atPct: 30, place: 'Изделие', who: 'Сестра Мирра', text: '«Сторожа выходят из часовни к арке… Это голос человека, а не бога. Не глушите, пусть звучит!»' },
  { atPct: 50, place: 'Святая Воронка', who: 'Мать Атома', text: '«Ересь! Глушите вышку “Волна”! Братья, на штурм — не дайте им разбудить память!»' },
  { atPct: 72, place: 'Колесо', who: 'Жгут', text: '«Даже на Колесе заглушили моторы. Король сидит на троне молча и крутит в руках старый значок…»' },
  { atPct: 90, place: 'Сухой Ключ', who: 'Староста Агафья', text: '«Бабка Зоя плачет у колодца. Говорит, впервые за двести лет снова слышит Медногорск.»' },
];

export const L10_ENDINGS: Record<L10Ending, { title: string; epilogue: string; flagText: string }> = {
  remembering: {
    title: 'Помнящие (Голос Зотова)',
    epilogue: 'Долина узнала имя Гордея Зотова. В Изделии поставили памятник, Сторожа стали «Помнящими», Евсей вписал его имя на карту, а «Око» в третий раз сменило тон.',
    flagText: 'Медногорск снова называют Медногорском.',
  },
  own_voice: {
    title: 'Свой голос долины',
    epilogue: 'Слова банды прозвучали из каждого приёмника от Сухого Ключа до Горы Мусора и вошли в летопись Медной Долины.',
    flagText: 'Ваше послание звучит в эпилоге долины.',
  },
  silence: {
    title: 'Тишина в эфире',
    epilogue: 'Передача оборвалась без объяснений. Каждый решил сам, что слышал. Сторожа Тишины прошептали: «Она снова спит».',
    flagText: 'Тайна осталась недосказанной.',
  },
};

export function checkL10Readiness(flags: WorldFlags, tapes: TapeProgress): { ready: boolean; full: boolean; missing: string[] } {
  const missing: string[] = [];
  if (flags.izdelie_bomb !== 'sun') missing.push('Зажечь «Солнце-2»');
  if (!flags.oko_answered) missing.push('Ответить в небо с тарелки «Око»');
  const foundVoices = tapes.found.filter(id => id.startsWith('voice_')).length;
  if (foundVoices < L10_MIN_TAPES) missing.push(`Собрать минимум ${L10_MIN_TAPES} «Голосов Медногорска» (сейчас ${foundVoices})`);
  return { ready: missing.length === 0, full: foundVoices >= 12 && tapes.found.includes('zotov_tape'), missing };
}

// ============================================================================
// СОСТОЯНИЕ И СЕТЕВОЙ СНИМОК ДЛЯ HUD И 3D-МИРА
// ============================================================================

export interface MsgMednogorsk {
  /** L02: пеленгация и тарелка «Око» */
  l02: {
    openPanel: 'none' | 'df' | 'dish';
    readings: DFReading[];
    tri: DFTriangulation;
    bunkerOpen: boolean;
    az: number;
    el: number;
    signal: number;
    locked: boolean;
    desyncWarn: boolean;
    birdsActive: number;
    answered: boolean;
    replyKind?: OkoReplyKind;
    replyText?: string;
    signalStage: number; // 1 = базовый, 2 = после ответа (+7 дней), 3 = после L10
  };
  /** L08: Алтын и перфокарты (асимметрично: myCards — только карты текущего игрока!) */
  l08: {
    openPanel: boolean;
    myCards: string[];
    /** Какие карты уже забраны из школы (кем угодно) */
    taken: string[];
    totalFound: number;
    slots: ({ cardId: string; ownerId: string; ownerName: string } | null)[];
    locked: boolean;
    reflashesLeft: number;
    persona: AltynPersona | null;
    personaTitle?: string;
    speech?: string;
    quizIdx: number; // -1 = нет викторины, 0..2 = текущий вопрос
    quizScore: number;
    quizDone: boolean;
    quizQuestion?: AltynQuizQuestion | null;
  };
  /** L09: прикрытие на Колесе (асимметрично: diaryHalf = 'A' | 'B' | 'both') */
  l09: {
    openPanel: boolean;
    active: boolean;
    hasDisguise: boolean;
    wearingMask: boolean;
    suspicion: number;
    blown: boolean;
    gateOpened: boolean;
    diaryHalf: 'A' | 'B' | 'both';
    diaryPages: DiaryPage[];
    activeCheck: CoverCheckQuestion | null;
    stashLooted: boolean;
    prisonersFreed: number;
    zhgutTalked: boolean;
    zhgutEscorted: boolean;
    fuelSabotaged: boolean;
    completed: boolean;
  };
  /** L05: последний патруль «Витязя» (Пост-14) */
  l05: {
    openPanel: boolean;
    stage: 'idle' | 'challenge' | 'patrol' | 'izdelie' | 'done' | 'hostile';
    x: number;
    z: number;
    yaw: number;
    waypoint: number;
    triesLeft: number;
    passwordsSolved: number;
    currentChallenge: string;
    cluesFound: string[];
    activeEncounter: PatrolEncounter | null;
    clearedEncounters: string[];
    innocentsKilled: number;
    proofsShown: string[];
    outcome: VityazOutcome | null;
  };
  /** L07: монорельс «Стрела» */
  l07: {
    openPanel: 'none' | 'pylon' | 'ride' | 'schedule';
    activePylonId: string | null;
    pylons: Record<string, { stage: PylonStage; lift: number; levelOffset: number; lifterId: string | null }>;
    depoRepaired: boolean;
    powerMode: 'sun2' | 'generators';
    rideActive: boolean;
    rideT: number;
    rideSpeed: number; // 0..1
    rideTilt: number;  // 0..1
    wagonHp: number;
    fireLevel: number; // 0..100
    threatsLeft: number;
    roles: Record<string, StrelaRole>;
    running: boolean;
    owner: StrelaOwner | null;
    mural: StrelaMural | null;
    trainX: number;
    trainZ: number;
    trainYaw: number;
    scheduleText: string;
  };
  /** L10: «Помнящие» — финальный эфир */
  l10: {
    openPanel: boolean;
    ready: boolean;
    missing: string[];
    slots: (string | null)[];
    finale: L10FinaleChoice;
    customSpeech: string;
    live: boolean;
    progressPct: number;
    towerHp: number;
    jammersActive: number;
    reactions: L10SettlementReaction[];
    ending: L10Ending | null;
  };
}

// ============================================================================
// ТОЧКИ ВЗАИМОДЕЙСТВИЯ, ПРЕДМЕТЫ, МЕСТА И РЕАКЦИИ (ДЛЯ ИНТЕГРАЦИИ)
// ============================================================================

export const MEDNOGORSK_PLACES = [
  { id: 'oko', name: 'Радиотелескоп «Око»', sub: '60-метровая тарелка Зотова · 91,7 МГц', x: OKO_POS.x, z: OKO_POS.z, r: 30 },
  { id: 'school1', name: 'Школа-интернат №1', sub: 'развалины школы и робот-учитель Алтын', x: ALTYN_POS.x, z: ALTYN_POS.z, r: 30 },
  { id: 'volna', name: 'Радиовышка «Волна»', sub: 'передатчик на всю Медную Долину', x: VOLNA_TOWER_POS.x, z: VOLNA_TOWER_POS.z, r: 20 },
] as const;

export const MEDNOGORSK_INTERACT: Interactable[] = [
  // L02 «Око»
  { id: 'oko_bunker', name: 'Дверь бункера «Ока» (ключ «Солнце-2» / Взлом 70)', x: OKO_BUNKER_POS.x, z: OKO_BUNKER_POS.z + 4, r: 2.2, hold: 1.5, stages: SURF_ST, place: true },
  { id: 'oko_console', name: 'Пульт радиотелескопа «Око» (91,7 МГц)', x: OKO_POS.x - 4, z: OKO_POS.z + 10, r: 2.4, hold: 0, stages: SURF_ST, place: true },
  { id: 'oko_winch_az', name: 'Лебёдка «Ока»: АЗИМУТ', x: OKO_WINCH_AZ_POS.x, z: OKO_WINCH_AZ_POS.z, r: 2.4, hold: 0, stages: SURF_ST, place: true },
  { id: 'oko_winch_el', name: 'Лебёдка «Ока»: УГОЛ МЕСТА', x: OKO_WINCH_EL_POS.x, z: OKO_WINCH_EL_POS.z, r: 2.4, hold: 0, stages: SURF_ST, place: true },
  // L08 Алтын и перфокарты
  { id: 'altyn_bot', name: 'Алтын, робот-учитель: вставить перфокарты', x: ALTYN_POS.x, z: ALTYN_POS.z, r: 2.5, hold: 0, stages: SURF_ST, place: true },
  { id: 'school_safe', name: 'Сейф директора школы (Взлом 50 · 3 запрещённые карты)', x: SCHOOL_SAFE.x, z: SCHOOL_SAFE.z, r: 2.0, hold: 2.0, skill: ['Взлом', 50], stages: SURF_ST, place: true },
  ...PUNCHCARDS.filter(c => !c.forbidden).map(c => ({
    id: `card_${c.id}`,
    name: `Взять перфокарту «${c.name}» — черта для Алтына`,
    x: c.x, z: c.z, r: 1.8, hold: 0.5, stages: SURF_ST, place: true,
  })),
  // L09 «Чужое лицо»
  { id: 'l09_sych', name: 'Тело курьера Сыча (куртка, маска, порванный дневник)', x: L09_SYCH_POS.x, z: L09_SYCH_POS.z, r: 2.2, hold: 1.0, stages: SURF_ST, place: true },
  { id: 'l09_overlook', name: 'Наблюдательный холм над «Колесом» (бинокль и рация)', x: L09_OVERLOOK_POS.x, z: L09_OVERLOOK_POS.z, r: 2.6, hold: 0, stages: SURF_ST, place: true },
  { id: 'l09_gate', name: 'Ворота «Колеса» (прикрытие Сыча)', x: L09_GATE_POS.x, z: L09_GATE_POS.z, r: 3.0, hold: 0, stages: SURF_ST, place: true },
  { id: 'l09_stash', name: 'Общак Короля Покрышек под троном (Взлом 60)', x: L09_STASH_POS.x, z: L09_STASH_POS.z, r: 2.2, hold: 1.8, stages: SURF_ST, place: true },
  { id: 'l09_cages', name: 'Клетки пленных («на допрос к Королю»)', x: L09_CAGES_POS.x, z: L09_CAGES_POS.z, r: 2.4, hold: 1.0, stages: SURF_ST, place: true },
  { id: 'l09_zhgut', name: 'Поговорить со Жгутом (поэт «Колеса»)', x: L09_ZHGUT_POS.x, z: L09_ZHGUT_POS.z, r: 2.4, hold: 0, stages: SURF_ST, place: true },
  { id: 'l09_fuel', name: 'Цистерны гаража «Колеса» (саботаж топлива)', x: L09_FUEL_POS.x, z: L09_FUEL_POS.z, r: 2.2, hold: 1.5, stages: SURF_ST, place: true },
  // L05 «Последний патруль»
  { id: 'l05_vityaz', name: 'Силовая броня «Витязь» (Пост-14)', x: VITYAZ_ROUTE[0][0], z: VITYAZ_ROUTE[0][1], r: 3.2, hold: 0, stages: SURF_ST, place: true },
  ...VITYAZ_PASSWORDS.map(vp => ({
    id: `l05_clue_${vp.id}`,
    name: `Запись пароля: ${vp.cluePlace}`,
    x: vp.clueX, z: vp.clueZ, r: 2.0, hold: 0.7, stages: SURF_ST, place: true,
  })),
  // L07 «Стрела»
  { id: 'l07_depo', name: 'Депо «Стрелы-3» (вагон и расписание)', x: STRELA_DEPO_POS.x, z: STRELA_DEPO_POS.z + 3.6, r: 2.6, hold: 0, stages: SURF_ST, place: true },
  ...STRELA_PYLONS.map(p => ({
    id: `l07_${p.id}`,
    name: `${p.name} (ремонт домкрат + нивелир)`,
    x: p.x, z: p.z, r: 2.8, hold: 0, stages: SURF_ST, place: true,
  })),
  // L10 «Помнящие»
  { id: 'l10_console', name: 'Пульт радиовышки «Волна» (эфир на всю долину)', x: VOLNA_TOWER_POS.x + 3.6, z: VOLNA_TOWER_POS.z + 3, r: 2.4, hold: 0, stages: SURF_ST, place: true },
];

export const MEDNOGORSK_ITEMS: Record<string, ItemDef> = {
  oko_antenna: { id: 'oko_antenna', name: 'Антенна «Ока»', cat: 'key', w: 0, price: 0, desc: 'Мод браслета Пульс-3: обнаруживает врагов на компасе на 30% дальше.' },
  zotov_signal_tape: { id: 'zotov_signal_tape', name: 'Плёнка «Зотов: сигнал 91,7»', cat: 'key', w: 0, price: 0, desc: 'Запись 2061 года: повторяющийся ритм с периодом 41 с. Ключ к L10.' },
  sych_jacket: { id: 'sych_jacket', name: 'Куртка курьера Сыча', cat: 'key', w: 1.0, price: 0, desc: 'Потёртая косуха Шиномонтажников с нашивкой «КОЛЕСО». Пропуск внутрь базы.' },
  sych_mask: { id: 'sych_mask', name: 'Маска-противогаз Сыча', cat: 'key', w: 0.4, price: 0, desc: 'Скрывает лицо от рейдеров Колеса. Снимешь — прикрытие сгорит.' },
  sych_diary: { id: 'sych_diary', name: 'Половина дневника Сыча', cat: 'key', w: 0, price: 0, desc: 'Порванный блокнот с кличками, долгами и паролем ворот Колеса.' },
  vityaz_armor: { id: 'vityaz_armor', name: 'Силовая броня «Витязь» (сложенная)', cat: 'key', w: 12, price: 2000, desc: 'Довоенная силовая броня караула с голосом помощника «Пост-14». Лучшая в акте 2.' },
  maya_photo: { id: 'maya_photo', name: 'Фото сержанта Майи Остапенко', cat: 'key', w: 0, price: 0, desc: 'На обороте: «Последний приказ: дойди до города. Береги их».' },
  newspaper_2077: { id: 'newspaper_2077', name: 'Газета «Медногорский вестник» 24.10.2077', cat: 'key', w: 0, price: 0, desc: 'Неотправленный выпуск из почты Нюры. Доказательство окончания войны (proof_war_over).' },
  ark_calendar: { id: 'ark_calendar', name: 'Табель-календарь Ковчега', cat: 'key', w: 0, price: 0, desc: '220 лет отметок Бабки Зои. Доказательство окончания войны (proof_war_over).' },
  mirra_testimony: { id: 'mirra_testimony', name: 'Свидетельство Сестры Мирры', cat: 'key', w: 0, price: 0, desc: 'Подтверждение, что мирный город жив и война давно прошла (proof_war_over).' },
  strela_pass: { id: 'strela_pass', name: 'Проездной «Стрела-3»', cat: 'key', w: 0, price: 0, desc: 'Бесплатный проезд для банды между Бродом, Изделием и Горой Мусора.' },
  mural_paint: { id: 'mural_paint', name: 'Краска для мозаик «Стрелы»', cat: 'part', w: 0.8, price: 30, desc: 'Позволяет дорисовать новые лица на мозаиках станций монорельса.' },
  voice_of_valley: { id: 'voice_of_valley', name: 'Перк «Голос долины»', cat: 'key', w: 0, price: 0, desc: 'Красноречие +15. Торговцы и жители Медной Долины помнят вашу передачу.' },
};

export const MEDNOGORSK_REACTIONS: NpcReaction[] = [
  { npc: 'dj', flag: 'oko_answered', value: true, priority: 9, line: 'Вы слышали 91,7?! «Пустошный дятел» ожил — ставлю его как трек недели!' },
  { npc: 'dj', flag: 'oko_signal_stage', value: 2, priority: 10, line: 'У меня мурашки: на 91,7 появился второй тон. Кто-то там наверху всё-таки услышал.' },
  { npc: 'yolka', flag: 'altyn_persona', value: 'teacher', priority: 9, line: 'Алтын задал мне задачи по термояду! Впервые за всю жизнь мне есть у кого спросить.' },
  { npc: 'gaika', flag: 'strela_running', value: true, priority: 10, line: '«Стрела» свистнула на подъезде к Горе Мусора — весь рынок сбежался смотреть!' },
  { npc: 'laptev', flag: 'vityaz_outcome', value: 'guard_izdelie', priority: 10, line: 'Железный караульный сел у воронки и не шелохнётся. Рейдеры теперь обходят нас за три версты.' },
  { npc: 'laptev', flag: 'l09_zhgut_freed', value: true, priority: 10, line: 'Он живой… Сын мой, и стихи пишет. Не знаю, как вас благодарить.' },
  { npc: 'mirra', flag: 'l10_ending', value: 'remembering', priority: 10, line: 'Мы больше не Сторожа Тишины. Мы — Помнящие. Имя Гордея Зотова выбьем у самой арки.' },
  { npc: 'dj', flag: 'l10_ending', value: 'remembering', priority: 10, line: 'По всей долине сегодня говорят одно слово: Медногорск. Спасибо вам, ребята.' },
  { npc: 'dj', flag: 'l10_ending', value: 'silence', priority: 9, line: 'Передача оборвалась на полуслове… Но тишина после неё звучала громче любой музыки.' },
];
