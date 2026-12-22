// E2E: начало главы 1 — серверная → техтоннель → лестница → свои комнаты → доктор (берём Лизу) → вентиляция с подсадкой → офис смотрителя.
// Сервер: NO_SAVE=1 GOD_MODE=1 START_STAGE=alarm npm run start (глава с начала, без пролога; финал — e2e/mission.mjs).  node apps/client/e2e/chapter.mjs [--shots dir]
import { browser, errors, player, say, shots, VASYA, MASHA } from './bots.mjs';   // вход общий: он закрывает и пролог нового героя
/** Идти по точкам: путь до каждой — через дверные проёмы (та же навигация, что у ИИ: window.__nav = pathStep), W + Shift */
const walk = (page, pts) => page.evaluate(pts => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, nav = window.__nav, t0 = Date.now(); let i = 0;
  k.press('ShiftLeft');
  const iv = setInterval(() => {
    const [tx, tz] = pts[i];
    if (Math.hypot(tx - n.me.x, tz - n.me.z) < 0.6) { if (++i >= pts.length) { clearInterval(iv); k.release('KeyW'); k.release('ShiftLeft'); setTimeout(() => done(true), 450); } return; }
    const [x, z] = nav ? nav(n.me.x, n.me.z, tx, tz) : [tx, tz], dx = x - n.me.x, dz = z - n.me.z;
    k.look.yaw = Math.atan2(-dx, -dz); k.look.pitch = -0.2; k.press('KeyW');
    if (Date.now() - t0 > 120000) { clearInterval(iv); k.release('KeyW'); fail(new Error(`не дошёл до ${pts[i]} (${n.me.x.toFixed(1)}, ${n.me.z.toFixed(1)})`)); }
  }, 40);
}), pts);
const until = (page, fn, ms = 120000) => page.waitForFunction(fn, null, { timeout: ms, polling: 200 });
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/m3a-${name}.jpg`, quality: 85 }); };
const stage = (page) => page.evaluate(() => window.__net.quest.stage);
const t0 = Date.now();
try {
  const a = await player(VASYA), b = await player(MASHA);
  await until(a, () => window.__net.roster.size === 2);
  if (await stage(a) !== 0) throw new Error('сервер должен стартовать с «Тревоги» (без START_STAGE, NO_SAVE=1)');
  await a.waitForTimeout(1500); await shot(a, 'server-room');
  const armed = (p) => p.evaluate(() => window.__net.vitals.armed);
  if (await armed(a)) errors.push('в начале главы у жителя не должно быть оружия');
  // 1. серверная → тоннель → лестница (E)
  await Promise.all([walk(a, [[80, 10], [86, 10], [101.8, 10]]), walk(b, [[80, 10.6], [86, 10.4], [101.8, 10.3]])]);
  for (const p of [a, b]) await p.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); });
  await until(a, () => window.__net.quest.stage === 1, 60000);
  console.log('жилой уровень, стадия 1');
  // 2. свои комнаты: Вася — А1, Маша — Б2
  await Promise.all([walk(a, [[143, 0], [143, 3.6], [143.9, 7.2]]), walk(b, [[161, 0], [161, 3.6], [161.9, 7.2]])]);
  for (const p of [a, b]) await p.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); });
  await Promise.all([a, b].map(p => p.waitForFunction(() => window.__net.hasPip, null, { timeout: 5000 })));
  await Promise.all([walk(a, [[144.2, 4.2]]), walk(b, [[162.2, 4.2]])]);
  for (const p of [a, b]) await p.evaluate(() => { window.__keys.press('KeyZ'); window.__keys.release('KeyZ'); });   // Z — взять всё; E открыла бы окно обыска
  await until(a, () => window.__net.quest.stage === 2, 60000);
  if (!(await armed(a)) || !(await armed(b))) errors.push('после своих комнат оба должны быть с пистолетом');
  await shot(b, 'room');
  console.log('снаряжение забрано, стадия 2');
  // 3. медотсек: доктор, берём Лизу (1)
  await Promise.all([walk(a, [[143, 0], [169, 0], [169, 3.6], [169.4, 5.4]]), walk(b, [[161, 0], [168, 0], [168, 3.4]])]);
  await a.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); });
  await until(a, () => !!window.__net.dlg.node);
  await a.waitForTimeout(700); await shot(a, 'doctor');
  for (let i = 0; i < 6 && await stage(a) === 2; i++) { if (await a.evaluate(() => !!window.__net.dlg.node)) await say(a, i ? '' : 'Лиз').catch(() => say(a, '')); await a.waitForTimeout(600); }   // разговор в несколько реплик
  await until(a, () => window.__net.quest.stage === 3, 30000);
  console.log('доктор: ключ-карта', await a.evaluate(() => window.__net.quest.flags.keycard), 'Лиза с нами', await a.evaluate(() => window.__net.quest.flags.lisa));
  await until(a, () => !!window.__net.lisa, 5000);   // Лиза-компаньон в снимках
  // 4. вентиляция в кафетерии: Вася подсаживает (держит E), Маша лезет (E), потом по лестнице — Вася
  await Promise.all([walk(a, [[169, 3.6], [169, 0], [159.5, 0], [159.5, -4], [166, -9], [167.6, -10.2]]), walk(b, [[168, 0], [159.5, 0], [159.5, -4], [166, -8.6], [169.2, -10.2]])]);
  await a.evaluate(() => window.__keys.press('KeyE'));
  await a.waitForTimeout(600); await shot(b, 'vent');
  await b.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); });
  await b.waitForTimeout(2500);
  console.log('после подсадки', JSON.stringify(await b.evaluate(() => ({ b: [window.__net.me.x.toFixed(1), window.__net.me.z.toFixed(1)], f: window.__net.quest.flags, st: window.__net.quest.stage }))), JSON.stringify(await a.evaluate(() => ({ a: [window.__net.me.x.toFixed(1), window.__net.me.z.toFixed(1)], use: window.__net.vitals.use }))));
  await until(b, () => window.__net.me.x < 30, 30000);
  await a.evaluate(() => window.__keys.release('KeyE'));
  await until(a, () => window.__net.quest.flags.ladder === true, 10000);
  await a.waitForTimeout(400);
  await a.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); });
  await until(a, () => window.__net.me.x < 30, 30000);
  await until(a, () => window.__net.quest.stage === 4, 10000);
  // Лиза догоняет отряд наверху (служебная лестница) и держится рядом
  await until(a, () => window.__net.lisa && window.__net.lisa.view.x < 30, 15000);
  await a.waitForTimeout(2500);
  const ld = await a.evaluate(() => { const n = window.__net, l = n.lisa.view; return Math.hypot(l.x - n.me.x, l.z - n.me.z); });
  if (ld > 8) errors.push(`Лиза должна держаться рядом с отрядом, а она в ${ld.toFixed(1)} м`);
  await a.waitForTimeout(800); await shot(a, 'office');
  console.log(`Начало главы пройдено за ${Math.round((Date.now() - t0) / 1000)} с — оба в офисе смотрителя, стадия «Код гермодвери»`);
} catch (e) { errors.push(String(e?.stack || e)); for (const c of browser.contexts()) for (const p of c.pages()) errors.push(JSON.stringify(await p.evaluate(() => ({ x: window.__net.me.x, z: window.__net.me.z, st: window.__net.quest.stage, f: window.__net.quest.flags, ride: !!window.__net.rides.size })).catch(() => 0))); }
await browser.close();
if (errors.length) console.log('Ошибки:\n' + errors.join('\n'));
console.log(errors.length ? 'E2E FAIL' : 'E2E OK'); process.exit(errors.length ? 1 : 0);
