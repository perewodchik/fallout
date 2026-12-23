// Финал «Прогресса» в мире: Z12 «Миллионный посетитель» и Z14 «Торжественное открытие» — все развязки, одному и вдвоём, без окон
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { COUNT_GUARD, DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, INTERACT, OPENING_DIALOGS, OPENING_DWELLERS, PLATEAU_X0, S, SERVER_HZ, Z12_EYE, optionOpen, sideQuests, type OpeningEnding } from '@db/shared';

function room(n = 1) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, fx: any[] = []; r.broadcast = (t: string, q: any) => { if (t === 'fx') fx.push(...q.fx); }; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();

  for (const id of ['A', 'B'].slice(0, n)) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const o = { r, m: r.mission, a: r.players.get('A'), b: r.players.get('B'), fx, leg: r.legends, z: r.legends.zavtra, op: r.mission.plateau.opening };
  run(o, 0.2); return o;
}
type O = ReturnType<typeof room>;
const run = (o: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const at = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
const go = (p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); at(p, it.x, it.z); return it; };
const use = (o: O, id: string, sec = 0.3, p = o.a) => { const it = go(p, id); o.m.startUse(p, id); run(o, (it.hold || 0) + sec); };
const talk = (o: O, npc: string, picks: string[], p = o.a) => {
  const it = INTERACT.find(i => i.id === `talk_${npc}`) ?? INTERACT.find(i => i.npc === npc)!; assert.ok(it, npc); at(p, it.x, it.z); o.m.startUse(p, it.id);
  const d = () => o.m.talks.get(p.id); assert.ok(d(), `не говорит ${npc}: ${o.fx.at(-1)?.text}`);
  for (const t of picks) { const l = DIALOGS[npc][d().node].options!, i = l.findIndex(q => q.text.includes(t) && optionOpen(q, o.m.knows)); assert.ok(i >= 0, `${npc}.${d().node}: ${t}`); o.m.choose(p, i); }
  o.m.cur = p.id; if (DIALOGS[npc][d().node].end) o.m.endDialog(); else o.m.dropDialog(); run(o, 0.1);
};
const quest = (o: O, id: string) => sideQuests({ flags: o.m.flags, legends: o.leg.flags }).find(q => q.id === id);
const said = (o: O, t: string) => o.fx.some(f => f.k === 'say' && f.text.includes(t));

/** Все честные способы Z12 на своих местах */
function gather(o: O, lie = false) {
  talk(o, 'zo_emma', ['Кто ждёт']); assert.equal(quest(o, 'z12')?.step, 'count');
  talk(o, 'zf_news', ['объявление', lie ? 'тысяча жетонов' : 'Карусель работает']); talk(o, 'zf_radio', ['Пустите в эфир']); assert.ok(o.m.flags.z12_ad);
  talk(o, 'zo_south1', ['Идёмте']); o.a.inv.caps = 500; talk(o, 'zo_south2', ['шестьдесят крышек']); assert.equal(o.a.inv.caps, 440); talk(o, 'zo_south3', ['экспонаты']); assert.ok(o.m.flags.z12_south);
  talk(o, 'zp_menyala', ['Что за люди']); talk(o, 'zp_sber', ['групповой билет', 'двести крышек']); assert.equal(o.a.inv.group_list, 1); talk(o, 'zp_menyala', ['ведомость']); assert.ok(o.m.flags.z12_gora); assert.ok(!o.a.inv.group_list);
}
function last(o: O) { gather(o); o.m.flags.z09_done = true; talk(o, 'zo_emma', ['Сто первый']); use(o, 'zo_gate'); assert.ok(o.m.flags.z12_slum); run(o, 0.2); assert.ok(o.m.flags.z12_last, `до миллиона: ${o.z.visitors}`); }

test('Z12: четыре дела на своих местах доводят счётчик до 999 999, последний шаг — поступок; команды окна не работают', () => {
  const o = room(); for (const act of ['z12_boost', 'z14_open', 'z14_council', 'z14_fix_sun1', 'z13_core947', 'spire_floor', 'guide_next']) assert.equal(o.z.on(o.a, { act, kind: 'caravan_union', ending: 'director' }), false, act);
  assert.equal(o.z.visitors, 981406); last(o); assert.equal(o.z.visitors, 999999); assert.equal(quest(o, 'z12')?.step, 'last'); assert.ok(!o.leg.get('z14_ready'), 'сам собой миллион не щёлкает');
  o.z.addVisitors(5000); assert.equal(o.z.visitors, 999999);
});

