// Глава 2 (M4–M5): выход на поверхность → дом №17 → засада → ворота Брода → услуга и ответ о Вере; торговля, верстак, заказы, события.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, ES, WORLD, INTERACT, S, CH1_LAST, levelAt, SURF_SPAWN, buyPrice, sellPrice, SHOPS, gunWith, REWARD_M04 } from '@db/shared';

function room(start: number = S.light) {
  const r = new WorldRoom() as any;
  const sent: any[] = [], priv: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = start; r.onCreate();
  const join = (id: string, profile = DEFAULT_PROFILE) => r.onJoin({ sessionId: id, send: (t: string, m: any) => priv.push([id, t, m]) }, { name: id, look: DEFAULT_LOOK, profile });
  return { r, join, sent, priv };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const at = (r: any, id: string, itemId: string) => { const it = INTERACT.find(i => i.id === itemId)!; const p = r.players.get(id); p.s = { ...p.s, x: it.x + 0.3, z: it.z }; return p; };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
const killAll = (r: any, tag: string) => { const p = [...r.players.values()][0]; for (const e of r.enemies.filter((e: any) => e.tag === tag && e.state !== ES.Dead)) r.damageEnemy(p, e, 9999, 'торс', false); };
const talk = (r: any, id: string, npc: string, ...opts: number[]) => {
  const m = r.mission, p = at(r, id, npc); m.startUse(p, npc);
  for (const i of opts) { m.choose(p, i); run(r, 0.05); }
  run(r, 5.2);
};

test('из пещеры в пустошь: «В ПУСТОШЬ» после итогов главы 1', () => {
  const { r, join } = room(S.exit); join('A'); join('B');
  const m = r.mission; r.enemies = [];
  for (const p of r.players.values()) p.s = { ...p.s, x: 0, z: -23 };
  run(r, 0.2);
  assert.ok(m.done); assert.equal(m.stage, CH1_LAST, 'итоги главы 1 — на последней стадии главы, не за списком');
  m.ch2.start();
  assert.equal(m.stage, S.light); assert.ok(!m.done);
  for (const p of r.players.values()) { assert.equal(levelAt(p.s.x), 4, 'на поверхности'); assert.ok(Math.hypot(p.s.x - SURF_SPAWN[0][0], p.s.z - SURF_SPAWN[0][1]) < 4); }
  assert.ok(r.players.get('A').inv.pistol10, 'пистолет с собой');
});

test('M02: тайник в доме №17 → засада рейдеров → награда и дорога в Брод', () => {
  const { r, join } = room(); join('A'); join('B');
  const m = r.mission;
  const a = at(r, 'A', 'tape2'); a.s.y = 6.1; a.s.x = 485.3; a.s.z = 111; m.startUse(a, 'tape2'); run(r, 3);
  assert.ok(a.inv.tape2 && r.players.get('B').inv.tape2, 'кассета №2 у обоих');
  assert.equal(m.stage, S.raiders);
  const raiders = r.enemies.filter((e: any) => e.tag === 'ambush');
  assert.ok(raiders.length >= 5, `рейдеров: ${raiders.length}`);
  assert.ok(raiders.some((e: any) => e.def.gun) && raiders.every((e: any) => e.def.human));
  const caps = a.inv.caps ?? 0;
  killAll(r, 'ambush'); run(r, 2.5);
  assert.equal(m.stage, S.ford); assert.equal(a.inv.caps, caps + 50, 'по 50 крышек');
});

test('ворота: стража не пускает → убрать оружие → ворота открыты, расспросы', () => {
  const { r, join } = room(S.ford); join('A'); join('B');
  const m = r.mission;
  assert.ok(!WORLD.gateOpen, 'ворота закрыты');
  const a = r.players.get('A'); a.s = { ...a.s, x: 500, z: -250 }; run(r, 0.1);
  assert.equal(m.stage, S.gate);
  talk(r, 'A', 'gate', 0);
  assert.ok(m.flags.gate && WORLD.gateOpen); assert.equal(m.stage, S.ask);
});

test('ворота: пошлина 20 крышек — без денег своя реплика, с деньгами проход', () => {
  const { r, join } = room(S.gate); join('A');
  const m = r.mission, a = at(r, 'A', 'gate');
  a.inv.caps = 5; m.startUse(a, 'gate'); m.choose(a, 2);
  assert.equal(m.dlg.node, 'broke'); assert.equal(a.inv.caps, 5);
  m.choose(a, 0); a.inv.caps = 30; m.choose(a, 2); run(r, 4.2);
  assert.equal(a.inv.caps, 10); assert.ok(m.flags.gate);
});

test('M04: поручение шерифа — гули под опорой → ответ о Вере → хаб', () => {
  const { r, join } = room(S.ask); join('A'); join('B');
  const m = r.mission;
  talk(r, 'A', 'sheriff', 0);
  assert.ok(m.flags.sheriffJob); assert.ok(r.enemies.some((e: any) => e.tag === 'den'), 'гули в логове');
  killAll(r, 'den'); run(r, 0.1);
  assert.ok(m.flags.sheriffDone);
  const caps = r.players.get('B').inv.caps ?? 0;
  talk(r, 'A', 'sheriff');
  assert.ok(m.flags.veraInfo); assert.equal(m.stage, S.hub);
  assert.equal(r.players.get('B').inv.caps, caps + REWARD_M04.caps, 'награда M04 каждому');
});

test('течь в барже: вдвоём — держать и варить одновременно; соло — Ремонт 30', () => {
  const { r, join } = room(S.ask); join('A'); join('B');
  const m = r.mission; m.flags.mayorJob = true;
  const a = at(r, 'A', 'leak_a'); m.startUse(a, 'leak_a'); run(r, 3);
  assert.equal(a.use.t, 0, 'один держит — шов не варится');
  const b = at(r, 'B', 'leak_b'); m.startUse(b, 'leak_b'); run(r, 6.2);
  assert.ok(m.flags.mayorDone);
  const solo = room(S.ask); solo.join('S'); const ms = solo.r.mission; ms.flags.mayorJob = true;
  const s = at(solo.r, 'S', 'leak_b'); ms.startUse(s, 'leak_b'); run(solo.r, 12.2);
  assert.ok(ms.flags.mayorDone, 'Ремонт 41 — справился один');
});

test('шулер Валет: ВОС 6 ловит руку в рукаве → бармен отвечает о Вере', () => {
  const { r, join } = room(S.ask); join('A', { ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats, ВОС: 6, УДЧ: 6 } });
  const m = r.mission;
  talk(r, 'A', 'valet', 0);
  assert.ok(m.flags.valetDone); assert.ok(r.players.get('A').inv.caps >= 30);
  talk(r, 'A', 'barman');
  assert.ok(m.flags.veraInfo);
});

