// E2E M00: двое проходят тир (пистолет со стойки, мишени, манекены, граната) и ночью вдвоём вскрывают серверную — клавишами, как люди.
// Сервер: NO_SAVE=1 GOD_MODE=1 START_STAGE=prologue npm run start.  CHANNEL=chrome GPU=1 node apps/client/e2e/prologue.mjs [--shots dir]
import { player, VASYA, MASHA, walk, until, shot, tap, hold, finish, errors } from './bots.mjs';
const step = s => `(() => { const f = window.__net.quest.flags; return f.m00 && ['kit','shot','fist','nade','night','code','door','tape'].find(k => !f['m00_' + k]) === '${s}'; })()`;
const at = (p, s, ms = 60000) => p.waitForFunction(step(s), null, { timeout: ms, polling: 150 });
/** Повернуться к ближайшей живой цели; yes — она есть */
const aim = (p, y = 1.15) => p.evaluate(y => { const n = window.__net, k = window.__keys, c = window.__cam.position, f = [...n.enemies.values()].filter(e => e.view.state !== 3).sort((a, b) => Math.hypot(a.view.x - n.me.x, a.view.z - n.me.z) - Math.hypot(b.view.x - n.me.x, b.view.z - n.me.z))[0]; if (!f) return false; k.look.yaw = Math.atan2(-(f.view.x - c.x), -(f.view.z - c.z)); k.look.pitch = Math.atan2(y - c.y, Math.hypot(f.view.x - c.x, f.view.z - c.z)); return [f.view.x, f.view.z]; }, y);
const use = async (p, ms) => { await hold(p, 'KeyE'); await p.waitForTimeout(ms); await hold(p, 'KeyE', false); };
try {
  const a = await player(VASYA), b = await player(MASHA);
  await b.evaluate(() => window.__net.onFx(f => { if (f.k === 'boom') console.log('взрыв', JSON.stringify(f)); })); b.on('console', m => { if (m.text().startsWith('взрыв')) console.log(m.text()); });
  await at(a, 'kit'); await a.waitForTimeout(1200); await shot(a, 'm00-1-range');
  for (const p of [a, b]) { await walk(p, [[88.9, 4.8]]); await use(p, 900); await walk(p, [[p === a ? 92 : 96, 4]]); }
  await at(a, 'shot'); await a.waitForTimeout(800); await aim(a); await a.waitForTimeout(300); await shot(a, 'm00-2-targets');
  for (const p of [a, b]) await p.evaluate(() => { window.__keys.mouse.aim = true; });
  for (let i = 0; i < 160 && await a.evaluate(step('shot')); i++) for (const p of [a, b]) {
    if (!await aim(p)) continue; await p.waitForTimeout(120); await p.evaluate(() => { window.__keys.mouse.fire = true; window.__keys.mouse.clicks++; }); await p.waitForTimeout(90); await p.evaluate(() => { window.__keys.mouse.fire = false; });
    if (await p.evaluate(() => window.__net.vitals.ammo <= 0 && !window.__net.vitals.reloading)) await tap(p, 'KeyR');
  }
  await at(a, 'fist', 5000); console.log('мишени сбиты'); for (const p of [a, b]) await p.evaluate(() => { window.__keys.mouse.aim = false; });
  await walk(a, [[97.4, 4.8]]); await aim(a); await shot(a, 'm00-3-dummies'); await tap(a, 'KeyX'); await a.waitForTimeout(500);
  for (let i = 0; i < 60 && await a.evaluate(step('fist')); i++) { const t = await aim(a); if (!t) break; await walk(a, [[t[0] - 0.8, t[1]]]).catch(() => {}); await aim(a); await tap(a, 'KeyF'); await a.waitForTimeout(950); }
  await at(a, 'nade', 5000); console.log('манекены сбиты'); await walk(b, [[94, 3.6]]); await walk(a, [[92.6, 3.4]]);
  for (let i = 0; i < 12 && await b.evaluate(step('nade')); i++) { await aim(b, 2.4 + i % 3 * 0.5); await hold(b, 'KeyG'); await b.waitForTimeout(100 + i % 4 * 60); await hold(b, 'KeyG', false); await b.waitForTimeout(2000); if (!i) await shot(b, 'm00-4-nade'); await b.waitForTimeout(3600); }
  await at(a, 'night', 8000).catch(() => {}); await a.waitForTimeout(1500); await shot(a, 'm00-5-night'); await at(a, 'code', 8000); console.log('отбой');
  if (await a.evaluate(() => window.__net.inv.items.pistol10 > 0)) throw new Error('пистолет не сдан');
  await walk(a, [[88.8, 6.6]]); await use(a, 1500); await at(a, 'door', 5000);
  await walk(b, [[94, 10], [88.8, 9.7]]); await walk(a, [[94, 10], [85.2, 10.5]]);
  await a.evaluate(() => { window.__keys.look.yaw = Math.PI * 0.65; }); await a.waitForTimeout(500); await shot(a, 'm00-6-door');
  await hold(b, 'KeyE'); await b.waitForTimeout(700); await hold(a, 'KeyE'); await at(a, 'tape', 12000); await hold(a, 'KeyE', false); await hold(b, 'KeyE', false); console.log('серверная открыта вдвоём');
  await a.waitForTimeout(900); await walk(a, [[72.6, 11.6]]); await walk(b, [[74.5, 11]]); await use(a, 1900); await a.waitForTimeout(1500); await shot(a, 'm00-7-tape');
  await until(a, () => !window.__net.quest.flags.m00, 15000); await a.waitForTimeout(1500); await shot(a, 'm00-8-alarm'); console.log('тревога — побег начался');
} catch (e) { errors.push(e.message); const { pages } = await import('./bots.mjs'); for (const [i, p] of pages.entries()) { await shot(p, `m00-fail${i}`); console.log(await p.evaluate(() => JSON.stringify({ me: [window.__net.me.x, window.__net.me.z], f: window.__net.quest.flags, stuck: window.__stuck })).catch(() => '')); } }
await finish('пролог');
