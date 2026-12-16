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
app.get('/api/info', (req, res) => { res.set('Access-Control-Allow-Origin', '*'); const hero = typeof req.query.hero === 'string' ? req.query.hero.slice(0, 64) : undefined; res.json({ urls: WorldRoom.urls, code: WorldRoom.code, ...WorldRoom.info(hero) }); });

// какую сборку страницы раздаём: вкладку, открытую до обновления, в мир не пускаем (другая карта и правила — застревания и выстрелы мимо)
if (existsSync(dist)) WorldRoom.build = /assets\/(index-[\w-]+)\.js/.exec(readFileSync(`${dist}/index.html`, 'utf8'))?.[1] ?? '';
WorldRoom.klodOn = !process.env.NO_KLOD;
WorldRoom.prologue = !process.env.START_STAGE || process.env.START_STAGE === 'prologue';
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
