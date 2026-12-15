// Подойти к каждой точке места и нажать E, как игрок: что написано и что открылось. node walk.mjs (сервер test, DEBUG_CMDS); AT="x,z,r" — где искать
import { INTERACT, floorAt, WORLD } from '@db/shared';
import { player, MASHA, shot, tap, errors, browser } from './bots.mjs';
const [cx, cz, R] = (process.env.AT ?? '686,332,48').split(',').map(Number), a = await player(MASHA), w = ms => a.waitForTimeout(ms), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m);
await dbg({ time: 11 * 60 }); await dbg({ give: { union_bond: 80, caps: 300, union_pass: 1 } }); await dbg({ at: [cx, cz] }); await w(5000); await tap(a, 'KeyX'); await w(500);
const free = (x, z) => !WORLD.boxes.some(b => Math.abs(b.x - x) < b.w / 2 + 0.4 && Math.abs(b.z - z) < b.d / 2 + 0.4 && (b.h ?? 3) > 0.4 && (b.y ?? 0) < 2);
for (const it of INTERACT.filter(i => i.place && Math.hypot(i.x - cx, i.z - cz) < R && !/^pocket_/.test(i.id))) {
  let at = null; for (let r = 0.2; r < it.r && !at; r += 0.3) for (let k = 0; k < 12 && !at; k++) { const x = it.x + Math.cos(k / 6 * Math.PI) * r, z = it.z + Math.sin(k / 6 * Math.PI) * r; if (free(x, z)) at = [x, z]; }
  if (!at) { console.log(`!! ${it.id}: негде встать`); continue; }
  await dbg({ at }); await w(700); const said = await a.evaluate(() => document.querySelector('.prompt, .use, .usehint')?.innerText ?? [...document.querySelectorAll('#root *')].filter(e => !e.children.length || /\[E\]/.test(e.textContent ?? '')).map(e => e.textContent).filter(t => /\[E\]/.test(t ?? '') && t.length < 160).pop() ?? '—');
  await a.keyboard.down('e'); await w(Math.min(3500, (it.hold ?? 0) * 1000 + 500)); await a.keyboard.up('e'); await w(450);
  const res = await a.evaluate(() => { const n = window.__net; return n.dlg.node ? `разговор: ${n.dlg.npc}` : document.querySelector('.unbox h3, .legbox b, .hackwrap b, .hackwrap h3')?.textContent ? `экран: ${document.querySelector('.unbox h3, .legbox b, .hackwrap b, .hackwrap h3').textContent}` : n.panel ? `панель: ${JSON.stringify(n.panel).slice(0, 60)}` : 'нет окна'; });
  console.log(`${it.id} | ${String(said).replace(/\s+/g, ' ')} | ${res}`);
  await a.evaluate(() => { const n = window.__net; n.legendsCmd({ do: 'union_close' }); n.closePanel?.(); });
  await dbg({ at: [cx, cz + R + 6] }); await a.waitForFunction(() => !window.__net.dlg.node, null, { timeout: 7000 }).catch(() => console.log('!! разговор не закрылся'));   // ушёл — разговор прерван
  if (await a.evaluate(() => /ПАУЗА|Продолжить/i.test(document.body.innerText) && !!document.querySelector('.pause'))) await a.keyboard.press('Escape');
}
await shot(a, 'walk_end'); console.log(errors.filter(e => !/Failed to load resource|favicon/.test(e)).slice(0, 8).join('\n') || 'без ошибок'); await browser.close();
