// Метрики игрового тика и процесса сервера.
export class ServerMetrics {
  readonly startedAt = Date.now();
  private tickTimes: number[] = [];
  private tickDurs: { at: number; ms: number }[] = [];

  recordTick(ms: number) {
    const now = performance.now();
    this.tickTimes.push(now);
    while (this.tickTimes.length && now - this.tickTimes[0] > 1000) this.tickTimes.shift();
    this.tickDurs.push({ at: now, ms });
    while (this.tickDurs.length && now - this.tickDurs[0].at > 60_000) this.tickDurs.shift();
  }

  snapshot() {
    const now = performance.now();
    while (this.tickTimes.length && now - this.tickTimes[0] > 1000) this.tickTimes.shift();
    let tickMaxMs = 0;
    for (const d of this.tickDurs) if (d.ms > tickMaxMs) tickMaxMs = d.ms;
    return {
      up: Math.floor((Date.now() - this.startedAt) / 1000),
      tps: this.tickTimes.length,
      tickMaxMs: Math.round(tickMaxMs * 10) / 10,
      memMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    };
  }
}

export const metrics = new ServerMetrics();
