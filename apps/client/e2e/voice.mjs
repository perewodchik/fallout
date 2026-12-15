// Проверка озвучки в игре: запись из папки играет, когда персонаж начинает говорить. Сервер с VOICE_DIR, где лежит запись shpak
import { player, MASHA, errors, browser } from './bots.mjs';
const a = await player(MASHA), seen = []; a.on('response', r => { if (/\/voice\//.test(r.url())) seen.push(`${r.status()} ${r.headers()['content-type']} ${decodeURI(r.url().split('/voice/')[1])}`); }); a.on('console', m => { if (/голос/.test(m.text())) seen.push(m.text()); });
await a.evaluate(() => { const c = AudioContext.prototype, o = c.createBufferSource; window.__played = []; c.createBufferSource = function () { const s = o.call(this), st = s.start.bind(s); s.start = (...x) => { if (s.buffer?.duration > 1.9 && s.buffer.duration < 2.3) window.__played.push(s.buffer.duration); return st(...x); }; return s; }; });
await a.mouse.click(400, 300); await a.keyboard.press('w'); await a.waitForTimeout(1500);
await a.evaluate(() => { const n = window.__net; n.dlg = { npc: 'shpak', node: 'start', speaker: n.id }; n.questVersion++; }); await a.waitForTimeout(2500);
console.log(await a.evaluate(async () => { const n = window.__net; return JSON.stringify({ dlg: n.dlg, idx: await fetch('/voice/index.json').then(r => r.text()).then(t => t.slice(0, 200)) }); })); console.log(seen.join('\n'), '\nсыграно:', await a.evaluate(() => window.__played)); await browser.close();
