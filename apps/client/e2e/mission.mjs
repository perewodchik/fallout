// E2E: два «бота» проходят главу 1 (финал побега) целиком — как игроки, клавишами: идти, удерживать E, выбирать реплику.
// Сервер: GOD_MODE=1 npm run start (без урона — проверяется сценарий, бой проверяет duo.mjs).  node apps/client/e2e/mission.mjs [--shots dir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.URL || 'http://localhost:7777/?q=low';
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const hero = (name, sex, trim, profile) => ({ name, look: { sex, hair: sex === 'f' ? 'Hair_Long' : 'Hair_SimpleParted', hairColor: sex === 'f' ? '#8e2c1f' : '#3b2416', trim, num: '77' }, profile });
// Вася — технарь-болтун (Наука 32, Красноречие 40), Маша — боец
const VASYA = hero('Вася', 'm', '#e8b83a', { stats: { СИЛ: 4, ВОС: 5, ВЫН: 5, ИНТ: 6, ХАР: 10, ЛОВ: 4, УДЧ: 6 }, tags: ['Красноречие', 'Наука', 'Взлом'], bg: 2 });
const MASHA = hero('Маша', 'f', '#58d4ff', { stats: { СИЛ: 7, ВОС: 6, ВЫН: 7, ИНТ: 4, ХАР: 4, ЛОВ: 7, УДЧ: 5 }, tags: ['Лёгкое оружие', 'Медицина', 'Вождение'], bg: 4 });
async function player(h) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', m => { if (m.type() === 'error') errors.push(`${h.name}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${h.name}: ${e.message}`));
  await page.addInitScript(x => { localStorage.setItem('db.hero.v1', x); localStorage.setItem('db.view', 'tp'); }, JSON.stringify(h));
  await page.goto(URL); await page.click('.join .btn.primary'); await page.waitForSelector('.party', { timeout: 30000 });
  await page.evaluate(() => { window.__forceInput = true; });
  return page;
}
/** Идти по точкам: разворот к точке, W (+Shift), пока не ближе 0,6 м; застрял у угла — шаг в сторону */
const walk = (page, pts) => page.evaluate(pts => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, t0 = Date.now(); let i = 0, last = { x: n.me.x, z: n.me.z, t: Date.now() }, side = 0, stuck = 0;
  k.press('ShiftLeft');
  const iv = setInterval(() => {
    const [x, z] = pts[i], dx = x - n.me.x, dz = z - n.me.z;
    if (Math.hypot(dx, dz) < 0.6) { if (++i >= pts.length) { clearInterval(iv); ['KeyW', 'KeyA', 'KeyD', 'ShiftLeft'].forEach(c => k.release(c)); done(true); return; } }
    else {
      k.look.yaw = Math.atan2(-dx, -dz); k.look.pitch = -0.2; k.press('KeyW');
      if (Date.now() - last.t > 1500) {
        const moved = Math.hypot(n.me.x - last.x, n.me.z - last.z);
        if (moved < 0.3 && !side) { side = Date.now(); k.press(Math.random() < 0.5 ? 'KeyA' : 'KeyD'); if (++stuck >= 2 && i > 0) { i--; stuck = 0; } }   // упёрся дважды — назад к прошлой точке
        else if (moved >= 0.3) stuck = 0;
        last = { x: n.me.x, z: n.me.z, t: Date.now() };
      }
      if (side && Date.now() - side > 600) { k.release('KeyA'); k.release('KeyD'); side = 0; }
    }
    if (Date.now() - t0 > 120000) { clearInterval(iv); k.release('KeyW'); fail(new Error(`не дошёл до ${pts[i]} (${n.me.x.toFixed(1)}, ${n.me.z.toFixed(1)})`)); }
  }, 40);
}), pts);
const until = (page, fn, ms = 120000) => page.waitForFunction(fn, null, { timeout: ms, polling: 200 });
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/m3-${name}.jpg`, quality: 85 }); };
const stage = (page) => page.evaluate(() => window.__net.quest.stage);
const t0 = Date.now();
try {
  const a = await player(VASYA), b = await player(MASHA);
  await until(a, () => window.__net.roster.size === 2);
  console.log('стадия', await stage(a));
  // 1. офис смотрителя: Вася — к терминалу, Маша — за ним
  await Promise.all([walk(a, [[0, 13], [0, 9], [10, 9], [10, 12.5], [10, 15.6]]), walk(b, [[0, 13], [0, 9], [9.5, 9], [9.5, 12.2], [8.2, 14]])]);
  // «Подбор слова»: бот кликает слово, согласное со всеми подсказками терминала (как сделал бы игрок)
  await a.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); });
  await until(a, () => window.__net.hack.open);
  await a.waitForTimeout(600); await shot(a, 'hack'); await shot(b, 'hack-partner');
  for (let i = 0; i < 6 && !(await a.evaluate(() => window.__net.quest.flags.code)); i++) {
    const w = await a.evaluate(() => {
      const h = window.__net.hack, like = (x, y) => [...x].filter((c, i) => y[i] === c).length;
      return h.words.find(w => !h.removed.includes(w) && !h.log.some(l => l.w === w) && h.log.every(l => like(w, l.w) === l.like));
    });
    if (!w) break;
    await a.click(`.hw[data-w="${w}"]`);
    await a.waitForTimeout(700);
  }
  await until(a, () => window.__net.quest.flags.code === true);
  console.log('код получен, стадия', await stage(a));
  // 2. Хват: подойти и заговорить, выбрать убеждение (1)
  await walk(a, [[10, 9], [0, -0.6]]);
  await until(a, () => window.__net.enemies.size > 0);
  await a.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); });
  await until(a, () => !!window.__net.dlg.node);
  await a.waitForTimeout(800); await shot(b, 'dialog');
  await a.evaluate(() => window.__keys.press('Digit1'));
  await until(a, () => window.__net.quest.stage === 2, 30000);
  console.log('Хват:', await a.evaluate(() => window.__net.quest.hvat));
  // 3. дверь: Вася вводит код, Маша держит рычаг
  await Promise.all([walk(a, [[-8, 1], [-16.3, -2]]), walk(b, [[9.5, 12.2], [9.5, 9], [6, 0], [4.6, -8.5]])]);
  await a.evaluate(() => window.__keys.press('KeyE'));
  await until(a, () => window.__net.quest.flags.unlocked === true);
  await a.evaluate(() => window.__keys.release('KeyE'));
  await b.evaluate(() => window.__keys.press('KeyE'));
  await until(b, () => window.__net.door > 0.45, 90000);
  await shot(b, 'door');
  await until(b, () => window.__net.quest.stage === 3, 90000);
  await b.evaluate(() => window.__keys.release('KeyE'));
  console.log('дверь открыта, врагов', await b.evaluate(() => window.__net.enemies.size));
  // 4. выход через пещеру
  await Promise.all([walk(a, [[-2, -9], [0, -14], [0, -23]]), walk(b, [[2, -12], [0, -16], [0.5, -23]])]);
  await until(a, () => !!window.__net.quest.done, 20000);
  await a.waitForTimeout(500); await shot(a, 'done');
  const done = await a.evaluate(() => window.__net.quest.done);
  console.log(`Глава пройдена за ${Math.round((Date.now() - t0) / 1000)} с: ${JSON.stringify(done.stats)}`);
} catch (e) { errors.push(String(e?.message || e)); }
await browser.close();
if (errors.length) console.log('Ошибки:\n' + errors.join('\n'));
console.log(errors.length ? 'E2E FAIL' : 'E2E OK'); process.exit(errors.length ? 1 : 0);
