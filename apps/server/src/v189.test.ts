// Убежище 189 «Чёт-Нечет» в мире (В4): досмотр на входе и запрет стрельбы, касса и номера, кулачок вдвоём,
// разоблачение на Сборе, продажа Синдикату голосованием, ночной налёт «Туза», бетонный ярус с «Техником» и пробкой.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, WORLD, INTERACT, V189, V189_BOXES, V189_REGIONS, V189_PLUG_BOX, ES, levelAt, regionAt, type Profile } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (id: string, prof: Partial<Profile> = {}) => {
    const profile: Profile = { ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats }, tags: [...DEFAULT_PROFILE.tags], ...prof };
    r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' });
    const p = r.players.get(id); p.profile = profile; return p;   // навыки для проверки — в обход распределения очков
  };
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, `точка ${id}`); put(p, it.x, it.z); r.mission.startUse(p, id); run(r, it.hold + 0.2); };
const at = (p: any, [x, z]: [number, number], d = 1) => Math.hypot(p.s.x - x, p.s.z - z) < d;
const kill = (r: any, tag: string) => { for (const e of r.enemies.filter((e: any) => e.tag === tag)) { e.hp = 0; e.state = ES.Dead; } };

test('189: свой уровень, полоса, помещения; пробка — стена до взрыва', () => {
  const { r } = room();
  assert.equal(levelAt(1770), 7); assert.equal(levelAt(1909), 7); assert.equal(levelAt(1759), 6);
  assert.ok(V189_BOXES.every(b => b.x > 1759 && b.x < 1910), 'всё в полосе 189');
  for (const reg of V189_REGIONS) assert.equal(regionAt((reg.x0 + reg.x1) / 2, (reg.z0 + reg.z1) / 2)?.id, reg.id, `помещение ${reg.id}`);
  assert.equal(V189.tier(-48), 1); assert.equal(V189.tier(0), 2); assert.equal(V189.tier(45), 3);
  assert.ok(WORLD.boxes.includes(V189_PLUG_BOX) || WORLD.boxes.some(b => b.x === V189_PLUG_BOX.x && b.z === V189_PLUG_BOX.z), 'пробка стоит');
  r.vaults.flags.v189_plug = true; r.vaults.mirror189();
  assert.ok(!WORLD.boxes.some(b => b.x === V189_PLUG_BOX.x && b.z === V189_PLUG_BOX.z && b.kind === V189_PLUG_BOX.kind), 'после взрыва — проход');
  r.vaults.flags.v189_plug = false; r.vaults.mirror189();
});

test('189: рамка досмотра — сдал ствол: стрелять нечем; пронёс — сеть, вон, второй раз бан', () => {
  const { r, join } = room(); const a = join('A'), b = join('B', { tags: ['Проворство', 'Лёгкое оружие', 'Ремонт'], stats: { ...DEFAULT_PROFILE.stats, ЛОВ: 10 } });
  use(r, a, 'vault_189_door');
  assert.ok(at(a, V189.hotelIn), 'спустились в гостиницу');
  put(a, 1788, 0);
  assert.equal(r.vaults.fireBlocked189(a), true, 'сданный ствол не стреляет');
  assert.equal(a.weapon, '', 'сданный ствол не остаётся в руках'); r.putAway(a.id); assert.equal(a.weapon, '', 'и не достаётся клавишей X');
  assert.ok(at(a, [1788, 0]), 'никуда не выносят');
  use(r, b, 'vault_189_door'); put(b, 1788, 0);
  assert.equal(r.vaults.fireBlocked189(b), true);
  assert.ok(at(b, V189.surfaceOut), 'пронёсший ствол — в сети на улице');
  use(r, b, 'vault_189_door'); put(b, 1788, 0); r.vaults.fireBlocked189(b);
  use(r, b, 'vault_189_door');
  assert.ok(!at(b, V189.hotelIn), 'бан: на лестницу не пускают');
  put(a, 1860, 45); assert.equal(r.vaults.fireBlocked189(a), false, 'в бетоне стрелять можно');
  r.vaults.v189DialogEnd('v189_bots_hack', a); put(a, 1788, 0);
  assert.equal(r.vaults.fireBlocked189(a), false, 'банкомёты взломаны — досмотра нет');
});

