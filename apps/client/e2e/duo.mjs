// E2E: два браузера входят в одну комнату, видят друг друга, движение одного видно другому.
// Запуск: сервер в режиме арены (ARENA=1 GOD_MODE=1 npm run start — гули из вентиляции; без GOD_MODE ботов могут сбить раньше, чем они применят способности), затем  node apps/client/e2e/duo.mjs [--shots dir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');   // Playwright стоит глобально (или npm i -D playwright)
const URL = process.env.URL || 'http://localhost:7777/?q=low';
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({ channel: process.env.CHANNEL || undefined, args: process.env.GPU ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
// A проходит через редактор (первый запуск), B — житель уже сохранён (лобби → «Войти»), с той же окантовкой: сервер выдаст другую
async function player(name, saved) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  if (saved) await page.addInitScript(h => localStorage.setItem('db.hero.v1', h), JSON.stringify({ made: true, ...saved }));
  await page.goto(URL);
  if (saved) await page.click('.join .btn.primary');
  else {
    await page.waitForSelector('.editor'); await page.fill('.edpanel input', name);
    await page.click('.edparts >> text=Лицо'); await page.click('.chips >> text=Ёжик'); await page.click('text=Дальше'); await page.click('.roles >> text=Механик');
    await page.waitForTimeout(shots ? 4000 : 500);
    if (shots) await page.screenshot({ path: `${shots}/m1-editor.jpg`, quality: 85 });
    await page.click('.edpanel .btn.primary'); await page.waitForSelector('.prologue'); await page.keyboard.press('Escape');
  }
  await page.waitForSelector('.vitals', { state: 'attached', timeout: 20000 });
  await page.evaluate(() => { window.__forceInput = true; });
  await page.waitForFunction(() => window.__ready, null, { timeout: 30000 });   // экран загрузки ушёл
  return page;
}
const MASHA = { name: 'Маша', look: { sex: 'f', skin: '#e0b08c', hair: 'Hair_Long', hairColor: '#8e2c1f', beard: false, suit: '#2d5fb0', trim: '#e8b83a', num: '12', height: 0.97, build: 0.4, dirt: 0.1 },
  profile: { stats: { СИЛ: 4, ВОС: 7, ВЫН: 5, ИНТ: 8, ХАР: 6, ЛОВ: 5, УДЧ: 5 }, tags: ['Наука', 'Медицина', 'Взлом'], bg: 2 } };
const a = await player('Вася'), b = await player('Маша', MASHA);
await a.waitForFunction(() => document.querySelectorAll('.member').length === 1, null, { timeout: 10000 });
await b.waitForFunction(() => document.querySelectorAll('.member').length === 1, null, { timeout: 10000 });
const posA = () => a.evaluate(() => { const n = window.__net; return { x: n.me.x, z: n.me.z }; });
const seenByB = () => b.evaluate(() => { const r = [...window.__net.remotes.values()][0]; return { x: r.view.x, z: r.view.z }; });
const before = await posA();
await a.evaluate(() => window.__keys.press('KeyW'));
await a.waitForTimeout(2000);
await a.evaluate(() => window.__keys.release('KeyW'));
// в headless без GPU кадры медленные — ждём, пока B увидит A там, где A остановился (не дольше 10 с)
const t0 = Date.now(); let after, remote;
do { await a.waitForTimeout(300); after = await posA(); remote = await seenByB(); } while (Math.hypot(after.x - remote.x, after.z - remote.z) > 0.05 && Date.now() - t0 < 10000);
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
// бой: ждём гулей, A и B наводятся на ближайшего (как игрок мышью) и стреляют, пока кто-то не упадёт
const aimbot = (page) => page.evaluate(() => new Promise(done => {
  const n = window.__net, cam = window.__cam, k = window.__keys, t0 = Date.now();
  n.onFx(f => { if (f.k === 'hit' && f.kill) n.__killed = true; });
  const iv = setInterval(() => {
    const es = [...n.enemies.values()].map(e => e.view).filter(e => e.state !== 3);
    if (es.length) {
      es.sort((a, b) => Math.hypot(a.x - n.me.x, a.z - n.me.z) - Math.hypot(b.x - n.me.x, b.z - n.me.z));
      const e = es[0], dx = e.x - cam.position.x, dy = 1.25 - cam.position.y, dz = e.z - cam.position.z;
      k.look.yaw = Math.atan2(-dx, -dz); k.look.pitch = Math.atan2(dy, Math.hypot(dx, dz)); k.mouse.aim = true; k.mouse.fire = true; k.mouse.clicks++;   // пистолет — по нажатию
    } else k.mouse.fire = false;
    if (Date.now() - t0 > 12000 || n.__killed) { clearInterval(iv); k.mouse.fire = false; k.mouse.aim = false; done(); }
  }, 100);
}));
const kills = [];
for (const p of [a, b]) p.on('console', () => {});
await a.waitForFunction(() => window.__net.enemies.size > 0, null, { timeout: 15000 });
const feedA = a.evaluate(() => new Promise(r => { const out = []; window.__net.onFx(f => { if (f.k === 'hit' || f.k === 'shot') out.push(f); }); const s0 = Date.now(), iv = setInterval(() => { if (window.__net.__killed || Date.now() - s0 > 12500) { clearInterval(iv); setTimeout(() => r(out), 200); } }, 100); }));
const vit = (p) => p.evaluate(() => ({ ...window.__net.vitals, en: window.__net.enemies.size, x: +window.__net.me.x.toFixed(1), z: +window.__net.me.z.toFixed(1), id: window.__net.id, others: [...window.__net.remotes.values()].map(r => [r.id, +r.view.x.toFixed(1), +r.view.z.toFixed(1), r.view.state]) }));
console.log('до боя', JSON.stringify(await vit(a)), JSON.stringify(await vit(b)));
await Promise.all([aimbot(a), aimbot(b)]);
console.log('после', JSON.stringify(await vit(a)), JSON.stringify(await vit(b)));
const all = await feedA, hits = all.filter(f => f.k === 'hit');
const killed = hits.filter(h => h.kill).length;
console.log(`Бой: выстрелов ${all.length - hits.length} (в гулей ${all.filter(f => f.k === 'shot' && f.hit === 2).length}), попаданий ${hits.length}, убито гулей ${killed}`);
if (killed < 1) errors.push('за 12 с вдвоём не убили ни одного гуля');
if (shots) { await a.waitForTimeout(300); await a.screenshot({ path: `${shots}/m2-a.jpg`, quality: 85 }); await b.screenshot({ path: `${shots}/m2-b.jpg`, quality: 85 }); }

// способности: A — Прицел-Пульс (Q) по гулю в прицеле, B — граната (удержание G)
const aimAt = (page) => page.evaluate(() => new Promise(done => {
  const n = window.__net, cam = window.__cam, k = window.__keys, t0 = Date.now();
  const iv = setInterval(() => {
    const e = [...n.enemies.values()].map(e => e.view).filter(e => e.state !== 3).sort((a, b) => Math.hypot(a.x - n.me.x, a.z - n.me.z) - Math.hypot(b.x - n.me.x, b.z - n.me.z))[0];
    if (e) { const dx = e.x - cam.position.x, dy = 0.6 - cam.position.y, dz = e.z - cam.position.z; k.look.yaw = Math.atan2(-dx, -dz); k.look.pitch = Math.atan2(dy, Math.hypot(dx, dz)) + 0.12; }
    if (Date.now() - t0 > 1500) { clearInterval(iv); done(!!e); }
  }, 100);
}));
const abil = a.evaluate(() => new Promise(r => { const got = new Set(), t0 = Date.now(); window.__net.onFx(f => got.add(f.k)); const iv = setInterval(() => { if ((got.has('pulse') && got.has('boom')) || Date.now() - t0 > 25000) { clearInterval(iv); r([...got]); } }, 200); }));
await a.waitForFunction(() => [...window.__net.enemies.values()].some(e => e.view.state !== 3), null, { timeout: 20000 });
// способности применяет тот, кто стоит на ногах (без GOD_MODE гули могут успеть кого-то сбить)
const okOf = (p) => p.evaluate(() => window.__net.vitals.state === 0);
const t1 = Date.now(); while (!(await okOf(a)) && !(await okOf(b)) && Date.now() - t1 < 40000) await a.waitForTimeout(500);
const [qp, gp] = (await okOf(a)) ? [a, (await okOf(b)) ? b : a] : [b, b];
for (const p of [a, b]) await p.evaluate(() => window.__keys.press('KeyR'));
await a.waitForTimeout(2500);   // перезарядка 1,6 с
await Promise.all([aimAt(qp), gp !== qp ? aimAt(gp) : null]);
await qp.evaluate(() => window.__keys.press('KeyQ'));
console.log('Пульс:', qp === a ? 'A' : 'B', JSON.stringify(await qp.evaluate(() => ({ ui: window.__combatUI.flash?.text, tg: window.__combatUI.pulseTarget, v: window.__net.vitals, en: [...window.__net.enemies.values()].filter(e => e.view.state !== 3).length }))));
await gp.waitForTimeout(gp === qp ? 1500 : 0);
await gp.evaluate(() => window.__keys.press('KeyG')); await gp.waitForTimeout(700);
if (shots) await gp.screenshot({ path: `${shots}/m2-arc.jpg`, quality: 85 });
await gp.evaluate(() => window.__keys.release('KeyG'));
if (shots) { await qp.waitForTimeout(500); await qp.screenshot({ path: `${shots}/m2-pulse.jpg`, quality: 85 }); await gp.waitForTimeout(1800); await gp.screenshot({ path: `${shots}/m2-boom.jpg`, quality: 85 }); }
const got = await abil;
console.log('Способности: события', got.join(','));
if (!got.includes('pulse')) errors.push('Прицел-Пульс не сработал');
if (!got.includes('boom')) errors.push('граната не взорвалась');
await browser.close();
const ok = moved > 3 && gap < 0.1 && errors.length === 0;
if (errors.length) console.log('Ошибки консоли:\n' + errors.join('\n'));
console.log(ok ? 'E2E OK' : 'E2E FAIL'); process.exit(ok ? 0 : 1);
