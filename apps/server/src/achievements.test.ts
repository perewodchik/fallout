// Серверные тесты системы «Заслуги» и «Находки»:
// личные и бандовые триггеры, подбор с проверкой дистанции, мета-заслуги 42/43,
// Доска позора, выбор титула в roster, хаос-мутаторы, сохранение/загрузка WorldSave и CharSave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BASE_SHAME_BOARD, BASE_TROPHY_WALL, COLLECTION_BY_ID, DEFAULT_LOOK, DEFAULT_PROFILE,
  PS, S, floorAt, type Fx, type MsgRoster,
} from '@db/shared';
import { WorldRoom } from './WorldRoom.ts';
import { Saves } from './persistence.ts';

WorldRoom.saveDir = null;

function makeRoom(ids = ['A', 'B']) {
  const r = new WorldRoom() as any;
  const fx: Fx[] = [];
  let lastRoster: MsgRoster | null = null;
  const sent = new Map<string, [string, any][]>();
  r.broadcast = (type: string, msg: any) => {
    if (type === 'fx') fx.push(...msg.fx);
    if (type === 'roster') lastRoster = msg;
  };
  r.setSimulationInterval = () => {};
  r.setPatchRate = () => {};
  r.onMessage = () => {};
  WorldRoom.noEnemies = true;
  WorldRoom.arena = false;
  WorldRoom.startStage = S.light;
  r.onCreate();
  for (const id of ids) {
    sent.set(id, []);
    const client = {
      sessionId: id,
      send: (t: string, m: any) => { sent.get(id)!.push([t, m]); },
    };
    r.onJoin(client, {
      name: id,
      heroId: `hero-${id}-12345678`,
      look: DEFAULT_LOOK,
      profile: DEFAULT_PROFILE,
    });
  }
  r.enemies = [];
  r.mission.lisa = null;
  const players = ids.map(id => r.players.get(id));
  for (const p of players) {
    p.s = { ...p.s, x: 587, z: 472, y: floorAt(587, 472), vx: 0, vy: 0, vz: 0, ground: true };
  }
  return { r, players, fx, sent, getRoster: () => lastRoster };
}

test('бандовая заслуга «Санитар года» (25 подъёмов), опыт и выбор титула в roster', () => {
  const { r, players: [a, b], fx, getRoster } = makeRoom(['A', 'B']);
  const xpBeforeA = a.xp, xpBeforeB = b.xp;
  for (let i = 0; i < 24; i++) r.achievements.onRevive(a);
  assert.equal(r.achievements.hasUnlocked(a, 'medic_of_year'), false);

  r.achievements.onRevive(a);
  r.update();
  assert.equal(r.achievements.hasUnlocked(a, 'medic_of_year'), true);
  assert.equal(r.achievements.hasUnlocked(b, 'medic_of_year'), true, 'бандовая заслуга даётся напарнику на той же локации');
  assert.equal(a.xp, xpBeforeA + 100);
  assert.equal(b.xp, xpBeforeB + 100);
  assert.ok(fx.some(f => f.k === 'ach' && f.achId === 'medic_of_year'));

  // Выбор закрытого титула — отказ
  assert.equal(r.achievements.setTitle(a, 'Картограф'), false);
  assert.equal(a.title, '');

  // Выбор открытого титула «Санитар» — виден в roster
  assert.equal(r.achievements.setTitle(a, 'Санитар'), true);
  assert.equal(a.title, 'Санитар');
  assert.equal(getRoster()?.players.find(p => p.id === 'A')?.title, 'Санитар');

  // Снятие титула
  assert.equal(r.achievements.setTitle(a, ''), true);
  assert.equal(a.title, '');
  assert.equal(getRoster()?.players.find(p => p.id === 'A')?.title, undefined);
});

test('перенос на плече 100 м за раз → «Мешок картошки» (сброс при опускании)', () => {
  const { r, players: [a, b] } = makeRoom(['A', 'B']);
  b.state = PS.Down;
  a.carrying = b.id;
  b.carriedBy = a.id;

  // Проходим 60 м и кладём — должно сброситься
  for (let i = 0; i < 30; i++) {
    a.s.x += 2;
    r.achievements.step(1 / 30);
  }
  assert.equal(r.achievements.hasUnlocked(a, 'potato_sack'), false);
  r.drop(a);
  r.achievements.step(1 / 30);

  // Снова берём и несём 104 м за раз
  b.state = PS.Down;
  a.carrying = b.id;
  b.carriedBy = a.id;
  for (let i = 0; i < 52; i++) {
    a.s.x += 2;
    r.achievements.step(1 / 30);
  }
  assert.equal(r.achievements.hasUnlocked(a, 'potato_sack'), true);
  assert.equal(r.achievements.hasUnlocked(b, 'potato_sack'), true);
});

