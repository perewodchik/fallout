// Дела города «Прогресс» вдвоём, в мире, без окон: Z01–Z14 подряд, у каждого — одна честная развязка.
// Запуск:  OUT=папка PART=z01,z02 bash tools/e2e.sh city 7821 START_STAGE=hub      — без PART все дела подряд
//          OUT=папка PART=z13,z14 STATE=папка/state-z12.json bash tools/e2e.sh city 7821 START_STAGE=hub
// Ходят и жмут E, говорят цифрами, ставят и дерутся сами. Отладка: перенос между залами, утро перед каждым делом, крышки и жетоны на взносы.
import { readFileSync, writeFileSync } from 'node:fs';
import { duo, go, use, talk, battle, paid, journal, each, flagIs, flag, world, inv, until, shot, wait, dbg, log, note, run, errors, who } from './storylib.mjs';
import { shots } from './bots.mjs';

const X0 = 2400;
const idOf = (p, npc) => p.evaluate(npc => { const l = window.__shared.INTERACT; return (l.find(i => i.id === `talk_${npc}`) ?? l.find(i => i.npc === npc) ?? l.find(i => i.id === npc))?.id; }, npc);
/** Поговорить с жителем по его имени в данных */
const say = async (p, npc, picks, o) => { const id = await idOf(p, npc); if (!id) throw new Error(`нет жителя ${npc}`); await talk(p, id, picks, o); };
const purse = (p, items) => dbg(p, { give: items });
/** Кнопка окна по тексту: ставки и карты — мышью */
const press = async (p, text, ms = 6000) => { await until(p, t => [...document.querySelectorAll('.panel button, .zplaque button, .hud button')].some(b => !b.disabled && b.textContent.includes(t)), ms, text).catch(async () => { throw new Error(`${who(p)}: нет кнопки «${text}»; есть: ${await p.evaluate(() => [...document.querySelectorAll('button')].map(b => (b.disabled ? '×' : '') + b.textContent).join(' | ').slice(0, 500))}`); }); await p.evaluate(t => [...document.querySelectorAll('.panel button, .zplaque button, .hud button')].find(b => !b.disabled && b.textContent.includes(t)).click(), text); await wait(500); };
const shut = p => p.keyboard.press('Escape').then(() => wait(500));
const step = async (ps, id, want) => { for (const p of ps) await until(p, ([id, want]) => window.__quests().find(q => q.id === id)?.step === want, 8000, [id, want]).catch(async () => errors.push(`${who(p)}: ${id} — ждали шаг ${want}, а стоит ${await p.evaluate(id => { const q = window.__quests().find(q => q.id === id); return q ? `${q.step} «${q.goal}»` : 'дела нет'; }, id)}`)); };

