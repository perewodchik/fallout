// Снимок любого места со свободной камерой: node look-at.mjs --shots папка имя:x,z:камX,камY,камZ:цельX,цельY,цельZ[:час] …
// Сервер: launch-конфигурация test (порт 7778, DEBUG_CMDS). Игрок ставится в x,z, камера — куда сказано.
import { player, MASHA, shot, errors, browser } from './bots.mjs';
const a = await player(MASHA), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m); await dbg({ time: 11 * 60 });
const i = process.argv.indexOf('--shots'), list = process.argv.slice(i + 2); let last = '';
for (const s of list) {
  const [name, at, cam, to, hour] = s.split(':'), n = t => t.split(',').map(Number); if (hour) await dbg({ time: +hour * 60 });
  if (at !== last) { await dbg({ at: n(at) }); last = at; await a.waitForTimeout(4500); }
  await a.evaluate(f => { window.__free = f; }, cam ? [...n(cam), ...n(to)] : null); await a.waitForTimeout(700); await shot(a, name);
}
const er = errors.filter(e => !/Failed to load resource|favicon/.test(e)); console.log(er.length ? er.slice(0, 8).join('\n') : 'без ошибок'); await browser.close();
