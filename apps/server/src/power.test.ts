// Силовая броня и форт «Арсенал-9»: испытание, надеть и выйти, урон, ноша, радиация, ячейка, сохранение
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, FORT, FORT_STANDS, PATROL, PS, S, pathStep, levelAt } from '@db/shared';

function room() {
  const r = new WorldRoom() as any, sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, p: r.players.get('A'), sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };

test('форт: от ворот можно дойти до штаба, ангара и стендов', () => {
  for (const [tx, tz] of [[FORT.hq.x, FORT.hq.z + 2], [FORT.hangar.x, FORT.hangar.z], [FORT.barracks.x, FORT.barracks.z - 2], ...FORT_STANDS.map(s => [s[0], s[1] - 1.5])]) {
    let x = FORT.gate.x + 5, z = FORT.gate.z; const { r } = { r: null };
    for (let i = 0; i < 900 && Math.hypot(tx - x, tz - z) > 1; i++) { const [a, b] = pathStep(x, z, tx, tz), d = Math.hypot(a - x, b - z) || 1; x += (a - x) / d * 0.2; z += (b - z) / d * 0.2; }
    assert.ok(Math.hypot(tx - x, tz - z) <= 1, `дошёл до ${tx},${tz}, стоит ${x.toFixed(1)},${z.toFixed(1)}`);
  }
});

test('испытание: броня закрыта, пока Орден не принял; после — надевается', () => {
  const { r, p } = room(), [x, z] = FORT_STANDS[0], T = r.mission.towns;
  put(p, x, z - 1.2); r.power.enter(p, 'molot_1'); assert.equal(r.power.of('A'), undefined, 'без приёма — нельзя');
  assert.equal(T.startNode('voron'), 'start'); T.endDialog('voron', 'order_trial', p); assert.equal(T.startNode('voron'), 'wait');
  put(p, PATROL.x, PATROL.z); r.mission.startUse(p, 'order_wreck'); run(r, 3.5);
  assert.equal(p.inv.power_cell, 1, 'сняли ячейку'); assert.equal(T.startNode('voron'), 'back');
  T.endDialog('voron', 'order_join', p); assert.equal(T.startNode('voron'), 'in');
  put(p, x, z - 1.2); r.power.enter(p, 'molot_1'); assert.equal(r.power.of('A')?.id, 'molot_1');
});

test('в броне: меньше урона, больше ноша, в машину нельзя; вышел — костюм стоит на месте и сохраняется', () => {
  const { r, p } = room(), limit0 = r.power.carry(p); r.mission.flags.order_in = true;
  r.hurt(p, 20, -1); const bare = p.maxHp - p.hp; p.hp = p.maxHp;
  put(p, FORT_STANDS[1][0], FORT_STANDS[1][1] - 1); r.power.enter(p, 'molot_2');
  r.hurt(p, 20, -1); const worn = p.maxHp - p.hp; assert.ok(worn < bare * 0.5, `в броне ${worn}, без ${bare}`);
  assert.ok(r.power.of('A').hp < 100, 'пластины изнашиваются'); assert.equal(r.power.carry(p), limit0 + 100);
  put(p, 500, 642); r.power.exit(p); const s = r.power.suits.find((s: any) => s.id === 'molot_2'); assert.equal(s.by, ''); assert.equal(s.x, 500); assert.ok(Math.hypot(p.s.x - s.x, p.s.z - s.z) > 0.9, 'вышел наружу, а не остался внутри');
  const saved = JSON.parse(JSON.stringify(r.power.save())), b = room(); b.r.power.restore(saved);
  assert.deepEqual(b.r.power.suits.find((s: any) => s.id === 'molot_2'), s); assert.equal(b.r.power.suits.length, 4);
});

test('ячейка садится — броня замедляется, запасная из рюкзака встаёт сама', () => {
  const { r, p } = room(); r.mission.flags.order_in = true; put(p, FORT_STANDS[0][0], FORT_STANDS[0][1] - 1); r.power.enter(p, 'molot_1');
  const s = r.power.of('A'); s.cell = 0.0001; run(r, 1); assert.equal(s.cell, 0); assert.ok(r.power.speed(p) < 1);
  r.give(p, { power_cell: 2 }, 'тест'); r.useItem('A', 'power_cell'); assert.equal(Math.round(s.cell), 100); assert.equal(p.inv.power_cell, 1);
  s.cell = 0.0001; run(r, 1); assert.ok(s.cell > 99); assert.equal(p.inv.power_cell ?? 0, 0);
});

test('«Витязь» из рюкзака ставится на землю, и в него можно влезть', () => {
  const { r, p } = room(); put(p, 500, 642); r.give(p, { vityaz_armor: 1 }, 'тест'); r.useItem('A', 'vityaz_armor');
  assert.equal(p.inv.vityaz_armor ?? 0, 0); r.power.enter(p, 'vityaz_1'); assert.equal(r.power.of('A')?.kind, 'vityaz');
  p.state = PS.Dead; p.timer = 5; run(r, 0.2); assert.equal(r.power.of('A'), undefined, 'погиб — костюм остался');
});