test('189: касса, рулетка ключей, своя кровать', () => {
  const { r, join } = room(); const a = join('A'), b = join('B');
  a.inv.caps = 100; a.hp = 10;
  use(r, a, 'vault_189_cash_buy'); assert.equal(a.inv.v189_chips, 10); assert.equal(a.inv.caps, 80);
  use(r, a, 'vault_189_cash_sell'); assert.ok(!a.inv.v189_chips); assert.equal(a.inv.caps, 90);
  use(r, a, 'vault_189_roulette');
  const mine = r.vaults.v189Rooms.get(a.id); assert.ok(mine, 'номер выдан');
  assert.ok(a.inv.caps <= 80 && a.inv.caps >= 30, 'кубик × 10 крышек');
  const other = ['n1', 'n2', 'n3', 'n4', 'n5'].find(n => n !== mine)!;
  b.hp = 10; use(r, b, `vault_189_bed_${mine}`); assert.equal(b.hp, 10, 'чужая кровать не лечит');
  use(r, a, `vault_189_bed_${other}`); assert.equal(a.hp, 10);
  use(r, a, `vault_189_bed_${mine}`); assert.equal(a.hp, a.maxHp, 'своя — лечит');
});

test('189: кулачок вдвоём — один держит барабан, второй меняет; в одиночку при напарнике нельзя', () => {
  const { r, join } = room(); const a = join('A'), b = join('B');
  use(r, b, 'vault_189_cam_fair'); assert.equal(r.vaults.flags.v189_automat, 'rigged_spades', 'панель закрыта');
  use(r, a, 'vault_189_service'); assert.ok(!r.vaults.flags.v189_service_open, 'без ключа и Взлома 70 — заперто');
  a.inv.key_189_frol = 1; use(r, a, 'vault_189_service'); assert.ok(r.vaults.flags.v189_service_open);
  use(r, a, 'vault_189_drum'); use(r, a, 'vault_189_cam_fair');
  assert.equal(r.vaults.flags.v189_automat, 'rigged_spades', 'сам держит и сам меняет — нельзя');
  use(r, a, 'vault_189_drum'); run(r, V189.drumHold + 1); use(r, b, 'vault_189_cam_fair');
  assert.equal(r.vaults.flags.v189_automat, 'rigged_spades', 'барабан отпустили — поздно');
  use(r, b, 'vault_189_cam_band'); assert.equal(r.vaults.flags.v189_automat, 'rigged_spades', 'без бланка Пик — не сместить');
  use(r, a, 'vault_189_drum'); use(r, b, 'vault_189_cam_fair');
  assert.equal(r.vaults.flags.v189_automat, 'fair_quiet');
  assert.equal(r.vaults.quests.q189_unfair?.status, 'done');
  r.vaults.v189DialogEnd('v189_sell', a); assert.equal(r.vaults.flags.v189_automat, 'fair_quiet', 'решено — не продать');
});

test('189: разоблачение на Сборе — улика зажигает точку, Автомат становится честным; Жребий по утрам', () => {
  const { r, join } = room(); const a = join('A');
  r.vaults.mirror189(); assert.ok(!r.mission.flags.v189_evidence, 'улик нет — собрания нет');
  r.vaults.v189DialogEnd('v189_asya_book', a);
  assert.equal(a.inv.v189_asya_notebook, 1); assert.ok(r.mission.flags.v189_evidence, 'тетрадь Аси — можно собрать жителей');
  assert.ok(!r.mission.flags.v189_evidence_all);
  r.vaults.v189DialogEnd('v189_expose', a);
  assert.equal(r.vaults.flags.v189_automat, 'fair'); assert.ok(!r.mission.flags.v189_evidence, 'решено — точка гаснет');
  r.worldTime = 8 * 60 + 1; r.vaults.step(0.1);
  assert.ok(r.vaults.v189LastDraw?.day === r.worldDay, 'утренний Жребий прошёл');
  const d = r.vaults.v189LastDraw; r.vaults.step(0.1); assert.equal(r.vaults.v189LastDraw, d, 'в тот же день — один раз');
});

test('189: продать Автомат «Тузу» — только если согласны все', () => {
  const { r, join } = room(); const a = join('A'), b = join('B');
  r.vaults.v189DialogEnd('v189_sell', a);
  assert.equal(r.vaults.flags.v189_automat, 'rigged_spades', 'один голос из двух');
  r.vaults.on(b, { do: 'v189_automat_choice', outcome: 'stolen' } as any);
  assert.equal(r.vaults.flags.v189_automat, 'rigged_spades', 'издалека не голосуют');
  put(b, 1788, -8); r.vaults.on(b, { do: 'v189_automat_choice', outcome: 'stolen' } as any);
  assert.equal(r.vaults.flags.v189_automat, 'stolen');
  assert.ok(a.inv.caps >= 1000 && b.inv.caps >= 1000, 'по тысяче каждому');
  assert.ok(r.vaults.flags.v189_tuz_gone && r.mission.flags.v189_automat_stolen);
  use(r, a, 'vault_189_automat_in'); assert.notEqual(r.vaults.panels?.get?.(a.id)?.kind, 'automat189');
});

