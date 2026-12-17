// Сценарий M01 целиком: код → Хват (убеждение и бой) → дверь с волнами → выход; вайп и чекпоинт.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;   // тесты не пишут сохранения на диск
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, PS, ES, WORLD, INTERACT, DOOR_TIME, STAT_KEYS, S, levelAt, rideTime } from '@db/shared';

function room(start: number = S.code) {
  const r = new WorldRoom() as any;
  const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = start; r.onCreate();
  const join = (id: string, profile = DEFAULT_PROFILE) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const at = (r: any, id: string, itemId: string) => { const it = INTERACT.find(i => i.id === itemId)!; const p = r.players.get(id); p.s = { ...p.s, x: it.x + 0.2, z: it.z }; return p; };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
// Красноречие при ХАР 10: 2 + 20 + ⌈УДЧ/2⌉ + профильный 15 + ⌈6/2⌉ = 40 (сумма характеристик — ровно 40, иначе сервер выдаст случайный ПРОФИЛЬ)
const TALKER = { stats: { СИЛ: 4, ВОС: 5, ВЫН: 5, ИНТ: 6, ХАР: 10, ЛОВ: 4, УДЧ: 6 }, tags: ['Красноречие', 'Наука', 'Взлом'], bg: 2 };

test('полный проход: терминал → убеждение Хвата → дверь → выход', () => {
  const { r, join, sent } = room(); join('A', TALKER); join('B');
  const m = r.mission;
  assert.equal(m.stage, S.code);
  at(r, 'A', 'office_term'); m.startUse(r.players.get('A'), 'office_term');
  assert.ok(m.hack?.open, 'открылся «Подбор слова»'); m.guess(r.players.get('A'), m.hack.password); run(r, 0.1);
  assert.ok(m.flags.code); assert.equal(m.stage, S.hvat);
  assert.ok(r.enemies.some((e: any) => e.def.id === 'hvat' && e.passive), 'Хват на посту');
  at(r, 'A', 'hvat'); m.startUse(r.players.get('A'), 'hvat');
  assert.equal(m.hvat, 'talk');
  m.choose(r.players.get('A'), 1);                       // Красноречие 40 (0 — реплика Лизы, только если она с вами)
  run(r, 4.5);
  assert.equal(m.hvat, 'surrender'); assert.equal(m.stage, S.door);
  run(r, 20);
  assert.equal(r.enemies.filter((e: any) => e.state !== ES.Dead && !e.def.robot).length, 0, `охрана ушла (турели остаются): ${r.enemies.map((e: any) => `${e.x.toFixed(1)},${e.z.toFixed(1)}`).join(' ')}`);
  // дверь: без кода терминала рычаг не работает
  at(r, 'B', 'lever'); m.startUse(r.players.get('B'), 'lever');
  run(r, 0.05); assert.ok(fx(sent).some((f: any) => f.k === 'deny'));
  at(r, 'A', 'door_term'); m.startUse(r.players.get('A'), 'door_term'); run(r, 1.7);
  assert.ok(m.flags.unlocked);
  WorldRoom.noEnemies = true;
  const b = at(r, 'B', 'lever'); m.startUse(b, 'lever');
  const GOD = r.hurt; r.hurt = () => {};                  // волны охраны есть, но этот тест — про сценарий
  run(r, DOOR_TIME * 0.5);
  assert.ok(m.door > 0.4 && m.door < 0.6, `дверь ${m.door}`);
  assert.ok(r.enemies.length >= 4, 'волны охраны пошли');
  b.use = null; run(r, 2); const d1 = m.door; assert.ok(d1 < 0.5, 'без рычага закрывается');
  m.startUse(b, 'lever'); run(r, DOOR_TIME * 0.7);
  assert.equal(m.stage, S.exit); assert.ok(WORLD.doorOpen, 'проём открыт');
  r.hurt = GOD; r.enemies = [];
  for (const p of r.players.values()) p.s = { ...p.s, x: 0, z: -23 };
  run(r, 0.2);
  assert.ok(m.done, 'миссия пройдена'); assert.equal(m.done.stats.length, 2);
});

test('Хват: провал проверки — бой; убит — дальше к двери', () => {
  const { r, join } = room(); join('A'); join('B');
  const m = r.mission; m.flags.code = true; m.setStage(S.hvat);
  at(r, 'A', 'hvat'); m.startUse(r.players.get('A'), 'hvat');
  m.choose(r.players.get('A'), 1); run(r, 4.5);         // у A Красноречие ниже 40
  assert.equal(m.hvat, 'fight');
  assert.ok(r.enemies.every((e: any) => !e.passive));
  const hv = r.enemies.find((e: any) => e.def.id === 'hvat');
  r.damageEnemy(r.players.get('A'), hv, 9999, 'торс', false);
  assert.equal(m.hvat, 'dead'); assert.equal(m.stage, S.door);
});

test('выстрел по стоящей охране начинает бой', () => {
  const { r, join } = room(); join('A');
  const m = r.mission; m.flags.code = true; m.setStage(S.hvat);
  const g = r.enemies.find((e: any) => e.def.id === 'guard');
  r.damageEnemy(r.players.get('A'), g, 5, 'торс', false);
  assert.equal(m.hvat, 'fight');
});

test('сейф без навыка — грубо и с тревогой; без навыка у терминала — отказ', () => {
  const { r, join, sent } = room();
  const weak = { stats: { СИЛ: 10, ВОС: 1, ВЫН: 10, ИНТ: 2, ХАР: 1, ЛОВ: 8, УДЧ: 8 }, tags: ['Рукопашный бой', 'Вождение', 'Тяжёлое оружие'], bg: 1 };
  join('A', weak);
  const m = r.mission;
  at(r, 'A', 'office_term'); m.startUse(r.players.get('A'), 'office_term');
  run(r, 0.05); assert.ok(fx(sent).some((f: any) => f.k === 'deny' && /Наука 25/.test(f.text)));
  at(r, 'A', 'office_safe'); m.startUse(r.players.get('A'), 'office_safe');
  assert.ok(m.alarm); assert.ok(r.enemies.length >= 2, 'охрана на тревогу');
  r.hurt = () => {};
  run(r, 10.5);
  assert.equal(m.stage, S.hvat);
});

test('вайп: все лежат — стадия начинается заново с чекпоинта', () => {
  const { r, join } = room(); join('A'); join('B');
  const m = r.mission; m.flags.code = true; m.flags.unlocked = true; m.setStage(S.door); m.door = 0.5;
  for (const p of r.players.values()) r.hurt(p, 9999, 1);
  run(r, 3.5);
  assert.equal(m.wipe, 1); assert.equal(m.door, 0); assert.equal(m.stage, S.door);
  assert.ok([...r.players.values()].every((p: any) => p.state === PS.Ok && p.hp === p.maxHp));
});

test('«Подбор слова»: подсказки совпадений, только взламывающий, блокировка после 4 промахов', () => {
  const { r, join, sent } = room(); join('A', TALKER); join('B');
  const m = r.mission, a = r.players.get('A'), b = at(r, 'B', 'office_term');
  at(r, 'A', 'office_term'); m.startUse(a, 'office_term');
  const h = m.hack, wrong = h.words.filter((w: string) => w !== h.password && !h.removed.includes(w));
  const pub = sent.filter(([t]) => t === 'hack').at(-1)[1];
  assert.equal(pub.password, undefined, 'пароль не уходит клиентам');
  m.guess(b, wrong[0]); assert.equal(h.log.length, 0, 'напарник только подсказывает');
  for (let i = 0; i < 3; i++) m.guess(a, wrong[i]);
  assert.equal(h.tries, 1); assert.ok(h.log.every((l: any) => l.like < h.len));
  m.guess(a, wrong[3]);
  assert.equal(m.hack, null); assert.ok(m.hackLockUntil > m.t);
  m.startUse(a, 'office_term'); assert.equal(m.hack, null, 'заблокирован');
  run(r, 16); m.startUse(a, 'office_term'); assert.ok(m.hack?.open, 'снова можно');
});

test('соло: рычаг на клине — дверь открывается без удержания, в 1,5 раза дольше', () => {
  const { r, join } = room(); join('A');
  const m = r.mission; m.flags.code = true; m.flags.unlocked = true; m.setStage(S.door);
  r.hurt = () => {};
  const a = at(r, 'A', 'lever'); m.startUse(a, 'lever'); run(r, 0.1); a.use = null;
  run(r, DOOR_TIME); assert.ok(m.door > 0.6 && m.door < 0.7, `дверь ${m.door}`);
  run(r, DOOR_TIME * 0.6); assert.equal(m.stage, S.exit);
});

test('«Отмычка»: верный угол уходит только вскрывающему, сломанная шпилька тратится, открыл — код', () => {
  const { r, join } = room(); join('A', TALKER);
  const m = r.mission, a = at(r, 'A', 'office_safe');
  const got: any[] = []; a.client.send = (t: string, msg: any) => got.push([t, msg]);
  m.startUse(a, 'office_safe');
  const pk = got.find(([t]) => t === 'pick')?.[1];
  assert.ok(pk?.open && Number.isFinite(pk.sweet) && pk.zone > 5, 'мини-игра открыта');
  m.pickResult(a, 'break'); assert.equal(a.inv.pins, 2);
  m.pickResult(a, 'ok'); assert.ok(m.flags.code); assert.equal(m.stage, S.hvat);
});

test('начало главы: серверная → лестница → свои комнаты (только свой шкафчик) → доктор → вентиляция с подсадкой', () => {
  const { r, join, sent } = room(S.alarm); join('A', TALKER); join('B');
  const m = r.mission, a = r.players.get('A'), b = r.players.get('B');
  assert.equal(m.stage, S.alarm); assert.ok(!a.inv.pistol10, 'без оружия');
  assert.ok(r.enemies.length >= 2 && r.enemies.every((e: any) => e.def.id === 'guardb'), 'охрана с дубинками в тоннеле');
  r.fire('A', { o: [72, 1.6, 11], d: [1, 0, 0], vt: r.now() }); run(r, 0.05);
  assert.ok(!fx(sent).some((f: any) => f.k === 'shot'), 'без пистолета не стрелять');
  r.enemies = [];
  for (const id of ['A', 'B']) { const p = at(r, id, 'stairs3'); m.startUse(p, 'stairs3'); }
  run(r, 0.5); assert.ok(a.ride && a.s.x < 110 && m.stage === S.alarm, 'ещё поднимаемся по ступеням');
  run(r, rideTime('stairs3')); assert.equal(a.ride, null);
  assert.equal(m.stage, S.rooms); assert.ok(a.s.x > 130, 'на жилом уровне');
  // чужой шкафчик не даёт ничего, свой — пистолет; появляется охрана
  a.s = { ...a.s, x: 162.6, z: 4.5 }; r.loot('A', 'room_b2'); assert.ok(!a.inv.pistol10, 'Б2 — комната Маши');
  a.s = { ...a.s, x: 144.6, z: 4.5 }; r.loot('A', 'room_a1'); assert.equal(a.inv.pistol10, 1);
  assert.ok(m.flags.l2guards && r.enemies.some((e: any) => e.def.id === 'guard'));
  r.enemies = [];
  b.s = { ...b.s, x: 162.6, z: 4.5 }; r.loot('B', 'room_b2'); run(r, 0.1);
  // браслет — отдельное дело: без него стадия не закончится; чужой не надеть, второй раз не взять
  assert.equal(m.stage, S.rooms, 'снаряжение есть, браслетов нет');
  a.s = { ...a.s, x: 162.1, z: 7.6 }; r.loot('A', 'pip_b2'); assert.ok(!a.inv.pulse3, 'браслет Маши на чужой руке не работает');
  a.s = { ...a.s, x: 144.1, z: 7.6 }; r.loot('A', 'pip_a1'); r.loot('A', 'pip_a1'); assert.equal(a.inv.pulse3, 1); run(r, 0.1); assert.equal(m.stage, S.rooms, 'ждём второго');
  b.s = { ...b.s, x: 162.1, z: 7.6 }; r.loot('B', 'pip_b2'); run(r, 0.1);
  assert.equal(m.stage, S.med);
  // доктор: ключ-карта, стимуляторы, Лиза с нами
  at(r, 'A', 'doctor'); m.startUse(a, 'doctor'); m.choose(a, 0); run(r, 4.5);
  assert.equal(m.stage, S.path); assert.ok(m.flags.keycard && m.flags.lisa); assert.ok(b.inv.card77 >= 1); assert.ok(b.inv.stim >= 2);
  // вентиляция: одному не залезть — он подсаживает; второй лезет; лестница — первый тоже может
  at(r, 'A', 'vent'); m.startUse(a, 'vent'); assert.equal(a.use?.how, 'boost');
  at(r, 'B', 'vent'); m.startUse(b, 'vent'); run(r, rideTime('vent') + 0.1);
  assert.ok(levelAt(b.s.x) === 1 && b.s.z > 11.4, 'Маша в офисе смотрителя'); assert.ok(m.flags.ladder);
  assert.equal(m.stage, S.code);
});

test('лифт: нужна ключ-карта, на уровне 1 встречает охрана', () => {
  const { r, join, sent } = room(S.path); join('A');
  const m = r.mission, a = at(r, 'A', 'lift2');
  m.startUse(a, 'lift2'); run(r, 0.05); assert.ok(fx(sent).some((f: any) => f.k === 'deny' && /ключ-карта/.test(f.text)));
  m.flags.keycard = true; m.startUse(a, 'lift2'); run(r, 1.4 + rideTime('lift2'));
  assert.equal(m.stage, S.code); assert.ok(m.flags.liftAlarm); assert.ok(r.enemies.filter((e: any) => e.def.id === 'guard').length >= 2);
  // реплика Лизы для Хвата (её проверяет lisa.test.ts) — только когда сама Лиза рядом: флага мало
  r.enemies = []; m.flags.lisa = true; m.flags.code = true; m.setStage(S.hvat);
  at(r, 'A', 'hvat'); m.startUse(a, 'hvat'); assert.equal(m.flags.lisaNear, false);
  m.choose(a, 0); run(r, 0.1); assert.equal(m.hvat, 'talk', 'реплика недоступна');
});

test('отставший напарник поднимается по лестнице в вентиляции и после смены стадии', () => {
  const { r, join } = room(S.path); join('A'); join('B');
  const m = r.mission, a = at(r, 'A', 'vent'), b = at(r, 'B', 'vent');
  m.startUse(a, 'vent'); m.startUse(b, 'vent'); run(r, rideTime('vent') + 0.1);
  assert.equal(m.stage, S.code);
  m.startUse(a, 'vent'); run(r, rideTime('vent') + 0.1); assert.ok(levelAt(a.s.x) === 1, 'Вася тоже наверху');
});

test('телефон — экран браслета: видит инвентарь хозяина, применяет стимулятор за него, чужой ключ не подходит', () => {
  const { r, join, sent } = room(S.med); join('A', TALKER); join('B'); const a = r.players.get('A'), b = r.players.get('B');
  assert.ok(a.inv.pulse3 && a.pipKey && a.pipKey !== b.pipKey, 'ключ у каждого свой');
  const got: [string, any][] = [], phone: any = { sessionId: 'ph', send: (t: string, m: any) => got.push([t, m]), leave: () => {} };
  assert.throws(() => r.onJoin(phone, { pip: 'ffff' })); r.onJoin(phone, { pip: a.pipKey });
  assert.equal(r.players.size, 2, 'телефон — не житель'); assert.equal(got.find(([t]) => t === 'hello')?.[1].id, 'A'); assert.equal(got.find(([t]) => t === 'inv')?.[1].items, a.inv);
  a.hp = 10; a.inv.stim = 2; got.length = 0; r.useItem(r.who(phone), 'stim'); run(r, 2.5);
  assert.equal(a.inv.stim, 1); assert.ok(a.hp > 40); assert.equal(got.find(([t]) => t === 'inv')?.[1].items.stim, 1, 'телефон сразу видит расход');
  assert.equal(b.inv.stim, r.players.get('B').inv.stim);
  // второй телефон вытесняет первый; хозяин вышел — телефон отключён
  let off = 0; phone.leave = () => off++; const ph2: any = { sessionId: 'p2', send() {}, leave: () => off++ }; r.onJoin(ph2, { pip: a.pipKey }); assert.equal(off, 1); assert.equal(r.phones.size, 1);
  r.onLeave({ sessionId: 'A' }); assert.equal(off, 2); assert.equal(r.phones.size, 0); void sent;
});