test('торговля: цены по Торговле и ХАР, касса торговца, коллекционер платит за хлам в 1,5 раза', () => {
  const { r, join, priv } = room(S.hub); join('A');
  const m = r.mission, a = at(r, 'A', 'shop_grisha');
  a.inv.caps = 200;
  m.startUse(a, 'shop_grisha');
  assert.ok(priv.some(([, t, x]) => t === 'panel' && x.kind === 'shop' && x.id === 'grisha'), 'окно торговли');
  m.eco.trade(a, 'grisha', 'ammo10', 2, false);
  const price = buyPrice('ammo10', a.profile) * 12 * 2;
  assert.equal(a.inv.caps, 200 - price); assert.equal(m.eco.stock.grisha.items.ammo10, 240 - 24);
  // далеко от прилавка — не торгует
  at(r, 'A', 'shop_zhora'); a.inv.toaster = 1;
  m.eco.trade(a, 'zhora', 'toaster', 1, true);
  assert.equal(a.inv.caps, 200 - price + sellPrice('toaster', a.profile, SHOPS.zhora));
  assert.ok(sellPrice('toaster', a.profile, SHOPS.zhora) > sellPrice('toaster', a.profile));
  m.eco.trade(a, 'zhora', 'pistol10', 1, true);
  assert.ok(a.inv.pistol10, 'оружие Жора не берёт');
});

test('верстак: разбор хлама, мод «большой магазин» — 18 патронов, химия по навыку', () => {
  const { r, join } = room(S.hub); join('A');
  const m = r.mission, a = at(r, 'A', 'bench');
  a.inv.toaster = 1; a.inv.typewriter = 1;
  m.eco.salvage(a, 'toaster'); m.eco.salvage(a, 'typewriter');
  assert.equal(a.inv.spring, 3); assert.equal(a.inv.steel, 3);
  m.eco.craft(a, 'mag_big');
  assert.equal(a.mods.mag, 'mag_big'); assert.equal(gunWith(a.mods).mag, 18);
  a.ammo = 0; a.inv.ammo10 = 40; r.reload('A'); run(r, 2);
  assert.equal(a.ammo, 18);
  a.inv.chem = 2; a.inv.glue = 1; const stims = a.inv.stim ?? 0; m.eco.craft(a, 'stim');
  assert.equal(a.inv.stim ?? 0, stims, 'Медицина 16 < 30 — стимулятор не сварить'); assert.equal(a.inv.chem, 2, 'компоненты целы');
  a.inv.cloth = 2; m.eco.craft(a, 'bandage'); assert.ok(a.inv.bandage >= 1, 'бинт — Медицина 10');
});

