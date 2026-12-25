// Z08: рамка с двойным дном и засада; Z11: обход, люк в три приёма, куплет, уход — одному и вдвоём, тихо, громко и с провалом
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMBUSH_AT, ES, HALLS, HEIST, INTERACT, hallAt, pw } from '@db/shared';
import { at, go, offers, quest, room, run, said, talk, until, use, type O } from './cityTest.ts';

const skill = (p: any, id: string, n = 100) => { p.profile = { ...p.profile, up: { ...(p.profile.up ?? {}), [id]: n } }; };
const foes = (o: O, tag: string) => o.r.enemies.filter((e: any) => e.tag === tag && e.state !== ES.Dead);
const beat = (o: O, tag: string) => { for (const e of foes(o, tag)) o.r.damageEnemy(o.a, e, 9999, 'торс', false); run(o, 0.6); };
const tank = (o: O) => { for (const p of [o.a, o.b]) if (p) p.hp = p.maxHp = 1e5; };

// ——— Z08 ———
const job = (n = 1) => { const o = room(n); talk(o, 'zh_ladyga', ['ящики у вас под верстаком', 'Берёмся']); assert.equal(o.a.inv.arms_crate, 6); o.a.inv.zavtra_ticket = 1; return o; };
const deliver = (o: O) => { for (const id of ['zf_buy_wheel', 'zf_buy_union', 'zf_buy_order']) talk(o, id, ['Два ящика']); assert.ok(o.m.flags.z08_all); };
test('Z08: без двойного дна рамка забирает ящики, Старшина возвращает за крышки', () => {
  const o = job(); use(o, 'zp_turn_out', 4); assert.ok(!o.a.inv.arms_crate && o.m.flags.z08_taken); assert.equal(quest(o, 'z08')?.step, 'held'); o.a.inv.caps = 120; talk(o, 'zn_starsh', ['Верните ящики', 'сто двадцать']); assert.equal(o.a.inv.arms_crate, 6); assert.ok(!o.m.flags.z08_taken); assert.ok(!offers(o, 'zn_starsh', 'Верните')); deliver(o);
});
test('Z08: двойное дно на верстаке — рамка пропускает', () => { const o = job(); use(o, 'zr_bottom'); assert.ok(o.m.flags.z08_bottom); use(o, 'zp_turn_out', 4); assert.equal(o.a.inv.arms_crate, 6); assert.ok(said(o, 'Скучный ящик')); });
const road = (o: O) => { at(o.a, ...pw(AMBUSH_AT[0] + 12, AMBUSH_AT[1])); run(o, 0.6); assert.ok(o.m.flags.z08_ambush); assert.equal(quest(o, 'z08')?.step, 'ambush'); assert.ok(foes(o, 'z08_man').every((e: any) => e.passive), 'сначала окрик'); };
test('Z08: засада — отдали два ящика, пару докупили у Ладыги', () => {
  const o = job(); road(o); talk(o, 'zr_seryi', ['Забирайте два']); assert.equal(o.a.inv.arms_crate, 4); run(o, 1); assert.equal(foes(o, 'z08_man').length, 0); at(o.a, ...pw(...AMBUSH_AT)); run(o, 1); assert.ok(!o.m.flags.z08_ambush, 'второй раз не выходят');
  o.a.inv.caps = 150; talk(o, 'zh_ladyga', ['Двух ящиков не хватает', 'Платим']); assert.equal(o.a.inv.arms_crate, 6); deliver(o);
});
test('Z08: засада — уговорили; Королём Покрышек пугают только после Шиши', () => {
  const o = job(); road(o); assert.ok(!offers(o, 'zr_seryi', 'Короля')); skill(o.a, 'Красноречие'); talk(o, 'zr_seryi', ['с трёх сторон']); assert.ok(o.m.flags.z08_amb_over); assert.equal(o.a.inv.arms_crate, 6);
});
for (const n of [1, 2]) test(`Z08: засада — молчат, счёт вышел, бой; отряд лёг — засада снова; игроков ${n}`, () => {
  const o = job(n); tank(o); road(o); run(o, 24); assert.ok(o.m.flags.z08_amb_fight); assert.equal(foes(o, 'z08_man').length, 4 + n); o.m.resetStage(); run(o, 1); assert.ok(!o.m.flags.z08_ambush && !o.m.flags.z08_amb_over);
  o.a.inv.arms_crate = 6; road(o); talk(o, 'zr_seryi', ['Уйди с дороги']); run(o, 0.5); beat(o, 'z08_man'); run(o, 0.5); assert.ok(o.m.flags.z08_amb_over && !o.m.flags.z08_ambush); deliver(o);
});

