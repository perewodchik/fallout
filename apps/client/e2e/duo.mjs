// E2E: два браузера входят в одну комнату, видят друг друга, движение одного видно другому.
// Запуск: сервер хоста на :7777 (npm run host), затем  node apps/client/e2e/duo.mjs [--shots dir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');   // Playwright стоит глобально (или npm i -D playwright)
const URL = process.env.URL || 'http://localhost:7777';
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function player(name) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await page.goto(URL);
  await page.fill('.join input', name);
  await page.click('.join button');
  await page.waitForSelector('.party', { timeout: 20000 });
  await page.evaluate(() => { window.__forceInput = true; });
  return page;
}
const a = await player('Вася'), b = await player('Маша');
await a.waitForFunction(() => document.querySelectorAll('.member').length === 2, null, { timeout: 10000 });
await b.waitForFunction(() => document.querySelectorAll('.member').length === 2, null, { timeout: 10000 });
const posA = () => a.evaluate(() => { const n = window.__net; return { x: n.me.x, z: n.me.z }; });
const seenByB = () => b.evaluate(() => { const r = [...window.__net.remotes.values()][0]; return { x: r.view.x, z: r.view.z }; });
const before = await posA();
await a.evaluate(() => window.__keys.press('KeyW'));
await a.waitForTimeout(1500);
await a.evaluate(() => window.__keys.release('KeyW'));
await a.waitForTimeout(600);
const after = await posA(), remote = await seenByB();
const moved = before.z - after.z, gap = Math.hypot(after.x - remote.x, after.z - remote.z);
const st = await a.evaluate(() => ({ ...window.__net.stats }));
console.log(`A прошёл вперёд: ${moved.toFixed(2)} м; B видит A с расхождением ${gap.toFixed(3)} м; снимков/с ${st.snapsPerSec}; поправка ${(st.corrMax * 100).toFixed(1)} см; RTT ${st.rtt.toFixed(1)} мс`);
if (shots) {
  await a.keyboard.press('F3'); await a.waitForTimeout(400);
  await a.screenshot({ path: `${shots}/m0-a.jpg`, quality: 85 }); await b.screenshot({ path: `${shots}/m0-b.jpg`, quality: 85 });
}
await browser.close();
const ok = moved > 3 && gap < 0.1 && errors.length === 0;
if (errors.length) console.log('Ошибки консоли:\n' + errors.join('\n'));
console.log(ok ? 'E2E OK' : 'E2E FAIL'); process.exit(ok ? 0 : 1);