test('доска заказов: зачистка — враги с меткой, награда каждому; сбор — сдать у доски; заказ возвращается', () => {
  const { r, join } = room(S.hub); join('A'); join('B');
  const m = r.mission; const a = at(r, 'A', 'board');
  m.eco.job(a, 'roadpost', 'take');
  assert.ok(r.enemies.filter((e: any) => e.tag === 'job:roadpost').length >= 3);
  const caps = r.players.get('B').inv.caps ?? 0;
  r.fx.length = 0; const first = r.enemies.find((e: any) => e.tag === 'job:roadpost'); r.damageEnemy(a, first, 9999, 'торс', false);
  assert.ok(r.fx.some((f: any) => f.k === 'tally' && /осталось \d/.test(f.text)), 'по ходу зачистки виден счёт');
  killAll(r, 'job:roadpost');
  assert.equal(r.players.get('B').inv.caps, caps + 220);
  assert.equal(m.eco.jobs.find((j: any) => j.id === 'roadpost').state, 'done');
  m.eco.job(a, 'fuses', 'take'); a.inv.fuse = 3; m.eco.job(a, 'fuses', 'turnin');
  assert.ok(!a.inv.fuse); assert.equal(m.eco.jobs.find((j: any) => j.id === 'fuses').state, 'done');
  m.t += 601; run(r, 0.1);
  assert.equal(m.eco.jobs.find((j: any) => j.id === 'fuses').state, 'open');
  // доставка: посылка → отшельник
  m.eco.job(a, 'parcel', 'take'); assert.ok(a.inv.parcel);
  at(r, 'A', 'hermit'); m.startUse(a, 'hermit'); run(r, 0.2);
  assert.ok(!a.inv.parcel); assert.equal(m.eco.jobs.find((j: any) => j.id === 'parcel').state, 'done');
});

test('события пустоши: кукла-мина без навыка взрывается, караван даёт скидку, радиобуря жжёт вне укрытия', () => {
  const { r, join } = room(S.ford); join('A'); join('B');
  const m = r.mission, a = r.players.get('A'), b = r.players.get('B');
  a.s = { ...a.s, x: 505, z: 30 }; b.s = { ...b.s, x: 470, z: 110 };   // B — в доме №15
  m.events.start('doll', [506, 32]);
  assert.equal(m.state().ev.kind, 'doll');
  m.startUse(a, 'event'); run(r, 1.4);
  assert.ok(a.hp < a.maxHp, 'взрыв'); assert.equal(m.events.ev, null);
  a.hp = a.maxHp;
  m.events.start('caravan', [506, 32]);
  const raiders = r.enemies.filter((e: any) => e.tag === 'ev'); assert.ok(raiders.length >= 3);
  killAll(r, 'ev'); m.startUse(a, 'event'); run(r, 1.4);
  assert.ok(m.flags.caravan);
  assert.ok(buyPrice('stim', a.profile, 0.1) < buyPrice('stim', a.profile));
  m.events.start('storm', [506, 32]); run(r, 3.1);
  assert.ok(a.rads > 0, 'снаружи — радиация'); assert.equal(b.rads, 0, 'в доме — укрытие');
});

test('сохранение главы 2: ворота, заказы и моды переживают перезапуск', () => {
  const { r, join } = room(S.hub); join('A');
  const m = r.mission; m.flags.gate = true; m.eco.jobs[0].state = 'done';
  const w = JSON.parse(JSON.stringify(m.saveState()));
  const r2 = room(S.light).r; r2.mission.restore(w);
  assert.equal(r2.mission.stage, S.hub); assert.ok(WORLD.gateOpen); assert.equal(r2.mission.eco.jobs[0].state, 'done');
});

test('говорящий ушёл посреди разговора — диалог закрывается, и напарник может начать свой', () => {
  const { r, join } = room(S.ford); join('A'); join('B');
  const m = r.mission, a = at(r, 'A', 'gate'); run(r, 0.1);
  m.startUse(a, 'gate'); assert.ok(m.dlg, 'разговор начат'); run(r, 1); assert.ok(m.dlg, 'рядом — продолжается');
  a.s = { ...a.s, x: 500, z: -40 }; run(r, 0.1); assert.equal(m.dlg, null, 'ушёл — прерван');
  const b = at(r, 'B', 'gate'); m.startUse(b, 'gate'); assert.equal(m.dlg?.speaker, 'B');
});

test('ворота Брода: изнутри открываются клавишей всегда, снаружи — только после стражи; закрыть и открыть снова (баг #102/#103)', () => {
  const { r, join } = room(S.hub); join('A');
  const m = r.mission; m.flags.gate = false; m.flags.gate_shut = false; run(r, 0.1);
  const a = at(r, 'A', 'fordgate_out'); m.startUse(a, 'fordgate_out'); run(r, 0.1);
  assert.ok(!m.flags.gate, 'снаружи без стражи — не открыть');
  const b = at(r, 'A', 'fordgate_in'); m.startUse(b, 'fordgate_in'); run(r, 0.1);
  assert.ok(m.flags.gate && WORLD.gateOpen, 'изнутри — открыто: из хаба не запереться');
  b.s = { ...b.s, z: -267 }; m.startUse(b, 'fordgate_in'); run(r, 0.1);
  assert.ok(!WORLD.gateOpen, 'закрыли изнутри');
  const c = at(r, 'A', 'fordgate_out'); m.startUse(c, 'fordgate_out'); run(r, 0.1);
  assert.ok(WORLD.gateOpen, 'стража уже пускала — снаружи тоже открывается');
});
