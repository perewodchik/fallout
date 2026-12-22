// Сюжетные задания до города «Прогресс» (M03, M06, M07, M08), последствия M11 и правки аудита (L01, L03, L06).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import {
  DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, ES, INTERACT, M03_AT, M06_AT, M07_AT, M07_RACE_POINTS,
  M08_AT, S, SERVER_HZ, STATION, STORY_DIALOGS, STORY_INTERACT, WORLD, cellCenter, chapter2Goal,
  type Interactable,
} from '@db/shared';
import { L03_CASE } from '../../../packages/shared/src/legends/case.ts';

function room(names = ['A'], stage: number = S.hub) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = stage;
  const r = new WorldRoom() as any, said: string[] = [], denied: string[] = [];
  r.broadcast = (t: string, m: any) => {
    if (t === 'fx') for (const f of m.fx) {
      if (f.k === 'say') said.push(`${f.who}: ${f.text}`);
      if (f.k === 'deny') denied.push(f.text);
    }
  };
  r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const ps = names.map(id => {
    r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' });
    return r.players.get(id);
  });
  r.worldTime = 12 * 60;
  return { r, ps, p: ps[0], f: r.mission.flags as Record<string, boolean>, w: r.legends.flags, said, denied };
}
type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < Math.ceil(sec * SERVER_HZ); i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => {
  const it = INTERACT.find(i => i.id === id) as Interactable;
  assert.ok(it, `точка не найдена: ${id}`);
  put(p, it.x, it.z);
  o.r.mission.startUse(p, id);
  run(o, sec ?? (it.hold || 0) + 0.4);
};
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  const it = INTERACT.find(i => i.id === id)!;
  assert.ok(it, `NPC не найден: ${id}`);
  put(p, it.x, it.z);
  o.r.mission.startUse(p, id);
  assert.ok(o.r.mission.dlg, `диалог не открылся: ${id} (${o.denied.at(-1)})`);
  for (const t of picks) {
    const d = o.r.mission.dlg, opts = DIALOGS[d.npc][d.node].options!;
    const i = opts.findIndex(q => q.text.includes(t));
    assert.ok(i >= 0, `нет реплики "${t}" в ${d.npc}.${d.node}`);
    const was = d.node;
    o.r.mission.choose(p, i);
    assert.notEqual(o.r.mission.dlg?.node, was, `вариант не сработал: ${t}`);
  }
  if (DIALOGS[o.r.mission.dlg.npc][o.r.mission.dlg.node].end) o.r.mission.endDialog();
  else o.r.mission.dropDialog();
  run(o, 0.2);
};
const killTag = (o: R, tag: string) => {
  for (const e of [...o.r.enemies]) {
    if (e.tag === tag && e.state !== ES.Dead) {
      e.hp = 0; e.state = ES.Dead;
      o.r.mission.onEnemyKilled(e);
    }
  }
  run(o, 0.2);
};

test('данные M03–M08: все точки E свободны от стен, диалоги без тупиков', () => {
  for (const it of STORY_INTERACT) {
    const hit = WORLD.boxes.find(b => b.kind !== 'bound' && Math.abs(it.x - b.x) < b.w / 2 && Math.abs(it.z - b.z) < b.d / 2);
    assert.ok(!hit, `точка ${it.id} (${it.x}, ${it.z}) внутри препятствия ${hit?.kind} (${hit?.x}, ${hit?.z})`);
  }
  for (const [npc, nodes] of Object.entries(STORY_DIALOGS)) {
    for (const [nid, node] of Object.entries(nodes)) {
      if (!node.end) assert.ok(node.options && node.options.length > 0, `тупик в ${npc}.${nid}`);
      for (const opt of node.options ?? []) {
        assert.ok(nodes[opt.ok], `битый переход ${npc}.${nid} -> ${opt.ok}`);
        if (opt.fail) assert.ok(nodes[opt.fail], `битый fail ${npc}.${nid} -> ${opt.fail}`);
      }
    }
  }
});

