// Снимки сохранений мира (docs/admin/README.md §6.9).
// Копирует world.json, klod.json и characters/*.json атомарно в saves/snapshots/<id>/.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CH1_LAST, levelOf, STAGES, type SnapshotDiff, type SnapshotHeroSummary, type SnapshotKind, type SnapshotMeta } from '@db/shared';
import { SAVE_VERSION, type CharSave, type WorldSave } from '../persistence.ts';

const MAX_AUTO = 30;
const MAX_BYTES = 500 * 1024 * 1024;
const OK_SNAP_ID = /^[a-z0-9_.-]{4,120}$/i;

export function heroTag(heroId: string): string {
  return createHash('sha256').update(heroId).digest('hex').slice(0, 8);
}

export function heroHash(heroId: string): string {
  return createHash('sha256').update(heroId).digest('hex');
}

function slug(label: string): string {
  const s = label.trim().toLowerCase().replace(/[^a-z0-9а-яё_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  // для имени папки оставляем ASCII-безопасный суффикс, чтобы не было проблем с путями/URL
  const ascii = s.replace(/[^a-z0-9_-]/g, '');
  return ascii || 'snap';
}

function stamp() {
  return new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
}

function dirBytes(dir: string): number {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) total += dirBytes(p);
    else if (ent.isFile()) total += statSync(p).size;
  }
  return total;
}

function readJsonSafe<T>(file: string): T | null {
  try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : null; } catch { return null; }
}

function stageInfo(stage: number) {
  const clamped = Math.max(0, Math.min(STAGES.length - 1, stage | 0));
  return {
    id: clamped,
    title: STAGES[clamped]?.title ?? `Стадия ${clamped}`,
    chapter: (clamped > CH1_LAST ? 2 : 1) as 1 | 2,
  };
}

function readHeroesDir(cdir: string): { heroId: string; summary: SnapshotHeroSummary }[] {
  if (!existsSync(cdir)) return [];
  const out: { heroId: string; summary: SnapshotHeroSummary }[] = [];
  for (const f of readdirSync(cdir)) {
    if (!f.endsWith('.json') || f.includes('.corrupt-')) continue;
    const heroId = f.slice(0, -5);
    const c = readJsonSafe<CharSave>(join(cdir, f));
    if (!c || c.v !== SAVE_VERSION) continue;
    out.push({
      heroId,
      summary: {
        heroTag: heroTag(heroId),
        name: c.name || 'Житель',
        level: levelOf(c.xp || 0),
        caps: c.inv?.caps ?? 0,
      },
    });
  }
  return out;
}

export function hasSaveData(saveDir: string): boolean {
  if (existsSync(join(saveDir, 'world.json'))) return true;
  const cdir = join(saveDir, 'characters');
  if (existsSync(cdir)) {
    return readdirSync(cdir).some(f => f.endsWith('.json') && !f.includes('.corrupt-'));
  }
  return false;
}

export function createSnapshot(saveDir: string, opts: { kind: SnapshotKind; label?: string; by?: string }): SnapshotMeta {
  const snapsDir = join(saveDir, 'snapshots');
  mkdirSync(snapsDir, { recursive: true });
  const label = (opts.label ?? defaultLabel(opts.kind)).trim().slice(0, 80) || defaultLabel(opts.kind);
  const base = `${stamp()}__${slug(label)}`;
  let id = base;
  for (let i = 2; existsSync(join(snapsDir, id)); i++) id = `${base}-${i}`;
  const dest = join(snapsDir, id);
  mkdirSync(join(dest, 'characters'), { recursive: true });

  for (const f of ['world.json', 'klod.json']) {
    const src = join(saveDir, f);
    if (existsSync(src)) copyFileSync(src, join(dest, f));
  }
  const cdir = join(saveDir, 'characters');
  if (existsSync(cdir)) {
    for (const f of readdirSync(cdir)) {
      if (!f.endsWith('.json') || f.includes('.corrupt-')) continue;
      copyFileSync(join(cdir, f), join(dest, 'characters', f));
    }
  }

  const w = readJsonSafe<WorldSave>(join(dest, 'world.json'));
  const st = stageInfo(w?.stage ?? 0);
  const heroes = readHeroesDir(join(dest, 'characters')).map(h => h.summary);
  const meta: SnapshotMeta = {
    id,
    label,
    kind: opts.kind,
    at: Date.now(),
    by: opts.by ?? 'сервер',
    saveVersion: w?.v ?? SAVE_VERSION,
    stage: st.id,
    stageTitle: st.title,
    chapter: st.chapter,
    worldDay: w?.day ?? 1,
    worldTime: w?.time ?? 480,
    heroes,
    bytes: 0,
  };
  writeFileSync(join(dest, 'meta.json'), JSON.stringify(meta, null, 2));
  meta.bytes = dirBytes(dest);
  writeFileSync(join(dest, 'meta.json'), JSON.stringify(meta, null, 2));

  pruneAutoSnapshots(saveDir);
  return meta;
}

function defaultLabel(kind: SnapshotKind): string {
  switch (kind) {
    case 'auto-start': return 'При запуске сервера';
    case 'auto-hour': return 'Авто-снимок';
    case 'before-load': return 'Перед загрузкой снимка';
    case 'before-new': return 'Перед новой игрой';
    case 'before-flags': return 'Перед правкой сюжета/флагов';
    default: return 'Ручной снимок';
  }
}