test('189: отказ «Тузу» — ночью громилы Синдиката в Зале Жребия, отбились — «Туз» уехал', () => {
  const { r, join } = room(); const a = join('A');
  r.vaults.v189DialogEnd('v189_ace_refuse', a);
  put(a, 1788, 0); r.worldTime = 20 * 60; r.vaults.step(0.1);
  assert.equal(r.enemies.filter((e: any) => e.tag === 'v189_heist').length, 0, 'вечером тихо');
  r.worldTime = 23 * 60 + 30; r.vaults.step(0.1);
  assert.equal(r.enemies.filter((e: any) => e.tag === 'v189_heist' && e.state !== ES.Dead).length, V189.thugs.length, 'громилы пришли');
  assert.equal(r.vaults.fireBlocked189(a), false, 'при налёте стрелять можно');
  r.vaults.step(0.1); assert.equal(r.enemies.filter((e: any) => e.tag === 'v189_heist').length, V189.thugs.length, 'второй раз не спавнятся');
  kill(r, 'v189_heist'); r.vaults.step(0.1);
  assert.equal(r.vaults.quests.q189_ace?.status, 'done'); assert.ok(r.vaults.flags.v189_tuz_gone);
  assert.equal(r.vaults.flags.v189_automat, 'rigged_spades', 'Автомат остался на месте');
});

test('189: бетонный ярус — гули и «Техник», деталь после него, пробка Взрывчаткой 30, деталь Фролу', () => {
  const { r, join } = room(); const a = join('A'), b = join('B', { tags: ['Взрывчатка', 'Ремонт', 'Вождение'], stats: { ...DEFAULT_PROFILE.stats, ВОС: 10 } });
  use(r, a, 'vault_189_crack');
  assert.equal(V189.tier(a.s.z), 3);
  const t3 = r.enemies.filter((e: any) => e.tag === 'v189_t3');
  assert.equal(t3.length, V189.ghouls.length + 1); assert.ok(t3.some((e: any) => e.def.id === 'v189_technik'));
  use(r, a, 'vault_189_crack_up'); use(r, a, 'vault_189_crack');
  assert.equal(r.enemies.filter((e: any) => e.tag === 'v189_t3').length, V189.ghouls.length + 1, 'второй спуск — без новых');
  const tech = t3.find((e: any) => e.def.id === 'v189_technik'), g = t3.find((e: any) => e.def.id === 'ghoul' && Math.hypot(e.x - tech.x, e.z - tech.z) < 10);
  if (g) { g.hp = 1; r.vaults.v189HealT = 0; r.vaults.step(0.1); assert.ok(g.hp > 1, '«Техник» лечит гуля рядом'); }
  use(r, a, 'vault_189_part'); assert.ok(!a.inv.v189_reactor_part, 'пока «Техник» жив — не подойти');
  use(r, a, 'vault_189_plug'); assert.ok(!r.vaults.flags.v189_plug, 'Взрывчатка 16 — не хватает');
  use(r, b, 'vault_189_plug'); assert.ok(r.vaults.flags.v189_plug, 'Взрывчатка 30+ — пробка взорвана');
  kill(r, 'v189_t3'); r.vaults.step(0.1);
  assert.ok(r.vaults.flags.v189_technik_dead);
  use(r, a, 'vault_189_part'); assert.equal(a.inv.v189_reactor_part, 1);
  r.vaults.mirror189(); assert.ok(r.mission.flags.v189_part_held);
  r.vaults.v189DialogEnd('v189_part_give', a);
  assert.equal(r.vaults.quests.q189_concrete?.status, 'done'); assert.ok(!a.inv.v189_reactor_part);
  use(r, a, 'vault_189_crack_up'); use(r, a, 'vault_189_crack');
  assert.equal(r.enemies.filter((e: any) => e.tag === 'v189_t3' && e.state !== ES.Dead).length, 0, '«Техник» убит — больше не спавнятся');
});

test('189: панели только рядом с объектом; выход возвращает на поверхность', () => {
  const { r, join } = room(); const a = join('A');
  put(a, 1810, -48); r.vaults.on(a, { do: 'open_automat189' } as any);
  assert.notEqual(r.vaults.panels?.get?.(a.id)?.kind, 'automat189', 'из бара Автомат не открыть');
  put(a, 1788, -8); r.vaults.on(a, { do: 'open_automat189' } as any); assert.equal(r.vaults.panels.get(a.id)?.kind, 'automat189', 'у Автомата — открывается');
  use(r, a, 'vault_189_exit'); assert.ok(at(a, V189.surfaceOut)); assert.equal(levelAt(a.s.x), 4);
});
