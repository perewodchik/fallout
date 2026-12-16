// HTTP + WebSocket сервер «Админки» (порт 7780, LAN).
import { createServer, type IncomingMessage } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import { ADMIN_PORT, type RpcResponse } from '@db/shared';
import { AdminAuth, isPrivateIp, normalizeIp, parseCookie } from './auth.ts';
import { AuditLog } from './audit.ts';
import { GameLink } from './gameLink.ts';

interface WsClient {
  ws: WebSocket;
  deviceId: string;
  deviceName: string;
  topics: Set<string>;
}

const READONLY_METHODS = new Set([
  'status.get', 'players.list', 'players.get', 'logs.tail', 'events.since',
  'bans.list', 'snapshot.list', 'snapshot.diff', 'flags.list', 'map.get',
]);

export interface AdminServerOptions {
  saveDir: string | null;
  adminDir: string;
  port?: number;
  bind?: string;
  controlPort?: number;
  distDir?: string;
}

export function createAdminServer(opts: AdminServerOptions) {
  const port = opts.port ?? Number(process.env.ADMIN_PORT || ADMIN_PORT);
  const bind = opts.bind ?? process.env.ADMIN_BIND ?? '0.0.0.0';
  const distDir = opts.distDir ?? fileURLToPath(new URL('../dist', import.meta.url));

  const auth = new AdminAuth(opts.adminDir);
  const audit = new AuditLog(opts.adminDir);
  const link = new GameLink(opts.saveDir, opts.controlPort);

  const app = express();
  const httpServer = createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const clients = new Set<WsClient>();

  // Кэш requestId (идемпотентность 5 минут) и лимитер частоты (10/с, 300/мин на устройство)
  const reqCache = new Map<string, { at: number; res: RpcResponse }>();
  const rateMap = new Map<string, number[]>();

  function checkRate(deviceId: string): boolean {
    const now = Date.now();
    const arr = (rateMap.get(deviceId) ?? []).filter(t => now - t < 60_000);
    const lastSec = arr.filter(t => now - t < 1000).length;
    if (lastSec >= 10 || arr.length >= 300) {
      rateMap.set(deviceId, arr);
      return false;
    }
    arr.push(now);
    rateMap.set(deviceId, arr);
    return true;
  }

  function syncLinkTopics() {
    const merged = new Set<string>();
    for (const c of clients) for (const t of c.topics) merged.add(t);
    link.setTopics(merged);
  }

  function sendWs(ws: WebSocket, msg: unknown) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  }

  function broadcastAll(msg: unknown) {
    const raw = JSON.stringify(msg);
    for (const c of clients) if (c.ws.readyState === c.ws.OPEN) c.ws.send(raw);
  }

  link.onGame = s => broadcastAll({ t: 'game', d: s });
  link.onStatus = s => broadcastAll({ t: 'status', d: s });
  link.onPlayers = p => broadcastAll({ t: 'players', d: p });
  link.onEvent = e => broadcastAll({ t: 'event', d: e });
  link.onLog = l => {
    const raw = JSON.stringify({ t: 'log', d: l });
    for (const c of clients) if (c.topics.has('logs') && c.ws.readyState === c.ws.OPEN) c.ws.send(raw);
  };
  link.onMap = m => {
    const topic = `map:${m.level}`;
    const raw = JSON.stringify({ t: 'map', d: m });
    for (const c of clients) if (c.topics.has(topic) && c.ws.readyState === c.ws.OPEN) c.ws.send(raw);
  };

  // 1. Только частные адреса (403 для остальных)
  app.use((req, res, next) => {
    if (!isPrivateIp(req.socket.remoteAddress)) {
      res.status(403).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  const getDevice = (req: IncomingMessage) => auth.authenticate(parseCookie(req.headers.cookie, 'db_admin'), req.socket.remoteAddress ?? '');

  // Проверка сессии (без 401 — чтобы страница знала, показывать экран входа или панель)
  app.get('/api/session', (req, res) => {
    const dev = getDevice(req);
    if (!dev) {
      res.json({ authed: false, game: link.gameState });
      return;
    }
    res.json({
      authed: true,
      device: { id: dev.id, name: dev.name, role: dev.role },
      csrf: dev.csrf,
      game: link.gameState,
    });
  });

  // Сопряжение устройства по QR-токену или 6 цифрам
  app.post('/api/pair', (req, res) => {
    const code = String(req.body?.code ?? '');
    const deviceName = String(req.body?.deviceName ?? 'Устройство');
    const out = auth.pair(code, deviceName, req.socket.remoteAddress ?? '');
    if (!out.ok) {
      res.status(out.status).json({ ok: false, error: out.message });
      return;
    }
    const secure = req.socket && (req.socket as any).encrypted ? '; Secure' : '';
    res.setHeader('Set-Cookie', `db_admin=${out.cookieToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}`);
    res.json({ ok: true, device: out.device, csrf: out.csrf });
  });

  app.post('/api/logout', (_req, res) => {
    res.setHeader('Set-Cookie', 'db_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    res.json({ ok: true });
  });

  // Авторизация для всех остальных /api/*
  app.use('/api', (req, res, next) => {
    const dev = getDevice(req);
    if (!dev) {
      res.status(401).json({ ok: false, error: { code: 'DENIED_ROLE', message: 'Требуется вход' } });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const csrf = String(req.headers['x-admin-csrf'] ?? '');
      if (csrf !== dev.csrf) {
        res.status(403).json({ ok: false, error: { code: 'DENIED_ROLE', message: 'Неверный CSRF-токен, обновите страницу' } });
        return;
      }
    }
    (req as any).adminDevice = dev;
    next();
  });

  app.get('/api/devices', (req, res) => {
    const dev = (req as any).adminDevice;
    res.json({ ok: true, devices: auth.listDevices(dev.id) });
  });

  app.post('/api/devices/pair', (_req, res) => {
    const code = auth.createPairCode('owner');
    res.json({ ok: true, token: code.token, pin: code.pin, expiresAt: code.expiresAt });
  });

  app.delete('/api/devices/:id', (req, res) => {
    const removed = auth.revoke(req.params.id);
    if (!removed) { res.status(404).json({ ok: false, error: 'Устройство не найдено' }); return; }
    for (const c of clients) if (c.deviceId === removed.id) c.ws.close(4001, 'revoked');
    res.json({ ok: true });
  });

  app.get('/api/audit', (req, res) => {
    const n = Number(req.query.n) || 200;
    res.json({ ok: true, entries: audit.tail(n) });
  });

  app.get('/api/logs.txt', async (req, res) => {
    const dev = (req as any).adminDevice;
    const r = await link.rpc('logs.tail', { n: 2000 }, { role: dev.role, device: dev.name });
    if (!r.ok) { res.status(503).type('text/plain').send(r.error.message); return; }
    const lines = (r.result.data as { at: number; level: string; text: string }[] ?? [])
      .map(l => `${new Date(l.at).toISOString()} [${l.level.toUpperCase()}] ${l.text}`)
      .join('\n');
    res.setHeader('Content-Disposition', 'attachment; filename="dust-buddies-logs.txt"');
    res.type('text/plain; charset=utf-8').send(lines);
  });

  // Главный RPC-эндпоинт
  app.post('/api/rpc', async (req, res) => {
    const dev = (req as any).adminDevice;
    const method = String(req.body?.method ?? '');
    const params = req.body?.params && typeof req.body.params === 'object' ? (req.body.params as Record<string, unknown>) : {};
    const requestId = typeof req.body?.requestId === 'string' && req.body.requestId.length >= 6 ? req.body.requestId.slice(0, 64) : '';

    if (!method) {
      res.status(400).json({ ok: false, error: { code: 'INVALID', message: 'Не указан method' } });
      return;
    }

    if (requestId) {
      const cached = reqCache.get(`${dev.id}:${requestId}`);
      if (cached && Date.now() - cached.at < 5 * 60_000) {
        res.json(cached.res);
        return;
      }
    }

    if (!checkRate(dev.id)) {
      res.status(429).json({ ok: false, error: { code: 'RATE', message: 'Слишком много команд, подождите секунду' } });
      return;
    }

    const t0 = Date.now();
    const timeoutMs = method === 'world.reload' || method === 'world.load' || method === 'world.new' ? 40_000 : 5000;
    const out = await link.rpc(method, params, { role: dev.role, device: dev.name }, timeoutMs);
    const ms = Date.now() - t0;

    if (!READONLY_METHODS.has(method)) {
      audit.append({
        at: t0,
        device: dev.name,
        role: dev.role,
        method,
        params,
        ok: out.ok,
        summary: out.ok ? out.result.summary : `${out.error.code}: ${out.error.message}`,
        ms,
      });
    }

    if (requestId) {
      reqCache.set(`${dev.id}:${requestId}`, { at: Date.now(), res: out });
      if (reqCache.size > 500) {
        const cutoff = Date.now() - 5 * 60_000;
        for (const [k, v] of reqCache) if (v.at < cutoff) reqCache.delete(k);
      }
    }

    res.json(out);
  });

  // Статика собранной страницы
  if (existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(join(distDir, 'index.html')));
  } else {
    app.get('/', (_req, res) => res.type('text/plain; charset=utf-8').send('Страница админки не собрана: выполните npm run admin:build (или npm run admin:dev для разработки).'));
  }

  // WebSocket /ws
  httpServer.on('upgrade', (req, socket, head) => {
    const url = req.url ?? '';
    if (!url.startsWith('/ws') || !isPrivateIp(req.socket.remoteAddress)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    const dev = getDevice(req);
    if (!dev) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const openForDevice = [...clients].filter(c => c.deviceId === dev.id).length;
    if (openForDevice >= 4) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, ws => {
      const cl: WsClient = { ws, deviceId: dev.id, deviceName: dev.name, topics: new Set() };
      clients.add(cl);
      sendWs(ws, { t: 'game', d: link.gameState });
      if (link.lastStatus) sendWs(ws, { t: 'status', d: link.lastStatus });
      sendWs(ws, { t: 'players', d: link.lastPlayers });

      ws.on('message', async raw => {
        let msg: any;
        try { msg = JSON.parse(String(raw)); } catch { return; }
        if (msg?.t === 'sub') {
          cl.topics.clear();
          if (Array.isArray(msg.topics)) {
            for (const t of msg.topics) if (typeof t === 'string') cl.topics.add(t);
          }
          syncLinkTopics();
          if (Number.isFinite(Number(msg.since))) {
            const evRes = await link.rpc('events.since', { seq: Number(msg.since), limit: 200 }, { role: dev.role, device: dev.name });
            if (evRes.ok && Array.isArray(evRes.result.data)) {
              for (const ev of evRes.result.data) sendWs(ws, { t: 'event', d: ev });
            }
          }
        }
      });

      ws.on('close', () => {
        clients.delete(cl);
        syncLinkTopics();
      });
    });
  });

  return {
    app,
    httpServer,
    auth,
    audit,
    link,
    async start(): Promise<{ port: number }> {
      link.start();
      await new Promise<void>((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, bind, () => {
          httpServer.off('error', reject);
          resolve();
        });
      });
      const addr = httpServer.address();
      return { port: typeof addr === 'object' && addr ? addr.port : port };
    },
    async stop() {
      link.stop();
      for (const c of clients) c.ws.close(1001, 'shutdown');
      clients.clear();
      await new Promise<void>(resolve => httpServer.close(() => resolve()));
    },
  };
}
