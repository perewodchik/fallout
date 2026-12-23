// «Опекун»: от кодовой плиты до решения — каждым путём к лифту и каждой развязкой, соло и вдвоём, с загрузкой посередине. Плюс правила Улицы и побочные дела.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, ES, FINDS13, GATES12, INTERACT, PS, S, SERVER_HZ, SPRINT, TAGS12, V12, V12_BOXES, V12_DWELLERS, V12_INTERACT, V12_SCHEDULES, WORLD, chapter2Goal, in12, levelAt, m13Goal, setV12, tier12 } from '@db/shared';

export function room(names = ['A']) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, said: string[] = [], denied: string[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') for (const f of m.fx) { if (f.k === 'say') said.push(`${f.who}: ${f.text}`); if (f.k === 'deny') denied.push(f.text); } };
  r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const ps = names.map(id => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); });
  Object.assign(r.mission.flags, { volna_reply: true, m11_call: true, m11_regulator: true, m11_bye: true, m07_done: true, m08_code_ready: true, volnaSeen: true, volna_tape: true }); r.worldTime = 12 * 60;
  return { r, ps, p: ps[0], f: r.mission.flags as Record<string, boolean>, w: r.legends.flags as Record<string, any>, said, denied };
}
type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, sec ?? it.hold + 0.3); };
const goal = (o: R, p = o.p) => { const g = chapter2Goal(S.hub, { flags: o.f, world: o.w, tapes: [], aired: true, x: p.s.x, z: p.s.z } as any)!; return g.id.replace('hub_', ''); };
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); assert.ok(o.r.mission.dlg, `не говорит: ${id} ${o.denied.at(-1)}`);
  for (const t of picks) { const d = o.r.mission.dlg, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${d.npc}.${d.node}: ${t}`); const was = d.node; o.r.mission.choose(p, i); assert.notEqual(o.r.mission.dlg?.node, was, `${d.npc}.${was}: «${t}» не выбирается`); }
  if (DIALOGS[o.r.mission.dlg.npc][o.r.mission.dlg.node].end) o.r.mission.endDialog(); else o.r.mission.dropDialog(); run(o, 0.7);
};
const reload = (o: R): R => { const n = room(o.ps.map(p => p.name)); for (const k of Object.keys(n.f)) delete n.f[k]; Object.assign(n.f, JSON.parse(JSON.stringify(o.f))); n.r.legends.setMany(JSON.parse(JSON.stringify(o.w))); n.r.worldTime = o.r.worldTime; n.ps.forEach((p, i) => { put(p, o.ps[i].s.x, o.ps[i].s.z); p.inv = { ...o.ps[i].inv }; }); run(n, 0.7); return n; };
const kill = (o: R, tag: string) => { let n = 0; for (const e of o.r.enemies) if (e.tag === tag && e.state !== ES.Dead) { o.r.damageEnemy(o.p, e, 99999, 'торс', false); n++; } return n; };

const enter = (o: R) => { assert.equal(goal(o), 'm13_door'); use(o, 'm13_pad'); assert.ok(o.f.m13_door); assert.equal(goal(o), 'm13_in'); for (const p of o.ps) use(o, 'v12_enter', p); assert.equal(levelAt(o.p.s.x), 12); assert.equal(goal(o), 'm13_card'); };
const ways: Record<string, (o: R) => void> = {
  guest: o => {
    talk(o, 'talk_v12_sister', ['Зачем']); assert.equal(o.p.inv.v12_card, 1); assert.equal(goal(o), 'm13_stamps'); use(o, 'v12_lift_door'); assert.ok(!o.f.m13_lift, 'без штампов не пускают');
    talk(o, 'talk_v12_roza', ['вода с неба']); talk(o, 'talk_v12_lidia', ['Помочь']); use(o, 'v12_crate'); use(o, 'v12_crate_put'); talk(o, 'talk_v12_zoya', ['Поможем']); use(o, 'v12_letter'); use(o, 'v12_mailbox');
    assert.equal(goal(o), 'm13_pass'); use(o, 'v12_lift_door');
  },
  back: o => { use(o, 'v12_marks'); talk(o, 'talk_v12_philip', ['зарубки', 'Как попасть']); assert.ok(o.f.v12_repin_back); use(o, 'v12_grate'); },
  force: o => {
    const m = o.r.mission.towns.m13; put(o.p, 4070, 5.6); m.shot(o.p); assert.ok(o.f.v12_alarm); run(o, 1.2); o.p.hp = o.p.maxHp = 99999; assert.ok(kill(o, 'v12_orderly') >= 2); run(o, 1.2);
  },
};
const lab = (o: R) => {
  assert.ok(o.f.m13_lift); for (const p of o.ps) use(o, 'v12_down', p); assert.equal(tier12(o.p.s.x), 2); assert.equal(goal(o), 'm13_lab');
  for (const id of FINDS13) use(o, id); assert.equal(goal(o), 'm13_exam'); talk(o, 'm13_exam', ['Все.']); assert.ok(!o.f.m13_exam, 'ошибка не пускает'); talk(o, 'm13_exam', ['Ни одного', 'Ленту', 'Прототип', 'чисто']); assert.ok(o.f.m13_exam);
  for (const p of o.ps) use(o, 'v12_down3', p); assert.equal(tier12(o.p.s.x), 3); use(o, 'm13_cell'); talk(o, 'talk_v12_vera', ['Все шесть', 'Ядро', 'двенадцатой']); assert.ok(o.f.m13_vera); assert.equal(o.p.inv.vera_tape12, 1); assert.equal(goal(o), 'm13_argue');
};
const nodes = (o: R) => {
  for (const p of o.ps) p.hp = p.maxHp = 1e6; const duo = o.ps.length > 1;
  for (const [a, b] of [['a', 'd'], ['b', 'c']]) {
    run(o, 1); assert.ok(kill(o, 'm13_guard') > 0, 'пришли санитары или дроны'); for (const e of o.r.enemies) e.state = ES.Dead;
    const left = [a, b].filter(k => !o.f[`m13_off_${k}`]); if (left.length < 2) { use(o, `m13_node_${left[0]}`); continue; }
    use(o, `m13_node_${a}`); assert.ok(!o.f[`m13_off_${a}`]); run(o, duo ? 3 : 15); use(o, `m13_node_${b}`); assert.ok(!o.f[`m13_off_${b}`], 'опоздали — щит вернулся'); run(o, duo ? 3 : 15);
    use(o, `m13_node_${a}`, o.p, 0.1); if (!duo) run(o, 8); use(o, `m13_node_${b}`, o.ps.at(-1), 0.1); assert.ok(o.f[`m13_off_${a}`] && o.f[`m13_off_${b}`], `пара ${a}${b}`);
  }
  assert.ok(o.f.m13_open); assert.equal(goal(o), 'm13_core');
};
const core = (o: R) => {
  if (o.ps.length > 1) { put(o.ps[1], 4190, 4); use(o, 'm13_take'); assert.ok(!o.f.m13_core, 'Регулятор никто не держит'); use(o, 'm13_reg', o.ps[1]); }
  use(o, 'm13_take'); assert.ok(o.f.m13_core); assert.equal(o.p.inv.core_garden, 1); assert.equal(goal(o), 'm13_decide');
};
const PICK: Record<string, string> = { off: 'Отключить', reform: 'Ленты и имена', deal: 'Договориться' };
const decide = (o: R, end: string) => {
  const caps = o.ps.map(p => p.inv.caps ?? 0); if (end === 'reform') { Object.assign(o.f, { v12_tact_done: true, v12_tags_done: true }); run(o, 0.7); }
  for (const p of o.ps) talk(o, 'm13_decide', [PICK[end]], p); assert.ok(o.f.m13_done); assert.equal(o.w.m13_end, end); assert.ok(o.f[`m13_${end}`]);
  o.ps.forEach((p, i) => assert.equal(p.inv.caps - caps[i], 400, 'награда каждому')); assert.equal(m13Goal(o.f, o.w, 4000), null);
};

for (const [way, end, names] of [['guest', 'off', ['A']], ['back', 'reform', ['A']], ['force', 'deal', ['A']], ['guest', 'reform', ['A', 'B']], ['back', 'deal', ['A', 'B']], ['force', 'off', ['A', 'B']]] as [string, string, string[]][])
  test(`${names.length > 1 ? 'вдвоём' : 'соло'}: ${way} → ${end}, с загрузками`, () => {
    let o = room(names); run(o, 0.7); enter(o); o = reload(o); ways[way](o); assert.equal(o.w.m13_way, way); o = reload(o); lab(o); o = reload(o);
    if (way === 'back') { o.f.v174_open = true; talk(o, 'm13_talk_core', ['Убежище 174']); assert.ok(o.f.m13_off_a, 'довод гасит узел'); }
    talk(o, 'm13_talk_core', ['Хватит']); assert.ok(o.f.m13_nodes); run(o, 1); o = reload(o); nodes(o); o = reload(o); core(o); o = reload(o); decide(o, end); run(o, 2);
    if (end === 'off') { assert.ok(o.f.v12_left); assert.ok(way === 'guest' || o.w.v12_ford || o.r.legends.delayed?.length !== 0); }
    o = reload(o); assert.ok(o.f[`m13_${end}`]);
  });

test('правила: бег, ствол, три замечания, улыбка снимает, Зебров прощает; в изнанке не видно', () => {
  const o = room(); run(o, 0.7); enter(o); const m = o.r.mission.towns.m13, p = o.p; p.hp = p.maxHp = 1e6;
  const dash = () => { for (let i = 0; i < 2.2 * SERVER_HZ; i++) { p.s = { ...p.s, x: 4070, z: 5.6, vx: SPRINT, vz: 0 }; m.update(); } put(p, 4070, 5.6); };
  put(p, 4070, 5.6); run(o, 13); p.weapon = ''; dash(); assert.equal(o.w.v12_strikes, 1); dash(); assert.equal(o.w.v12_strikes, 1, 'между замечаниями пауза'); run(o, 9); put(p, 4070, 5.6);
  use(o, 'v12_camera'); assert.equal(o.w.v12_strikes, 0); for (let i = 0; i < 3; i++) { put(p, 4070, 5.6); run(o, 9); dash(); } assert.ok(o.f.v12_alarm); run(o, 1); assert.ok(o.r.enemies.some((e: any) => e.tag === 'v12_orderly'));
  talk(o, 'talk_v12_zebrov', ['Извините']); assert.ok(!o.f.v12_alarm); assert.ok(!o.r.enemies.some((e: any) => e.tag === 'v12_orderly')); assert.ok(!o.f.m13_lift);
  put(p, 4060, -23.6); m.shot(p); assert.ok(!o.f.v12_alarm, 'служебный ход Опекун не слушает');
});
test('голосование: ничью решает тот, кто вынул Ядро; молчание не держит дело', () => {
  for (const both of [true, false]) {
    const o = room(['A', 'B']); Object.assign(o.f, { m13_door: true, m13_lift: true, m13_exam: true, m13_cell: true, m13_vera: true, m13_nodes: true, m13_open: true }); o.ps.forEach((p, i) => put(p, 4190, 4 - i)); run(o, 0.7);
    use(o, 'm13_reg', o.ps[1]); use(o, 'm13_take'); if (both) talk(o, 'm13_decide', ['Отключить'], o.ps[1]); talk(o, 'm13_decide', ['Договориться']);
    if (!both) { assert.ok(!o.f.m13_done); run(o, 31); } assert.equal(o.w.m13_end, 'deal');
  }
});
test('побочные дела: вальс, двенадцать имён, живые; награда каждому', () => {
  const o = room(['A', 'B']); Object.assign(o.f, { m13_door: true, m13_lift: true, m13_exam: true, v12_guest: true }); put(o.p, 4070, 5); run(o, 0.7);
  talk(o, 'talk_v12_vetoshkin', ['А после', 'поищем']); use(o, 'v12_page'); const c = o.ps.map(p => p.inv.caps ?? 0); talk(o, 'talk_v12_vetoshkin', ['Страница']); assert.ok(o.f.v12_tact_done); o.ps.forEach((p, i) => assert.equal(p.inv.caps - c[i], 120)); assert.ok(!o.p.inv.v12_waltz);
  TAGS12.forEach((_, i) => use(o, `v12_tag${i}`)); assert.ok(o.f.v12_tags_all); talk(o, 'talk_v12_gryadkin', ['Двенадцать бирок']); assert.ok(o.f.v12_tags_done);
  talk(o, 'talk_v12_tosya', ['настоящая', 'Значит']); assert.ok(o.f.v12_real_tosya); talk(o, 'talk_v12_lidia', ['Бирка', 'Его нет']); assert.ok(o.f.v12_lidia_knows);
  for (const i of V12_INTERACT.filter(i => i.id.startsWith('vault_12_'))) { put(o.p, i.x, i.z); o.p.profile.skills = { ...o.p.profile.skills, 'Взлом': 100 }; o.r.mission.startUse(o.p, i.id); run(o, 0.3); } assert.equal(o.p.inv.atomchik_12, 1);
});
test('погибший встаёт у входа своего яруса', () => {
  const o = room(); o.f.m13_door = true; for (const [x, t] of [[4080, 1], [4150, 2], [4200, 3]]) { put(o.p, x, 0); o.p.state = PS.Dead; o.r.respawn(o.p); assert.ok(in12(o.p.s.x)); assert.equal(tier12(o.p.s.x), t); }
});
test('точки и люди не в мебели, всё достижимо, разговоры без тупиков', () => {
  setV12(Object.fromEntries(GATES12.map(g => [g.flag, true])));
  const hit = (x: number, z: number, m: number) => WORLD.boxes.some(b => b.x > 3990 && b.x < 4230 && Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);
  for (const i of V12_INTERACT) assert.ok(!hit(i.x, i.z, 0.3), `в мебели: ${i.id}`); for (const d of V12_DWELLERS) if (!d.sit && in12(d.x)) assert.ok(!hit(d.x, d.z, 0.2), `в мебели: ${d.id}`);
  for (const [id, l] of Object.entries(V12_SCHEDULES)) for (const s of l) assert.ok(!hit(s.x, s.z, 0.2), `${id} ${s.from}`);
  const st = 0.25, seen = new Set<string>(), q: [number, number][] = [V12.inside, V12.lift2, V12.lift3].map(([x, z]) => [Math.round(x / st), Math.round(z / st)]), bs = V12_BOXES.filter(b => b.h > 0.35);
  while (q.length) { const [x, z] = q.pop()!, k = `${x},${z}`; if (seen.has(k) || bs.some(b => Math.abs(x * st - b.x) < b.w / 2 + 0.35 && Math.abs(z * st - b.z) < b.d / 2 + 0.35)) continue; assert.ok(in12(x * st) && Math.abs(z * st) < 30, `дыра в стене у ${x * st},${z * st}`); seen.add(k); q.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]); }
  for (const i of INTERACT.filter(i => in12(i.x))) { let ok = false; for (let a = 0; a < 32 && !ok; a++) for (const r of [0, 0.5, 1, i.r - 0.1]) if (seen.has(`${Math.round((i.x + Math.cos(a / 5) * r) / st)},${Math.round((i.z + Math.sin(a / 5) * r) / st)}`)) ok = true; assert.ok(ok, `не подойти: ${i.id}`); }
  for (const [id, t] of Object.entries(DIALOGS)) if (/^(v12|m13)_/.test(id)) for (const [k, n] of Object.entries(t)) { assert.ok(n.end || n.options?.length, `${id}.${k}`); for (const x of n.options ?? []) { assert.ok(t[x.ok], `${id}.${k} → ${x.ok}`); if (x.check) assert.ok(t[x.fail!], `${id}.${k} → ${x.fail}`); } }
});
