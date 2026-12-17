// Сохранения у хоста (docs/03-networking.md §Отключения): world.json — мир и миссия, characters/<uuid>.json — прогресс жителя.
// Внешность и ПРОФИЛЬ живут у игрока (браузер, экспорт файлом); опыт, уровень и инвентарь — у хоста, чтобы не подделывать.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ITEMS, MODS, RAD_MAX, type Inv, type Mods, type JobState, type BaseSave, type LegendsSave, type HeroStats, type Prog, type PowerSuit } from '@db/shared';
import type { VaultsSave } from './vaults/VaultsController.ts';

export const SAVE_VERSION = 1;
/** Вещи, у которых сменился id: старое сохранение получает новую вещь, а не теряет её */
const RENAMED: Record<string, string> = { ice_nuka_cola: 'ice_sitro' };
export interface CharSave { v: number; name: string; xp: number; inv: Inv; looted: string[]; /** ящики, из которых взяли не всё: остаток */ boxes?: Record<string, Inv>; mods?: Mods; /** ствол в руках и патроны в магазинах */ weapon?: string; mags?: Record<string, number>; /** накопленная радиация 0–1000 */ rads?: number; /** статистика героя для шоу «Счастливый билет» (Ш1) */ stats?: HeroStats; /** прокачка: вложенные очки навыков и перки (чистится при входе — sanitizeProg) */ prog?: Prog; savedAt: string }
export interface WorldSave { /** силовая броня, стоящая в мире */ suits?: PowerSuit[]; v: number; stage: number; flags: Record<string, boolean>; hvat: string; wipe: number; done: boolean; jobs?: JobState[]; /** база: детали и склад */ base?: BaseSave; /** часы долины (А2) */ time?: number; day?: number; /** последний костёр привала (А4) и заданные вопросы */ respawnAt?: string; askedQ?: number[]; /** каркас M6.5 и все его системы */ legends?: LegendsSave; /** убежища 156/174/189/163 (В0–В4) */ vaults?: VaultsSave; savedAt: string }

const okId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{8,40}$/i.test(id);

export class Saves {
  constructor(public dir: string) { mkdirSync(join(dir, 'characters'), { recursive: true }); }
  private read<T>(file: string): T | null {
    try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : null; } catch (e) { console.warn('[сохранения] повреждён файл', file, e); return null; }
  }
  /** Запись атомарно: во временный файл и переименование — выключение посреди записи не портит сейв */
  private write(file: string, data: unknown) { const tmp = file + '.tmp'; writeFileSync(tmp, JSON.stringify(data, null, 1)); renameSync(tmp, file); }

  loadChar(id: unknown): CharSave | null {
    if (!okId(id)) return null;
    const c = this.read<CharSave>(join(this.dir, 'characters', `${id}.json`));
    if (!c || c.v !== SAVE_VERSION) return null;
    // предметы из старых версий, которых больше нет, — выбрасываем
    const inv: Inv = {}; for (const [k0, n] of Object.entries(c.inv ?? {})) { const k = RENAMED[k0] ?? k0; if (ITEMS[k] && Number.isInteger(n) && n > 0) inv[k] = Math.min((inv[k] ?? 0) + n, 9999); }
    // моды — только известные и в своём слоте
    const mods: Mods = {}; for (const [slot, id] of Object.entries(c.mods ?? {})) if (MODS[id as string]?.slot === slot) (mods as Record<string, string>)[slot] = id as string;
    return { ...c, xp: Math.max(0, Math.floor(+c.xp || 0)), rads: Math.max(0, Math.min(RAD_MAX, Math.round(+(c.rads ?? 0) || 0))), inv, looted: Array.isArray(c.looted) ? c.looted.map(String) : [], boxes: c.boxes && typeof c.boxes === 'object' ? c.boxes : {}, mods };
  }
  saveChar(id: unknown, c: Omit<CharSave, 'v' | 'savedAt'>) { if (okId(id)) this.write(join(this.dir, 'characters', `${id}.json`), { v: SAVE_VERSION, ...c, savedAt: new Date().toISOString() }); }
  loadWorld(): WorldSave | null { const w = this.read<WorldSave>(join(this.dir, 'world.json')); return w?.v === SAVE_VERSION ? w : null; }
  /** «Начать заново»: файлы не стираются, а уходят в архив/<дата и время>. world=false — только житель (его попросил гость, мир чужой) */
  archive(id: unknown, world: boolean): string {
    const base = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-'); let name = base; for (let i = 2; existsSync(join(this.dir, 'архив', name)); i++) name = `${base}-${i}`;
    const to = join(this.dir, 'архив', name), files = [...(okId(id) ? [join('characters', `${id}.json`)] : []), ...(world ? ['world.json', 'klod.json'] : [])].filter(f => existsSync(join(this.dir, f)));
    if (!files.length) return ''; mkdirSync(join(to, 'characters'), { recursive: true });
    for (const f of files) renameSync(join(this.dir, f), join(to, f)); return to;
  }
  saveWorld(w: Omit<WorldSave, 'v' | 'savedAt'>) { this.write(join(this.dir, 'world.json'), { v: SAVE_VERSION, ...w, savedAt: new Date().toISOString() }); }
}
