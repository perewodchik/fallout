// «Яма» у «Колеса» вдвоём: окрик, разговор с Буксой, заезд на своей машине, таран рейдерских багги, призовые каждому.
// Запуск: OUT=папка bash tools/e2e.sh derby 7834 START_STAGE=hub
import { duo, go, talk, until, shot, wait, dbg, paid, journal, errors, log, run } from './storylib.mjs';
import { tap } from './bots.mjs';
const face = (p, x, z) => p.evaluate(([x, z]) => { const k = window.__keys, me = window.__net.me; k.look.yaw = Math.atan2(-(x - me.x), -(z - me.z)); k.look.pitch = -0.1; }, [x, z]);

/** За рулём: разогнаться в ближайшего соперника, после удара отъехать и снова */
const ram = (p, ms) => p.evaluate(ms => new Promise(done => {
  const n = window.__net, k = window.__keys, t0 = Date.now(); let back = 0, still = 0, low = 1e9; const free = () => { for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) k.release(c); };
  const iv = setInterval(() => {
    const on = n.quest.flags.derby_on, d = n.drive; if (!on || !d || Date.now() - t0 > ms) { clearInterval(iv); free(); done({ сек: Math.round((Date.now() - t0) / 1000), корпус: low, победа: !!n.quest.flags.derby_done }); return; }
    const s = d.s, me = n.seatOf(n.id)?.[0]; if (me?.view?.hp !== undefined) low = Math.min(low, me.view.hp); const e = [...n.enemies.values()].filter(e => e.type === 'derby_buggy' && e.view.state !== 3).sort((a, b) => Math.hypot(a.view.x - s.x, a.view.z - s.z) - Math.hypot(b.view.x - s.x, b.view.z - s.z))[0]; free(); if (!e) return;
    const v = Math.hypot(s.vx, s.vz); let a = Math.atan2(-(e.view.x - s.x), -(e.view.z - s.z)) - s.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); still = v < 0.8 ? still + 1 : 0; if (still > 12) { back = 32; still = 0; }
    if (back-- > 0) { k.press('KeyS'); k.press(a > 0 ? 'KeyD' : 'KeyA'); return; } if (a > 0.06) k.press('KeyA'); if (a < -0.06) k.press('KeyD'); k.press('KeyW');
  }, 40);
}), ms);
await run('«Яма» вдвоём', async () => {
  const [a, b] = await duo({ time: 12 * 60 }); await dbg(a, { flags: ['wheel_ally', 'm07_started', 'm07_done'] }); await dbg(a, { flag: ['wheel_ally', true] }); await wait(800);
  await go(a, 347.5, 55.6, 345, 55.6); await go(b, 349, 58, 340, 62); await until(b, () => window.__net.quest.flags.derby_hail, 8000); await journal([a, b], 'derby', false); await wait(1200); await shot(b, 'derby-1-gate');
  await talk(a, 'talk_derby_buksa', ['Какие правила', 'Открывайте въезд'], { shot: 'derby-2-buksa' }); await until(b, () => window.__net.quest.flags.derby_on, 8000);
  await dbg(a, { car: [354, 62, Math.PI / 2] }); await wait(800); await dbg(a, { at: [354, 60] }); await dbg(b, { at: [354, 64] }); await wait(1200); await face(a, 354, 62); await tap(a, 'KeyE'); await until(a, () => !!window.__net.drive, 8000); await tap(b, 'KeyE'); await until(b, () => !!window.__net.seatOf(window.__net.id), 8000);
  await paid([a, b], async () => {
    await a.evaluate(() => { window.__keys.press('KeyW'); }); await until(b, () => window.__net.me.x < 334, 12000); await a.evaluate(() => { window.__keys.release('KeyW'); window.__keys.press('Space'); }); await shot(b, 'derby-3-in'); await until(b, () => +window.__net.legends.flags.derby_left > 0, 12000); await a.evaluate(() => window.__keys.release('Space'));
    const r = ram(a, 160000); for (let i = 0; i < 4; i++) { await wait(4500); await shot(i % 2 ? a : b, `derby-4-${i}`); } log('схватка', JSON.stringify(await r)); await until(b, () => window.__net.quest.flags.derby_done, 6000);
  }); await wait(600); await shot(b, 'derby-5-win'); await journal([a, b], 'derby', true);
});
