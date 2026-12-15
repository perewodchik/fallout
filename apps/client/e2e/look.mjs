// E2E «глазами»: покраска и вид сверху на базе, Клод за рулём, рейдер в противогазе, падение рэгдоллом. Снимки — в --shots.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 START_STAGE=light npm run start.
import { player, MASHA, until, shot, tap, finish, errors } from './bots.mjs';
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m), bl = (p, m) => p.evaluate(m => window.__net.build(m), m);
const look = (p, yaw, pitch) => p.evaluate(([y, q]) => { window.__keys.look.yaw = y; window.__keys.look.pitch = q; }, [yaw, pitch]);
const need = (ok, why) => { if (!ok) throw new Error(why); };
try {
  const a = await player(MASHA); await dbg(a, { flags: ['klodMet'], give: { steel: 300, wood: 300, concrete: 300, screw: 300, ammo10: 200 } }); await dbg(a, { at: [535, 66] }); await a.waitForTimeout(1200);
  await bl(a, { do: 'plan', id: 'shed', gx: 3, gz: 3, r: 0, m: 'metal' }); await until(a, () => window.__net.base.pieces.size > 5, 8000);
  const list = await a.evaluate(() => [...window.__net.base.pieces.values()].map(q => q.id)); for (const [i, id] of list.entries()) await bl(a, { do: 'paint', id, c: 1 + i % 7 });
  await until(a, () => [...window.__net.base.pieces.values()].filter(q => q.c).length > 4, 6000); await look(a, 0.2, -0.1); await a.waitForTimeout(1200); await shot(a, 'look-paint');
  await tap(a, 'KeyB'); await tap(a, 'KeyV'); await a.waitForTimeout(600); need(await a.evaluate(() => window.__build.top), 'вид сверху не включился'); await look(a, 0.1, -0.1); await a.waitForTimeout(500); await shot(a, 'look-top');
  need(await a.evaluate(() => window.__build.ghost.length > 0), 'призрак детали не виден сверху'); const old = await a.evaluate(() => ({ ...window.__build.cur })); await a.evaluate(() => { window.__keys.look.yaw -= 0.4; }); await a.waitForTimeout(300);
  need(await a.evaluate(o => Math.hypot(window.__build.cur.x - o.x, window.__build.cur.z - o.z) > 0.5, old), 'курсор не двигается'); await tap(a, 'KeyB'); await a.waitForTimeout(400); console.log('покраска и вид сверху — есть');
  // рейдер в маске и рэгдолл
  await dbg(a, { at: [440, 40] }); await a.waitForTimeout(700); await look(a, 0, -0.05); for (const [i, x] of [437.6, 438.5, 439.4, 440.3, 441.2, 442.1].entries()) await dbg(a, { spawn: [i % 2 ? 'raider_rifle' : 'raider_shot', x, 37.6], passive: true, yaw: 0 }); await a.waitForTimeout(1600);
  const face = () => a.evaluate(() => { const n = window.__net, e = [...n.enemies.values()].sort((p, q) => Math.hypot(p.view.x - n.me.x, p.view.z - n.me.z) - Math.hypot(q.view.x - n.me.x, q.view.z - n.me.z))[0]; if (!e) return null; const c = window.__cam.position; window.__keys.look.yaw = Math.atan2(-(e.view.x - c.x), -(e.view.z - c.z)); window.__keys.look.pitch = -0.04; window.__keys.mouse.aim = true; return [e.type, e.view.x, e.view.z]; });
  console.log('враг рядом', await face()); for (let i = 0; i < 6; i++) { await face(); await a.waitForTimeout(120); } await shot(a, 'look-raider'); await dbg(a, { kill: true }); await a.waitForTimeout(1300); await shot(a, 'look-ragdoll'); await a.evaluate(() => { window.__keys.mouse.aim = false; });
  // Клод везёт
  await dbg(a, { at: [511.2, 121] }); await a.waitForTimeout(3000); await a.evaluate(() => window.__net.chat('Клод, отвези нас на базу', true)); await until(a, () => [...window.__net.cars.values()].some(c => JSON.stringify(c).includes('klod')), 25000);
  for (let i = 0; i < 6 && !(await a.evaluate(() => !!window.__net.seatOf(window.__net.id))); i++) { await a.evaluate(() => window.__net.car('door')); await a.waitForTimeout(900); }
  need(await a.evaluate(() => !!window.__net.seatOf(window.__net.id)), 'не села в машину'); await a.waitForTimeout(3500); await shot(a, 'look-klod-drive');
  await until(a, () => Math.hypot(window.__net.me.x - 523, window.__net.me.z - 63) < 18, 60000); console.log('Клод довёз');
} catch (e) { errors.push(e.message); await shot((await import('./bots.mjs')).pages[0], 'look-fail'); }
await finish('глазами');
