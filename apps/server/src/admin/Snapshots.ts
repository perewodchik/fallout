// Снимки сохранений (saves/snapshots/): создание, список, переименование, удаление, откат и новая игра.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { levelOf } from '@db/shared';
import { SAVE_VERSION, type CharSave, type WorldSave } from '../persistence.ts';

export type SnapKind = 'manual' | 'auto-start' | 'auto-hour' | 'before-load' | 'before-new' | 'before-stage' | 'before-flags';

export interface SnapHero {
  heroTag: string;
  name: string;
  level: number;
  caps: number;
}

export interface SnapMeta {
  id: string;
  label: string;
  kind: SnapKind;
  at: number;
  by: string;
  saveVersion: number;
  stage: number;
  chapter: 1 | 2;
  worldDay: number;
  worldTime: number;
  heroes: SnapHero[];
  bytes: number;
}

const MAX_AUTO = 30;
const MAX_BYTES = 500 * 1024 * 1024;
const SAFE_ID = /^[a-z0-9а-яё_-]{4,80}$/i;

export const heroTag = (heroId: string) => createHash('sha256').update(heroId).digest('hex').slice(0, 8);

function slug(label: string): string {
  return label.trim().toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 32) || 'snap';
}

function dirBytes(dir: string): number {
  if (!existsSync(dir)) return 0;
  let sum = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    sum += e.isDirectory() ? dirBytes(p) : statSync(p).size;
  }
  return sum;
}

function readJson<T>(file: string): T | null {
  try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : null; } catch { return null; }
}

export function snapshotsDir(saveDir: string): string {
  return join(saveDir, 'snapshots');
}

export function createSnapshot(
  saveDir: string,
  opts: { label?: string; kind?: SnapKind; by?: string; stage?: number; chapter?: 1 | 2; worldDay?: number; worldTime?: number } = {},
): SnapMeta {
  const root = snapshotsDir(saveDir);
  mkdirSync(root, { recursive: true });
  const now = new Date();
  const ts = now.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
  const kind: SnapKind = opts.kind ?? 'manual';
  const label = (opts.label ?? (kind === 'manual' ? 'Ручной снимок' : kind)).trim().slice(0, 80) || 'Снимок';
  let id = `${ts}__${slug(label)}`;
  for (let i = 2; existsSync(join(root, id)); i++) id = `${ts}__${slug(label)}-${i}`;

  const dst = join(root, id);
  const dstChars = join(dst, 'characters');
  mkdirSync(dstChars, { recursive: true });

  const worldFile = join(saveDir, 'world.json');
  const world = readJson<WorldSave>(worldFile);
  if (existsSync(worldFile)) copyFileSync(worldFile, join(dst, 'world.json'));
  const klodFile = join(saveDir, 'klod.json');
  if (existsSync(klodFile)) copyFileSync(klodFile, join(dst, 'klod.json'));

  const heroes: SnapHero[] = [];
  const charsDir = join(saveDir, 'characters');
  if (existsSync(charsDir)) {
    for (const f of readdirSync(charsDir)) {
      if (!f.endsWith('.json') || f.includes('.corrupt-')) continue;
      copyFileSync(join(charsDir, f), join(dstChars, f));
      const c = readJson<CharSave>(join(charsDir, f));
      if (c) {
        heroes.push({
          heroTag: heroTag(f.slice(0, -5)),
          name: c.name || 'Житель',
          level: levelOf(c.xp ?? 0),
          caps: c.inv?.caps ?? 0,
        });
      }
    }
  }

  const stage = opts.stage ?? world?.stage ?? 0;
  const meta: SnapMeta = {
    id,
    label,
    kind,
    at: now.getTime(),
    by: opts.by ?? 'Админка',
    saveVersion: world?.v ?? SAVE_VERSION,
    stage,
    chapter: opts.chapter ?? (stage >= 8 ? 2 : 1),
    worldDay: opts.worldDay ?? world?.day ?? 1,
    worldTime: opts.worldTime ?? world?.time ?? 480,
    heroes,
    bytes: 0,
  };
  writeFileSync(join(dst, 'meta.json'), JSON.stringify(meta, null, 2));
  meta.bytes = dirBytes(dst);
  writeFileSync(join(dst, 'meta.json'), JSON.stringify(meta, null, 2));
  pruneAutoSnapshots(saveDir);
  return meta;
}