test('Доска позора: своя граната (×3), дружеский огонь, наезд машиной (×5) и рейтинг лидеров', () => {
  const { r, players: [a, b] } = makeRoom(['A', 'B']);
  // 3 раза своя граната
  r.achievements.onSelfGrenadeDown(a);
  r.achievements.onSelfGrenadeDown(a);
  assert.equal(r.achievements.hasUnlocked(a, 'self_sapper'), false);
  r.achievements.onSelfGrenadeDown(a);
  assert.equal(r.achievements.hasUnlocked(a, 'self_sapper'), true);

  // Дружеский огонь (урона по напарнику > урона по врагам и >= 25)
  r.achievements.onEnemyDamage(a, 10);
  r.achievements.onFriendlyDamage(a, 40);
  assert.equal(r.achievements.hasUnlocked(a, 'friendly_fire'), true);

  // Наезд машиной на напарника 5 раз (для B)
  for (let i = 0; i < 5; i++) r.achievements.onCarHitMate(b);
  assert.equal(r.achievements.hasUnlocked(b, 'roller_driver'), true);

  const leaders = r.achievements.shameLeaders();
  assert.equal(leaders.length, 2);
  assert.equal(leaders[0].name, 'A');
  assert.equal(leaders[0].count, 2);
  assert.ok(leaders[0].titles.includes('Сапёр-самоучка'));
  assert.ok(leaders[0].titles.includes('Косой'));
  assert.equal(leaders[1].name, 'B');
  assert.equal(leaders[1].count, 1);
  assert.deepEqual(leaders[1].titles, ['Каток']);
});

test('радиация 600+ рад без Рад-Вона → «Лёгкие светлячка» (с Рад-Воном не даётся)', () => {
  const { r, players: [a, b] } = makeRoom(['A', 'B']);
  // Игрок A: набрал 620 рад и вылечился без Рад-Вона
  r.setRads(a, 620);
  r.setRads(a, 0);
  assert.equal(r.achievements.hasUnlocked(a, 'firefly_lungs'), true);

  // Игрок B: набрал 620 рад, использовал Рад-Вон → не засчитывается
  r.setRads(b, 620);
  r.achievements.onUseRadaway(b);
  r.setRads(b, 0);
  assert.equal(r.achievements.hasUnlocked(b, 'firefly_lungs'), false);
});

test('подбор находок по дистанции, мета-заслуги 42 («Первая находка») и 43 («Полный набор»), трофей на базе', () => {
  const { r, players: [a, b], fx } = makeRoom(['A', 'B']);
  const postcards = COLLECTION_BY_ID.postcards.items;
  const first = postcards[0];

  // Далеко от открытки → отказ
  a.s = { ...a.s, x: 587, z: 472, y: floorAt(587, 472) };
  assert.equal(r.achievements.pickup(a, first.id), false);

  // Телепортируемся к первой открытке в Убежище 156 → подбор успешен
  a.s = { ...a.s, x: first.at!.x, z: first.at!.z, y: floorAt(first.at!.x, first.at!.z) };
  assert.equal(r.achievements.pickup(a, first.id), true);
  assert.equal(r.achievements.hasUnlocked(a, 'first_find'), true, '№42 «Первая находка»');
  assert.equal(r.achievements.world.collections.postcards[first.id].by, 'A');
  // Повторный подбор тем же или другим игроком не сработает
  assert.equal(r.achievements.pickup(a, first.id), false);

  // Собираем остальные 7 открыток (последняя — на поверхности, где стоит B)
  for (const it of postcards.slice(1)) {
    a.s = { ...a.s, x: it.at!.x, z: it.at!.z, y: floorAt(it.at!.x, it.at!.z) };
    assert.equal(r.achievements.pickup(a, it.id), true);
  }
  r.update();
  assert.equal(r.achievements.hasUnlocked(a, 'full_set'), true, '№43 «Полный набор»');
  assert.equal(r.achievements.hasUnlocked(b, 'full_set'), true, 'бандовая мета-заслуга досталась B на той же локации');
  assert.ok(r.achievements.trophiesList().includes(COLLECTION_BY_ID.postcards.trophy.name));
  assert.ok(fx.some(f => f.k === 'find' && f.complete === true && f.setId === 'postcards'));
});

