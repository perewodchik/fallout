// Снимки города «Прогресс» глазами игрока: подъезд, КПП, проспект, залы. Не тест — осмотр.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 PORT=7778 npx tsx apps/server/src/index.ts
// URL=http://localhost:7778/ CHANNEL=chrome GPU=1 node apps/client/e2e/progress-look.mjs --shots dir [--time 13] [--only name]
import { player, VASYA, shot, finish, errors } from './bots.mjs';
const arg = (k, d) => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d;
const only = arg('--only', ''), hour = +arg('--time', 13);
const SPOTS = JSON.parse(arg('--spots', 'null')) ?? [
  ['01-arch-out', 2400, 262, 2400, 230, -0.05], ['02-alley', 2400, 200, 2400, 110, -0.02], ['03-druzhba', 2400, 140, 2400, 0, 0.05],
  ['04-prospect-w', 2380, 8, 2200, 8, 0], ['05-prospect-e', 2420, -8, 2620, -8, 0], ['06-spire', 2400, -30, 2400, -90, 0.25],
  ['07-houses', 2420, -128, 2480, -160, -0.05], ['08-slum', 2300, 282, 2400, 282, -0.02], ['09-cosmos-hall', 3220, 12, 3220, -5, -0.1],
  ['10-spire-hall', 3344, 12, 3344, -10, 0.05], ['11-aurora', 3395, 18, 3395, -10, 0], ['12-wheel', 2560, -40, 2620, -80, 0.2],
];
try {
  const a = await player(VASYA); await a.waitForTimeout(1500);
  const dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m);
  await dbg({ time: hour * 60 }); await dbg({ flags: ['m11_regulator'] });
  for (const [name, x, z, lx, lz, pitch] of SPOTS) {
    if (only && !name.includes(only)) continue;
    await dbg({ at: [x, z] }); await a.waitForTimeout(2600);
    await a.evaluate(([x, z, p]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = p; }, [lx, lz, pitch]);
    await a.waitForTimeout(1500); await shot(a, name);
  }
} catch (e) { errors.push(e.message); }
await finish('Осмотр «Прогресса»');
