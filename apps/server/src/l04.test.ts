// L04 «Почта Пустоши»: сумка у Нюры, вскрытие над паром, подделка, доставка, сожжение и последствия через игровые дни.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, S } from '@db/shared';
import { LIVING_LETTERS, L04_NYURA_POINT, getPrewarLetter } from '../../../packages/shared/src/legends/letters.ts';

function post(up: Record<string, number> = {}) {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const p = r.players.get('A'), m = r.legends.p46.mail;
  p.profile.up = up;
  const say = (msg: any) => r.legends.on(p, msg);
  const at = (x: number, z: number) => { p.s.x = x; p.s.z = z; };
  const days = (n: number) => { r.worldDay += n; r.legends.step(r.worldDay, r.worldTime); };
  return { r, p, m, say, at, days };
}

test('L04: Нюра выдаёт сумку, три доставки дают перк «Почтальон», последствие письма наступает через дни', () => {
  const { r, p, m, say, at, days } = post();
  say({ do: 'mail_open' });
  assert.equal(m.state.bag.length, 5, 'три живых и два довоенных письма');
  assert.equal(r.legends.get('l04_started'), true);
  const caps0 = p.inv.caps ?? 0;
  for (const n of [1, 2]) { const pw = getPrewarLetter(n)!; at(pw.x, pw.z); say({ do: 'mail_deliver', letterId: pw.id }); }
  assert.deepEqual(m.state.completedPrewar, [1, 2]);
  const l = LIVING_LETTERS[1];
  at(0, 0); say({ do: 'mail_deliver', letterId: l.id });
  assert.ok(m.state.bag.some((b: any) => b.id === l.id), 'издалека письмо не отдаётся');
  at(l.x, l.z); say({ do: 'mail_deliver', letterId: l.id });
  assert.ok(m.state.completedLiving.includes(l.id));
  assert.ok((p.inv.caps ?? 0) > caps0, 'крышки за доставку');
  assert.equal(r.legends.get('perk_postman'), true);
  const eff = l.effects.delivered;
  days(eff.delayDays + 1);
  for (const [k, v] of Object.entries(eff.setFlags ?? {})) assert.equal(r.legends.get(k), v, `последствие ${k}`);
  assert.ok(m.state.journal.find((j: any) => j.letterId === l.id)?.resolved, 'в журнале отмечено');
});

test('L04: письмо Жгута — пар у Нюры, подделка «встреча у моста», доставка шерифу', () => {
  const { r, m, say, at, days } = post({ 'Проворство': 60, 'Наука': 60, 'Красноречие': 60 });
  say({ do: 'mail_open' });
  const l = LIVING_LETTERS[0];
  say({ do: 'mail_forge', letterId: l.id, variantIdx: 1 });
  assert.equal(m.state.bag.find((b: any) => b.id === l.id).forgedIdx, null, 'без образца почерка подделать нельзя');
  at(0, 0); say({ do: 'mail_steam', letterId: l.id });
  assert.equal(m.state.bag.find((b: any) => b.id === l.id).steamed, false, 'без котелка не вскрыть');
  at(L04_NYURA_POINT.x, L04_NYURA_POINT.z); say({ do: 'mail_steam', letterId: l.id });
  const e = m.state.bag.find((b: any) => b.id === l.id);
  assert.ok(e.steamed && !e.steamBotched, 'вскрыто чисто ');
  assert.equal(r.legends.get('knows_zhgut_is_laptev_son'), true);
  say({ do: 'mail_forge', letterId: l.id, variantIdx: 1 });
  assert.equal(e.forgedIdx, 1);
  at(l.x, l.z); say({ do: 'mail_deliver', letterId: l.id });
  days(3);
  assert.equal(r.legends.get('laptev_zhgut_truce'), true);
});

test('L04: сожжённое письмо не возвращается в сумку и тоже оставляет след', () => {
  const { r, m, say, days } = post();
  say({ do: 'mail_open' });
  const l = LIVING_LETTERS[2];
  say({ do: 'mail_burn', letterId: l.id });
  assert.ok(m.state.burned.includes(l.id));
  say({ do: 'mail_take', kind: 'living', letterId: l.id });
  assert.ok(!m.state.bag.some((b: any) => b.id === l.id), 'сожжённое не взять снова');
  days(4);
  for (const [k, v] of Object.entries(l.effects.burned.setFlags ?? {})) assert.equal(r.legends.get(k), v, `след сожжения ${k}`);
});
