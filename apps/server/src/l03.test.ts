// L03 «Суд в воронке»: от выбора сторон до приговора. Три исхода — правда, повешенный невиновный (с отложенной киркой) и сделка с Пылем.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, S } from '@db/shared';
import { L03_CASE } from '../../../packages/shared/src/legends/case.ts';

function court() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const p = r.players.get('A'), c = r.legends.p46.court;
  const say = (m: any) => r.legends.on(p, m);
  say({ do: 'court_open' }); say({ do: 'court_role', role: 'defense' }); say({ do: 'court_start_investigate' });
  return { r, p, c, say };
}
const toVerdict = (c: any, say: (m: any) => void) => { for (let i = 0; i < 40 && c.state.phase === 'trial'; i++) say({ do: 'court_next' }); };

test('L03: все улики найдены и предъявлены — правда, Пыль арестован, шериф уходит', () => {
  const { r, c, say } = court();
  assert.equal(c.state.phase, 'investigate');
  for (const f of L03_CASE.facts) say({ do: 'court_inspect', factId: f.id });
  assert.equal(c.state.foundFacts.length, L03_CASE.facts.length, 'все улики в деле');
  say({ do: 'court_start_trial' });
  for (const k of L03_CASE.contradicts) say({ do: 'court_present', factId: k.factId, statementId: k.statementId });
  assert.ok(c.state.truthScore >= L03_CASE.truthThreshold, `правды набрано ${c.state.truthScore}`);
  toVerdict(c, say);
  assert.equal(c.state.phase, 'verdict', 'допрос дошёл до приговора');
  say({ do: 'court_verdict' });
  assert.equal(c.state.outcome, 'truth');
  assert.equal(r.legends.get('l03_done'), true); assert.equal(r.legends.get('pyl_arrested'), true); assert.equal(r.legends.get('laptev_resigned'), true);
});

test('L03: игрок обвиняет без улик, Варвара защищает — Нестор свободен, убийца тоже', () => {
  const { r, c, say } = court();
  say({ do: 'court_role', role: 'prosecution' }); say({ do: 'court_start_trial' });
  toVerdict(c, say); say({ do: 'court_verdict' });
  assert.equal(c.state.outcome, 'acquitted_unsolved');
  assert.equal(r.legends.get('nestor_freed'), true); assert.equal(r.legends.get('l03_killer_free'), true);
});

test('L03: защита без улик проигрывает давлению Варвары — Нестора вешают', () => {
  const { r, c, say } = court();
  say({ do: 'court_start_trial' });
  toVerdict(c, say); say({ do: 'court_verdict' });
  assert.equal(c.state.outcome, 'innocent_hanged');
  assert.equal(r.legends.get('nestor_hanged'), true);
});

test('L03: присяжный-наблюдатель голосует «виновен» — Нестора вешают, кирка всплывёт позже', () => {
  const { r, c, say } = court();
  say({ do: 'court_role', role: 'observer' }); say({ do: 'court_start_trial' });
  toVerdict(c, say);
  say({ do: 'court_observer_vote', vote: 'guilty' }); say({ do: 'court_verdict' });
  assert.equal(c.state.outcome, 'innocent_hanged');
  assert.equal(r.legends.get('nestor_hanged'), true);
  assert.match(JSON.stringify(r.legends.save?.() ?? r.legends), /l03_conscience_pickaxe/, 'последствие отложено');
});

test('L03: взятка Пыля — улика пропадает, исход «сделка»', () => {
  const { r, p, c, say } = court();
  for (const f of L03_CASE.facts) say({ do: 'court_inspect', factId: f.id });
  say({ do: 'court_start_trial' });
  const caps = p.inv.caps ?? 0;
  say({ do: 'court_bribe', accept: true });
  assert.ok((p.inv.caps ?? 0) > caps, 'крышки от Пыля');
  toVerdict(c, say); say({ do: 'court_verdict' });
  assert.equal(c.state.outcome, 'deal'); assert.equal(r.legends.get('l03_corrupt_deal'), true);
});
