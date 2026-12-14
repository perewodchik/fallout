// Сервер хоста: игровая комната + раздача клиента по локальной сети.  npm run host  →  http://<IP>:7777
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import express from 'express';
import { networkInterfaces } from 'node:os';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PORT, ROOM } from '@db/shared';
import { WorldRoom } from './WorldRoom.ts';

const port = Number(process.env.PORT || PORT);
const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
const ips = Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i!.address);
WorldRoom.urls = ips.map(ip => `http://${ip}:${port}`);

const transport = new WebSocketTransport();
const app = transport.getExpressApp();
if (existsSync(dist)) app.use(express.static(dist));
else app.get('/', (_req, res) => { res.type('text').send('Клиент не собран: выполните npm run build (или npm run dev для разработки).'); });
app.get('/api/info', (_req, res) => { res.set('Access-Control-Allow-Origin', '*'); res.json({ urls: WorldRoom.urls, code: WorldRoom.code }); });

WorldRoom.klodOn = !process.env.NO_KLOD;
const server = new Server({ transport, greet: false });
server.define(ROOM, WorldRoom);
await server.listen(port, '0.0.0.0');
// Ctrl+C — сохранить мир и жителей перед выходом
process.on('SIGINT', async () => { console.log('\n  Сохраняю и выключаюсь…'); await server.gracefullyShutdown(true); process.exit(0); });

console.log(`\n  DUST BUDDIES — сервер хоста запущен (код комнаты ${WorldRoom.code})`);
console.log(`  На этом ПК:      http://localhost:${port}`);
for (const u of WorldRoom.urls) console.log(`  Для напарника:   ${u}`);
if (process.env.LAG_MS) console.log(`  Тестовая задержка: ${process.env.LAG_MS} мс`);
if (WorldRoom.urls[0] && !process.env.NO_QR) {
  try { const qr = (await import('qrcode-terminal')).default; qr.generate(WorldRoom.urls[0], { small: true }); } catch {}
}