// ——— Z11 ———
test('Z11: подсказка люка говорит «удерживайте» и полоса идёт', () => { assert.equal(INTERACT.find(i => i.id === 'zq_tank')!.hold, HEIST.sci); });
const C = HALLS.cosmos.cx;
const plan = (n = 1, song = true) => { const o = room(n); talk(o, 'zh_veta', song ? ['Что в ракете', 'А вам-то что', 'последний куплет'] : ['Что в ракете', 'Запомним']); assert.ok(o.m.flags.z11_heard); skill(o.a, 'Наука', -100); if (o.b) skill(o.b, 'Наука', -100); return o; };
const out = (o: O, id = 'zr_pit_out') => { for (const p of [o.a, o.b]) if (p && hallAt(p.s.x)) { go(p, id); o.m.startUse(p, id); } run(o, 5); };
/** Стоять у люка и держать, пока приём не выйдет */
const crack = (o: O, i: number, p = o.a) => { go(p, 'zq_tank'); o.m.startUse(p, 'zq_tank'); run(o, HEIST.cut + 0.5); return i; };
test('Z11: без своего входа и без замка люк не открыть', () => {
  const o = plan(); use(o, 'zq_tank'); assert.ok(!o.a.use && !o.m.flags.z11_crack1); assert.equal(quest(o, 'z11')?.step, 'in'); use(o, 'zq_pit', 6); assert.ok(o.m.flags.z11_pit); assert.equal(hallAt(o.a.s.x)?.id, 'cosmos'); assert.equal(quest(o, 'z11')?.step, 'tank');
  use(o, 'zq_tank'); assert.ok(!o.a.use); run(o, 1); assert.ok(said(o, 'Без Науки 80')); assert.equal(foes(o, 'z11_guard').length, 2, 'двое ходят вокруг ракеты');
});
for (const n of [1, 2]) test(`Z11: тихо — куплет, Наука, три приёма, уйти шахтой; игроков ${n}`, () => {
  const o = plan(n); use(o, 'zq_pit', 6); skill(o.a, 'Наука'); const chips = (o.b ?? o.a).inv.zavtra_chip ?? 0;
  for (let i = 0; i < 3; i++) { go(o.a, 'zq_tank'); o.m.startUse(o.a, 'zq_tank'); run(o, HEIST.sci + 0.3); } assert.ok(o.m.flags.z11_loot && !o.m.flags.z11_done, 'добыча в руках — ещё не конец'); assert.equal(quest(o, 'z11')?.step, 'out'); assert.ok(said(o, 'Последний куплет')); assert.ok(!o.leg.get('cosmos_alarm'));
  out(o); assert.ok(!hallAt(o.a.s.x)); run(o, 0.5); assert.ok(o.m.flags.z11_done && o.m.flags.z11_clean); assert.equal(o.leg.get('cosmos_robbed'), 'clean'); assert.equal(o.a.inv.sun1_report, 1); assert.equal((o.b ?? o.a).inv.zavtra_chip - chips, 600); assert.equal(o.a.inv.cosmos_gold_chip, 3); assert.equal(foes(o, 'z11_guard').length, 0);
});
test('Z11: без песни взгляд охранника поднимает тревогу; громко — сирена, резак, добыча меньше', () => {
  const o = plan(1, false); tank(o); o.m.flags.z04_ilya = true; talk(o, 'zf_ilya', ['боковой двери']); o.a.inv.caps = 300; talk(o, 'zh_ladyga', ['резак', 'Берём']); use(o, 'zr_side', 4); assert.equal(hallAt(o.a.s.x)?.id, 'cosmos', 'боковая дверь ведёт в зал');
  go(o.a, 'zq_tank'); assert.ok(until(o, 60, () => { if (!o.a.use) { go(o.a, 'zq_tank'); o.m.startUse(o.a, 'zq_tank'); } return !!o.leg.get('cosmos_alarm'); }), 'заметили'); assert.ok(foes(o, 'z11_guard').some((e: any) => !e.passive)); run(o, 2); assert.ok(o.leg.get('cosmos_alarm'), 'сирена не смолкает, пока вы внутри');
  while (!o.m.flags.z11_loot) crack(o, 0); out(o, 'zr_side_out'); run(o, 0.5); assert.ok(o.m.flags.z11_loud); assert.equal(o.leg.get('cosmos_robbed'), 'loud'); assert.ok(!o.a.inv.ladyga_cutter); assert.equal(o.a.inv.cosmos_gold_chip, 1); run(o, 31); assert.ok(!o.leg.get('cosmos_alarm'));
});
test('Z11: напарник заговаривает охранника; ракета закрывает от взгляда', () => {
  const o = plan(2, false); use(o, 'zq_pit', 6); run(o, 0.3); const g = foes(o, 'z11_guard')[0]; at(o.a, C, 14); at(o.b, g.x, g.z - 1.2); run(o, 0.5); assert.ok(said(o, '?')); const [x, z] = [g.x, g.z]; run(o, 4); assert.ok(Math.hypot(g.x - x, g.z - z) < 0.3, 'стоит и отвечает');
});
test('Z11: засиделись в зале с пустым баком — тревога; отряд лёг — люк закрыт снова', () => {
  const o = plan(); tank(o); use(o, 'zq_pit', 6); skill(o.a, 'Наука'); for (let i = 0; i < 3; i++) { go(o.a, 'zq_tank'); o.m.startUse(o.a, 'zq_tank'); run(o, HEIST.sci + 0.3); } at(o.a, C + 12, 14); run(o, HEIST.quiet + 1); assert.ok(o.leg.get('cosmos_alarm'));
  o.m.resetStage(); run(o, 0.5); assert.ok(!o.m.flags.z11_loot && !o.m.flags.z11_done && !o.leg.get('cosmos_alarm')); assert.equal(quest(o, 'z11')?.step, 'tank');
});

