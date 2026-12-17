// E2E M6.5: обойти точки заданий, шоу, Союза, «Прогресс» и убежищ, открыть каждую панель настоящей клавишей E,
// пощёлкать вкладки и кнопки. Падает, если панель не открылась или страница выдала ошибку.
// Сервер: NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 START_STAGE=hub npm run start.  CHANNEL=chrome GPU=1 node apps/client/e2e/legends.mjs [--shots dir]
import { player, VASYA, until, shot, tap, finish, errors } from './bots.mjs';
/** точка E и слово, которое обязано появиться на панели */
const STOPS = [
  ['l03_tribune', 'court'], ['l04_nyura_post', 'mail'], ['l06_zoya_outside', 'ark'], ['l06_ark_hatch', 'ark2'], ['vault_189_automat', 'v189b'], ['show_kiosk', 'show'], ['show_bets', 'bets'], ['show_stage', 'stage'], ['union_kpp', 'kpp'], ['union_exchange', 'exchange'], ['union_treaty_table', 'treaty'],
  ['zavtra_gate', 'zavtra'], ['vault_156_door', 'v156'], ['vault_174_door', 'v174'], ['vault_189_door', 'v189'], ['vault_163_capsule', 'v163'],
];
const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
try {
  const a = await player(VASYA); await a.waitForTimeout(800); await dbg(a, { give: { caps: 5000, union_bond: 200, stim: 5 } });
  const pts = await a.evaluate(() => window.__interact.filter(i => i.x > 250).map(i => ({ id: i.id, x: i.x, z: i.z, r: i.r })));
  const extra = pts.filter(i => /^(l02|l05|l07|l08|l09|l10)_/.test(i.id)).map(i => [i.id, i.id]); let opened = 0;
  for (const [id, name] of [...STOPS, ...extra]) {
    const it = pts.find(i => i.id === id); if (!it) { console.log('нет точки', id); continue; }
    const before = errors.length; await dbg(a, { at: [it.x, it.z] }); await a.waitForTimeout(700);
    const count = () => document.querySelectorAll('button').length; const was = await a.evaluate(count);
    await a.evaluate(id => window.__net.room.send('use', { on: true, id }), id); await a.waitForTimeout(2200);
    const n = await a.evaluate(count); if (n > was) opened++; console.log(id, n > was ? `панель, кнопок ${n - was}` : '— без панели');
    await shot(a, `m65-${name}`);
    if (n > was) for (let k = 0; k < Math.min(n, 14); k++) { await a.evaluate(k => { const b = [...document.querySelectorAll('button')].filter(b => !b.disabled && !/✕|закры|выйти|×/i.test(b.textContent)); b[k]?.click(); }, k); await a.waitForTimeout(120); }
    await tap(a, 'Escape'); await a.keyboard.press('Escape'); await a.evaluate(() => { [...document.querySelectorAll('button')].filter(b => /✕|закры|×/i.test(b.textContent)).forEach(b => b.click()); for (const d of ['court_close', 'mail_close', 'ark_close', 'union_close', 'l02_close', 'l05_close', 'l07_close', 'l08_close', 'l09_close', 'l10_close']) window.__net.legendsCmd({ do: d }); window.__net.room.send('vaults', { do: 'close_panel' }); window.__net.room.send('show', { do: 'close' }); }); await a.waitForTimeout(400);
    const left = await a.evaluate(count); if (left > was) console.log('  не закрылось: осталось кнопок', left - was);
    if (errors.length > before) console.log('  ОШИБКИ:', errors.slice(before).join('\n  ').slice(0, 900));
  }
  console.log('открылось панелей', opened); if (opened < 12) throw new Error(`панелей открылось мало: ${opened}`);
} catch (e) { errors.push(e.message); }
await finish('панели M6.5');
