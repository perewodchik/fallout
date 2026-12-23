// Город «Прогресс» без окон (решение Р2): кассиры и меняла меняют жетоны разговором, окон города не открывается, разговоры без тупиков
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, HALL_DWELLERS, skillValue, EXPO_DIALOGS, INTERACT, PROGRESS_DIALOGS, PROGRESS_FOLK, S, SERVER_HZ, hallAt, optionOpen, sideQuests, CROWD_LOOPS, Z02_STOPS } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, own: any[] = []; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  r.onJoin({ sessionId: 'A', send: (t: string, m: any) => own.push([t, m]) }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, a: r.players.get('A'), m: r.mission, own };
}
const talk = (o: ReturnType<typeof room>, npc: string, picks: string[]) => {
  const it = INTERACT.find(i => i.id === `talk_${npc}`) ?? INTERACT.find(i => i.npc === npc)!; assert.ok(it, npc); o.a.s = { ...o.a.s, x: it.x, z: it.z }; o.m.startUse(o.a, it.id); assert.ok(o.m.dlg, `не говорит ${npc}`);
  for (const t of picks) { const l = DIALOGS[npc][o.m.dlg.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${o.m.dlg.node}: ${t}`); o.m.choose(o.a, i); }
  if (DIALOGS[npc][o.m.dlg.node].end) o.m.endDialog(); else o.m.dropDialog();
};

test('кассы «Прогресса»: жетоны покупают и сдают разговором, меняла дороже, без крышек — отказ; окно не открывается', () => {
  const o = room(), a = o.a;
  a.inv.caps = 500; talk(o, 'zh_cash_cosmos', ['25 жетонов']); assert.equal(a.inv.zavtra_chip, 25); assert.equal(a.inv.caps, 400);
  talk(o, 'zp_sber', ['100 жетонов']); assert.equal(a.inv.zavtra_chip, 125); assert.equal(a.inv.caps ?? 0, 0);
  talk(o, 'zh_cash_slots', ['25 жетонов']); assert.equal(a.inv.zavtra_chip, 125, 'без крышек не продают'); assert.equal(o.m.dlg, null);
  talk(o, 'zp_menyala', ['Сдать все']); assert.ok(!a.inv.zavtra_chip); assert.equal(a.inv.caps, 125 * 3, 'меняла берёт по три');
  talk(o, 'zp_menyala', ['25 жетонов']); assert.equal(a.inv.zavtra_chip, 25); assert.equal(a.inv.caps, 375 - 125, 'и продаёт по пять');
  assert.ok(!o.own.some(([t]) => t === 'panel'), 'ни одного окна');
});

test('разговоры КПП и города: у каждой реплики есть выход, все переходы ведут в существующие узлы', () => {
  for (const [id, tree] of Object.entries({ ...EXPO_DIALOGS, ...PROGRESS_DIALOGS })) for (const [k, n] of Object.entries(tree)) {
    assert.ok(n.end || n.options?.length, `${id}.${k}: тупик`);
    for (const q of n.options ?? []) { assert.ok(tree[q.ok], `${id}.${k}→${q.ok}`); if (q.pay) assert.ok(tree.broke, `${id}: платят, а на «нет денег» ответа нет`); }
    if (k !== 'start' && n.options?.length) assert.ok(n.options.some(q => !q.needFlag), `${id}.${k}: выход только по флагу`);
  }
});

const run = (o: ReturnType<typeof room>, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const use = (o: ReturnType<typeof room>, id: string, sec = 4) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); o.a.s = { ...o.a.s, x: it.x, z: it.z, vx: 0, vz: 0 }; o.m.startUse(o.a, id); run(o, sec); };
const quest = (o: ReturnType<typeof room>, id: string) => sideQuests({ flags: o.m.flags }).find(q => q.id === id);
const toKostya = (o: ReturnType<typeof room>) => { talk(o, 'zh_lida', ['Что у вас', 'Мы найдём']); assert.ok(o.m.flags.z10_job); assert.equal(quest(o, 'z10')?.step, 'clinic'); };

test('Z10 «Подземный цех»: Лида → доктор → лифт → старшина по Правилу 12 → снова Лида; без дела лифт закрыт', () => {
  const o = room();
  use(o, 'zavtra_p_clinic'); assert.equal(hallAt(o.a.s.x)?.id, 'clinic');
  use(o, 'zh_flift_down'); assert.equal(hallAt(o.a.s.x)?.id, 'clinic', 'без дела грузовой лифт не едет');
  toKostya(o);
  talk(o, 'zh_smolina', ['Лида Воронец ищет']); assert.ok(o.m.flags.z10_rule12); assert.equal(quest(o, 'z10')?.step, 'tseh'); assert.equal(quest(o, 'z10')?.ways?.length, 3);
  use(o, 'zh_flift_down'); assert.equal(hallAt(o.a.s.x)?.id, 'tseh');
  talk(o, 'zh_gluhar', ['Нам нужен Костя', 'Правило двенадцать']); assert.ok(o.m.flags.z10_rule && o.m.flags.z10_home); assert.equal(quest(o, 'z10')?.step, 'back');
  assert.equal(o.r.legends.get('z10_outcome'), 'charter'); assert.equal(o.r.legends.get('shop_freed'), true, 'финал «Революция» открыт развязкой в мире');
  const caps = o.a.inv.caps ?? 0; talk(o, 'zh_lida', ['Костя свободен']); assert.equal(o.a.inv.caps, caps + 40); assert.ok(quest(o, 'z10')?.done);
});

test('Z10: выкуп за 300 крышек (без денег — отказ) и рубильник', () => {
  const o = room(); toKostya(o); o.a.inv.caps = 100;
  talk(o, 'zh_gluhar', ['Нам нужен Костя', 'Отдать триста']); assert.ok(!o.m.flags.z10_home, 'за сто не отпускают');
  o.a.inv.caps = 300; talk(o, 'zh_gluhar', ['Нам нужен Костя', 'Отдать триста']); assert.ok(o.m.flags.z10_buy && o.m.flags.z10_home); assert.ok(!o.a.inv.caps); assert.equal(o.r.legends.get('shop_freed'), false);
  const b = room(); toKostya(b); use(b, 'zq_breaker'); assert.equal(b.r.legends.get('z10_outcome'), 'riot'); assert.ok(b.m.flags.z10_riot && b.m.flags.z10_home); assert.match(quest(b, 'z10')!.goal, /Лиде/);
});

test('Z13 «Голос настоящего Лучинского»: лестница по коду 9:47, квартира, диктофон, письма Галине — у всех в квартире', () => {
  const o = room();
  assert.equal(quest(o, 'z13'), undefined, 'до признания Директора задания нет');
  o.m.flags.m11_key = true; use(o, 'zh_up_sun'); assert.equal(hallAt(o.a.s.x)?.id, 'sun');
  use(o, 'zh_up_58'); assert.equal(hallAt(o.a.s.x)?.id, 'sun', 'без кода дверь закрыта');
  o.m.flags.m11_947 = true; assert.equal(quest(o, 'z13')?.step, 'stairs');
  use(o, 'zh_up_58'); assert.equal(hallAt(o.a.s.x)?.id, 'apt58'); run(o, 1); assert.ok(o.m.flags.z13_in);
  use(o, 'zq_recorder', 25); assert.ok(o.m.flags.z13_heard);
  use(o, 'zq_letters'); assert.equal(o.a.inv.galina_letters, 1); assert.ok(quest(o, 'z13')?.done);
  // Директор узнаёт почерк: строка появляется только с письмами, после разговора — флаг и запись в журнале
  const d = INTERACT.find(i => i.id === 'zh_director')!; o.a.s = { ...o.a.s, x: d.x, z: d.z }; o.m.startUse(o.a, d.id); assert.ok(o.m.dlg, 'Директор не говорит');
  for (const t of ['письма Галине', 'держите слово']) { const l = DIALOGS.zh_director[o.m.dlg.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, t); o.m.choose(o.a, i); }
  o.m.endDialog(); assert.ok(o.m.flags.z13_dir); assert.ok(quest(o, 'z13')?.log?.some((l: string) => l.includes('почерк')));
  use(o, 'zh_out_58'); assert.equal(hallAt(o.a.s.x)?.id, 'sun');
});

test('Р11: прачка Люба говорит о Лиде Воронец только пока идёт Z10; у жителей разговоры без тупиков и со своим именем', () => {
  const o = PROGRESS_DIALOGS.zf_laundress.start.options!.find(q => q.ok === 'lida')!, has = (...f: string[]) => (x: string) => f.includes(x);
  assert.ok(!optionOpen(o, has()), 'до Z10 о Лиде не спрашивают');
  assert.ok(optionOpen(o, has('z10_job')), 'Лида попросила найти Костю — прачка расскажет');
  assert.ok(!optionOpen(o, has('z10_job', 'z10_home')), 'Костя дома — вопроса нет');
  for (const f of PROGRESS_FOLK) {
    const d = PROGRESS_DIALOGS[f.id]; assert.ok(d?.start, f.id);
    for (const [k, n] of Object.entries(d)) { assert.equal(n.who, f.name, `${f.id}.${k}`); assert.ok(n.end || n.options?.some(q => !q.needFlag), `${f.id}.${k} без выхода`); }
  }
});

test('Z05 «Электроипподром»: улика у Кеши, сделка с Осей, «Буран» приходит первым на пульте, Ося забирает две тысячи', () => {
  const o = room(), z = o.r.legends.zavtra;
  assert.equal(quest(o, 'z05'), undefined, 'до разговора о «Буране» задания нет');
  talk(o, 'zh_osya', ['Почему «Буран»']); assert.equal(quest(o, 'z05')?.step, 'why');
  talk(o, 'zf_radio', ['Ося с ипподрома']); assert.ok(o.m.flags.z05_clue); assert.equal(quest(o, 'z05')?.step, 'choose'); assert.equal(quest(o, 'z05')?.ways?.length, 3);
  o.a.inv.zavtra_chip = 0;
  talk(o, 'zh_osya', ['чужой приёмник', 'И что ты хочешь', 'Договорились']); assert.ok(o.m.flags.z05_deal); assert.equal(o.a.inv.zavtra_chip, 100, 'сотня от Оси');
  assert.equal(quest(o, 'z05')?.step, 'bet');
  z.on(o.a, { act: 'race_bet', kind: 'buran_upset', amount: 100 }); assert.equal(o.a.inv.zavtra_chip ?? 0, 0);
  z.on(o.a, { act: 'race_start' }); run(o, 14);
  assert.ok(o.m.flags.z05_ally && o.m.flags.z05_done, '«Буран» пришёл, долг закрыт');
  assert.ok((o.a.inv.zavtra_chip ?? 0) > 500 && (o.a.inv.zavtra_chip ?? 0) < 1100, `остаток после доли Оси: ${o.a.inv.zavtra_chip}`);
  assert.equal(o.r.legends.get('race_fixed'), 'ally'); assert.ok(quest(o, 'z05')?.done);
  // следующий забег честный: пульт выкинут, «Буран» снова к восьми с небольшим
  z.on(o.a, { act: 'race_start' }); run(o, 14);
});

test('Z05: Ладыга снимает приёмник; Ирина Баргузина платит 400 жетонов, Ося уходит в цех', () => {
  const o = room(); o.m.flags.z05_heard = true; o.m.flags.z05_clue = true;
  talk(o, 'zh_ladyga', ['приёмник']); assert.ok(o.m.flags.z05_law && o.m.flags.z05_done); assert.equal(o.r.legends.get('race_fixed'), 'law');
  talk(o, 'zh_osya', ['Без пульта']);
  const b = room(); b.m.flags.z05_heard = true; b.m.flags.z05_clue = true; b.a.inv.zavtra_chip = 0;
  talk(b, 'zh_barguzina', ['Ося Каплун']); assert.ok(b.m.flags.z05_nina); assert.equal(b.a.inv.zavtra_chip, 400); assert.equal(b.r.legends.get('race_fixed'), 'nina');
  talk(b, 'zh_osya_t', ['Держись']); assert.match(quest(b, 'z05')!.goal, /цехе/);
  // осмотр «Бурана» у стойки (Ремонт 30) — тоже улика
  const c = room(); c.a.profile = { ...c.a.profile, skills: { ...c.a.profile.skills, 'Ремонт': 60 } };
  c.r.legends.zavtra.on(c.a, { act: 'race_inspect', racerId: 'buran' }); assert.ok(c.m.flags.z05_clue, 'осмотр нашёл приёмник');
});

test('Z02 «Экскурсия для бедных»: Лариса уходит из будки, пять остановок по кругу Шпиля, за вопросы — ужин в «Орбите» один раз', () => {
  const o = room(), a = o.a;
  o.m.startUse(a, 'talk_zp_guide1'); assert.equal(o.m.dlg, null, 'до экскурсии на остановке никого');
  assert.equal(quest(o, 'z02'), undefined);
  talk(o, 'zp_guide', ['полную экскурсию', 'Пойдём']); assert.ok(o.m.flags.z02_out && o.m.flags.z02_at1);
  const g1 = INTERACT.find(i => i.id === 'talk_zp_guide1')!; assert.equal(quest(o, 'z02')?.step, 'stop1'); assert.deepEqual(quest(o, 'z02')?.at[0], [g1.x, g1.z], 'метка — там, где она ждёт');
  o.m.startUse(a, 'talk_zp_guide'); assert.equal(o.m.dlg, null, 'в будке её нет, она ведёт экскурсию');
  const asks = ['монеты нельзя', '«Комета»', 'образцовые', 'сколько уже', 'ни разу'];
  for (let n = 1; n <= 5; n++) {
    talk(o, `zp_guide${n}`, n === 2 ? [n < 5 ? 'Идёмте дальше' : 'Спасибо'] : [asks[n - 1], n < 5 ? 'Идёмте дальше' : 'Спасибо']);
    if (n < 5) { assert.ok(o.m.flags[`z02_at${n + 1}`] && !o.m.flags[`z02_at${n}`], `остановка ${n + 1}`); assert.equal(quest(o, 'z02')?.step, `stop${n + 1}`); }
  }
  assert.ok(o.m.flags.z02_done && o.m.flags.z02_dinner, 'четыре вопроса — ужин'); assert.ok(!o.m.flags.z02_out, 'Лариса вернулась в будку');
  assert.ok(!Z02_STOPS.some((_, i) => o.m.flags[`z02_at${i + 1}`])); assert.equal(a.inv.zavtra_guidebook, 1); assert.ok(quest(o, 'z02')?.done);
  assert.ok(!DIALOGS.zp_guide.start.options!.some(q => q.text.includes('полную') && optionOpen(q, k => !!o.m.flags[k])), 'второй раз не зовёт');
  // «Орбита»: первый ужин за её счёт и лечит, дальше — сорок жетонов, без жетонов — отказ
  a.inv.zavtra_chip = 40; a.hp = 10; use(o, 'zh_drink_orbita', 1); assert.equal(hallAt(a.s.x)?.id, 'orbita');
  assert.equal(a.hp, a.maxHp); assert.equal(a.inv.zavtra_chip, 40, 'бесплатно'); assert.ok(o.m.flags.z02_ate);
  a.hp = 10; use(o, 'zh_drink_orbita', 1); assert.ok(!a.inv.zavtra_chip, 'второй ужин за жетоны'); assert.ok(a.hp > 10);
  a.hp = 10; use(o, 'zh_drink_orbita', 1); assert.equal(a.hp, 10, 'без жетонов не кормят');
});

test('Z02: бросили на полпути — Лариса в будке, можно начать сначала; без вопросов ужина нет; остановки не на пути толпы', () => {
  const o = room();
  talk(o, 'zp_guide', ['полную экскурсию', 'Пойдём']); talk(o, 'zp_guide1', ['Идёмте дальше']); talk(o, 'zp_guide2', ['другой раз']);
  assert.ok(!o.m.flags.z02_out && !o.m.flags.z02_at2 && !o.m.flags.z02_at3); assert.equal(quest(o, 'z02'), undefined);
  talk(o, 'zp_guide', ['полную экскурсию', 'Пойдём']); assert.ok(o.m.flags.z02_at1, 'сначала, с фонтана');
  for (let n = 1; n <= 5; n++) talk(o, `zp_guide${n}`, [n < 5 ? 'Идёмте дальше' : 'Спасибо']);
  assert.ok(o.m.flags.z02_done && !o.m.flags.z02_dinner);
  const seg = (p: number[], a: number[], b: number[]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz); };
  for (const [place, at] of Z02_STOPS) for (const L of CROWD_LOOPS) L.pts.forEach((p, i) => assert.ok(seg(at, p, L.pts[(i + 1) % L.pts.length]) > 2, `Лариса ${place} стоит на пути толпы`));
});

test('Z03 «Книга Баргузиных»: Глаша рассказывает, Книга из шкафа в доме № 7, Глаша жжёт её в костре; без рассказа шкаф закрыт', () => {
  const o = room();
  use(o, 'zq_ledger'); assert.ok(!o.m.flags.z03_book, 'без Глашиной истории Книгу не берут'); assert.equal(quest(o, 'z03'), undefined);
  talk(o, 'zf_glasha', ['расстроены']); assert.ok(o.m.flags.z03_heard); assert.equal(quest(o, 'z03')?.step, 'book'); assert.equal(quest(o, 'z03')?.at?.length, 2);
  use(o, 'zq_ledger'); assert.ok(o.m.flags.z03_book); assert.equal(o.a.inv.barguzin_ledger, 1); assert.equal(quest(o, 'z03')?.step, 'choose'); assert.equal(quest(o, 'z03')?.ways?.length, 3);
  const xp = o.a.xp ?? 0;
  talk(o, 'zf_glasha', ['Бросьте её в огонь']); assert.ok(o.m.flags.z03_burn && o.m.flags.z03_done); assert.ok(!o.a.inv.barguzin_ledger, 'Книга сгорела');
  assert.equal(o.r.legends.get('z03_outcome'), 'burned'); assert.ok(quest(o, 'z03')?.done); assert.ok((o.a.xp ?? 0) > xp);
  const opts = (f: any) => DIALOGS.zf_glasha.start.options!.filter(q => optionOpen(q, k => !!f[k])).map(q => q.text);
  assert.ok(opts(o.m.flags).includes('Как вы теперь?') && !opts(o.m.flags).some(t => t.includes('расстроены')), 'после развязки — другой вопрос');
});

test('Z03: заплатить Илье за Глашу (без двухсот — отказ), продать ему Книгу, отдать Директору', () => {
  const a = room(); talk(a, 'zf_glasha', ['расстроены']); a.a.inv.caps = 150;
  talk(a, 'zf_ilya', ['Глаша вам должна', 'двести крышек']); assert.ok(!a.m.flags.z03_done, 'за сто пятьдесят не вычёркивает');
  a.a.inv.caps = 200; talk(a, 'zf_ilya', ['Глаша вам должна', 'двести крышек']); assert.ok(a.m.flags.z03_paid && a.m.flags.z03_done); assert.ok(!a.a.inv.caps); assert.equal(a.r.legends.get('z03_outcome'), 'paid');
  const b = room(); talk(b, 'zf_glasha', ['расстроены']); use(b, 'zq_ledger'); const chips = b.a.inv.zavtra_chip ?? 0;
  talk(b, 'zf_ilya', ['Книга должников у нас', 'Давай триста']); assert.ok(b.m.flags.z03_sold); assert.equal(b.a.inv.zavtra_chip, chips + 300); assert.ok(!b.a.inv.barguzin_ledger);
  talk(b, 'zf_glasha', ['Как вы теперь']); assert.equal(b.r.legends.get('z03_outcome'), 'sold');
  const c = room(); talk(c, 'zf_glasha', ['расстроены']); use(c, 'zq_ledger');
  talk(c, 'zh_director', ['Книга должников']); assert.ok(c.m.flags.z03_law && c.m.flags.z03_done); assert.equal(c.a.inv.zavtra_chip, 300); assert.ok(!c.a.inv.barguzin_ledger);
  assert.match(quest(c, 'z03')!.goal, /Директор/);
  talk(c, 'zf_ilya', ['Не нужны']); assert.ok(!DIALOGS.zf_ilya.start.options!.some(q => optionOpen(q, k => !!c.m.flags[k]) && q.text.includes('Книга')), 'после развязки про Книгу не спросить');
});

const sekach = (o: ReturnType<typeof room>, win: boolean) => {
  const z = o.r.legends.zavtra as any; o.a.inv.zavtra_chip = (o.a.inv.zavtra_chip ?? 0) + 100;
  z.on(o.a, { act: 'sekach_start', npcId: 'scarlett', ante: 25 }); const st = z.sekachTables.get(o.a.id); assert.ok(st, 'стол не начался');
  const hi = ['A', 'A', 'A'].map((rank, i) => ({ rank, suit: st.playerHand[i].suit })), lo = ['6', '7', '9'].map((rank, i) => ({ rank, suit: ['♠', '♥', '♦'][i] }));
  st.playerHand = win ? hi : lo; st.npcHand = win ? lo : hi;
  for (let i = 0; i < 12 && st.phase !== 'done'; i++) z.on(o.a, { act: 'sekach_act', kind: st.phase === 'swap' ? 'swap' : 'call', cardIndex: null });
  assert.equal(st.phase, 'done'); return st;
};

test('Z04 «Секач по-крупному»: афиша у Эдуарда, Вета про перстень, тоник Ладыги, запись за 500 жетонов, финал у Скарлетт; простая победа — только для M11', () => {
  const o = room();
  const st0 = sekach(o, true); assert.ok(!st0.tournament); assert.ok(!o.r.legends.get('card_champion'), 'без записи это не турнир'); assert.ok(o.r.legends.get('scarlett_beaten'));
  talk(o, 'zh_maitre', ['афиша']); assert.ok(o.m.flags.z04_heard); assert.equal(quest(o, 'z04')?.step, 'seat');
  talk(o, 'zh_veta', ['Как играет Скарлетт']); assert.ok(o.m.flags.z04_tell);
  o.a.inv.caps = 150; talk(o, 'zh_ladyga', ['средство от лица', 'Беру']); assert.equal(o.a.inv.stone_face_tonic, 1); assert.ok(!o.a.inv.caps);
  o.a.inv.zavtra_chip = 300; talk(o, 'zh_scarlett', ['пятое кресло', 'пятьсот']); assert.ok(!o.m.flags.z04_seat, 'за триста не записывает'); assert.equal(o.a.inv.zavtra_chip, 300);
  o.a.inv.zavtra_chip = 500; talk(o, 'zh_scarlett', ['пятое кресло', 'пятьсот']); assert.ok(o.m.flags.z04_seat); assert.ok(!o.a.inv.zavtra_chip); assert.equal(quest(o, 'z04')?.step, 'final');
  const lost = sekach(o, false); assert.ok(lost.tournament); assert.equal(lost.playerStack + lost.currentBet > 1000, true, 'фишки турнирные');
  assert.ok(!o.m.flags.z04_seat && !o.m.flags.z04_done, 'проиграли — кресло свободно');
  o.a.inv.zavtra_chip = 500; talk(o, 'zh_scarlett', ['пятое кресло', 'пятьсот']); const st = sekach(o, true); assert.ok(st.tournament);
  assert.ok(o.m.flags.z04_done && o.m.flags.z04_win); assert.equal(o.r.legends.get('card_champion'), true); assert.ok(quest(o, 'z04')?.done);
  assert.ok(!DIALOGS.zh_scarlett.start.options!.some(q => optionOpen(q, k => !!o.m.flags[k]) && q.text.includes('кресло')), 'после финала записи нет');
});

test('Z04: за Баргузиных взнос не берут, кресло уходит семье; после костра Илья не зовёт', () => {
  const o = room(); talk(o, 'zh_maitre', ['афиша']);
  talk(o, 'zf_ilya', ['Турнир арендаторов', 'Договорились']); assert.ok(o.m.flags.z04_ilya);
  o.a.inv.zavtra_chip = 0; talk(o, 'zh_scarlett', ['пятое кресло', 'за Баргузиных']); assert.ok(o.m.flags.z04_seat, 'взнос платят Баргузины');
  sekach(o, true); assert.ok(o.m.flags.z04_family); assert.equal(o.r.legends.get('card_champion'), 'family');
  const b = room(); talk(b, 'zh_maitre', ['афиша']); b.m.flags.z03_burn = true;
  assert.ok(!DIALOGS.zf_ilya.start.options!.some(q => optionOpen(q, k => !!b.m.flags[k]) && q.text.includes('Турнир')));
});

test('Z06 «Железный ринг»: шасси у Ладыги, рука и карта за Аркой, без «Акробата» «Молот» сильнее, Гвоздь останавливает бой, победа даёт Кубок', () => {
  const o = room();
  assert.equal(INTERACT.find(i => i.id === 'zq_ring')?.needs, 'z06_built', 'ринг только для собранного робота');
  talk(o, 'zh_ladyga', ['Кубок Ладыги', 'Берём']); assert.ok(o.m.flags.z06_heard && o.m.flags.z06_chassis); assert.equal(o.a.inv.ring_chassis, 1); assert.equal(quest(o, 'z06')?.step, 'parts');
  talk(o, 'zh_ladyga', ['Соберите робота']); assert.ok(!o.m.flags.z06_built, 'без руки не собирает'); assert.equal(o.a.inv.ring_chassis ?? 0, 0, 'шасси уже на верстаке');
  o.a.inv.caps = 30; talk(o, 'zf_mechanic', ['рука для бойцового', 'Давай пилу']); assert.ok(!o.a.inv.ring_saw, 'за тридцать не продаёт');
  o.a.inv.caps = 60; talk(o, 'zf_mechanic', ['рука для бойцового', 'Давай пилу']); assert.equal(o.a.inv.ring_saw, 1); assert.ok(!o.a.inv.caps);
  talk(o, 'zh_ladyga', ['Соберите робота']); assert.ok(o.m.flags.z06_built && o.m.flags.z06_rsaw && !o.m.flags.z06_strong); assert.ok(!o.a.inv.ring_saw);
  assert.equal(quest(o, 'z06')?.step, 'ring');
  use(o, 'zq_ring'); assert.ok(o.m.flags.z06_call && !o.m.flags.z06_done, 'сначала Гвоздь'); assert.equal(quest(o, 'z06')?.step, 'gvozd');
  talk(o, 'zf_gvozd', ['Ты звал', 'побеждать']); assert.ok(o.m.flags.z06_asked && !o.m.flags.z06_throw); assert.equal(quest(o, 'z06')?.ways?.length, 2);
  use(o, 'zq_ring', 25); assert.ok(o.m.flags.z06_lost && !o.m.flags.z06_done, 'пила со своей картой проигрывает');
  o.a.inv.caps = 40; talk(o, 'zf_junk', ['Перфокарты', 'Акробата']); assert.equal(o.a.inv.ring_card, 1);
  talk(o, 'zh_ladyga', ['Соберите робота']); assert.ok(o.m.flags.z06_rcard && o.m.flags.z06_strong); assert.ok(!o.a.inv.ring_card);
  const chips = o.a.inv.zavtra_chip ?? 0;
  use(o, 'zq_ring', 3); assert.equal(o.r.legends.get('ring_fight'), 'win'); assert.ok(!o.m.flags.z06_done && (o.a.inv.zavtra_chip ?? 0) === chips, 'кубок — после боя, не до');
  run(o, 22); assert.ok(!o.r.legends.get('ring_fight')); assert.ok(o.m.flags.z06_win && o.m.flags.z06_done); assert.equal(o.r.legends.get('ring_robot_built'), true);
  assert.equal(o.a.inv.zavtra_chip, chips + 900); assert.ok(quest(o, 'z06')?.done);
  assert.ok(!DIALOGS.zh_ladyga.start.options!.some(q => optionOpen(q, k => !!o.m.flags[k]) && q.text.includes('робота')), 'после Кубка собирать нечего');
});

test('Z06: сговор с Гвоздём — «Метёлка» ложится, Котлован с деньгами и злее; передумали — бой честный', () => {
  const build = () => { const o = room(); talk(o, 'zh_ladyga', ['Кубок Ладыги', 'Берём']); o.a.inv.caps = 40; talk(o, 'zf_tires', ['тяжёлое для робота', 'Беру']); talk(o, 'zh_ladyga', ['Соберите робота']); assert.ok(o.m.flags.z06_rhammer && !o.m.flags.z06_strong, 'кувалда без карты — 68'); use(o, 'zq_ring'); return o; };
  const o = build(), z = o.r.legends.zavtra as any, anger = z.crowd.anger;
  talk(o, 'zf_gvozd', ['Ты звал', 'Ляжем']); assert.ok(o.m.flags.z06_throw); assert.match(quest(o, 'z06')!.goal, /третьем раунде/);
  use(o, 'zq_ring', 25); assert.ok(o.m.flags.z06_thrown && o.m.flags.z06_done && !o.m.flags.z06_win); assert.equal(o.r.legends.get('ring_robot_built'), 'thrown');
  assert.equal(z.crowd.anger, Math.min(100, anger + 15)); assert.equal(o.a.inv.caps, 150);
  const b = build(); talk(b, 'zf_gvozd', ['Ты звал', 'Ляжем']); talk(b, 'zf_gvozd', ['передумали']); assert.ok(!b.m.flags.z06_throw && b.m.flags.z06_asked);
  use(b, 'zq_ring', 25); assert.ok(b.m.flags.z06_lost && !b.m.flags.z06_thrown && !b.m.flags.z06_done);
});

test('Z07 «Карнавальная ночь»: Эраст зовёт в аферу, четыре сцены с Прядко, звонок «Бравиной» по телефону, договор труппы', () => {
  const o = room();
  assert.equal(quest(o, 'z07'), undefined);
  talk(o, 'zh_erast', ['на диване', 'в деле']); assert.ok(o.m.flags.z07_heard && o.m.flags.z07_join); assert.equal(quest(o, 'z07')?.step, 's1');
  assert.equal(INTERACT.find(i => i.id === 'zq_phone')?.needs, 'z07_s2', 'телефон — после «Ставки»');
  talk(o, 'zh_pryadko', ['Мы с юга', 'Неважно откуда']); assert.ok(o.m.flags.z07_s1 && o.m.flags.z07_s1x && !o.m.flags.z07_sus);
  talk(o, 'zh_erast', ['Первая сцена', 'Ставим']); assert.ok(o.m.flags.z07_s2, 'сцена сыграна, удачно или нет');
  use(o, 'zq_phone', 12); assert.ok(o.m.flags.z07_s3); assert.equal(quest(o, 'z07')?.step, 's4');
  const chips = o.a.inv.zavtra_chip ?? 0;
  if (o.m.flags.z07_sus) { talk(o, 'zh_pryadko', ['Подпишите договор.']); assert.ok(o.m.flags.z07_blown && o.m.flags.z07_gone); assert.equal(o.r.legends.get('con_attache'), 'blown'); return; }
  talk(o, 'zh_pryadko', ['культурном обмене', 'договор труппы']); assert.ok(o.m.flags.z07_done);
  assert.equal(o.r.legends.get('con_attache'), 'done'); assert.equal(o.a.inv.zavtra_chip, chips + 750); assert.ok(quest(o, 'z07')?.done);
  assert.ok(!DIALOGS.zh_pryadko.start.options!.some(q => optionOpen(q, k => !!o.m.flags[k]) && /Подпишите/.test(q.text)), 'после подписи договора не предлагают');
});

test('Z07: подменить бланк, предупредить атташе, дать радиограмму Бравиной; два провала — атташе не подпишет', () => {
  const play = () => { const o = room(); talk(o, 'zh_erast', ['на диване', 'в деле']); use(o, 'zq_scripts'); assert.equal(o.a.inv.troupe_script, 1); return o; };
  const a = play(); talk(a, 'zh_pryadko', ['Вас обыграли нарочно']); assert.ok(a.m.flags.z07_foiled); assert.equal(a.r.legends.get('con_attache'), 'foiled'); assert.ok(!a.a.inv.troupe_script, 'тетрадь у атташе');
  const b = play(); b.m.flags.z07_s1 = b.m.flags.z07_s2 = true; use(b, 'zq_phone', 12);
  talk(b, 'zh_pryadko', ['культурном обмене', 'подложить свой бланк']); assert.ok(b.m.flags.z07_outplayed); assert.equal(b.r.legends.get('con_attache'), 'outplayed'); assert.equal(b.a.inv.zavtra_chip, 1000);
  const c = room(); talk(c, 'zh_erast', ['на диване', 'Не наше']); assert.ok(c.m.flags.z07_heard && !c.m.flags.z07_join); assert.equal(quest(c, 'z07')?.step, 'choose');
  c.a.inv.caps = 20; talk(c, 'zf_radio', ['радиограмму', 'Игру подстроили']); assert.ok(c.m.flags.z07_reported && c.m.flags.z07_gone); assert.ok(!c.a.inv.caps);
  assert.equal(c.r.legends.get('con_attache'), 'reported'); assert.equal(HALL_DWELLERS.find(h => h.id === 'zh_pryadko')?.gone, 'z07_gone', 'атташе уезжает');
  const d = room(); talk(d, 'zh_erast', ['на диване', 'в деле']); talk(d, 'zh_pryadko', ['Мы с юга', 'Неважно откуда']);
  d.m.plateau.quests.dialogEnd('z07_s2x', d.a); assert.ok(d.m.flags.z07_s2 && d.m.flags.z07_sus, 'два провала');
  use(d, 'zq_phone', 12); talk(d, 'zh_pryadko', ['Подпишите договор.']); assert.ok(d.m.flags.z07_blown); assert.equal(d.r.legends.get('con_attache'), 'blown');
});

test('Z08 «Оружейная палата»: шесть ящиков от Ладыги, три покупателя на караванном дворе, каждый «только нам»; молчать — доход, без ящиков не принимают', () => {
  const o = room();
  talk(o, 'zf_buy_wheel', ['Ухожу']); assert.equal(quest(o, 'z08'), undefined);
  talk(o, 'zh_ladyga', ['ящики у вас под верстаком', 'Берёмся']); assert.ok(o.m.flags.z08_heard && o.m.flags.z08_job); assert.equal(o.a.inv.arms_crate, 6); assert.equal(quest(o, 'z08')?.step, 'deliver');
  const chips = o.a.inv.zavtra_chip ?? 0;
  talk(o, 'zf_buy_wheel', ['Два ящика']); talk(o, 'zf_buy_union', ['Два ящика']); assert.equal(o.a.inv.arms_crate, 2); assert.equal(o.a.inv.zavtra_chip, chips + 200);
  o.a.inv.arms_crate = 0; talk(o, 'zf_buy_order', ['Два ящика']); assert.ok(!o.m.flags.z08_order, 'без ящиков не принимают');
  o.a.inv.arms_crate = 2; talk(o, 'zf_buy_order', ['Два ящика']); assert.ok(o.m.flags.z08_order && o.m.flags.z08_all); assert.equal(quest(o, 'z08')?.step, 'choose');
  talk(o, 'zh_ladyga', ['следующий обоз']); assert.ok(o.m.flags.z08_done); assert.equal(o.r.legends.get('arms_side'), 'everyone'); assert.ok(quest(o, 'z08')?.done);
});

test('Z08: книга заказов — отдать всё Союзу, сдать Директору, перековать Артель только с Кубком или креслом', () => {
  const book = () => { const o = room(); talk(o, 'zh_ladyga', ['ящики у вас под верстаком', 'Не наше']); assert.ok(o.m.flags.z08_heard && !o.m.flags.z08_job); use(o, 'zq_orders'); assert.equal(o.a.inv.ladyga_orders, 1); return o; };
  const a = book(); talk(a, 'zf_buy_union', ['всем троим']); assert.equal(a.r.legends.get('arms_side'), 'union'); assert.ok(!a.a.inv.ladyga_orders);
  const b = book(); talk(b, 'zh_director', ['Книга заказов Ладыги']); assert.equal(b.r.legends.get('arms_side'), 'nobody'); assert.equal(b.r.legends.get('armory_closed'), true);
  const c = book(); talk(c, 'zh_ladyga', ['Переводите Артель']); assert.ok(!c.m.flags.z08_done, 'без повода не перековать');
  c.m.flags.z06_win = true; talk(c, 'zh_ladyga', ['Переводите Артель']); assert.ok(c.m.flags.z08_done); assert.equal(c.r.legends.get('artel_plow'), true); assert.equal(c.r.legends.get('arms_side'), 'nobody');
});

test('Z09 «Сто первый»: Ада и Гвоздь рассказывают про голод; Сеня видел мешки у Баргузиных, Илья отдаёт муку', () => {
  const o = room(), z = o.r.legends.zavtra as any;
  assert.equal(quest(o, 'z09'), undefined);
  talk(o, 'zf_ada', ['Что случилось с хлебом', 'Понятно']); assert.ok(o.m.flags.z09_heard); assert.equal(quest(o, 'z09')?.step, 'choose'); assert.equal(quest(o, 'z09')?.ways?.length, 4);
  talk(o, 'zf_water', ['ограбил караван']); assert.ok(o.m.flags.z09_clue);
  o.a.profile = { ...o.a.profile, up: { ...(o.a.profile.up ?? {}), 'Красноречие': 100 } };
  talk(o, 'zf_ilya', ['караванным хлебом', 'Голодный должник']);
  assert.ok(o.m.flags.z09_done); assert.equal(o.r.legends.get('slum_uprising'), 'fed'); assert.equal(z.crowd.outcome, 'fed'); assert.ok(quest(o, 'z09')?.done);
});

test('Z09: повести с Гвоздём, Ада и Устав, Книга Баргузиных про мать Гвоздя', () => {
  const a = room();
  talk(a, 'zf_gvozd', ['Что творится в Котловане', 'Мы с вами']); assert.ok(a.m.flags.z09_leader_gvozd); assert.equal(a.r.legends.get('slum_uprising'), 'leader_gvozd');
  const b = room(); talk(b, 'zf_ada', ['Что случилось с хлебом', 'Как остановить', 'Идём к Старшине']); assert.equal(b.r.legends.get('slum_uprising'), 'leader_ada');
  assert.ok(!DIALOGS.zf_gvozd.start.options!.some(q => optionOpen(q, k => !!b.m.flags[k]) && /на Арку/.test(q.text)), 'после развязки на Арку не зовёт');
  const c = room(); talk(c, 'zf_gvozd', ['Что творится в Котловане', 'Подумаем']);
  assert.ok(!DIALOGS.zf_gvozd.start.options!.some(q => optionOpen(q, k => !!c.m.flags[k]) && q.text.includes('мать')), 'без Книги про мать не сказать');
  c.m.flags.z03_book = true; talk(c, 'zf_gvozd', ['Твоя мать']); assert.equal(c.r.legends.get('slum_uprising'), 'calmed'); assert.ok(quest(c, 'z09')?.done);
});

test('Z11 «Ограбление „Космоса“»: Вета про бак, вход через шахту или ключ Ильи; без входа и без замка люк не открыть; тихо — с куплетом и Наукой', () => {
  const o = room();
  talk(o, 'zh_veta', ['Что в ракете', 'А вам-то что', 'последний куплет']); assert.ok(o.m.flags.z11_heard && o.m.flags.z11_song); assert.equal(quest(o, 'z11')?.step, 'in');
  use(o, 'zq_tank'); assert.ok(!o.m.flags.z11_done, 'без своего входа к люку не подойти');
  use(o, 'zq_pit', 6); assert.ok(o.m.flags.z11_pit); assert.equal(hallAt(o.a.s.x)?.id, 'cosmos', 'шахта ведёт под ракету'); assert.ok(Math.hypot(o.a.s.x - 3223.1, o.a.s.z - 1) < 0.5); assert.equal(quest(o, 'z11')?.step, 'tank');
  o.a.profile = { ...o.a.profile, up: { ...(o.a.profile.up ?? {}), 'Наука': 0 } };
  if (skillValue(o.a.profile, 'Наука') < 80) { use(o, 'zq_tank'); assert.ok(!o.m.flags.z11_done, 'кодовый замок без Науки и резака'); }
  o.a.profile = { ...o.a.profile, up: { ...(o.a.profile.up ?? {}), 'Наука': 100 } };
  const chips = o.a.inv.zavtra_chip ?? 0;
  use(o, 'zq_tank', 6); assert.ok(o.m.flags.z11_done && o.m.flags.z11_clean, 'шахта + куплет + Наука = тихо'); assert.ok(!o.r.legends.get('cosmos_alarm'), 'тихо — без сирены');
  assert.equal(o.r.legends.get('cosmos_robbed'), 'clean'); assert.equal(o.a.inv.sun1_report, 1); assert.equal(o.a.inv.cosmos_gold_chip, 3); assert.equal(o.a.inv.zavtra_chip, chips + 600); assert.ok(quest(o, 'z11')?.done);
});

test('Z11: ключ Ильи только партнёрам Баргузиных, резак Ладыги без куплета — громко', () => {
  const o = room(); talk(o, 'zh_veta', ['Что в ракете', 'Запомним']);
  assert.ok(!DIALOGS.zf_ilya.start.options!.some(q => optionOpen(q, k => !!o.m.flags[k]) && q.text.includes('боковой двери')), 'чужим ключ не дают');
  o.m.flags.z04_ilya = true; talk(o, 'zf_ilya', ['боковой двери']); assert.ok(o.m.flags.z11_key);
  o.a.inv.caps = 300; talk(o, 'zh_ladyga', ['резак', 'Берём']); assert.equal(o.a.inv.ladyga_cutter, 1);
  o.a.profile = { ...o.a.profile, up: { ...(o.a.profile.up ?? {}), 'Наука': -100 } };
  use(o, 'zq_tank', 6); assert.ok(o.m.flags.z11_loud); assert.ok(o.r.legends.get('cosmos_alarm'), 'громко — воет сирена'); for (let i = 0; i < 31 * SERVER_HZ; i++) o.m.update(); assert.ok(!o.r.legends.get('cosmos_alarm'), 'через полминуты смолкла'); assert.equal(o.r.legends.get('cosmos_robbed'), 'loud'); assert.ok(!o.a.inv.ladyga_cutter, 'резак сгорел'); assert.equal(o.a.inv.cosmos_gold_chip, 1);
});

test('Z11: ключ и Наука без куплета Веты — громко, как обещает журнал', () => {
  const o = room(); talk(o, 'zh_veta', ['Что в ракете', 'Запомним']); o.m.flags.z11_key = true;
  o.a.profile = { ...o.a.profile, up: { ...(o.a.profile.up ?? {}), 'Наука': 100 } };
  use(o, 'zq_tank', 6); assert.ok(o.m.flags.z11_loud && !o.m.flags.z11_clean);
});

test('Z13: плёнка Лучинского собирается только из найденного в мире, окно Шпиля её не выдаёт', () => {
  const o = room(), z = o.r.legends.zavtra, parts = () => z.view(o.a.id).z13.fragments.length;
  o.m.flags.m11_947 = true; o.m.flags.z02_done = true; o.m.flags.z11_song = true; run(o, 1);
  assert.equal(parts(), 0, 'пока диктофон не слушали, искать нечего');
  for (const act of ['z13_climb', 'z13_fragment', 'z10_resolve']) z.on(o.a, { act, fragment: 'veta' } as never); assert.equal(parts(), 0); assert.ok(!z.view(o.a.id).z13.apt58Open);
  use(o, 'zh_up_58'); run(o, 1); assert.ok(z.view(o.a.id).z13.apt58Open);
  use(o, 'zq_recorder', 5); assert.equal(parts(), 2, 'экскурсия и куплет уже есть');
  talk(o, 'zh_erast', ['Ваш прадед']); run(o, 1); assert.equal(parts(), 3); assert.ok(!o.r.legends.get('luchinsky_tape'));
  use(o, 'zq_punch', 3); assert.equal(parts(), 4); assert.equal(o.r.legends.get('luchinsky_tape'), true); assert.equal(o.a.inv.luchinsky_tape_item, 1);
});
