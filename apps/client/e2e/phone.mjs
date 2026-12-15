// E2E: браслет на телефоне. ПК и «телефон» (узкий сенсорный экран) в одной игре: вкладки открываются, стимулятор с человечка лечит хозяина,
// ствол и быстрый слот меняются на обоих экранах, второй телефон вытесняет первый, неверный ключ не пускает.
// Запуск сервера: NO_SAVE=1 DEBUG_CMDS=1 START_STAGE=med. node apps/client/e2e/phone.mjs [--shots папка]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '', URL = process.env.URL || 'http://localhost:7777/?q=low', BASE = URL.split('?')[0];
const errors = [], ok = (v, t) => { console.log(v ? 'да ' : 'НЕТ', t); if (!v) errors.push(t); };
const browser = await chromium.launch({ channel: process.env.CHANNEL || undefined, args: process.env.GPU ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.on('pageerror', e => errors.push('ПК: ' + e.message));
await page.addInitScript(x => localStorage.setItem('db.hero.v1', x), JSON.stringify({ name: 'Вася', look: { sex: 'm', hair: 'Hair_SimpleParted', hairColor: '#3b2416', trim: '#e8b83a', num: '67' }, profile: { stats: { СИЛ: 4, ВОС: 5, ВЫН: 5, ИНТ: 7, ХАР: 8, ЛОВ: 5, УДЧ: 6 }, tags: ['Красноречие', 'Взлом', 'Медицина'], bg: 1 } }));
const phone = async key => { const c = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(); p.on('pageerror', e => errors.push('телефон: ' + e.message)); await p.goto(`${BASE}#pip=${key}`); return p; };
const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const dbg = m => page.evaluate(m => window.__net.room.send('dbg', m), m), both = (f, p) => Promise.all([page, p].map(x => x.waitForFunction(f, null, { timeout: 6000 }).then(() => true, () => false))).then(r => r.every(Boolean));
try {
  await page.goto(URL); await page.click('.join .btn.primary'); await page.waitForFunction(() => window.__net?.self && window.__net.hasPip, null, { timeout: 30000 });
  const f = await phone(await page.evaluate(() => window.__net.hello.pip)); await f.waitForSelector('.phone .ptabs', { timeout: 15000 }); ok(true, 'телефон подключился по ключу');
  ok(await page.waitForFunction(() => window.__net.self.phone, null, { timeout: 4000 }).then(() => 1, () => 0), 'на ПК видно, что телефон на связи'); ok(await page.evaluate(() => window.__net.roster.size) === 1, 'телефон не занимает место в отряде');
  const names = ['stat', 'inv', 'data', 'map', 'radio', 'squad'];
  for (const [i, n] of names.entries()) { await f.tap(`.ptabs span:nth-child(${i + 1})`); await f.waitForTimeout(350); ok(n === 'map' ? await f.$('.pmapbox canvas') : (await f.innerText('.pview')).trim().length > 10, `вкладка ${n}`); ok(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: не шире экрана`); await shot(f, `phone-${n}`); }
  await dbg({ give: { stim: 2, revolver44: 1, ammo44: 12 } }); await dbg({ hp: 0.3 }); ok(await both(() => window.__net.vitals.hp < 0.35 && window.__net.inv.items.revolver44, f), 'рана и предмет видны на обоих');
  const n0 = await page.evaluate(() => window.__net.inv.items.stim); await f.tap('.ptabs span:nth-child(1)'); await f.tap('.pman');
  ok(await both(() => window.__net.vitals.hp > 0.5, f), 'человечек применил стимулятор'); ok(await page.evaluate(() => window.__net.inv.items.stim) === n0 - 1, 'потрачен ровно один');
  await f.tap('.ptabs span:nth-child(2)'); await f.tap('#it-revolver44'); await f.waitForTimeout(200); await shot(f, 'phone-item'); await f.tap('.pslots button:nth-of-type(5)'); await f.tap('.pcard .pbtn'); ok(await both(() => window.__net.vitals.weapon === 'revolver44', f), 'ствол взят с телефона');
  ok(await page.waitForFunction(() => JSON.stringify(localStorage).includes('revolver44'), null, { timeout: 3000 }).then(() => 1, () => 0), 'быстрый слот дошёл до ПК');
  const g = await phone(await page.evaluate(() => window.__net.hello.pip)); await g.waitForSelector('.phone .ptabs', { timeout: 15000 }); ok(await f.waitForFunction(() => /другом телефоне/.test(document.body.innerText), null, { timeout: 6000 }).then(() => 1, () => 0), 'второй телефон вытеснил первый');
  const bad = await phone('abcdef'); await bad.waitForTimeout(2500); ok(!(await bad.$('.ptabs')), 'неверный ключ не пускает'); await shot(bad, 'phone-bad');
} catch (e) { errors.push(String(e.message || e)); }
await browser.close(); console.log(errors.length ? 'E2E FAILED\n' + errors.join('\n') : 'E2E OK'); process.exit(errors.length ? 1 : 0);
