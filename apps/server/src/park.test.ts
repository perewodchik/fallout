// Парк Чудес (#164, #099, #134): касса и колесо обозрения — сесть в кабину, прокатиться, сойти только внизу; карусель и качели;
// круглые столкновения фонтанов — у чаши нет невидимых углов, в воду не войти. Данные — packages/shared/src/legends/plateauPark.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, WORLD, INTERACT, S, PLATEAU, PLATEAU_X0, FERRIS, DRUZHBA, PROSPECT_FOUNTAIN, WHEEL_DECK, WHEEL_DECK_Y, WHEEL_BROKEN, WHEEL_FARE, CAROUSEL, ELECTRO, TIR_DAILY_LIMIT, TIR_PRIZES, electroMoving, cabinAtDeck, shove, type Box } from '@db/shared';

function room() {
  const r = new WorldRoom() as any;
  const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  const join = (id: string) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number, y = 0) => { p.s = { ...p.s, x, z, y, vx: 0, vy: 0, vz: 0, ground: true }; };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
const denied = (sent: any[], re: RegExp) => fx(sent).some((f: any) => f.k === 'deny' && re.test(f.text));
const it = (id: string) => INTERACT.find(i => i.id === id)!;
const use = (r: any, p: any, id: string) => { r.mission.startUse(p, id); run(r, 0.2); };
/** Перемотать часы сервера к мигу, когда у площадки стоит рабочая кабина */
function toCabin(r: any) { for (let k = 0; k < 20000; k++) { const i = cabinAtDeck(r.tick / SERVER_HZ); if (i >= 0 && !WHEEL_BROKEN.includes(i)) return i; r.tick++; } throw new Error('кабина не пришла'); }

test('колесо обозрения: касса продаёт билет за жетоны, у двери сажают в кабину, кабина везёт наверх, сойти — только внизу', () => {
  const { r, join, sent } = room(); join('A'); join('B'); const a = r.players.get('A'), b = r.players.get('B');
  const kassa = it('zp_wheel_kassa'), door = it('zp_wheel');
  put(a, door.x, door.z, WHEEL_DECK_Y); use(r, a, 'zp_wheel'); assert.ok(denied(sent, /Без билета/), 'без билета не сажают');
  put(a, kassa.x, kassa.z); a.inv.zavtra_chip = 1; use(r, a, 'zp_wheel_kassa'); assert.ok(denied(sent, /жетона/)); assert.ok(!a.inv.zavtra_wheel_ticket);
  a.inv.zavtra_chip = WHEEL_FARE + 2; b.inv.zavtra_chip = WHEEL_FARE; use(r, a, 'zp_wheel_kassa'); put(b, kassa.x, kassa.z); use(r, b, 'zp_wheel_kassa');
  assert.equal(a.inv.zavtra_wheel_ticket, 1); assert.equal(a.inv.zavtra_chip, 2); assert.equal(b.inv.zavtra_wheel_ticket, 1); assert.ok(!b.inv.zavtra_chip);
  const i = toCabin(r);
  put(a, door.x, door.z, WHEEL_DECK_Y); put(b, door.x + 0.3, door.z, WHEEL_DECK_Y); use(r, a, 'zp_wheel'); use(r, b, 'zp_wheel');
  const ca = r.chairs.of('A'), cb = r.chairs.of('B');
  assert.ok(ca?.park && cb?.park, 'оба сели'); assert.equal(ca.park.split(':')[1], String(i)); assert.equal(cb.park.split(':')[1], String(i), 'вдвоём — в одной кабине');
  assert.notEqual(ca.park, cb.park, 'на разных местах'); assert.ok(!a.inv.zavtra_wheel_ticket, 'билет оторван');
  run(r, FERRIS.period / 2);
  assert.ok(a.s.y > FERRIS.hub + FERRIS.r - FERRIS.hang - 1.5, `наверху: y = ${a.s.y.toFixed(1)}`);
  assert.ok(Math.abs(a.s.x - b.s.x) < 1.2 && Math.abs(a.s.y - b.s.y) < 0.01, 'едут вместе');
  r.chairs.leave('A'); assert.ok(r.chairs.of('A'), 'наверху дверь не открывают'); assert.ok(denied(sent, /внизу/));
  run(r, FERRIS.period / 2 - 0.5); toCabin(r); run(r, 0.05);
  r.chairs.leave('A'); assert.ok(!r.chairs.of('A'), 'внизу сошли');
  assert.ok(Math.abs(a.s.y - WHEEL_DECK_Y) < 0.01 && a.s.z > WHEEL_DECK.z0 && a.s.z < WHEEL_DECK.z1 && a.s.x - PLATEAU_X0 > WHEEL_DECK.x0 && a.s.x - PLATEAU_X0 < WHEEL_DECK.x1, `на площадке: ${a.s.x - PLATEAU_X0}, ${a.s.y}, ${a.s.z}`);
  run(r, 1); assert.ok(Math.abs(a.s.y - WHEEL_DECK_Y) < 0.15, `стоит на площадке, а не провалился: y = ${a.s.y}`);
});

