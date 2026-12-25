// Общее для E2E: браузер, вход ботов, ходьба, бой, диалоги. Боты играют клавишами, как люди.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
export const URL = process.env.URL || 'http://localhost:7777/?q=low';
export const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : process.env.OUT || null;
export const browser = await chromium.launch({ channel: process.env.CHANNEL || undefined, args: process.env.GPU ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
export const errors = [], pages = [];
const hero = (name, sex, trim, profile) => ({ made: true, name, look: { sex, hair: sex === 'f' ? 'Hair_Long' : 'Hair_SimpleParted', hairColor: sex === 'f' ? '#8e2c1f' : '#3b2416', trim, num: '67' }, profile });
export const VASYA = hero('Вася', 'm', '#e8b83a', { stats: { СИЛ: 4, ВОС: 5, ВЫН: 5, ИНТ: 6, ХАР: 10, ЛОВ: 4, УДЧ: 6 }, tags: ['Красноречие', 'Наука', 'Взлом'], bg: 2 });
export const MASHA = hero('Маша', 'f', '#58d4ff', { stats: { СИЛ: 7, ВОС: 6, ВЫН: 7, ИНТ: 4, ХАР: 4, ЛОВ: 7, УДЧ: 5 }, tags: ['Лёгкое оружие', 'Медицина', 'Вождение'], bg: 4 });
export async function player(h) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); pages.push(page);
  page.on('console', m => { if (m.type() !== 'error') return; const at = m.location()?.url ?? '';
    if (/\/voice\//.test(at)) return;   // на хосте без озвучки реплика остаётся субтитром: 503 и 404 с /voice/ — обычный ответ
    errors.push(`${h.name}: ${m.text()} ${at}`); });
  page.on('pageerror', e => errors.push(`${h.name}: ${e.message} ${(e.stack || '').split('\n').slice(1, 4).join(' ')}`));
  await page.addInitScript(x => { localStorage.setItem('db.hero.v1', x); localStorage.setItem('db.view', 'tp'); }, JSON.stringify(h));
  await page.goto(URL); await page.click('.join .btn.primary');
  if (await Promise.race([page.waitForSelector('.prologue', { timeout: 30000 }).then(() => true, () => false), page.waitForSelector('.vitals', { state: 'attached', timeout: 30000 }).then(() => false, () => false)])) await page.keyboard.press('Escape');   // новый житель видит пролог — пропускаем
  await page.waitForSelector('.vitals', { state: 'attached', timeout: 60000 });
  await page.evaluate(() => { window.__forceInput = true; });
  await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });   // экран загрузки ушёл
  return page;
}
/** Идти по точкам (W + Shift). Упёрся — обходит боком, как человек; не дошёл за ms — ошибка с местом, где застрял */
const SLOW = +(process.env.SLOW || 1);   // видеокарта занята — всё идёт медленнее
/** direct — прямо по точкам, без поиска пути: через ворота, которых нет в REGIONS (северные ворота банка) */
export const walk = (page, pts, ms = 90000 * SLOW, direct = false) => page.evaluate(([pts, ms, direct]) => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, nav = direct ? null : window.__nav, t0 = Date.now(); let i = 0, lx = n.me.x, lz = n.me.z, still = 0, side = 1, dodge = 0;
  const stop = () => { clearInterval(iv); for (const c of ['KeyW', 'ShiftLeft', 'KeyA', 'KeyD']) k.release(c); };
  k.press('ShiftLeft');
  const iv = setInterval(() => {
    const [tx, tz] = pts[i];
    if (Math.hypot(tx - n.me.x, tz - n.me.z) < (i === pts.length - 1 ? 0.35 : 0.6)) { if (++i >= pts.length) { stop(); done(true); } return; }
    const [x, z] = nav ? nav(n.me.x, n.me.z, tx, tz) : [tx, tz], dx = x - n.me.x, dz = z - n.me.z;
    k.look.yaw = Math.atan2(-dx, -dz); k.look.pitch = -0.2; k.press('KeyW');
    still = Math.hypot(n.me.x - lx, n.me.z - lz) < 0.03 ? still + 1 : 0; lx = n.me.x; lz = n.me.z;
    if (still > 12) { window.__stuck = (window.__stuck || []).concat([[+lx.toFixed(1), +lz.toFixed(1)]]); side = -side; dodge = 22; still = 0; }
    k[dodge > 0 && side > 0 ? 'press' : 'release']('KeyD'); k[dodge > 0 && side < 0 ? 'press' : 'release']('KeyA'); if (dodge > 0) dodge--;
    if (Date.now() - t0 > ms) { stop(); fail(new Error(`не дошёл до ${pts[i]}: стоит в (${n.me.x.toFixed(1)}, ${n.me.z.toFixed(1)})`)); }
  }, 40);
}), [pts, ms, direct]);
export const until = (page, fn, ms = 60000, arg = null) => page.waitForFunction(fn, arg, { timeout: ms, polling: 200 });
export const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.jpg`, quality: 85 }); };
export const stage = (page) => page.evaluate(() => window.__net.quest.stage);
export const tap = (page, code) => page.evaluate(c => { window.__keys.press(c); window.__keys.release(c); }, code);
export const hold = (page, code, on = true) => page.evaluate(([c, on]) => window.__keys[on ? 'press' : 'release'](c), [code, on]);
/** Бой: ближайший видимый враг в прицел, стрельба, перезарядка; без патронов — врукопашную. Заканчивает, когда stop() истинно */
export const fight = (page, stop, ms = 90000) => page.evaluate(([src, ms]) => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, t0 = Date.now(), over = eval(src); let tick = 0;
  const end = () => { clearInterval(iv); k.mouse.fire = false; k.mouse.aim = false; k.release('KeyW'); k.release('KeyA'); k.release('KeyD'); };
  const iv = setInterval(() => {
    if (over()) { end(); done(Math.round((Date.now() - t0) / 1000)); return; }
    if (Date.now() - t0 > ms) { end(); fail(new Error('бой не закончился: живы ' + JSON.stringify([...n.enemies.values()].filter(e => e.view.state !== 3).map(e => [e.type, +e.view.x.toFixed(1), +e.view.z.toFixed(1), e.view.hp]))+` я (${n.me.x.toFixed(1)}, ${n.me.z.toFixed(1)}) патроны ${n.vitals.ammo}`)); return; }
    tick++;
    const f = [...n.enemies.values()].filter(e => e.view.state !== 3 && !e.view.aim && e.type !== 'synd_truck').sort((a, b) => Math.hypot(a.view.x - n.me.x, a.view.z - n.me.z) - Math.hypot(b.view.x - n.me.x, b.view.z - n.me.z))[0];
    k.mouse.fire = false; if (!f) { k.release('KeyW'); return; }
    const d = Math.hypot(f.view.x - n.me.x, f.view.z - n.me.z), dry = !n.vitals.armed || n.vitals.ammo <= 0 && !n.vitals.reloading && !Object.keys(n.inv.items).some(i => i.startsWith('ammo') && n.inv.items[i] > 0);
    const [wx, wz] = window.__nav(n.me.x, n.me.z, f.view.x, f.view.z), cam = window.__cam.position, direct = wx === f.view.x && wz === f.view.z;
    const far = d > (dry ? 1.5 : 9) || !direct;
    if (far && (!direct || tick % 40 < 25)) { k.look.yaw = Math.atan2(-(wx - n.me.x), -(wz - n.me.z)); k.look.pitch = -0.1; k.press('KeyW'); if (tick % 80 > 60) k.press('KeyD'); else k.release('KeyD'); if (!dry) return; }
    else { k.release('KeyW'); k.release('KeyD'); }
    if (!far || !dry) { k.look.yaw = Math.atan2(-(f.view.x - cam.x), -(f.view.z - cam.z)); k.look.pitch = Math.atan2(1.15 - cam.y, Math.hypot(f.view.x - cam.x, f.view.z - cam.z)); }
    k.mouse.aim = !dry;
    if (!dry && n.vitals.ammo <= 0) { if (tick % 10 === 0) { k.press('KeyR'); k.release('KeyR'); } return; }
    if (dry && n.vitals.armed && tick % 25 === 0) { k.press('KeyX'); k.release('KeyX'); }
    if (tick % 6 === 0) { k.mouse.fire = true; k.mouse.clicks++; }
  }, 50);
}), [`(${stop.toString()})`, ms]);
/** Реплика с этим началом текста (или первая видимая): нажать её цифру */
export async function say(page, start) {
  await until(page, () => !!window.__net.dlg.node, 8000); await page.waitForTimeout(350);
  const i = await page.evaluate(t => { const b = [...document.querySelectorAll('.dialog .opts button')]; const j = t ? b.findIndex(x => x.textContent.includes(t)) : 0; return j; }, start);
  if (i < 0) throw new Error(`нет реплики «${start}»: ` + await page.evaluate(() => [...document.querySelectorAll('button')].map(b => b.textContent).join(' | ')));
  await tap(page, `Digit${i + 1}`); await page.waitForTimeout(500);
  if (await page.$('.dialog .opts button.bye')) { await tap(page, 'Digit1'); await page.waitForTimeout(300); }   // «До свидания»
}
export async function finish(title) {
  await browser.close();
  if (errors.length) console.log('Ошибки:\n' + [...new Set(errors)].join('\n'));
  console.log(errors.length ? `${title}: E2E FAIL` : `${title}: E2E OK`); process.exit(errors.length ? 1 : 0);
}
