// E2E «Первый Атомный» вдвоём: Марта, две подготовки, доска, банк (громко, тихо или хитро), золото в кузов, погоня, расчёт.
// Запуск: PLAN=loud|quiet|trick OUT=папка bash tools/e2e.sh h2 7831 START_STAGE=hub. Дальние переходы — переносом, у мест всё клавишами
import { player, VASYA, MASHA, until, shot, tap, hold, walk, say, finish, errors } from './bots.mjs';
import { drive } from './drive.mjs';
const PLAN = process.env.PLAN || 'loud', TITLE = { loud: 'Громко', quiet: 'Тихо', trick: 'Хитро' }[PLAN];
try {
  const a = await player(VASYA), b = await player(MASHA); await until(a, () => window.__net.roster.size === 2 && window.__net.cars.size >= 3);
  const dbg = (m, p = a) => p.evaluate(m => window.__net.room.send('dbg', m), m), wait = ms => a.waitForTimeout(ms), log = (...x) => console.log(...x);
  const face = (p, x, z, pitch = -0.2) => p.evaluate(([x, z, q]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = q; }, [x, z, pitch]);
  const go = async (p, x, z, lx, lz, q) => { await dbg({ at: [x, z] }, p); await wait(1300); await face(p, lx, lz, q); await wait(500); };
  const flag = (f, ms = 20000) => until(a, f => window.__net.quest.flags[f], ms, f), E = async (p, ms = 0) => { if (ms) { await hold(p, 'KeyE'); await wait(ms); await hold(p, 'KeyE', false); } else await tap(p, 'KeyE'); };
  const has = f => a.evaluate(f => !!window.__net.quest.flags[f], f), crates = () => a.evaluate(() => ['h2_g1', 'h2_g2', 'h2_g3'].map(k => String(window.__net.legends.flags[k] || '')));
  const caps = () => Promise.all([a, b].map(p => p.evaluate(() => window.__net.inv.items.caps ?? 0)));
  await dbg({ time: 13 * 60 }); await dbg({ flags: ['h1_met', 'h1_done', 'm03_fixed'] }); await dbg({ flag: ['h1_unlocked', true] }); await dbg({ give: { caps: 1000, ammo10: 200 } }); await dbg({ give: { ammo10: 200 } }, b);
  await go(a, 563.15, 476.5, 561, 476.5); await E(a); await say(a, 'Есть ещё'); await shot(a, '01-marta'); await say(a, 'Берёмся'); await flag('h2_met');
  // подготовка порознь: карта у Пломбира; разрядник вдвоём или резак у бригады
  await go(a, 1150.6, 44.6, 1150.2, 42.65); await shot(a, '02-stop'); await E(a); await say(a, PLAN === 'quiet' ? '250 крышек' : 'уволены'); await flag('h2_card');
  if (PLAN === 'trick') { await go(a, 1127.4, 347.6, 1128.5, 348.4, -0.4); await go(b, 1122, 343, 1125.4, 351.6); await shot(b, '03-crew'); await E(a, 700); await wait(900); await shot(b, '03-crew-angry'); await dbg({ kill: true }); await wait(1200); await E(a, 2600); await flag('h2_cutter'); }
  else { await go(a, 883.4, 123, 883.4, 121.7, -0.3); await go(b, 896.6, 123, 896.6, 121.7, -0.3); await E(a, 1400); await E(b, 1400); await wait(500); await shot(a, '03-switch'); await walk(a, [[889.6, 120]]); await face(a, 889.6, 118, -0.3); await wait(300); await shot(a, '03-coil'); await E(a, 3500); await flag('h2_jam'); }
  await go(a, 560.9, 480.4, 558.4, 480.4); await shot(a, '04-board'); await E(a); await say(a, TITLE); await flag('h2_plan_' + PLAN);
  await dbg({ car: [911.7, 312, 0] });
  if (PLAN === 'trick') {
    await go(a, 900.6, 342.4, 900.6, 341.4, -0.6); await go(b, 901.6, 342.4, 900.6, 341.4, -0.6); await shot(a, '05-manhole'); await E(a, 2600); await flag('h2_go'); await E(b, 2600); await wait(1500); await shot(b, '06-cell');
    await walk(a, [[905.7, 325.6]]); await walk(b, [[907.7, 325.6]]); await face(a, 906.2, 327, -0.1); await face(b, 907.2, 327, -0.1); await wait(400); await hold(a, 'KeyE'); await hold(b, 'KeyE'); await wait(6000); await shot(b, '07-cutting'); await wait(6800); await hold(a, 'KeyE', false); await hold(b, 'KeyE', false); await flag('h2_open'); await wait(700); await shot(a, '08-sentry');
    await dbg({ kill: true }); await wait(800); await walk(a, [[906.7, 326.6], [908, 330], [908.2, 332.2]]); await face(a, 910, 332.2); await wait(300); await shot(a, '09-wheel'); await E(a, 4600); await flag('h2_vault');
  } else {
    if (PLAN === 'loud') { await go(a, 927.8, 334.6, 926, 334.6); await go(b, 929, 332.4, 926, 330); await shot(b, '05-front'); await E(a, 3600); await flag('h2_go'); await wait(500); await shot(b, '06-breach'); await dbg({ kill: true }); await wait(500); await walk(a, [[927.8, 330], [922, 329]]); await walk(b, [[924, 330.6]]); await shot(b, '06-hall'); }
    else { await go(a, 928, 330, 926, 330); await go(b, 929.6, 331.4, 926, 330); await shot(b, '05-front'); await E(a, 2100); await flag('h2_go'); await wait(1200); await walk(b, [[927, 330], [922, 328.4], [920.6, 326.6]]); await walk(a, [[924, 330.2], [919, 329.4]]); await shot(a, '06-hall'); await face(b, 919.2, 326.2); await wait(300); await E(b); await until(b, () => !!window.__net.dlg?.node, 6000); await shot(b, '07-boss'); }
    await walk(a, [[919, 323.9], [916, 323.7]]); await face(a, 914, 323.7); await wait(300); await E(a, 4600); await flag('h2_staff'); await wait(800); await walk(a, [[913, 323.7], [911.6, 326], [911.2, 330.2]]); await face(a, 910, 330.2); await wait(300); await shot(a, '08-lock'); await E(a, 2000); await flag('h2_lock');
    await walk(a, [[911.2, 334.2]]); await face(a, 910, 334.4); await wait(300); let shots = 0; for (let i = 0; i < 16 && !await has('h2_vault'); i++) { await E(a, 3400); await wait(200); if (i === 2) await shot(a, '09-crank'); if (PLAN === 'loud' && await a.evaluate(() => [...window.__net.enemies.values()].some(e => e.type.startsWith('synd_') && e.view.state !== 3))) { if (!shots++) { await face(b, 932, 330, -0.05); await wait(300); await shot(b, '10-wave'); } await dbg({ kill: true }); } }
    await flag('h2_vault', 60000); await wait(2600); await shot(a, '11-open');
  }
  // золото: двое носят, ворота, кузов
  const lever = async p => { await walk(p, [[913, 323]]); await face(p, 914.6, 321.9); await wait(300); await E(p, 2600); await flag('h2_gate'); };
  await dbg({ at: [912.4, 324] }, b); await wait(900); if (PLAN !== 'quiet') await lever(b); await wait(300);
  const car = await a.evaluate(() => { const c = window.__net.cars.get(1).view; return [c.x, c.z]; }), N = PLAN === 'quiet' ? 2 : 3;
  for (let i = 0; i < N; i++) {
    const c = (await crates())[i].split('|').map(Number); if (PLAN === 'loud') await dbg({ kill: true }); await dbg({ at: [907.4, 331.8] }); await wait(900); await walk(a, [[c[0] + 1, c[1]]]).catch(() => {}); await face(a, c[0], c[1], -0.5); await wait(300); if (!i) await shot(a, '12-gold'); await E(a, 1000); await wait(500); if (!(await crates())[i].split('|')[2]) throw new Error(`ящик ${i + 1} не взят`);
    if (PLAN === 'quiet' && !i) { await walk(a, [[908, 332.2], [911.4, 332.2]], 40000); await shot(a, '13-carry'); await face(b, 914, 323.7); }
    if (PLAN === 'quiet' && !await has('h2_gate')) await lever(b);
    await walk(a, [[908, 332.2], [911.5, 332.2], [911.7, 324], [911.7, 319]], 60000, true); await wait(200); if (!i) await shot(a, '14-gate'); await walk(a, [[car[0], car[1] + 3.3]], 30000, true).catch(e => log(e.message)); await wait(300); await E(a); await wait(700); const s = (await crates())[i]; if (!s.split('|')[4]) throw new Error(`ящик ${i + 1} не в кузове: ${s}`);
  }
  await dbg({ at: [car[0] + 4, car[1] + 3] }, b); await wait(900); await face(b, car[0], car[1]); await wait(300); await shot(b, '15-loaded'); if (PLAN === 'loud') await dbg({ kill: true });
  // дорога: выезд к шоссе, потом на запад
  await dbg({ car: [940, 300, 3.14] }); await wait(700); await dbg({ at: [938, 300] }); await dbg({ at: [942, 300] }, b); await wait(1200); await E(a); await until(a, () => !!window.__net.drive, 6000); await E(b); await until(b, () => !!window.__net.seatOf(window.__net.id), 6000);
  let chase = 0; const iv = setInterval(async () => { try { chase = Math.max(chase, await a.evaluate(() => [...window.__net.enemies.values()].filter(e => e.type === 'synd_buggy' && e.view.state !== 3).length)); } catch { /* страница закрыта */ } }, 1000);
  const r = await drive(a, [[948, 280], [960, 235], [972, 190], [984, 155], [990, 130], [995, 90], [1000, 58], [985, 48], [950, 47], [900, 46], [850, 47], [800, 48]], { ms: 150000 }); await shot(b, '16-chase'); clearInterval(iv); log('дорога', JSON.stringify(r), 'багги', chase); if (!chase) errors.push('погони не было');
  await dbg({ car: [570.5, 486, 1.571] }); await until(a, n => +window.__net.legends.flags.h2_in === n, 15000, N); await wait(500); await E(a); await E(b); await wait(1200); await go(a, 570, 480.4, 566.5, 484); await shot(a, '17-pallet');
  const c = await caps(); await go(a, 563.15, 476.5, 561, 476.5); await E(a); await say(a, N === 3 ? 'Считай' : 'Хватит'); await flag('h2_done'); await wait(1500); const d = await caps(); log('добыча', d[0] - c[0], d[1] - c[1]); if (d[0] - c[0] !== 1500 + 2500 * N || d[1] - c[1] !== d[0] - c[0]) errors.push('добыча не каждому'); await shot(a, '18-done');
} catch (e) { errors.push(e.message); }
await finish('Первый Атомный');
