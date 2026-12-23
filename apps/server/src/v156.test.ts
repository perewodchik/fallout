// Убежище 156 «Тихий Эфир» в мире (В1): люк и труба с мышами, засов портрета вдвоём, лестницы ярусов, «Вечер новостей»,
// Доска почёта, совет в атриуме и гермоворота, жители по распорядку, доступ к ящикам только рядом.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, WORLD, INTERACT, DWELLERS, V156, V156_BOXES, V156_REGIONS, levelAt, ceilAt, regionAt, pathStep, shove, dwellerPosAt, type Box } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (id: string) => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); };
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
const use = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, `точка ${id}`); put(p, it.x, it.z); r.mission.startUse(p, id); run(r, it.hold + 0.2); };
const inside = (x: number, z: number, b: Box, pad = 0) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;
const setTime = (r: any, hh: number, mm = 0) => { r.worldTime = hh * 60 + mm; };

test('156: свой уровень, потолки, помещения и проходимость ярусов', () => {
  assert.equal(levelAt(1560), 6); assert.equal(levelAt(1759), 6); assert.equal(levelAt(1909), 7); assert.equal(levelAt(1920), 4); assert.equal(levelAt(900), 4);
  assert.ok(ceilAt(1578, 0) > ceilAt(1560, 0), 'атриум выше кабинета');
  assert.ok(V156_BOXES.every(b => b.x > 1505 && b.x < 1760), 'стены — в полосе убежища');
  for (const reg of V156_REGIONS) assert.equal(regionAt((reg.x0 + reg.x1) / 2, (reg.z0 + reg.z1) / 2)?.id, reg.id, `помещение ${reg.id}`);
  // по коридору яруса 2 — в каждую комнату (и обратно к лестнице), как ходит враг: путь по проёмам, скольжение вдоль стен
  const walk = (from: [number, number], to: [number, number]) => {
    let [x, z] = from, steps = 0;
    while (Math.hypot(x - to[0], z - to[1]) > 1.2 && steps++ < 1500) {
      const [wx, wz] = pathStep(x, z, to[0], to[1]), d = Math.hypot(wx - x, wz - z) || 1, k = Math.min(1, 0.4 / d);
      const n = { x, z }; shove(n, (wx - x) * k, (wz - z) * k, WORLD.boxes, 0.35); x = n.x; z = n.z;
    }
    return steps < 1500;
  };
  for (const reg of V156_REGIONS.filter(g => g.x0 >= 1624)) {
    const c: [number, number] = [(reg.x0 + reg.x1) / 2, reg.door![1] < 0 ? reg.door![1] - 1.5 : reg.door![1] + 1.5];
    assert.ok(walk(reg.x0 < 1710 ? [1627, 0] : [1718, 0], c), `дошли до ${reg.id}`);
  }
  assert.ok(walk([1609, 0], [1560, 2]), 'из шлюза через пост и атриум в кабинет');
  // жители днём, вечером и ночью — не в стенах
  for (const d of DWELLERS.filter(d => d.id.startsWith('v156_') && levelAt(d.x) === 6 && !d.sit)) for (const t of [600, 1630, 1810]) {
    const at = dwellerPosAt(d, t); assert.ok(!WORLD.boxes.some(b => b.kind !== 'bound' && inside(at.x, at.z, b, 0.2)), `${d.id} в ${t} мин не в стене`);
  }
});

