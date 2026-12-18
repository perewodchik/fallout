// E2E «Прогресс» на плато (П18а): бот прыгает по видовым точкам города и снимает кадры; падает, если страница выдала ошибку.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 START_STAGE=hub npm run start.  CHANNEL=chrome GPU=1 node apps/client/e2e/plateau.mjs --shots shots
import { player, MASHA, shot, finish, errors, pages } from './bots.mjs';
const X0 = 2400, N = 0, S = Math.PI, E = -Math.PI / 2, Wt = Math.PI / 2;
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
const look = (p, yaw, pitch) => p.evaluate(([y, q]) => { window.__keys.look.yaw = y; window.__keys.look.pitch = q; }, [yaw, pitch]);
// местные координаты плато, взгляд (0 — на север, к Шпилю), наклон
const VIEWS = [   // город ужат в 4 раза 18.12.2026 (Р10): стена 150 × 150 м, Арка на z 110, улица Сто первого на z 141
  ['01-arka-snaruzhi', 0, 150, N, 0.12], ['02-alleya-druzhba', 0, 104, N, 0.08], ['03-prospekt', -66, 50, E, 0.02], ['04-kosmos', -35, 45, N, 0.15],
  ['05-park-koleso', 40, 100, N, 0.12], ['06-kvartal', 5, -2, E, 0.02], ['07-tolkuchka', -30, 150, S, 0.02],
  ['08-bar-yama', -10, 196, Wt, 0.02], ['09-stanciya', -115, 145, S, 0.05], ['10-serpantin', -160, 143, E, 0.05], ['11-kotlovan', 86, 145, S, -0.25],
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
