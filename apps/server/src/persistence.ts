// Сохранения у хоста (docs/03-networking.md §Отключения): world.json — мир и миссия, characters/<uuid>.json — прогресс жителя.
// Внешность и ПРОФИЛЬ живут у игрока (браузер, экспорт файлом); опыт, уровень и инвентарь — у хоста, чтобы не подделывать.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { ITEMS, MODS, RAD_MAX, type Inv, type Mods, type JobState, type BaseSave, type LegendsSave, type HeroStats, type Prog, type PowerSuit } from '@db/shared';
import type { VaultsSave } from './vaults/VaultsController.ts';

export const SAVE_VERSION = 1;
export interface CharSave { v: number; name: string; xp: number; inv: Inv; looted: string[]; /** ящики, из которых взяли не всё: остаток */ boxes?: Record<string, Inv>; mods?: Mods; /** ствол в руках и патроны в магазинах */ weapon?: string; mags?: Record<string, number>; /** накопленная радиация 0–1000 */ rads?: number; /** статистика героя для шоу «Счастливый билет» (Ш1) */ stats?: HeroStats; /** прокачка: вложенные очки навыков и перки (чистится при входе — sanitizeProg) */ prog?: Prog; savedAt: string }
export interface WorldSave { /** силовая броня, стоящая в мире */ suits?: PowerSuit[]; v: number; stage: number; flags: Record<string, boolean>; hvat: string; wipe: number; done: boolean; jobs?: JobState[]; /** база: детали и склад */ base?: BaseSave; /** часы долины (А2) */ time?: number; day?: number; /** последний костёр привала (А4) и заданные вопросы */ respawnAt?: string; askedQ?: number[]; /** каркас M6.5 и все его системы */ legends?: LegendsSave; /** убежища 156/174/189/163 (В0–В4) */ vaults?: VaultsSave; savedAt: string }

const okId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{8,40}$/i.test(id);

function stamp() {
  return new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  try { process.kill(pid, 0); return true; } catch (e: any) { return e?.code === 'EPERM'; }
}

/** Блокировка папки сохранений от одновременного запуска второго игрового сервера */
export function acquireSaveLock(dir: string): () => void {
  mkdirSync(dir, { recursive: true });
  const lockFile = join(dir, '.lock');
  if (existsSync(lockFile)) {
    try {
      const prev = JSON.parse(readFileSync(lockFile, 'utf8')) as { pid?: number; at?: string };
      if (prev.pid && prev.pid !== process.pid && isPidAlive(prev.pid)) {
        throw new Error(`Сервер уже запущен с этой папкой сохранений (PID ${prev.pid}, с ${prev.at ?? '?'})`);
      }
    } catch (e: any) {
      if (String(e?.message ?? '').includes('Сервер уже запущен')) throw e;
    }
  }
  writeFileSync(lockFile, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }, null, 1));
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try {
      if (existsSync(lockFile)) {
        const cur = JSON.parse(readFileSync(lockFile, 'utf8')) as { pid?: number };
        if (cur.pid === process.pid) unlinkSync(lockFile);
      }
    } catch { /* игнорируем при выходе */ }
  };
}

export class Saves {
  static onCorrupt: ((file: string, backup: string, reason: string) => void) | null = null;
  static onSaveStatus: ((ok: boolean, error?: string) => void) | null = null;

  lastSavedAt = 0;
  lastError = '';
  errorCount = 0;

  constructor(public dir: string) { mkdirSync(join(dir, 'characters'), { recursive: true }); }

  private quarantine(file: string, reason: string) {
    if (!existsSync(file)) return;
    const base = basename(file, '.json');
    let backup = join(dirname(file), `${base}.corrupt-${stamp()}.json`);
    for (let i = 2; existsSync(backup); i++) backup = join(dirname(file), `${base}.corrupt-${stamp()}-${i}.json`);
    try {
      renameSync(file, backup);
      console.warn(`[сохранения] файл ${file} не прочитан (${reason}), отложен как ${backup}`);
      Saves.onCorrupt?.(file, backup, reason);
    } catch (e) {
      console.warn('[сохранения] не удалось отложить битый файл', file, e);
    }
  }

