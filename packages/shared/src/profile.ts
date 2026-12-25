// Внешность и ПРОФИЛЬ жителя: общие для редактора (клиент) и проверки (сервер). См. docs/systems/character-creator.md, stats-skills-perks.md

export const SKIN_TONES = ['#ffe9dc', '#f3d0b6', '#e0b08c', '#c58c64', '#9a6644', '#6e4630', '#4a2e20'];
export const HAIR_COLORS = ['#1c1410', '#3b2416', '#6a3f22', '#a86a34', '#d8b46e', '#e9e3d6', '#8e2c1f', '#2f4f8a'];
/** Окантовка комбинезона = цвет игрока (метка на компасе, ник, маркеры). У двух игроков совпадать не может — сервер подберёт свободный. */
export const TRIM_COLORS = ['#e8b83a', '#58d4ff', '#e8662b', '#7cdb4a', '#e85fc2', '#f2f2f2'];
export const SUITS: [string, string][] = [['#2d5fb0', 'Классика 67'], ['#33466e', 'Ночная смена'], ['#6d6a3c', 'Техотсек'], ['#7a2e2a', 'Медблок']];
/** Награда за хранилище Смотрителей: ткань доступна, пока в мире стоит флаг h4_gold (сервер проверяет) */
export const GOLD_SUIT: [string, string] = ['#a8823a', 'Золотой Купол'];
export const HAIRSTYLES: Record<Sex, [string, string][]> = {
  m: [['Hair_SimpleParted', 'Пробор'], ['Hair_Buzzed', 'Ёжик'], ['Hair_Long', 'Длинные'], ['', 'Лысый']],
  f: [['Hair_Long', 'Длинные'], ['Hair_BuzzedFemale', 'Короткая'], ['Hair_SimpleParted', 'Пробор'], ['', 'Лысая']],   // «Пучки» выглядят как шлем — не используем
};

export type Sex = 'm' | 'f';
export interface Look { sex: Sex; skin: string; hair: string; hairColor: string; beard: boolean; suit: string; trim: string; num: string; height: number; build: number; dirt: number; /** выражение лица, походка и голос (у старых жителей — обычные) */ face?: FaceShape; mark?: Mark; mood?: Mood; gait?: Gait; voice?: Voice }
/** Выражение лица по умолчанию, походка, голос */
export const MOODS = [['calm', 'Спокойное'], ['smile', 'Улыбчивое'], ['stern', 'Хмурое'], ['worried', 'Встревоженное']] as const;
export const GAITS = [['plain', 'Обычная'], ['swagger', 'Вразвалку'], ['march', 'Строевая'], ['tired', 'Усталая'], ['bouncy', 'Пружинистая']] as const;
export const VOICES = [['low', 'Низкий'], ['mid', 'Обычный'], ['high', 'Звонкий']] as const;
/** Форма лица и приметы: числа формы — apps/client/src/char/face.ts */
export const FACES = [['base', 'Обычное'], ['sharp', 'Скуластое'], ['round', 'Круглое'], ['narrow', 'Узкое'], ['square', 'Квадратное'], ['hawk', 'Горбоносое'], ['snub', 'Курносое'], ['soft', 'Мягкое'], ['rough', 'Грубое']] as const;
export const MARKS = [['none', 'Нет'], ['freckles', 'Веснушки'], ['scar', 'Шрам'], ['stubble', 'Щетина'], ['wrinkles', 'Морщины']] as const;
export type FaceShape = typeof FACES[number][0]; export type Mark = typeof MARKS[number][0];
export type Mood = typeof MOODS[number][0]; export type Gait = typeof GAITS[number][0]; export type Voice = typeof VOICES[number][0];
const oneOf = <T extends string>(v: unknown, list: readonly (readonly [T, string])[], d: T): T => list.some(x => x[0] === v) ? v as T : d;