export function listSnapshots(saveDir: string): { items: SnapMeta[]; totalBytes: number } {
  const root = snapshotsDir(saveDir);
  if (!existsSync(root)) return { items: [], totalBytes: 0 };
  const items: SnapMeta[] = [];
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const m = readJson<SnapMeta>(join(root, e.name, 'meta.json'));
    if (m) items.push({ ...m, id: e.name, bytes: m.bytes || dirBytes(join(root, e.name)) });
  }
  items.sort((a, b) => b.at - a.at);
  return { items, totalBytes: items.reduce((s, x) => s + x.bytes, 0) };
}

export function renameSnapshot(saveDir: string, id: string, label: string): SnapMeta | null {
  if (!SAFE_ID.test(id)) return null;
  const file = join(snapshotsDir(saveDir), id, 'meta.json');
  const m = readJson<SnapMeta>(file);
  if (!m) return null;
  const next = label.trim().slice(0, 80);
  if (!next) return null;
  m.label = next;
  writeFileSync(file, JSON.stringify(m, null, 2));
  return m;
}

export function deleteSnapshot(saveDir: string, id: string): boolean {
  if (!SAFE_ID.test(id)) return false;
  const dir = join(snapshotsDir(saveDir), id);
  if (!existsSync(dir)) return false;
  rmSync(dir, { recursive: true, force: true });
  return true;
}

export function restoreSnapshot(saveDir: string, id: string): { ok: boolean; error?: string; meta?: SnapMeta } {
  if (!SAFE_ID.test(id)) return { ok: false, error: 'Некорректный идентификатор снимка' };
  const src = join(snapshotsDir(saveDir), id);
  const meta = readJson<SnapMeta>(join(src, 'meta.json'));
  if (!meta) return { ok: false, error: 'Снимок не найден' };
  if (meta.saveVersion !== SAVE_VERSION) {
    return { ok: false, error: `Версия снимка (${meta.saveVersion}) не совпадает с текущей (${SAVE_VERSION})` };
  }
  const srcWorld = join(src, 'world.json');
  if (existsSync(srcWorld)) copyFileSync(srcWorld, join(saveDir, 'world.json'));
  const srcKlod = join(src, 'klod.json');
  if (existsSync(srcKlod)) copyFileSync(srcKlod, join(saveDir, 'klod.json'));

  const srcChars = join(src, 'characters');
  const dstChars = join(saveDir, 'characters');
  mkdirSync(dstChars, { recursive: true });
  if (existsSync(srcChars)) {
    for (const f of readdirSync(srcChars)) {
      if (!f.endsWith('.json')) continue;
      copyFileSync(join(srcChars, f), join(dstChars, f));
    }
  }
  return { ok: true, meta };
}

export function clearForNewGame(saveDir: string, keepHeroes: boolean) {
  for (const f of ['world.json', 'klod.json']) {
    const p = join(saveDir, f);
    if (existsSync(p)) unlinkSync(p);
  }
  if (!keepHeroes) {
    const charsDir = join(saveDir, 'characters');
    if (existsSync(charsDir)) {
      for (const f of readdirSync(charsDir)) {
        if (f.endsWith('.json')) unlinkSync(join(charsDir, f));
      }
    }
  }
}

export function pruneAutoSnapshots(saveDir: string) {
  const { items } = listSnapshots(saveDir);
  const autos = items.filter(x => x.kind !== 'manual');
  let total = items.reduce((s, x) => s + x.bytes, 0);
  // самые старые в конце
  while (autos.length > MAX_AUTO || (total > MAX_BYTES && autos.length > 1)) {
    const old = autos.pop()!;
    deleteSnapshot(saveDir, old.id);
    total -= old.bytes;
  }
}
