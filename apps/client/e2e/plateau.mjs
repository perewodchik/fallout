// E2E «Прогресс» на плато (П18а): бот прыгает по видовым точкам города и снимает кадры; падает, если страница выдала ошибку.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 START_STAGE=hub npm run start.  CHANNEL=chrome GPU=1 node apps/client/e2e/plateau.mjs --shots shots
import { player, MASHA, shot, finish, errors, pages } from './bots.mjs';
const X0 = 2400, N = 0, S = Math.PI, E = -Math.PI / 2, Wt = Math.PI / 2;
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
const look = (p, yaw, pitch) => p.evaluate(([y, q]) => { window.__keys.look.yaw = y; window.__keys.look.pitch = q; }, [yaw, pitch]);
// местные координаты плато, взгляд (0 — на север, к Шпилю), наклон
const VIEWS = [
  ['01-arka-snaruzhi', 0, 268, N, 0.12], ['02-alleya-druzhba', 0, 205, N, 0.08], ['03-prospekt', -60, 14, E, 0.02], ['04-kosmos', -110, -36, N, 0.15],
  ['05-park-koleso', 150, 60, Math.atan2(-70, 140), 0.12], ['06-kvartal', 10, -145, E, 0.02], ['07-tolkuchka', -60, 318, S, 0.02],
  ['08-bar-yama', -20, 392, Wt, 0.02], ['09-stanciya', -230, 296, S, 0.05], ['10-serpantin', -320, 286, E, 0.05], ['11-kotlovan', 100, 300, S, -0.25],
];
try {
  const a = await player(MASHA);
  for (const [name, x, z, yaw, pitch] of VIEWS) {
    const before = errors.length; await dbg(a, { at: [X0 + x, z] }); await look(a, yaw, pitch); await a.waitForTimeout(name === VIEWS[0][0] ? 9000 : 2500);
    const fps = await a.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(Math.round(n / 2)); }; requestAnimationFrame(f); }));
    console.log(`${name}: ${fps} к/с${errors.length > before ? ' — ОШИБКИ' : ''}`); await shot(a, `plateau-${name}`);
  }
} catch (e) { errors.push(e.message); await shot(pages[0], 'plateau-fail'); }
await finish('плато «Прогресса»');
