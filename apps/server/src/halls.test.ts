// Залы города «Прогресс»: до всего можно дойти, двери ведут туда и обратно, столы открывают свою игру, буфет, рампа, разговоры
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { CASINOS, DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, HALLS, HALL_BOXES, HALL_DIALOGS, HALL_DWELLERS, HALL_GUESTS, HALL_INTERACT, HALL_LIST, HALL_RIDES, INTERACT, RIDES, S, SERVER_HZ, WORLD, hallAt, levelAt, tableOf, ROULETTE_SPIN_SEC, playRouletteTable, rouletteReturn, HALL_CHAIRS, SLOT_SPIN_SEC, DICE_ROLL_SEC, SLOT_MACHINES, type Hall } from '@db/shared';

function room() {
  const r = new WorldRoom() as any, sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  const join = (id: string) => { const own: any[] = []; r.onJoin({ sessionId: id, send: (t: string, m: any) => own.push([t, m]) }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE }); return [r.players.get(id), own] as const; };
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
const use = (r: any, p: any, id: string, sec = 4) => { const it = INTERACT.find(i => i.id === id)!; put(p, it.x, it.z); r.mission.startUse(p, id); run(r, sec); };
const free = (x: number, z: number, pad = 0.35) => !WORLD.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);
/** Куда попадают в зал: конец сцены любой двери или лифта, что ведёт сюда (у залов на лифтах и лестницах нет zh_out_<зал>) */
const entry = (h: Hall): [number, number] => { const to = HALL_INTERACT.find(i => i.to && hallAt(i.to[0]) === h && !(hallAt(i.x) === h))?.to; return to ?? [h.cx, h.z1 - 3.6]; };
/** Клетки зала, куда можно дойти от входа */
function walkable(h: Hall) {
  const q = 0.25, key = (i: number, j: number) => i * 1000 + j, seen = new Set<number>(), at = (i: number, j: number): [number, number] => [h.x0 + i * q, h.z0 + j * q], [sx, sz] = entry(h);
  const st = [[Math.round((sx - h.x0) / q), Math.round((sz - h.z0) / q)]]; while (st.length) { const [i, j] = st.pop()!, [x, z] = at(i, j); if (seen.has(key(i, j)) || x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1 || !free(x, z)) continue; seen.add(key(i, j)); st.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
  return (x: number, z: number, r: number) => [...seen].some(k => { const [a, b] = at(Math.floor(k / 1000), k % 1000); return Math.hypot(a - x, b - z) < r; });
}

test('залы: уровень 10, до всех точек и людей можно дойти', () => {
  for (const b of HALL_BOXES) assert.equal(levelAt(b.x), 10);
  for (const h of HALL_LIST) {
    const ok = walkable(h);
    for (const i of INTERACT.filter(i => levelAt(i.x) === 10 && hallAt(i.x) === h)) assert.ok(ok(i.x, i.z, i.id.startsWith('talk_') ? i.r - 0.15 : Math.min(1, i.r - 0.4)), `не дойти: ${i.id}`);   // кассир за прилавком: говорят через него
    for (const g of HALL_GUESTS[h.id]) if (g.anim === 'idle' || g.anim === 'talk') assert.ok(free(g.x, g.z, 0.1), `гость в мебели: ${h.id} ${g.x - h.cx},${g.z}`);
  }
  for (const d of HALL_DWELLERS) if (!d.sit) assert.ok(free(d.x, d.z, 0.05), `в мебели: ${d.name}`);   // сидящие — на сиденье
});

test('залы: у каждой двери есть сцена, и она кончается там, где ставит сервер, на свободном месте', () => {
  for (const it of HALL_INTERACT.filter(i => i.to)) { const end = HALL_RIDES[it.id].to.at(-1)!; assert.ok(Math.hypot(end[0] - it.to![0], end[2] - it.to![1]) < 0.01, it.id); assert.ok(free(it.to![0], it.to![1]), `${it.id}: выход в стене`); }
  const { r, join } = room(), [a] = join('A');
  for (const [door, hall] of [['zavtra_p_casino', 'cosmos'], ['zavtra_p_slots', 'slots'], ['zavtra_p_bar', 'bar'], ['zavtra_p_spire', 'spire'], ['zavtra_p_aurora', 'aurora']]) {
    use(r, a, door); assert.equal(hallAt(a.s.x)?.id, hall, door); use(r, a, `zh_out_${hall}`); assert.equal(levelAt(a.s.x), 4, `вышли из ${hall}`);
  }
});

test('столы: игра есть в этом казино, E открывает окно именно за этим столом', () => {
  const { r, join } = room(), [a, own] = join('A'), tables = HALL_INTERACT.filter(i => tableOf(i.id)); assert.ok(tables.length > 15);
  for (const it of tables) { const t = tableOf(it.id)!; assert.ok((CASINOS as any)[t.casino].games.includes(t.game), it.id); }
  own.length = 0; use(r, a, 'zavtra_t_cosmos_roulette_1', 0.2); assert.ok(own.some(([t, m]) => t === 'panel' && m.kind === 'zavtra' && m.id === 'zavtra_t_cosmos_roulette_1'));
});

test('рулетка: несколько фишек сразу, выплата — когда шарик лёг, чужие клетки и вторая ставка во время вращения не проходят', () => {
  const { r, join } = room(), [a] = join('A'), z = r.legends.zavtra, view = () => z.view(a.id).lastRoulette; a.inv.zavtra_chip = 500; a.inv.luchinsky_jacket = 1;
  const play = (bets: any) => z.on(a, { do: 'zavtra', act: 'roulette_play', casino: 'cosmos', bets });
  play([{ kind: 'split', target: 1, target2: 9, amount: 50 }]); play([{ kind: 'straight', target: 40, amount: 50 }]); play([{ kind: 'red', amount: -5 }]); play('x'); play([{ kind: 'red', amount: 400 }, { kind: 'black', amount: 400 }]); assert.equal(a.inv.zavtra_chip, 500); assert.equal(view(), null);
  const bets = [{ kind: 'red', amount: 50 }, { kind: 'black', amount: 50 }, { kind: 'straight', target: 17, amount: 10 }, { kind: 'split', target: 17, target2: 20, amount: 10 }, { kind: 'dozen', target: 2, amount: 10 }];
  play(bets); const v = view(); assert.equal(a.inv.zavtra_chip, 370); assert.equal(v.total, 130); assert.ok(v.left > ROULETTE_SPIN_SEC - 1); play(bets); assert.equal(a.inv.zavtra_chip, 370, 'ставок больше нет');
  run(r, ROULETTE_SPIN_SEC - 1); assert.equal(a.inv.zavtra_chip, 370); run(r, 1.5); assert.equal(a.inv.zavtra_chip ?? 0, 370 + v.payout); assert.equal(view().left, 0);
  assert.ok(v.payout >= rouletteReturn(v.bets, v.number)); assert.equal(v.net, v.payout - 130); assert.deepEqual(v.history, [v.number]);
  play([{ kind: 'red', amount: 10 }]); const w = view(), had = a.inv.zavtra_chip; assert.equal(w.spin, 2); z.settle(a.id); assert.equal(a.inv.zavtra_chip, had + w.payout, 'ушёл раньше — выигрыш не пропал');
});
test('автомат и кости в мире: у каждого автомата своя точка, показ видят оба, выплата — когда встал третий барабан или легли кубики', () => {
  const { r, join } = room(), [a] = join('A'), [b] = join('B'), z = r.legends.zavtra; a.inv.zavtra_chip = 500; a.inv.luchinsky_jacket = 1; b.inv.zavtra_chip = 100;
  assert.equal(new Set(SLOT_MACHINES.map(m => m.id)).size, SLOT_MACHINES.length); for (const m of SLOT_MACHINES) { const it = INTERACT.find(i => i.id === m.id)!; assert.ok(it && free(it.x, it.z, 0.15), `${m.id}: игрок у автомата стоит в мебели`); }
  const at = SLOT_MACHINES.find(m => m.hall === 'slots')!.id;
  z.on(a, { do: 'zavtra', act: 'slots_spin', casino: 'automatics', stake: 25, at }); const t = z.view(b.id).tables[at]; assert.equal(t.by, a.id); assert.equal(t.reels.length, 3); assert.equal(a.inv.zavtra_chip, 475);
  z.on(b, { do: 'zavtra', act: 'slots_spin', casino: 'automatics', stake: 5, at }); assert.equal(b.inv.zavtra_chip, 100, 'занятый автомат не берёт ставку');
  run(r, SLOT_SPIN_SEC - 0.5); assert.equal(a.inv.zavtra_chip, 475, 'пока крутятся — без выплаты'); run(r, 1); assert.equal(a.inv.zavtra_chip, 475 + t.payout);
  const d = 'zavtra_t_automatics_dice_1'; z.on(b, { do: 'zavtra', act: 'dice_play', casino: 'automatics', kind: 'over7', amount: 10, at: d }); const s = z.view(a.id).tables[d]; assert.equal(s.dice.length, 2); assert.equal(b.inv.zavtra_chip, 90);
  run(r, DICE_ROLL_SEC + 0.5); assert.equal(b.inv.zavtra_chip, 90 + s.payout); assert.equal(s.payout > 0, s.dice[0] + s.dice[1] > 7);
});
test('ипподром: ставки отряда видны всем, у забега номер и кривые, выплата — на финише', () => {
  const { r, join } = room(), [a] = join('A'), [b] = join('B'), z = r.legends.zavtra; a.inv.zavtra_chip = 100; b.inv.zavtra_chip = 100;
  z.on(a, { do: 'zavtra', act: 'race_bet', kind: 'win', targetId: 'raketa', amount: 25 }); z.on(b, { do: 'zavtra', act: 'race_bet', kind: 'place', targetId: 'raketa', amount: 25 });
  const v0 = z.view(a.id).race; assert.equal(v0.bets.length, 2); assert.ok(v0.bets.some((q: any) => q.by === b.id));
  z.on(b, { do: 'zavtra', act: 'race_start' }); const v = z.view(a.id).race; assert.ok(v.running); assert.equal(v.n, 1); assert.equal(Object.keys(v.curves).length, 6); for (const c of Object.values(v.curves) as number[][]) assert.equal(c.length, 11);
  run(r, v.duration + 0.5); const w = z.view(a.id).race; assert.ok(!w.running); assert.equal(w.order.length, 6); assert.equal(w.bets.length, 0);
});
test('посидеть в залах: ящик у стола в баре, табурет «Невесомости», рояль на эстраде — сели и встали на свободное место', () => {
  const { r, join } = room(), [a] = join('A');
  for (const c of HALL_CHAIRS) {
    put(a, c.x + Math.sin(c.yaw) * 0.6, c.z + Math.cos(c.yaw) * 0.6); a.s.y = c.y ?? 0; r.chairs.on(a, { x: c.x, z: c.z, y: c.y ?? 0, h: c.h, yaw: c.yaw });
    assert.ok(r.chairs.of(a.id), `не сел: ${c.name} ${c.x - hallAt(c.x)!.cx},${c.z}`); if (c.piano) assert.ok(r.chairs.of(a.id).piano, 'рояль — пианино');
    r.chairs.leave(a.id); assert.ok(!WORLD.boxes.some(b => Math.abs(a.s.x - b.x) < b.w / 2 + 0.2 && Math.abs(a.s.z - b.z) < b.d / 2 + 0.2 && b.h > (c.y ?? 0) + 0.05), `встал в мебель: ${c.name} ${c.x - hallAt(c.x)!.cx},${c.z}`);
  }
});
test('рулетка: честное колесо, все числа, отдача чуть меньше ста процентов на любой ставке', () => {
  for (const b of [{ kind: 'red' }, { kind: 'dozen', target: 2 }, { kind: 'column', target: 3 }, { kind: 'straight', target: 17 }, { kind: 'split', target: 0, target2: 2 }, { kind: 'zero' }] as any[]) { let back = 0; for (let n = 0; n <= 36; n++) back += rouletteReturn([{ ...b, amount: 1 }], n); assert.equal(back, 36, b.kind); }
  const seen = new Set<number>(); for (let i = 1; i < 3000; i++) seen.add(playRouletteTable([{ kind: 'red', amount: 10 }], i * 7919).number); assert.equal(seen.size, 37);
});

test('буфет берёт плату, рампа платит вечером раз в день, вдвоём больше; Директор здоровается', () => {
  const { r, join, sent } = room(), [a] = join('A'), [b] = join('B'), said = (re: RegExp) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx).some((f: any) => re.test(f.text ?? ''));
  a.inv.caps = 12; a.hp = 10; use(r, a, 'zh_drink_bar', 0.2); assert.equal(a.inv.caps, 2); assert.ok(a.hp > 10); use(r, a, 'zh_drink_bar', 0.2); assert.equal(a.inv.caps, 2);
  r.worldTime = 12 * 60; use(r, a, 'zh_ramp', 0.2); assert.ok(!a.inv.zavtra_chip); assert.ok(said(/Зал пуст/));
  r.worldTime = 20 * 60; const it = INTERACT.find(i => i.id === 'zh_ramp')!; put(b, it.x + 1.5, it.z); use(r, a, 'zh_ramp', 0.2); assert.equal(a.inv.zavtra_chip, 25); assert.equal(b.inv.zavtra_chip, 25); use(r, a, 'zh_ramp', 0.2); assert.equal(a.inv.zavtra_chip, 25);
  put(a, HALLS.spire.cx, 5); run(r, 0.3); assert.ok(said(/посетители|Выставк/));
});

test('разговоры залов: без тупиков', () => {
  for (const id of Object.keys(HALL_DIALOGS)) { const t = DIALOGS[id]; assert.ok(t?.start, id); for (const [k, n] of Object.entries(t)) { for (const o of n.options ?? []) { assert.ok(t[o.ok], `${id}.${k} → ${o.ok}`); if (o.fail) assert.ok(t[o.fail], `${id}.${k} → ${o.fail}`); } assert.ok(n.end || n.options?.length, `${id}.${k}: тупик`); } }
});
