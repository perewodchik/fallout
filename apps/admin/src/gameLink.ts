// Подключение процесса «Админки» к каналу управления игрового сервера (ws://127.0.0.1:7781).
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import WebSocket from 'ws';
import { CONTROL_PORT, type AdminRole, type FeedEvent, type GameLinkState, type LogLine, type MapView, type PlayerRow, type RpcResponse, type StatusView } from '@db/shared';

interface PendingRpc {
  resolve: (res: RpcResponse) => void;
  timer: NodeJS.Timeout;
}

export class GameLink {
  private ws: WebSocket | null = null;
  private pending = new Map<string, PendingRpc>();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private topics = new Set<string>();

  gameState: GameLinkState = { state: 'down', reason: 'Игровой сервер не запущен' };
  lastStatus: StatusView | null = null;
  lastPlayers: PlayerRow[] = [];

  onGame: (s: GameLinkState) => void = () => {};
  onStatus: (s: StatusView) => void = () => {};
  onPlayers: (p: PlayerRow[]) => void = () => {};
  onEvent: (e: FeedEvent) => void = () => {};
  onLog: (l: LogLine) => void = () => {};
  onMap: (m: MapView) => void = () => {};

  constructor(private saveDir: string | null, private controlPort = Number(process.env.CONTROL_PORT || CONTROL_PORT)) {}

  start() {
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }

  private readSecret(): string | null {
    const file = this.saveDir ? join(this.saveDir, 'admin', 'secret') : join(tmpdir(), 'dust-buddies-admin', 'secret');
    if (!existsSync(file)) return null;
    const s = readFileSync(file, 'utf8').trim();
    return /^[a-f0-9]{64}$/i.test(s) ? s : null;
  }

  private setGame(s: GameLinkState) {
    if (this.gameState.state === s.state && this.gameState.reason === s.reason) return;
    this.gameState = s;
    this.onGame(s);
  }

  private connect() {
    if (this.stopped) return;
    const secret = this.readSecret();
    if (!secret) {
      this.setGame({ state: 'down', reason: 'Игровой сервер ещё не запускался (нет файла секрета)' });
      this.scheduleReconnect();
      return;
    }

    const ws = new WebSocket(`ws://127.0.0.1:${this.controlPort}`);
    this.ws = ws;

    ws.on('open', () => {
      ws.send(JSON.stringify({ t: 'hello', secret, v: 1 }));
    });

    ws.on('message', raw => {
      let msg: any;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (msg.t === 'hello' && msg.ok) {
        if (this.topics.size) this.sendSub();
        return;
      }
      if (msg.t === 'game' && msg.d) { this.setGame(msg.d); return; }
      if (msg.t === 'status' && msg.d) { this.lastStatus = msg.d; this.onStatus(msg.d); return; }
      if (msg.t === 'players' && Array.isArray(msg.d)) { this.lastPlayers = msg.d; this.onPlayers(msg.d); return; }
      if (msg.t === 'event' && msg.d) { this.onEvent(msg.d); return; }
      if (msg.t === 'log' && msg.d) { this.onLog(msg.d); return; }
      if (msg.t === 'map' && msg.d) { this.onMap(msg.d); return; }
      if (msg.t === 'rpc' && typeof msg.id === 'string') {
        const p = this.pending.get(msg.id);
        if (p) {
          clearTimeout(p.timer);
          this.pending.delete(msg.id);
          p.resolve(msg.res);
        }
      }
    });

    ws.on('close', code => {
      if (this.ws === ws) this.ws = null;
      for (const [id, p] of this.pending) {
        clearTimeout(p.timer);
        p.resolve({ ok: false, error: { code: 'GAME_DOWN', message: 'Связь с игровым сервером прервалась' } });
        this.pending.delete(id);
      }
      const reason = code === 4401 ? 'Не совпал секрет (проверьте SAVE_DIR)' : 'Игровой сервер не отвечает';
      this.setGame({ state: 'down', reason });
      this.scheduleReconnect();
    });

    ws.on('error', () => {
      // close обработает переподключение
    });
  }

  private scheduleReconnect() {
    if (this.stopped) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.connect(), 3000);
  }

  setTopics(topics: Iterable<string>) {
    this.topics = new Set(topics);
    this.sendSub();
  }

  private sendSub() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ t: 'sub', topics: [...this.topics] }));
    }
  }

  rpc(method: string, params: Record<string, unknown>, ctx: { role: AdminRole; device: string }, timeoutMs = 5000): Promise<RpcResponse> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve({ ok: false, error: { code: 'GAME_DOWN', message: this.gameState.reason || 'Игровой сервер не отвечает' } });
    }
    const id = randomBytes(8).toString('hex');
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, error: { code: 'TIMEOUT', message: 'Сервер не ответил за 5 с. Результат неизвестен — проверьте карточку.' } });
      }, timeoutMs);
      this.pending.set(id, { resolve, timer });
      this.ws!.send(JSON.stringify({ t: 'rpc', id, method, params, role: ctx.role, device: ctx.device }));
    });
  }
}
