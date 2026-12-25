// E2E «Арсенал-9» вдвоём: Марта, две подготовки, доска, шахта (громко, тихо или хитро), ящики через лифт или трос, дорога, расчёт.
// Запуск: PLAN=loud|quiet|trick OUT=папка bash tools/e2e.sh h3 7831 START_STAGE=hub. Дальние переходы — переносом, у мест всё клавишами
import { player, VASYA, MASHA, until, shot, tap, hold, walk, say, finish, errors } from './bots.mjs';
import { drive } from './drive.mjs';
const PLAN = process.env.PLAN || 'quiet', TITLE = { loud: 'Громко', quiet: 'Тихо', trick: 'Хитро' }[PLAN];
const pair = [];
try {
  const a = await player(VASYA), b = await player(MASHA); pair.push(a, b); await until(a, () => window.__net.roster.size === 2 && window.__net.cars.size >= 3);
  const dbg = (m, p = a) => p.evaluate(m => window.__net.room.send('dbg', m), m), wait = ms => a.waitForTimeout(ms), T0 = Date.now(), log = (...x) => console.log(`[${Math.round((Date.now() - T0) / 1000)}]`, ...x);
  const face = (p, x, z, pitch = -0.2) => p.evaluate(([x, z, q]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = q; }, [x, z, pitch]);
  const go = async (p, x, z, lx, lz, q) => { await dbg({ at: [x, z] }, p); await wait(1300); await face(p, lx, lz, q); await wait(500); };
  const flag = (f, ms = 20000) => until(a, f => window.__net.quest.flags[f], ms, f), E = async (p, ms = 0) => { if (ms) { await hold(p, 'KeyE'); await wait(ms); await hold(p, 'KeyE', false); } else await tap(p, 'KeyE'); };
  const has = f => a.evaluate(f => !!window.__net.quest.flags[f], f), cases = () => a.evaluate(() => ['h3_c1', 'h3_c2', 'h3_c3'].map(k => String(window.__net.legends.flags[k] || '')));
  const caps = () => Promise.all([a, b].map(p => p.evaluate(() => window.__net.inv.items.caps ?? 0))), below = (p, yes = true) => until(p, y => (window.__net.me.x > 4796) === y, 12000, yes);
  const kill = () => dbg({ kill: true });
  await dbg({ time: 13 * 60 }); await dbg({ flags: ['h1_met', 'h1_done', 'h2_met', 'h2_done', 'm03_fixed', 'm12_done'] }); await dbg({ flag: ['h1_unlocked', true] }); await dbg({ give: { caps: 1000, ammo10: 200 } }); await wait(1200);
  await go(a, 563.15, 476.5, 561, 476.5); await E(a); await say(a, 'Есть ещё'); await shot(a, '01-marta'); await say(a, 'Берёмся'); await flag('h3_met');
  // подготовка порознь
  if (PLAN !== 'loud') { await go(a, 505.2, -336, 505.6, -334.4); await shot(a, '02-knight'); await E(a); await say(a, '200 крышек'); await flag('h3_pass'); }
  if (PLAN !== 'trick') { await go(b, 802, 190.6, 802, 188.8); await shot(b, '03-horn'); await E(b, 3600); await flag('h3_horn'); }
  if (PLAN !== 'quiet') { await go(b, 630.4, 904.6, 630.4, 903.2); await shot(b, '03-crane'); await dbg({ flag: ['h3_jacked', true] }); await go(b, 634, 904.6, 634, 902.8, -0.4); await wait(3200); await shot(b, '03-winch'); await E(b, 3600); await flag('h3_winch'); }
  await go(a, 560.9, 481.3, 558.4, 481.3); await shot(a, '04-board'); await E(a); await say(a, TITLE); await flag('h3_plan_' + PLAN);
  const N = PLAN === 'quiet' ? 3 : PLAN === 'trick' ? 2 : 1, top = PLAN === 'trick' ? [541, 659.6] : [496, 647.8], car = PLAN === 'trick' ? [541, 655.4] : [496, 643.4]; await dbg({ car: [car[0], car[1], 1.571] });
  if (PLAN === 'trick') {
    await go(a, 541, 660, 541, 664, -0.3); await go(b, 545, 658, 541, 664); await shot(b, '05-hatch'); await E(a, 6800); await flag('h3_go'); await wait(500); await shot(b, '06-lid'); await E(a, 2000); await below(a); await dbg({ at: [541.8, 659.8] }, b); await wait(900); await face(b, 541, 664, -0.3); await wait(300); await E(b, 2000); await below(b); await wait(900); await face(b, 4845, -7); await shot(b, '07-store');
  } else {
    if (PLAN === 'loud') { await go(a, 486, 598.8, 486, 600.2); await go(b, 489, 597, 486, 600.2); await shot(b, '05-wall'); await E(a, 3800); await flag('h3_go'); await wait(600); await shot(b, '06-horn'); await dbg({ at: [496, 647.6] }); await dbg({ at: [497, 647] }, b); await wait(1200); }
    else { await go(a, 496, 649, 496, 650); await go(b, 499, 645, 496, 650); await shot(b, '05-booth'); await E(a, 2200); await flag('h3_go'); await wait(2800); await shot(b, '06-open'); }
    await walk(a, [[496, 648.6], [496, 653]]); await below(a); await walk(b, [[496, 648.6], [496, 653]]); await below(b); await wait(700); await face(b, 4814, 0); await shot(b, '07-hall'); if (PLAN === 'loud') { await wait(1500); await shot(b, '08-fight'); await kill(); }
    // щит держит Маша, Вася идёт к двери
    await walk(b, [[4811, -3.4]]); await walk(a, [[4813.2, 0.4]]); await face(a, 4830, 0, -0.05); await wait(300); await shot(a, '09-grids'); await face(b, 4811, -4.6); await wait(300); await E(b, 1700); await flag('h3_dark'); await walk(a, [[4836.8, 0]], 14000); await face(a, 4838, 0); await wait(300);
    if (PLAN === 'loud') await kill(); await E(a, PLAN === 'loud' ? 8800 : 2200); await flag('h3_store'); await wait(1800); await shot(a, '10-store'); await walk(a, [[4840.6, 1.6]]);
    if (PLAN === 'quiet') { if (await has('h3_hot')) throw new Error('сетка задела — тревога'); await walk(a, [[4840.6, -5.8]]); await face(a, 4840.6, -8); await wait(300); await E(a); await until(a, () => !!window.__net.dlg?.node, 6000); await shot(a, '11-clerk'); await say(a, 'Выдайте один'); await wait(800); }
  }
  // носит Вася, Маша внизу гасит сетки или отвлекает
  for (let i = 0; i < N; i++) {
    if (PLAN === 'quiet' && i > 0) { await dbg({ at: [4840.6, -5.8] }, b); await wait(900); await face(b, 4840.6, -8); await wait(300); await E(b); await until(b, () => !!window.__net.dlg?.node, 6000); await wait(400); }
    if (PLAN !== 'quiet') await kill(); const c = (await cases())[i].split('|').map(Number); await dbg({ at: [4861.4, c[1] + (c[1] > 5 ? -0.6 : 0.6)] }); await wait(900); await face(a, c[0], c[1], -0.4); await wait(300); if (!i) await shot(a, '12-case'); await E(a, 1000); await wait(500); if (!(await cases())[i].split('|')[2]) throw new Error(`ящик ${i + 1} не взят`); if (PLAN === 'trick' && !i) { await wait(700); await shot(b, '13-sentry'); await kill(); }
    if (PLAN === 'trick') { await walk(a, [[4855, 0], [4852, 0]], 40000); await wait(1000); await shot(a, '14-hoist'); }
    else { await walk(a, [[4855, i === 0 ? -6 : c[1] * 0.5], [4836.4, 0.2]], 40000).catch(e => log(e.message)); if (!i) await shot(a, '14-carry'); if (PLAN === 'quiet' && i) await b.keyboard.press('Escape'); await dbg({ at: [4811, -3.4] }, b); await wait(900); await face(b, 4811, -4.6); await wait(300); await E(b, 1700); await flag('h3_dark'); await walk(a, [[4836, 0], [4815, 0], [4806, 0]], 60000); }
    await below(a, false); await wait(600); await shot(a, `15-top${i + 1}`); await walk(a, [[top[0], top[1] - 0.6], [car[0], car[1] + 1.8]], 60000).catch(e => log(e.message)); await face(a, car[0], car[1]); await wait(300); await E(a); for (let t = 0; t < 12 && !(await cases())[i].split('|')[4]; t++) await wait(400); const s = (await cases())[i]; if (!s.split('|')[4]) throw new Error(`ящик ${i + 1} не в кузове: ${s}`); log('ящик', i + 1, 'в кузове, до смены', await a.evaluate(() => window.__net.legends.flags.h3_left));
  }
  await dbg({ at: [car[0] + 4, car[1] - 3] }, b); await wait(900); await face(b, car[0], car[1]); await wait(300); await shot(b, '16-loaded');
  if (PLAN === 'quiet' && await has('h3_hot')) log('тревога поднята');
  await dbg({ car: [560, 636, -1.571] }); await wait(700); await dbg({ at: [560, 633.9] }); await dbg({ at: [560, 638.1] }, b); await wait(1200); await E(a); await until(a, () => !!window.__net.drive, 6000); await E(b); await until(b, () => !!window.__net.seatOf(window.__net.id), 6000);
  let chase = 0; const iv = setInterval(async () => { try { chase = Math.max(chase, await a.evaluate(() => [...window.__net.enemies.values()].filter(e => e.type === 'order_apc' && e.view.state !== 3).length)); } catch { /* страница закрыта */ } }, 1000);
  const r = await drive(a, [[600, 636], [640, 636], [690, 636]], { ms: 45000 }).catch(e => ({ ошибка: e.message })); await wait(1500); await face(b, 600, 636, -0.05); await wait(600); await shot(b, '17-chase'); clearInterval(iv); log('дорога', JSON.stringify(r), 'броневик', chase); if (!chase && PLAN !== 'quiet') errors.push('погони не было');
  await dbg({ car: [570.5, 486, 1.571] }); await until(a, n => +window.__net.legends.flags.h3_in === n, 15000, N); await wait(500); await E(a); await E(b); await wait(1200); await go(a, 570, 480.4, 566.5, 484); await shot(a, '18-pallet');
  const c = await caps(); await go(a, 563.15, 476.5, 561, 476.5); await E(a); await say(a, N === 3 ? 'Считай' : 'Хватит'); await flag('h3_done'); await wait(1500); const d = await caps(); log('добыча', d[0] - c[0], d[1] - c[1]); if (d[0] - c[0] !== 2000 + 1000 * N || d[1] - c[1] !== d[0] - c[0]) errors.push('добыча не каждому'); await shot(a, '19-done');
  await dbg({ weapon: 'tesla' }); for (let i = 0; i < 9 && await a.evaluate(() => window.__net.vitals.weapon) !== 'tesla'; i++) { await a.mouse.wheel(0, 100); await wait(500); } await shot(a, '20-tesla');
} catch (e) { errors.push(e.message); for (const p of pair) { console.log(JSON.stringify(await p.evaluate(() => ({ x: +window.__net.me.x.toFixed(1), z: +window.__net.me.z.toFixed(1), флаги: Object.keys(window.__net.quest.flags).filter(k => k.startsWith('h3_')).join(' '), осталось: window.__net.legends.flags.h3_left, рука: document.querySelector('.use')?.textContent }))).slice(0, 700)); await shot(p, 'sboy-' + pair.indexOf(p)); } }
await finish('Арсенал-9');
