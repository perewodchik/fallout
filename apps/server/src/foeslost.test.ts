// Поражение — не победа. Враги пропадают из мира и без победы: отряд пал, все вышли, сервер перезапустился.
// Ни одно дело не должно засчитать это победой и ни одно не должно застрять без врагов (Mission.foesLost).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, ES, S, SERVER_HZ, STATION, V189 } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' });
  return { r, p: r.players.get('A'), f: r.mission.flags as Record<string, boolean> };
}
const run = (r: any, sec: number) => { for (let i = 0; i < Math.ceil(sec * SERVER_HZ); i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; p.hp = p.maxHp; };
const foes = (r: any, tag: string) => r.enemies.filter((e: any) => e.tag === tag && e.state !== ES.Dead);

test('заправка: после гибели отряда Бензобак снова на месте и мирный', () => {
  const { r, p, f } = room(); put(p, STATION.x, STATION.z); r.towns; const st = r.mission.towns.story;
  st.startM06(); st.startM06Fight(); assert.equal(f.m06_benzobak_gone, true);
  r.mission.resetStage(); assert.ok(!f.m06_cleared, 'поражение не расчищает заправку'); assert.ok(!f.m06_benzobak_gone);
  put(p, STATION.x + 30, STATION.z); run(r, 1.2);
  assert.ok(foes(r, 'm06_squat').length > 0, 'банда вернулась'); assert.ok(foes(r, 'm06_squat').every((e: any) => e.passive));
});
test('первый налёт: после гибели отряда рубильник включает его заново', () => {
  const { r, f } = room(), st = r.mission.towns.story; f.m06_started = f.m06_cleared = f.m06_built = true;
  st.startM06Raid(); assert.ok(foes(r, 'm06_raid').length); r.mission.resetStage();
  assert.ok(!f.m06_done); assert.ok(!f.m06_raid_active); st.startM06Raid(); assert.ok(foes(r, 'm06_raid').length, 'налёт пошёл снова');
});
test('налёт на базу по колоколу: гибель отряда — проигрыш, без наград', () => {
  const { r, p, f } = room(); let won = 0; r.mission.towns.story.onBaseRaidWon = () => { won++; };
  f.m06_cleared = f.m06_built = f.m06_done = true; r.base.startRaid(p); assert.ok(r.base.raid);
  const xp = r.giveXp; let got = 0; r.giveXp = (n: number, w: string) => { if (/Налёт/.test(w)) got += n; return xp.call(r, n, w); };
  r.mission.resetStage(); run(r, 0.5); assert.equal(r.base.raid, null); assert.equal(won + got, 0);
});
test('«Витязь»: после гибели отряда снова ждёт отзыв', () => {
  const { r } = room(), md = r.legends.mednogorsk; md.l05Stage = 'hostile'; r.mission.resetStage();
  assert.equal(md.l05Stage, 'challenge'); assert.ok(md.l05TriesLeft > 0); assert.equal(md.l05Outcome, null);
});
test('Убежище 189: гибель отряда и выход всех из игры не убивают ни громил, ни «Техника»', () => {
  for (const how of ['пали', 'вышли']) {
    const { r, p } = room(), v = r.vaults;
    for (const [x, z] of V189.thugs) { const e = r.spawnAt({ hp: 60, id: 'ghoul', name: 'x', xp: 0 }, x, z); v.v189HeistIds.push(e.id); }
    v.v189EnterConcrete(p); assert.ok(v.v189T3Ids.length);
    if (how === 'пали') r.mission.resetStage(); else { r.players.delete('A'); r.updateEnemies(); r.players.set('A', p); }
    v.v189Step(0.05); assert.notEqual(v.quests.q189_ace?.status, 'done', how); assert.ok(!v.flags.v189_technik_dead, how);
    v.v189EnterConcrete(p); assert.ok(v.v189T3Ids.length, 'бой в бетоне можно начать снова');
  }
});
test('«Шоу»: легли под турелями — не «выжили»', () => {
  const { r } = room(), s = r.legends.show; let got = ''; const fin = s.finishWithPrizes.bind(s); s.finishWithPrizes = (o: string) => { got = o; fin(o); };
  s.phase = 'final_turrets'; s.timeLeft = 30; r.mission.resetStage(); assert.equal(got, 'consolation');
});
test('хутор: псы у ульев возвращаются', () => {
  const { r, p, f } = room(); f.hutor_job = true; put(p, 1285, 604); run(r, 1); assert.equal(foes(r, 'hutor_pest').length, 3);
  r.mission.resetStage(); assert.ok(!f.hutor_pests_done); put(p, 1285, 604); run(r, 1); assert.equal(foes(r, 'hutor_pest').length, 3);
});
