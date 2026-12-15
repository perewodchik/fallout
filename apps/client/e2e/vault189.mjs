// E2E В4: Убежище 189 «Чёт-Нечет». Бот спускается из ломбарда настоящей клавишей E, проходит рамку досмотра, холл, бар и номера,
// по лестнице — в Зал Жребия (Автомат, крылья мастей, кухня, ипподром, мастерская), через трещину — в бетонный ярус; снимает кадры.
// Утром проверяет Жребий на табло. Падает на ошибках страницы и если лестница или трещина не сработали.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 START_STAGE=hub npm run start.  node apps/client/e2e/vault189.mjs [--shots dir]
import { player, VASYA, walk, until, shot, finish, errors } from './bots.mjs';
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
const use = (p, id) => p.evaluate(id => window.__net.room.send('use', { on: true, id }), id);
const look = (p, yaw, pitch = -0.1) => p.evaluate(([y, q]) => { window.__keys.look.yaw = y; window.__keys.look.pitch = q; }, [yaw, pitch]);
const me = p => p.evaluate(() => [+window.__net.me.x.toFixed(1), +window.__net.me.z.toFixed(1)]);
const at = async (p, x, z, yaw, name, pitch) => { await dbg(p, { at: [x, z] }); await p.waitForTimeout(900); await look(p, yaw, pitch); await p.waitForTimeout(700); await shot(p, name); };
const N = 0, E = -Math.PI / 2, W = Math.PI / 2, Sth = Math.PI;   // взгляд камеры: на север (−z), восток (+x), запад, юг
try {
  const a = await player(VASYA); await a.waitForTimeout(800);
  await dbg(a, { time: 12 * 60, give: { caps: 500, stim: 3 } });
  // ломбард у метро → лестница вниз, гостиница
  await dbg(a, { at: [1112, 881] }); await a.waitForTimeout(800); await shot(a, 'v189-pawnshop'); await use(a, 'vault_189_door'); await a.waitForTimeout(2000);
  let [x, z] = await me(a); console.log('после ломбарда', x, z); if (x < 1760 || x > 1500 || z > -30) throw new Error(`дверь ломбарда не спустила в гостиницу: ${x}, ${z}`);
  await look(a, E); await a.waitForTimeout(800); await shot(a, 'v189-frame');
  await walk(a, [[1776, -48], [1790, -48]]); await shot(a, 'v189-lobby');
  await at(a, 1798, -44, N + 0.4, 'v189-roulette');
  await at(a, 1810, -46, E, 'v189-bar');
  await at(a, 1828, -48, E, 'v189-rooms');
  // лестница вниз → Зал Жребия
  await dbg(a, { at: [1787, -59.6] }); await a.waitForTimeout(600); await use(a, 'vault_189_down1'); await a.waitForTimeout(1500);
  [x, z] = await me(a); console.log('после лестницы', x, z); if (z < -20 || z > 20) throw new Error(`лестница не привела в Зал Жребия: ${x}, ${z}`);
  await walk(a, [[1775, 2], [1788, 4]]); await look(a, N, 0.05); await a.waitForTimeout(700); await shot(a, 'v189-automat');
  await at(a, 1790, 10, N, 'v189-hall');
  await at(a, 1814, 0, E, 'v189-wing');
  await at(a, 1810, -6, N, 'v189-spades');
  await at(a, 1810, 6, Sth, 'v189-kitchen');
  await at(a, 1822, 3, E + 0.3, 'v189-races');
  await at(a, 1854, -3, N, 'v189-workshop');
  // трещина в мастерской → бетонный ярус
  await dbg(a, { at: [1859, -9.6] }); await a.waitForTimeout(600); await use(a, 'vault_189_crack'); await a.waitForTimeout(2200);
  [x, z] = await me(a); console.log('после трещины', x, z); if (z < 30) throw new Error(`трещина не привела в бетон: ${x}, ${z}`);
  await look(a, W); await a.waitForTimeout(800); await shot(a, 'v189-concrete');
  await at(a, 1850, 48, E, 'v189-reactor', 0.1);
  // утро: Жребий на табло
  await dbg(a, { time: 8 * 60 }); await a.waitForTimeout(1500); await at(a, 1788, 0, N, 'v189-draw', 0.1);
  const seen = await a.evaluate(() => window.__stuck || []); if (seen.length) console.log('упирался:', JSON.stringify(seen));
  console.log('Убежище 189 пройдено');
} catch (e) { errors.push(e.message); }
await finish('Убежище 189');
