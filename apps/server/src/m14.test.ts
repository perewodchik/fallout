// «Живая вода»: от лагеря у плотины до скамьи и титров — каждой концовкой, соло и вдвоём, с загрузкой между шагами. Плюс вентили, тишина, ничья, колонки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAM, DAM_BOXES, DIALOGS, END14, ES, HALL13, HALL13_BOXES, INTERACT, ITEMS, M14_DWELLERS, M14_INTERACT, M14_REACTIONS, ORDER14, PS, S, SERVER_HZ, SOCKETS14, WORLD, chapter2Goal, credits14, in13, levelAt, npcReaction, type End14 } from '@db/shared';
import { room } from './storyRoom.ts';

type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, sec ?? it.hold + 0.3); };
const goal = (o: R, p = o.p) => chapter2Goal(S.hub, { flags: o.f, world: o.w, tapes: [], aired: true, x: p.s.x, z: p.s.z } as any)!.id.replace('hub_', '');
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); p.s.y = it.y ?? 0; o.r.mission.startUse(p, id); assert.ok(o.r.mission.dlg, `не говорит: ${id} ${o.denied.at(-1)}`);
  for (const t of picks) { const d = o.r.mission.dlg, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${d.npc}.${d.node}: ${t}`); o.r.mission.choose(p, i); }
  const d = o.r.mission.dlg; if (d && DIALOGS[d.npc][d.node].end) o.r.mission.endDialog(); else o.r.mission.dropDialog(); run(o, 0.7);
};
const start = (names = ['A'], f: Record<string, any> = {}, w: Record<string, any> = {}) => {
  const o = room(names); Object.assign(o.f, { m13_done: true, m13_off: true }, f); o.r.legends.setMany({ m13_end: 'off', ...w }); for (const p of o.ps) { p.hp = p.maxHp = 1e6; Object.assign(p.inv, { caps: 2000 }); } Object.assign(o.p.inv, { catalyst_zhivitsa: 1, flow_regulator: 1, core_garden: 1 }); run(o, 0.7); return o;
};
const reload = (o: R): R => {
  const n = room(o.ps.map(p => p.name)); for (const k of Object.keys(n.f)) delete n.f[k]; Object.assign(n.f, JSON.parse(JSON.stringify(o.f))); n.r.legends.setMany(JSON.parse(JSON.stringify(o.w))); n.r.worldTime = o.r.worldTime;
  n.ps.forEach((p, i) => { p.inv = { ...o.ps[i].inv }; p.hp = p.maxHp = 1e6; put(p, o.ps[i].s.x, o.ps[i].s.z); }); run(n, 0.7); return n;
};
const kill = (o: R, tag: string) => { let n = 0; for (const e of o.r.enemies) if (e.tag === tag && e.state !== ES.Dead) { o.r.damageEnemy(o.p, e, 99999, 'торс', false); n++; } return n; };

const yard = (o: R, how: string) => {
  assert.equal(goal(o), 'm14_camp'); talk(o, 'talk_m14_vera', ['Кто это']); assert.ok(o.f.m14_camp); assert.equal(goal(o), 'm14_lom'); use(o, 'm14_enter'); assert.ok(!in13(o.p.s.x), 'ворота закрыты');
  if (how === 'paid') { const c = o.p.inv.caps; talk(o, 'talk_m14_lom', ['600']); assert.equal(o.p.inv.caps, c - 600); }
  else if (how === 'talked') { o.p.profile.up = { 'Красноречие': 80 }; talk(o, 'talk_m14_lom', ['Красноречие']); }
  else {
    if (how === 'flank') use(o, 'm14_rear'); else talk(o, 'talk_m14_lom', ['ухода']); put(o.p, 1434, -240); run(o, 1); assert.equal(goal(o), 'm14_fight'); assert.ok(kill(o, 'm14_yard') >= 2); run(o, 0.7);
    if (how === 'fight' && !o.f.m14_a_union) { assert.ok(!o.f.m14_yard, 'вторая волна'); assert.ok(kill(o, 'm14_yard') >= 2); run(o, 0.7); }
  }
  assert.ok(o.f.m14_yard, how); assert.equal(o.w.m14_syndicate, ['flank', 'fight'].includes(how) ? 'beaten' : how); run(o, 0.7);
};
const hall = (o: R) => {
  assert.equal(goal(o), 'm14_enter'); for (const p of o.ps) use(o, 'm14_enter', p); assert.equal(levelAt(o.p.s.x), 13); assert.equal(goal(o), 'm14_valves');
  use(o, `m14_valve_${ORDER14[0]}`); assert.equal(o.w.m14_valve_n, 1); use(o, `m14_valve_${ORDER14[0]}`); assert.equal(o.w.m14_valve_n, 0, 'ошибка сбрасывает'); for (const k of ORDER14) use(o, `m14_valve_${k}`); assert.ok(o.f.m14_valves);
};
const parts = (o: R) => {
  use(o, 'm14_part1'); assert.ok(o.f.m14_part1); assert.ok(!o.p.inv.catalyst_zhivitsa, 'вещь ушла в гнездо'); assert.equal(goal(o), 'm14_quiet'); run(o, 5); o.r.mission.towns.m14.shot(o.p); run(o, 22); assert.ok(!o.f.m14_ready2, 'выстрел сбил прогрев'); run(o, 5); assert.ok(o.f.m14_ready2);
  o = reload(o); use(o, 'm14_part2'); run(o, 0.7); if (o.w.m14_syndicate === 'beaten' && !o.f.m14_a_guard) { assert.equal(goal(o), 'm14_wave'); assert.ok(kill(o, 'm14_hall') >= 2); run(o, 0.7); } assert.ok(o.f.m14_ready3);
  o = reload(o); use(o, 'm14_part3'); assert.equal(goal(o), 'm14_burst'); const duo = o.ps.length > 1;
  use(o, 'm14_burst_0'); run(o, duo ? 4 : 21); use(o, 'm14_burst_1'); assert.ok(!o.f.m14_ready4, 'опоздали'); run(o, duo ? 4 : 21);
  use(o, 'm14_burst_0', o.p, 0.9); if (!duo) run(o, 10); use(o, 'm14_burst_1', o.ps.at(-1), 0.9); assert.ok(o.f.m14_ready4); assert.equal(goal(o), 'm14_vote'); return o;
};
const PICK: Record<End14, string> = { free: 'Никому', union: 'Союзу', gold: 'Синдикату', guardian: 'Опекуну', kings: 'Нам' };
const finish = (o: R, end: End14) => {
  for (const p of o.ps) talk(o, 'm14_vote', [PICK[end]], p); assert.ok(o.f.m14_water); assert.equal(o.w.m14_ending, end); assert.ok(o.f[`m14_${end}`]); o = reload(o);
  assert.equal(goal(o), 'm14_out'); use(o, 'm14_exit'); assert.equal(goal(o), 'm14_bench'); const caps = o.ps.map(p => p.inv.caps); talk(o, 'm14_bench', ['Помолчать', 'Что теперь', 'Полдень']);
  assert.ok(o.f.m14_done); o.ps.forEach((p, i) => assert.equal(p.inv.caps - caps[i], 1000, 'награда каждому')); assert.equal(goal(o), 'after');
  const c = credits14(o.f, o.w, o.ps.map(p => p.name)); assert.equal(c[0].title, END14[end].name); assert.ok(c.length >= 5); assert.equal(npcReaction('sheriff', o.w, o.f)?.flag, 'm14_ending'); return o;
};

for (const [end, how, names, f, w] of [
  ['free', 'fight', ['A'], {}, {}], ['union', 'fight', ['A', 'B'], {}, { union_treaty: 'signed_all', m11_sun: 'rest' }], ['gold', 'paid', ['A'], { v174_open: true }, {}],
  ['guardian', 'flank', ['A', 'B'], { m13_deal: true, m13_off: false }, { m13_end: 'deal', m11_sun: 'dark' }], ['kings', 'talked', ['A', 'B'], {}, { m13_end: 'reform' }], ['free', 'flank', ['A', 'B'], { m13_reform: true, m13_off: false }, { m13_end: 'reform' }],
] as [End14, string, string[], any, any][])
  test(`${names.length > 1 ? 'вдвоём' : 'соло'}: двор — ${how}, вода — ${end}`, () => {
    let o = start(names, f, w); yard(o, how); o = reload(o); hall(o); o = reload(o); o = parts(o); o = reload(o); o = finish(o, end);
    const water = o.p.inv.water ?? 0, caps = o.p.inv.caps; use(o, 'm14_tap_ford'); assert.ok(o.p.inv.water > water); assert.equal(caps - o.p.inv.caps, end === 'gold' ? 5 : 0); const n = o.p.inv.water; use(o, 'm14_tap_ford'); assert.equal(o.p.inv.water, n, 'раз в день');
    if (end === 'kings') { const c = o.p.inv.caps; o.r.worldDay++; o.r.worldTime = 9 * 60; run(o, 0.7); assert.equal(o.p.inv.caps, c + 60); run(o, 0.7); assert.equal(o.p.inv.caps, c + 60); }
  });
test('голоса: недоступного получателя не выбрать; ничью решает поставивший Ядро; молчание не держит', () => {
  const o = start(['A', 'B'], { m14_camp: true, m14_yard: true, m14_hall: true, m14_valves: true, m14_part1: true, m14_ready2: true, m14_part2: true, m14_ready3: true }), m = o.r.mission.towns.m14; o.ps.forEach((p, i) => put(p, 4320 + i, 7)); run(o, 0.7);
  use(o, 'm14_part3'); use(o, 'm14_burst_0', o.p, 0.9); use(o, 'm14_burst_1', o.ps[1], 0.9); m.dialogEnd('m14_v_guardian', o.p); m.dialogEnd('m14_v_union', o.p); run(o, 32); assert.ok(!o.f.m14_water);
  m.dialogEnd('m14_v_kings', o.ps[1]); assert.ok(!o.f.m14_water); m.dialogEnd('m14_v_free', o.p); assert.equal(o.w.m14_ending, 'free');
  const s = start(['A', 'B'], { m14_ready4: true, m14_hall: true, m14_yard: true, m14_camp: true, m14_part1: true, m14_ready2: true, m14_part2: true, m14_ready3: true }); s.ps.forEach((p, i) => put(p, 4320 + i, 7)); s.r.mission.towns.m14.dialogEnd('m14_v_kings', s.p); assert.ok(!s.f.m14_water); run(s, 31); assert.equal(s.w.m14_ending, 'kings');
});
test('погибший встаёт в лагере или у входа зала', () => {
  const o = start(['A'], { m14_camp: true }); for (const [x, z, l] of [[1436, -242, 4], [4320, 0, 13]]) { put(o.p, x, z); o.p.state = PS.Dead; o.r.respawn(o.p); assert.equal(levelAt(o.p.s.x), l); assert.ok(Math.hypot(o.p.s.x - x, o.p.s.z - z) < 40); }
});
test('плотина: точки и люди не в стенах, до скамьи и пульта можно дойти, реплик на каждую концовку поровну', () => {
  const near = (x: number, z: number, m: number) => WORLD.boxes.filter(b => !b.slab && !(b.y && b.y >= 9) && Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m).map(b => b.kind + b.x);
  for (const i of M14_INTERACT) if (!['m14_bench', 'm14_card', 'm14_plate', 'm14_rear'].includes(i.id)) assert.deepEqual(near(i.x, i.z, 0.2), [], i.id); for (const d of M14_DWELLERS) if (!d.y) assert.deepEqual(near(d.x, d.z, 0.2), [], d.id);
  for (const s of SOCKETS14) assert.ok(ITEMS[s.item], `нет вещи ${s.item}`);
  const st = 0.25, seen = new Set<string>(), q: [number, number][] = [HALL13.inside.map(v => Math.round(v / st)) as [number, number]];
  while (q.length) { const [x, z] = q.pop()!, k = `${x},${z}`; if (seen.has(k) || HALL13_BOXES.some(b => Math.abs(x * st - b.x) < b.w / 2 + 0.35 && Math.abs(z * st - b.z) < b.d / 2 + 0.35)) continue; seen.add(k); assert.ok(in13(x * st)); q.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]); }
  for (const i of M14_INTERACT.filter(i => in13(i.x))) assert.ok([...seen].some(k => { const [x, z] = k.split(',').map(Number); return Math.hypot(x * st - i.x, z * st - i.z) < i.r; }), i.id);
  assert.ok(DAM_BOXES.some(b => b.slab && Math.abs(DAM.bench[0] - b.x) < b.w / 2 && Math.abs(DAM.bench[1] - b.z) < b.d / 2)); const n = Object.keys(END14).map(k => M14_REACTIONS.filter(r => r.value === k).length); assert.equal(new Set(n).size, 1);
  for (const [id, t] of Object.entries(DIALOGS)) if (id.startsWith('m14_')) for (const [k, d] of Object.entries(t)) { assert.ok(d.end || d.options?.length, `${id}.${k}`); for (const x of d.options ?? []) { assert.ok(t[x.ok], `${id}.${k} → ${x.ok}`); if (x.check || x.pay) assert.ok(t[x.fail!], `${id}.${k} fail`); } }
});
void S;
