// Город «Прогресс» на плато (П18а): переходы из долины, путь до Арки, турникет с билетом, рамка и камера хранения, часы работы
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, WORLD, INTERACT, S, PLATEAU, PLATEAU_X0, PLATEAU_BOXES, PLATEAU_INTERACT, CROWD_LOOPS, PETRUSHKAS, RECRUITER, RIDES, levelAt, insideExpo, shove, type Box } from '@db/shared';

function room() {
  const r = new WorldRoom() as any;
  const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  const join = (id: string) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
const denied = (sent: any[], re: RegExp) => fx(sent).some((f: any) => f.k === 'deny' && re.test(f.text));
const inside = (x: number, z: number, b: Box, pad = 0) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;
const L = (x: number, z: number): [number, number] => [PLATEAU_X0 + x, z];
/** Дойти по точкам, скользя вдоль стен, как ходит враг. Возвращает, где застряли (или null — дошли) */
function walk(path: [number, number][]): string | null {
  let [x, z] = path[0];
  for (const [tx, tz] of path.slice(1)) {
    let steps = 0;
    while (Math.hypot(x - tx, z - tz) > 1.2) {
      if (steps++ > 4000) return `${(x - PLATEAU_X0).toFixed(1)},${z.toFixed(1)} → ${tx - PLATEAU_X0},${tz}`;
      const d = Math.hypot(tx - x, tz - z), k = Math.min(1, 0.4 / d), n = { x, z };
      shove(n, (tx - x) * k, (tz - z) * k, WORLD.boxes, 0.35); x = n.x; z = n.z;
    }
  }
  return null;
}

test('плато: сектор — поверхность, далеко от долины; точки E и места выхода свободны', () => {
  for (const b of PLATEAU_BOXES) { assert.equal(levelAt(b.x - b.w / 2), 4); assert.ok(b.x - b.w / 2 > 1900, 'плато не налезает на долину'); }
  const solid = WORLD.boxes.filter(b => b.kind !== 'bound');
  for (const it of PLATEAU_INTERACT) {
    assert.ok(INTERACT.includes(it), `${it.id} в общем списке`);
    if (!it.to) continue;
    assert.ok(!solid.some(b => inside(it.to![0], it.to![1], b, 0.4)), `выход ${it.id} не в стене`);
    const end = RIDES[it.id].to.at(-1)!; assert.ok(Math.hypot(end[0] - it.to[0], end[2] - it.to[1]) < 0.01, `сцена ${it.id} кончается там, где ставит сервер`);
  }
});

test('плато: от Серпантина, канализации и монорельса — до Арки; от турникета — к Шпилю, «Космосу», автоматам и Квартальным домам', () => {
  const road = PLATEAU.road.z, arch = L(0, 240), gate = [L(0, 222), L(-18, 128), L(-18, 92)];   // мимо фонтана «Дружба»
  for (const [name, path] of Object.entries({
    serp: [L(...PLATEAU.arriveSerp), L(-300, road), L(-40, road), arch],
    sewer: [L(...PLATEAU.arriveSewer), L(108, road), L(40, road), arch],
    rail: [L(...PLATEAU.arriveRail), L(-230, road), L(-40, road), arch],
    kassa: [arch, L(-30, 245)],
    spire: [...gate, L(0, 30), L(0, -60)],
    cosmos: [...gate, L(-14, 24), L(-110, -24), L(-110, -55)],
    slots: [...gate, L(-30, 70), L(-170, 74)],
    houses: [...gate, L(0, 30), L(40, 0), L(40, -60), L(46, -128), L(138, -130), L(138, -190)],
    bar: [arch, L(-60, road), L(-130, road), L(-130, 384)],
  } as Record<string, [number, number][]>)) {
    const stuck = walk(path);
    assert.ok(!stuck, `${name}: застряли у ${stuck}`);
  }
});

test('плато: толпа и трамвай не ходят сквозь фонтаны, лотки, скамьи и лачуги; мелочь улиц не стоит друг в друге', () => {
  const solid = PLATEAU_BOXES.filter(b => b.kind !== 'bound'), X0 = PLATEAU_X0;
  const inBox = (x: number, z: number, m: number) => solid.find(b => Math.abs(b.x - X0 - x) < b.w / 2 + m && Math.abs(b.z - z) < b.d / 2 + m);
  CROWD_LOOPS.forEach((l, li) => l.pts.forEach((a, i) => { const b = l.pts[(i + 1) % l.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (let s = 0; s <= L; s += 0.5) for (const lat of [-1.6, 0, 1.6]) { const x = a[0] + dx * s - dz * lat, z = a[1] + dz * s + dx * lat, h = inBox(x, z, 0.3);
      assert.ok(!h, `маршрут толпы ${li}, отрезок ${i}: (${x.toFixed(1)}, ${z.toFixed(1)}) внутри ${h?.kind}`); } }));
  for (const s of [-1, 1]) for (let x = -270; x <= 270; x++) { const h = inBox(x, s * PLATEAU.prospect.tram, 1.2); assert.ok(!h, `трамвай на x ${x} задевает ${h?.kind}`); }
  const small = new Set(['bench', 'barrel', 'pillar', 'stall']);
  for (const a of PLATEAU_BOXES) if (small.has(a.kind)) for (const b of PLATEAU_BOXES) if (a !== b && b.kind !== 'bound' && !(a.kind === 'pillar' && a.h > 10) && !(b.kind === 'pillar' && b.h > 10))
    assert.ok(!(Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2), `${a.kind} (${(a.x - X0).toFixed(1)}, ${a.z.toFixed(1)}) стоит в ${b.kind}`);
});

test('плато: Серпантин наверх и обратно — сценой, Клод не остаётся внизу', () => {
  const { r, join } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  put(a, ...PLATEAU.surfSerp); m.startUse(a, 'zp_up'); run(r, 6);
  assert.ok(Math.hypot(a.s.x - L(...PLATEAU.arriveSerp)[0], a.s.z - PLATEAU.arriveSerp[1]) < 1, `на плато: ${a.s.x},${a.s.z}`);
  assert.equal(levelAt(a.s.x), 4);
  const it = INTERACT.find(i => i.id === 'zp_down')!; put(a, it.x, it.z); m.startUse(a, 'zp_down'); run(r, 6);
  assert.ok(Math.hypot(a.s.x - PLATEAU.surfSerp[0], a.s.z - PLATEAU.surfSerp[1]) < 1, 'снова в долине');
  // канализация — с удержанием E
  put(a, ...PLATEAU.surfSewer); m.startUse(a, 'zp_sewer_in'); run(r, 5.5);
  assert.ok(Math.hypot(a.s.x - L(...PLATEAU.arriveSewer)[0], a.s.z - PLATEAU.arriveSewer[1]) < 1, 'вылезли у Котлована');
});

test('плато: монорельс — только когда «Стрела» ходит', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  put(a, ...PLATEAU.surfRail); m.startUse(a, 'zp_rail_up'); run(r, 0.2);
  assert.ok(denied(sent, /Монорельс стоит/)); assert.ok(a.s.x < 1480);
  r.legends.set('strela_running', true); m.startUse(a, 'zp_rail_up'); run(r, 6);
  assert.ok(Math.hypot(a.s.x - L(...PLATEAU.arriveRail)[0], a.s.z - PLATEAU.arriveRail[1]) < 1, 'приехали на «Выставку»');
});

test('Арка: без билета не пускает, касса продаёт, рамка сдаёт автомат в камеру хранения, на выходе — возвращает', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  r.worldTime = 12 * 60;
  const tin = INTERACT.find(i => i.id === 'zp_turn_in')!, tout = INTERACT.find(i => i.id === 'zp_turn_out')!, kassa = INTERACT.find(i => i.id === 'zp_kassa')!;
  put(a, tin.x, tin.z); m.startUse(a, 'zp_turn_in'); run(r, 0.2);
  assert.ok(denied(sent, /нужен билет/)); assert.ok(!insideExpo(a.s.x, a.s.z));
  a.inv.caps = 150; put(a, kassa.x, kassa.z); m.startUse(a, 'zp_kassa'); run(r, 0.2);
  assert.equal(a.inv.zavtra_ticket, 1, 'билет куплен'); assert.equal(a.inv.caps, 50);
  // с автоматом и пистолетом: автомат — в ячейку, пистолет остаётся
  a.inv.smg = 1; a.inv.pistol10 = 1; r.draw(a, 'smg');
  put(a, tin.x, tin.z); m.startUse(a, 'zp_turn_in'); run(r, 4);
  assert.ok(insideExpo(a.s.x, a.s.z), `внутри Выставки: ${a.s.x - PLATEAU_X0},${a.s.z}`);
  assert.ok(!a.inv.smg, 'автомат сдан'); assert.equal(a.inv.pistol10, 1, 'пистолет в кобуре можно');
  assert.equal(a.inv.zavtra_locker_tag, 1, 'выдан номерок'); assert.notEqual(a.weapon, 'smg');
  put(a, tout.x, tout.z); m.startUse(a, 'zp_turn_out'); run(r, 4);
  assert.ok(!insideExpo(a.s.x, a.s.z), 'вышли за Арку');
  assert.equal(a.inv.smg, 1, 'автомат вернули'); assert.ok(!a.inv.zavtra_locker_tag, 'номерок забрали');
});