const PARTS = {
  async z01(a, b) {
    for (const p of [a, b]) await go(p, X0 + 2, 125); await flagIs(a, 'z01_seen'); await step([a, b], 'z01', 'in'); await shot(a, 'z01-1-arch');
    await say(a, 'zf_junk', ['бланки', 'Беру лист']); await say(a, 'zf_tires', ['печать газеты', 'Режьте']); await say(b, 'zf_queue3', ['Нарисуете нас', 'Держим']); await flagIs(a, 'z01_fake'); await say(a, 'zn_starsh', ['Пресса', 'Директор', 'О людях у ворот'], { shot: 'z01-2-press' }); await flagIs(b, 'z01_press'); await each([a, b], async p => { if (!await inv(p, 'press_pass')) errors.push(`${who(p)}: нет карточки прессы`); });
    await paid([a, b], async () => { for (const p of [a, b]) await use(p, 'zp_turn_in'); await until(a, () => window.__net.legends.flags.zavtra_entered, 8000); }); await each([a, b], p => until(p, () => window.__net.me.z < 109, 8000)); if (!await inv(a, 'rifle')) errors.push('Вася: с карточкой прессы винтовку всё-таки отобрали');
  },
  async z02(a, b) {
    await say(a, 'zp_guide', ['полную экскурсию', 'Пойдём']); await step([a, b], 'z02', 'stop1'); const asks = ['монеты нельзя', '«Комета»', 'образцовые', 'сколько уже', 'ни разу'];
    await paid([a, b], async () => { for (let n = 1; n <= 5; n++) { const p = n % 2 ? b : a; await say(p, `zp_guide${n}`, [asks[n - 1], n < 5 ? 'Идёмте дальше' : 'Спасибо'], n === 3 ? { shot: 'z02-1-stop3' } : {}); if (n < 5) await step([a, b], 'z02', `stop${n + 1}`); } await flagIs(a, 'z02_done'); });
    for (const p of [a, b]) if (!await inv(p, 'zavtra_guidebook')) errors.push(`${who(p)}: нет путеводителя`); await say(b, 'zp_guide', ['решили', 'как есть']); await flagIs(a, 'z02_truth');
  },
  async z03(a, b) {
    await say(a, 'zf_glasha', ['расстроены'], { shot: 'z03-1-glasha' }); await step([a, b], 'z03', 'book'); await use(b, 'zq_ledger', 'z03_book'); await step([a, b], 'z03', 'choose'); await shot(b, 'z03-2-house7'); await paid([a, b], async () => { await say(b, 'zf_glasha', ['Бросьте её в огонь']); await flagIs(a, 'z03_burn'); }); await shot(b, 'z03-3-fire');
  },
  async z05(a, b) {
    await say(a, 'zh_osya', ['Почему «Буран»']); await step([a, b], 'z05', 'why'); await say(b, 'zf_radio', ['Ося с ипподрома']); await step([a, b], 'z05', 'choose'); await say(a, 'zh_osya', ['чужой приёмник', 'И что ты хочешь', 'Договорились']); await step([a, b], 'z05', 'bet');
    await use(a, 'zavtra_t_automatics_race_1'); await press(a, '«Буран» 30 к 1'); await press(a, '100'); await press(a, 'Поставить 100'); await shot(a, 'z05-1-bet'); await paid([a, b], async () => { await press(a, 'Дать старт'); await wait(6000); await shot(b, 'z05-2-race'); await flagIs(b, 'z05_done', 25000); }, { even: false }); await shut(a);
  },
  async z04(a, b) {
    await say(a, 'zh_maitre', ['афиша']); await step([a, b], 'z04', 'seat'); await say(a, 'zh_veta', ['Как играет Скарлетт']); await flagIs(a, 'z04_tell');
    const table = p => p.evaluate(() => { const s = window.__net.zavtra?.sekach; return s ? { phase: s.phase, stacks: s.stacks, last: s.log.at(-1) } : null; });
    for (let k = 1; k <= 6 && !await flag(a, 'z04_done'); k++) {   // проиграли финал — снова взнос и снова две тысячи фишек
      if (await inv(a, 'zavtra_chip') < 500) await purse(a, { zavtra_chip: 500 }); if (!await flag(a, 'z04_seat')) await say(a, 'zh_scarlett', ['пятое кресло', 'пятьсот']); await flagIs(b, 'z04_seat'); if (k === 1) await step([a, b], 'z04', 'final');
      const purse0 = await inv(a, 'zavtra_chip'); await use(a, 'zavtra_t_cosmos_sekach_1'); await until(a, () => !!document.querySelector('.panel.zavtra'), 6000); await press(a, 'Сесть за стол'); if (k === 1) await shot(a, 'z04-1-table');
      for (let hand = 1; hand < 40; hand++) {
        for (let i = 0; i < 9; i++) { const t = await table(a); if (!t || t.phase === 'done') break; await press(a, t.phase === 'swap' ? 'Оставить все' : 'Поддержать'); await wait(400); }
        const t = await table(a); log('финал', k, 'раздача', hand, JSON.stringify(t?.stacks), t?.last); if (hand === 2 && k === 1) await shot(a, 'z04-2-hand'); if (!t?.stacks || t.stacks[0] <= 0 || t.stacks[1] <= 0) break; if (hand === 1 && await flag(a, 'z04_done')) errors.push('Z04: финал решила одна раздача'); await press(a, 'Следующая раздача'); await wait(400);
      }
      await wait(600); if (!await flag(a, 'z04_done') && await inv(a, 'zavtra_chip') !== purse0) errors.push('Z04: финал тратит жетоны игрока'); await shut(a);
    }
    await flagIs(b, 'z04_done'); await journal([a, b], 'z04', true);
  },
  async z06(a, b) {
    await purse(a, { caps: 120 }); await say(a, 'zh_ladyga', ['Кубок Ладыги', 'Берём']); await step([a, b], 'z06', 'parts'); await say(a, 'zf_mechanic', ['рука для бойцового', 'Давай пилу']); await say(a, 'zf_junk', ['Перфокарты', 'Акробата']); await say(a, 'zh_ladyga', ['Соберите робота']); await flagIs(b, 'z06_strong'); await step([a, b], 'z06', 'ring');
    await use(b, 'zq_ring', 'z06_call'); await step([a, b], 'z06', 'gvozd'); await say(b, 'zf_gvozd', ['Ты звал', 'побеждать']); await go(a, 2417, 206.6).catch(() => {}); await paid([a, b], async () => { await use(b, 'zq_ring'); await wait(8000); await shot(a, 'z06-1-ring'); await flagIs(a, 'z06_win', 40000); }); await journal([a, b], 'z06', true);
  },
  async z07(a, b) {
    await say(a, 'zh_erast', ['на диване', 'в деле']); await step([a, b], 'z07', 's1'); await say(a, 'zh_pryadko', ['Мы с юга', 'С Нижнего рынка'], { shot: 'z07-1-foyer' }); await flagIs(b, 'z07_s1'); await say(b, 'zh_erast', ['Первая сцена', 'Ставим']); await flagIs(b, 'z07_s2'); await use(b, 'zq_phone'); await flagIs(a, 'z07_s3', 20000); await step([a, b], 'z07', 's4');
    await paid([a, b], async () => { if (await flag(a, 'z07_sus')) { note('Z07: одна сцена провалена — берём честный отказ'); await say(a, 'zh_pryadko', ['Подпишите договор.']); } else await say(a, 'zh_pryadko', ['культурном обмене', 'договор труппы']); await until(b, () => window.__quests().find(q => q.id === 'z07')?.done, 8000); }); await journal([a, b], 'z07', true);
  },
  async z08(a, b) {
    await say(a, 'zh_ladyga', ['ящики у вас под верстаком', 'Берёмся']); await step([a, b], 'z08', 'deliver'); await use(a, 'zr_bottom', 'z08_bottom'); for (const p of [a, b]) await use(p, 'zp_turn_out'); await until(a, () => window.__net.me.z > 110, 8000); if (await inv(a, 'arms_crate') !== 6) errors.push(`Вася: после рамки ящиков ${await inv(a, 'arms_crate')}, а было 6`);
    await go(b, X0 - 60, 142); await go(a, X0 - 62, 142); await flagIs(b, 'z08_ambush'); await step([a, b], 'z08', 'ambush'); await shot(a, 'z08-1-ambush'); await say(a, 'zr_seryi', ['Уйди с дороги']); await battle([a, b], 'z08_amb_over', { ms: 150000 });
    for (const n of ['zf_buy_wheel', 'zf_buy_union', 'zf_buy_order']) await say(a, n, ['Два ящика'], n === 'zf_buy_wheel' ? { shot: 'z08-2-buyer' } : {}); await flagIs(b, 'z08_all'); await step([a, b], 'z08', 'choose'); await paid([a, b], async () => { await say(b, 'zh_ladyga', ['следующий обоз']); await flagIs(a, 'z08_done'); }); await journal([a, b], 'z08', true);
  },
  async z09(a, b) {
    await say(b, 'zf_ada', ['Что случилось с хлебом', 'Понятно']); await step([a, b], 'z09', 'choose'); await say(b, 'zf_water', ['ограбил караван']); await say(a, 'zf_ilya', ['караванным хлебом', 'Голодный должник']); await flagIs(b, 'z09_flour'); await step([a, b], 'z09', 'sacks');
    for (const p of [a, b]) { await use(p, 'zs_flour'); await use(p, 'zs_flour'); if (await inv(p, 'union_flour') !== 2) errors.push(`${who(p)}: мешков ${await inv(p, 'union_flour')}, ждали 2`); } await step([a, b], 'z09', 'flour'); await go(b, 2342, 6).catch(() => {}); const ada = await idOf(a, 'zf_ada'); const at = await a.evaluate(id => { const i = window.__shared.INTERACT.find(i => i.id === id); return [i.x, i.z]; }, ada); await go(b, at[0] + 1.6, at[1] + 1.2);
    await paid([a, b], async () => { await say(a, 'zf_ada', ['Мука у нас'], { shot: 'z09-1-ada' }); await flagIs(b, 'z09_done'); }); await wait(1500); await shot(b, 'z09-2-fed'); await journal([a, b], 'z09', true);
  },
  async z10(a, b) {
    await say(a, 'zh_lida', ['Что у вас', 'Мы найдём'], { shot: 'z10-1-lida' }); await step([a, b], 'z10', 'clinic'); await say(b, 'zh_smolina', ['Лида Воронец ищет']); await step([a, b], 'z10', 'tseh'); for (const p of [a, b]) { await use(p, 'zh_flift_down'); await until(p, () => window.__net.me.x > 3745, 8000); }
    await say(b, 'zh_gluhar', ['Нам нужен Костя', 'Правило двенадцать'], { shot: 'z10-2-tseh' }); await flagIs(a, 'z10_home'); await step([a, b], 'z10', 'back'); await paid([a, b], async () => { await say(a, 'zh_lida', ['Костя свободен']); await until(b, () => window.__quests().find(q => q.id === 'z10')?.done, 8000); }); await journal([a, b], 'z10', true);
  },
  async z11(a, b) {
    await say(b, 'zh_veta', ['Что в ракете', 'А вам-то что', 'последний куплет']); await step([a, b], 'z11', 'in'); await purse(a, { caps: 300 }); await say(a, 'zh_ladyga', ['Нужен резак', 'Берём']); if (!await inv(a, 'ladyga_cutter')) errors.push('Z11: резак не выдали'); for (const p of [a, b]) { await use(p, 'zq_pit'); await until(p, () => window.__net.me.x > 3150, 15000); } await step([a, b], 'z11', 'tank'); await shot(b, 'z11-1-shaft');
    await go(b, 3216, 8); for (let i = 0; i < 9 && !await flag(a, 'z11_loot'); i++) { await use(a, 'zq_tank'); if (i === 0) await shot(b, 'z11-2-rocket'); await wait(600); } await flagIs(b, 'z11_loot', 3000); await step([a, b], 'z11', 'out'); log('тревога', await world(a, 'cosmos_alarm'));
    await paid([a, b], async () => { for (const p of [b, a]) { await use(p, 'zr_pit_out'); await until(p, () => window.__net.me.x < 2500, 15000); } await flagIs(b, 'z11_done', 20000); }); log('ограбление', await world(a, 'cosmos_robbed')); await journal([a, b], 'z11', true);
  },
  async z12(a, b) {
    await purse(a, { caps: 400 }); await say(a, 'zo_emma', ['Кто ждёт'], { shot: 'z12-1-emma' }); await step([a, b], 'z12', 'count'); await say(b, 'zf_news', ['объявление', 'Карусель работает']); await say(b, 'zf_radio', ['Пустите в эфир']); await flagIs(a, 'z12_ad');
    await say(a, 'zo_south1', ['Идёмте']); await say(a, 'zo_south2', ['шестьдесят крышек']); await say(a, 'zo_south3', ['экспонаты']); await flagIs(b, 'z12_south'); await say(a, 'zp_menyala', ['Что за люди']); await say(a, 'zp_sber', ['групповой билет', 'двести крышек']); await say(a, 'zp_menyala', ['ведомость']); await flagIs(b, 'z12_gora');
    if (await flag(a, 'z09_done')) { await say(b, 'zo_emma', ['Сто первый']); await use(b, 'zo_gate', 'z12_slum', { ms: 14000 }); } else note('Z12 без Z09: Сто первый к счётчику не приходит'); await flagIs(a, 'z12_last', 8000); await step([a, b], 'z12', 'last'); await paid([a, b], async () => { await say(b, 'zo_nyusya', ['Скажи'], { shot: 'z12-2-nyusya' }); await flagIs(a, 'z12_done'); }); await wait(2000); await shot(a, 'z12-3-million'); await journal([a, b], 'z12', true);
  },
  async z13(a, b) {
    // куски плёнки лежат и в чужих делах: экскурсия Z02 и куплет Веты из Z11. Прогон одной части их не проходил — ставим флагом
    for (const f of ['z02_done', 'z11_song']) if (!await flag(a, f)) await a.evaluate(f => window.__net.room.send('dbg', { flag: [f, true] }), f);
    if (!await flag(a, 'm11_947')) await say(a, 'zh_director', ['Почему часы', 'Что случилось в 9:47', 'Спасибо за честность']); await flagIs(b, 'm11_947'); await step([a, b], 'z13', 'stairs'); for (const p of [a, b]) { await use(p, 'zh_up_58'); await until(p, () => window.__net.me.x > 3680, 8000); } await flagIs(a, 'z13_in'); await shot(b, 'z13-1-apt58');
    await use(a, 'zq_recorder'); await flagIs(b, 'z13_heard', 40000); await use(b, 'zq_letters'); await say(a, 'zh_erast', ['Ваш прадед']); await use(b, 'zq_punch'); await flagIs(a, 'luchinsky_tape', 12000); if (!(await inv(a, 'luchinsky_tape_item')) && !(await inv(b, 'luchinsky_tape_item'))) errors.push('Z13: плёнки ни у кого нет'); await say(b, 'zh_director', ['письма Галине', 'держите слово'], { shot: 'z13-2-director' }); await flagIs(a, 'z13_dir'); await journal([a, b], 'z13', true);
  },
  async z14(a, b) {
    await purse(a, { caps: 400 }); await step([a, b], 'z14', 'nonna'); await say(a, 'zo_nonna', ['Что нужно']); await step([a, b], 'z14', 'prep'); await say(a, 'zf_lamps', ['два прожектора', 'Беру']); await use(a, 'zo_lamp1', 'z14_lamp1'); await use(b, 'zo_lamp2', 'z14_light');
    if (await flag(a, 'z11_song')) await say(b, 'zh_veta', ['Спойте «Утро»', 'последний куплет']); else await say(b, 'zf_accordion', ['Выкупим', 'Так и пойте']); await flagIs(a, 'z14_start_ok'); await say(a, 'zo_nonna', ['Начинайте']); await go(a, X0, 50); await go(b, X0 + 4, 50); await wait(5000); await shot(a, 'z14-1-start');
    const did = new Set(); for (let i = 0; i < 400 && !await flag(a, 'z14_cut'); i++) { if (!did.has('between') && await flag(a, 'z14_storm')) { did.add('between'); await use(a, 'zo_between'); await shot(b, 'z14-2-between'); } if (!did.has('breaker') && await flag(b, 'z14_flicker')) { did.add('breaker'); await use(b, 'zo_breaker'); } await wait(500); } await flagIs(b, 'z14_cut'); log('помехи', [...did].join(', ')); await step([a, b], 'z14', 'cut');
    await paid([a, b], async () => { if (await world(a, 'luchinsky_tape')) await use(a, 'zo_tape'); else { await use(a, 'zo_scissors', 'z14_scissors'); await use(a, 'zo_ribbon'); await use(b, 'zo_ribbon'); } await flagIs(b, 'z14_done', 30000); }); await shot(b, 'z14-3-end'); log('исход', await world(a, 'opening_outcome')); for (const p of [a, b]) if (!await inv(p, 'opening_scissors')) errors.push(`${who(p)}: нет ножниц на память`);
  },
};
const dump = p => p.evaluate(() => ({ flags: Object.keys(window.__net.quest.flags).filter(k => window.__net.quest.flags[k]), world: window.__net.legends.flags, items: window.__net.inv.items }));
const list = (process.env.PART || 'z01,z02,z03,z05,z04,z06,z07,z08,z09,z10,z11,z12,z13,z14').split(',');
await run(`Дела города вдвоём: ${list.join(' → ')}`, async () => {
  let seed = { flags: ['gate'], time: 600, give: { caps: 300 } }; if (process.env.STATE) { const s = JSON.parse(readFileSync(process.env.STATE, 'utf8')); seed = { ...seed, flags: s.a.flags, world: s.a.world, give: Object.fromEntries(['zavtra_ticket', 'press_pass', 'zavtra_chip', 'caps'].filter(k => s.a.items[k]).map(k => [k, s.a.items[k]])) }; }
  const [a, b] = await duo(seed); let bad = 0;
  for (const k of list) { log('———', k); await dbg(a, { time: 600 }); try { await PARTS[k](a, b); } catch (e) { bad++; errors.push(`${k}: ${e.message}`); log('СБОЙ', k, e.message, String(e.stack).split('\n').find(l => l.includes('city.mjs'))?.trim() ?? ''); for (const p of [a, b]) { await shot(p, `sboy-${k}-${who(p)}`); await p.keyboard.press('Escape'); await wait(300); } } if (shots) writeFileSync(`${shots}/state-${k}.json`, JSON.stringify({ a: await dump(a), b: await dump(b) })); }
  if (bad) throw new Error(`не пройдено дел: ${bad} из ${list.length}`);
});
