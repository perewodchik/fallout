// E2E «Всё на зеро»: вызов по радио, пропуск на КПП, витрина, Скарлетт, машинный зал, рычаг-кресло, исход; снимки глазами игрока
// Сервер: NO_SAVE=1 GOD_MODE=1 START_STAGE=hub DEBUG_CMDS=1 npm run start.  CHANNEL=chrome GPU=1 node apps/client/e2e/m11.mjs [--shots dir]
import { player, VASYA, shot, finish, errors, until } from './bots.mjs';
try {
  const a = await player(VASYA); await a.waitForTimeout(1500);
  const dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m), wait = ms => a.waitForTimeout(ms);
  const face = (x, z, pitch = -0.12) => a.evaluate(([x, z, p]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = p; }, [x, z, pitch]);
  const go = async (x, z, lx, lz, name, pitch) => { await dbg({ at: [x, z] }); await wait(1600); await face(lx, lz, pitch); await wait(900); if (name) await shot(a, name); };
  const flag = f => until(a, f => window.__net.quest.flags[f], 15000, f), useIt = async id => { await a.evaluate(id => window.__net.room.send('use', { on: true, id }), id); };
  const say = async text => { await until(a, t => [...document.querySelectorAll('button,.opt,li')].some(b => b.textContent.includes(t)), 12000, text); await wait(500); await a.evaluate(t => [...document.querySelectorAll('button,.opt,li')].filter(b => b.textContent.includes(t)).at(-1).click(), text); await wait(900); };
  await dbg({ time: 13 * 60 }); await dbg({ flag: ['l10_ending', 'pulse'] }); await dbg({ flags: ['volna_reply'] }); await flag('m11_call'); await wait(6000); await shot(a, '01-call');
  // КПП «Серпантин»: сержант находит нас в гостевом списке. Сам подъём на машине проверяет plateau.test.ts, здесь — переносом
  await go(1439.4, 345.6, 1441.4, 343.7, '02-kpp'); await useIt('talk_expo_sgt'); await say('гостевом списке'); await wait(2500); await a.keyboard.press('Escape');
  if (!await until(a, () => window.__net.inv.items.expo_guest_pass, 8000, 'пропуск').catch(() => false)) errors.push('нет пропуска');
  await go(2370, 240, 2400, 236, '02b-arch');
  await go(2400, 210, 2400, 110, '03-alley'); await flag('m11_met');
  await go(3220, 7.6, 3220, 0, '04-case', -0.2); await useIt('m11_case'); await flag('m11_case'); await wait(800); await shot(a, '05-case-read');
  await go(3237.5, 8.6, 3240, 7.2, '06-safe', -0.25); await go(3233, 7.6, 3234.6, 9.2, '07-scarlett');
  const sc = await a.evaluate(() => [...window.__net.quest ? [1] : []].length); void sc;
  await dbg({ flag: ['card_champion', true] }); await flag('m11_beat'); await useIt('talk_zh_scarlett'); await wait(500); if (!await a.evaluate(() => document.querySelector('.dlg,.talk,.dialog'))) await useIt('zh_scarlett');
  await wait(1500); await shot(a, '08-talk'); await say('Витрина под ракетой'); await shot(a, '09-price'); await say('уже выиграли'); await wait(3000); await a.keyboard.press('Escape'); await flag('m11_key');
  await go(3355.4, -11.6, 3355.4, -15, '10-lift'); await useIt('zh_up_sun'); await until(a, () => window.__net.me.x > 3420, 20000); await wait(2500); await face(3432, -8, 0); await wait(600); await shot(a, '11-sun');
  await go(3432, -3.8, 3432, -8, '12-rack'); await go(3427, 2.5, 3425, 0.5, '13-lever', -0.25); await go(3429.5, 7, 3427.6, 4.7, '14-chair', -0.3); await go(3434, -1, 3441.7, -1, '15-window-dir');
  await go(3437.4, -1, 3440, -1); await useIt('m11_dir'); await wait(1500); await shot(a, '16-director'); await a.keyboard.press('Escape'); await wait(700);
  await go(3427.6, 5.7, 3427.6, 4.7); await useIt('m11_chair'); await flag('m11_wedge'); await wait(1500); await go(3429, 2.5, 3425.6, 0.5, '17-wedge', -0.25); await go(3432, -4.6, 3432, -8, '18-open');
  await useIt('m11_rack'); await wait(1500); await shot(a, '19-choice'); await say('Вынуть сразу'); await wait(1500); await a.keyboard.press('Escape'); await flag('m11_regulator'); await wait(1500); await shot(a, '20-dark'); await go(3432, 3, 3432, -8, '21-dark-hall');
  await dbg({ time: 22.5 * 60 }); await go(2400, 190, 2400, 60, '22-city-dark'); await dbg({ at: [2400, 240] }); await flag('m11_bye'); await wait(3500); await shot(a, '23-bye');
} catch (e) { errors.push(e.message); }
await finish('Всё на зеро');