export const STAT_KEYS = ['СИЛ', 'ВОС', 'ВЫН', 'ИНТ', 'ХАР', 'ЛОВ', 'УДЧ'] as const;
export type StatKey = typeof STAT_KEYS[number];
export const STATS: [StatKey, string, string][] = [
  ['СИЛ', 'Сила', 'Урон в ближнем бою, переносимый вес, переноска напарника бегом.'],
  ['ВОС', 'Восприятие', 'Обнаружение врагов, точность, шанс в Прицел-Пульсе.'],
  ['ВЫН', 'Выносливость', 'Здоровье, бег, сопротивление радиации.'],
  ['ИНТ', 'Интеллект', 'Очки навыков за уровень, терминалы, крафт.'],
  ['ХАР', 'Харизма', 'Цены, убеждение, бонусы напарнику рядом.'],
  ['ЛОВ', 'Ловкость', 'Очки действия и перезарядка.'],
  ['УДЧ', 'Удача', 'Криты, лут, азартные игры, «Монетка судьбы».'],
];
export const SKILLS: [string, StatKey][] = [['Лёгкое оружие', 'ЛОВ'], ['Тяжёлое оружие', 'ВЫН'], ['Энергооружие', 'ВОС'], ['Рукопашный бой', 'СИЛ'], ['Взрывчатка', 'ВОС'], ['Взлом', 'ВОС'], ['Наука', 'ИНТ'],
  ['Ремонт', 'ИНТ'], ['Медицина', 'ИНТ'], ['Проворство', 'ЛОВ'], ['Красноречие', 'ХАР'], ['Торговля', 'ХАР'], ['Выживание', 'ВЫН'], ['Вождение', 'ЛОВ']];
/** Предыстория: название, описание, навык с бонусом +10 (или null) */
export const BACKGROUNDS: [string, string, string | null][] = [
  ['Сын/дочь инженера', '+10 Ремонт, ключ-карта техотсека', 'Ремонт'], ['Хулиган из блока Б', '+10 Рукопашный бой, кастет', 'Рукопашный бой'],
  ['Отличник', '+10 Наука, +5% опыта', 'Наука'], ['Дитя кухни', '+10 Выживание, 3 «Тушёнки Купол»', 'Выживание'],
  ['Помощник охраны', '+10 Лёгкое оружие, охрана медлит', 'Лёгкое оружие'], ['Подкидыш с поверхности', '+5% сопр. радиации, пароль от терминала', null],
];
export const STAT_BASE = 5, STAT_FREE = 5, STAT_MIN = 1, STAT_MAX = 10, TAGS = 3;
export const STAT_TOTAL = STAT_BASE * STAT_KEYS.length + STAT_FREE;

export interface Profile { stats: Record<StatKey, number>; tags: string[]; bg: number
  /** прокачка (progression.ts): вложенные очки навыков и взятые перки — ставит только сервер, из сохранения */ up?: Record<string, number>; perks?: string[] }

export const DEFAULT_LOOK: Look = { sex: 'm', skin: SKIN_TONES[1], hair: 'Hair_SimpleParted', hairColor: HAIR_COLORS[1], beard: false, suit: SUITS[0][0], trim: TRIM_COLORS[0], num: '67', height: 1, build: 0.5, dirt: 0.15, face: 'base', mark: 'none', mood: 'calm', gait: 'plain', voice: 'mid' };
export const DEFAULT_PROFILE: Profile = { stats: { СИЛ: 6, ВОС: 5, ВЫН: 6, ИНТ: 5, ХАР: 4, ЛОВ: 7, УДЧ: 7 }, tags: ['Лёгкое оружие', 'Вождение', 'Ремонт'], bg: 0 };