test('156: люк → труба с мышами, засов портрета вдвоём, лестницы и выход', () => {
  const { r, join } = room(); const a = join('A'), b = join('B');
  a.profile.stats['ВОС'] = 6;
  use(r, a, 'vault_156_hatch');
  assert.ok(Math.abs(a.s.x - V156.pipeIn[0]) < 1 && levelAt(a.s.x) === 6, 'внутри трубы');
  assert.ok(r.vaults.flags.v156_found && r.vaults.flags.v156_bats);
  assert.equal(r.enemies.filter((e: any) => e.def.id === 'bat' && e.x > 1510 && e.x < 1541).length, 3, 'три летучие мыши');
  use(r, a, 'vault_156_hatch'); assert.equal(r.enemies.filter((e: any) => e.def.id === 'bat' && e.x > 1510 && e.x < 1541).length, 3, 'второй раз — без новых');
  // портрет закрыт: стена, из кабинета не открыть
  assert.ok(WORLD.boxes.some(b => b.kind === 'door' && b.x === 1552), 'портрет — преграда');
  use(r, a, 'vault_156_archive_button'); r.vaults.step(5); use(r, b, 'vault_156_archive_lamp');
  assert.ok(!r.vaults.flags.v156_archive_unlocked, 'порознь — засов не снят');
  use(r, a, 'vault_156_archive_button'); use(r, b, 'vault_156_archive_lamp'); run(r, 0.6);
  assert.ok(r.vaults.flags.v156_archive_unlocked, 'разом — засов снят');
  assert.equal(r.vaults.quests.q156_voices.status, 'done');
  assert.ok(!WORLD.boxes.some(b => b.kind === 'door' && b.x === 1552), 'портрет повёрнут');
  assert.ok(r.mission.flags.v156_portrait_open, 'флаг виден клиенту');
  // лестницы между ярусами
  use(r, a, 'vault_156_down1'); assert.equal(V156.tier(a.s.x), 2);
  use(r, a, 'vault_156_down2'); assert.equal(V156.tier(a.s.x), 3);
  use(r, a, 'vault_156_up3'); assert.equal(V156.tier(a.s.x), 2);
  use(r, a, 'vault_156_up2'); assert.equal(V156.tier(a.s.x), 1);
  use(r, a, 'vault_156_vent'); assert.equal(levelAt(a.s.x), 4, 'вентшахта — в овраг');
  // снаружи гермодверь закрыта — домофон, внутрь не пускает
  use(r, a, 'vault_156_door'); assert.equal(levelAt(a.s.x), 4);
});

test('156: «Вечер новостей» — вечером, без тряпки и когда Юра занят', () => {
  const { r, join } = room(); const a = join('A');
  setTime(r, 12); use(r, a, 'vault_156_toggle'); assert.ok(!r.vaults.flags.v156_news, 'днём — нет');
  use(r, a, 'vault_156_receiver'); assert.ok(r.vaults.flags.v156_cloth);
  setTime(r, 12); use(r, a, 'vault_156_toggle'); assert.ok(!r.vaults.flags.v156_news, 'днём — всё ещё нет');
  setTime(r, 20); use(r, a, 'vault_156_toggle'); assert.ok(!r.vaults.flags.v156_news, 'Юра у пульта не даёт');
  r.vaults.v156DialogEnd('v156_yura_away', a);   // «Тамара зовёт»: Юра отходит
  use(r, a, 'vault_156_toggle'); assert.ok(r.vaults.flags.v156_news, 'Юра ушёл — живой эфир');
  assert.equal(r.vaults.quests.q156_news.status, 'done');
});

