// «Постояльцы «Зенита»»: звонок, портье, подвал, вентиль, номер 404, расплата — все развязки, соло и вдвоём, с загрузкой между шагами
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGS, ES, HOTEL, HOTEL_BOXES, INTERACT, M10_DWELLERS, M10_INTERACT, PS, S, SERVER_HZ, WORLD, chapter2Goal, credits14, in14, levelAt, part14, sideQuests } from '@db/shared';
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

const start = (names: string[], f: Record<string, any> = {}, w: Record<string, any> = {}) => { const o = room(names); delete o.f.m10_done; Object.assign(o.f, f); o.r.legends.setMany(w); for (const p of o.ps) { p.hp = p.maxHp = 1e6; Object.assign(p.inv, { caps: 1000 }); } run(o, 61); return o; };
const reg = (o: R, rude: boolean) => {
  assert.equal(goal(o), 'm10_reg'); for (const p of o.ps) use(o, 'm10_enter', p); assert.equal(levelAt(o.p.s.x), 14); talk(o, 'talk_m10_philip', rude ? ['одни гули', 'случилось'] : ['Записывайте', 'случилось']); assert.ok(o.f.m10_reg); assert.equal(!!o.f.m10_rude, rude); assert.equal(goal(o), 'm10_do3');
};
const cellar = (o: R, weld: number, end: 'bell' | 'blown'): R => {
  for (const p of o.ps) use(o, 'm10_l_cellar', p); assert.equal(part14(o.p.s.x), 3); for (let i = 0; i < weld; i++) use(o, `m10_weld_${i}`); use(o, 'm10_bell'); assert.equal(goal(o), 'm10_waves'); const n: number[] = [];
  for (let k = 0; k < 3; k++) { run(o, 15); if (k === 1) { o = reload(o); run(o, 6); } n.push(kill(o, 'm10_ghoul')); assert.ok(n[k] >= 2, `волна ${k + 1}`); run(o, 0.7); } assert.ok(o.f.m10_waves_done); assert.equal(goal(o), 'm10_lev');
  talk(o, 'm10_lev', ['Лёва', end === 'bell' ? 'колокольчик' : 'Взорвать']); assert.ok(o.f.m10_cellar); assert.equal(o.w.m10_sewer, end); use(o, 'm10_l_back'); return o;
};
const valve = (o: R, how: string): R => {
  use(o, 'm10_exit'); assert.equal(levelAt(o.p.s.x), 4);
  if (how === 'fight') { talk(o, 'talk_m10_syn', ['Отойдите']); run(o, 1); assert.equal(goal(o), 'm10_syn'); o = reload(o); run(o, 1); assert.ok(kill(o, 'm10_syn') >= 3); run(o, 0.7); } else { const c = o.p.inv.caps; if (how === 'talk') o.p.profile.up = { 'Красноречие': 80 }; talk(o, 'talk_m10_syn', [{ talk: 'Казино', pay: 'крышек', peace: 'Скарлетт' }[how]!]); if (how === 'pay') assert.equal(o.p.inv.caps, c - 300); }
  assert.ok(o.f.m10_syn_gone, how); use(o, 'm10_open'); assert.ok(o.f.m10_water); use(o, 'm10_enter'); return o;
};
const galina = (o: R, letters: boolean) => {
  const p = o.ps.at(-1)!; use(o, 'm10_l_up', p); talk(o, 'm10_door', ['Регулятор'], p); assert.ok(o.f.m10_404); talk(o, 'talk_m10_galina', ['построили', 'Поедемте', letters ? 'письма' : 'потанцуйте'], p); assert.ok(o.f.m10_ask); assert.equal(!!o.f.m10_goes, letters);
  use(o, 'm10_dance', p, 1); put(p, 4448, 0); run(o, 5); assert.ok(!o.f.m10_danced, 'ушёл с танца'); use(o, 'm10_dance', p, 6); assert.ok(o.f.m10_danced); use(o, 'm10_l_down', p);
};
for (const [names, rude, weld, end, syn, letters, w] of [[['A'], false, 2, 'bell', 'talk', false, {}], [['A', 'B'], true, 0, 'blown', 'fight', true, {}], [['A', 'B'], false, 1, 'bell', 'peace', true, { m11_sun: 'rest' }], [['A'], true, 2, 'blown', 'pay', false, {}]] as [string[], boolean, number, 'bell' | 'blown', string, boolean, any][])
  test(`${names.length > 1 ? 'вдвоём' : 'соло'}: ${rude ? 'нагрубили' : 'вежливо'}, решёток ${weld}, коллектор ${end}, вентиль ${syn}, письма ${letters}`, () => {
    let o = start(names, letters ? { z13_letters: true } : {}, w); assert.ok(o.f.m10_call); reg(o, rude); o = reload(o); o = cellar(o, weld, end); o = reload(o); o = valve(o, syn); o = reload(o); galina(o, letters); o = reload(o); assert.equal(goal(o), 'm10_pay');
    const c = o.ps.map(p => p.inv.caps); talk(o, 'talk_m10_philip', ['рады']); assert.ok(o.f.m10_done); o.ps.forEach((p, i) => assert.equal(p.inv.caps - c[i], rude ? 600 : 800, 'награда каждому')); assert.ok(!goal(o).startsWith('m10'));
    assert.ok(credits14({ ...o.f, m14_done: true }, o.w, ['A']).some(k => k.title === 'Отель «Зенит»')); const b = o.p.inv.caps; o.p.rads = 80; use(o, 'm10_sleep'); assert.equal(o.p.inv.caps, b - (rude ? 40 : 20)); assert.equal(o.p.rads, 30);
    if (!letters) { o.f.z13_letters = true; talk(o, 'talk_m10_galina', ['письма']); assert.ok(o.f.m10_goes, 'письма можно принести потом'); }
  });
