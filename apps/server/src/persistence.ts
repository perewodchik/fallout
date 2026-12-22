// Сохранения у хоста (docs/03-networking.md §Отключения): world.json — мир и миссия, characters/<uuid>.json — прогресс жителя.
// Внешность и ПРОФИЛЬ живут у игрока (браузер, экспорт файлом); опыт, уровень и инвентарь — у хоста, чтобы не подделывать.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { ITEMS, MODS, RAD_MAX, type Inv, type Mods, type JobState, type BaseSave, type LegendsSave, type HeroStats, type Prog, type PowerSuit, type AchProgressSave, type WorldAchSave, type CollectionFindRecord } from '@db/shared';
import type { VaultsSave } from './vaults/VaultsController.ts';

export const SAVE_VERSION = 1;
/** Вещи, у которых сменился id: старое сохранение получает новую вещь, а не теряет её */
const RENAMED: Record<string, string> = { ice_nuka_cola: 'ice_sitro' };
export interface CharSave { v: number; name: string; xp: number; inv: Inv; looted: string[]; /** ящики, из которых взяли не всё: остаток */ boxes?: Record<string, Inv>; mods?: Mods; /** ствол в руках и патроны в магазинах */ weapon?: string; mags?: Record<string, number>; /** накопленная радиация 0–1000 */ rads?: number; /** статистика героя для шоу «Счастливый билет» (Ш1) */ stats?: HeroStats; /** прокачка: вложенные очки навыков и перки (чистится при входе — sanitizeProg) */ prog?: Prog; /** личные заслуги и прогресс */ achievements?: AchProgressSave; /** активный титул над именем */ title?: string; savedAt: string }
export interface WorldSave { /** силовая броня, стоящая в мире */ suits?: PowerSuit[]; v: number; stage: number; flags: Record<string, boolean>; hvat: string; wipe: number; done: boolean; jobs?: JobState[]; /** база: детали и склад */ base?: BaseSave; /** часы долины (А2) */ time?: number; day?: number; /** последний костёр привала (А4) и заданные вопросы */ respawnAt?: string; askedQ?: number[]; /** каркас M6.5 и все его системы */ legends?: LegendsSave; /** убежища 156/174/189/163 (В0–В4) */ vaults?: VaultsSave; /** бандовые заслуги и Доска позора */ achievements?: WorldAchSave; /** прогресс наборов находок (кто что нашёл) */ collections?: Record<string, Record<string, CollectionFindRecord>>; savedAt: string }

