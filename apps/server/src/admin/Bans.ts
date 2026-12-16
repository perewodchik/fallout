// Список банов и временных запретов на вход (saves/bans.json).
// Хранит только хэш heroId (SHA-256), а не сам ключ жителя.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BanEntry } from '@db/shared';
import { heroHash, heroTag } from './Snapshots.ts';

export class BanList {
  private list: BanEntry[] = [];
  private file: string | null = null;

  bind(saveDir: string | null) {
    this.file = saveDir ? join(saveDir, 'bans.json') : null;
    this.load();
  }

  private load() {
    if (!this.file || !existsSync(this.file)) { this.list = []; return; }
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8'));
      this.list = Array.isArray(raw) ? raw : [];
      this.prune();
    } catch { this.list = []; }
  }

  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify(this.list, null, 2));
    renameSync(tmp, this.file);
  }

  private prune() {
    const now = Date.now();
    const before = this.list.length;
    this.list = this.list.filter(b => !b.until || b.until > now);
    if (this.list.length !== before) this.save();
  }

  all(): BanEntry[] {
    this.prune();
    return this.list.map(b => ({ ...b, heroHash: undefined }));
  }

  add(opts: { heroId?: string; ip?: string; name?: string; reason: string; by: string; minutes?: number }): BanEntry {
    this.prune();
    const entry: BanEntry = {
      id: randomBytes(6).toString('hex'),
      ...(opts.heroId ? { heroHash: heroHash(opts.heroId), heroTag: heroTag(opts.heroId) } : {}),
      ...(opts.ip ? { ip: normalizeIp(opts.ip) } : {}),
      ...(opts.name ? { name: opts.name } : {}),
      reason: (opts.reason || 'Отключён хостом').trim().slice(0, 200),
      by: opts.by || 'Админка',
      at: Date.now(),
      ...(opts.minutes && opts.minutes > 0 ? { until: Date.now() + opts.minutes * 60_000 } : {}),
    };
    this.list.push(entry);
    this.save();
    return { ...entry, heroHash: undefined };
  }

  remove(id: string): boolean {
    const i = this.list.findIndex(b => b.id === id);
    if (i < 0) return false;
    this.list.splice(i, 1);
    this.save();
    return true;
  }

  check(heroId?: string, ip?: string): BanEntry | null {
    this.prune();
    const h = heroId ? heroHash(heroId) : '';
    const nip = ip ? normalizeIp(ip) : '';
    for (const b of this.list) {
      if (h && b.heroHash && b.heroHash === h) return b;
      if (nip && b.ip && b.ip === nip) return b;
    }
    return null;
  }
}

export function normalizeIp(ip: string): string {
  return String(ip || '').replace(/^::ffff:/, '').trim();
}

export const bans = new BanList();
