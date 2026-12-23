// E2E: два «бота» проходят главу 1 (финал побега) целиком — как игроки, клавишами: идти, удерживать E, выбирать реплику.
// Сервер: NO_SAVE=1 GOD_MODE=1 START_STAGE=code npm run start (финал главы; начало — e2e/chapter.mjs).  node apps/client/e2e/mission.mjs [--shots dir]
import { browser, errors, player, say, shots, VASYA, MASHA } from './bots.mjs';   // вход общий: он закрывает и пролог нового героя
/** Идти по точкам: путь до каждой — через дверные проёмы (та же навигация, что у ИИ: window.__nav = pathStep), W + Shift */
const walk = (page, pts) => page.evaluate(pts => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, nav = window.__nav, t0 = Date.now(); let i = 0;
  k.press('ShiftLeft');
  const iv = setInterval(() => {
    const [tx, tz] = pts[i];
    if (Math.hypot(tx - n.me.x, tz - n.me.z) < 0.6) { if (++i >= pts.length) { clearInterval(iv); k.release('KeyW'); k.release('ShiftLeft'); done(true); } return; }
    const [x, z] = nav ? nav(n.me.x, n.me.z, tx, tz) : [tx, tz], dx = x - n.me.x, dz = z - n.me.z;
    k.look.yaw = Math.atan2(-dx, -dz); k.look.pitch = -0.2; k.press('KeyW');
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
  for (let i = 0; i < 14 && !(await a.evaluate(() => window.__net.quest.flags.code)); i++) {
    // четыре промаха (около 4% полей) — терминал закрыт на 15 с: ждём и садимся заново, как игрок
    if (!(await a.evaluate(() => window.__net.hack.open))) { await a.waitForTimeout(16000); await a.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); }); await until(a, () => window.__net.hack.open); await a.waitForTimeout(600); }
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
  await walk(a, [[10, 9], [0, -1.5]]);
  await until(a, () => window.__net.enemies.size > 0);
  for (let i = 0; i < 5 && !(await a.evaluate(() => !!window.__net.dlg.node)); i++) { await a.waitForTimeout(500); await a.evaluate(() => { window.__keys.press('KeyE'); window.__keys.release('KeyE'); }); await a.waitForTimeout(700); }
  console.log('подсказка', await a.evaluate(() => [...document.querySelectorAll('.prompt, .toast')].map(e => e.textContent).join(' | ')));
  console.log('у Хвата', JSON.stringify(await a.evaluate(() => ({ me: [window.__net.me.x, window.__net.me.z], st: window.__net.quest.stage, hv: window.__net.quest.hvat, en: window.__net.enemies.size, dlg: window.__net.dlg }))));
  await until(a, () => !!window.__net.dlg.node);
  await a.waitForTimeout(800); await shot(b, 'dialog');
  console.log('реплики', await a.evaluate(() => [...document.querySelectorAll('.dialog .opts button')].map(b => b.textContent.slice(0, 60)).join(' | ')));
  for (let i = 0; i < 6 && await stage(a) === 5 && await a.evaluate(() => !!window.__net.dlg.node); i++) await say(a, i ? '' : 'Красноречие').catch(() => say(a, ''));
  console.log('после разговора', await a.evaluate(() => JSON.stringify({ hv: window.__net.quest.hvat, st: window.__net.quest.stage, node: window.__net.dlg.node })));
  await until(a, () => window.__net.quest.stage === 6, 30000);
  console.log('Хват:', await a.evaluate(() => window.__net.quest.hvat));
  // 3. дверь: Вася вводит код, Маша держит рычаг
  await Promise.all([walk(a, [[-8, 1], [-16.3, -2]]), walk(b, [[9.5, 12.2], [9.5, 9], [6, 0], [4.6, -8.5]])]);
  await a.evaluate(() => window.__keys.press('KeyE'));
  await until(a, () => window.__net.quest.flags.unlocked === true);
  await a.evaluate(() => window.__keys.release('KeyE'));
  await b.evaluate(() => window.__keys.press('KeyE'));
  await until(b, () => window.__net.door > 0.45, 90000);
  await shot(b, 'door');
  await until(b, () => window.__net.quest.stage === 7, 90000);
  await b.evaluate(() => window.__keys.release('KeyE'));
  console.log('дверь открыта, врагов', await b.evaluate(() => window.__net.enemies.size));
  // 4. выход через пещеру
  await Promise.all([walk(a, [[-2, -9], [0, -14], [0, -23]]), walk(b, [[2, -12], [0, -16], [0.5, -23]])]);
  // на загруженной машине сервер отстаёт и возвращает ушедшего вперёд на пару шагов: дошагиваем до черты выхода, как сделал бы игрок
  for (let i = 0; i < 5 && !(await a.evaluate(() => !!window.__net.quest.done)); i++) { await a.waitForTimeout(3000); if (!(await a.evaluate(() => !!window.__net.quest.done))) await Promise.all([walk(a, [[-0.6, -26]]), walk(b, [[0.8, -26]])]); }
  await until(a, () => !!window.__net.quest.done, 20000);
  await a.waitForTimeout(500); await shot(a, 'done');
  const done = await a.evaluate(() => window.__net.quest.done);
  console.log(`Глава пройдена за ${Math.round((Date.now() - t0) / 1000)} с: ${JSON.stringify(done.stats)}`);
} catch (e) { errors.push(String(e?.message || e)); }
await browser.close();
if (errors.length) console.log('Ошибки:\n' + errors.join('\n'));
console.log(errors.length ? 'E2E FAIL' : 'E2E OK'); process.exit(errors.length ? 1 : 0);
