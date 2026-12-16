// Перехват console.log/warn/error в кольцевой буфер для «Админки».
// Вывод в терминал сохраняется как был.
import { format } from 'node:util';
import type { LogLine } from '@db/shared';

const MAX_LINES = 2000;

export class LogTap {
  private buf: LogLine[] = [];
  private seq = 0;
  private installed = false;
  private listeners = new Set<(line: LogLine) => void>();

  install() {
    if (this.installed) return;
    this.installed = true;
    const levels: ('log' | 'warn' | 'error')[] = ['log', 'warn', 'error'];
    for (const level of levels) {
      const orig = console[level].bind(console);
      console[level] = (...args: unknown[]) => {
        orig(...args);
        this.push(level, format(...args));
      };
    }
  }

  push(level: 'log' | 'warn' | 'error', text: string) {
    // На всякий случай скрываем возможные секреты/ключи из строк лога
    const safe = text.replace(/(secret|token|pipKey)["'=:\s]+[a-z0-9_-]{12,}/gi, '$1=[скрыто]');
    const line: LogLine = { seq: ++this.seq, at: Date.now(), level, text: safe.slice(0, 2000) };
    this.buf.push(line);
    if (this.buf.length > MAX_LINES) this.buf.shift();
    for (const fn of this.listeners) fn(line);
  }

  tail(n = 200, level?: 'log' | 'warn' | 'error'): LogLine[] {
    const src = level ? this.buf.filter(l => l.level === level) : this.buf;
    return src.slice(-Math.max(1, Math.min(MAX_LINES, n)));
  }

  subscribe(fn: (line: LogLine) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
}

export const logTap = new LogTap();