test('Арка: ночью закрыто; с Почётным пропуском — без досмотра', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  const tin = INTERACT.find(i => i.id === 'zp_turn_in')!;
  a.inv.zavtra_vip_pass = 1; a.inv.rifle = 1;
  r.worldTime = 23 * 60 + 30; put(a, tin.x, tin.z); m.startUse(a, 'zp_turn_in'); run(r, 0.2);
  assert.ok(denied(sent, /закрыта/)); assert.ok(!insideExpo(a.s.x, a.s.z));
  r.worldTime = 10 * 60; m.startUse(a, 'zp_turn_in'); run(r, 4);
  assert.ok(insideExpo(a.s.x, a.s.z)); assert.equal(a.inv.rifle, 1, 'Почётного не досматривают');
});

test('плато: Директор говорит в репродукторы в начале часа, «Петрушки» зовут ночью, вербовщик — днём; слышно только рядом', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A');
  const says = (who: RegExp) => fx(sent).filter((f: any) => f.k === 'say' && who.test(f.who));
  put(a, ...L(0, 150)); r.worldTime = 11 * 60 + 59.5; run(r, 0.2); sent.length = 0;
  r.worldTime = 12 * 60 + 0.5; run(r, 0.2);
  const d = says(/Директор/); assert.equal(d.length, 1, 'одно объявление в начале часа'); assert.ok(d[0].near && d[0].near[2] > 300, 'слышно на всём плато');
  run(r, 2); assert.equal(says(/Директор/).length, 1, 'не повторяет в тот же час');
  put(a, ...L(RECRUITER.x + 2, RECRUITER.z)); run(r, 0.5); assert.equal(says(/Вербовщик/).length, 1, 'вербовщик днём');
  r.worldTime = 1 * 60; const [px, pz] = PETRUSHKAS[0]; put(a, ...L(px + 3, pz)); run(r, 0.5);
  assert.ok(says(/Петрушка/).length >= 1, '«Петрушка» зовёт ночью');
  sent.length = 0; put(a, 726, 0); r.worldTime = 15 * 60 + 0.5; run(r, 0.5); assert.equal(says(/Директор/).length, 0, 'в долине Директора не слышно');
});
