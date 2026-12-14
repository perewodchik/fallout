// E2E: два браузера входят в одну комнату, видят друг друга, движение одного видно другому.
// Запуск: сервер хоста на :7777 (npm run host), затем  node apps/client/e2e/duo.mjs [--shots dir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');   // Playwright стоит глобально (или npm i -D playwright)
const URL = process.env.URL || 'http://localhost:7777';
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
// A проходит через редактор (первый запуск), B — житель уже сохранён (лобби → «Войти»), с той же окантовкой: сервер выдаст другую
async function player(name, saved) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  if (saved) await page.addInitScript(h => localStorage.setItem('db.hero.v1', h), JSON.stringify(saved));
  await page.goto(URL);
  if (saved) await page.click('.join .btn.primary');
  else {
    await page.waitForSelector('.editor'); await page.fill('.edside input', name);
    await page.click('text=ВОЛОСЫ'); await page.click('.chips >> text=Ёжик'); await page.click('text=ПРОФИЛЬ');
    await page.waitForTimeout(shots ? 4000 : 500);
    if (shots) await page.screenshot({ path: `${shots}/m1-editor.jpg`, quality: 85 });
    await page.click('.edside .btn.primary');
  }
  await page.waitForSelector('.party', { timeout: 20000 });
  await page.evaluate(() => { window.__forceInput = true; });
  return page;
}
const MASHA = { name: 'Маша', look: { sex: 'f', skin: '#e0b08c', hair: 'Hair_Long', hairColor: '#8e2c1f', beard: false, suit: '#2d5fb0', trim: '#e8b83a', num: '12', height: 0.97, build: 0.4, dirt: 0.1 },
  profile: { stats: { СИЛ: 4, ВОС: 7, ВЫН: 5, ИНТ: 8, ХАР: 6, ЛОВ: 5, УДЧ: 5 }, tags: ['Наука', 'Медицина', 'Взлом'], bg: 2 } };
const a = await player('Вася'), b = await player('Маша', MASHA);
await a.waitForFunction(() => document.querySelectorAll('.member').length === 2, null, { timeout: 10000 });
await b.waitForFunction(() => document.querySelectorAll('.member').length === 2, null, { timeout: 10000 });
const posA = () => a.evaluate(() => { const n = window.__net; return { x: n.me.x, z: n.me.z }; });
const seenByB = () => b.evaluate(() => { const r = [...window.__net.remotes.values()][0]; return { x: r.view.x, z: r.view.z }; });
const before = await posA();
await a.evaluate(() => window.__keys.press('KeyW'));
await a.waitForTimeout(2000);
await a.evaluate(() => window.__keys.release('KeyW'));
await a.waitForTimeout(600);
const after = await posA(), remote = await seenByB();
const moved = before.z - after.z, gap = Math.hypot(after.x - remote.x, after.z - remote.z);
const st = await a.evaluate(() => ({ ...window.__net.stats }));
const colors = await b.evaluate(() => [...window.__net.roster.values()].map(p => p.color));
if (colors[0] === colors[1]) errors.push('цвета игроков совпали');
console.log(`A прошёл вперёд: ${moved.toFixed(2)} м; B видит A с расхождением ${gap.toFixed(3)} м; снимков/с ${st.snapsPerSec}; поправка ${(st.corrMax * 100).toFixed(1)} см; RTT ${st.rtt.toFixed(1)} мс`);
if (shots) {
  // A разворачивается к Маше, B — смотрит на бегущего A
  await a.keyboard.press('F3'); await a.waitForTimeout(3000);
  await a.screenshot({ path: `${shots}/m1-a.jpg`, quality: 85 }); await b.screenshot({ path: `${shots}/m1-b.jpg`, quality: 85 });
  // вид от 1-го лица: A поворачивается к Маше
  await a.keyboard.press('F3'); await a.keyboard.press('KeyV');
  await a.evaluate(() => { const n = window.__net, r = [...n.remotes.values()][0].view; window.__keys.look.yaw = Math.atan2(-(r.x - n.me.x), -(r.z - n.me.z)); window.__keys.look.pitch = -0.1; });
  await a.waitForTimeout(2500); await a.screenshot({ path: `${shots}/m1-fp.jpg`, quality: 85 });
}
await browser.close();
const ok = moved > 3 && gap < 0.1 && errors.length === 0;
if (errors.length) console.log('Ошибки консоли:\n' + errors.join('\n'));
console.log(ok ? 'E2E OK' : 'E2E FAIL'); process.exit(ok ? 0 : 1);
