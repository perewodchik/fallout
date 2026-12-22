// Город «Прогресс» на плато (П18а): переходы из долины, путь до Арки, турникет с билетом, рамка и камера хранения, часы работы
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, WORLD, INTERACT, DIALOGS, S, PLATEAU, PLATEAU_X0, PLATEAU_BOXES, PROSPEKT_BOXES, PROSPECT_SHOPS, CAFE_MENU, BARKER_AT, PLATEAU_INTERACT, CROWD_LOOPS, PETRUSHKAS, PROGRESS_FOLK, PROGRESS_DIALOGS, FOLK_PROPS, KVASS_CUP, ITEMS, RECRUITER, RIDES, EXPO_KPP, EXPO_TOP, EXPO_TRANSIT, EXPO_DWELLERS, PARTERRES, PARK_BENCHES, IZOB_HALL, levelAt, insideExpo, inPlateau, optionOpen, shove, type Box } from '@db/shared';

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

test('плато: от Серпантина и монорельса — до Арки; от турникета — к Шпилю, «Космосу», автоматам и Квартальным домам', () => {
  const P = PLATEAU, Z1 = P.wall.z1, road = P.road.z, arch = L(0, Z1 + 10), gate = [L(0, Z1 - 8), L(-4, 101), L(-10.2, 96), L(-10.2, 76), L(-4, 71), L(-4, 67)];   // мимо фонтана «Дружба»
  const door = (p: { x: number; z: number; d: number }) => L(p.x, p.z + p.d / 2 + 2), front = P.prospect.z - P.prospect.walk;
  for (const [name, path] of Object.entries({
    serp: [L(...PLATEAU.arriveSerp), L(P.arriveSerp[0] + 8, road), L(-20, road), arch],
    rail: [L(...PLATEAU.arriveRail), L(P.arriveRail[0], road), L(-20, road), arch],
    kassa: [arch, L(-30, Z1 + 15)],
    spire: [...gate, L(0, front), door(P.spire)],
    cosmos: [...gate, L(-4, front), L(P.cosmos.x, front), door(P.cosmos)],
    slots: [...gate, L(-8, 66.3), L(P.automatics.x, 66.3), L(P.automatics.x, P.automatics.z - P.automatics.d / 2 - 2)],
    clinic: [...gate, L(-4, front), L(-51, front), L(-51, 31), L(-51, 4), L(P.health.x, 4), door(P.health)],
    houses: [...gate, L(0, front), L(49.5, front), L(49.5, 3.1), L(0, 3.1), L(0, -17.6), L(40, -17.6)],   // участки закрыты штакетником: на вторую улицу — в обход по краю,
    bar: [arch, L(-20, road), L(-78, road), L(-78, P.bar.z), L(P.bar.x + P.bar.w / 2 + 6, P.bar.z - 6)],
  } as Record<string, [number, number][]>)) {
    const stuck = walk(path);
    assert.ok(!stuck, `${name}: застряли у ${stuck}`);
  }
});