test('M03 «Пожарный пикап»: полное прохождение вдвоём (старт у Михалыча, 3 узла, починка, тест-драйв до моста)', () => {
  const o = room(['A', 'B']);
  // Старт у механика Михалыча
  talk(o, 'talk_mikhalych', ['поставить на ход', 'Берёмся']);
  assert.ok(o.f.m03_started, 'M03 начат');
  assert.ok(o.r.enemies.some((e: any) => e.tag === 'm03_fuel'), 'спавн рейдеров на стоянке');

  // 1) Колесо (Солнечные Холмы)
  use(o, 'm03_wheel', o.ps[0]);
  assert.ok(o.f.m03_wheel);
  assert.equal(o.ps[0].inv.m03_wheel_part, 1);

  // 2) Аккумулятор (Школа № 1) — без Науки 20 работает fallback 3.5 с
  put(o.ps[1], M03_AT.battery[0] + 1, M03_AT.battery[1]);
  use(o, 'm03_battery', o.ps[0], 4.0);
  assert.ok(o.f.m03_battery);
  assert.equal(o.ps[0].inv.m03_battery_part, 1);

  // 3) Топливный насос и канистра (стоянка рейдеров)
  use(o, 'm03_fuel', o.ps[1]);
  assert.ok(o.f.m03_fuel);
  assert.equal(o.ps[1].inv.m03_fuel_part, 1);

  // Починка пикапа
  use(o, 'm03_pickup', o.ps[0]);
  assert.ok(o.f.m03_fixed, 'пикап починен');
  assert.ok(!o.ps[0].inv.m03_wheel_part && !o.ps[1].inv.m03_fuel_part, 'детали ушли в ремонт');
  assert.ok(o.r.enemies.some((e: any) => e.tag === 'm03_chase'), 'засада на шоссе');

  // Доезжаем до моста Ржавого Брода
  const capsBefore = o.ps[0].inv.caps ?? 0;
  put(o.ps[0], M03_AT.bridge[0], M03_AT.bridge[1]);
  run(o, 1.0);
  assert.ok(!o.f.m03_done, 'пешком до моста — пикап не доехал');
  seat(o, o.ps[0], 'farmer', M03_AT.bridge);
  run(o, 1.0);
  assert.ok(o.f.m03_done, 'M03 завершён');
  assert.equal(o.w.perk_driving, true, 'выдан перк Вождение');
  assert.equal((o.ps[0].inv.caps ?? 0) - capsBefore, 120);
});

/** Посадить жителя за руль машины этого вида и поставить её в точку */
function seat(o: any, p: any, type: string, at: readonly number[]) {
  const c = o.r.garage.cars.find((x: any) => x.type === type); c.s = { ...c.s, x: at[0], z: at[1], vx: 0, vz: 0 }; c.safe = { ...c.s }; c.seats[0] = p.id; o.r.garage.seat(p, c, 0);
}

test('M06 «Своя заправка»: старт у мэра/подходом, найм Бензобака поваром, стройка Base.ts, вывеска и оборона', () => {
  const o = room(['A']);
  // Старт подходом к заправке «Атом-Ойл»
  put(o.p, STATION.x, STATION.z);
  run(o, 1.0);
  assert.ok(o.f.m06_started, 'M06 стартовал у заправки');

  // Договариваемся с Бензобаком — нанимаем поваром за 30 крышек
  o.p.inv.caps = 100;
  talk(o, 'talk_m06_benzobak', ['Заплатить 30 крышек']);
  assert.ok(o.f.m06_cleared && o.f.m06_cook, 'Бензобак стал поваром');
  assert.equal(o.w.m06_cook, true);

  // Строим фундаменты и генератор через Base.ts (3 постройки, есть ток)
  o.r.base.stock = { steel: 200, wood: 200, concrete: 200, screw: 200, copper: 50, cloth: 50, elec: 50, glue: 50 };
  const [bx, bz] = cellCenter(4, 8), [gx0, gz0] = cellCenter(4, 4);
  put(o.p, bx, bz);
  o.r.base.on(o.p, { do: 'place', p: { t: 'foundation', m: 'metal', gx: 4, gz: 4, lv: 0, dir: 0, x: 0, z: 0, rot: 0 } });
  o.r.base.on(o.p, { do: 'place', p: { t: 'foundation', m: 'metal', gx: 5, gz: 4, lv: 0, dir: 0, x: 0, z: 0, rot: 0 } });
  o.r.base.on(o.p, { do: 'place', p: { t: 'generator', m: 'metal', gx: 4, gz: 4, lv: 0, dir: 0, x: gx0, z: gz0, rot: 0 } });
  run(o, 0.6);
  assert.ok(o.f.m06_built, 'этап постройки засчитан');

  // Включаем рубильник вывески «Атом-Ойл»
  use(o, 'm06_sign_switch');
  assert.ok(o.f.m06_raid_active, 'начался пробный налёт');
  assert.equal(o.w.m06_sign_on, true);
  assert.ok(o.r.enemies.some((e: any) => e.tag === 'm06_raid'));

  // Отбиваем налёт
  killTag(o, 'm06_raid');
  assert.ok(o.f.m06_done, 'M06 завершён');
  assert.equal(o.w.base_claimed, true);
  assert.equal(o.w.h1_unlocked, true);
  assert.ok((o.r.base.stock.steel ?? 0) >= 20, 'пополнен склад базы');
});

