// Прокачка: очки навыков за уровень и перки (docs/systems/stats-skills-perks.md, docs/balance.md §1–2).
// Общая для сервера (проверка и применение) и клиента (экран браслета). Сервер не доверяет клиенту:
// прогресс хранится у хоста в сохранении жителя, клиент только просит «вложить очко» или «взять перк».
import { SKILLS, STAT_KEYS, STAT_MAX, skillValue, type Profile, type StatKey } from './profile.ts';

/** Перк — каждые 2 уровня (2, 4, 6…), пока набор перков небольшой */
export const PERK_EVERY = 2;
/** Навык выше 100 не растёт */
export const SKILL_CAP = 100;

/** Прогресс жителя: вложенные очки навыков, взятые перки (повтор — ранг), прибавки к характеристикам от «Тренированного» */
export interface Prog { up: Record<string, number>; perks: string[]; stat: Partial<Record<StatKey, number>> }
/** То, что получает клиент: прогресс и сколько очков ещё не потрачено */
export interface ProgView extends Prog { skillPts: number; perkPts: number }
export const emptyProg = (): Prog => ({ up: {}, perks: [], stat: {} });

export interface PerkDef {
  id: string; name: string; text: string;
  /** минимальный уровень */ level: number;
  stat?: [StatKey, number]; skill?: [string, number];
  /** сколько раз можно взять; ранг k требует уровня level × k */ ranks?: number;
  /** при взятии нужно выбрать характеристику */ pickStat?: boolean;
}

/** Первый набор: каждый опирается на то, что уже есть в игре */
export const PERKS: PerkDef[] = [
  { id: 'cover', name: 'Прикрою!', text: '+25% урона по врагам, которые бьют напарника.', level: 2 },
  { id: 'medic', name: 'Санитар', text: 'Поднимаете раненого напарника за 2 с вместо 4, и он встаёт с половиной здоровья.', level: 2, skill: ['Медицина', 30] },
  { id: 'kickup', name: 'Дружеский пинок', text: 'Пинок поднимает раненого напарника сразу: он отлетает, но встаёт с четвертью здоровья.', level: 2, stat: ['СИЛ', 6] },
  { id: 'lucky', name: 'Везунчик', text: 'Раз в 10 минут смертельный удар оставляет вам 1 ХП.', level: 2, stat: ['УДЧ', 9] },
  { id: 'tough', name: 'Живучий', text: '+30 к максимальному здоровью.', level: 4 },
  { id: 'scavenger', name: 'Мусорщик', text: 'В сумках врагов и тайниках в полтора раза больше патронов и денег.', level: 4, stat: ['УДЧ', 6] },
  { id: 'cowboy', name: 'Ковбой', text: 'Револьвер и охотничья винтовка стреляют на 20% быстрее.', level: 4, skill: ['Лёгкое оружие', 40] },
  { id: 'ram', name: 'Таран', text: 'На бегу сбиваете врагов плечом: толчок, оглушение и урон от Силы.', level: 6, stat: ['СИЛ', 7] },
  { id: 'radsponge', name: 'Рад-губка', text: 'Пока в вас есть радиация, здоровье само восстанавливается (1 ХП в секунду).', level: 6, stat: ['ВЫН', 6] },
  { id: 'trained', name: 'Тренированный', text: '+1 к выбранной характеристике (до 10). Берётся раз в 10 уровней.', level: 10, ranks: 4, pickStat: true },
];
export const perkById = (id: string) => PERKS.find(p => p.id === id);
export const hasPerk = (p: { perks?: string[] } | undefined, id: string) => !!p?.perks?.includes(id);
export const rankOf = (prog: Prog, id: string) => prog.perks.filter(x => x === id).length;

/** Сколько перков положено к уровню: по одному на 2, 4, 6… */
export const perkSlots = (level: number) => Math.floor(Math.max(1, level) / PERK_EVERY);
/** Очки навыков за все уровни: (уровень − 1) × (10 + ИНТ); ИНТ — с прибавками «Тренированного» */
export const skillPtsTotal = (level: number, int: number) => Math.max(0, Math.floor(level) - 1) * (10 + int);
export const skillPtsSpent = (prog: Prog) => Object.values(prog.up).reduce((s, n) => s + n, 0);

/** ПРОФИЛЬ с учётом прокачки: характеристики +«Тренированный», вложенные очки и перки */
export function applyProg(base: Profile, prog: Prog = emptyProg()): Profile {
  const stats = { ...base.stats };
  for (const k of STAT_KEYS) stats[k] = Math.min(STAT_MAX, stats[k] + (prog.stat[k] ?? 0));
  return { stats, tags: base.tags, bg: base.bg, up: { ...prog.up }, perks: [...prog.perks] };
}

