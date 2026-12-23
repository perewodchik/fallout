// «Дом, милый дом»: от сигнала до голосования — четыре состояния убежища, три решения, соло и вдвоём, с загрузкой между шагами
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGS, ES, INTERACT, M09_DWELLERS, M09_INTERACT, PS, S, SERVER_HZ, SHOPS, WORLD, chapter2Goal, credits14, in67, lv67, m09RuleOf, sideQuests, type End09, type Rule67 } from '@db/shared';
import { room } from './storyRoom.ts';

type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, sec ?? it.hold + 0.3); };
const goal = (o: R, p = o.p) => chapter2Goal(S.hub, { flags: o.f, world: o.w, tapes: [], aired: true, x: p.s.x, z: p.s.z } as any)!.id.replace('hub_', '');
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); assert.ok(o.r.mission.dlg, `не говорит: ${id} ${o.denied.at(-1)}`);
  for (const t of picks) { const d = o.r.mission.dlg, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${d.npc}.${d.node}: ${t}`); o.r.mission.choose(p, i); }
  const d = o.r.mission.dlg; if (d && DIALOGS[d.npc][d.node].end) o.r.mission.endDialog(); else o.r.mission.dropDialog(); run(o, 0.7);
};
const reload = (o: R): R => {
  const n = room(o.ps.map(p => p.name)); for (const k of Object.keys(n.f)) delete n.f[k]; Object.assign(n.f, JSON.parse(JSON.stringify(o.f))); n.r.legends.setMany(JSON.parse(JSON.stringify(o.w))); n.r.worldTime = o.r.worldTime;
  n.ps.forEach((p, i) => { p.inv = { ...o.ps[i].inv }; p.hp = p.maxHp = 1e6; put(p, o.ps[i].s.x, o.ps[i].s.z); }); run(n, 0.7); return n;
};
const kill = (o: R, tag: string) => { let n = 0; for (const e of o.r.enemies) if (e.tag === tag && e.state !== ES.Dead) { o.r.damageEnemy(o.p, e, 99999, 'торс', false); n++; } return n; };

const start = (names: string[], rule: Rule67) => {
  const o = room(names); delete o.f.m09_done; if (rule === 'chaos') o.f.reactor = true; if (rule === 'hvat' || rule === 'gluh') o.f.lisa = true; if (rule === 'hvat') o.r.mission.hvat = 'surrender'; else o.r.mission.hvat = 'dead';
  for (const p of o.ps) { p.hp = p.maxHp = 1e6; Object.assign(p.inv, { caps: 1000, water: 6 }); } run(o, 46); return o;
};
const ruler: Record<Rule67, string> = { gluh: 'talk_m09_gluh', hvat: 'talk_m09_hvat', council: 'talk_m09_lisa', chaos: 'talk_m09_timur0' };
const door = (o: R, how: string) => {
  assert.equal(goal(o), 'm09_door'); use(o, 'm09_enter'); assert.ok(!in67(o.p.s.x), 'дверь закрыта');
  if (how === 'word') { o.p.profile.up = { 'Красноречие': 80 }; talk(o, 'm09_com', ['починим']); }
  else if (how === 'gift') { talk(o, 'm09_com', ['фляги']); assert.equal(o.p.inv.water, 2); }
  else { talk(o, 'm09_com', ['вернёмся']); assert.ok(o.f.m09_refused); use(o, 'm09_crank'); }
  assert.ok(o.f.m09_in, how); for (const p of o.ps) use(o, 'm09_enter', p); assert.equal(lv67(o.p.s.x), 1); assert.ok(in67(o.p.s.x));
};
const dig = (o: R, valve: string) => {
  assert.equal(goal(o), 'm09_job'); talk(o, ruler[o.w.m09_rule as Rule67], ['Что с водой', 'посмотрим']); assert.equal(goal(o), 'm09_pump');
  use(o, 'm09_lift1'); assert.equal(lv67(o.p.s.x), 2); if (valve !== 'core') { use(o, 'm09_note'); use(o, 'm09_sklad'); assert.ok(o.f.m09_code && o.f.m09_ledger); } use(o, 'm09_down'); assert.equal(lv67(o.p.s.x), 3);
  use(o, 'm09_pump'); assert.equal(goal(o), 'm09_node'); use(o, 'm09_log'); assert.ok(o.f.m09_proof);
  if (valve === 'core') { talk(o, 'm09_node', ['кабель']); run(o, 1); assert.ok(kill(o, 'm09_node') >= 2); run(o, 0.7); assert.ok(!o.f.m09_drones); } else talk(o, 'm09_node', ['код']); assert.ok(o.f.m09_node_off); assert.equal(goal(o), 'm09_valve');
  if (valve === 'core') { use(o, 'm09_spare'); assert.ok(o.p.rads >= 60); } else if (valve === 'buy') { const c = o.p.inv.caps; use(o, 'm09_buy'); assert.equal(o.p.inv.caps, c - 150); } else talk(o, 'talk_m09_raisa', ['накладной', valve === 'quiet' ? 'между нами' : 'сами']);
  assert.ok(o.f.m09_valve, valve); assert.equal(o.p.inv.valve67, 1);
};
const wheels = (o: R) => {
  const duo = o.ps.length > 1; for (const p of o.ps) put(p, 95, 22); use(o, 'm09_fit'); assert.ok(!o.p.inv.valve67); assert.equal(goal(o), 'm09_wheels');
  use(o, 'm09_wheel_0'); run(o, duo ? 5 : 19); use(o, 'm09_wheel_1'); assert.ok(!o.f.m09_water, 'опоздали'); run(o, duo ? 5 : 19); use(o, 'm09_wheel_0'); if (!duo) run(o, 10); use(o, 'm09_wheel_1', o.ps.at(-1)); assert.ok(o.f.m09_water);
};
const riot = (o: R, how: string): R => {
  for (const p of o.ps) put(p, 0, 6); assert.equal(goal(o), 'm09_riot');
  if (how === 'fight') { talk(o, 'talk_m09_raisa2', ['отодвинем']); run(o, 1); assert.equal(goal(o), 'm09_fight'); o = reload(o); run(o, 1); assert.ok(kill(o, 'm09_riot') >= 2, 'после загрузки бой начинается заново'); run(o, 0.7); assert.equal(o.w.m09_riot, 'blood'); assert.ok(!o.f.m09_raisa_gone); }
  else { talk(o, 'talk_m09_raisa2', [how]); assert.equal(o.w.m09_riot, 'word'); }
  assert.ok(o.f.m09_calm); assert.equal(goal(o), 'm09_vote'); return o;
};
const PICK: Record<End09, string[]> = { open: ['Открыть', 'Открываем'], close: ['Закрыть', 'Закрываем'], take: ['теперь наше', 'Забираем'] };
const vote = (o: R, end: End09): R => {
  for (const p of o.ps) put(p, 3, -6); const caps = o.ps.map(p => p.inv.caps); for (const p of o.ps) talk(o, 'm09_vote', PICK[end], p); assert.ok(o.f.m09_done); assert.equal(o.w.m09_end, end); assert.ok(o.f[`m09_${end}`]);
  o.ps.forEach((p, i) => assert.equal(p.inv.caps - caps[i], { open: 250, close: 150, take: 400 }[end], 'награда каждому')); o = reload(o); use(o, 'm09_exit'); assert.ok(!in67(o.p.s.x)); assert.ok(!goal(o).startsWith('m09')); return o;
};

for (const [rule, how, valve, r, end, names] of [
  ['gluh', 'word', 'quiet', 'молчали', 'open', ['A']], ['hvat', 'gift', 'loud', 'обещали', 'close', ['A', 'B']], ['council', 'crank', 'buy', 'fight', 'take', ['A', 'B']], ['chaos', 'crank', 'core', 'fight', 'open', ['A']], ['chaos', 'gift', 'buy', 'лента', 'close', ['A']], ['gluh', 'crank', 'core', 'лента', 'take', ['A', 'B']],
] as [Rule67, string, string, string, End09, string[]][])
  test(`${names.length > 1 ? 'вдвоём' : 'соло'}: ${rule}, дверь — ${how}, клапан — ${valve}, рычаг — ${r}, решение — ${end}`, () => {
    let o = start(names, rule); assert.ok(o.f.m09_call); assert.equal(o.w.m09_rule, rule); assert.ok(o.f[`m09_r_${rule}`]); door(o, how); o = reload(o); dig(o, valve); o = reload(o); wheels(o); o = reload(o); o = riot(o, r); o = reload(o); o = vote(o, end);
    const c = credits14({ ...o.f, m14_done: true }, o.w, ['A']); assert.ok(c.some(k => k.title === 'Убежище 67'));
    if (end === 'open') { assert.ok(SHOPS.vault67); assert.ok(INTERACT.some(i => i.id === 'shop_vault67')); }
    if (end === 'close') { const n = o.p.inv.stim ?? 0; use(o, 'm09_box'); assert.equal(o.p.inv.stim, n + (o.f.m09_core ? 1 : 2)); use(o, 'm09_box'); assert.equal(o.p.inv.stim, n + (o.f.m09_core ? 1 : 2), 'раз в день'); }
    if (end === 'take') { const n = o.p.inv.caps; o.r.worldDay++; o.r.worldTime = 9 * 60; run(o, 1); assert.equal(o.p.inv.caps, n + 40); run(o, 1); assert.equal(o.p.inv.caps, n + 40); }
  });

test('ничью решает тот, кто поставил клапан; молчащих ждут полминуты', () => {
  const o = start(['A', 'B'], 'council'); Object.assign(o.f, { m09_in: true, m09_job: true, m09_seen: true, m09_node_off: true, m09_valve: true }); o.ps[1].inv.valve67 = 1; use(o, 'm09_fit', o.ps[1]); Object.assign(o.f, { m09_water: true, m09_calm: true });
  for (const p of o.ps) put(p, 3, -6); const m = o.r.mission.towns.m09; m.dialogEnd('m09_v_take', o.p); assert.ok(!o.f.m09_done); m.dialogEnd('m09_v_close', o.ps[1]); assert.equal(o.w.m09_end, 'close');
  const s = start(['A', 'B'], 'council'); Object.assign(s.f, { m09_in: true, m09_calm: true }); for (const p of s.ps) put(p, 3, -6); s.r.mission.towns.m09.dialogEnd('m09_v_open', s.p); assert.ok(!s.f.m09_done); run(s, 31); assert.equal(s.w.m09_end, 'open');
});

test('старое сохранение: M13 уже начат — цель прежняя, дом в журнале; погибший встаёт на своём уровне; реактор пролога не рвёт главу 2', () => {
  const o = start(['A'], 'chaos'); o.f.m13_door = true; assert.ok(!goal(o).startsWith('m09')); assert.ok(sideQuests({ flags: o.f, legends: o.w } as any).some(q => q.id === 'home67')); o.f.m09_in = true;
  for (const [x, l] of [[0, 1], [160, 2], [95, 3]]) { put(o.p, x, 0); o.p.state = PS.Dead; o.r.respawn(o.p); assert.equal(lv67(o.p.s.x), l); }
  assert.equal(o.r.mission.reactorLeft(), undefined); assert.equal(m09RuleOf({}, 'idle'), 'council');
  const m = o.r.mission; m.restore(JSON.parse(JSON.stringify(m.saveState()))); assert.equal(m.reactorLeft(), undefined);
});

test('точки и люди не в мебели, до точек можно подойти', () => {
  const hit = (x: number, z: number, r: number) => WORLD.boxes.some(b => !b.slab && b.h > 0.35 && (b.y ?? 0) < 1.5 && Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
  for (const d of M09_DWELLERS) assert.ok(!hit(d.x, d.z, 0.2), `в мебели: ${d.id}`);
  for (const i of M09_INTERACT) { let ok = false; for (let a = 0; a < 16 && !ok; a++) for (const r of [0, 0.5, 1, i.r - 0.2]) if (!hit(i.x + Math.cos(a * 0.4) * r, i.z + Math.sin(a * 0.4) * r, 0.35)) ok = true; assert.ok(ok, `не подойти: ${i.id}`); }
});