test('флаги Убежища 156, финалы Z14 и памятные фишки казино', () => {
  const { r, players: [a] } = makeRoom(['A']);
  r.vaults.setFlag('v156_found', true);
  assert.equal(r.achievements.hasUnlocked(a, 'ravine_voices'), true);

  r.vaults.setFlag('v156_coffee', true);
  r.vaults.setFlag('v156_soil', true);
  assert.equal(r.achievements.hasUnlocked(a, 'pie_and_truth'), true);

  r.vaults.setFlag('v156_door', 'ksenia');
  assert.equal(r.achievements.hasUnlocked(a, 'v156_council_outcomes', 'ksenia'), true);
  assert.equal(r.achievements.hasUnlocked(a, 'no_snitch'), true);
  assert.equal(r.achievements.setTitle(a, 'Смена караула'), true);

  r.legends.set('opening_outcome', 'free');
  assert.equal(r.achievements.hasUnlocked(a, 'grand_opening', 'free'), true);
  assert.equal(r.achievements.setTitle(a, 'Народный билет'), true);

  // Казино: зеро в рулетке → фишка + чистый выигрыш 10 000 → «Касса в минусе»
  r.achievements.onCasinoResult(a, 'roulette', { net: 10500, bet: 300, payout: 10800, zeroWin: true });
  assert.ok(r.achievements.world.collections.chips?.chip_orbita);
  assert.equal(r.achievements.hasUnlocked(a, 'house_in_red'), true);
  assert.equal(r.achievements.setTitle(a, 'Везунчик Выставки'), true);

  // Ночной проигрыш до нуля → «Всё на красное»
  r.worldTime = 60; // 01:00 ночи
  a.inv.caps = 0;
  a.inv.zavtra_chips = 0;
  r.achievements.onCasinoResult(a, 'roulette', { net: -100, bet: 100, payout: 0, chipsLeft: 0, capsLeft: 0 });
  assert.equal(r.achievements.hasUnlocked(a, 'all_on_red'), true);
});

test('хаос-мутаторы и читы отключают начисление заслуг; осмотр стендов базы проверяет дистанцию', () => {
  const { r, players: [a], sent } = makeRoom(['A']);
  r.achievements.setChaosDisabled(true);
  assert.equal(r.achievements.unlock(a, 'night_ford'), false);
  assert.equal(r.achievements.hasUnlocked(a, 'night_ford'), false);
  r.achievements.setChaosDisabled(false);

  a.god = true;
  assert.equal(r.achievements.unlock(a, 'night_ford'), false);
  a.god = false;
  assert.equal(r.achievements.unlock(a, 'night_ford'), true);

  // Осмотр Стены трофеев и Доски позора на базе «Атом-Ойл»
  a.s = { ...a.s, x: 300, z: 300, y: floorAt(300, 300) };
  assert.equal(r.achievements.inspectBoard(a, 'trophies'), false);
  a.s = { ...a.s, x: BASE_TROPHY_WALL.x, z: BASE_TROPHY_WALL.z, y: floorAt(BASE_TROPHY_WALL.x, BASE_TROPHY_WALL.z) };
  assert.equal(r.achievements.inspectBoard(a, 'trophies'), true);
  assert.ok(sent.get('A')!.some(([t, m]) => t === 'panel' && m.kind === 'trophies'));
  a.s = { ...a.s, x: BASE_SHAME_BOARD.x, z: BASE_SHAME_BOARD.z, y: floorAt(BASE_SHAME_BOARD.x, BASE_SHAME_BOARD.z) };
  assert.equal(r.achievements.inspectBoard(a, 'shame'), true);
  assert.ok(sent.get('A')!.some(([t, m]) => t === 'panel' && m.kind === 'shame'));
});

test('сохранение и загрузка CharSave (achievements, title) и WorldSave (achievements, collections)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-ach-test-'));
  try {
    WorldRoom.saveDir = dir;
    const { r, players: [a] } = makeRoom(['A']);
    const saves = r.saves as Saves;

    r.achievements.unlock(a, 'evsey_map');
    r.achievements.setTitle(a, 'Картограф');
    r.achievements.grantCollectionItem(a, 'pl_01');
    r.achievements.onSelfGrenadeDown(a);
    r.achievements.onSelfGrenadeDown(a);
    r.achievements.onSelfGrenadeDown(a);
    r.saveAll();

    // Поднимаем новую комнату с тем же каталогом сохранений
    const wLoaded = saves.loadWorld();
    assert.ok(wLoaded?.achievements);
    assert.ok(wLoaded?.collections?.plates?.pl_01);

    const cLoaded = saves.loadChar(a.heroId);
    assert.equal(cLoaded?.title, 'Картограф');
    assert.ok(cLoaded?.achievements?.unlocked?.evsey_map);

    const r2 = new WorldRoom() as any;
    r2.broadcast = () => {}; r2.setSimulationInterval = () => {}; r2.setPatchRate = () => {}; r2.onMessage = () => {};
    r2.onCreate();
    r2.onJoin(
      { sessionId: 'A2', send: () => {} },
      { name: 'A', heroId: a.heroId, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE },
    );
    const a2 = r2.players.get('A2');
    assert.equal(a2.title, 'Картограф');
    assert.equal(r2.achievements.hasUnlocked(a2, 'evsey_map'), true);
    assert.equal(r2.achievements.hasUnlocked(a2, 'self_sapper'), true);
    assert.equal(r2.achievements.world.collections.plates.pl_01.by, 'A');
    assert.equal(r2.achievements.shameLeaders()[0].titles[0], 'Сапёр-самоучка');
  } finally {
    WorldRoom.saveDir = null;
    rmSync(dir, { recursive: true, force: true });
  }
});
