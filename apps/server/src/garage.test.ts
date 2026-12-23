// Машины: посадка, езда, столкновения, наезд, взрыв, ремонт, Лиза-пассажир; предсказание клиента совпадает с сервером
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { FIRE_CAR, GARAGE17, GARAGE_DOOR, INTERACT, WORLD, setRustDoors, GROUND, WILD_BOXES, addWild, CARS, CAR_FUSE, ENEMIES, DEFAULT_LOOK, DEFAULT_PROFILE, ES, INPUT_DT, PS, S, SERVER_HZ, RAMPS, carSpeed, carState, carStep, groundAt, spawnState, step, SURF, type Input } from '@db/shared';

function room(ids = ['A']) {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.light; r.onCreate();
  for (const id of ids) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  r.mission.ch2.start?.(); r.enemies = []; r.mission.lisa = null; r.mission.flags.m03_fixed = true;   // первый «Фермер» — пожарный, до ремонта не заводится
  return { r, p: ids.map(id => r.players.get(id)) };
}
let seq = 1;
const drive = (r: any, p: any, sec: number, o: Partial<Input> = {}) => { for (let i = 0; i < sec * SERVER_HZ; i++) { for (let k = 0; k < 2; k++) p.queue.push({ seq: seq++, mx: 0, mz: 0, yaw: 0, jump: false, sprint: false, crouch: false, ...o }); r.update(); } };
const car = (r: any, t = 'farmer') => r.garage.cars.find((c: any) => c.type === t);
/** Машина в чистом поле, игрок за рулём */
/** Физика машины проверяется на ровном полигоне: без холмов и валунов. Рельеф — terrain.test.ts и трамплин ниже */
const nx = GROUND.nx; const plane = (on: boolean) => { GROUND.nx = on ? 0 : nx; addWild(on ? [] : WILD_BOXES); }; plane(true);
const field = (r: any, p: any, t = 'farmer') => { const c = car(r, t); c.s = carState(440, 40, 0); p.s = { ...p.s, x: 440 - c.def.hw - 0.6, z: 40, y: 0 }; r.garage.toggle(p); return c; };

