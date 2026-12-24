// Бот за рулём: общий для сценариев cars и h1
/** Вести машину по точкам: руль — к следующей, перед поворотом сбрасывает газ; возвращает время, среднюю и худшую поправку предсказания */
export const drive = (page, pts, o = {}) => page.evaluate(([pts, o]) => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, t0 = Date.now(), top = []; let i = 0, air = 0, worst = 0, fast = 0, sum = 0, cnt = 0, back = 0, still = 0;
  const free = () => { for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'Space']) k.release(c); };
  const iv = setInterval(() => {
    const d = n.drive; if (!d) return; const s = d.s, [tx, tz] = pts[i], dx = tx - s.x, dz = tz - s.z, v = Math.hypot(s.vx, s.vz);
    fast = Math.max(fast, v); if (!s.ground) air++; worst = Math.max(worst, n.stats.corr); sum += n.stats.corr; cnt++;
    if (Math.hypot(dx, dz) < 5) { if (++i >= pts.length) { free(); k.press('Space'); if (v < 0.5 || Date.now() - t0 > 90000) { /* */ } clearInterval(iv); setTimeout(() => { k.release('Space'); done({ sec: (Date.now() - t0) / 1000, fast: +(fast * 3.6).toFixed(0), air, worst: +worst.toFixed(2), avg: +(sum / cnt).toFixed(3) }); }, 2600); return; } }
    let a = Math.atan2(-dx, -dz) - s.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); still = v < 0.6 ? still + 1 : 0; if (still > 30) { back = 26; still = 0; } free();
    if (back > 0) { back--; k.press('KeyS'); k.press(a > 0 ? 'KeyD' : 'KeyA'); return; }
    if (a > 0.06) k.press('KeyA'); if (a < -0.06) k.press('KeyD'); if (Math.abs(a) < 0.5 || v < 7) k.press('KeyW'); if (o.boost && Math.abs(a) < 0.15) k.press('ShiftLeft');
    if (Date.now() - t0 > (o.ms ?? 90000)) { clearInterval(iv); free(); fail(new Error(`не доехал до ${pts[i]}: (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`)); }
  }, 40);
}), [pts, o]);
