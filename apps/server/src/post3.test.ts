// Пост № 3: без пропуска ворота закрыты, но не стреляют; задание ведёт от ворот до выбора дела; в каждый дом можно войти
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, ENEMIES, SERVER_HZ, INTERACT, DWELLERS, POST, POST_HUTS, WORLD, S, inPost, setPost3, sideQuests } from '@db/shared';
import { UNION_CASES, UNION_GUARDS } from '../../../packages/shared/src/legends/union.ts';

function room() {
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, p: r.players.get('A'), T: r.mission.towns, f: r.mission.flags };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); r.mission.towns.complete(p, it, ''); };
const quest = (r: any, p: any, id: string) => sideQuests({ flags: r.mission.flags, union: r.legends.union.view(p.id) }).find(q => q.id === id);

test('часовые спокойны: приписаны к поселению и не стреляют в подъехавших', () => {
  const { r, p, T } = room(); assert.equal(UNION_GUARDS.town, 'elevator'); const e = r.spawnAt(ENEMIES.militia, 740.4, 343.6, { passive: true }); e.tag = 'wild:' + UNION_GUARDS.id;
  put(p, 734, 340); p.hp = p.maxHp; run(r, 5); assert.ok(e.passive, 'часовой спокоен'); assert.equal(p.hp, p.maxHp); assert.equal(T.guards('elevator').length, 1);
});
test('без пропуска внутрь не попасть, никто не стреляет; цепочка: сержант, снимок, пропуск, Бравина, дело с доски', () => {
  const { r, p, T, f } = room(), step = () => quest(r, p, 'post3')?.step;
  assert.equal(step(), undefined); put(p, 735, 340); run(r, 0.2); assert.equal(step(), 'talk'); assert.equal(WORLD.post3, false);
  put(p, 760, 343); run(r, 0.2); assert.ok(!inPost(p.s.x, p.s.z), 'вывели за ворота'); assert.ok(!f.wanted_elevator);
  assert.equal(T.startNode('u_sergeant'), 'stop'); T.endDialog('u_sergeant', 'post3_start', p); assert.equal(step(), 'photo');
  use(r, p, 'union_photobooth'); assert.equal(step(), 'show'); assert.equal(T.startNode('u_sergeant'), 'photo'); assert.ok(!p.inv.union_pass_temp, 'снимок — ещё не пропуск');
  T.endDialog('u_sergeant', 'post3_pass', p); run(r, 0.1); assert.ok(p.inv.union_pass_temp); assert.ok(WORLD.post3, 'ворота открыты'); assert.equal(step(), 'met');
  assert.equal(T.startNode('bravina'), 'intro'); T.endDialog('bravina', 'bye', p); assert.equal(step(), 'choose'); assert.equal(quest(r, p, 'post3')!.ways!.length, 3);
  r.legends.union.on(p, { do: 'union_take', tab: 'walker' }); assert.equal(step(), 'done'); assert.equal(quest(r, p, 'u_walker')!.step, 'go');
  r.legends.union.on(p, { do: 'r03_start' }); assert.equal(quest(r, p, 'u_walker')!.step, 'clue0'); assert.ok(quest(r, p, 'u_walker')!.at.length > 0);
  for (const c of UNION_CASES) { r.legends.union.on(p, { do: 'union_take', tab: c.tab }); const q = quest(r, p, `u_${c.tab}`)!; assert.ok(q.goal && q.story, c.tab); }
  assert.equal(r.legends.union.on(p, { do: 'union_take', tab: 'нет' }), false); setPost3(false);
});
test('оружие в руках и ночь не делают преступником', () => {
  const { r, p, f } = room(); f.post3_pass = true; r.giveItem?.(p, 'pistol', 1); p.weapon = 'pistol'; r.worldTime = 23 * 60; for (let i = 0; i < 20; i++) { put(p, 785, 343); run(r, 1); } assert.ok(!f.wanted_elevator); setPost3(false);
});
test('в каждый дом можно войти, к каждой точке подойти, жители не стоят в мебели', () => {
  // заливка от ворот по клеткам 0,4 м: куда дойдёт человек (радиус 0,35), не проходя сквозь стены и мебель
  setPost3(true); const c = 0.4, X0 = 720, Z0 = 306, NX = 235, NZ = 190, seen = new Uint8Array(NX * NZ), walls = WORLD.boxes.filter(b => !b.y && b.h > 0.45 && inPost(b.x, b.z, 45)), R = 0.35;
  const free = (x: number, z: number) => !walls.some(b => Math.abs(x - b.x) < b.w / 2 + R && Math.abs(z - b.z) < b.d / 2 + R), q: number[] = [Math.round((736 - X0) / c) + Math.round((340 - Z0) / c) * NX]; seen[q[0]] = 1;
  while (q.length) { const i = q.pop()!, x = i % NX, z = (i / NX) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + a, v = z + b, k = u + v * NX; if (u < 0 || v < 0 || u >= NX || v >= NZ || seen[k] || !free(X0 + u * c, Z0 + v * c)) continue; seen[k] = 1; q.push(k); } }
  const near = (x: number, z: number) => { let d = 99; for (let i = 0; i < seen.length; i++) if (seen[i]) d = Math.min(d, Math.hypot(X0 + (i % NX) * c - x, Z0 + ((i / NX) | 0) * c - z)); return d; };
  for (const h of POST_HUTS) { const k = h.door === 'n' || h.door === 'w' ? -1 : 1, v = h.door === 'n' || h.door === 's', d = v ? near(h.x, h.z + k * (h.d / 2 - 1.2)) : near(h.x + k * (h.w / 2 - 1.2), h.z); assert.ok(d < 0.5, `${h.id}: ${d.toFixed(1)}`); }
  const bad = INTERACT.filter(i => inPost(i.x, i.z, 12) && /^(union_|talk_|shop_|pocket_)/.test(i.id)).map(i => [i.id, near(i.x, i.z), i.r] as const).filter(([, d, r]) => d > r - 0.3); assert.deepEqual(bad, []);
  for (const d of DWELLERS.filter(d => inPost(d.x, d.z, 12))) for (const b of WORLD.boxes) if (!b.y && b.h > 0.5) assert.ok(Math.abs(b.x - d.x) > b.w / 2 + 0.1 || Math.abs(b.z - d.z) > b.d / 2 + 0.1, `${d.id} в ${b.kind} ${b.x},${b.z}`);
  setPost3(false);
});