test('карусель и качели: садятся с любой стороны платформы, едут по кругу, встают рядом', () => {
  const { r, join } = room(); join('A'); const a = r.players.get('A');
  const g = it('zp_carousel'); put(a, g.x, g.z); use(r, a, 'zp_carousel'); const c = r.chairs.of('A'); assert.ok(c?.park?.startsWith('c:'), 'на лошадке');
  const x0 = a.s.x, z0 = a.s.z; run(r, 2); assert.ok(Math.hypot(a.s.x - x0, a.s.z - z0) > 1, 'карусель везёт');
  assert.ok(Math.abs(Math.hypot(a.s.x - PLATEAU_X0 - CAROUSEL.x, a.s.z - CAROUSEL.z) - CAROUSEL.outer) < 1.6, 'по кругу');
  r.chairs.leave('A'); assert.ok(!r.chairs.of('A')); assert.ok(Math.hypot(a.s.x - PLATEAU_X0 - CAROUSEL.x, a.s.z - CAROUSEL.z) > CAROUSEL.r, 'встал снаружи платформы');
  // посадка с обратной (северной/западной) стороны платформы (#196)
  for (const id of ['zp_carousel_2', 'zp_carousel_4', 'zp_carousel_6']) {
    const p2 = it(id); assert.ok(p2, `точка посадки ${id} есть`);
    put(a, p2.x, p2.z); use(r, a, id); assert.ok(r.chairs.of('A')?.park?.startsWith('c:'), `сел с ${id}`);
    r.chairs.leave('A');
  }
  const s = it('zp_swing'); put(a, s.x, s.z); use(r, a, 'zp_swing'); assert.ok(r.chairs.of('A')?.park?.startsWith('s:'), 'на качелях');
  r.chairs.leave('A'); run(r, 0.5); assert.ok(!r.chairs.of('A'));
});

test('электродром: садятся в машинку у калитки, вдвоём — в разные, сеанс везёт, между сеансами стоят, встают у калитки', () => {
  const E = PLATEAU.electrodrome; assert.deepEqual([ELECTRO.x, ELECTRO.z, ELECTRO.w, ELECTRO.d], [E.x, E.z, E.w, E.d], 'электродром — тот же, что в раскладке города');
  const { r, join } = room(); join('A'); join('B'); const a = r.players.get('A'), b = r.players.get('B');
  while (!electroMoving(r.tick / SERVER_HZ + 1) || !electroMoving(r.tick / SERVER_HZ + 4)) r.tick++;
  const g = it('zp_electro'); put(a, g.x, g.z); put(b, g.x + 0.3, g.z); use(r, a, 'zp_electro'); use(r, b, 'zp_electro');
  const ca = r.chairs.of('A'), cb = r.chairs.of('B'); assert.ok(ca?.park?.startsWith('e:') && cb?.park?.startsWith('e:'), 'оба в машинках'); assert.notEqual(ca.park, cb.park, 'в разных');
  const x0 = a.s.x, z0 = a.s.z; run(r, 2); assert.ok(Math.hypot(a.s.x - x0, a.s.z - z0) > 1.5, 'машинка едет');
  const inside = (p: any) => Math.abs(p.s.x - PLATEAU_X0 - E.x) < E.w / 2 - 1 && Math.abs(p.s.z - E.z) < E.d / 2 - 1;
  assert.ok(inside(a) && inside(b), 'внутри арены');
  while (electroMoving(r.tick / SERVER_HZ)) r.tick++; run(r, 0.1); const x1 = a.s.x; run(r, 3); assert.ok(Math.abs(a.s.x - x1) < 0.01, 'между сеансами стоят');
  r.chairs.leave('A'); assert.ok(!r.chairs.of('A')); assert.ok(a.s.z < E.z - E.d / 2, 'встал у калитки, снаружи сетки');
});

