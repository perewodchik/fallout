// Человеческая лента событий мира для «Админки» (кольцевой буфер 500 записей).
import type { FeedEvent, FeedKind } from '@db/shared';

const MAX_EVENTS = 500;

export class EventTap {
  private buf: FeedEvent[] = [];
  private seq = 0;
  private listeners = new Set<(ev: FeedEvent) => void>();

  push(kind: FeedKind, text: string, extra?: { pid?: string; by?: string }): FeedEvent {
    const ev: FeedEvent = {
      seq: ++this.seq,
      at: Date.now(),
      kind,
      text,
      ...(extra?.pid ? { pid: extra.pid } : {}),
      ...(extra?.by ? { by: extra.by } : {}),
    };
    this.buf.push(ev);
    if (this.buf.length > MAX_EVENTS) this.buf.shift();
    for (const fn of this.listeners) fn(ev);
    return ev;
  }

  since(seq = 0, limit = 200): FeedEvent[] {
    const filtered = seq > 0 ? this.buf.filter(e => e.seq > seq) : this.buf;
    return filtered.slice(-Math.max(1, Math.min(MAX_EVENTS, limit)));
  }

  subscribe(fn: (ev: FeedEvent) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
}

export const eventTap = new EventTap();
