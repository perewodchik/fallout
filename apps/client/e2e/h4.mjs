// E2E «Хранилище Смотрителей» вдвоём: Марта, дверь в лаборатории, рубильник, четыре комнаты текущей недели, Казначей с обмоткой, сейф, подъём, повторный спуск.
// Запуск: OUT=папка bash tools/e2e.sh h4 7831 START_STAGE=hub. Дорога до лаборатории — переносом, внизу всё ногами и клавишами
import { player, VASYA, MASHA, until, shot, tap, hold, walk, say, finish, errors } from './bots.mjs';
import { fight } from './storylib.mjs';
const pair = [];
try {
  const a = await player(VASYA), b = await player(MASHA); pair.push(a, b); await until(a, () => window.__net.roster.size === 2);
  const T0 = Date.now(), log = (...x) => console.log(`[${Math.round((Date.now() - T0) / 1000)}]`, ...x), wait = ms => a.waitForTimeout(ms), dbg = (m, p = a) => p.evaluate(m => window.__net.room.send('dbg', m), m);
  const face = (p, x, z, q = -0.2) => p.evaluate(([x, z, q]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = q; }, [x, z, q]);
  const flag = (f, ms = 20000) => until(a, f => window.__net.quest.flags[f], ms, f), has = f => a.evaluate(f => !!window.__net.quest.flags[f], f), press = async (p, ms) => { await hold(p, 'KeyE'); await wait(ms); await hold(p, 'KeyE', false); };
  const spot = id => a.evaluate(id => { const S = window.__shared, l = S.layout4(Number(window.__net.legends.flags.h4_week)); S.place4(l.week, S.INTERACT); const i = S.INTERACT.find(i => i.id === id); return [i.x, i.z, i.hold]; }, id), to = async (p, x, z, lx, lz, q) => { await dbg({ at: [x, z] }, p); await wait(900); await face(p, lx, lz, q); await wait(300); };
  /** Подойти к точке комнаты со стороны прохода и сделать дело */
  const act = async (p, id, near = 1.1) => { const [x, z, h] = await spot(id), s = Math.sign(z) || 1; await walk(p, [[x, z - s * near]], 25000); await face(p, x, z + s * 0.5, -0.3); await wait(250); await press(p, h * 1000 + 500); await wait(300); };
  await dbg({ time: 13 * 60 }); await dbg({ flags: ['h1_met', 'h1_done', 'h2_met', 'h2_done', 'h3_met', 'h3_done', 'm03_fixed', 'm12_done', 'm13_door', 'm13_lift', 'm13_done', 'm14_done'] }); await dbg({ flag: ['h1_unlocked', true] }); for (const p of [a, b]) await dbg({ level: 14, give: { rifle: 1, ammo556: 1200, stim: 6 } }, p); await wait(1500);
  await to(a, 563.15, 476.5, 561, 476.5); await tap(a, 'KeyE'); await say(a, 'Есть ещё'); await say(a, 'Берёмся'); await flag('h4_met');
  await to(a, 4148.8, 9.4, 4152, 9.4); await to(b, 4144.6, 4.6, 4144.6, 2); await shot(b, '01-table'); await shot(a, '02-door'); await press(a, 2100); await until(a, () => window.__net.me.x > 4890, 8000); await to(b, 4148.8, 9.4, 4152, 9.4); await press(b, 2100); await until(b, () => window.__net.me.x > 4890, 8000);
  const week = await a.evaluate(() => { const l = window.__shared.layout4(Number(window.__net.legends.flags.h4_week)); return l; }); log('неделя', JSON.stringify(week)); await wait(600); await face(b, 4906, 5.6, 0); await shot(b, '03-rules'); await face(a, 4912, 0); await shot(a, '04-lobby');
  await walk(a, [[4909.4, 2.2]]); await face(a, 4912, 2.6); await wait(250); await press(a, 1500); await flag('h4_go'); await wait(3400);
  for (let i = 0; i < 4; i++) {
    const k = week.rooms[i], x0 = 4912 + i * 24, door = `h4_d${i + 1}`; await walk(a, [[x0 - 1, 0], [x0 + 1.8, 0]], 25000); await walk(b, [[x0 - 1, 0.4], [x0 + 1.6, 1]], 25000); await face(b, x0 + 14, 0, -0.08); await wait(500); await shot(b, `1${i}-${k}`); const t = Date.now();
    if (k === 'guard') await Promise.all([a, b].map(p => fight(p, f => window.__net.quest.flags[f], { ms: 90000, arg: door })));
    if (k === 'keys') { for (const j of week.order) await act(a, `h4_key${j}`); }
    if (k === 'steam') { await fight(a, () => ![...window.__net.enemies.values()].some(e => e.view.state !== 3 && e.view.x > 4900), { ms: 60000 }); for (const j of [0, 1, 2]) if (!await has(`h4_v${j}`)) await act(j % 2 ? b : a, `h4_valve${j}`, 1); }
    if (k === 'files') { await shot(b, `1${i}-files-near`); await act(a, `h4_file${week.file}`); }
    if (k === 'floor') { const [x, z] = await spot('h4_panel'); for (const s of [3.8, 7.5, 10.5, 13.5, 16.5, 19.8]) { const j = [6, 9, 12, 15, 18].findIndex(q => q > s - 3.1 && q < s); if (j >= 0) await until(a, j => { const S = window.__shared, t = window.__net.viewTime() / 1000; return !S.stripOn(j, t) && !S.stripOn(j, t + 0.7); }, 9000, j); await walk(a, [[x0 + s, 0]], 6000); } await walk(a, [[x - 0.9, z]]); await face(a, x + 0.5, z, -0.3); await wait(250); await press(a, 2500); }
    if (k === 'lock') { const [x, z] = await spot('h4_count'); await walk(a, [[x - 1, 0], [x - 0.9, z]]); await face(a, x + 0.6, z, -0.3); await wait(250); await press(a, 2000); await flag('h4_lockon'); await wait(3000); await shot(b, `1${i}-lock-wave`); await Promise.all([a, b].map(p => fight(p, f => window.__net.quest.flags[f], { ms: 100000, arg: door }))); }
    await flag(door); log(k, Math.round((Date.now() - t) / 1000), 'с'); await fight(a, () => ![...window.__net.enemies.values()].some(e => e.view.state !== 3 && e.view.x > 4900 && Math.hypot(e.view.x - window.__net.me.x, e.view.z - window.__net.me.z) < 26), { ms: 40000 }).catch(e => log(e.message)); await wait(2500);
  }
  await walk(a, [[5007, 0], [5009.6, 0]], 25000); await walk(b, [[5007, 0.5], [5009.4, 1.2]], 25000); await face(b, 5022, 0, -0.02); await wait(700); await shot(b, '20-boss');
  for (let r = 0; r < 3; r++) {
    await Promise.all([a, b].map(p => fight(p, () => window.__net.quest.flags.h4_shield || window.__net.quest.flags.h4_d5, { ms: 150000 }))); if (await has('h4_d5')) break; log('обмотка', r + 1); await face(b, 5021, 0, -0.05); await shot(b, `21-coil${r + 1}`);
    await Promise.all([act(a, 'h4_sw0', 1), act(b, 'h4_sw1', 1)]); for (const [p, id, s] of [[a, 'h4_sw0', 'h4_s0'], [b, 'h4_sw1', 'h4_s1']]) if (await has('h4_shield') && !await has(s)) await act(p, id, 0.8); await until(a, () => !window.__net.quest.flags.h4_shield, 6000);
  }
  await flag('h4_d5'); await wait(5000); await walk(a, [[5029, 0], [5032.6, 0]], 20000); await walk(b, [[5028, 1]], 20000); await face(a, 5035, 0, -0.3); await face(b, 5035, 0); await wait(300); await shot(b, '22-vault'); const caps = () => Promise.all([a, b].map(p => p.evaluate(() => window.__net.inv.items.caps ?? 0))), c = await caps(); await press(a, 5600); await flag('h4_won'); await wait(900); const d = await caps(); log('награда', d[0] - c[0], d[1] - c[1], await a.evaluate(() => window.__net.legends.flags.h4_best)); if (d[0] - c[0] < 15000 || d[0] - c[0] !== d[1] - c[1]) errors.push('награда не каждому'); await shot(a, '23-loot');
  await until(a, () => window.__net.me.x < 4300, 20000); await wait(900); await to(a, 4144.6, 4.4, 4144.6, 2, 0); await shot(a, '24-best');
} catch (e) { errors.push(e.message); for (const p of pair) { console.log(JSON.stringify(await p.evaluate(() => ({ x: +window.__net.me.x.toFixed(1), z: +window.__net.me.z.toFixed(1), флаги: Object.keys(window.__net.quest.flags).filter(k => k.startsWith('h4_')).join(' '), враги: [...window.__net.enemies.values()].filter(e => e.view.state !== 3 && e.view.x > 4890).map(e => [e.type, +e.view.x.toFixed(1), +e.view.z.toFixed(1), +e.view.hp.toFixed(2)]) }))).slice(0, 900)); await shot(p, 'sboy-' + pair.indexOf(p)); } }
await finish('Хранилище Смотрителей');
