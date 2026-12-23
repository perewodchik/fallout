// Z01 «Входной билет»: пять входов, у каждого своё место и действие; одному и вдвоём
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATEAU_X0, insideExpo } from '@db/shared';
import { INTERACT, at, go, offers, quest, room, run, said, talk, until, use, type O } from './cityTest.ts';

const arrive = (o: O) => { at(o.a, PLATEAU_X0, 125); run(o, 0.6); assert.ok(o.m.flags.z01_seen); assert.equal(quest(o, 'z01')?.step, 'in'); assert.equal(quest(o, 'z01')?.ways?.length, 5); };
const inside = (p: any) => insideExpo(p.s.x, p.s.z);
const entered = (o: O, route: string) => { assert.equal(o.leg.get('zavtra_entered'), true); assert.equal(o.leg.get('zavtra_entry_route'), route); assert.ok(quest(o, 'z01')?.done); };

test('Z01: окно города внутрь не пускает, билет сам по себе — ещё не вход', () => {
  const o = room(); arrive(o); for (const route of ['ticket', 'press', 'wall', 'invite']) assert.equal(o.z.on(o.a, { act: 'z01_enter', route }), false);
  assert.ok(!o.leg.get('zavtra_entered') && !o.a.inv.press_pass); o.a.inv.caps = 100; use(o, 'zp_kassa'); assert.equal(o.a.inv.zavtra_ticket, 1); assert.ok(!o.leg.get('zavtra_entered'));
});
test('Z01: билет — стволы в камеру, вход и подарок обоим', () => {
  const o = room(2); arrive(o); o.a.inv.caps = 100; o.a.inv.rifle = 1; use(o, 'zp_kassa'); use(o, 'zp_turn_in', 4); assert.ok(inside(o.a) && !o.a.inv.rifle); entered(o, 'ticket');
  assert.equal(o.a.inv.zavtra_chip, 50); assert.equal(o.b.inv.zavtra_chip, 50);
});
test('Z01: пресса — бланк, печать, портрет, вопросы Старшины; ошибка стоит бланка и печати; без досмотра', () => {
  const o = room(2); arrive(o); o.a.inv.caps = 200; o.a.inv.rifle = 1;
  const forge = (photo: boolean) => { talk(o, 'zf_junk', ['бланки', 'Беру лист']); talk(o, 'zf_tires', ['печать газеты', 'Режьте']); if (photo) talk(o, 'zf_queue3', ['Нарисуете', 'Держим']); };
  forge(true); assert.ok(o.m.flags.z01_fake); assert.equal(o.a.inv.caps, 155);
  talk(o, 'zn_starsh', ['Пресса', 'Тоня']); assert.ok(!o.m.flags.z01_fake && !o.a.inv.press_blank && !o.a.inv.press_pass);
  forge(false); talk(o, 'zn_starsh', ['Пресса', 'Директор', 'О людях у ворот']); assert.ok(o.m.flags.z01_press); assert.equal(o.a.inv.press_pass, 1); assert.equal(o.b.inv.press_pass, 1); assert.ok(!o.a.inv.press_photo);
  use(o, 'zp_turn_in', 4); assert.ok(inside(o.a) && o.a.inv.rifle === 1, 'без досмотра'); entered(o, 'press');
});
test('Z01: квас — стволы едут в двойном дне, собрать наверху', () => {
  const o = room(); arrive(o); o.a.inv.caps = 150; o.a.inv.rifle = 1; o.a.mags.rifle = 7; talk(o, 'zf_kvass', ['без досмотра', 'пятьдесят']); use(o, 'zn_barrel'); assert.ok(!o.a.inv.rifle);
  use(o, 'zp_kassa'); use(o, 'zp_turn_in', 4); assert.ok(inside(o.a) && !o.a.inv.zavtra_locker_tag); entered(o, 'parts');
  use(o, 'zn_keg'); assert.equal(o.a.inv.rifle, 1); assert.equal(o.a.mags.rifle, 7); assert.ok(o.leg.get('zavtra_weapon_smuggled')); use(o, 'zn_keg'); assert.equal(o.a.inv.rifle, 1, 'второй раз пусто');
});
test('Z01: труба — без Пятака заперта, луч ловит, банки уводят; без билета швейцары и постовые, билет задним числом', () => {
  const o = room(2); arrive(o); use(o, 'zn_pipe', 1); assert.ok(!inside(o.a)); o.a.inv.caps = 200;
  talk(o, 'zn_pyatak', ['Какую дорогу', 'сорок крышек']); assert.ok(o.m.flags.z01_pipe && o.m.flags.zn_beam); use(o, 'zn_pipe', 1); assert.equal(o.a.inv.caps, 120, 'штраф'); assert.ok(!inside(o.a));
  use(o, 'zn_cans', 0.1, o.b); assert.ok(!o.m.flags.zn_beam); use(o, 'zn_pipe', 5); assert.ok(inside(o.a), 'внутри'); entered(o, 'wall');
  use(o, 'zavtra_p_casino', 4); assert.ok(said(o, 'Билетик')); assert.ok(o.a.s.x < 3000);
  at(o.a, PLATEAU_X0 + 9, 100); run(o, 3); assert.ok(inside(o.a)); at(o.a, PLATEAU_X0 + 20, 90); run(o, 8); assert.ok(inside(o.a), 'отошёл — отстали'); at(o.a, PLATEAU_X0 + 9, 100); run(o, 8); assert.ok(!inside(o.a), 'вывели за Арку');
  assert.ok(until(o, 40, () => { go(o.a, 'zn_pipe'); return !o.m.flags.zn_beam; }), 'луч отворачивается сам'); use(o, 'zn_pipe', 5); assert.ok(inside(o.a));
  talk(o, 'zo_emma', ['мимо турникета', 'сто крышек']); assert.equal(o.a.inv.zavtra_ticket, 1); assert.equal(o.a.inv.caps, 20); use(o, 'zavtra_p_casino', 4); assert.ok(o.a.s.x > 3000, 'с билетом пускают');
});
for (const sold of [false, true]) test(`Z01: лист миссии — пакет ${sold ? 'продан Илье' : 'отдан Прядко'}`, () => {
  const o = room(2); arrive(o); talk(o, 'zf_buy_union', ['по бумаге', 'Впишите']); assert.equal(o.b.inv.mission_list, 1); assert.equal(o.a.inv.union_packet, 1);
  use(o, 'zp_turn_in', 4); assert.ok(inside(o.a)); entered(o, 'invite'); const chips = o.b.inv.zavtra_chip;
  if (sold) talk(o, 'zf_ilya', ['пакет Союза', 'По рукам']); else talk(o, 'zh_pryadko', ['пакет от лейтенанта']);
  assert.ok(!o.a.inv.union_packet); assert.equal(o.b.inv.zavtra_chip - chips, sold ? 150 : 40);
  if (sold) talk(o, 'zf_buy_union', ['ушёл к Баргузиным']);
});
test('Z01: старый мир, где в городе уже были, — без нового дела и без второй награды', () => {
  const o = room(); o.leg.set('zavtra_entered', true); at(o.a, PLATEAU_X0, 125); run(o, 1); assert.ok(!o.m.flags.z01_seen && !quest(o, 'z01')); o.a.inv.zavtra_ticket = 1; use(o, 'zp_turn_in', 4); assert.ok(!o.a.inv.zavtra_chip);
  assert.ok(INTERACT.some(i => i.id === 'zn_pipe'));
});

test('Штраф и розыск гасят у кассира Сберкассы, а без розыска ответа нет', () => {
  const o = room(1); assert.ok(!offers(o, 'zp_sber', 'штрафа')); o.leg.zavtra.applyRuleViolation(o.a, 'robots', 100); assert.ok(o.leg.get('zavtra_wanted')); o.a.inv.zavtra_chip = 150; talk(o, 'zp_sber', ['штрафа', 'Гасим']); assert.ok(!o.leg.get('zavtra_wanted')); assert.equal(o.a.inv.zavtra_chip, 50);
});
