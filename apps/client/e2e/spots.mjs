// Кадры мест за один вход: SPOTS='[[имя,x,z,куда x,куда z,наклон?,час?],…]' FLAGS='{"флаг":1}' OUT=… bash tools/e2e.sh spots <порт> START_STAGE=hub -- вместе с --shots
import { player, VASYA, shot, finish, errors } from './bots.mjs';
try {
  const a = await player(VASYA), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m), wait = ms => a.waitForTimeout(ms); let hour = 0;
  for (const [k, v] of Object.entries(JSON.parse(process.env.FLAGS || '{}'))) await (typeof v === 'string' ? dbg({ flag: [k, v] }) : dbg({ flags: [k] }));
  for (const [name, x, z, lx, lz, pitch = -0.12, h = 13] of JSON.parse(process.env.SPOTS)) {
    if (h !== hour) { await dbg({ time: h * 60 }); hour = h; } await dbg({ at: [x, z] }); await wait(1500);
    await a.evaluate(([x, z, p]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = p; }, [lx, lz, pitch]); await wait(2200); await shot(a, name);
  }
} catch (e) { errors.push(e.message); }
await finish('Кадры');
