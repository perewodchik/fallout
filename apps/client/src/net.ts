// Сеть клиента: подключение к комнате, предсказание своего движения, сверка со снимками сервера, интерполяция напарников.
// Схема и обоснование — docs/03-networking.md
import { Client, type Room } from '@colyseus/sdk';
import { PORT, ROOM, INPUT_DT, INTERP_DELAY_MS, SERVER_HZ, step, spawnState,
  type PState, type Input, type MsgHello, type MsgSnap, type MsgPong, type MsgRoster, type RosterEntry, type JoinOptions, type Anim } from '@db/shared';

export interface Frame { at: number; x: number; y: number; z: number; yaw: number; anim: Anim }
export interface Remote { id: string; frames: Frame[]; view: Frame }
export interface NetStats { rtt: number; jitter: number; snapsPerSec: number; pending: number; corr: number; corrMax: number; sent: number; tick: number }
export interface Sample { mx: number; mz: number; yaw: number; jump: boolean; sprint: boolean; crouch: boolean }

const TICK_MS = 1000 / SERVER_HZ;

/** Адрес сервера: ?server=host:port, иначе тот же хост (клиент раздаёт сервер), а в dev-режиме Vite — порт игры. */
export function serverAddress(): string {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  return location.port === String(PORT) || !import.meta.env.DEV ? location.host : `${location.hostname}:${PORT}`;
}

export class Net {
  room!: Room;
  hello!: MsgHello;
  /** Последнее подтверждённое + предсказанное состояние (истина для логики) */
  me: PState = spawnState(0);
  /** Предыдущее состояние — для плавного рендера между шагами 60 Гц на мониторах 120/144 Гц */
  prev: PState = spawnState(0);
  /** Визуальное смещение после поправки сервера: гасится за ~0,1 с, чтобы не было рывка */
  offset = { x: 0, y: 0, z: 0 };
  anim: Anim = 'idle';
  remotes = new Map<string, Remote>();
  /** Отряд: имена, цвета, внешность (приходит при входе/выходе любого игрока) */
  roster = new Map<string, RosterEntry>();
  rosterVersion = 0;
  onNote: (text: string) => void = () => {};
  stats: NetStats = { rtt: 0, jitter: 0, snapsPerSec: 0, pending: 0, corr: 0, corrMax: 0, sent: 0, tick: 0 };
  onLeave: (reason: string) => void = () => {};
  onFirstSnap: (s: PState) => void = () => {};

  private seq = 0;
  private pending: Input[] = [];
  private outbox: Input[] = [];
  private acc = 0;
  private gotFirst = false;
  private clockOffset: number | null = null;   // локальное время прихода минус время тика сервера (мин. оценка)
  private snapTimes: number[] = [];
  private pingTimer = 0;
  private lastRtt = 0;

  get self() { return this.roster.get(this.room?.sessionId); }