test('заваренные решётки убавляют гулей', () => { const n = [0, 2].map(k => { const o = start(['A']); Object.assign(o.f, { m10_reg: true, m10_welded0: k > 0, m10_welded1: k > 0 }); put(o.p, 4472, 0); use(o, 'm10_bell'); run(o, 8); return kill(o, 'm10_ghoul'); }); assert.ok(n[1] < n[0], n.join()); });
test('старое сохранение: M13 начат — отель в журнале; погибший встаёт на своём этаже', () => {
  const o = start(['A']); o.f.m13_door = true; assert.ok(!goal(o).startsWith('m10')); assert.ok(sideQuests({ flags: o.f, legends: o.w } as any).some(q => q.id === 'zenit'));
  for (const [x, k] of [[4420, 1], [4456, 2], [4480, 3]]) { put(o.p, x, 0); o.p.state = PS.Dead; o.r.respawn(o.p); assert.ok(in14(o.p.s.x)); assert.equal(part14(o.p.s.x), k); }
});
test('отель закрыт стенами, до точек можно дойти, люди не в мебели', () => {
  const st = 0.25, seen = new Set<string>(), q: [number, number][] = [HOTEL.inside, HOTEL.lift4, HOTEL.lift0, HOTEL.inside404].map(([x, z]) => [Math.round(x / st), Math.round(z / st)]);
  while (q.length) { const [x, z] = q.pop()!, k = `${x},${z}`; if (seen.has(k) || HOTEL_BOXES.some(b => Math.abs(x * st - b.x) < b.w / 2 + 0.35 && Math.abs(z * st - b.z) < b.d / 2 + 0.35)) continue; assert.ok(in14(x * st) && Math.abs(z * st) < 12, `дыра у ${x * st},${z * st}`); seen.add(k); q.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]); }
  const reach = (x: number, z: number, r: number) => [...seen].some(k => { const [a, b] = k.split(',').map(Number); return Math.hypot(a * st - x, b * st - z) < r; });
  for (const i of [...M10_INTERACT, ...INTERACT.filter(i => i.id.startsWith('talk_m10_'))].filter(i => in14(i.x))) assert.ok(reach(i.x, i.z, i.r), `не дойти: ${i.id}`);
  for (const d of M10_DWELLERS) assert.ok(!WORLD.boxes.some(b => !b.slab && b.h > 0.35 && Math.abs(d.x - b.x) < b.w / 2 + 0.15 && Math.abs(d.z - b.z) < b.d / 2 + 0.15), `в мебели: ${d.id}`);
});