const st = (...v: number[]) => Object.fromEntries(STAT_KEYS.map((k, i) => [k, v[i]])) as Record<StatKey, number>;
/** Готовые роли редактора: один щелчок ставит характеристики, профильные навыки и предысторию. Порядок чисел — СИЛ ВОС ВЫН ИНТ ХАР ЛОВ УДЧ */
export const ROLES: { name: string; about: string; profile: Profile }[] = [
  { name: 'Стрелок', about: 'Точно бьёт, быстро перезаряжает', profile: { stats: st(5, 7, 5, 4, 4, 9, 6), tags: ['Лёгкое оружие', 'Проворство', 'Выживание'], bg: 4 } },
  { name: 'Механик', about: 'Чинит, водит, вскрывает замки', profile: { stats: st(6, 5, 5, 9, 4, 6, 5), tags: ['Ремонт', 'Вождение', 'Взлом'], bg: 0 } },
  { name: 'Медик', about: 'Лечит отряд, ладит с терминалами', profile: { stats: st(4, 6, 6, 9, 7, 4, 4), tags: ['Медицина', 'Наука', 'Красноречие'], bg: 2 } },
  { name: 'Громила', about: 'Живучий, с тяжёлым оружием и кулаками', profile: { stats: st(9, 4, 9, 3, 3, 6, 6), tags: ['Рукопашный бой', 'Тяжёлое оружие', 'Взрывчатка'], bg: 1 } },
  { name: 'Переговорщик', about: 'Убеждает и торгуется', profile: { stats: st(4, 6, 4, 6, 9, 5, 6), tags: ['Красноречие', 'Торговля', 'Лёгкое оружие'], bg: 5 } },
  { name: 'Следопыт', about: 'Замечает врагов и добычу первым', profile: { stats: st(5, 9, 6, 5, 3, 7, 5), tags: ['Выживание', 'Взлом', 'Энергооружие'], bg: 3 } },
];
/** Какая роль выбрана сейчас: −1 — своя сборка */
export const roleOf = (p: Profile) => ROLES.findIndex(r => STAT_KEYS.every(k => r.profile.stats[k] === p.stats[k]) && r.profile.tags.every(t => p.tags.includes(t)));

export const statsUsed = (p: Profile) => STAT_KEYS.reduce((s, k) => s + p.stats[k], 0);
export const freePoints = (p: Profile) => STAT_TOTAL - statsUsed(p);

/** Значение навыка: 2 + 2×характеристика + ⌈удача/2⌉, профильный +15, предыстория +10, плюс вложенные очки прокачки */
export function skillValue(p: Profile, name: string): number {
  const s = SKILLS.find(x => x[0] === name); if (!s) return 0;
  return Math.min(100, 2 + 2 * p.stats[s[1]] + Math.ceil(p.stats['УДЧ'] / 2) + (p.tags.includes(name) ? 15 : 0) + (BACKGROUNDS[p.bg]?.[2] === name ? 10 : 0) + (p.up?.[name] ?? 0));
}
/** Производные величины (формулы — docs/systems/stats-skills-perks.md, docs/balance.md) */
export function derived(p: Profile) {
  const s = p.stats;
  return { hp: 100 + 20 * s['ВЫН'] + (p.perks?.includes('tough') ? 30 : 0), ap: 60 + 4 * s['ЛОВ'], carry: 150 + 10 * s['СИЛ'], skillPts: 10 + s['ИНТ'], crit: s['УДЧ'], radRes: s['ВЫН'] * 2 + (p.bg === 5 ? 5 : 0) };
}

