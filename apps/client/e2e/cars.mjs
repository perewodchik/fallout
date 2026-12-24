// E2E машин: вдвоём сесть в пикап, проехать по шоссе по точкам с пассажиром в кузове, сбить гуля, прыгнуть на багги с трамплина, выйти.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 LAG_MS=120 START_STAGE=light npm run start.  node apps/client/e2e/cars.mjs [--shots dir]
import { player, VASYA, MASHA, until, shot, tap, hold, finish, errors, pages } from './bots.mjs';
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
import { drive } from './drive.mjs';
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
