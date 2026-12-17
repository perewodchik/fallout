// Живая проверка клавишами: надеть и снять силовую броню, метка дозора на карте, обыск «E» и «Z», крен машины на склоне.
// node play.mjs --shots папка (сервер test, DEBUG_CMDS)
import { player, MASHA, shot, tap, until, errors, browser } from './bots.mjs';
const a = await player(MASHA), w = ms => a.waitForTimeout(ms), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m), free = f => a.evaluate(f => { window.__free = f; }, f);
const step = async (name, f) => { try { console.log(name, JSON.stringify(await f() ?? 'да')); } catch (e) { console.log('НЕТ:', name, String(e.message).split('\n')[0]); await shot(a, 'pl_fail'); } };
await dbg({ time: 11 * 60 }); await dbg({ flags: ['order_trial'] }); await dbg({ at: [485.8, 666.6] }); await w(5000); await shot(a, 'pl_suit0');
await step('заперто без допуска', async () => { await tap(a, 'KeyE'); await w(600); return a.evaluate(() => !window.__net.suitOf(window.__net.id)); });
await dbg({ flags: ['order_in'] }); await w(500);
await step('надел', async () => { await tap(a, 'KeyE'); await until(a, () => !!window.__net.suitOf(window.__net.id), 5000); await w(1500); return a.evaluate(() => window.__net.suitOf(window.__net.id)); });
await dbg({ at: [512, 648] }); await w(2500); await free([508.5, 2.2, 644, 512, 1.3, 648]); await w(700); await shot(a, 'pl_suit1'); await free(null); await w(400);
await tap(a, 'KeyV'); await w(900); await shot(a, 'pl_suit2'); await tap(a, 'KeyV');
await step('снял', async () => { await tap(a, 'KeyJ'); await until(a, () => !window.__net.suitOf(window.__net.id), 5000); await w(800); });
await shot(a, 'pl_suit3');
await a.evaluate(() => (localStorage.setItem('db.pipTab', 'data'), localStorage.setItem('db.pipData', 'КАРТА'))); await a.keyboard.press('Tab'); await w(1800); for (let i = 0; i < 2; i++) await a.click('[aria-label="Мельче"]').catch(() => {}); await w(600); await shot(a, 'pl_map'); await a.keyboard.press('Tab'); await w(700);
await dbg({ at: [441.4, 708.9] }); await w(3500); await shot(a, 'pl_loot0');
await step('обыскать', async () => { await tap(a, 'KeyE'); await w(1800); await shot(a, 'pl_loot1'); return a.evaluate(() => document.body.innerText.split('\n').filter(s => /мешок|взять/i.test(s)).slice(0, 4)); });
await step('взять всё из окна', async () => { const was = await a.evaluate(() => window.__net.inv.items.ammo556 ?? 0); await tap(a, 'KeyZ'); await w(300); await a.keyboard.press('z'); await w(900); return a.evaluate(b => [b, window.__net.inv.items.ammo556], was); });
await a.keyboard.press('Escape'); await w(400); await dbg({ car: [440, 645, 0] }); await dbg({ at: [442.2, 645] }); await w(2500);
await step('в машине', async () => { await tap(a, 'KeyE'); await until(a, () => !!window.__net.drive, 5000); });
await w(1200); const y = await a.evaluate(() => window.__net.me.y); await free([440, y + 2.6, 388, 440, y + 0.8, 375]); await w(900); await shot(a, 'pl_car0'); await free(null); await w(700); await shot(a, 'pl_car1');
console.log(errors.filter(e => !/Failed to load resource|favicon/.test(e)).slice(0, 8).join('\n') || 'без ошибок'); await browser.close();
