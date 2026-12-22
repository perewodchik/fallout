// Тесты M6.5 П3: L01 «Тишина над Изделием» + механики 1 («Обезвреживание вдвоём») и 5 («Разводка питания»).
// Все 4 пути (А, Б, В, Г), раздельная видимость в дуэте, соло-таймер ×0,5, голосование перед взрывом.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import {
  DEFAULT_LOOK, DEFAULT_PROFILE, S, DEFUSE_DUO_TIME, DEFUSE_SOLO_TIME,
  wantedFlag, radResist, izdelieBombRad, makeDefusePuzzle,
} from '@db/shared';

const TECH_PROFILE = { stats: { СИЛ: 5, ВОС: 6, ВЫН: 5, ИНТ: 8, ХАР: 5, ЛОВ: 5, УДЧ: 6 }, tags: ['Наука', 'Взрывчатка', 'Ремонт'], bg: 2 };

function mkRoom() {
  const r = new WorldRoom() as any;
  const perClient = new Map<string, { type: string; data: any }[]>();
  r.broadcast = () => {};
  r.setSimulationInterval = () => {};
  r.setPatchRate = () => {};
  r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  r.onCreate();
  const join = (id: string, profile: any = TECH_PROFILE) => {
    const inbox: { type: string; data: any }[] = [];
    perClient.set(id, inbox);
    r.onJoin({ sessionId: id, send: (type: string, data: any) => inbox.push({ type, data }) }, { name: id, look: DEFAULT_LOOK, profile });
  };
  return { r, join, perClient };
}

test('П3 L01 Путь А (дуэт): раздельная видимость проводов и инструкции, 4 этапа → izdelie_bomb=dead', () => {
  const { r, join, perClient } = mkRoom();
  join('A', TECH_PROFILE); join('B', DEFAULT_PROFILE);
  const a = r.players.get('A'), b = r.players.get('B');
  r.legends.set('izdelie_permit', true);
  a.inv.yolka_board = 1;

  const seed = 424242;
  const expected = makeDefusePuzzle(seed, 'defuse');
  assert.equal(r.legends.l01.startDefuse(a, seed), true);

  const viewA = perClient.get('A')!.filter(m => m.type === 'defuse').pop()!.data;
  const viewB = perClient.get('B')!.filter(m => m.type === 'defuse').pop()!.data;
  assert.equal(viewA.role, 'tech');
  assert.ok(Array.isArray(viewA.wires) && viewA.wires.length === 4, 'техник А видит провода');
  assert.equal(viewA.manual, undefined, 'техник А НЕ видит инструкцию');
  assert.equal(viewA.timeLeft, DEFUSE_DUO_TIME);

  assert.equal(viewB.role, 'reader');
  assert.equal(viewB.wires, undefined, 'чтец Б НЕ видит провода');
  assert.ok(typeof viewB.manual === 'string' && viewB.manual.length > 10, 'чтец Б видит инструкцию');

  // Чтец не может резать провода за техника
  assert.equal(r.legends.defuse.cut(b, expected.stages[0].answer), 'ignore');

  // Ошибка штрафует время на 20 с
  const wrongWire = expected.stages[0].wires.find(w => w.id !== expected.stages[0].answer)!.id;
  assert.equal(r.legends.defuse.cut(a, wrongWire), 'err');
  assert.equal(r.legends.defuse.active.errors, 1);
  assert.ok(r.legends.defuse.active.timeLeft <= DEFUSE_DUO_TIME - 20);

  // Проходим все 4 этапа верными проводами
  for (let i = 0; i < 4; i++) {
    const res = r.legends.defuse.cut(a, expected.stages[i].answer);
    assert.equal(res, i === 3 ? 'win' : 'stage');
  }
  assert.equal(r.legends.get('izdelie_bomb'), 'dead');
  assert.ok(a.inv.caps >= 300 && a.inv.steady_hand === 1 && a.inv.reactor_card === 1);
  assert.equal(izdelieBombRad(750, -18, r.legends.get('izdelie_bomb')), 0);
});

test('П3 L01 соло: видит провода и инструкцию с таймером ×0,5; 3 ошибки дают розыск', () => {
  const { r, join, perClient } = mkRoom();
  join('A', TECH_PROFILE);
  const a = r.players.get('A');
  r.legends.set('izdelie_permit', true);
  a.inv.yolka_board = 1;

  const seed = 777;
  const puz = makeDefusePuzzle(seed, 'defuse');
  assert.equal(r.legends.l01.startDefuse(a, seed), true);
  const view = perClient.get('A')!.filter(m => m.type === 'defuse').pop()!.data;
  assert.equal(view.role, 'solo');
  assert.equal(view.timeLeft, DEFUSE_SOLO_TIME);
  assert.ok(view.wires && view.manual, 'в соло видны и провода, и инструкция');

  // 3 ошибки подряд → провал и розыск в Изделии (без уничтожения посёлка)
  const wrong = puz.stages[0].wires.find(w => w.id !== puz.stages[0].answer)!.id;
  assert.equal(r.legends.defuse.cut(a, wrong), 'err');
  assert.equal(r.legends.defuse.cut(a, wrong), 'err');
  assert.equal(r.legends.defuse.cut(a, wrong), 'fail');
  assert.ok(r.mission.flags[wantedFlag('izdelie')], '3 ошибки поднимают розыск');
  assert.notEqual(r.legends.get('izdelie_bomb'), 'blown');
});

