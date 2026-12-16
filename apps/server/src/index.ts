// Сервер хоста: игровая комната + раздача клиента по локальной сети.  npm run host  →  http://<IP>:7777
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express from 'express';
import { networkInterfaces } from 'node:os';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PORT, ROOM } from '@db/shared';
import { WorldRoom } from './WorldRoom.ts';
import { serveVoice } from './Voice.ts';
import { acquireSaveLock, Saves } from './persistence.ts';
import { ControlServer } from './admin/ControlServer.ts';
import { logTap } from './admin/LogTap.ts';
import { eventTap } from './admin/EventTap.ts';
import { bans } from './admin/Bans.ts';
import { createSnapshot, hasSaveData } from './admin/Snapshots.ts';

logTap.install();
let releaseLock: (() => void) | null = null;
if (WorldRoom.saveDir) {
  releaseLock = acquireSaveLock(WorldRoom.saveDir);
  bans.bind(WorldRoom.saveDir);
  Saves.onCorrupt = (file, backup, reason) => {
    eventTap.push('warn', `Сохранение не прочитано (${reason}), отложено как ${backup}`);
  };
  Saves.onSaveStatus = (ok, err) => {
    if (!ok) eventTap.push('saveError', `Ошибка сохранения: ${err ?? 'неизвестно'}`);
  };
  if (hasSaveData(WorldRoom.saveDir)) {
    try { createSnapshot(WorldRoom.saveDir, { kind: 'auto-start', by: 'сервер' }); } catch (e) { console.warn('[сохранения] авто-снимок при запуске не удался', e); }
  }
}

const port = Number(process.env.PORT || PORT);
const dist = process.env.CLIENT_DIST || fileURLToPath(new URL('../../client/dist', import.meta.url));
// домашняя сеть — первой: по этому адресу делается QR-код; виртуальные адаптеры (WSL, VirtualBox, VPN) телефону недоступны — в конец
const rank = (name: string, ip: string) => (/vethernet|wsl|virtual|vmware|vbox|docker|tailscale|zerotier|hamachi|radmin|tap|tun|vpn/i.test(name) ? 10 : 0) + (ip.startsWith('169.254.') ? 20 : ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
const ips = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter(i => i.family === 'IPv4' && !i.internal).map(i => ({ ip: i.address, r: rank(name, i.address) }))).sort((a, b) => a.r - b.r).map(i => i.ip);
WorldRoom.urls = ips.map(ip => `http://${ip}:${port}`);

// по умолчанию молчащего игрока отключают через 6–9 секунд: на слабом ПК столько длится загрузка места, и посреди игры мелькало «НЕТ СВЯЗИ»
const transport = new WebSocketTransport({ pingInterval: 4000, pingMaxRetries: 5 });
const app = transport.getExpressApp();
serveVoice(app);
if (existsSync(dist)) app.use(express.static(dist));
else app.get('/', (_req, res) => { res.type('text').send('Клиент не собран: выполните npm run build (или npm run dev для разработки).'); });
/** Страница открыта на том же ПК, где сервер */
const isHost = (req: { socket: { remoteAddress?: string } }) => { const ip = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, ''); return ip === '::1' || ip.startsWith('127.') || ips.includes(ip); };
app.get('/api/info', (req, res) => { res.set('Access-Control-Allow-Origin', '*'); const hero = typeof req.query.hero === 'string' ? req.query.hero.slice(0, 64) : undefined; res.json({ urls: WorldRoom.urls, code: WorldRoom.code, ...WorldRoom.info(hero), host: isHost(req) }); });
// «Начать заново»: только со страницы самой игры (чужой сайт в соседней вкладке сюда не достучится); мир сбрасывает лишь хозяин ПК, гость — своего жителя
app.post('/api/restart', express.json({ type: () => true, limit: '2kb' }), async (req, res) => {
  const origin = String(req.headers.origin ?? ''); let same = false; try { same = new URL(origin).hostname === new URL(`http://${req.headers.host}`).hostname; } catch { /* нет или кривой адрес страницы */ }
  if (!same) { res.status(403).json({ error: 'Чужая страница' }); return; }
  res.set('Access-Control-Allow-Origin', origin); const hero = req.body?.hero; if (typeof hero !== 'string') { res.status(400).json({ error: 'Не указан житель' }); return; }
  res.json({ error: await WorldRoom.startOver(hero.slice(0, 64), isHost(req)) });
});

// какую сборку страницы раздаём: вкладку, открытую до обновления, в мир не пускаем (другая карта и правила — застревания и выстрелы мимо)
if (existsSync(dist)) WorldRoom.build = /assets\/(index-[\w-]+)\.js/.exec(readFileSync(`${dist}/index.html`, 'utf8'))?.[1] ?? '';
WorldRoom.klodOn = !process.env.NO_KLOD;
WorldRoom.prologue = !process.env.START_STAGE || process.env.START_STAGE === 'prologue';
const server = new Server({ transport, greet: false });
server.define(ROOM, WorldRoom);
await server.listen(port, '0.0.0.0');
let control: ControlServer | null = null;
if (!process.env.NO_ADMIN) {
  control = new ControlServer();
  await control.start(WorldRoom.saveDir);
}
// Ctrl+C — сохранить мир и жителей перед выходом
const shutdown = async () => {
  console.log('\n  Сохраняю и выключаюсь…');
  if (control) await control.stop();
  await server.gracefullyShutdown(true);
  releaseLock?.();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => releaseLock?.());

console.log(`\n  DUST BUDDIES — сервер хоста запущен (код комнаты ${WorldRoom.code})`);
console.log(`  На этом ПК:      http://localhost:${port}`);
for (const u of WorldRoom.urls) console.log(`  Для напарника:   ${u}`);
if (!process.env.NO_ADMIN) console.log(`  Админка:         npm run admin`);
if (process.env.LAG_MS) console.log(`  Тестовая задержка: ${process.env.LAG_MS} мс`);
if (WorldRoom.urls[0] && !process.env.NO_QR) {
  try { const qr = (await import('qrcode-terminal')).default; qr.generate(WorldRoom.urls[0], { small: true }); } catch {}
}
