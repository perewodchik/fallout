// Стабильна ли картинка при повороте камеры: камера стоит, поворачивается, а точка мира должна остаться того же цвета.
// npm run check:look (сервер с DEBUG_CMDS=1, адрес в URL). Печатает, на сколько процентов меняется яркость точки между центром кадра и краем.
// --shots <папка> — снимки каждого ракурса.
import { player, MASHA, browser, shots } from '../apps/client/e2e/bots.mjs';
import { writeFileSync } from 'node:fs';
// имя, где стоит игрок (x,z), куда смотреть (x,z, высота над землёй), час
const CASES = [
  ['холмы-день-60', 446, 96, 500, 70, 2, 13], ['холмы-день-200', 446, 96, 640, 60, 3, 13], ['холмы-ночь-20', 446, 96, 460, 108, 1, 23], ['холмы-ночь-60', 446, 96, 500, 80, 2, 23],
  ['ключ-день-40', 352, 550, 320, 556, 2, 16], ['ключ-ночь-25', 352, 550, 328, 552, 1.5, 23], ['брод-ночь-30', 500, -318, 500, -340, 2, 23], ['форт-день-120', 470, 330, 468, 450, 5, 10],
  ['убежище-атриум', 0, 6, 0, -6, 2, 13], ['убежище-реактор', 94, 14, 94, 36, 2, 13],
];
const page = await player(MASHA), dbg = m => page.evaluate(m => window.__net.room.send('dbg', m), m);
const only = process.env.ONLY && new RegExp(process.env.ONLY), rows = [];
for (const [name, x, z, tx, tz, h, hour] of CASES) {
  if (only && !only.test(name)) continue;
  await dbg({ time: hour * 60 }); await dbg({ at: [x, z] }); await page.waitForFunction(([x, z]) => Math.hypot(window.__net.me.x - x, window.__net.me.z - z) < 4, [x, z], { timeout: 40000 }); await page.waitForTimeout(+(process.env.SETTLE || 6000));
  const vals = [];
  for (const a of [0, 20, 38, -20, -38]) {
    await dbg({ time: hour * 60 });
    await page.evaluate(([tx, tz, h, a]) => {
      const m = window.__net.me, ex = m.x, ey = m.y + 2.2, ez = m.z, dx = tx - ex, dz = tz - ez, L = Math.hypot(dx, dz), r = a * Math.PI / 180;
      window.__pt = [tx, m.y + h, tz]; window.__free = [ex, ey, ez, ex + (dx * Math.cos(r) - dz * Math.sin(r)) , ey + (m.y + h - ey) * 0.5, ez + (dx * Math.sin(r) + dz * Math.cos(r))]; void L;
    }, [tx, tz, h, a]);
    await page.waitForTimeout(1100);
    const png = await page.screenshot({ type: 'png' }); if (shots) writeFileSync(`${shots}/${name}_${a}.png`, png);
    vals.push(await page.evaluate(async b64 => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const v = new window.__THREE.Vector3(...window.__pt).project(window.__cam), px = (v.x + 1) / 2 * im.width, py = (1 - v.y) / 2 * im.height, d = g.getImageData(Math.round(px) - 14, Math.round(py) - 14, 28, 28).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; return s / (d.length / 4);
    }, png.toString('base64')));
  }
  const base = vals[0], worst = Math.max(...vals.map(v => Math.abs(v - base))) / Math.max(8, base) * 100;
  rows.push(worst); console.log(`${name.padEnd(18)} центр ${base.toFixed(0).padStart(3)}  края ${vals.slice(1).map(v => v.toFixed(0)).join(' ')}  худшее ${worst.toFixed(0)}%`);
}
console.log(`среднее худшее: ${(rows.reduce((a, b) => a + b, 0) / rows.length).toFixed(1)}%`);
console.log(JSON.stringify(await page.evaluate(() => ({ ...window.__debug.fps(), dev: devicePixelRatio }))));
await page.evaluate(() => window.__net.room.leave(true)).catch(() => {}); await browser.close();