export function progView(base: Profile, prog: Prog, level: number): ProgView {
  const eff = applyProg(base, prog);
  return { up: { ...prog.up }, perks: [...prog.perks], stat: { ...prog.stat },
    skillPts: Math.max(0, skillPtsTotal(level, eff.stats['ИНТ']) - skillPtsSpent(prog)),
    perkPts: Math.max(0, perkSlots(level) - prog.perks.length) };
}

/** Почему перк сейчас взять нельзя ('' — можно) */
export function perkBlock(base: Profile, prog: Prog, level: number, id: string): string {
  const d = perkById(id); if (!d) return 'Нет такого перка';
  const eff = applyProg(base, prog), rank = rankOf(prog, id), ranks = d.ranks ?? 1;
  if (rank >= ranks) return 'Уже взят';
  const need = d.level * (rank + 1);
  if (level < need) return `Нужен ${need}-й уровень`;
  if (d.stat && eff.stats[d.stat[0]] < d.stat[1]) return `Нужно: ${d.stat[0]} ${d.stat[1]}`;
  if (d.skill && skillValue(eff, d.skill[0]) < d.skill[1]) return `Нужно: ${d.skill[0]} ${d.skill[1]}`;
  if (progView(base, prog, level).perkPts <= 0) return 'Следующий перк — на чётном уровне';
  return '';
}

/** Взять перк: новый прогресс или причина отказа */
export function takePerk(base: Profile, prog: Prog, level: number, id: string, stat?: string): Prog | string {
  const why = perkBlock(base, prog, level, id); if (why) return why;
  const next: Prog = { up: { ...prog.up }, perks: [...prog.perks, id], stat: { ...prog.stat } };
  if (perkById(id)!.pickStat) {
    const k = STAT_KEYS.find(s => s === stat); if (!k) return 'Выберите характеристику';
    if (applyProg(base, prog).stats[k] >= STAT_MAX) return 'Эта характеристика уже 10';
    next.stat[k] = (next.stat[k] ?? 0) + 1;
  }
  return next;
}

/** Вложить n очков в навык: новый прогресс или причина отказа */
export function spendSkill(base: Profile, prog: Prog, level: number, skill: string, n: number): Prog | string {
  if (!SKILLS.some(s => s[0] === skill)) return 'Нет такого навыка';
  if (!Number.isInteger(n) || n < 1 || n > SKILL_CAP) return 'Неверное число очков';
  const free = progView(base, prog, level).skillPts; if (free <= 0) return 'Нет свободных очков';
  const room = SKILL_CAP - skillValue(applyProg(base, prog), skill); if (room <= 0) return 'Навык уже 100';
  const k = Math.min(n, free, room);
  return { up: { ...prog.up, [skill]: (prog.up[skill] ?? 0) + k }, perks: [...prog.perks], stat: { ...prog.stat } };
}

/** Прогресс из сохранения: только известные навыки и перки, целые числа; перерасход очков (житель переделан в редакторе) — очки возвращаются */
export function sanitizeProg(raw: unknown, base: Profile, level: number): Prog {
  const r = raw && typeof raw === 'object' ? raw as Record<string, any> : {};
  const prog = emptyProg();
  for (const [s, n] of Object.entries(r.up ?? {})) if (SKILLS.some(x => x[0] === s) && Number.isInteger(n) && (n as number) > 0) prog.up[s] = Math.min(SKILL_CAP, n as number);
  const perks: string[] = Array.isArray(r.perks) ? r.perks.map(String).filter((id: string) => perkById(id)) : [];
  for (const id of perks) if (prog.perks.length < perkSlots(level) && rankOf(prog, id) < (perkById(id)!.ranks ?? 1)) prog.perks.push(id);
  const trained = rankOf(prog, 'trained');
  let left = trained;
  for (const k of STAT_KEYS) { const n = r.stat?.[k]; if (left > 0 && Number.isInteger(n) && n > 0) { prog.stat[k] = Math.min(n, left); left -= prog.stat[k]!; } }
  // «Тренированный» без выбранной характеристики — снимаем, чтобы его можно было взять заново
  for (let i = 0; i < left; i++) prog.perks.splice(prog.perks.lastIndexOf('trained'), 1);
  if (skillPtsSpent(prog) > skillPtsTotal(level, applyProg(base, prog).stats['ИНТ'])) prog.up = {};
  return prog;
}