  private read<T>(file: string): T | null {
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as T;
    } catch (e) {
      console.warn('[сохранения] повреждён файл', file, e);
      this.quarantine(file, 'повреждён JSON');
      return null;
    }
  }

  /** Запись атомарно: во временный файл и переименование — выключение посреди записи не портит сейв */
  private write(file: string, data: unknown) {
    try {
      const tmp = file + '.tmp';
      writeFileSync(tmp, JSON.stringify(data, null, 1));
      renameSync(tmp, file);
      this.lastSavedAt = Date.now();
      this.lastError = '';
    } catch (e: any) {
      this.errorCount++;
      this.lastError = String(e?.message ?? e);
      Saves.onSaveStatus?.(false, this.lastError);
      throw e;
    }
  }

  loadChar(id: unknown): CharSave | null {
    if (!okId(id)) return null;
    const file = join(this.dir, 'characters', `${id}.json`);
    const c = this.read<CharSave>(file);
    if (!c) return null;
    if (c.v !== SAVE_VERSION) {
      this.quarantine(file, `версия ${c.v} != ${SAVE_VERSION}`);
      return null;
    }
    // предметы из старых версий, которых больше нет, — выбрасываем; крышкам даём лимит до 999 999
    const inv: Inv = {};
    for (const [k, n] of Object.entries(c.inv ?? {})) {
      if (ITEMS[k] && Number.isInteger(n) && n > 0) inv[k] = Math.min(n, k === 'caps' ? 999_999 : 9999);
    }
    // моды — только известные и в своём слоте
    const mods: Mods = {};
    for (const [slot, mid] of Object.entries(c.mods ?? {})) if (MODS[mid as string]?.slot === slot) (mods as Record<string, string>)[slot] = mid as string;
    return { ...c, xp: Math.max(0, Math.floor(+c.xp || 0)), rads: Math.max(0, Math.min(RAD_MAX, Math.round(+(c.rads ?? 0) || 0))), inv, looted: Array.isArray(c.looted) ? c.looted.map(String) : [], boxes: c.boxes && typeof c.boxes === 'object' ? c.boxes : {}, mods };
  }

  saveChar(id: unknown, c: Omit<CharSave, 'v' | 'savedAt'>) {
    if (okId(id)) this.write(join(this.dir, 'characters', `${id}.json`), { v: SAVE_VERSION, ...c, savedAt: new Date().toISOString() });
  }

  loadWorld(): WorldSave | null {
    const file = join(this.dir, 'world.json');
    const w = this.read<WorldSave>(file);
    if (!w) return null;
    if (w.v !== SAVE_VERSION) {
      this.quarantine(file, `версия ${w.v} != ${SAVE_VERSION}`);
      return null;
    }
    return w;
  }

  /** Список всех сохранённых жителей (без карантина и .tmp) */
  listChars(): { heroId: string; data: CharSave }[] {
    const cdir = join(this.dir, 'characters');
    if (!existsSync(cdir)) return [];
    const out: { heroId: string; data: CharSave }[] = [];
    for (const f of readdirSync(cdir)) {
      if (!f.endsWith('.json') || f.includes('.corrupt-')) continue;
      const heroId = f.slice(0, -5);
      if (!okId(heroId)) continue;
      try {
        const raw = JSON.parse(readFileSync(join(cdir, f), 'utf8')) as CharSave;
        if (raw && raw.v === SAVE_VERSION) out.push({ heroId, data: raw });
      } catch { /* не трогаем чужие битые файлы при листинге */ }
    }
    return out;
  }

  /** «Начать заново»: файлы не стираются, а уходят в архив/<дата и время>. world=false — только житель (его попросил гость, мир чужой) */
  archive(id: unknown, world: boolean): string {
    const base = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-'); let name = base; for (let i = 2; existsSync(join(this.dir, 'архив', name)); i++) name = `${base}-${i}`;
    const to = join(this.dir, 'архив', name), files = [...(okId(id) ? [join('characters', `${id}.json`)] : []), ...(world ? ['world.json', 'klod.json'] : [])].filter(f => existsSync(join(this.dir, f)));
    if (!files.length) return ''; mkdirSync(join(to, 'characters'), { recursive: true });
    for (const f of files) renameSync(join(this.dir, f), join(to, f)); return to;
  }

  saveWorld(w: Omit<WorldSave, 'v' | 'savedAt'>) {
    this.write(join(this.dir, 'world.json'), { v: SAVE_VERSION, ...w, savedAt: new Date().toISOString() });
  }
}
