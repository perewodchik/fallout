// Места пустоши (M6): постройки не налезают на прежнюю долину, точки достижимы; карманы, замки, свидетели и розыск, штраф у старосты,
// клетки на Колесе, Король Покрышек, ополчение и торговый обоз.
import { OWNER_CONTAINERS } from '../../../packages/shared/src/legends/homes.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { acrossCounter, DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, ES, WORLD, INTERACT, CONTAINERS, NPCS, S, SURF, PLACE_BOXES, PLACE_INTERACT, PLACE_CONTAINERS, DWELLERS, PLACES, ENEMIES,
  BRIDGE_FOLK, MARKET_FOLK, wantedFlag, placeAt, pathStep, shove, type Box } from '@db/shared';

function room() {
  const r = new WorldRoom() as any;
  const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  const join = (id: string, profile: any = DEFAULT_PROFILE) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
const inside = (x: number, z: number, b: Box, pad = 0) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;
const solid = (b: Box) => b.kind !== 'bound' && b.kind !== 'water';
const withRandom = <T>(v: number, f: () => T): T => { const old = Math.random; Math.random = () => v; try { return f(); } finally { Math.random = old; } };
/** Ополчение поселения: подождать, пока Fauna расставит посты (игроки далеко) */
function spawnGuards(r: any, town: string) { run(r, 1.2); return r.enemies.filter((e: any) => e.tag === `wild:${town}_guard` && e.state !== ES.Dead); }

test('места: всё в границах поверхности и не налезает на прежнюю долину', () => {
  const prior = WORLD.boxes.filter(b => b.x > 250 && solid(b) && !PLACE_BOXES.includes(b));
  for (const b of PLACE_BOXES) {
    assert.ok(b.x - b.w / 2 > SURF.x0 && b.x + b.w / 2 < SURF.x1 && b.z - b.d / 2 > SURF.z0 && b.z + b.d / 2 < SURF.z1, `в границах: ${b.kind} ${b.x},${b.z}`);
    const hit = prior.find(o => (o.y ?? 0) < b.h && o.h > (b.y ?? 0) && Math.abs(o.x - b.x) < (o.w + b.w) / 2 && Math.abs(o.z - b.z) < (o.d + b.d) / 2 - 0.15);   // створка ворот заходит за столб на 10 см
    assert.ok(!hit, `${b.kind} ${b.x},${b.z} налезает на ${hit?.kind} ${hit?.x},${hit?.z}`);
  }
  for (const p of PLACES) assert.equal(placeAt(p.x, p.z)?.id, p.id, `центр места ${p.id}`);
});

// низкий помост (до 0,35 м) — ступень: на нём стоят, а не в нём
test('места: жители, точки E и тайники не внутри стен, до них можно дойти', () => {
  const boxes = WORLD.boxes.filter(b => b.x > 250 && solid(b));
  for (const d of DWELLERS) assert.ok(!boxes.some(b => b.kind !== 'cage' && !(b.slab && b.h <= 0.35) && !(d.sit && ['bench', 'bench2', 'table', 'prop'].includes(b.kind as string) && b.h < d.sit + 0.5) && (b.y ?? 0) < (d.y ?? 0) + 1.7 && b.h > (d.y ?? 0) + 0.05 && inside(d.x, d.z, b)), `житель ${d.id} не в стене`);   // пленники — в клетках, сидящие — на своей скамье
  // предмет может лежать на мебели (карта на парте), если рядом, в радиусе E, есть где встать
  const stand = (x: number, z: number, r: number) => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i * Math.PI / 8) * r, z + Math.sin(i * Math.PI / 8) * r]).some(([x, z]) => !boxes.some(b => (b.y ?? 0) < 1.7 && inside(x, z, b, 0.35)));
  for (const it of PLACE_INTERACT) { const at = boxes.filter(b => (b.y ?? 0) < (it.y ?? 0) + 1.8 && b.h > (it.y ?? 0) + 0.1 && !b.slab && inside(it.x, it.z, b, 0.25)); assert.ok(at.every(b => b.kind === 'prop' || b.kind === 'bench') && (!at.length || stand(it.x, it.z, it.r * 0.9)), `точка ${it.id} не в стене`); }
  // тайник можно стоять рядом: в радиусе подбора есть свободное место
  for (const c of PLACE_CONTAINERS) {
    const free = Array.from({ length: 16 }, (_, i) => [c.x + Math.cos(i * Math.PI / 8) * 1.2, c.z + Math.sin(i * Math.PI / 8) * 1.2]).some(([x, z]) => !boxes.some(b => (b.y ?? 0) < 1.7 && inside(x, z, b, 0.35)));
    assert.ok(free, `к тайнику ${c.id} можно подойти`);
  }
  // в каждую постройку ведёт путь: из точки у дороги — к сундуку внутри
  for (const [from, to] of [[[372, 550], [337.5, 565]], [[1252, 60], [1367, 81]], [[1252, 60], [1332, 75]], [[372, 60], [306, 6]]] as [number, number][][]) {
    let [x, z] = from, steps = 0;
    while (Math.hypot(x - to[0], z - to[1]) > 1.2 && steps++ < 1500) {
      const [wx, wz] = pathStep(x, z, to[0], to[1]), d = Math.hypot(wx - x, wz - z) || 1, k = Math.min(1, 0.4 / d);
      const n = { x, z }; shove(n, (wx - x) * k, (wz - z) * k, WORLD.boxes, 0.35); x = n.x; z = n.z;   // как ходит враг: скользит вдоль стен
    }
    assert.ok(steps < 1500, `дошли ${from}→${to}, застряли у ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  assert.ok(PLACE_INTERACT.every(i => INTERACT.includes(i)) && PLACE_CONTAINERS.every(c => CONTAINERS.includes(c)) && DWELLERS.every(d => NPCS.some(n => n.id === d.id)));
});

test('на одном месте один ящик: хозяйский сундук не стоит поверх обычного контейнера', () => {
  for (const o of OWNER_CONTAINERS) for (const c of CONTAINERS) assert.ok(Math.hypot(o.x - c.x, o.z - c.z) > 0.9 || Math.abs(c.y ?? 0) > 1.5, `${o.id} и ${c.id} — одно хранилище, опишите его один раз (homes.ts)`);
});

test('карманы: тихо и со спины — добыча и опыт, на глазах — розыск, ополчение к бою', () => {
  const { r, join, sent } = room(); join('A');
  const m = r.mission, a = r.players.get('A');
  const guards = spawnGuards(r, 'klyuch');
  assert.ok(guards.length > 0 && guards.every((e: any) => e.passive), 'ополчение Сухого Ключа мирное');
  // Лука смотрит на юг (на покупателей) — подходим с севера, никто больше не смотрит
  const it = INTERACT.find(i => i.id === 'pocket_luka')!;
  for (const g of guards) put(g, 900, 160);   // ополчение подальше — проверяем жителей
  put(a, it.x, it.z); a.crouch = true;
  withRandom(0, () => { m.startUse(a, 'pocket_luka'); run(r, 3); });
  assert.ok(a.looted.has('pocket_luka'), 'карманы обчищены'); assert.ok((a.inv.caps ?? 0) >= 30);
  assert.ok(!m.flags[wantedFlag('klyuch')], 'никто не видел');
  m.startUse(a, 'pocket_luka'); run(r, 0.1);
  assert.ok(fx(sent).some((f: any) => f.k === 'deny' && /пусты/.test(f.text)), 'второй раз — пусто');
  // староста: неудача — заметили руку
  const it2 = INTERACT.find(i => i.id === 'pocket_agafya')!; put(a, it2.x, it2.z);
  withRandom(0.99, () => { m.startUse(a, 'pocket_agafya'); run(r, 3); });
  assert.ok(m.flags[wantedFlag('klyuch')], 'розыск в Сухом Ключе');
  assert.ok(guards.every((e: any) => !e.passive), 'ополчение больше не мирное');
  // лавка в розыске не торгует
  const shop = INTERACT.find(i => i.id === 'shop_luka')!; put(a, shop.x, shop.z); m.startUse(a, 'shop_luka'); run(r, 0.1);
  assert.ok(fx(sent).some((f: any) => f.k === 'deny' && /Воров не обслуживаем/.test(f.text)));
});

test('розыск снимает староста: штраф крышками — ополчение опускает стволы', () => {
  const { r, join } = room(); join('A');
  const m = r.mission, a = r.players.get('A');
  const guards = spawnGuards(r, 'gora');
  m.towns.setWanted('gora', 'тест');
  assert.ok(guards.every((e: any) => !e.passive));
  a.inv.caps = 500;
  const talk = INTERACT.find(i => i.id === 'talk_gaika')!; put(a, talk.x, talk.z);
  m.startUse(a, 'talk_gaika'); run(r, 0.1);
  assert.equal(m.dlg?.node, 'wanted', 'Гайка сразу про розыск');
  m.choose(a, 0); run(r, 6);
  assert.ok(!m.flags[wantedFlag('gora')], 'розыск снят'); assert.equal(a.inv.caps, 500 - 150, 'штраф 150');
  run(r, 0.2); assert.ok(guards.every((e: any) => e.passive), 'ополчение снова мирное');
});

test('замки: без навыка и ключа — отказ, с ключом — открыто; тайник Риты — только после её спасения', () => {
  const { r, join, sent } = room(); join('A');
  const m = r.mission, a = r.players.get('A');
  const barn = CONTAINERS.find(c => c.id === 'k_barn')!;
  put(a, barn.x + 1, barn.z); r.loot('A', 'k_barn'); run(r, 0.05);
  assert.ok(!a.looted.has('k_barn') && fx(sent).some((f: any) => f.k === 'deny' && /Заперто/.test(f.text)), 'заперто');
  a.inv.barn_key = 1; r.loot('A', 'k_barn');
  assert.ok(a.looted.has('k_barn'), 'ключом открыли');
  const rita = CONTAINERS.find(c => c.id === 'h_rita')!; put(a, rita.x + 1, rita.z); r.loot('A', 'h_rita');
  assert.ok(!a.looted.has('h_rita'), 'тайника пока нет');
  m.flags.freed_rita = true; r.loot('A', 'h_rita');
  assert.ok(a.looted.has('h_rita') && a.inv.hunting, 'заначка Риты');
});

test('Колесо: клетка открыта отмычкой — Сенька свободен, староста платит; Король Покрышек — один раз, награда у Гайки', () => {
  const { r, join } = room(); join('A');
  const m = r.mission, a = r.players.get('A');
  const cage = INTERACT.find(i => i.id === 'cage_senka')!; put(a, cage.x, cage.z);
  m.startUse(a, 'cage_senka'); run(r, 9);
  assert.ok(m.flags.freed_senka, 'Сенька свободен');
  m.startUse(a, 'cage_senka'); run(r, 0.1); assert.ok(!a.use, 'пустая клетка больше не открывается');
  const caps = a.inv.caps ?? 0, ag = INTERACT.find(i => i.id === 'talk_agafya')!; put(a, ag.x, ag.z);
  m.startUse(a, 'talk_agafya'); run(r, 0.1); assert.equal(m.dlg?.node, 'senka_back'); run(r, 8);
  assert.equal(a.inv.caps, caps + 120, 'награда старосты');
  // Король: убить — флаг, награда, больше не появляется
  const kings = r.enemies.filter((e: any) => e.def.id === 'tireking' && e.state !== ES.Dead);
  if (!kings.length) { const k = r.spawnAt(ENEMIES.tireking, 311, 0); k.tag = 'wild:wheel_king'; kings.push(k); }
  assert.equal(kings.length, 1, 'Король один');
  r.damageEnemy(a, kings[0], 99999, 'торс', false); run(r, 0.1);
  assert.ok(m.flags.kingDead);
  put(a, 800, 350); run(r, 2.5);
  assert.ok(!r.enemies.some((e: any) => e.def.id === 'tireking' && e.state !== ES.Dead), 'Король не воскресает');
  const gk = INTERACT.find(i => i.id === 'talk_gaika')!; put(a, gk.x, gk.z); const c2 = a.inv.caps;
  m.startUse(a, 'talk_gaika'); run(r, 0.1); assert.equal(m.dlg?.node, 'bounty'); run(r, 8);
  assert.equal(a.inv.caps, c2 + 200, 'награда за Короля');
});

test('обоз: отдали груз без боя — тюк на земле, обоз уходит; тронули охрану — бой', () => {
  const { r, join } = room(); join('A');
  const m = r.mission, a = r.players.get('A');
  m.events.start('convoy', [600, 44]); const ev = m.events.ev;
  assert.equal(ev?.kind, 'convoy');
  const convoy = r.enemies.filter((e: any) => e.tag === 'ev');
  assert.ok(convoy.length >= 3 && convoy.every((e: any) => e.passive), 'обоз мирный');
  put(a, ev.x + 3, ev.z);
  m.towns.endDialog('convoy', 'convoy_yield', a); run(r, 0.1);
  assert.ok(r.drops.some((d: any) => d.items.caps === 120), 'тюк на земле'); assert.ok(!m.events.ev, 'событие кончилось');
  put(a, ev.x + 100, ev.z + 100); run(r, 2);
  assert.ok(!r.enemies.some((e: any) => e.tag === 'ev'), 'обоз ушёл за горизонт');
  // второй обоз: выстрел по охране — все к бою
  m.events.start('convoy', [560, 44]); const g = r.enemies.find((e: any) => e.tag === 'ev' && e.def.id === 'convoy_guard');
  r.damageEnemy(a, g, 5, 'торс', false);
  assert.ok(r.enemies.filter((e: any) => e.tag === 'ev').every((e: any) => !e.passive), 'обоз к бою');
});

test('стрелок на вышке Колеса видит поверх стены из машин', () => {
  const { r } = room();
  const [tx, tz] = [352, -11], def = ENEMIES.raider_tower;
  // снаружи у восточной стены (x 362): с земли за машинами не видно, с вышки — видно
  assert.ok(!r.los(354, -11, 362, -11, 1.4, 1.4), 'с земли не видно за стеной');
  assert.ok(r.los(tx, tz, 362, -11, (def.fly ?? 0) + 1.45, 1.4), 'с вышки видно');
});

test('разговор: через прилавок до жителя можно достать', () => {
  for (const d of DWELLERS) { const it = INTERACT.find(i => i.id === `talk_${d.id}`), k = acrossCounter(d); if (it && k) assert.ok(it.r >= Math.min(k, 3.3) + 0.2, `${d.id}: до места покупателя ${k.toFixed(2)} м, радиус ${it.r}`); }
  assert.ok(INTERACT.find(i => i.id === 'talk_u_zhorik')!.r > 2.7);
});

test('места: мелочь мест не ставится поверх обстановки домов (интерьер дома обставляет только homes.ts)', async () => {
  const { PLACE_PROPS, CHARACTER_HOMES } = await import('@db/shared');
  for (const h of CHARACTER_HOMES) for (const [kind, list] of Object.entries(PLACE_PROPS)) for (const [x, z] of list as [number, number][]) {
    const near = h.props.find(p => Math.hypot(p.x - x, p.z - z) < 0.9 && (p.y ?? 0) < 1);
    assert.ok(!near, `${kind} ${x.toFixed(1)},${z.toFixed(1)} стоит в ${near?.model} дома ${h.id}`);
  }
});

test('покупатели и прохожие рынка и моста не проходят сквозь вещи и жителей', () => {
  const bad: string[] = [];
  for (const [name, list] of [['рынок', MARKET_FOLK], ['мост', BRIDGE_FOLK]] as const) list.forEach((q, i) => {
    const pts: [number, number][] = [];
    if (!q.loop) pts.push([q.x, q.z]); else q.loop.forEach((a, k) => { const b = q.loop![(k + 1) % q.loop!.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25); for (let s = 0; s < n; s++) pts.push([a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n]); });
    for (const [x, z] of pts) {
      const w = WORLD.boxes.find(b => (b.y ?? 0) < 1.7 && b.h > 0.3 && Math.abs(x - b.x) < b.w / 2 + 0.25 && Math.abs(z - b.z) < b.d / 2 + 0.25);
      if (w) { bad.push(`${name} ${i}: ${x.toFixed(1)},${z.toFixed(1)} — ${w.kind} ${w.x},${w.z}`); break; }
    }
  });
  assert.deepEqual(bad, []);
});
