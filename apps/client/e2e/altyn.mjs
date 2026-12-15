// Экран Алтына: пустой, с картами, урок; метка дозора на карте. node altyn.mjs --shots папка (сервер test, DEBUG_CMDS)
import { player, MASHA, shot, errors, browser } from './bots.mjs';
const a = await player(MASHA), cmd = m => a.evaluate(m => window.__net.legendsCmd(m), m), w = ms => a.waitForTimeout(ms), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m);
await dbg({ time: 11 * 60 }); await dbg({ at: [620, 233] }); await w(3000);
for (const c of ['pc_patience', 'pc_curiosity', 'pc_kindness', 'pc_fear', 'pc_math']) await cmd({ do: 'l08_pickup', cardId: c });
await cmd({ do: 'l08_open' }); await w(800); await shot(a, 'al_0');
const cur = await a.evaluate(() => { const e = document.querySelector('.unbox'); return e ? getComputedStyle(e).cursor + ' ' + !!document.pointerLockElement : 'нет экрана'; }); console.log('курсор:', cur);
for (const n of ['Математика', 'Терпение', 'Любопытство', 'Доброта']) { await a.click(`.unchips button:text-is("${n}")`); await w(300); }
await a.click('.unchips.cards > span:has-text("Терпение") >> text=сделать главной'); await w(500); await shot(a, 'al_1');
await a.click('text=Включить Алтына'); await w(700); await shot(a, 'al_2');
for (let i = 0; i < 3; i++) { await a.click('.unacts .unact'); await w(500); } await shot(a, 'al_3');
console.log(errors.filter(e => !/Failed to load resource|favicon/.test(e)).slice(0, 8).join('\n') || 'без ошибок'); await browser.close();