for (const [who, pick, flag] of [['zo_evl', 'Проходите', 'z12_evl'], ['zo_nyusya', 'Скажи', 'z12_nyusya'], ['zo_fort', 'Платите', 'z12_fort']] as const) test(`Z12: миллионный — ${flag}`, () => {
  const o = room(2); last(o); const xp = o.b.xp, chips = o.b.inv.zavtra_chip ?? 0; talk(o, who, [pick]);
  assert.ok(o.m.flags.z12_done && o.m.flags[flag]); assert.equal(o.z.visitors, 1000000); assert.ok(o.leg.get('z14_ready')); assert.ok(o.b.xp >= xp + 1500, 'опыт — обоим');
  assert.equal((o.b.inv.zavtra_chip ?? 0) - chips, flag === 'z12_fort' ? 300 : 0); assert.ok(quest(o, 'z12')?.done); assert.equal(quest(o, 'z14')?.step, 'nonna');
  const later = OPENING_DWELLERS.find(d => d.show === flag); assert.ok(later, 'виден в городе потом');
});
test('Z12: миллионными проходят сами через турникет — пропуска обоим', () => {
  const o = room(2); last(o); o.a.inv.zavtra_ticket = 1; o.r.worldTime = 720; use(o, 'zp_turn_in', 0.5); assert.ok(o.m.flags.z12_self); assert.equal(o.a.inv.zavtra_vip_pass, 1); assert.equal(o.b.inv.zavtra_vip_pass, 1);
});
test('Z12: провод перерезан — миллиона нет, но Директора можно уговорить открыть Выставку', () => {
  const o = room(); last(o); use(o, 'zo_wire'); assert.ok(o.m.flags.z12_broken && o.m.flags.z12_done); assert.equal(o.z.visitors, 999999); assert.ok(!o.leg.get('z14_ready'));
  const xp = o.a.xp; talk(o, 'zh_director', ['Счётчик сломан']); assert.ok(o.leg.get('z14_ready')); assert.ok(o.a.xp >= xp + 1500);
});
test('Z12: ложное объявление даёт больше людей, но Тоня теряет место', () => {
  const o = room(); gather(o, true); assert.ok(o.m.flags.z12_fooled); assert.equal(OPENING_DWELLERS.find(d => d.id === 'zo_tonya2')?.show, 'z12_fooled'); assert.ok(o.z.visitors > 981406 + 15000);
});
test('Z12: шкаф датчика — пока постовой отвернулся; пойман — штраф, откат и печать до утра; напарник отвлекает', () => {
  const T = Z12_EYE.look + Z12_EYE.away, o = room(); talk(o, 'zo_emma', ['Кто ждёт']); go(o.a, 'zo_spin');
  while (o.m.t % T > 0.5) run(o, 0.2); run(o, 1); assert.ok(o.m.flags.z12_eye, 'смотрит');
  while (o.m.flags.z12_eye) run(o, 0.2); let v = o.z.visitors; use(o, 'zo_spin'); assert.equal(o.z.visitors, v + 1500);
  while (!o.m.flags.z12_eye) run(o, 0.2); o.a.inv.caps = 80; v = o.z.visitors; use(o, 'zo_spin', 0); assert.equal(o.z.visitors, v - 2000); assert.equal(o.a.inv.caps, 30);
  while (o.m.flags.z12_eye) run(o, 0.2); use(o, 'zo_spin'); assert.equal(o.z.visitors, v - 2000, 'опечатан');
  const d = room(2); talk(d, 'zo_emma', ['Кто ждёт']); at(d.b, PLATEAU_X0 + COUNT_GUARD[0], COUNT_GUARD[1] + 1.8); go(d.a, 'zo_spin'); run(d, 1); v = d.z.visitors;
  for (let i = 0; i < 6; i++) use(d, 'zo_spin'); assert.equal(d.z.visitors, v + 9000, 'напарник держит постового все шесть раз'); use(d, 'zo_spin'); assert.equal(d.z.visitors, v + 9000, 'на сегодня хватит');
});