export function listSnapshots(saveDir: string): { list: SnapshotMeta[]; totalBytes: number } {
  const snapsDir = join(saveDir, 'snapshots');
  if (!existsSync(snapsDir)) return { list: [], totalBytes: 0 };
  const list: SnapshotMeta[] = [];
  let totalBytes = 0;
  for (const ent of readdirSync(snapsDir, { withFileTypes: true })) {
    if (!ent.isDirectory() || !OK_SNAP_ID.test(ent.name)) continue;
    const m = readJsonSafe<SnapshotMeta>(join(snapsDir, ent.name, 'meta.json'));
    if (!m) continue;
    list.push(m);
    totalBytes += m.bytes || 0;
  }
  list.sort((a, b) => b.at - a.at);
  return { list, totalBytes };
}

export function getSnapshot(saveDir: string, id: string): SnapshotMeta | null {
  if (!OK_SNAP_ID.test(id)) return null;
  return readJsonSafe<SnapshotMeta>(join(saveDir, 'snapshots', id, 'meta.json'));
}

export function renameSnapshot(saveDir: string, id: string, label: string): SnapshotMeta | null {
  const m = getSnapshot(saveDir, id);
  if (!m) return null;
  const clean = label.trim().slice(0, 80);
  if (!clean) return null;
  m.label = clean;
  writeFileSync(join(saveDir, 'snapshots', id, 'meta.json'), JSON.stringify(m, null, 2));
  return m;
}

export function deleteSnapshot(saveDir: string, id: string): boolean {
  if (!OK_SNAP_ID.test(id)) return false;
  const dir = join(saveDir, 'snapshots', id);
  if (!existsSync(dir)) return false;
  rmSync(dir, { recursive: true, force: true });
  return true;
}

export function diffSnapshot(saveDir: string, id: string): SnapshotDiff | null {
  const snap = getSnapshot(saveDir, id);
  if (!snap) return null;
  const curW = readJsonSafe<WorldSave>(join(saveDir, 'world.json'));
  const currentStage = stageInfo(curW?.stage ?? 0);
  const curHeroes = new Map(readHeroesDir(join(saveDir, 'characters')).map(h => [h.summary.heroTag, h.summary]));
  const snapHeroes = new Map(snap.heroes.map(h => [h.heroTag, h]));
  const allTags = new Set([...curHeroes.keys(), ...snapHeroes.keys()]);
  const heroes: SnapshotDiff['heroes'] = [];
  for (const tag of allTags) {
    const cur = curHeroes.get(tag);
    const tgt = snapHeroes.get(tag);
    if (tgt) {
      heroes.push({
        heroTag: tag,
        name: tgt.name || cur?.name || 'Житель',
        wasLevel: cur?.level ?? 0,
        toLevel: tgt.level,
        wasCaps: cur?.caps ?? 0,
        toCaps: tgt.caps,
      });
    } else if (cur) {
      heroes.push({
        heroTag: tag,
        name: cur.name,
        wasLevel: cur.level,
        toLevel: cur.level,
        wasCaps: cur.caps,
        toCaps: cur.caps,
        onlyInCurrent: true,
      });
    }
  }
  return { snapshot: snap, currentStage, heroes };
}

export function restoreSnapshot(saveDir: string, id: string): { ok: true; meta: SnapshotMeta } | { ok: false; reason: string } {
  const meta = getSnapshot(saveDir, id);
  if (!meta) return { ok: false, reason: 'Снимок не найден' };
  if (meta.saveVersion !== SAVE_VERSION) {
    return { ok: false, reason: `Версия снимка (${meta.saveVersion}) не совпадает с версией сервера (${SAVE_VERSION})` };
  }
  const src = join(saveDir, 'snapshots', id);
  mkdirSync(join(saveDir, 'characters'), { recursive: true });
  // world.json & klod.json
  for (const f of ['world.json', 'klod.json']) {
    const from = join(src, f);
    const to = join(saveDir, f);
    if (existsSync(from)) copyFileSync(from, to);
    else if (existsSync(to)) unlinkSync(to);
  }
  // characters: копируем всех из снимка; новых жителей, которых нет в снимке, не удаляем
  const srcChars = join(src, 'characters');
  if (existsSync(srcChars)) {
    for (const f of readdirSync(srcChars)) {
      if (!f.endsWith('.json') || f.includes('.corrupt-')) continue;
      copyFileSync(join(srcChars, f), join(saveDir, 'characters', f));
    }
  }
  return { ok: true, meta };
}

export function clearWorldForNewGame(saveDir: string, keepHeroes: boolean) {
  for (const f of ['world.json', 'klod.json']) {
    const p = join(saveDir, f);
    if (existsSync(p)) unlinkSync(p);
  }
  if (!keepHeroes) {
    const cdir = join(saveDir, 'characters');
    if (existsSync(cdir)) {
      for (const f of readdirSync(cdir)) {
        if (f.endsWith('.json') && !f.includes('.corrupt-')) unlinkSync(join(cdir, f));
      }
    }
  }
}

function pruneAutoSnapshots(saveDir: string) {
  const { list } = listSnapshots(saveDir);
  const autos = list.filter(s => s.kind !== 'manual'); // от новых к старым
  let totalBytes = list.reduce((a, b) => a + (b.bytes || 0), 0);
  // Сначала по количеству авто (> MAX_AUTO), потом по общему размеру (> MAX_BYTES)
  for (let i = autos.length - 1; i >= 0; i--) {
    const countExcess = i >= MAX_AUTO;
    const sizeExcess = totalBytes > MAX_BYTES;
    if (!countExcess && !sizeExcess) break;
    const s = autos[i];
    deleteSnapshot(saveDir, s.id);
    totalBytes -= s.bytes || 0;
  }
}