test('R02, ограбление казначейства в мире: разведка у двери, скандал у окошка, лифт, замок, дрезина', () => {
  const { r, p } = room(), U = r.legends.union, lg = () => r.legends.flags, ids = () => INTERACT.filter(i => i.id === 'union_cashier' || i.id === 'union_vault_lock');
  assert.equal(ids().length, 2, 'точки шагов есть');
  p.profile = { ...DEFAULT_PROFILE, up: { 'Красноречие': 60, 'Ремонт': 60, 'Взлом': 90 } };
  U.r02HeistAction(p, 'scout'); assert.ok(lg().r02_heist_scouted, 'после разведки видно окошко кассы'); assert.ok(!lg().r02_heist_ready);
  use(r, p, 'union_cashier'); assert.equal(U.heistStep, 'distracted'); assert.ok(lg().r02_heist_ready, 'кассиры отвлечены — виден замок');
  use(r, p, 'union_lift'); assert.equal(U.heistStep, 'lift_jammed', 'лифт во время ограбления заклинивают, а не грузят');
  use(r, p, 'union_vault_lock'); assert.equal(U.heistStep, 'vault_open'); assert.ok(lg().r02_heist_open);
  use(r, p, 'union_drezina'); assert.equal(U.heistStep, 'escaped'); assert.ok(p.inv.union_gold_bar, 'добыча у отряда'); assert.equal(lg().r02_outcome, 'heist');
});
