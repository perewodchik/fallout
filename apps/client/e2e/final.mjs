// Сюжет вдвоём от «Всё на зеро» до титров: M11 → M09 → M10 → M12 → кассеты M08 → M13 (Убежище 12) → M14 → титры.
// Запуск:  OUT=папка bash tools/e2e.sh final 7820 START_STAGE=hub            — сквозной прогон (минут 25)
//          OUT=папка PART=m13,m14 STATE=папка/state-m08.json bash tools/e2e.sh final 7820 START_STAGE=hub   — с места, которое оставил прошлый прогон
// После каждой миссии пишется OUT/state-<миссия>.json: флаги, мир и вещи обоих — честное начало для следующей.
import { readFileSync, writeFileSync } from 'node:fs';
import { duo, goal, tp, go, near, use, talk, answer, bye, battle, fight, reward, journal, each, flagIs, flag, world, inv, until, shot, tap, hold, wait, dbg, log, note, run, errors, who } from './storylib.mjs';
import { walk, shots } from './bots.mjs';

/** Что оставляют прошлые главы: эфир прошёл, Вера ответила, Катализатор взят у Короля Покрышек, три кассеты из шести найдены по дороге */
const SEED = { flags: ['gate', 'sheriffJob', 'sheriffDone', 'tape2', 'volnaSeen', 'volna_asked', 'volna_can', 'volna_power', 'volna_open', 'volna_lamp', 'volna_air', 'volna_tape', 'volna_answer', 'volna_reply', 'm03_done', 'm06_done', 'm07_started', 'm07_catalyst', 'm07_done'], world: { l10_ending: 'pulse' }, first: { catalyst_zhivitsa: 1, luchinskaya_waybill: 1 } };
const PARTS = {
  async m11(a, b) {
    await flagIs(a, 'm11_call', 20000); await goal('m11_case'); await shot(a, 'm11-01-call');
    // КПП: говорит один, пропуск — обоим
    await go(b, 1438.4, 346.4); await talk(a, 'talk_expo_sgt', ['гостевом списке'], { from: [1439.4, 345.6] }); await each([a, b], p => until(p, () => window.__net.inv.items.expo_guest_pass, 8000).catch(() => errors.push(`${who(p)}: нет пропуска`)));
    // подъём на машине проверяет plateau.test.ts; здесь — перенос к турникету, дальше ногами
    for (const p of [a, b]) { await go(p, 2402, 113.6, { from: [2402, 116] }); await use(p, 'zp_turn_in'); } await flagIs(a, 'm11_met', 20000);
    for (const p of [a, b]) await use(p, 'zavtra_p_casino', '', { from: [2366, 33] }); await each([a, b], p => until(p, () => window.__net.me.x > 3150, 15000)); await shot(b, 'm11-02-cosmos');
    await use(a, 'm11_case', 'm11_case'); await goal('m11_price'); await talk(a, 'talk_zh_scarlett', ['Витрина под ракетой', 'что Директор скажет в темноте']);
    if (!await flag(a, 'm11_key')) throw new Error('Скарлетт не отдала ключ: проверка Красноречия не прошла'); await goal('m11_lift');
    for (const p of [a, b]) { await use(p, 'zh_out_cosmos'); await until(p, () => window.__net.me.x < 2500, 15000); await use(p, 'zavtra_p_spire'); await until(p, () => window.__net.me.x > 3300, 15000); await use(p, 'zh_up_sun'); await until(p, () => window.__net.me.x > 3420, 20000); }
    await goal('m11_take'); await use(b, 'm11_lever'); await until(a, () => window.__net.legends.flags.m11_open, 5000); await shot(a, 'm11-03-lever');
    await talk(a, 'm11_rack', ['Вынуть сразу']); await flagIs(b, 'm11_regulator'); await goal('m11_out'); await journalSafe([a, b]);
    for (const p of [a, b]) { await use(p, 'zh_out_sun'); await until(p, () => window.__net.me.x < 3370, 15000); await use(p, 'zh_out_spire'); await until(p, () => window.__net.me.x < 2500, 15000); } await shot(a, 'm11-04-dark');
    for (const p of [a, b]) await use(p, 'zp_turn_out', '', { from: [2396, 104] }); await flagIs(a, 'm11_bye', 20000); await flagIs(b, 'm11_bye');
  },
  async m09(a, b) {
    await flagIs(a, 'm09_call', 70000); await goal('m09_door'); await shot(a, 'm09-01-call'); await talk(a, 'm09_com', ['починим']); await flagIs(b, 'm09_in');
    for (const p of [a, b]) { await use(p, 'm09_enter'); await until(p, () => window.__net.me.x < 60, 12000); } await goal('m09_job'); await shot(b, 'm09-02-atrium');
    const rule = await world(a, 'm09_rule'); log('домом правит', rule); await talk(a, { gluh: 'talk_m09_gluh', hvat: 'talk_m09_hvat', council: 'talk_m09_lisa', chaos: 'talk_m09_timur0' }[rule], ['Что с водой', 'посмотрим'], { shot: 'm09-03-talk' }); await goal('m09_pump');
    for (const p of [a, b]) { await use(p, 'm09_lift1'); await until(p, () => window.__net.me.x > 120, 12000); } await use(a, 'm09_note', 'm09_code'); await use(b, 'm09_sklad', 'm09_ledger');
    for (const p of [a, b]) { await use(p, 'm09_down'); await until(p, () => window.__net.me.x < 120, 12000); } await use(b, 'm09_pump', 'm09_seen'); await goal('m09_node'); await use(a, 'm09_log', 'm09_proof'); await talk(a, 'm09_node', ['код']); await flagIs(b, 'm09_node_off'); await goal('m09_valve');
    // клапан — у Раисы, она наверху
    await use(b, 'm09_up'); await use(b, 'm09_lift2'); await until(b, () => window.__net.me.x < 60, 12000); await talk(b, 'talk_m09_raisa', ['накладной', 'между нами']); await flagIs(a, 'm09_valve'); if (!await inv(b, 'valve67')) errors.push('Маша: клапана нет в рюкзаке');
    await use(b, 'm09_lift1'); await use(b, 'm09_down'); await use(b, 'm09_fit', 'm09_fitted'); await goal('m09_wheels'); await near(a, 'm09_wheel_0'); await near(b, 'm09_wheel_1'); await use(a, 'm09_wheel_0'); await wait(200); await use(b, 'm09_wheel_1', 'm09_water'); await shot(b, 'm09-04-water'); await goal('m09_riot');
    for (const p of [a, b]) { await use(p, 'm09_up'); await use(p, 'm09_lift2'); await until(p, () => window.__net.me.x < 60, 12000); } await talk(a, 'talk_m09_raisa2', ['молчали']); await flagIs(b, 'm09_calm'); await goal('m09_vote');
    await reward([a, b], { caps: 250, stim: 2 }, async () => { await talk(a, 'm09_vote', ['Открыть', 'Открываем']); await talk(b, 'm09_vote', ['Открыть', 'Открываем']); await flagIs(a, 'm09_done'); }); await wait(1500); await shot(a, 'm09-05-done');
    for (const p of [a, b]) { await use(p, 'm09_exit'); await until(p, () => window.__net.me.x > 600, 12000); }
  },
  async m10(a, b) {
    await flagIs(a, 'm10_call', 80000); await goal('m10_reg'); for (const p of [a, b]) { await use(p, 'm10_enter'); await until(p, () => window.__net.me.x > 4390, 12000); } await shot(a, 'm10-01-hall');
    await talk(a, 'talk_m10_philip', ['Записывайте', 'случилось']); await flagIs(b, 'm10_reg'); await goal('m10_do3');
    for (const p of [a, b]) { await use(p, 'm10_l_cellar'); await until(p, () => window.__net.me.x > 4465, 12000); } await use(a, 'm10_weld_0', 'm10_welded0'); await use(b, 'm10_weld_1', 'm10_welded1'); await use(a, 'm10_bell', 'm10_waves'); await goal('m10_waves'); setTimeout(() => void shot(b, 'm10-02-cellar'), 12000);
    await battle([a, b], 'm10_waves_done', { ms: 180000 }); await goal('m10_lev'); await talk(a, 'm10_lev', ['Лёва', 'колокольчик']); await flagIs(b, 'm10_cellar'); await goal('m10_do2');
    for (const p of [a, b]) { await use(p, 'm10_l_back'); await until(p, () => window.__net.me.x < 4440, 12000); await use(p, 'm10_exit'); await until(p, () => window.__net.me.x < 2000, 12000); }
    await talk(b, 'talk_m10_syn', ['Отойдите']); await goal('m10_syn'); await battle([a, b], 'm10_syn_gone', { ms: 120000 }); await use(b, 'm10_open', 'm10_water'); await shot(b, 'm10-03-valve'); await goal('m10_do1');
    for (const p of [a, b]) { await use(p, 'm10_enter'); await until(p, () => window.__net.me.x > 4390, 12000); await use(p, 'm10_l_up'); await until(p, () => window.__net.me.x > 4445, 12000); }
    await talk(a, 'm10_door', ['Регулятор']); await flagIs(b, 'm10_404'); await until(a, () => window.__net.me.z > 3.4, 8000); await use(b, 'm10_in404'); await talk(a, 'talk_m10_galina', ['построили', 'Поедемте', 'потанцуйте']); await flagIs(b, 'm10_ask');
    await use(a, 'm10_dance'); await shot(b, 'm10-04-dance'); await flagIs(b, 'm10_danced', 12000); for (const p of [a, b]) { await use(p, 'm10_out404'); await use(p, 'm10_l_down'); await until(p, () => window.__net.me.x < 4440, 12000); } await goal('m10_pay');
    await reward([a, b], { caps: 800 }, async () => { await talk(b, 'talk_m10_philip', ['рады']); await flagIs(a, 'm10_done'); }); for (const p of [a, b]) { await use(p, 'm10_exit'); await until(p, () => window.__net.me.x < 2000, 12000); }
  },
  async m12(a, b) {
    await flagIs(a, 'm12_call', 80000); await goal('m12_in'); for (const p of [a, b]) { await use(p, 'm12_enter'); await until(p, () => window.__net.me.x > 4500, 12000); } await goal('m12_up'); await shot(a, 'm12-01-floor10');
    await battle([a, b], 'm12_f10', { ms: 150000 }); await use(a, 'm12_card', 'm12_card'); await talk(a, 'm12_door', ['карту']); await flagIs(b, 'm12_up'); for (const p of [a, b]) { await use(p, 'm12_up'); await until(p, () => window.__net.me.x > 4551, 12000); }
    await goal('m12_docs'); await use(a, 'm12_doc0', 'm12_doc0'); await use(b, 'm12_doc1', 'm12_doc1'); setTimeout(() => void shot(a, 'm12-02-boss'), 3000); await battle([a, b], 'm12_boss', { ms: 150000 }); await use(a, 'm12_doc2', 'm12_doc2'); await flagIs(b, 'm12_papers');
    for (const p of [a, b]) { await use(p, 'm12_hatch'); await until(p, () => window.__net.me.x > 4595, 12000); } await shot(a, 'm12-03-crane'); await each([a, b], p => crane(p)); await flagIs(a, 'm12_roof'); await shot(b, 'm12-04-roof');
    for (let i = 0; i < 3; i++) { await use(i % 2 ? b : a, `m12_fix${i}`, `m12_fix${i}`); await wait(900); const over = () => ![...window.__net.enemies.values()].some(e => e.type === 'drone' && e.view.state !== 3 && e.view.x > 4600 && e.view.x < 4700); await each([a, b], p => fight(p, over, { ms: 90000 })); log('дроны', i, 'сбиты'); }
    await flagIs(a, 'm12_fixed'); await goal('m12_load'); await talk(a, 'm12_load', ['реестр']); await talk(b, 'm12_load', ['реестр']); await flagIs(a, 'm12_loaded'); await goal('m12_fly');
    await go(b, 4668, 3); await reward([a, b], { caps: 900 }, async () => { await use(a, 'm12_board'); await wait(9000); await each([a, b], (p, i) => shot(p, `m12-05-fly${i}`)); const up = await b.evaluate(() => window.__net.me.y); if (up < 20) errors.push(`Маша не взлетела: высота ${up.toFixed(1)}`); await flagIs(a, 'm12_done', 120000); }); await wait(1500); await shot(b, 'm12-06-land');
  },
  /** Три кассеты Веры, которых ещё нет: без них дверь Убежища 12 молчит */
  async m08(a, b) {
    await wait(1000); const g = await a.evaluate(() => window.__hud.goal().id); if (!g.includes('tapes')) errors.push(`после M12 ждали цель «кассеты», а стоит ${g}`);
    await use(a, 'm08_tape3', 'm08_tape3'); await use(b, 'm08_tape5', 'm08_tape5'); await use(a, 'm08_tape6', 'm08_tape6'); await flagIs(b, 'm08_code_ready');
  },
  async m13(a, b) {
    await goal('m13_door'); await use(a, 'm13_pad', 'm13_door'); await goal('m13_in'); await shot(b, 'm13-01-door'); for (const p of [a, b]) { await use(p, 'v12_enter'); await until(p, () => window.__net.me.x > 3990, 12000); await p.evaluate(() => { window.__slow = true; if (window.__net.vitals.armed) { window.__keys.press('KeyX'); window.__keys.release('KeyX'); } }); } await goal('m13_card'); await shot(a, 'm13-02-lock');
    await talk(a, 'talk_v12_sister', ['Зачем'], { shot: 'm13-03-sister' }); await each([a, b], p => until(p, () => window.__net.inv.items.v12_card, 6000).catch(() => errors.push(`${who(p)}: нет карточки гостя`))); await goal('m13_stamps');
    await talk(a, 'talk_v12_roza', ['вода с неба']); await talk(b, 'talk_v12_lidia', ['Помочь']); await use(b, 'v12_crate', 'v12_crate'); await use(b, 'v12_crate_put', 'v12_crated'); await talk(a, 'talk_v12_zoya', ['Поможем']); await use(a, 'v12_letter', 'v12_letter'); await use(a, 'v12_mailbox', 'v12_posted'); await goal('m13_pass'); await shot(b, 'm13-04-street');
    if (await flag(a, 'v12_alarm')) errors.push('гостевой путь: на Улице тревога, хотя никто не бегал и не стрелял'); await use(b, 'v12_lift_door', 'm13_lift'); for (const p of [a, b]) { await use(p, 'v12_down'); await until(p, () => window.__net.me.x > 4115, 12000); } await goal('m13_lab');
    for (const [p, id] of [[a, 'm13_f_log'], [b, 'm13_f_tapes'], [a, 'm13_f_zero'], [b, 'm13_f_atelier']]) await use(p, id, id); await goal('m13_exam'); await talk(b, 'm13_exam', ['Ни одного', 'Ленту', 'Прототип', 'чисто'], { shot: 'm13-05-exam' }); await flagIs(a, 'm13_exam');
    for (const p of [a, b]) { await use(p, 'v12_down3'); await until(p, () => window.__net.me.x > 4170, 12000); } await use(a, 'm13_cell', 'm13_cell'); await talk(a, 'talk_v12_vera', ['Все шесть', 'Ядро', 'двенадцатой'], { shot: 'm13-06-vera' }); await flagIs(b, 'm13_vera'); await goal('m13_argue');
    await talk(a, 'm13_talk_core', ['Хватит']); await flagIs(b, 'm13_nodes'); await shot(b, 'm13-07-garden'); const quiet = () => ![...window.__net.enemies.values()].some(e => ['orderly', 'drone'].includes(e.type) && e.view.state !== 3 && e.view.x > 4170 && e.view.x < 4230);
    for (const [x, y] of [['a', 'd'], ['b', 'c']]) { await wait(1500); await each([a, b], p => fight(p, quiet, { ms: 120000 })); await each([a, b], (p, i) => near(p, `m13_node_${i ? y : x}`)); await use(a, `m13_node_${x}`); await use(b, `m13_node_${y}`, `m13_off_${y}`); await flagIs(b, `m13_off_${x}`); log('узлы', x, y); }
    await flagIs(a, 'm13_open'); await goal('m13_core'); await use(b, 'm13_reg'); await use(a, 'm13_take', 'm13_core'); await goal('m13_decide'); if (!await inv(a, 'core_garden')) errors.push('Вася: Ядра нет в рюкзаке'); await shot(b, 'm13-08-core');
    await reward([a, b], { caps: 400, stim: 3 }, async () => { await talk(a, 'm13_decide', ['Отключить']); await talk(b, 'm13_decide', ['Отключить']); await flagIs(a, 'm13_done'); }); await wait(2500); await each([a, b], (p, i) => shot(p, `m13-09-off${i}`));
    for (const p of [a, b]) { await use(p, 'v12_up2'); await until(p, () => window.__net.me.x < 4170, 12000); await use(p, 'v12_up'); await until(p, () => window.__net.me.x < 4115, 12000); await use(p, 'v12_exit'); await until(p, () => window.__net.me.x < 2000, 12000); await p.evaluate(() => { window.__slow = false; }); }
  },
  async m14(a, b) {
    await goal('m14_camp'); await talk(a, 'talk_m14_vera', ['Кто это'], { shot: 'm14-01-camp' }); await flagIs(b, 'm14_camp'); await goal('m14_lom'); await go(b, 1433, -232.6); await talk(a, 'talk_m14_lom', ['ухода']); await goal('m14_fight'); await each([a, b], (p, i) => go(p, 1430 + i * 6, -240)); setTimeout(() => void shot(a, 'm14-02-yard'), 4000); await battle([a, b], 'm14_yard', { ms: 200000 });
    await goal('m14_enter'); for (const p of [a, b]) { await use(p, 'm14_enter'); await until(p, () => window.__net.me.x > 4290, 12000); } await goal('m14_valves'); await shot(b, 'm14-03-hall'); for (const [p, k] of [[a, 1], [b, 2], [a, 0]]) { await use(p, `m14_valve_${k}`); await wait(300); } await flagIs(b, 'm14_valves');
    await use(a, 'm14_part1', 'm14_part1'); await goal('m14_quiet'); await flagIs(b, 'm14_ready2', 40000); await use(b, 'm14_part2', 'm14_part2'); await wait(800); setTimeout(() => void shot(b, 'm14-04-wave'), 3000); await battle([a, b], 'm14_ready3', { ms: 120000 }); await use(a, 'm14_part3', 'm14_part3'); await goal('m14_burst');
    for (const id of ['catalyst_zhivitsa', 'flow_regulator', 'core_garden']) for (const p of [a, b]) if (await inv(p, id)) errors.push(`${who(p)}: ${id} остался в рюкзаке после установки`);
    await near(a, 'm14_burst_0'); await near(b, 'm14_burst_1'); await use(a, 'm14_burst_0'); await use(b, 'm14_burst_1', 'm14_ready4'); await goal('m14_vote'); await talk(a, 'm14_vote', ['Никому'], { shot: 'm14-05-vote' }); await talk(b, 'm14_vote', ['Никому']); await flagIs(b, 'm14_water'); await goal('m14_out'); await shot(a, 'm14-06-water');
    for (const p of [a, b]) { await use(p, 'm14_exit'); await until(p, () => window.__net.me.x < 2000, 12000); } await goal('m14_bench');
    /* на гребень — только ногами по лестнице: поиск пути бота плоский и под плотиной лестницу не видит */ await Promise.all([a, b].map(async (p, i) => { await walk(p, [[1444, -246], [1432, -237], [1432, -229.4], [1457, -229.4], [1457, -254.6], [1458.4 + i * 1.4, -262], [1459.6, -279.8 + i * 1.8]], 60000); })); const top = await a.evaluate(() => window.__net.me.y); log('гребень, высота', top.toFixed(1)); if (top < 8.5) errors.push('на гребень не поднялись'); await a.evaluate(() => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(1461 - n.me.x), -(-281 - n.me.z)); k.look.pitch = -0.35; }); await wait(400);
    await reward([a, b], { caps: 1000, water: 5 }, async () => { await talk(a, 'm14_bench', ['Помолчать', 'Что теперь', 'Полдень'], { shot: 'm14-07-bench', here: true }); await flagIs(b, 'm14_done'); });
    // титры — у обоих, открытка за открыткой; Маша листает пробелом, Вася смотрит сам и пропускает
    await each([a, b], p => p.waitForSelector('.cr14card', { timeout: 6000 }).catch(() => { throw new Error(`${who(p)}: титры не пошли`); })); const seen = []; for (let i = 0; i < 40 && await b.$('.cr14card'); i++) { seen.push(await b.evaluate(() => document.querySelector('.cr14card')?.textContent ?? '')); if (i === 0 || i === 2) await shot(b, `m14-08-credits${i}`); await b.keyboard.press('Space'); await wait(250); }
    log('открыток', seen.length, seen.map(s => s.slice(0, 40)).join(' / ')); if (seen.length < 6) errors.push(`титры: открыток ${seen.length}, мало`); await a.keyboard.press('Escape'); await wait(500); if (await a.$('.cr14card')) errors.push('Вася: титры не пропускаются по Esc');
    await goal('after', [a, b]).catch(() => {}); for (const p of [a, b]) { const w = await inv(p, 'water'); await use(p, 'm14_tap_ford'); if (await inv(p, 'water') !== w + 3) errors.push(`${who(p)}: колонка не налила воды`); }
  },
};
const journalSafe = async () => {};
/** Леса и стрела крана: идём по серединам балок, услышали «Порыв» — присели и ждём */
const crane = p => p.evaluate(() => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, pts = [[4607, 0], [4621, 0], [4625, 3.2], [4642, 3.2], [4646, -2.6], [4661, -2.6], [4663, 0]], t0 = Date.now(); let i = 0, low = 0, falls = 0, back = 0; const off = n.onFx(f => { if (f.k === 'deny' && /Порыв/.test(f.text)) low = Date.now() + 5200; if (f.k === 'deny' && /Страховка/.test(f.text)) { falls++; back = Date.now() + 700; } });
  const iv = setInterval(() => {
    if (back) { k.release('KeyW'); if (Date.now() < back) return; back = 0; i = [4607, 4625, 4646].findLastIndex(q => n.me.x > q - 6); i = [0, 2, 4][Math.max(0, i)]; }   // вернули на площадку: снова с её начала балки
    const [x, z] = pts[i], d = Math.hypot(x - n.me.x, z - n.me.z); if (d < 0.35 && ++i >= pts.length) { stop(); done(falls); return; } if (Date.now() - t0 > 120000) { stop(); fail(new Error(`кран не пройден: ${n.me.x.toFixed(1)}, ${n.me.z.toFixed(1)}, сорвался ${falls} раз`)); return; }
    if (Date.now() < low) { k.press('KeyC'); k.release('KeyW'); return; } k.release('KeyC'); const [X, Z] = pts[Math.min(i, pts.length - 1)]; k.look.yaw = Math.atan2(-(X - n.me.x), -(Z - n.me.z)); k.press('KeyW');
  }, 40); const stop = () => { clearInterval(iv); off?.(); k.release('KeyW'); k.release('KeyC'); };
})).then(f => log(who(p), 'прошёл кран, сорвался', f));

const dump = p => p.evaluate(() => ({ flags: Object.keys(window.__net.quest.flags).filter(k => window.__net.quest.flags[k]), world: window.__net.legends.flags, items: window.__net.inv.items }));
const list = (process.env.PART || 'm11,m09,m10,m12,m08,m13,m14').split(',');
await run(`Сюжет вдвоём: ${list.join(' → ')}`, async () => {
  let seed = SEED; if (process.env.STATE) { const s = JSON.parse(readFileSync(process.env.STATE, 'utf8')); const keep = ['flow_regulator', 'core_garden', 'catalyst_zhivitsa', 'valve67', 'expo_guest_pass']; seed = { flags: s.a.flags, world: s.a.world, first: Object.fromEntries(keep.filter(k => s.a.items[k] || s.b.items[k]).map(k => [k, 1])) }; }
  const [a, b] = await duo(seed); for (const k of list) { log('———', k); await PARTS[k](a, b); if (shots) writeFileSync(`${shots}/state-${k}.json`, JSON.stringify({ a: await dump(a), b: await dump(b) })); }
});
