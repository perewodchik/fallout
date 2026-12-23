// Ворота «Колеса» (#047, #048): у ворот окликают и говорят, а не стреляют сразу; пароль и кличка пса Сыча — у привратника Ржавого.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, ES, S, ENEMIES, PLACE_DIALOGS, sideQuests } from '@db/shared';

function room() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'a', send: () => {} }, { name: 'a', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, p: r.players.get('a') };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };

test('Колесо: зашёл без спроса — сперва окрик и пять секунд, потом стрельба', () => {
  const { r, p } = room();
  const e = r.spawnAt(ENEMIES.raider_smg, 354, -5); e.tag = 'wild:wheel_gate';
  put(p, 350, 0); run(r, 2);
  assert.notEqual(e.target, p.id, 'пока идёт отсчёт, не целится');
  assert.equal(p.hp, p.maxHp);
  put(p, 350, 0); run(r, 4);
  assert.equal(e.target, p.id, 'не ушёл — стреляют');
  assert.ok(e.alert > 0, 'тревога на воротах');
});

test('Колесо: стоящего у ворот снаружи не трогают', () => {
  const { r, p } = room();
  const e = r.spawnAt(ENEMIES.raider_smg, 354, -5); e.tag = 'wild:wheel_gate';
  put(p, 362, -2); run(r, 8);
  assert.notEqual(e.target, p.id);
  assert.equal(p.hp, p.maxHp);
});

test('Ржавый: чужак, Сыч в маске, Сыч без маски; пароль и пёс пускают внутрь', () => {
  const { r, p } = room(), T = r.mission.towns, md = r.legends.mednogorsk;
  assert.equal(T.startNode('wheel_rzhavy'), 'start');
  md.l09LootSych(p);
  assert.equal(T.startNode('wheel_rzhavy'), 'sych');
  md.l09ToggleMask(p); assert.equal(T.startNode('wheel_rzhavy'), 'face'); md.l09ToggleMask(p);
  T.endDialog('wheel_rzhavy', 'l09_gate', p);
  assert.ok(md.isL09Undercover(), 'пропустил');
  assert.equal(T.startNode('wheel_rzhavy'), 'inside');
});

test('Ржавый: со второй ошибкой в пароле лагерь поднимается', () => {
  const { r, p } = room(), T = r.mission.towns, md = r.legends.mednogorsk;
  md.l09LootSych(p); T.endDialog('wheel_rzhavy', 'l09_gate_blown', p);
  assert.ok(md.isL09Blown()); assert.equal(T.startNode('wheel_rzhavy'), 'blown');
});

test('Ржавый: каждая реплика ведёт в существующий узел, у верного пароля одно место из трёх', () => {
  const tree = PLACE_DIALOGS.wheel_rzhavy;
  for (const [id, n] of Object.entries(tree)) for (const o of n.options ?? []) assert.ok(tree[o.ok], `${id} → ${o.ok}`);
  const at = (node: string) => tree[node].options!.findIndex(o => o.ok === 'sych_dog');
  assert.notEqual(at('sych'), at('sych_wrong'), 'верный пароль не на том же месте');
  void ES;
});

test('L09: второй провал сжигает маску, дальше — силой; дело закрывается без Сыча, вдвоём', () => {
  const { r, p } = room(), T = r.mission.towns, md = r.legends.mednogorsk;
  r.onJoin({ sessionId: 'b', send: () => {} }, { name: 'b', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const step = () => sideQuests({ flags: r.mission.flags, legends: r.legends.flags, l09: md.view('a').l09 }).find(q => q.id === 'borrowed')!;
  md.l09LootSych(p); assert.equal(step().step, 'gate');
  T.endDialog('wheel_rzhavy', 'l09_gate_blown', p); md.update(0.1); assert.equal(step().step, 'wait');
  md.restore(JSON.parse(JSON.stringify(md.save())));
  r.worldDay++; md.update(0.1); assert.equal(step().step, 'again'); assert.equal(T.startNode('wheel_rzhavy'), 'again');
  T.endDialog('wheel_rzhavy', 'l09_gate_blown', p); r.worldDay++; md.update(0.1);
  assert.equal(step().step, 'king'); assert.equal(T.startNode('wheel_rzhavy'), 'start', 'мирные пути M07 не закрыты');
  T.endDialog('wheel_rzhavy', 'l09_gate', p); assert.ok(!md.isL09Undercover(), 'третьего раза нет');
  md.l09FreePrisoner(p); assert.equal(md.l09PrisonersFreed, 0, 'при живом Короле клетки под охраной');
  r.mission.flags.kingDead = true; md.update(0.1); assert.equal(step().step, 'force');
  put(p, 312, -8); md.update(0.1); for (let i = 0; i < 3; i++) md.l09FreePrisoner(p); md.l09TalkZhgut(p); assert.equal(md.l09Suspicion, 0);
  put(p, 380, 0); put(r.players.get('b'), 380, 2); md.update(0.1);
  assert.equal(step().step, 'done'); assert.equal(r.legends.get('l09_outcome'), 'force');
});
