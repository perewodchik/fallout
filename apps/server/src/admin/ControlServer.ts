// Канал управления игрового сервера: ws://127.0.0.1:7781 (docs/admin/README.md §3.3, §7.2).
// Слушает ТОЛЬКО 127.0.0.1, отклоняет браузерный Origin, требует секрет в первом сообщении.
import { createServer, type IncomingMessage } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import { CONTROL_PORT, type AdminRole, type GameLinkState } from '@db/shared';
import { WorldRoom } from '../WorldRoom.ts';
import { SAVE_VERSION } from '../persistence.ts';
import { adminRuntime, buildMap, buildPlayerRow, buildStatus, executeAdminOp } from './AdminOps.ts';
import { eventTap } from './EventTap.ts';
import { logTap } from './LogTap.ts';

interface Peer {
  ws: WebSocket;
  authed: boolean;
  subLogs: boolean;
  mapLevel: number | null;
  lastPlayersJson: string;
}

export function ensureControlSecret(saveDir: string | null): { secret: string; path: string } {
  const dir = saveDir ? join(saveDir, 'admin') : join(tmpdir(), 'dust-buddies-admin');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'secret');
  if (existsSync(file)) {
    const existing = readFileSync(file, 'utf8').trim();
    if (/^[a-f0-9]{64}$/i.test(existing)) return { secret: existing, path: file };
  }
  const secret = randomBytes(32).toString('hex');
  writeFileSync(file, secret + '\n', { mode: 0o600 });
  return { secret, path: file };
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export class ControlServer {
  private http = createServer((_req, res) => { res.statusCode = 404; res.end(); });
  private wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
  private peers = new Set<Peer>();
  private secret = '';
  private port: number;
  private unsubEv: (() => void) | null = null;
  private unsubLog: (() => void) | null = null;
  private statusTimer: NodeJS.Timeout | null = null;
  private playersTimer: NodeJS.Timeout | null = null;
  private mapTimer: NodeJS.Timeout | null = null;
  private lastGameState: GameLinkState['state'] = 'sleep';

  constructor(port = Number(process.env.CONTROL_PORT || CONTROL_PORT)) {
    this.port = port;
  }

  async start(saveDir: string | null): Promise<{ port: number; secretPath: string }> {
    const { secret, path } = ensureControlSecret(saveDir);
    this.secret = secret;

    this.http.on('upgrade', (req: IncomingMessage, socket, head) => {
      // Защита от DNS-rebinding и запросов из чужих страниц браузера
      const host = String(req.headers.host ?? '');
      const origin = req.headers.origin;
      const validHost = host === `127.0.0.1:${this.port}` || host === `localhost:${this.port}`;
      if (origin || !validHost) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      this.wss.handleUpgrade(req, socket, head, ws => this.onConnect(ws));
    });

    await new Promise<void>((resolve, reject) => {
      this.http.once('error', reject);
      this.http.listen(this.port, '127.0.0.1', () => {
        this.http.off('error', reject);
        resolve();
      });
    });

    this.unsubEv = eventTap.subscribe(ev => this.broadcastAuthed({ t: 'event', d: ev }));
    this.unsubLog = logTap.subscribe(line => {
      for (const p of this.peers) if (p.authed && p.subLogs) this.send(p.ws, { t: 'log', d: line });
    });

    adminRuntime.onGameState = (state, reason) => {
      this.lastGameState = state;
      this.broadcastAuthed({ t: 'game', d: { state, ...(reason ? { reason } : {}) } });
    };

    // Поток статуса (1/с) и авто-отслеживание sleep/up
    this.statusTimer = setInterval(() => {
      if (!this.peers.size) return;
      const curState: GameLinkState['state'] = adminRuntime.reloading ? 'reloading' : WorldRoom.live ? 'up' : 'sleep';
      if (curState !== this.lastGameState) {
        this.lastGameState = curState;
        this.broadcastAuthed({ t: 'game', d: { state: curState } });
      }
      this.broadcastAuthed({ t: 'status', d: buildStatus() });
    }, 1000);

    // Поток игроков (до 4/с, только при изменении)
    this.playersTimer = setInterval(() => {
      if (!this.peers.size) return;
      const room = WorldRoom.live;
      const rows = room ? [...room.players.values()].map(p => buildPlayerRow(room, p)) : [];
      const json = JSON.stringify(rows);
      for (const p of this.peers) {
        if (p.authed && p.lastPlayersJson !== json) {
          p.lastPlayersJson = json;
          this.send(p.ws, { t: 'players', d: rows });
        }
      }
    }, 250);

    // Поток карты (5/с, только подписчикам)
    this.mapTimer = setInterval(() => {
      const room = WorldRoom.live;
      if (!room) return;
      for (const p of this.peers) {
        if (p.authed && p.mapLevel !== null) {
          this.send(p.ws, { t: 'map', d: buildMap(room, p.mapLevel) });
        }
      }
    }, 200);

    return { port: this.port, secretPath: path };
  }

  private onConnect(ws: WebSocket) {
    const peer: Peer = { ws, authed: false, subLogs: false, mapLevel: null, lastPlayersJson: '' };
    this.peers.add(peer);

    const authTimeout = setTimeout(() => {
      if (!peer.authed) ws.close(4401, 'auth timeout');
    }, 5000);

    ws.on('message', async raw => {
      let msg: any;
      try { msg = JSON.parse(String(raw)); } catch { return; }

      if (!peer.authed) {
        if (msg?.t !== 'hello' || typeof msg?.secret !== 'string' || !safeEqual(msg.secret, this.secret)) {
          setTimeout(() => ws.close(4401, 'bad secret'), 1000);
          return;
        }
        clearTimeout(authTimeout);
        peer.authed = true;
        this.send(ws, {
          t: 'hello',
          ok: true,
          game: {
            build: WorldRoom.build || 'dev',
            code: WorldRoom.code,
            saveVersion: SAVE_VERSION,
          },
        });
        const curState: GameLinkState['state'] = adminRuntime.reloading ? 'reloading' : WorldRoom.live ? 'up' : 'sleep';
        this.send(ws, { t: 'game', d: { state: curState } });
        this.send(ws, { t: 'status', d: buildStatus() });
        const room = WorldRoom.live;
        const rows = room ? [...room.players.values()].map(p => buildPlayerRow(room, p)) : [];
        peer.lastPlayersJson = JSON.stringify(rows);
        this.send(ws, { t: 'players', d: rows });
        return;
      }

      if (msg?.t === 'sub' && Array.isArray(msg.topics)) {
        peer.subLogs = msg.topics.includes('logs');
        const mapTopic = msg.topics.find((t: unknown) => typeof t === 'string' && t.startsWith('map:')) as string | undefined;
        peer.mapLevel = mapTopic ? Number(mapTopic.slice(4)) : null;
        if (Number.isNaN(peer.mapLevel)) peer.mapLevel = null;
        return;
      }

      if (msg?.t === 'rpc' && typeof msg.id === 'string' && typeof msg.method === 'string') {
        const role: AdminRole = msg.role === 'helper' || msg.role === 'viewer' ? msg.role : 'owner';
        const device = typeof msg.device === 'string' ? msg.device : 'Админка';
        const params = msg.params && typeof msg.params === 'object' ? msg.params : {};
        const res = await executeAdminOp(msg.method, params, { role, device });
        this.send(ws, { t: 'rpc', id: msg.id, res });
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      this.peers.delete(peer);
    });
  }

  private send(ws: WebSocket, obj: unknown) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
  }

  private broadcastAuthed(obj: unknown) {
    const data = JSON.stringify(obj);
    for (const p of this.peers) {
      if (p.authed && p.ws.readyState === p.ws.OPEN) p.ws.send(data);
    }
  }

  async stop() {
    if (this.statusTimer) clearInterval(this.statusTimer);
    if (this.playersTimer) clearInterval(this.playersTimer);
    if (this.mapTimer) clearInterval(this.mapTimer);
    this.unsubEv?.();
    this.unsubLog?.();
    adminRuntime.onGameState = null;
    for (const p of this.peers) p.ws.close(1001, 'shutdown');
    this.peers.clear();
    await new Promise<void>(resolve => this.http.close(() => resolve()));
  }
}
