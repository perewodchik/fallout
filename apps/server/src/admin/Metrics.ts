// Метрики игрового сервера: тики/с, самый долгий тик за минуту, память процесса и аптайм.
export interface ServerMetrics {
  tps: number;
  tickAvgMs: number;
  tickMaxMs: number;
  memMb: number;
  upSec: number;
}

const stamps: number[] = [];
const durs: { at: number; ms: number }[] = [];

export function recordTick(ms: number) {
  const now = Date.now();
  stamps.push(now);
  durs.push({ at: now, ms });
  const cutTps = now - 1000;
  while (stamps.length && stamps[0] < cutTps) stamps.shift();
  const cutMax = now - 60_000;
  while (durs.length && durs[0].at < cutMax) durs.shift();
}

export function readMetrics(): ServerMetrics {
  const now = Date.now();
  const cutTps = now - 1000;
  while (stamps.length && stamps[0] < cutTps) stamps.shift();
  const cutMax = now - 60_000;
  while (durs.length && durs[0].at < cutMax) durs.shift();
  let sum = 0, max = 0;
  for (const d of durs) { sum += d.ms; if (d.ms > max) max = d.ms; }
  return {
    tps: stamps.length,
    tickAvgMs: durs.length ? Math.round((sum / durs.length) * 100) / 100 : 0,
    tickMaxMs: Math.round(max * 100) / 100,
    memMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    upSec: Math.round(process.uptime()),
  };
}