const okId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{8,40}$/i.test(id);
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
const pidAlive = (pid: number) => { if (!Number.isInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch { return false; } };

export class Saves {
  lastSavedAt = 0;
  lastError = '';
  errorCount = 0;
  lastCorrupt = '';
  private locked = false;

  constructor(public dir: string) { mkdirSync(join(dir, 'characters'), { recursive: true }); }

  /** Защита от второго сервера на той же папке сохранений */
  acquireLock(): string {
    const file = join(this.dir, '.lock');
    if (existsSync(file)) {
      try {
        const prev = JSON.parse(readFileSync(file, 'utf8')) as { pid?: number; at?: string };
        if (prev.pid && prev.pid !== process.pid && pidAlive(prev.pid)) {
          return `Папка сохранений уже занята другим сервером (PID ${prev.pid})`;
        }
      } catch { /* битый замок — снимаем */ }
    }
    try { writeFileSync(file, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); this.locked = true; } catch { /* не фатально */ }
    return '';
  }

  releaseLock() {
    if (!this.locked) return;
    this.locked = false;
    const file = join(this.dir, '.lock');
    try { if (existsSync(file)) unlinkSync(file); } catch { /* уже снят */ }
  }

  /** Отложить нечитаемый или устаревший файл в сторону, чтобы автосейв его не затёр */
  private quarantine(file: string, why: string) {
    if (!existsSync(file)) return;
    const base = basename(file, '.json'), out = join(dirname(file), `${base}.corrupt-${stamp()}.json`);
    try {
      renameSync(file, out);
      this.lastCorrupt = out;
      console.warn(`[сохранения] ${why}: ${file} отложен как ${basename(out)}`);
    } catch (e) { console.warn('[сохранения] не удалось отложить битый файл', file, e); }
  }

  private read<T>(file: string): T | null {
    if (!existsSync(file)) return null;
    try { return JSON.parse(readFileSync(file, 'utf8')) as T; }
    catch (e) { console.warn('[сохранения] повреждён файл', file, e); this.quarantine(file, 'повреждён JSON'); return null; }
  }
  /** Запись атомарно: во временный файл и переименование — выключение посреди записи не портит сейв */
  private write(file: string, data: unknown) {
    try {
      const tmp = file + '.tmp';
      writeFileSync(tmp, JSON.stringify(data, null, 1));
      renameSync(tmp, file);
      this.lastSavedAt = Date.now();
      this.lastError = '';
    } catch (e) {
      this.errorCount++;
      this.lastError = String((e as Error)?.message ?? e);
      throw e;
    }
  }

  loadChar(id: unknown): CharSave | null {
    if (!okId(id)) return null;
    const file = join(this.dir, 'characters', `${id}.json`);
    const c = this.read<CharSave>(file);
    if (!c) return null;
    if (c.v !== SAVE_VERSION) { this.quarantine(file, `версия ${c.v} ≠ ${SAVE_VERSION}`); return null; }
    // предметы из старых версий, которых больше нет, — выбрасываем
    const inv: Inv = {}; for (const [k0, n] of Object.entries(c.inv ?? {})) { const k = RENAMED[k0] ?? k0; if (ITEMS[k] && Number.isInteger(n) && n > 0) inv[k] = Math.min((inv[k] ?? 0) + n, 9999); }
    // моды — только известные и в своём слоте
    const mods: Mods = {}; for (const [slot, id] of Object.entries(c.mods ?? {})) if (MODS[id as string]?.slot === slot) (mods as Record<string, string>)[slot] = id as string;
    return { ...c, xp: Math.max(0, Math.floor(+c.xp || 0)), rads: Math.max(0, Math.min(RAD_MAX, Math.round(+(c.rads ?? 0) || 0))), inv, looted: Array.isArray(c.looted) ? c.looted.map(String) : [], boxes: c.boxes && typeof c.boxes === 'object' ? c.boxes : {}, mods };
  }
  saveChar(id: unknown, c: Omit<CharSave, 'v' | 'savedAt'>) { if (okId(id)) this.write(join(this.dir, 'characters', `${id}.json`), { v: SAVE_VERSION, ...c, savedAt: new Date().toISOString() }); }
  loadWorld(): WorldSave | null {
    const file = join(this.dir, 'world.json');
    const w = this.read<WorldSave>(file);
    if (!w) return null;
    if (w.v !== SAVE_VERSION) { this.quarantine(file, `версия ${w.v} ≠ ${SAVE_VERSION}`); return null; }
    return w;
  }
  /** «Начать заново»: файлы не стираются, а уходят в архив/<дата и время>. world=false — только житель (его попросил гость, мир чужой) */
  archive(id: unknown, world: boolean): string {
    const base = stamp(); let name = base; for (let i = 2; existsSync(join(this.dir, 'архив', name)); i++) name = `${base}-${i}`;
    const to = join(this.dir, 'архив', name), files = [...(okId(id) ? [join('characters', `${id}.json`)] : []), ...(world ? ['world.json', 'klod.json'] : [])].filter(f => existsSync(join(this.dir, f)));
    if (!files.length) return ''; mkdirSync(join(to, 'characters'), { recursive: true });
    for (const f of files) renameSync(join(this.dir, f), join(to, f)); return to;
  }
  saveWorld(w: Omit<WorldSave, 'v' | 'savedAt'>) { this.write(join(this.dir, 'world.json'), { v: SAVE_VERSION, ...w, savedAt: new Date().toISOString() }); }
}