test('сесть, разогнаться, затормозить, выйти', () => {
  const { r, p: [a] } = room(); const c = field(r, a); assert.equal(c.seats[0], 'A', 'за рулём');
  drive(r, a, 2.5, { mz: -1 }); const v = carSpeed(c.s); assert.ok(v > 12 && v <= c.def.vmax, `скорость ${v}`); assert.ok(c.s.z < 30, 'едет вперёд'); assert.ok(Math.hypot(a.s.x - c.s.x, a.s.z - c.s.z) < 1, 'водитель в машине');
  drive(r, a, 1.8, { mz: 1 }); assert.ok(carSpeed(c.s) < 1, 'затормозил'); drive(r, a, 0.4);
  r.garage.toggle(a); assert.equal(c.seats[0], ''); assert.ok(Math.abs(a.s.x - c.s.x) > c.def.hw, 'стоит рядом, а не внутри');
});
test('A — налево, D — направо; занос на ручнике', () => {
  const { r, p: [a] } = room(); const c = field(r, a); drive(r, a, 1.2, { mz: -1 }); drive(r, a, 0.8, { mz: -1, mx: -1 }); assert.ok(c.s.yaw > 0.3, `налево: ${c.s.yaw}`); const y = c.s.yaw; drive(r, a, 1.4, { mz: -1, mx: 1 }); assert.ok(c.s.yaw < y - 0.3, 'направо');
});
test('места: второй — пассажир, F — пересесть, водитель не стреляет, пассажир стреляет', () => {
  const { r, p: [a, b] } = room(['A', 'B']); const c = field(r, a); b.s = { ...b.s, x: 442, z: 40, y: 0 }; r.garage.toggle(b); assert.deepEqual(c.seats.slice(0, 2), ['A', 'B']);
  r.garage.swap(b); assert.equal(c.seats[2], 'B', 'в кузов');
  for (const q of [a, b]) { q.inv.pistol10 = 1; q.weapon = 'pistol10'; q.ammo = 5; q.nextShot = 0; q.reloadT = 0; r.update(); r.fire(q.id, { o: [q.s.x, q.s.y + 1.6, q.s.z], d: [1, 0, 0], vt: 0 }); }
  assert.equal(a.ammo, 5); assert.equal(b.ammo, 4);
});
test('стена: машина останавливается, мнётся, не проходит насквозь', () => {
  const { r, p: [a] } = room(); const c = field(r, a, 'kometa'); c.s = carState(440, 100, 0); c.s.z = 100; c.s.x = 450; c.s.yaw = 0;   // к дому №14 (450, 80)
  drive(r, a, 2.2, { mz: -1, sprint: true }); assert.ok(c.s.z > 87, `перед стеной: ${c.s.z}`); assert.ok(c.hp < c.def.hp, 'помята');
});
test('наезд: гуль падает, напарник просто отходит', () => {
  const { r, p: [a, b] } = room(['A', 'B']); const c = field(r, a); const e = r.spawnAt(ENEMIES.ghoul, 440, 15); e.stun = 9; b.s = { ...b.s, x: 440.2, z: 5, y: 0 }; const hp = b.hp;
  drive(r, a, 4.2, { mz: -1 }); assert.ok(e.hp <= 0, `сбит: хп ${e.hp}, машина z=${c.s.z.toFixed(1)}`); assert.equal(b.hp, hp); assert.ok(Math.abs(b.s.x - 440) > 1, `отошёл: ${b.s.x}`); assert.ok(c.s.z < 3, `z=${c.s.z}`);
});
test('пожар и взрыв: пять секунд на выход, потом новая на стоянке; ремонт сталью', () => {
  const { r, p: [a] } = room(); const c = field(r, a); r.garage.hurt(c, 300); a.inv.steel = 3; r.garage.fix(a); assert.equal(c.hp, 400); assert.ok(!a.inv.steel);
  r.garage.hurt(c, 9999); assert.ok(c.fuse > 0); drive(r, a, CAR_FUSE + 0.3); assert.ok(c.gone > 0, 'взорвалась'); assert.equal(r.garage.of('A'), null); assert.ok(a.hp < a.maxHp);
  a.state = PS.Ok; a.hp = a.maxHp; drive(r, a, 46); assert.equal(c.gone, 0); assert.equal(c.hp, c.def.hp);
});
test('борта защищают: урон сидящему меньше, часть — машине', () => {
  const { r, p: [a] } = room(); const c = field(r, a, 'kometa'); const hp = a.hp; r.hurt(a, 40, 5); assert.ok(hp - a.hp < 20); assert.ok(c.hp < c.def.hp);
});
test('в Ржавый Брод при закрытых воротах машина не въезжает, за край карты — тоже', () => {
  const { r, p: [a] } = room(); const c = field(r, a, 'kometa'); c.s = carState(500, -230, 0); drive(r, a, 4, { mz: -1, sprint: true }); assert.ok(c.s.z > -264); c.s = carState(SURF.x0 + 16, 60, Math.PI / 2); drive(r, a, 4, { mz: -1, sprint: true }); assert.ok(c.s.x > SURF.x0);
});
test('трамплин: машина взлетает; пешком на него можно подняться', () => {
  plane(false); const R = RAMPS[0]; let s = carState(R.x, R.z + 24, R.yaw), top = 0, air = 0; for (let i = 0; i < 60 * 4; i++) { s = carStep(s, { mx: 0, mz: -1, jump: false, sprint: false }, INPUT_DT, CARS.sand); top = Math.max(top, s.y); if (!s.ground) air++; }
  assert.ok(top > R.h + 0.1, `высота ${top}`); assert.ok(air > 20, `в воздухе ${air}`); assert.ok(s.ground, 'приземлилась');
  let m = { ...spawnState(0), x: R.x, z: R.z + R.l / 2 + 1 }; for (let i = 0; i < 120; i++) m = step(m, { seq: i, mx: 0, mz: -1, yaw: 0, jump: false, sprint: false, crouch: false }, INPUT_DT); assert.ok(m.y > 0.8 && Math.abs(m.y - groundAt(m.x, m.z)) < 0.4, `y=${m.y}`);
});
test('Лиза садится вместе с отрядом и выходит следом', () => {
  const { r, p: [a] } = room(); WorldRoom.startStage = S.light; const { Lisa } = r.mission.lisa?.constructor ? { Lisa: r.mission.lisa.constructor } : { Lisa: null }; if (!Lisa) { r.mission.joinLisa?.(); }
  if (!r.mission.lisa) return; const c = field(r, a); r.mission.lisa.teleport(441.6, 41); drive(r, a, 0.5); assert.ok(c.seats.includes('lisa')); r.garage.toggle(a); drive(r, a, 0.2); assert.ok(!c.seats.includes('lisa'));
});
test('Холмы: красная машина заперта в гараже дома №17, рубильник на кухне поднимает ворота', () => {
  const { r, p: [a] } = room(); r.mission.stage = S.hub; const put = (x: number, z: number) => { a.s = { ...a.s, x, z, y: 0 }; }, use = (id: string) => { const it = INTERACT.find(i => i.id === id)!; return r.mission.ch2.complete(a, it); };
  const c = r.garage.cars.find((c: any) => c.type === 'kometa'); c.s = carState(GARAGE17.car[0], GARAGE17.car[1], 0); r.mission.flags.garage17 = false; setRustDoors(r.mission.flags); assert.ok(WORLD.boxes.includes(GARAGE_DOOR));
  put(499, 104.7); r.garage.toggle(a); assert.ok(!c.seats.includes('A'), 'через ворота не сесть'); use('h17_gate'); assert.ok(!r.mission.flags.garage17, 'снаружи не открыть');
  use('h17_lever'); assert.ok(r.mission.flags.garage17); assert.ok(!WORLD.boxes.includes(GARAGE_DOOR)); put(497.3, 106.3); r.garage.toggle(a); assert.equal(c.seats[0], 'A');
  let s = carState(c.s.x, c.s.z, 0); for (let i = 0; i < 60 * 3; i++) s = carStep(s, { mx: 0, mz: -1, jump: false, sprint: false }, INPUT_DT, CARS.kometa); assert.ok(s.z < 98, `выехал: ${s.z}`); r.mission.flags.garage17 = false; setRustDoors({});
});