// ——— последствия Z02, Z05–Z07 ———
test('Z02: после экскурсии Лариса спрашивает, как водить дальше — правда или чаевые, но не то и другое', () => {
  for (const [pick, flag] of [['как есть', 'z02_truth'], ['по тексту', 'z02_script']]) { const o = room(2); assert.ok(!offers(o, 'zp_guide', 'решили')); o.m.flags.z02_done = true; const c = o.b.inv.zavtra_chip ?? 0; talk(o, 'zp_guide', ['решили', pick]); assert.ok(o.m.flags[flag] && !offers(o, 'zp_guide', 'решили')); assert.equal((o.b.inv.zavtra_chip ?? 0) - c, flag === 'z02_script' ? 25 : 0); talk(o, 'zp_guide', ['Как ваши группы']); }
});
test('Z05: Осю, которого сдали Баргузиным, выкупают из цеха — он торгует программками', () => {
  const o = room(); o.m.flags.z05_nina = o.m.flags.z05_done = true; o.a.inv.caps = 200; talk(o, 'zh_osya_t', ['твой долг', 'Вот двести']); assert.ok(o.m.flags.z05_free && !o.a.inv.caps); assert.throws(() => talk(o, 'zh_osya_t', [])); talk(o, 'zt_osya', ['Кто победит']);
});
