// Точка входа `npm run admin` (порт 7780, QR-код, --open, команды терминала pair / devices).
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { exec } from 'node:child_process';
import { ADMIN_PORT } from '@db/shared';
import { createAdminServer } from './server.ts';

const saveDir = process.env.NO_SAVE
  ? null
  : process.env.SAVE_DIR || fileURLToPath(new URL('../../server/saves', import.meta.url));
const adminDir = saveDir ? join(saveDir, 'admin') : fileURLToPath(new URL('../.admin-data', import.meta.url));
const port = Number(process.env.ADMIN_PORT || ADMIN_PORT);

const rank = (name: string, ip: string) =>
  (/vethernet|wsl|virtual|vmware|vbox|docker|tailscale|zerotier|hamachi|radmin|tap|tun|vpn/i.test(name) ? 10 : 0) +
  (ip.startsWith('169.254.') ? 20 : ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);

const ips = Object.entries(networkInterfaces())
  .flatMap(([name, list]) => (list ?? []).filter(i => i.family === 'IPv4' && !i.internal).map(i => ({ ip: i.address, r: rank(name, i.address) })))
  .sort((a, b) => a.r - b.r)
  .map(i => i.ip);

const srv = createAdminServer({ saveDir, adminDir, port });
await srv.start();

async function printPair(openBrowser = false) {
  const code = srv.auth.createPairCode('owner');
  const localUrl = `http://127.0.0.1:${port}/#pair=${code.token}`;
  const lanUrl = ips[0] ? `http://${ips[0]}:${port}/#pair=${code.token}` : localUrl;
  console.log(`\n  Код сопряжения (живёт 5 мин, одноразовый):`);
  console.log(`  6 цифр:          ${code.pin.slice(0, 3)} ${code.pin.slice(3)}`);
  console.log(`  На этом ПК:      ${localUrl}`);
  if (ips[0]) console.log(`  В Wi-Fi (QR):    ${lanUrl}`);
  if (!process.env.NO_QR) {
    try {
      const qr = (await import('qrcode-terminal')).default;
      qr.generate(lanUrl, { small: true });
    } catch {}
  }
  if (openBrowser) {
    const cmd = process.platform === 'win32'
      ? `start "" "${localUrl}"`
      : process.platform === 'darwin'
        ? `open "${localUrl}"`
        : `xdg-open "${localUrl}"`;
    exec(cmd, () => {});
  }
}

console.log(`\n  DUST BUDDIES — Админка запущена на порту ${port}`);
console.log(`  Если телефон не открывает страницу — разрешите Node.js в брандмауэре Windows для частных сетей.`);
console.log(`  Команды терминала: pair | devices | devices revoke <имя|id>`);

await printPair(process.argv.includes('--open'));

if (process.stdin.isTTY) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.on('line', async line => {
    const parts = line.trim().split(/\s+/);
    const cmd = parts[0]?.toLowerCase();
    if (cmd === 'pair') {
      await printPair(false);
    } else if (cmd === 'devices' && parts[1] === 'revoke' && parts[2]) {
      const removed = srv.auth.revoke(parts.slice(2).join(' '));
      console.log(removed ? `  Отключено устройство: ${removed.name} (${removed.id})` : '  Устройство не найдено.');
    } else if (cmd === 'devices') {
      const list = srv.auth.listDevices();
      if (!list.length) console.log('  Нет подключённых устройств.');
      for (const d of list) {
        console.log(`  - ${d.name} [${d.id}] (${d.role}) — IP ${d.lastIp}, было ${new Date(d.lastSeenAt).toLocaleString('ru-RU')}`);
      }
    }
  });
}

const stop = async () => {
  console.log('\n  Останавливаю админку…');
  await srv.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