test('плато: толпа не ходит сквозь фонтаны, лотки, скамьи, павильоны отдыха и лачуги; мелочь улиц не стоит друг в друге', () => {
  const ALL = [...PLATEAU_BOXES, ...PROSPEKT_BOXES], solid = ALL.filter(b => b.kind !== 'bound'), X0 = PLATEAU_X0;   // трамвая больше нет (#145, #163)
  const inBox = (x: number, z: number, m: number) => solid.find(b => Math.abs(b.x - X0 - x) < b.w / 2 + m && Math.abs(b.z - z) < b.d / 2 + m);
  CROWD_LOOPS.forEach((l, li) => l.pts.forEach((a, i) => { const b = l.pts[(i + 1) % l.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (let s = 0; s <= L; s += 0.5) for (const lat of [-1.6, 0, 1.6]) { const x = a[0] + dx * s - dz * lat, z = a[1] + dz * s + dx * lat, h = inBox(x, z, 0.3);
      assert.ok(!h, `маршрут толпы ${li}, отрезок ${i}: (${x.toFixed(1)}, ${z.toFixed(1)}) внутри ${h?.kind}`); } }));
  const small = new Set(['bench', 'barrel', 'pillar', 'stall']);
  for (const a of ALL) if (small.has(a.kind)) for (const b of ALL) if (a !== b && b.kind !== 'bound' && !(a.kind === 'pillar' && (a.h > 10 || b.kind === 'water')) && !(b.kind === 'pillar' && b.h > 10))   // скульптура «Дружбы» стоит в чаше
    assert.ok(!(Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 && (b.y ?? 0) < a.h && (a.y ?? 0) < b.h), `${a.kind} (${(a.x - X0).toFixed(1)}, ${a.z.toFixed(1)}) стоит в ${b.kind}`);
});

test('плато: жители за делом стоят на земле, не в стенах и вещах, не на пути толпы; сидят на своём сиденье; у каждого есть разговор', () => {
  const X0 = PLATEAU_X0, solid = [...PLATEAU_BOXES, ...PROSPEKT_BOXES].filter(b => b.kind !== 'bound');
  const segDist = (x: number, z: number, a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
  assert.ok(PROGRESS_FOLK.length >= 15, 'город не пустой: не меньше 15 жителей за делом');
  for (const f of PROGRESS_FOLK) {
    const x = f.x - X0, z = f.z;
    assert.ok(inPlateau(f.x) && z > PLATEAU.edge.z0 && z < PLATEAU.edge.z1, `${f.name}: вне плато`);
    const seat = f.sit ? solid.find(b => Math.abs(b.x - f.x) < b.w / 2 && Math.abs(b.z - z) < b.d / 2 && b.h > f.sit! - 0.1 && b.h < f.sit! + 0.5) : undefined;
    if (f.sit) assert.ok(seat && (seat.kind === 'bench'), `${f.name}: сидит на высоте ${f.sit} м, а сиденья под ним нет`);
    const h = solid.find(b => b !== seat && (b.y ?? 0) < 2 && Math.abs(b.x - f.x) < b.w / 2 + 0.25 && Math.abs(b.z - z) < b.d / 2 + 0.25);   // над головой (этаж над залом кафе) — не мешает
    assert.ok(!h, `${f.name} (${x.toFixed(1)}, ${z.toFixed(1)}) стоит в ${h?.kind} (${h && (h.x - X0).toFixed(1)}, ${h?.z.toFixed(1)})`);
    for (const l of CROWD_LOOPS) l.pts.forEach((a, i) => { const d = segDist(x, z, a, l.pts[(i + 1) % l.pts.length]); assert.ok(d > 1.8, `${f.name}: на пути толпы (${d.toFixed(1)} м)`); });
    for (const o of PROGRESS_FOLK) if (o !== f) assert.ok(Math.hypot(o.x - f.x, o.z - z) > 0.9, `${f.name} стоит в ${o.name}`);
    const tree = PROGRESS_DIALOGS[f.id]; assert.ok(tree?.start, `${f.name}: нет разговора`);
    assert.ok(Object.values(tree).every(n => !n.who || n.who === f.name), `${f.name}: в разговоре чужое имя`);
  }
  for (const [k, x, z] of FOLK_PROPS) assert.ok(inPlateau(x + X0) && z > PLATEAU.edge.z0 && z < PLATEAU.edge.z1, `вещь ${k} вне плато`);
});

test('КПП «Серпантин»: пешком не пройти; машина без пропуска стоит; с пропуском — наверх со всеми, кто в ней, и обратно', () => {
  const { r, join, sent } = room(); join('A'); join('B'); const a = r.players.get('A'), b = r.players.get('B'), g = r.garage, c = g.cars[0];
  // пешком: шлагбаум с воротами не пускает, сержант окликает
  assert.ok(walk([[EXPO_KPP.x - 8, 350], [EXPO_KPP.x + 8, 350]]), 'пешком через КПП не пройти');
  put(a, EXPO_KPP.x - 3, 350); put(b, EXPO_KPP.x - 3, 352); run(r, 0.5);
  assert.ok(fx(sent).some((f: any) => f.k === 'say' && /Пешим наверх нельзя/.test(f.text)), 'окрик пешим');
  // машина у шлагбаума без пропуска: стоит
  c.s = { ...c.s, x: EXPO_KPP.x - 5, z: 350, yaw: -Math.PI / 2, vx: 0, vz: 0 }; c.seats[0] = 'A'; c.seats[1] = 'B'; run(r, 1);
  assert.ok(denied(sent, /нужен пропуск/)); assert.ok(!inPlateau(c.s.x), 'не пустили');
  // пропуск у водителя — едут оба
  a.inv.zavtra_ticket = 1; sent.length = 0; run(r, EXPO_TRANSIT + 0.5);
  assert.ok(fx(sent).some((f: any) => f.k === 'transit' && f.ids.includes('A') && f.ids.includes('B')), 'затемнение у обоих');
  for (const p of [a, b]) { assert.ok(inPlateau(p.s.x), `${p.id} на плато`); assert.equal(levelAt(p.s.x), 4); }
  assert.ok(Math.hypot(c.s.x - EXPO_TOP.up.x, c.s.z - EXPO_TOP.up.z) < 3, `машина на улице Сто первого: ${c.s.x - PLATEAU_X0},${c.s.z}`);
  assert.ok(!walk([[EXPO_TOP.up.x, EXPO_TOP.up.z], ...[L(-20, PLATEAU.road.z), L(0, PLATEAU.wall.z1 + 10)]]), 'от места высадки — до Арки');
  // обратно: к воротам Серпантина наверху
  run(r, 6); c.s = { ...c.s, x: (EXPO_TOP.car.x0 + EXPO_TOP.car.x1) / 2, z: (EXPO_TOP.car.z0 + EXPO_TOP.car.z1) / 2 }; run(r, EXPO_TRANSIT + 0.5);
  for (const p of [a, b]) assert.ok(!inPlateau(p.s.x) && Math.hypot(p.s.x - EXPO_KPP.back.x, p.s.z - EXPO_KPP.back.z) < 4, `${p.id} внизу: ${p.s.x},${p.s.z}`);
});

test('КПП «Серпантин»: сержант продаёт суточный на всех у будки, по гостевому списку — бессрочный; наверху без машины везёт грузовик', () => {
  const { r, join } = room(); join('A'); join('B'); const a = r.players.get('A'), b = r.players.get('B'), m = r.mission;
  const say = (p: any, npc: string, picks: string[]) => {
    const it = INTERACT.find(i => i.id === `talk_${npc}`)!; put(p, it.x, it.z); m.startUse(p, it.id); assert.ok(m.dlg, `не говорит ${npc}`);
    for (const t of picks) { const l = DIALOGS[npc][m.dlg.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${m.dlg.node}: ${t}`); m.choose(p, i); }
    if (DIALOGS[npc][m.dlg.node].end) m.endDialog(); else m.dropDialog(); run(r, 0.2);
  };
  const sg = EXPO_DWELLERS.find(d => d.id === 'expo_sgt')!; put(b, sg.x + 1.5, sg.z - 1);
  a.inv.caps = 100; say(a, 'expo_sgt', ['Сколько стоит', 'Берём']); assert.ok(!a.inv.expo_car_pass, 'на 100 крышек не продаёт'); assert.equal(a.inv.caps, 100);
  a.inv.caps = 200; put(b, sg.x + 1.5, sg.z - 1); say(a, 'expo_sgt', ['Сколько стоит', 'Берём']); assert.equal(a.inv.caps, 50); assert.equal(a.inv.expo_car_pass, 1); assert.equal(b.inv.expo_car_pass, 1, 'напарнику тоже');
  assert.ok(!a.inv.zavtra_ticket, 'пропуск на машину — не билет на Выставку (#121)');
  assert.ok(!DIALOGS.expo_sgt.start.options!.some(o => o.needFlag === 'm11_call' && optionOpen(o, m.knows)), 'про список молчат до вызова Директора');
  m.flags.m11_call = true; say(a, 'expo_sgt', ['гостевом списке']); assert.equal(a.inv.expo_guest_pass, 1); assert.equal(b.inv.expo_guest_pass, 1);
  // наверху без машины: грузовик за 20 крышек — вниз, к будке
  const top = EXPO_DWELLERS.find(d => d.id === 'expo_top')!; put(a, top.x, top.z - 1); a.inv.caps = 20;
  say(a, 'expo_top', ['Отвезите']); run(r, EXPO_TRANSIT);
  assert.ok(!inPlateau(a.s.x) && Math.hypot(a.s.x - EXPO_TOP.walkDown[0], a.s.z - EXPO_TOP.walkDown[1]) < 2, `внизу у КПП: ${a.s.x},${a.s.z}`); assert.ok(!a.inv.caps);
});

test('Арка: без билета не пускает, касса продаёт, рамка сдаёт автомат в камеру хранения, на выходе — возвращает', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  r.worldTime = 12 * 60;
  const tin = INTERACT.find(i => i.id === 'zp_turn_in')!, tout = INTERACT.find(i => i.id === 'zp_turn_out')!, kassa = INTERACT.find(i => i.id === 'zp_kassa')!;
  put(a, tin.x, tin.z); m.startUse(a, 'zp_turn_in'); run(r, 0.2);
  assert.ok(denied(sent, /нужен билет/)); assert.ok(!insideExpo(a.s.x, a.s.z));
  // суточный пропуск на машину с КПП — не билет (#121): турникет его не берёт
  a.inv.expo_car_pass = 1; sent.length = 0; m.startUse(a, 'zp_turn_in'); run(r, 0.2);
  assert.ok(denied(sent, /пропуск на машину — не билет/)); assert.ok(!insideExpo(a.s.x, a.s.z), 'по пропуску на машину не пустили');
  // подсказка турникета — у самой линии турникетов (#123), а не в шести метрах перед ней
  assert.ok(Math.abs(tin.z - PLATEAU.wall.z1) < 3 && Math.abs(INTERACT.find(i => i.id === 'zp_turn_out')!.z - PLATEAU.wall.z1) < 3, 'точки турникетов у линии');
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

test('Квас у Арки: кружка за крышки лечит, без крышек не наливают; бочка и очередь не загораживают кассу и турникет', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  r.worldTime = 12 * 60;
  const kv = INTERACT.find(i => i.id === 'zp_kvass')!; assert.ok(kv, 'точка кваса есть');
  a.inv.caps = 2; a.hp = a.maxHp - 30; put(a, kv.x, kv.z); m.startUse(a, 'zp_kvass'); run(r, 0.2);
  assert.ok(denied(sent, /В долг не наливаю/)); assert.equal(a.inv.caps, 2); assert.equal(a.hp, a.maxHp - 30);
  a.inv.caps = 10; m.startUse(a, 'zp_kvass'); run(r, 0.2);
  assert.equal(a.inv.caps, 10 - KVASS_CUP.cost); assert.equal(a.hp, a.maxHp - 30 + KVASS_CUP.hp);
  assert.ok(fx(sent).some((f: any) => f.k === 'say' && f.who === KVASS_CUP.who), 'квасница отвечает');
  // от точек Арки до бочки и очереди — свободно: ни одна их коробка не накрывает точки E
  const near = ['zp_kassa', 'zp_turn_in', 'zp_kvass'].map(id => INTERACT.find(i => i.id === id)!);
  for (const it of near) for (const b of PLATEAU_BOXES) if (b.kind !== 'cage') assert.ok(!inside(it.x, it.z, b, 0.3), `${it.id} в коробке ${b.kind} ${b.x - PLATEAU_X0},${b.z}`);
});

test('Толкучка: за прилавками стоят продавцы с разговором, у Кеши и Маланьи настоящие лавки; соленья лечат', () => {
  const { r, join } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  for (const id of ['zf_lamps', 'zf_tires', 'zf_radio', 'zf_jars']) { assert.ok(INTERACT.some(i => i.id === `talk_${id}`), id); assert.ok(DIALOGS[id]?.start, `${id} без разговора`); }
  for (const [shop, item] of [['kesha', 'copper'], ['malanya', 'pickles']] as const) {
    const it = INTERACT.find(i => i.id === `shop_${shop}`)!; assert.ok(it, `лавка ${shop}`);
    for (const b of PLATEAU_BOXES) if (b.kind !== 'cage') assert.ok(!inside(it.x, it.z, b, 0.3), `shop_${shop} в коробке ${b.kind} ${b.x - PLATEAU_X0},${b.z}`);
    a.inv.caps = 500; delete a.inv[item]; put(a, it.x, it.z); m.eco.trade(a, shop, item, 1, false);
    assert.ok((a.inv[item] ?? 0) >= 1, `${shop} продаёт ${item}`); assert.ok(a.inv.caps < 500);
  }
  assert.ok((ITEMS.pickles.heal ?? 0) > 0);
});

test('Проспект: в кафе «Луна» входят через дверь к прилавку, кофе за крышки лечит; в «Роднике» газировка даром; зазывалы кричат у автоматов', () => {
  const { r, join, sent } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  r.worldTime = 12 * 60;
  const luna = INTERACT.find(i => i.id === 'zp_cafe_luna')!, rod = INTERACT.find(i => i.id === 'zp_cafe_rodnik')!; assert.ok(luna && rod, 'прилавки кафе — точки E');
  // от тротуара через проём двери до прилавка — пешком
  const sh = PROSPECT_SHOPS[0]; assert.ok(!walk([[PLATEAU_X0 + sh.x, 33], [PLATEAU_X0 + sh.x, 27], [luna.x, luna.z]]), 'в «Луну» не войти через дверь');
  a.inv.caps = 2; a.hp = a.maxHp - 30; put(a, luna.x, luna.z); m.startUse(a, 'zp_cafe_luna'); run(r, 0.2);
  assert.ok(denied(sent, /В долг не наливаю/)); assert.equal(a.hp, a.maxHp - 30);
  a.inv.caps = 20; m.startUse(a, 'zp_cafe_luna'); run(r, 0.2);
  assert.equal(a.inv.caps, 20 - CAFE_MENU.zp_cafe_luna.cost); assert.equal(a.hp, a.maxHp - 30 + CAFE_MENU.zp_cafe_luna.hp);
  delete a.inv.caps; a.hp = a.maxHp - 30; put(a, rod.x, rod.z); m.startUse(a, 'zp_cafe_rodnik'); run(r, 0.2);
  assert.equal(a.hp, a.maxHp - 30 + CAFE_MENU.zp_cafe_rodnik.hp, 'газировка без сиропа — даром');
  put(a, PLATEAU_X0 + BARKER_AT[0], BARKER_AT[1]); run(r, 1);
  assert.ok(fx(sent).some((f: any) => f.k === 'say' && /Зазывала/.test(f.who)), 'зазывала кричит, когда подходишь');
});

test('Парк и «Изобилие»: скамейки не режут кусты партеров (#193); в гастроном «Изобилие» входят пешком и торгуют (#094, #129)', () => {
  // #193: ни одна скамья у партеров не пересекается с изгородью (ширина изгороди 0.5 м по периметру каждого партера)
  for (const [bx, bz, ba] of PARK_BENCHES) {
    const c = Math.abs(Math.cos(ba)), bw = c > 0.92 ? 2.2 : c < 0.39 ? 0.8 : 1.7, bd = c > 0.92 ? 0.8 : c < 0.39 ? 2.2 : 1.7;
    for (const [x0, x1, z0, z1] of PARTERRES) {
      const edges: [number, number, number, number][] = [
        [(x0 + x1) / 2, z0, x1 - x0, 0.5], [(x0 + x1) / 2, z1, x1 - x0, 0.5],
        [x0, (z0 + z1) / 2, 0.5, z1 - z0], [x1, (z0 + z1) / 2, 0.5, z1 - z0],
      ];
      for (const [ex, ez, ew, ed] of edges) {
        assert.ok(!(Math.abs(bx - ex) < (bw + ew) / 2 && Math.abs(bz - ez) < (bd + ed) / 2), `скамья (${bx.toFixed(1)},${bz.toFixed(1)}) режет куст партера [${x0}..${x1}, ${z0}..${z1}]`);
      }
    }
  }
  // #094, #129: в гастроном «Изобилие» можно войти пешком с Проспекта до прилавка и купить товар
  const { r, join } = room(); join('A'); const a = r.players.get('A'), m = r.mission;
  const shop = INTERACT.find(i => i.id === 'shop_izobilie')!; assert.ok(shop, 'точка торговли shop_izobilie есть');
  const stuck = walk([[PLATEAU_X0 + IZOB_HALL.x, 33], [PLATEAU_X0 + IZOB_HALL.x, 26.2], [PLATEAU_X0 + IZOB_HALL.x + 2.4, 24.4], [shop.x, shop.z]]);
  assert.ok(!stuck, `в «Изобилие» не войти до прилавка: застряли у ${stuck}`);
  a.inv.caps = 500; delete a.inv.stew; put(a, shop.x, shop.z); m.eco.trade(a, 'izobilie', 'stew', 1, false);
  assert.equal(a.inv.stew, 1, 'гастроном «Изобилие» продаёт продукты'); assert.ok(a.inv.caps < 500);
});