  async connect(opts: JoinOptions) {
    // повторный вход после «Выйти»: начинаем с чистого листа
    this.remotes.clear(); this.roster.clear(); this.pending = []; this.outbox = []; this.lastSent = []; this.ackSeq = 0;
    this.gotFirst = false; this.clockOffset = null; this.offset = { x: 0, y: 0, z: 0 }; this.stats.corrMax = 0;
    const client = new Client(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${serverAddress()}`);
    const helloP = new Promise<MsgHello>((res) => { this.resolveHello = res; });
    this.room = await client.joinOrCreate(ROOM, opts);
    this.room.onMessage('hello', (m: MsgHello) => { this.hello = m; this.resolveHello(m); });
    this.room.onMessage('roster', (m: MsgRoster) => {
      this.roster = new Map(m.players.map(p => [p.id, p])); this.rosterVersion++;
      if (m.note) this.onNote(m.note);
    });
    this.room.onMessage('snap', (m: MsgSnap) => this.onSnap(m));
    this.room.onMessage('pong', (m: MsgPong) => this.onPong(m));
    this.room.onLeave((code: number, reason?: string) => { clearInterval(this.pingTimer); this.onLeave(this.leaving ? 'выход' : reason || `соединение закрыто (${code})`); this.leaving = false; });
    this.pingTimer = window.setInterval(() => this.room.send('ping', { t: performance.now() }), 1000);
    this.hello = await Promise.race([helloP, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('сервер не ответил')), 5000))]);
    return this.hello;
  }
  private resolveHello: (m: MsgHello) => void = () => {};

  private leaving = false;
  leave() { this.leaving = true; clearInterval(this.pingTimer); this.room?.leave(); }

  /** Вызывается каждый кадр: шаги предсказания с фиксированным dt = 1/60, отправка пачки вводов. Возвращает alpha для рендера. */
  update(dtSec: number, sample: Sample): number {
    if (!this.gotFirst) return 1;
    this.acc += Math.min(dtSec, 0.25);
    while (this.acc >= INPUT_DT) {
      this.acc -= INPUT_DT;
      const inp: Input = { seq: ++this.seq, ...sample };
      sample.jump = false;                        // прыжок — одно нажатие, не удержание
      this.prev = this.me;
      this.me = step(this.me, inp, INPUT_DT);
      this.pending.push(inp); this.outbox.push(inp);
    }
    if (this.outbox.length) {
      // к новым вводам добавляем 2 предыдущих неподтверждённых: потеря пакета не даёт рывка (сервер отбрасывает дубли)
      const resend = this.lastSent.filter(i => i.seq > this.ackSeq);
      this.room.send('in', { inputs: [...resend, ...this.outbox] }); this.stats.sent += this.outbox.length;
      this.lastSent = this.outbox.slice(-2); this.outbox = [];
    }
    const k = Math.exp(-dtSec * 12);                // затухание поправки
    this.offset.x *= k; this.offset.y *= k; this.offset.z *= k;
    this.stats.pending = this.pending.length;
    return this.acc / INPUT_DT;
  }
  private ackSeq = 0;
  private lastSent: Input[] = [];

  private onSnap(m: MsgSnap) {
    const now = performance.now();
    this.stats.tick = m.t;
    this.snapTimes.push(now); while (this.snapTimes.length && now - this.snapTimes[0] > 1000) this.snapTimes.shift();
    this.stats.snapsPerSec = this.snapTimes.length;
    // оценка часов сервера: берём минимальную задержку прихода, медленно «отпускаем» вверх (дрейф)
    const off = now - m.t * TICK_MS;
    this.clockOffset = this.clockOffset === null || off < this.clockOffset ? off : this.clockOffset + 0.02;
    const seen = new Set<string>();
    for (const [id, x, y, z, yaw, anim, vx, vy, vz, ground] of m.p) {
      seen.add(id);
      if (id === this.room.sessionId) {
        const ack = m.acks[id] ?? -1; this.ackSeq = ack;
        let s: PState = { x, y, z, vx, vy, vz, yaw, ground: !!ground };
        this.anim = anim;
        if (!this.gotFirst) { this.gotFirst = true; this.me = this.prev = s; this.seq = Math.max(this.seq, ack); this.onFirstSnap(s); continue; }
        // сверка: от состояния сервера заново проигрываем неподтверждённые вводы
        this.pending = this.pending.filter(i => i.seq > ack);
        for (const i of this.pending) s = step(s, i, INPUT_DT);
        const dx = this.me.x - s.x, dy = this.me.y - s.y, dz = this.me.z - s.z, err = Math.hypot(dx, dy, dz);
        this.stats.corr = err; this.stats.corrMax = Math.max(this.stats.corrMax * 0.98, err);
        if (err > 3) { this.offset = { x: 0, y: 0, z: 0 }; }                 // телепорт — без сглаживания
        else if (err > 1e-3) { this.offset.x += dx; this.offset.y += dy; this.offset.z += dz; }
        s.yaw = this.me.yaw;                                                  // взгляд — всегда свой, без отката
        this.prev = { ...s, x: s.x - (this.me.x - this.prev.x), y: s.y - (this.me.y - this.prev.y), z: s.z - (this.me.z - this.prev.z) };
        this.me = s;
        continue;
      }
      let r = this.remotes.get(id);
      const f: Frame = { at: m.t * TICK_MS, x, y, z, yaw, anim };
      if (!r) { r = { id, frames: [], view: { ...f } }; this.remotes.set(id, r); }
      r.frames.push(f); if (r.frames.length > 30) r.frames.shift();
    }
    for (const id of this.remotes.keys()) if (!seen.has(id)) this.remotes.delete(id);
  }

  /** Положение напарников на момент «сейчас − 100 мс» по часам сервера: всегда между двумя настоящими снимками. */
  interpolate() {
    if (this.clockOffset === null) return;
    const t = performance.now() - this.clockOffset - INTERP_DELAY_MS;
    for (const r of this.remotes.values()) {
      const fr = r.frames; if (!fr.length) continue;
      let a = fr[0], b = fr[fr.length - 1];
      if (t <= a.at) { Object.assign(r.view, a); continue; }
      if (t >= b.at) {                                 // снимки опаздывают — короткая экстраполяция, не дальше 150 мс
        const p = fr[fr.length - 2]; const ext = Math.min(t - b.at, 150);
        if (p && b.at > p.at) { const k = ext / (b.at - p.at); r.view = { ...b, x: b.x + (b.x - p.x) * k, z: b.z + (b.z - p.z) * k, y: b.y }; }
        else Object.assign(r.view, b);
        continue;
      }
      for (let i = fr.length - 1; i > 0; i--) if (fr[i - 1].at <= t) { a = fr[i - 1]; b = fr[i]; break; }
      const k = (t - a.at) / (b.at - a.at || 1);
      r.view = { at: t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: lerpAngle(a.yaw, b.yaw, k), anim: k < 0.5 ? a.anim : b.anim };
    }
  }

  private onPong(m: MsgPong) {
    const rtt = performance.now() - m.t;
    this.stats.jitter = this.lastRtt ? this.stats.jitter * 0.8 + Math.abs(rtt - this.lastRtt) * 0.2 : 0;
    this.stats.rtt = this.stats.rtt ? this.stats.rtt * 0.7 + rtt * 0.3 : rtt; this.lastRtt = rtt;
  }
}

export const lerpAngle = (a: number, b: number, k: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
export const net = new Net();
(window as any).__net = net;   // для автотестов и отладки из консоли
