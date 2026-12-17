// E2E админки: настоящая вкладка /admin переносит настоящего игрока в каждое место; страница игры должна увидеть новое место без ошибок.
// Сервер: NO_SAVE=1 GOD_MODE=1 START_STAGE=hub npm run start.  CHANNEL=chrome GPU=1 node apps/client/e2e/admin.mjs [--shots dir]
import { browser, player, VASYA, shot, finish, errors } from './bots.mjs';
try {
  const a = await player(VASYA); await a.waitForTimeout(1500);
  const adm = await browser.newPage(); adm.on('pageerror', e => errors.push(`админка: ${e.message}`)); await adm.goto(new URL('/admin', a.url()).href); await adm.waitForSelector('.go button:enabled');
  const btns = await adm.$$eval('.go button', l => l.map(b => b.getAttribute('aria-label'))); console.log('кнопок', btns.length);
  const pos = () => a.evaluate(() => [window.__net.me.x, window.__net.me.z]), first = await pos(); let n = 0;
  for (const [i, name] of btns.entries()) {
    const before = errors.length, was = await pos(); await adm.bringToFront(); await adm.locator('.go button').nth(i).click(); await adm.waitForFunction(() => /Готово|:/.test(document.getElementById('say').textContent)); const said = await adm.textContent('#say');
    if (!said.startsWith('Готово')) { errors.push(`${name}: ${said}`); continue; }
    await a.bringToFront(); await a.waitForTimeout(1300); const now = await pos(), moved = Math.hypot(now[0] - was[0], now[1] - was[1]);
    if (moved < 2) errors.push(`${name}: игрок не сдвинулся`); else n++;
    console.log(name, now.map(v => v.toFixed(0)).join(','), errors.length > before ? `ОШИБКИ: ${errors.slice(before).join(' | ').slice(0, 300)}` : ''); await shot(a, `adm-${String(i).padStart(2, '0')}`);
  }
  await adm.bringToFront(); await adm.click('#back'); await adm.waitForTimeout(1500); const end = await pos(); if (Math.hypot(end[0] - first[0], end[1] - first[1]) > 2) errors.push(`«обратно» увело в ${end}`);
  console.log('перенесло', n, 'из', btns.length);
} catch (e) { errors.push(e.message); }
await finish('админка: телепорт');
