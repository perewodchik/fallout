// E2E базы: вдвоём с Клодом поставить чертежи, увидеть одно и то же, позвонить в колокол, отбить налёт, разобрать деталь.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 LAG_MS=120 START_STAGE=light npm run start.  node apps/client/e2e/base.mjs [--shots dir]
import { player, VASYA, MASHA, until, shot, fight, finish, errors, pages } from './bots.mjs';
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m), bl = (p, m) => p.evaluate(m => window.__net.build(m), m);
const need = (ok, why) => { if (!ok) throw new Error(why); };
const ids = p => p.evaluate(() => [...window.__net.base.pieces.values()].map(q => `${q.id}${q.t}`).sort().join());
try {
  const a = await player(VASYA), b = await player(MASHA); await until(a, () => window.__net.roster.size === 2);
  await a.evaluate(() => window.__net.room.send('dbg', { flags: ['klodMet'] }));   // Клода уже уговорили в Солнечных Холмах
  await until(a, () => !!window.__net.klod, 15000); await until(b, () => !!window.__net.klod, 15000); console.log('Клод виден обоим');
  for (const p of [a, b]) await p.evaluate(() => window.__net.onFx(f => { if (f.k === 'deny') (window.__deny ??= []).push(f.text); }));   // отказы сервера — в отчёт об ошибке
  for (const p of [a, b]) await dbg(p, { give: { steel: 300, wood: 300, concrete: 300, screw: 300, copper: 40, elec: 40, glue: 30, cloth: 40, ammo10: 300 } });
  await dbg(a, { at: [535, 62] }); await dbg(b, { at: [537, 61.5] }); await a.waitForTimeout(1500);
  await bl(a, { do: 'plan', id: 'tower', gx: 8, gz: 1, r: 0, m: 'metal' }); await bl(b, { do: 'plan', id: 'shed', gx: 4, gz: 1, r: 0, m: 'wood' });
  await bl(b, { do: 'place', p: { t: 'bell', m: 'metal', gx: 0, gz: 0, lv: 0, dir: 0, x: 537, z: 64, rot: 0 } });
  await until(a, () => [...window.__net.base.pieces.values()].some(q => q.t === 'bell') && window.__net.base.pieces.size > 20, 8000); await a.waitForTimeout(600);
  need(await ids(a) === await ids(b), 'базы у игроков разные'); console.log('построено деталей', await a.evaluate(() => window.__net.base.pieces.size), '— у обоих одинаково');
  // Маша просит — Клод показывает план обоим, Вася соглашается
  await b.evaluate(() => window.__net.chat('Клод, поставь сарай', true)); await until(a, () => window.__net.klodState?.plan?.length > 0, 8000); await until(b, () => window.__net.klodState?.plan?.length > 0, 8000); await shot(a, 'base-plan');
  const was = await a.evaluate(() => window.__net.base.pieces.size); await a.evaluate(() => window.__net.chat('давай', true)); await until(b, n => window.__net.base.pieces.size > n, 8000, was); console.log('Клод построил план с согласия');
  await shot(b, 'base-built'); await bl(b, { do: 'use', id: await b.evaluate(() => [...window.__net.base.pieces.values()].find(q => q.t === 'bell').id) });
  await until(a, () => !!window.__net.base.raid, 8000); const n = await a.evaluate(() => window.__net.base.raid.left); console.log('налёт: врагов', n); setTimeout(() => void shot(a, 'base-raid'), 9000);
  const t = Date.now(), over = () => !window.__net.base.raid && window.__net.klodState; await Promise.all([fight(a, over, 150000), fight(b, over, 150000)]); console.log(`налёт отбит за ${Math.round((Date.now() - t) / 1000)} с`);
  await a.waitForTimeout(1000); need(await ids(a) === await ids(b), 'после налёта базы разные');
  await dbg(a, { at: [535, 63] }); await a.waitForTimeout(900); const left = await a.evaluate(() => window.__net.base.pieces.size), bell = await a.evaluate(() => [...window.__net.base.pieces.values()].find(q => q.t === 'bell')?.id);
  if (bell) { await bl(a, { do: 'remove', id: bell }); await until(b, n => window.__net.base.pieces.size < n, 6000, left); console.log('разборка видна напарнику'); }
} catch (e) { errors.push(e.message); for (const [i, p] of pages.entries()) { await shot(p, `base-fail${i}`); console.log('отказы', await p.evaluate(() => [window.__deny, window.__net.base.pieces.size, window.__net.klodState?.doing, window.__net.me.x, window.__net.me.z])); } }
await finish('база');
