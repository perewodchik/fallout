// Экраны Поста № 3: каждый открывается командой, снимается, проходится. node union.mjs --shots папка (сервер test, DEBUG_CMDS)
import { player, MASHA, shot, errors, browser } from './bots.mjs';
const a = await player(MASHA), cmd = m => a.evaluate(m => window.__net.legendsCmd(m), m), w = ms => a.waitForTimeout(ms), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m);
await dbg({ time: 11 * 60 }); await dbg({ at: [660, 331] }); await w(3500);
const open = async (tab, name = tab) => { await cmd({ do: 'union_open', tab }); await w(700); await shot(a, `u_${name}`); };
await open('board'); await open('r06', 'kpp0'); await a.click('.unact.main'); await w(600); await shot(a, 'u_kpp1');
await a.click('.unact.main:not(.warn)'); await w(600); await a.click('text=Осмотреть телегу'); await w(600); await shot(a, 'u_kpp2');
await dbg({ at: [666, 317] }); await w(800); await open('r02', 'exch'); await open('heist'); await open('r01', 'el0'); await cmd({ do: 'r01_start', candidate: 'gang' }); await w(500); await shot(a, 'u_el1');
await open('r05', 'diary'); await open('r03', 'walk0'); await cmd({ do: 'r03_start' }); await w(500); await shot(a, 'u_walk1'); await open('r04', 'bound'); await cmd({ do: 'r07_start' }); await open('r07', 'treaty'); await open('laws');
await cmd({ do: 'union_photo' }); await w(3500); await shot(a, 'u_photo');
console.log(errors.filter(e => !/Failed to load resource|favicon/.test(e)).slice(0, 8).join('\n') || 'без ошибок'); await browser.close();
