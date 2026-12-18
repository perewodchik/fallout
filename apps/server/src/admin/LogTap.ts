// Кольцевой буфер логов сервера для админки: перехватывает console.log/warn/error, не мешая выводу в терминал.
import { format } from 'node:util';

export type LogLevel = 'log' | 'warn' | 'error';
export interface LogLine { seq: number; at: number; level: LogLevel; text: string }

const MAX_LINES = 2000;
const buf: LogLine[] = [];
let seq = 0;
let installed = false;

function push(level: LogLevel, args: unknown[]) {
  const text = format(...args).slice(0, 1200);
  buf.push({ seq: ++seq, at: Date.now(), level, text });
  if (buf.length > MAX_LINES) buf.shift();
}

export function installLogTap() {
  if (installed) return;
  installed = true;
  const origLog = console.log.bind(console);
  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);
  console.log = (...a: unknown[]) => { push('log', a); origLog(...a); };
  console.warn = (...a: unknown[]) => { push('warn', a); origWarn(...a); };
  console.error = (...a: unknown[]) => { push('error', a); origError(...a); };
}

export function tailLogs(n = 200, level?: LogLevel | 'all'): LogLine[] {
  const filtered = level && level !== 'all' ? buf.filter(l => l.level === level || (level === 'warn' && l.level === 'error')) : buf;
  return filtered.slice(-Math.max(1, Math.min(MAX_LINES, n)));
}

export function exportLogsTxt(): string {
  return buf.map(l => `${new Date(l.at).toISOString()} [${l.level.toUpperCase()}] ${l.text}`).join('\n') + '\n';
}
