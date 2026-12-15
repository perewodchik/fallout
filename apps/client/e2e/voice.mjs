// Проверка озвучки как у игрока: подойти к жителю, нажать E — запись скачалась, раскодировалась и звучит (уровень громкости на выходе).
// node voice.mjs (сервер test, DEBUG_CMDS)
import { INTERACT } from '@db/shared';
import { player, MASHA, errors, browser } from './bots.mjs';
const a = await player(MASHA), w = ms => a.waitForTimeout(ms), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m), seen = [];
a.on('response', r => { if (/\/voice\//.test(r.url())) seen.push(`${r.status()} ${r.headers()['content-type']} ${r.url().split('/voice/')[1]}`); }); a.on('console', m => { if (/голос/.test(m.text())) seen.push(m.text()); });
await a.evaluate(() => {   // слушаем сами источники звука: какие записи запущены и есть ли в них звук
  window.__played = []; const C = AudioContext.prototype, o = C.createAnalyser; C.createAnalyser = function () { const an = o.call(this), rec = { peak: 0, state: this.state }; window.__played.push(rec); const b = new Float32Array(1024), t = setInterval(() => { an.getFloatTimeDomainData(b); for (const v of b) rec.peak = Math.max(rec.peak, Math.abs(v)); }, 50); setTimeout(() => clearInterval(t), 4000); return an; };
});
await dbg({ time: 11 * 60 }); await a.mouse.click(640, 360); let ok = true;
for (const id of ['talk_shpak', 'talk_voron', 'talk_u_sergeant']) {
  const it = INTERACT.find(i => i.id === id); if (!it) { console.log(id, 'нет точки'); continue; } seen.length = 0; await a.evaluate(() => { window.__played.length = 0; });
  await dbg({ at: [it.x + 0.9, it.z + 0.9] }); await w(3000); await a.keyboard.press('e'); await w(3500);
  const r = await a.evaluate(() => ({ npc: window.__net.dlg.npc, node: window.__net.dlg.node, played: window.__played })), good = r.played.some(p => p.peak > 0.02); ok &&= good;
  console.log(good ? 'ЗВУЧИТ' : 'ТИХО', id, JSON.stringify(r), seen.join(' ; ')); await dbg({ at: [it.x + 60, it.z + 60] }); await w(1500);
}
console.log(errors.filter(e => !/Failed to load resource|favicon/.test(e)).slice(0, 5).join('\n') || 'без ошибок', ok ? 'ОЗВУЧКА OK' : 'ОЗВУЧКА FAIL'); await browser.close();