// ——— Z14 ———
interface Prep { crew?: boolean; veta?: boolean; guests?: boolean; sun?: boolean }
function ready(n: number, q: Prep = {}) {
  const o = room(n); Object.assign(o.m.flags, { z12_heard: true, z12_done: true }); o.leg.set('z14_ready', true); o.a.inv.caps = 1000;
  assert.equal(quest(o, 'z14')?.step, 'nonna'); talk(o, 'zo_nonna', ['Что нужно']); assert.equal(quest(o, 'z14')?.step, 'prep');
  if (q.crew) { o.m.flags.z10_home = o.m.flags.z10_rule = o.m.flags.z10_job = o.m.flags.z10_paid = true; talk(o, 'zh_kostya', ['Нужен свет']); }
  else { talk(o, 'zf_lamps', ['два прожектора', 'Беру']); use(o, 'zo_lamp1'); assert.ok(!o.m.flags.z14_light); use(o, 'zo_lamp2'); }
  assert.ok(o.m.flags.z14_light); assert.ok(!o.m.flags.z14_start_ok);
  if (q.veta) { o.m.flags.z11_song = true; talk(o, 'zh_veta', ['Спойте «Утро»', 'последний куплет']); } else talk(o, 'zf_accordion', ['Выкупим', 'Так и пойте']);
  assert.ok(o.m.flags.z14_start_ok);
  if (q.guests) { o.m.flags.z09_fed = true; talk(o, 'zf_ada', ['Приведите Сто первый', 'Хлеб мы уже']); assert.ok(o.m.flags.z14_g101); }
  if (q.sun) repair(o); return o;
}
function repair(o: O) {
  o.leg.set('z12_sun1_warned', true); if (!o.m.flags.z14_scheme) talk(o, 'zo_tech', ['что вы слышали', 'Где взять']);
  use(o, 'zo_valve1'); assert.ok(!o.leg.get('z14_rounds')); const caps = o.a.inv.caps; talk(o, 'zh_ladyga', ['кольцо', 'триста']); assert.equal(o.a.inv.caps, caps - 300);
  for (let i = 0; i < 3; i++) { use(o, 'zo_valve1', 0); use(o, 'zo_valve2', 0.2, o.b ?? o.a); }
  assert.ok(o.m.flags.z14_sun, 'три оборота'); assert.ok(o.leg.get('sun1_fixed'));
}
/** До ножниц: ждём, на помехах делаем своё */
function toCut(o: O, act = true) {
  go(o.a, 'zo_scissors'); talk(o, 'zo_nonna', ['Начинайте']); assert.ok(o.op.on);
  for (let i = 0; i < 260 && !o.m.flags.z14_cut; i++) { run(o, 0.5); if (act && o.m.flags.z14_storm) use(o, 'zo_between'); if (act && o.m.flags.z14_flicker) use(o, 'zo_breaker'); }
  assert.ok(o.m.flags.z14_cut, 'дошли до ленточки');
}
const done = (o: O, e: OpeningEnding) => { assert.equal(o.leg.get('opening_outcome'), e); assert.ok(o.m.flags[`z14_${e}`] && o.m.flags.z14_done); for (const p of o.r.players.values()) assert.equal(p.inv.opening_scissors, 1, 'ножницы на память — каждому'); run(o, 80); assert.ok(!o.m.flags.z14_guests, 'гости разошлись'); assert.ok(DIALOGS.zf_glasha.start.options!.some(q => q.needFlag === `z14_${e}`)); };

