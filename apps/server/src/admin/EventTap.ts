// Журнал событий игры и журнал действий админки (audit.jsonl).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type EventKind = 'join' | 'leave' | 'down' | 'up' | 'dead' | 'respawn' | 'level' | 'perk' | 'stage' | 'event' | 'save' | 'saveError' | 'admin' | 'warn';
export interface FeedEvent { seq: number; at: number; kind: EventKind; text: string }

export interface AuditEntry { at: number; action: string; params?: unknown; ok: boolean; summary: string; ms: number }

const MAX_EVENTS = 500;
const events: FeedEvent[] = [];
let seq = 0;

export function pushEvent(kind: EventKind, text: string) {
  events.push({ seq: ++seq, at: Date.now(), kind, text });
  if (events.length > MAX_EVENTS) events.shift();
}

export function listEvents(n = 150, kind?: EventKind | 'all'): FeedEvent[] {
  const src = kind && kind !== 'all' ? events.filter(e => e.kind === kind) : events;
  return src.slice(-Math.max(1, Math.min(MAX_EVENTS, n)));
}

export function recordAudit(saveDir: string | null, entry: AuditEntry) {
  if (!saveDir) return;
  try {
    const dir = join(saveDir, 'admin');
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, 'audit.jsonl'), JSON.stringify(entry) + '\n', 'utf8');
  } catch { /* не роняем команду из-за аудита */ }
}

export function readAudit(saveDir: string | null, n = 150): AuditEntry[] {
  if (!saveDir) return [];
  const file = join(saveDir, 'admin', 'audit.jsonl');
  if (!existsSync(file)) return [];
  try {
    const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/).filter(Boolean);
    return lines.slice(-n).map(l => JSON.parse(l) as AuditEntry).reverse();
  } catch { return []; }
}