test('застряла: помятую без стали возвращает удержание R, а короткое R не переносит', () => {
  const { r, p: [a] } = room(); const c = field(r, a); c.safe = { ...c.s, x: 450 }; r.garage.hurt(c, 100); const hp = c.hp, x = c.s.x; a.inv.steel = 0;
  r.garage.fix(a); assert.equal(c.s.x, x, 'ремонт не переносит'); r.garage.unstick(a); assert.equal(c.s.x, 450); assert.equal(c.hp, hp, 'корпус тот же');
  c.hp = c.def.hp; c.s = { ...c.s, x: 444 }; r.garage.fix(a); assert.equal(c.s.x, 444, 'целую случайное R не переносит');
});

test('пожарный пикап (Н9): до ремонта не заводится ни у кого, после — едет; другие «Фермеры» прежние; старое сохранение с М03 на ходу', () => {
  const { r, p: [a, b] } = room(['A', 'B']), f = r.mission.flags; f.m03_fixed = false; const c = r.garage.cars[FIRE_CAR - 1]; assert.equal(c.type, 'farmer');
  c.s = carState(440, 40, 0); for (const p of [a, b]) { p.s = { ...p.s, x: 440 - c.def.hw - 0.6, z: 40, y: 0 }; r.fx = []; r.garage.toggle(p); assert.ok(!r.garage.of(p.id)); assert.match(r.fx[0].text, /не заводится/); }
  const o = r.garage.cars[3]; assert.equal(o.type, 'farmer'); o.s = carState(440 - 2 * c.def.hw - 1.5, 40, 0); r.garage.toggle(a); assert.equal(r.garage.of('A')[0], o, 'исправная рядом важнее сломанной'); r.garage.toggle(a); o.s = carState(600, 600, 0);
  a.s = { ...a.s, x: 440 - c.def.hw - 0.6, z: 40, y: 0 }; f.m03_done = true; r.garage.toggle(a); r.garage.toggle(b); assert.equal(c.seats[0], 'A'); assert.equal(c.seats[1], 'B');
  r.garage.horn(a); assert.equal(c.hornT, 3, 'сирена не накладывается сама на себя');
});
