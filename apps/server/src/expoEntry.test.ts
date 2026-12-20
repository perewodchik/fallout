// Въезд в «Прогресс» из долины (район «ВЪЕЗД», docs/locations/progress-audit/vezd.md): сцена Серпантина — машина на глазах едет
// по эстакаде и плечам, из неё не выйти на ходу; вниз — спускается до КПП. Станция монорельса: по лестнице на платформу пешком.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, EXPO_KPP, EXPO_TOP, inPlateau, levelAt, serpDriveTime, SERP_TOP } from '@db/shared';
WorldRoom.saveDir = null;
function room() {
  const r = new WorldRoom() as any, sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  const join = (id: string) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);

test('Серпантин: машина едет по плечам на глазах, из неё не выйти; наверху — Сто первый, вниз — спуск до КПП', () => {
  const { r, join, sent } = room(); join('A'); join('B'); const a = r.players.get('A'), g = r.garage, c = g.cars[0];
  a.inv.expo_car_pass = 1; c.s = { ...c.s, x: EXPO_KPP.x - 5, z: 350, yaw: -Math.PI / 2, vx: 0, vz: 0 }; c.seats[0] = 'A'; c.seats[1] = 'B';
  run(r, 0.3);
  assert.ok(fx(sent).some((f: any) => f.k === 'serp' && f.dir === 'up' && f.car === c.id), 'всем — сцена Серпантина');
  assert.ok(c.held, 'машину ведёт сцена');
  g.toggle(a); assert.equal(g.of('A')?.[0], c, 'на ходу не выйти');
  let top = 0, maxX = 0;
  for (let t = 0; t < serpDriveTime('up') - 1; t += 0.5) { run(r, 0.5); top = Math.max(top, c.s.y); maxX = Math.max(maxX, c.s.x); assert.ok(!inPlateau(c.s.x) && levelAt(c.s.x) === 4, `в долине: ${c.s.x}`); }
  assert.ok(top > SERP_TOP - 3, `поднялась до верха: ${top}`); assert.ok(maxX > 1480, 'ехала по стене обрыва');
  assert.ok(Math.abs(a.s.x - c.s.x) < 3 && Math.abs(a.s.y - c.s.y) < 3, 'водитель едет в машине');
  run(r, 3);
  assert.ok(!c.held && inPlateau(c.s.x) && Math.hypot(c.s.x - EXPO_TOP.up.x, c.s.z - EXPO_TOP.up.z) < 3, 'наверху, на улице Сто первого');
  run(r, 6); c.s = { ...c.s, x: (EXPO_TOP.car.x0 + EXPO_TOP.car.x1) / 2, z: (EXPO_TOP.car.z0 + EXPO_TOP.car.z1) / 2 }; run(r, 2);
  assert.ok(c.held && !inPlateau(c.s.x) && c.s.y > SERP_TOP - 3, 'вниз: появилась у верхних ворот в долине');
  run(r, serpDriveTime('down'));
  assert.ok(!c.held && Math.hypot(c.s.x - EXPO_KPP.back.x, c.s.z - EXPO_KPP.back.z) < 1 && c.s.y < 1, `внизу у КПП: ${c.s.x},${c.s.z},${c.s.y}`);
});

test('станция «Выставка»: по лестнице — на платформу; по балке наверх — только с пропуском; вниз — от станции Сто первого', async () => {
  const { stairsAt, RAIL_TURN, EXPO_STATION, STATION_STAIR, PLATEAU, PLATEAU_X0, rideTime } = await import('@db/shared');
  const s = STATION_STAIR, mid = (s.z0 + s.z1) / 2;
  assert.ok(stairsAt(s.x1 - 0.3, mid, 0) < 0.6, 'низ лестницы — у земли');
  assert.ok(Math.abs(stairsAt((s.x0 + s.x1) / 2, mid, 9) - EXPO_STATION.y / 2) < 0.6, `середина лестницы: ${stairsAt((s.x0 + s.x1) / 2, mid, 9)}`);
  assert.ok(Math.abs(stairsAt(s.x0 + 0.1, mid, 9) - EXPO_STATION.y) < 0.2, 'верх лестницы — вровень с платформой');
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  a.s = { ...a.s, x: RAIL_TURN[0], z: RAIL_TURN[1] + 0.4, y: EXPO_STATION.y }; m.startUse(a, 'expo_rail_up'); run(r, 0.2);
  assert.ok(fx(sent).some((f: any) => f.k === 'deny' && /нужен пропуск/.test(f.text)) && !a.ride, 'без пропуска турникет не пускает');
  a.inv.expo_car_pass = 1; m.startUse(a, 'expo_rail_up'); run(r, rideTime('expo_rail_up') + 0.3);
  assert.ok(inPlateau(a.s.x) && Math.hypot(a.s.x - PLATEAU_X0 - PLATEAU.arriveRail[0], a.s.z - PLATEAU.arriveRail[1]) < 1.5, `наверху у станции Сто первого: ${a.s.x - PLATEAU_X0},${a.s.z}`);
  a.s = { ...a.s, x: a.s.x + 2, z: a.s.z + 0.6 }; m.startUse(a, 'expo_rail_down'); run(r, rideTime('expo_rail_down') + 0.3);
  assert.ok(!inPlateau(a.s.x) && Math.hypot(a.s.x - PLATEAU.surfRail[0], a.s.z - PLATEAU.surfRail[1]) < 1.5, `внизу у станции: ${a.s.x},${a.s.z}`);
});
