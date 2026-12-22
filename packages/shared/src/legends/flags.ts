// Каркас M6.5 «Люди и легенды»: обобщённые флаги мира, очередь отложенных эффектов, данные для вкладок браслета «Голоса» и «Дело».
// Документы: docs/scope/m6-5-people-and-legends.md#п0-каркас-этапа, docs/systems/legends-mechanics.md
import { DAY_MINUTES } from '../clock.ts';

export type FlagValue = string | number | boolean;
export type WorldFlags = Record<string, FlagValue>;

/** Отложенный эффект: срабатывает, когда часы долины достигают (atDay, atMin) */
export interface DelayedEffect {
  id: string;
  atDay: number;
  atMin: number;
  /** Какие флаги мира выставить при срабатывании */
  setFlags?: WorldFlags;
  /** Реплика/объявление в субтитрах при срабатывании */
  say?: { who: string; text: string };
  /** Тип для специализированного обработчика на сервере (mail, bomb_timer, garden, rumor…) */
  kind?: string;
  payload?: Record<string, FlagValue>;
}

/** Запись во вкладке браслета «ДЕЛО» (улики, показания, инструкции, схемы) */
export interface CaseEntry {
  id: string;
  caseId: string;
  title: string;
  kind: 'clue' | 'witness' | 'manual' | 'note';
  body: string;
  meta?: string;
}

/** Прогресс коллекции «Голоса Медногорска» (плёнки и журнал Зотова) */
export interface TapeProgress {
  /** Найденные плёнки (id) */
  found: string[];
  /** Повреждённые плёнки, которые уже починили */
  repaired: string[];
  /** Прослушанные плёнки */
  listened: string[];
  /** Найденные записи журнала Зотова */
  journals: string[];
}

export interface LegendsSave {
  flags: WorldFlags;
  /** Прошлый номер соединения каждого героя: heroId → id */
  lastId?: Record<string, string>;
  delayed: DelayedEffect[];
  tapes?: TapeProgress;
  cases?: CaseEntry[];
  show?: unknown;
  p46?: unknown;
  mednogorsk?: unknown;
  homes?: unknown;
  union?: unknown;
  zavtra?: unknown;
}

export interface MsgLegends {
  flags: WorldFlags;
  tapes: TapeProgress;
  cases: CaseEntry[];
  /** Активное проигрывание плёнки в эфире отряда (если кто-то включил «громко») */
  playing?: { id: string; by: string; at: number } | null;
}

export const EMPTY_TAPES = (): TapeProgress => ({ found: [], repaired: [], listened: [], journals: [] });

/** Вычислить игровой день и минуту через addDays дней и addMin минут от (day, min) */
export function scheduleAt(day: number, min: number, addDays = 0, addMin = 0): { atDay: number; atMin: number } {
  const total = Math.max(0, (Math.max(1, Math.floor(day)) - 1) * DAY_MINUTES + min + addDays * DAY_MINUTES + addMin);
  const atDay = Math.floor(total / DAY_MINUTES) + 1;
  const atMin = Math.round((total % DAY_MINUTES) * 10) / 10;
  return { atDay, atMin };
}

/** Наступил ли момент срабатывания отложенного эффекта */
export function isEffectDue(e: Pick<DelayedEffect, 'atDay' | 'atMin'>, day: number, min: number): boolean {
  return day > e.atDay || (day === e.atDay && min >= e.atMin);
}

const isFlagValue = (v: unknown): v is FlagValue =>
  typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));

export function sanitizeWorldFlags(raw: unknown): WorldFlags {
  const out: WorldFlags = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k.length <= 64 && isFlagValue(v)) out[k] = v;
  }
  return out;
}

export function sanitizeDelayed(raw: unknown): DelayedEffect[] {
  if (!Array.isArray(raw)) return [];
  const out: DelayedEffect[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== 'string' || !e.id || typeof e.atDay !== 'number' || typeof e.atMin !== 'number') continue;
    if (!Number.isFinite(e.atDay) || !Number.isFinite(e.atMin)) continue;
    const eff: DelayedEffect = { id: e.id.slice(0, 64), atDay: Math.max(1, Math.floor(e.atDay)), atMin: Math.max(0, Math.min(DAY_MINUTES, e.atMin)) };
    if (e.setFlags && typeof e.setFlags === 'object') eff.setFlags = sanitizeWorldFlags(e.setFlags);
    if (e.say && typeof e.say === 'object' && typeof (e.say as any).who === 'string' && typeof (e.say as any).text === 'string') {
      eff.say = { who: String((e.say as any).who).slice(0, 64), text: String((e.say as any).text).slice(0, 400) };
    }
    if (typeof e.kind === 'string') eff.kind = e.kind.slice(0, 32);
    if (e.payload && typeof e.payload === 'object') eff.payload = sanitizeWorldFlags(e.payload);
    out.push(eff);
  }
  return out;
}

export function sanitizeTapes(raw: unknown): TapeProgress {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= 64))] : [];
  return { found: list(r.found), repaired: list(r.repaired), listened: list(r.listened), journals: list(r.journals) };
}

export function sanitizeCases(raw: unknown): CaseEntry[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set(['clue', 'witness', 'manual', 'note']);
  const out: CaseEntry[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue;
    const x = c as Record<string, unknown>;
    if (typeof x.id !== 'string' || typeof x.caseId !== 'string' || typeof x.title !== 'string' || typeof x.body !== 'string') continue;
    const kind = kinds.has(String(x.kind)) ? x.kind as CaseEntry['kind'] : 'note';
    out.push({ id: x.id.slice(0, 64), caseId: x.caseId.slice(0, 40), title: x.title.slice(0, 120), kind, body: x.body.slice(0, 800), ...(typeof x.meta === 'string' ? { meta: x.meta.slice(0, 120) } : {}) });
  }
  return out;
}

/** Как долина отзывается о характере Алтына: реакции и карта Евсея написаны по этим словам */
const ALTYN_TALK: Record<string, string> = { teacher: 'free', philosopher: 'curious', eccentric: 'curious', warden: 'strict' };
/** Значение флага мира, каким его видят жители */
export function flagSeen(flag: string, world: WorldFlags, bool: Record<string, boolean> = {}): FlagValue | undefined {
  const v = flag in world ? world[flag] : bool[flag];
  return flag === 'altyn_persona' && typeof v === 'string' ? ALTYN_TALK[v] ?? v : v;
}