test('156: Доска почёта, кофе, земля, рисунок и совет открывают гермоворота', () => {
  const { r, join } = room(); const a = join('A');
  use(r, a, 'vault_156_board'); assert.equal(r.vaults.restoredPortraits.size, 0, 'без доказательств — пусто');
  a.inv.v156_scout_badge = 1; r.vaults.v156DialogEnd('v156_medcard', a); r.vaults.setFlag('v156_clue_2237', true);
  assert.equal(a.inv.v156_medcard, 1, 'медкарта от Беловой');
  use(r, a, 'vault_156_board'); assert.ok(r.vaults.flags.v156_portraits, 'три имени вернулись');
  // кофе: без банки — нет; с банкой — пирог
  r.vaults.v156DialogEnd('v156_coffee_give', a); assert.notEqual(r.vaults.quests.q156_coffee.status, 'done');
  a.inv.v156_coffee = 1; r.vaults.v156DialogEnd('v156_coffee_give', a);
  assert.equal(r.vaults.quests.q156_coffee.status, 'done'); assert.equal(a.inv.v156_pie, 2); assert.ok(!a.inv.v156_coffee);
  use(r, a, 'vault_156_soil'); assert.equal(a.inv.v156_soil_bag, 1);
  r.vaults.v156DialogEnd('v156_soil_give', a); assert.equal(r.vaults.quests.q156_soil.status, 'done');
  r.vaults.v156DialogEnd('v156_bullies', a); run(r, 0.6); assert.ok(r.mission.flags.v156_drawing_held, 'рисунок у отряда');
  r.vaults.v156DialogEnd('v156_drawing_give', a); run(r, 0.6);
  assert.equal(r.vaults.quests.q156_bullies.status, 'done'); assert.ok(!r.mission.flags.v156_drawing_held);
  // совет: точка закрыта без улик
  run(r, 0.6); assert.ok(r.mission.flags.v156_evidence, 'отчёт 2237 — улика');
  assert.ok(WORLD.boxes.some(b => b.kind === 'door' && b.x === 1612), 'гермоворота закрыты');
  r.vaults.v156DialogEnd('v156_council_open', a); run(r, 0.6);
  assert.equal(r.vaults.flags.v156_door, 'open');
  assert.ok(r.mission.flags.v156_gate_open && r.mission.flags.v156_door_open && !r.mission.flags.v156_evidence);
  assert.ok(!WORLD.boxes.some(b => b.kind === 'door' && b.x === 1612), 'ворота открыты');
  r.vaults.v156DialogEnd('v156_council_secret', a); assert.equal(r.vaults.flags.v156_door, 'open', 'совет решает один раз');
  // снаружи — через дверь прямо в шлюз
  put(a, 374, 711); use(r, a, 'vault_156_door'); assert.equal(levelAt(a.s.x), 6, 'в шлюзе');
  // сохранение и восстановление
  const save = JSON.parse(JSON.stringify(r.vaults.save()));
  const { r: r2 } = room(); r2.vaults.restore(save); run(r2, 0.6);
  assert.ok(r2.mission.flags.v156_gate_open && r2.mission.flags.v156_portraits);
});

test('156: ящики и терминалы — только рядом; кража на глазах — розыск в убежище', () => {
  const { r, join } = room(); const a = join('A');
  put(a, 374, 711); r.vaults.on(a, { do: 'loot_container', id: 'c156_class_desk' });
  assert.ok(!r.vaults.lootedContainers.has('c156_class_desk'), 'с поверхности — нельзя');
  r.vaults.on(a, { do: 'open_terminal', id: 'term_156_overseer' }); assert.equal(r.vaults.view('A').activePanel, null);
  use(r, a, 'vault_156_c_class_desk'); assert.ok(r.vaults.lootedContainers.has('c156_class_desk') && a.inv.atomchik_int === 1);
  // холодильник Тамары: днём она за стойкой спиной к нему — можно стащить
  setTime(r, 12); use(r, a, 'vault_156_c_fridge');
  assert.ok(r.vaults.lootedContainers.has('c156_cafe_fridge') && !r.mission.flags.wanted_v156, 'за спиной — не видит');
  // перед стойкой — видит
  const b = join('B'); setTime(r, 12); put(b, 1568, 6.4);
  assert.equal(r.mission.towns.witness(b, 'v156'), 'Повар Тамара Букина');
  // кража при свидетеле — розыск в убежище
  r.vaults.lootedContainers.delete('c156_cafe_fridge'); r.mission.towns.witness = () => 'Повар Тамара Букина';
  use(r, b, 'vault_156_c_fridge');
  assert.ok(r.mission.flags.wanted_v156, 'видели — розыск');
});

test('156: судьбу двери решают вдвоём — один голос ждёт второго, спор не засчитывается, ушедший не держит совет', () => {
  const { r, join } = room(), a = join('A'), b = join('B'); run(r, 0.2);
  put(a, 1578, 0); put(b, 1580, 0);
  r.vaults.v156DialogEnd('v156_council_open', a); assert.equal(r.vaults.flags.v156_door, 'closed', 'ждём второго');
  r.vaults.v156DialogEnd('v156_council_secret', b); assert.equal(r.vaults.flags.v156_door, 'closed', 'голоса разошлись');
  r.vaults.v156DialogEnd('v156_council_open', b); assert.equal(r.vaults.flags.v156_door, 'open', 'договорились');
  const q = room(), c = q.join('C'), d = q.join('D'); run(q.r, 0.2); put(c, 1578, 0); put(d, 374, 700);
  q.r.vaults.v156DialogEnd('v156_council_ksenia', c); assert.equal(q.r.vaults.flags.v156_door, 'ksenia', 'напарник снаружи не держит совет');
});