for (const n of [1, 2]) {
  test(`Z14 (${n}): Директор — ленточка; с починенным реактором аварии нет`, () => {
    const o = ready(n, { sun: true, guests: true, veta: true }); toCut(o); use(o, 'zo_scissors'); assert.equal(quest(o, 'z14')?.step, 'cut'); use(o, 'zo_ribbon', n === 1 ? 3 : 0.2);
    if (n === 2) { assert.ok(!o.m.flags.z14_done, 'ждём напарника'); use(o, 'zo_ribbon', 0.3, o.b); assert.ok(o.m.flags.z14_both, 'резали вдвоём'); }
    done(o, 'director'); assert.ok(quest(o, 'z14')?.done); assert.ok(said(o, 'две тысячи семьдесят седьмого'));
  });
  test(`Z14 (${n}): воля Лучинского — плёнка на пульте, турникеты подняты`, () => {
    const o = ready(n); toCut(o); use(o, 'zo_tape', 8); assert.ok(!o.m.flags.z14_done, 'без плёнки нельзя'); o.leg.set('luchinsky_tape', true); use(o, 'zo_tape', 8); done(o, 'free');
    delete o.a.inv.zavtra_ticket; o.r.worldTime = 60; use(o, 'zp_turn_in', 3); assert.ok(o.a.s.z < 109, 'ночью и без билета — пустили');
  });
  test(`Z14 (${n}): Союз и Скарлетт — ножницы из рук в руки`, () => {
    const u = room(1); void u; const o = ready(n); o.leg.set('con_attache', 'foiled'); toCut(o); assert.ok(o.m.flags.z14_guest_union); use(o, 'zo_scissors'); talk(o, 'zo_union', ['Отдать']); run(o, 8); done(o, 'union');
    const c = o.a.inv.zavtra_chip = 50; o.z.on(o.a, { act: 'dice_play', casino: 'aurora', kind: 'over7', amount: 10 }); assert.equal(o.a.inv.zavtra_chip, c, 'столы опечатаны');
    const s = ready(n); toCut(s); use(s, 'zo_scissors'); talk(s, 'zo_scar', ['Отдать']); run(s, 8); done(s, 'families'); s.a.inv = { caps: 150 }; s.r.mission.plateau.kassa(s.a, INTERACT.find(i => i.id === 'zp_kassa')); assert.ok(!s.a.inv.zavtra_ticket, 'билет теперь двести');
  });
  test(`Z14 (${n}): Сто первый режет сам; штурм на площади останавливают собой`, () => {
    const o = ready(n); toCut(o); assert.ok(o.m.flags.z14_guest_101, 'встали между — Сто первый остался'); use(o, 'zo_scissors'); talk(o, 'zo_ada', ['Отдать']); run(o, 8); done(o, 'revolution');
  });
  test(`Z14 (${n}): ядро «9:47» из сейфа гасит Директора`, () => {
    const o = ready(n); toCut(o); use(o, 'zo_plug', 8); assert.ok(!o.m.flags.z14_done, 'без ядра нельзя'); o.m.flags.z13_heard = true; assert.ok(o.op.on);
    const c = room(n); c.m.flags.z13_heard = true; use(c, 'zo_core'); assert.equal(c.a.inv.core_947, 1); use(c, 'zo_core'); assert.equal(c.a.inv.core_947, 1, 'одно');
    o.a.inv.core_947 = 1; use(o, 'zo_plug', 8); done(o, 'blackout'); assert.ok(!o.a.inv.core_947);
  });
}
test('Z14: на помехах ничего не сделали — Сто первый вытолкали, свет сел, ленточку режет Нонна; реактор грозит аварией, вентили ещё спасают', () => {
  const o = ready(1); toCut(o, false); assert.ok(o.m.flags.z14_pushed && o.m.flags.z14_dim && !o.m.flags.z14_guest_101); run(o, 205); assert.equal(o.leg.get('opening_outcome'), 'director');
  assert.equal(quest(o, 'z14')?.step, 'save'); repair(o); assert.ok(quest(o, 'z14')?.done);
});
test('Z14: авария через неделю превращает праздник в Чёрную Выставку', () => {
  const o = ready(1); toCut(o); use(o, 'zo_scissors'); use(o, 'zo_ribbon', 3); assert.ok(o.m.flags.z14_director); (o.z as any).onSun1Meltdown(); run(o, 0.2); assert.ok(o.m.flags.z14_blackout && !o.m.flags.z14_director);
});
test('Z14 вдвоём: напарник успевает решить иначе; ножницы у того, кто взял; ушёл с ножницами — вернулись на подушку', () => {
  const o = ready(2, { guests: true }); o.leg.set('luchinsky_tape', true); toCut(o); use(o, 'zo_scissors'); use(o, 'zo_ribbon', 0.2, o.b); assert.ok(!o.m.flags.z14_done, 'у B ножниц нет');
  talk(o, 'zo_scar', ['Отдать']); use(o, 'zo_tape', 8, o.b); done(o, 'free');
  const q = ready(2); toCut(q); use(q, 'zo_scissors'); at(q.a, PLATEAU_X0, 150); run(q, 0.5); assert.ok(!q.m.flags.z14_scissors);
});
test('Старые сохранения: миллион, починка и финал из окна города подхватываются; мир, загруженный посреди церемонии, начинает с Нонны', () => {
  const o = ready(1); toCut(o); const o2 = room(1); Object.assign(o2.m.flags, o.m.flags); for (const [k, v] of Object.entries(o.leg.flags)) o2.leg.set(k, v as any); (o2.op as any).ready = false; run(o2, 0.2);
  assert.ok(!o2.m.flags.z14_cut && !o2.m.flags.z14_guests); talk(o2, 'zo_nonna', ['Начинайте']); assert.ok(o2.op.on);
  const old = room(1); old.leg.setMany({ z14_ready: true, sun1_fixed: true, z14_done: true, opening_outcome: 'families' }); (old.op as any).ready = false; run(old, 0.2);
  assert.ok(old.m.flags.z12_done && old.m.flags.z14_sun && old.m.flags.z14_families); assert.ok(quest(old, 'z14')?.done);
});
test('разговоры финала без тупиков, все переходы ведут в узлы', () => {
  for (const [id, tree] of Object.entries(OPENING_DIALOGS)) for (const [k, n] of Object.entries(tree)) { assert.ok(n.end || n.options?.length, `${id}.${k}`); for (const q of n.options ?? []) { assert.ok(tree[q.ok], `${id}.${k}→${q.ok}`); if (q.fail) assert.ok(tree[q.fail]); } if (n.options) assert.ok(n.options.some(q => !q.needFlag), `${id}.${k}: выход только по флагу`); }
});