test('M07 «Король Покрышек» — Путь А (гонка по Кольцу) и сделка за крышки', () => {
  // Путь А1: гонка по Кольцу
  const o = room(['A']);
  o.f.m07_started = true;
  talk(o, 'talk_wheel_rzhavy', ['самогонный аппарат', 'Вызываем Короля на гонку']);
  assert.ok(o.f.m07_race_active, 'гонка стартовала');
  put(o.p, M07_RACE_POINTS[0].at[0], M07_RACE_POINTS[0].at[1]); run(o, 0.2);
  assert.equal(o.w.m07_race_cp, 0, 'вешка пешком не считается');
  for (const cp of M07_RACE_POINTS) { seat(o, o.p, 'farmer', cp.at); run(o, 0.2); }
  o.r.garage.leave(o.p.id);
  assert.ok(o.f.m07_race_won && o.f.wheel_ally, 'гонка выиграна');
  assert.equal(o.w.car_paint_crown, true);

  use(o, 'm07_truck');
  assert.ok(o.f.m07_done && o.f.m07_catalyst);
  assert.equal(o.w.m07_outcome, 'race');
  assert.equal(o.p.inv.catalyst_zhivitsa, 1);
  assert.equal(o.p.inv.luchinskaya_waybill, 1);

  // Путь А2: выкуп у Короля через Ржавого за 250 крышек (с проверкой Красноречия 40)
  const o2 = room(['A']);
  o2.f.m07_started = true;
  o2.p.inv.caps = 300;
  o2.p.profile = { ...o2.p.profile, stats: { ...o2.p.profile.stats, 'ХАР': 10 }, tags: ['Красноречие', 'Вождение', 'Ремонт'] };
  talk(o2, 'talk_wheel_rzhavy', ['самогонный аппарат', 'Заплатить 250 крышек']);
  assert.ok(o2.f.m07_deal_ok && o2.f.wheel_ally);
  assert.equal(o2.p.inv.caps, 50);
  use(o2, 'm07_truck');
  assert.equal(o2.w.m07_outcome, 'deal');
});

test('M07 «Король Покрышек» — Путь В (саботаж цистерн и интеграция L09), Путь Г (наследник «Штуцер») и Путь Б (штурм)', () => {
  // Путь В: прямой саботаж цистерн (fallback 4.0 с без Науки 40)
  const o = room(['A']);
  o.f.m07_started = true;
  use(o, 'm07_sabotage', o.p, 4.5);
  assert.ok(o.f.m07_sabotaged);
  use(o, 'm07_truck');
  assert.equal(o.w.m07_outcome, 'sabotage');

  // Путь Г: Король уже мёртв → торг со «Штуцером»
  const o2 = room(['A']);
  o2.f.m07_started = true;
  o2.f.kingDead = true;
  o2.p.inv.caps = 250;
  talk(o2, 'talk_m07_heir', ['Заплатить 150 крышек']);
  assert.ok(o2.f.m07_heir_ok);
  use(o2, 'm07_truck');
  assert.equal(o2.w.m07_outcome, 'heir_trade');

  // Путь Б: Король мёртв → силовой бой с охраной «Штуцера» → трофей
  const o3 = room(['A']);
  o3.f.m07_started = true;
  o3.f.kingDead = true;
  talk(o3, 'talk_m07_heir', ['Отойди от грузовика']);
  assert.ok(o3.f.m07_heir_hostile);
  killTag(o3, 'm07_heir_guard');
  use(o3, 'm07_truck');
  assert.equal(o3.w.m07_outcome, 'storm');
  assert.equal(o3.w.m07_buggy_trophy, true);
});

test('M08 «Кассеты Веры»: все 6 кассет, доступ к сейфу Мэрии (mayorDone или Взлом 40), код Убежища 12', () => {
  const o = room(['A']);
  o.f.m00_tape = true;
  o.f.tape2 = true;
  o.f.volna_tape = true;

  // Без mayorDone и без Взлома 40 сейф не открывается
  use(o, 'm08_tape3');
  assert.ok(!o.f.m08_tape3, 'сейф Мэрии закрыт без допуска или Взлома 40');

  // После поручения мэра — открывается
  o.f.mayorDone = true;
  use(o, 'm08_tape3');
  assert.ok(o.f.m08_tape3);
  assert.equal(o.p.inv.tape3, 1);

  // Кассета № 5 (Изделие, часовня)
  use(o, 'm08_tape5');
  assert.ok(o.f.m08_tape5);
  assert.equal(o.p.inv.tape5, 1);

  // Кассета № 6 (Гора Мусора, у крана Шурупа) — даёт наводку на щит и собирает все 6!
  use(o, 'm08_tape6');
  assert.ok(o.f.m08_tape6);
  assert.ok(o.f.m11_shurup_hint);
  assert.equal(o.p.inv.tape6, 1);
  assert.equal(o.w.m08_count, 6);
  assert.ok(o.f.m08_code_ready);
  assert.equal(o.w.m08_vault12_code, true);
});

