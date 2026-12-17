// Серверные тесты А3 («Мир, который не знает, что умер»): сирена в полдень и замирание гулей,
// Почтарь с письмами, Газонокос, регулировщик Жезл на красный/зелёный.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, ENEMIES, ES, S, MAILBOXES, MOWER_RECT, TRAFFIC_POS, trafficState } from '@db/shared';

function mkRoom(stage = S.hub) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = stage;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (sid: string) => { const c = { sessionId: sid, send: () => {} }; r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE }); return r.players.get(sid); };
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < Math.ceil(sec * 30); i++) r.update(); };

test('сирена в полдень: срабатывает в 12:00 раз в сутки, гули на поверхности замирают на 60 с', () => {
  const { r, join } = mkRoom();
  const a = join('A');
  a.s = { ...a.s, x: 460, z: 95 };
  const ghoul = r.spawnAt(ENEMIES.ghoul, 464, 95);
  r.setWorldTime(11 * 60 + 59.5);
  run(r, 1.2);
  assert.ok(r.routine.sirenT > 55, `сирена должна запуститься в 12:00 (${r.routine.sirenT})`);
  const gx = ghoul.x, gz = ghoul.z;
  run(r, 2);
  assert.equal(ghoul.state, ES.Idle, 'гуль замер под сиреной');
  assert.equal(ghoul.x, gx); assert.equal(ghoul.z, gz);
  // через 60 с сирена стихает и гуль снова атакует
  run(r, 60);
  assert.equal(r.routine.sirenT, 0);
  run(r, 0.5);
  assert.notEqual(ghoul.state, ES.Idle, 'после сирены гуль ожил');
});

test('сирена: застывший гуль просыпается от выстрела рядом и от пули', () => {
  const { r, join } = mkRoom();
  const a = join('A');
  a.s = { ...a.s, x: 460, z: 95 };
  const g1 = r.spawnAt(ENEMIES.ghoul, 469, 95), g2 = r.spawnAt(ENEMIES.ghoul, 460, 140);
  r.setWorldTime(11 * 60 + 59.5); run(r, 1.2);
  assert.ok(r.routine.sirenT > 55);
  run(r, 1); assert.equal(g1.state, ES.Idle);
  r.noise(a); run(r, 0.3);
  assert.notEqual(g1.state, ES.Idle, 'выстрел в 9 м будит гуля');
  assert.equal(g2.state, ES.Idle, 'дальний гуль выстрела не слышал');
  r.damageEnemy(a, g2, 1, 'торс', false); run(r, 0.5);
  assert.notEqual(g2.state, ES.Idle, 'попадание будит гуля даже под сиреной');
});

test('Почтарь: обходит ящики 08:00–17:00, кладёт письмо, его можно прочитать', () => {
  const { r, join } = mkRoom();
  const a = join('A');
  r.setWorldTime(9 * 60);
  run(r, 1);
  const bot = r.routine.bot('postman');
  assert.ok(bot, 'Почтарь появился на поверхности');
  // Почтарь кладёт письмо в ящик №17, игрок открывает его
  const mb = MAILBOXES.find(m => m.id === 'mailbox_17')!;
  a.s = { ...a.s, x: mb.x, z: mb.z };
  r.mission.startUse(a, mb.id);
  run(r, 1.1);
  assert.ok(r.routine.readLetters.size >= 1, 'письмо прочитано');
  assert.equal(a.inv.prewar_letter, 1);
});

test('Газонокос: в 09:00–15:00 стрижёт газон Тихой Гавани и ранит гулей на полосе', () => {
  const { r, join } = mkRoom();
  join('A');
  r.setWorldTime(10 * 60);
  run(r, 0.2);
  const mower = r.routine.bot('mower');
  assert.ok(mower, 'Газонокос появился');
  const ghoul = r.spawnAt(ENEMIES.ghoul, mower.x + 0.5, mower.z);
  const hp0 = ghoul.hp;
  run(r, 1.5);
  assert.ok(ghoul.hp < hp0, `Газонокос должен ранить гуля (${ghoul.hp} vs ${hp0})`);
});

test('Жезл: выписывает квитанцию за проезд на красный и не трогает на зелёный', () => {
  const { r, join } = mkRoom();
  const a = join('A');
  run(r, 0.2);
  const car = r.garage.cars[0];
  assert.ok(car, 'есть машина на поверхности');
  car.seats[0] = a.id;
  // зелёный свет (tick ~ 0..42 с)
  assert.equal(trafficState(r.now() / 1000), 'green');
  car.s = { ...car.s, x: TRAFFIC_POS[0], z: TRAFFIC_POS[1], vx: 5, vz: 0 };
  run(r, 0.4);
  assert.equal(a.inv.prewar_fine ?? 0, 0, 'на зелёный штрафа нет');

  // перематываем тики до красного света (55 с)
  r.tick = 55 * 30;
  assert.equal(trafficState(r.now() / 1000), 'red');
  car.s = { ...car.s, x: TRAFFIC_POS[0], z: TRAFFIC_POS[1], vx: 5, vz: 0 };
  run(r, 0.4);
  assert.equal(a.inv.prewar_fine, 1, 'на красный Жезл выписал квитанцию');
});

test('часы скачком (time 15 с утра) не включают пропущенную полуденную сирену: гуль сразу идёт на игрока', () => {
  const { r, join } = mkRoom();
  const a = join('A');
  a.s = { ...a.s, x: 460, z: 95 };
  r.setWorldTime(10 * 60); run(r, 0.5);
  r.setWorldTime(15 * 60); run(r, 0.5);
  assert.equal(r.routine.sirenT, 0, 'сирена не должна выть после перевода часов');
  const g = r.spawnAt(ENEMIES.ghoul, 469, 95);
  run(r, 3);
  assert.ok(Math.hypot(g.x - a.s.x, g.z - a.s.z) < 3, `гуль подошёл (${Math.hypot(g.x - a.s.x, g.z - a.s.z).toFixed(1)} м)`);
});
