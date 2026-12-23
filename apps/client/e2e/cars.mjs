// E2E машин: вдвоём сесть в пикап, проехать по шоссе по точкам с пассажиром в кузове, сбить гуля, прыгнуть на багги с трамплина, выйти.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 LAG_MS=120 START_STAGE=light npm run start.  node apps/client/e2e/cars.mjs [--shots dir]
import { player, VASYA, MASHA, until, shot, tap, hold, finish, errors, pages } from './bots.mjs';
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
/** Вести машину по точкам: руль — к следующей, перед поворотом сбрасывает газ; возвращает время, среднюю и худшую поправку предсказания */
const drive = (page, pts, o = {}) => page.evaluate(([pts, o]) => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, t0 = Date.now(), top = []; let i = 0, air = 0, worst = 0, fast = 0, sum = 0, cnt = 0, back = 0, still = 0;
  const free = () => { for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'Space']) k.release(c); };
  const iv = setInterval(() => {
    const d = n.drive; if (!d) return; const s = d.s, [tx, tz] = pts[i], dx = tx - s.x, dz = tz - s.z, v = Math.hypot(s.vx, s.vz);
    fast = Math.max(fast, v); if (!s.ground) air++; worst = Math.max(worst, n.stats.corr); sum += n.stats.corr; cnt++;
    if (Math.hypot(dx, dz) < 5) { if (++i >= pts.length) { free(); k.press('Space'); if (v < 0.5 || Date.now() - t0 > 90000) { /* */ } clearInterval(iv); setTimeout(() => { k.release('Space'); done({ sec: (Date.now() - t0) / 1000, fast: +(fast * 3.6).toFixed(0), air, worst: +worst.toFixed(2), avg: +(sum / cnt).toFixed(3) }); }, 2600); return; } }
    let a = Math.atan2(-dx, -dz) - s.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); still = v < 0.6 ? still + 1 : 0; if (still > 30) { back = 26; still = 0; } free();
    if (back > 0) { back--; k.press('KeyS'); k.press(a > 0 ? 'KeyD' : 'KeyA'); return; }
    if (a > 0.06) k.press('KeyA'); if (a < -0.06) k.press('KeyD'); if (Math.abs(a) < 0.5 || v < 7) k.press('KeyW'); if (o.boost && Math.abs(a) < 0.15) k.press('ShiftLeft');
    if (Date.now() - t0 > 90000) { clearInterval(iv); free(); fail(new Error(`не доехал до ${pts[i]}: (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`)); }
  }, 40);
}), [pts, o]);
const need = (ok, why) => { if (!ok) throw new Error(why); };
try {
  const a = await player(VASYA), b = await player(MASHA); await until(a, () => window.__net.roster.size === 2 && window.__net.cars.size >= 3);
  await dbg(a, { flags: ['m03_fixed'] });   // debug-команда car двигает пожарный пикап, а до ремонта он не едет
  await dbg(a, { car: [509.6, 122, 0] });   // пикап — на дорогу, где бы он ни стоял в мире
  await dbg(a, { at: [507.8, 122] }); await dbg(b, { at: [511.2, 122] }); await a.waitForTimeout(1200);
  await tap(a, 'KeyE'); await until(a, () => !!window.__net.drive, 5000); await tap(b, 'KeyE'); await until(b, () => window.__net.seatOf(window.__net.id)?.[1] === 1, 5000); await tap(b, 'KeyF'); await until(b, () => window.__net.seatOf(window.__net.id)?.[1] === 2, 5000);
  await a.waitForTimeout(600); await shot(a, 'car-in'); console.log('сели: Вася за рулём, Маша в кузове');
  await dbg(a, { spawn: ['ghoul', 511.5, 60] }); setTimeout(() => void shot(b, 'car-bed'), 2600);
  const gap = b.evaluate(() => new Promise(r => { let w = 0; const n = window.__net, t = setInterval(() => { const c = n.seatOf(n.id)?.[0]; if (c) w = Math.max(w, Math.hypot(window.__me.root.getWorldPosition(window.__cam.position.clone()).x - c.view.x, window.__me.root.getWorldPosition(window.__cam.position.clone()).z - c.view.z)); }, 50); setTimeout(() => { clearInterval(t); r(+w.toFixed(2)); }, 9000); }));
  const r = await drive(a, [[513.5, 100], [511.5, 72], [510, 46], [520, 20], [512, -6], [497, -32]]); console.log('шоссе', JSON.stringify(r)); await shot(a, 'car-road');
  need(r.worst < 1.5, `предсказание расходится с сервером: ${r.worst} м`); need(r.fast > 45, 'слишком медленно'); const g = await gap; need(g < 2.4, `пассажир отстаёт от машины: ${g} м`);
  console.log('пассажир едет вместе с машиной, дальше всего от центра —', g, 'м');
  await tap(a, 'KeyH'); await a.waitForTimeout(300); await tap(b, 'KeyE'); await tap(a, 'KeyE'); await until(a, () => !window.__net.seatOf(window.__net.id), 4000); await a.waitForTimeout(500);
  need(await a.evaluate(() => { const n = window.__net, c = [...n.cars.values()].find(c => c.type === 'farmer').view; return Math.hypot(n.me.x - c.x, n.me.z - c.z) > 1.2; }), 'вышел внутрь машины');
  await dbg(a, { at: [495.4, 2.6] }); await a.waitForTimeout(1200); await tap(a, 'KeyE'); await until(a, () => !!window.__net.drive, 5000); setTimeout(() => void shot(a, 'car-jump'), 6000);
  const j = await drive(a, [[482, 34], [470, 44], [470, 20], [470, -2]]); console.log('трамплин', JSON.stringify(j)); need(j.air > 3, 'не взлетел'); need(j.worst < 1.5, `предсказание на трамплине: ${j.worst} м`);
} catch (e) { errors.push(e.message); for (const [i, p] of pages.entries()) await shot(p, `car-fail${i}`); }
await finish('машины');
