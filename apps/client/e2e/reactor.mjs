// E2E: реактор и свободное хождение по убежищу. Один житель идёт ногами и жмёт E: жилой уровень → лестница вниз → тоннель → санпропускник → зал,
// открывает три вентиля, едет подъёмником на пост охраны, лифтом обратно на жилой уровень и снова вниз, в серверную.
// Запуск сервера: NO_SAVE=1 DEBUG_CMDS=1 START_STAGE=path GOD_MODE=1. node apps/client/e2e/reactor.mjs [--shots папка]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '', URL = process.env.URL || 'http://localhost:7777/?q=low';
const errors = [], browser = await chromium.launch({ channel: process.env.CHANNEL || undefined, args: process.env.GPU ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => errors.push('JS: ' + e.message));
await page.addInitScript(x => { localStorage.setItem('db.hero.v1', x); localStorage.setItem('db.view', 'tp'); }, JSON.stringify({ made: true, name: 'Вася', look: { sex: 'm', hair: 'Hair_SimpleParted', hairColor: '#3b2416', trim: '#e8b83a', num: '67' }, profile: { stats: { СИЛ: 4, ВОС: 5, ВЫН: 5, ИНТ: 6, ХАР: 10, ЛОВ: 4, УДЧ: 6 }, tags: ['Красноречие', 'Наука', 'Взлом'], bg: 2 } }));
const me = () => page.evaluate(() => ({ x: +window.__net.me.x.toFixed(1), z: +window.__net.me.z.toFixed(1), st: window.__net.quest.stage, f: window.__net.quest.flags }));
const walk = pts => page.evaluate(pts => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, nav = window.__nav, t0 = Date.now(); let i = 0; k.press('ShiftLeft');
  const iv = setInterval(() => {
    const [tx, tz] = pts[i]; if (Math.hypot(tx - n.me.x, tz - n.me.z) < 0.6) { if (++i >= pts.length) { clearInterval(iv); k.release('KeyW'); k.release('ShiftLeft'); setTimeout(() => done(true), 450); } return; }
    const [x, z] = nav(n.me.x, n.me.z, tx, tz); k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = -0.1; k.press('KeyW');
    if (Date.now() - t0 > 45000) { clearInterval(iv); k.release('KeyW'); fail(new Error(`не дошёл до ${pts[i]} (${n.me.x.toFixed(1)}, ${n.me.z.toFixed(1)})`)); }
  }, 40);
}), pts);
const until = (fn, arg, ms = 20000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 });
const hold = async (fn, arg) => { await page.evaluate(() => window.__keys.press('KeyE')); try { await until(fn, arg); } finally { await page.evaluate(() => window.__keys.release('KeyE')); } };
const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/rx-${n}.jpg`, quality: 85 }); };
try {
  await page.goto(URL); await page.click('.join .btn.primary'); await page.waitForSelector('.vitals', { state: 'attached', timeout: 30000 }); await page.evaluate(() => { window.__forceInput = true; }); await page.waitForFunction(() => window.__ready, null, { timeout: 30000 });
  await page.evaluate(() => window.__net.room.send('dbg', { flags: ['keycard', 'liftAlarm', 'hall3'] })); await page.waitForTimeout(500); console.log('старт', JSON.stringify(await me()));
  await walk([[141.2, 0]]); await hold(() => window.__net.me.x < 110); await page.waitForTimeout(2500); console.log('в тоннеле', JSON.stringify(await me()));
  await walk([[94, 10], [94, 14], [94, 20]]); await shot('hall');
  await walk([[104, 41]]); await page.evaluate(() => { window.__keys.press('KeyE'); setTimeout(() => window.__keys.release('KeyE'), 1500); }); await page.waitForTimeout(1800);
  if ((await me()).x < 90) errors.push('подъёмник поехал без питания');
  for (const [id, x, z] of [['valve_e', 105.4, 31.6], ['valve_s', 94, 38.6], ['valve_w', 82.5, 29.2]]) { await walk([[x, z]]); await page.evaluate(([x, z]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); }, id === 'valve_e' ? [107, 31.6] : id === 'valve_s' ? [94, 40.2] : [81, 29.2]); await hold(id => window.__net.quest.flags[id], id); await shot(id); console.log(id, 'открыт'); }
  await until(() => window.__net.quest.flags.cargo); await walk([[104, 41]]); await shot('cargo'); await hold(() => window.__net.me.x < 30); await page.waitForTimeout(2600); await shot('post');
  const up = await me(); console.log('на посту', JSON.stringify(up)); if (up.st !== 4) errors.push(`стадия должна стать «Код гермодвери», а она ${up.st}`);
  await walk([[-13.4, 14.6], [-10, 12.8], [-10, 9.6], [0, 9.6], [0, 17], [0, 19]]); await hold(() => window.__net.me.x > 120); await page.waitForTimeout(2600); console.log('лифтом вниз', JSON.stringify(await me()));
  await walk([[141.2, 0]]); await hold(() => window.__net.me.x < 110); await page.waitForTimeout(2500); await walk([[86, 10], [74, 10.6]]); await shot('server'); console.log('снова в серверной', JSON.stringify(await me()));
  await walk([[101.8, 10]]); await hold(() => window.__net.me.x > 120); await page.waitForTimeout(2500); await walk([[182, 0]]); await hold(() => window.__net.me.x < 30); await page.waitForTimeout(2600); console.log('лифтом вверх', JSON.stringify(await me()));
} catch (e) { errors.push(String(e?.message || e)); await shot('fail'); console.log('сбой на', JSON.stringify(await me().catch(() => 0)), await page.evaluate(() => [document.querySelector('.prompt')?.textContent, window.__net.vitals.use, window.__net.vitals.state, window.__net.enemies?.size]).catch(() => 0)); }
await browser.close(); if (errors.length) console.log('Ошибки:\n' + errors.join('\n')); console.log(errors.length ? 'E2E FAIL' : 'E2E OK'); process.exit(errors.length ? 1 : 0);