const hex = (v: any, list: string[], d: string) => (typeof v === 'string' && list.includes(v) ? v : d);
const num = (v: any, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

/** Сервер не доверяет клиенту: всё, что не из списков, заменяется значением по умолчанию. */
export function sanitizeLook(raw: any): Look {
  const d = DEFAULT_LOOK, r = raw && typeof raw === 'object' ? raw : {};
  const sex: Sex = r.sex === 'f' ? 'f' : 'm';
  const hairs = HAIRSTYLES[sex].map(h => h[0]);
  return {
    sex, skin: hex(r.skin, SKIN_TONES, d.skin), hair: hairs.includes(r.hair) ? r.hair : hairs[0], hairColor: hex(r.hairColor, HAIR_COLORS, d.hairColor),
    beard: sex === 'm' && !!r.beard, suit: hex(r.suit, [...SUITS, GOLD_SUIT].map(s => s[0]), d.suit), trim: hex(r.trim, TRIM_COLORS, d.trim),
    num: typeof r.num === 'string' ? r.num.replace(/[^0-9A-Za-zА-Яа-яЁё]/g, '').slice(0, 3) : d.num,
    height: num(r.height, 0.92, 1.08, 1), build: num(r.build, 0, 1, 0.5), dirt: num(r.dirt, 0, 1, 0.15),
    face: oneOf(r.face, FACES, 'base'), mark: sex === 'f' && r.mark === 'stubble' ? 'none' : oneOf(r.mark, MARKS, 'none'), mood: oneOf(r.mood, MOODS, 'calm'), gait: oneOf(r.gait, GAITS, 'plain'), voice: oneOf(r.voice, VOICES, 'mid'),
  };
}
/** Корректный ПРОФИЛЬ или null: каждая характеристика 1–10, сумма = база + свободные (все очки потрачены), 3 разных профильных навыка. */
export function validateProfile(raw: any): Profile | null {
  if (!raw || typeof raw !== 'object' || !raw.stats) return null;
  const stats = {} as Record<StatKey, number>;
  for (const k of STAT_KEYS) { const v = raw.stats[k]; if (!Number.isInteger(v) || v < STAT_MIN || v > STAT_MAX) return null; stats[k] = v; }
  const tags = Array.isArray(raw.tags) ? [...new Set(raw.tags.map((t: any) => t === 'Скрытность' ? 'Проворство' : t).filter((t: any) => SKILLS.some(s => s[0] === t)))] as string[] : [];
  const bg = Number.isInteger(raw.bg) && raw.bg >= 0 && raw.bg < BACKGROUNDS.length ? raw.bg : -1;
  const p: Profile = { stats, tags, bg };
  return statsUsed(p) === STAT_TOTAL && tags.length === TAGS && bg >= 0 ? p : null;
}

/** Лицо и приметы по имени: у одного и того же жителя всегда одинаковые */
export function faceFor(id: string | number, sex: Sex = 'm'): { face: FaceShape; mark: Mark } {
  let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
  const m = MARKS[(h >>> 8) % 9]?.[0] ?? 'none'; return { face: FACES[h % FACES.length][0], mark: sex === 'f' && m === 'stubble' ? 'none' : m };
}
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
/** «Случайно» — правдоподобный житель; «Хаос» — крайние значения ради смеха. Свой rnd — один и тот же прохожий у всех игроков */
export function randomLook(chaos = false, rnd: () => number = Math.random): Look {
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  const sex: Sex = rnd() < 0.5 ? 'm' : 'f';
  const ext = () => (rnd() < 0.5 ? 0 : 1);
  return { sex, skin: pick(SKIN_TONES), hair: pick(HAIRSTYLES[sex])[0], hairColor: chaos ? pick(HAIR_COLORS.slice(5)) : pick(HAIR_COLORS.slice(0, 6)), beard: sex === 'm' && rnd() < 0.35,
    suit: pick(SUITS)[0], trim: pick(TRIM_COLORS), num: chaos ? pick(['000', '666', '1', 'ЫЫЫ', '42']) : '67',
    height: chaos ? 0.92 + ext() * 0.16 : 0.96 + rnd() * 0.08, build: chaos ? ext() : 0.2 + rnd() * 0.6, dirt: chaos ? 1 : rnd() * 0.4, face: pick(FACES)[0], mark: rnd() < 0.5 ? 'none' : pick(MARKS.filter(m => sex === 'm' || m[0] !== 'stubble'))[0], mood: pick(MOODS)[0], gait: chaos ? pick(GAITS.slice(1))[0] : rnd() < 0.5 ? 'plain' : pick(GAITS)[0], voice: pick(VOICES)[0] };
}
export function randomProfile(): Profile {
  const stats = Object.fromEntries(STAT_KEYS.map(k => [k, STAT_BASE])) as Record<StatKey, number>;
  for (let i = 0; i < STAT_FREE * 3; i++) {   // перекидываем очки случайно, сохраняя сумму
    const a = pick([...STAT_KEYS]), b = pick([...STAT_KEYS]);
    if (a !== b && stats[a] > 2 && stats[b] < 9) { stats[a]--; stats[b]++; }
  }
  let free = STAT_FREE; while (free > 0) { const k = pick([...STAT_KEYS]); if (stats[k] < STAT_MAX) { stats[k]++; free--; } }
  const tags = [...SKILLS.map(s => s[0])].sort(() => Math.random() - 0.5).slice(0, TAGS);
  return { stats, tags, bg: Math.floor(Math.random() * BACKGROUNDS.length) };
}
