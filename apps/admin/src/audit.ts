// Журнал действий «Админки»: saves/admin/audit.jsonl (docs/admin/README.md §4.8).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AuditEntry } from '@db/shared';

function sanitizeParams(params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (/secret|token|password|pipKey|heroId/i.test(k)) out[k] = '[скрыто]';
    else out[k] = v;
  }
  return out;
}

export class AuditLog {
  private file: string;
  private mem: AuditEntry[] = [];

  constructor(adminDir: string) {
    this.file = join(adminDir, 'audit.jsonl');
    this.loadTail();
  }

  private loadTail() {
    if (!existsSync(this.file)) return;
    try {
      const lines = readFileSync(this.file, 'utf8').trim().split('\n').slice(-500);
      for (const l of lines) {
        if (!l.trim()) continue;
        try { this.mem.push(JSON.parse(l) as AuditEntry); } catch {}
      }
    } catch {}
  }

  append(entry: AuditEntry) {
    const clean: AuditEntry = { ...entry, params: sanitizeParams(entry.params) };
    this.mem.push(clean);
    if (this.mem.length > 500) this.mem.shift();
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      appendFileSync(this.file, JSON.stringify(clean) + '\n');
    } catch (e) {
      console.warn('[админка] не удалось записать audit.jsonl', e);
    }
  }

  tail(n = 200): AuditEntry[] {
    return this.mem.slice(-Math.max(1, Math.min(500, n)));
  }
}