test('тир: пять пулек за жетон, призы за меткость, лимит игр в игровой день на жителя (#197)', () => {
  const { r, join, sent } = room(); join('A'); join('B'); const a = r.players.get('A'), b = r.players.get('B'), g = it('zp_tir');
  put(a, g.x, g.z); put(b, g.x, g.z);
  use(r, a, 'zp_tir'); assert.ok(denied(sent, /жетон/), 'без жетона не стреляют');
  a.inv.zavtra_chip = 20; b.inv.zavtra_chip = 5; const rand = Math.random;
  try {
    // промах: минус 1 жетон, без медведя
    Math.random = () => 0.99; use(r, a, 'zp_tir'); assert.equal(a.inv.zavtra_chip, 19); assert.ok(!a.inv.zavtra_bear, 'мимо — без медведя');
    // пять из пяти: минус 1 жетон + приз TIR_PRIZES[5] и медведь
    Math.random = () => 0; use(r, a, 'zp_tir'); assert.equal(a.inv.zavtra_chip, 19 - 1 + TIR_PRIZES[5], 'призовые жетоны за 5/5'); assert.equal(a.inv.zavtra_bear, 1, 'пять из пяти — медведь');
    // доигрываем до дневного лимита
    Math.random = () => 0.99;
    for (let k = 2; k < TIR_DAILY_LIMIT; k++) use(r, a, 'zp_tir');
    const chipsAtCap = a.inv.zavtra_chip; sent.length = 0;
    use(r, a, 'zp_tir');
    assert.ok(denied(sent, /Лимит тира/), 'после дневного лимита играть нельзя');
    assert.equal(a.inv.zavtra_chip, chipsAtCap, 'жетон при отказе не списывается');
    // у напарника свой независимый лимит
    sent.length = 0; use(r, b, 'zp_tir'); assert.ok(!denied(sent, /Лимит тира/), 'у второго игрока свой лимит');
    // на следующий игровой день лимит сбрасывается
    r.worldDay += 1; sent.length = 0; use(r, a, 'zp_tir');
    assert.ok(!denied(sent, /Лимит тира/), 'на следующий день снова можно играть');
    assert.equal(a.inv.zavtra_chip, chipsAtCap - 1);
  } finally { Math.random = rand; }
  assert.ok(fx(sent).some((f: any) => f.k === 'say' && f.who === 'Тирщица'), 'тирщица отвечает');
});

test('фонтаны: столкновение — круг по чаше; у края нет невидимого угла, в воду не войти', () => {
  const water = WORLD.boxes.filter((b: Box) => b.kind === 'water');
  const probe = (cx: number, cz: number, r: number) => {
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, s = { x: cx + Math.cos(a) * (r + 0.42), z: cz + Math.sin(a) * (r + 0.42), y: 0 } as any;
      const x0 = s.x, z0 = s.z; shove(s, 0, 0, water, 0.35);
      assert.ok(Math.hypot(s.x - x0, s.z - z0) < 0.05, `у борта (${k}) не толкает: ${(x0 - PLATEAU_X0).toFixed(1)},${z0.toFixed(1)}`);
      const w = { x: cx + Math.cos(a) * (r - 0.6), z: cz + Math.sin(a) * (r - 0.6) };
      assert.ok(water.some((b: Box) => Math.abs(w.x - b.x) < b.w / 2 && Math.abs(w.z - b.z) < b.d / 2), `вода под краем (${k})`);
    }
  };
  probe(PLATEAU_X0 + DRUZHBA.x, DRUZHBA.z, DRUZHBA.r);
  for (const x of PLATEAU.fountains) probe(PLATEAU_X0 + x, PLATEAU.prospect.z, PROSPECT_FOUNTAIN.r);
});

test('без тока колесо и карусель стоят: не сажают, а застрявший в кабине выходит на площадку', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A');
  const door = it('zp_wheel'); a.inv.zavtra_wheel_ticket = 1; toCabin(r); put(a, door.x, door.z, WHEEL_DECK_Y); use(r, a, 'zp_wheel'); assert.ok(r.chairs.of('A'), 'сел');
  run(r, FERRIS.period / 3); assert.ok(a.s.y > WHEEL_DECK_Y + 3, 'уехал наверх');
  r.legends.set('m11_sun', 'dark'); run(r, 0.5); const y = a.s.y; run(r, 3); assert.equal(a.s.y, y, 'кабина стоит');
  r.chairs.leave('A'); assert.ok(!r.chairs.of('A'), 'без тока выпускают'); assert.ok(Math.abs(a.s.y - WHEEL_DECK_Y) < 0.01, 'спустили на площадку');
  const g = it('zp_carousel'); put(a, g.x, g.z); use(r, a, 'zp_carousel'); assert.ok(!r.chairs.of('A')); assert.ok(denied(sent, /тока нет/));
});
