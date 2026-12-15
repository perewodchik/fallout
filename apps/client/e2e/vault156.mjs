// E2E В1: Убежище 156 «Тихий Эфир». Бот спускается в люк настоящей клавишей E, проходит трубу и архив, открывает портрет,
// гуляет по атриуму и ярусам (лестницы — тоже E), снимает кадры; вечером проверяет эфир. Падает на ошибках страницы и если не дошёл.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 START_STAGE=hub npm run start.  node apps/client/e2e/vault156.mjs [--shots dir]
import { player, VASYA, walk, until, shot, finish, errors } from './bots.mjs';
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
const use = (p, id) => p.evaluate(id => window.__net.room.send('use', { on: true, id }), id);
const look = (p, yaw, pitch = -0.1) => p.evaluate(([y, q]) => { window.__keys.look.yaw = y; window.__keys.look.pitch = q; }, [yaw, pitch]);
const me = p => p.evaluate(() => [+window.__net.me.x.toFixed(1), +window.__net.me.z.toFixed(1)]);
const at = async (p, x, z, yaw, name, pitch) => { await dbg(p, { at: [x, z] }); await p.waitForTimeout(900); await look(p, yaw, pitch); await p.waitForTimeout(700); await shot(p, name); };
try {
  const a = await player(VASYA); await a.waitForTimeout(800);
  await dbg(a, { time: 12 * 60, give: { caps: 500, stim: 3 } });
  // люк в овраге → труба
  await dbg(a, { at: [369.2, 717.4] }); await a.waitForTimeout(800); await use(a, 'vault_156_hatch'); await a.waitForTimeout(2600);
  let [x] = await me(a); console.log('после люка x =', x); if (x < 1510 || x > 1541) throw new Error(`люк не спустил в трубу: x ${x}`);
  await look(a, -Math.PI / 2); await a.waitForTimeout(800); await shot(a, 'v156-pipe');
  await walk(a, [[1538, 0], [1546, 1]]); await shot(a, 'v156-archive');
  // засов портрета: кнопка и лампа (соло — окно шире)
  await dbg(a, { at: [1547, 1.9] }); await a.waitForTimeout(600); await use(a, 'vault_156_archive_button'); await a.waitForTimeout(400);
  await dbg(a, { at: [1543, -3.1] }); await a.waitForTimeout(500); await use(a, 'vault_156_archive_lamp');
  await until(a, () => window.__net.quest.flags.v156_portrait_open, 8000); console.log('портрет открыт');
  await walk(a, [[1550.5, 0], [1555, 0.5], [1570, 0.5]]); await look(a, Math.PI / 2); await a.waitForTimeout(600); await shot(a, 'v156-portrait');
  await at(a, 1576, 6, 0, 'v156-atrium-board', 0.05);
  await at(a, 1580, -6, Math.PI, 'v156-atrium-cafe');
  await at(a, 1560, 1, Math.PI * 0.8, 'v156-office');
  await at(a, 1559, 7.2, Math.PI / 2 + 0.3, 'v156-radio');
  await at(a, 1600, 0, -Math.PI / 2, 'v156-post-gate');
  // лестница вниз → жилой ярус, коридор и сад
  await dbg(a, { at: [1578, 14.6] }); await a.waitForTimeout(600); await use(a, 'vault_156_down1'); await a.waitForTimeout(1500);
  [x] = await me(a); console.log('после лестницы x =', x); if (x < 1615 || x > 1710) throw new Error(`лестница не привела на жилой ярус: x ${x}`);
  await look(a, -Math.PI / 2); await a.waitForTimeout(800); await shot(a, 'v156-tier2');
  await walk(a, [[1650, 0], [1666, 0.5], [1666, 3]]); await look(a, Math.PI); await a.waitForTimeout(600); await shot(a, 'v156-garden');
  await at(a, 1686, 3, Math.PI, 'v156-club');
  await at(a, 1648, -3.5, 0, 'v156-block');
  await dbg(a, { at: [1700.4, 0] }); await a.waitForTimeout(600); await use(a, 'vault_156_down2'); await a.waitForTimeout(1500);
  [x] = await me(a); if (x < 1710) throw new Error(`не спустился на техярус: x ${x}`);
  await at(a, 1726, -3, 0, 'v156-reactor', 0.15);
  await at(a, 1746, 0, -Math.PI / 2, 'v156-tunnel');
  // вечер: жители собираются в атриуме
  await dbg(a, { time: 20 * 60 }); await at(a, 1578, 10, 0, 'v156-evening');
  const seen = await a.evaluate(() => window.__stuck || []); if (seen.length) console.log('упирался:', JSON.stringify(seen));
  console.log('Убежище 156 пройдено');
} catch (e) { errors.push(e.message); }
await finish('Убежище 156');