test('последствия M11: наводка Шурупа, бесплатный вход у Скарлетт в Z04, санитарный день у Сто первого, переход к M07', () => {
  const o = room(['A']);
  // 1) Шуруп рассказывает про пустой щит с солнцем и ладонями после volna_tape
  o.f.volna_tape = true;
  talk(o, 'talk_shurup', ['Находили что-нибудь особенное', 'Спасибо, дядька']);
  assert.match(DIALOGS.shurup.find.text, /ладони и солнце.*Прогресс/);

  // 2) Бесплатный вход на турнир Секача (Z04), если обыграли Скарлетт в M11
  o.f.z04_heard = true;
  o.f.m11_scarlett_won = true;
  o.r.legends.set('m11_scarlett', 'won');
  o.p.inv.zavtra_chip = 0;
  const scarlettId = INTERACT.find(i => i.npc === 'zh_scarlett' && !i.id.startsWith('m11_'))!.id;
  talk(o, scarlettId, ['Турнир арендаторов', 'место без отбора']);
  assert.ok(o.f.z04_seat, 'Скарлетт записала в Z04 без 500 жетонов');

  // 3) Санитарный день (m11_sun === 'rest'): турникет Арки пускает без билета и ночью
  o.r.legends.setMany({ m11_sun: 'rest', m11_rest_day: o.r.worldDay });
  o.r.worldTime = 2 * 60;
  o.p.inv.zavtra_ticket = 0;
  use(o, 'zp_turn_in');
  assert.ok(o.p.s.z < 226, 'в санитарный день вход на Выставку свободный даже ночью');

  // 4) Цель главы после m11_bye ведёт на M07 «Король Покрышек»
  o.f.m11_bye = true;
  const g1 = chapter2Goal(S.hub, { flags: o.f, world: o.w, tapes: [], aired: true, x: 500, z: 0 } as any)!;
  assert.equal(g1.id, 'hub_free');
  assert.match(g1.title, /Король Покрышек/);
  o.f.m07_done = true;
  const g2 = chapter2Goal(S.hub, { flags: o.f, world: o.w, tapes: [], aired: true, x: 500, z: 0 } as any)!;
  assert.match(g2.goal, /Регулятор потока и Катализатор/);
});

test('правки аудита: таймер дней L01, осмотр улики L03 не ломает выбор сторон, подсказка Агафьи про L06', () => {
  const o = room(['A']);
  // L01: проход через посёлок срока не запускает, первый разговор — запускает
  const l01p = [...o.r.players.values()][0], l01at = { ...l01p.s }; l01p.s.x = 765.6; l01p.s.z = 4;
  o.r.legends.step(o.r.worldDay, o.r.worldTime); assert.ok(!o.w.l01_started, 'прошёл мимо — срок не идёт');
  o.r.mission.openDialog(l01p, 'laptev'); assert.ok(o.w.l01_started, 'поговорил — срок пошёл'); o.r.mission.talks.clear(); l01p.s = l01at;
  // таймер 10 дней виден в legends.flags.l01_days_left и убывает по дням
  assert.equal(o.w.l01_days_left, 10);
  o.r.worldDay += 3;
  o.r.legends.l01.syncDaysLeft();
  assert.equal(o.w.l01_days_left, 7);

  // L03: осмотр улики до суда (phase === 'idle') переводит в 'roles', а не в 'investigate'
  const court = o.r.legends.p46.court;
  assert.equal(court.state.phase, 'idle');
  o.r.legends.on(o.p, { do: 'court_inspect', factId: L03_CASE.facts[0].id });
  assert.equal(court.state.phase, 'roles', 'выбор сторон не пропущен');
  assert.equal(court.state.foundFacts.length, 1, 'улика сохранена');
  assert.equal(court.state.trampleLeftSec, L03_CASE.trampleSeconds, 'таймер затаптывания ещё не тикает');

  // L06: у старосты Агафьи есть подсказка про 10 крышек в колодец
  const agafya = DIALOGS.agafya;
  assert.ok(agafya.well_hint && /десят(ь|ок) крышек/i.test(agafya.well_hint.text));
});