test('П3 L01 Путь Б: голосование дуэта (нет — отмена; оба за — взрыв, Риза Света +50% рад-защиты)', () => {
  const { r, join } = mkRoom();
  join('A', TECH_PROFILE); join('B', DEFAULT_PROFILE);
  const a = r.players.get('A'), b = r.players.get('B');

  // Голосование, где напарник против → отмена
  assert.equal(r.legends.l01.startBlowVote(a), true);
  r.legends.l01.castBlowVote(b, false);
  assert.equal(r.legends.l01.vote, null);
  assert.equal(r.legends.defuse.active, null);

  // Оба «ЗА» → запуск режима подключения детонатора
  const seed = 9991;
  const puz = makeDefusePuzzle(seed, 'arm');
  assert.equal(r.legends.l01.startBlowVote(a), true);
  r.legends.l01.castBlowVote(b, true, seed);
  assert.ok(r.legends.defuse.active && r.legends.defuse.active.puzzle.mode === 'arm');
  for (let i = 0; i < 4; i++) r.legends.defuse.cut(a, puz.stages[i].answer);

  assert.equal(r.legends.get('izdelie_bomb'), 'blown');
  assert.equal(r.legends.get('witnesses_ally'), true);
  assert.ok(a.inv.caps >= 500 && a.inv.light_robe === 1);
  assert.ok(radResist(a.profile, { robe: true }) >= 0.6, 'Риза Света даёт +50% защиты от радиации');
  assert.ok(izdelieBombRad(750, -18, 'blown') >= 10, 'стеклянная воронка сильно фонит');
});

test('П3 L01 Путь В: разводка питания «Солнце-2» (бюджет 10 МВт и порядок) → izdelie_bomb=sun', () => {
  const { r, join } = mkRoom();
  join('A', DEFAULT_PROFILE);
  const a = r.players.get('A');
  a.inv.reactor_card = 1;
  assert.equal(r.legends.l01.startSunPower(a), true);

  // Попытка включить 2-й контур раньше 1-го → отказ
  assert.equal(r.legends.power.toggle(a, 'pump'), false);
  // Попытка перегрузить шину без отключения лишних линий (уже 5 МВт: old_lights 3 + vent_aux 2)
  assert.equal(r.legends.power.toggle(a, 'cool'), true);  // 5+3 = 8
  assert.equal(r.legends.power.toggle(a, 'pump'), true);  // 8+2 = 10
  assert.equal(r.legends.power.toggle(a, 'core'), false); // 10+4 = 14 > 10 → перегрузка!

  // Отключаем лишние линии и запускаем контуры по порядку
  assert.equal(r.legends.power.toggle(a, 'old_lights'), true); // 10-3 = 7
  assert.equal(r.legends.power.toggle(a, 'vent_aux'), true);   // 7-2 = 5
  assert.equal(r.legends.power.toggle(a, 'core'), true);       // 5+4 = 9
  assert.equal(r.legends.power.toggle(a, 'grid'), true);       // 9+1 = 10 → решено!

  assert.equal(r.legends.get('izdelie_bomb'), 'sun');
  assert.equal(r.legends.get('sun2_keycard'), true);
  assert.ok(a.inv.caps >= 80);
  assert.ok(r.legends.delayed.some((e: any) => e.id === 'l01_sun_pay'), 'запланированы выплаты от растущего посёлка');
});

test('П3 L01 Путь Г: 10 игровых дней без решения → самопроизвольный взрыв посёлка', () => {
  const { r, join } = mkRoom();
  join('A', DEFAULT_PROFILE);
  const a = r.players.get('A');
  r.setWorldTime(10 * 60, 1);
  // Прошли мимо — срок не идёт; заговорили с Лаптевым → стартует 10-дневный таймер
  a.s = { ...a.s, x: 765.6, z: 4 };
  r.legends.step(r.worldDay, r.worldTime);
  assert.ok(!r.legends.get('izdelie_bomb'));
  r.mission.openDialog(a, 'laptev');
  assert.equal(r.legends.get('izdelie_bomb'), 'sleep');

  // День 10 (через 9 дней) — предупреждение DJ, ещё не взорвалось
  r.setWorldTime(10 * 60 + 1, 10);
  r.legends.step(r.worldDay, r.worldTime);
  assert.equal(r.legends.get('izdelie_bomb'), 'sleep');
  assert.ok(r.fx.some((x: any) => x.k === 'say' && x.who.includes('Лёня')));

  // День 11 (через 10 дней) — взрыв по Пути Г
  r.setWorldTime(10 * 60 + 1, 11);
  r.legends.step(r.worldDay, r.worldTime);
  assert.equal(r.legends.get('izdelie_bomb'), 'blown');
  assert.equal(r.legends.get('izdelie_expired'), true);
});
