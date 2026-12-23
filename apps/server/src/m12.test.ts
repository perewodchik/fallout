// «Стрекоза»: башня, провал и ветер, архив, ремонт, груз, полёт — соло и вдвоём, оба груза, с загрузкой между шагами
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGS, ES, INTERACT, M12_INTERACT, PADS, PS, S, SERVER_HZ, T12, KUPOL, chapter2Goal, credits14, flyTime, heliAt, in16, levelAt, part12, sideQuests, void12, WORLD } from '@db/shared';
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

const start = (names: string[]) => { const o = room(names); delete o.f.m12_done; for (const p of o.ps) p.hp = p.maxHp = 1e6; run(o, 61); return o; };
const mv = (o: R, x: number, z: number) => { for (const p of o.ps) put(p, x, z); run(o, 0.2); };
for (const [names, load] of [[['A'], 'gun'], [['A', 'B'], 'archive'], [['A', 'B'], 'tie']] as [string[], string][])
  test(`${names.length > 1 ? 'вдвоём' : 'соло'}, груз: ${load}`, () => {
    let o = start(names); assert.ok(o.f.m12_call); assert.equal(goal(o), 'm12_in'); for (const p of o.ps) use(o, 'm12_enter', p); assert.equal(levelAt(o.p.s.x), 15); assert.equal(goal(o), 'm12_up');
    const hp = o.p.hp; mv(o, 4535, -3); assert.ok(o.p.hp < hp, 'упал'); assert.ok(!void12(o.p.s.x, o.p.s.z)); mv(o, 4535, 4.2); assert.ok(Math.abs(o.p.s.x - 4535) < 0.1, 'балка держит');
    use(o, 'm12_card'); assert.ok(kill(o, 'm12_f10') >= 3); run(o, 1); assert.ok(o.f.m12_f10); talk(o, 'm12_door', ['карту']); assert.ok(o.f.m12_up); o = reload(o); for (const p of o.ps) use(o, 'm12_up', p); assert.equal(part12(o.p.s.x), 2);
    use(o, 'm12_doc0'); use(o, 'm12_doc1'); run(o, 1); assert.ok(kill(o, 'm12_boss') >= 2); run(o, 1); assert.equal(goal(o), 'm12_docs'); use(o, 'm12_doc2'); run(o, 1); assert.ok(o.f.m12_papers); o = reload(o); for (const p of o.ps) use(o, 'm12_hatch', p); assert.ok(in16(o.p.s.x)); assert.equal(levelAt(o.p.s.x), 16);
    // ветер: стоя сдует, присев — нет
    const wind = (crouch: boolean) => { put(o.p, 4614, 0); let moved = false; for (let i = 0; i < 12 * SERVER_HZ; i++) { o.p.crouch = crouch; o.r.update(); if (Math.abs(o.p.s.x - 4614) > 1) { moved = true; break; } } o.p.crouch = false; return moved; }; assert.ok(!wind(true), 'присел — удержался'); assert.ok(wind(false), 'стоя сдуло'); assert.ok(!void12(o.p.s.x, o.p.s.z));
    for (const p of o.ps) put(p, ...T12.roof); run(o, 0.7); assert.ok(o.f.m12_roof); for (let i = 0; i < 3; i++) { use(o, `m12_fix${i}`); run(o, 1); assert.ok(kill(o, 'm12_drone') >= 1, `дроны ${i}`); if (i === 1) { o = reload(o); run(o, 1); kill(o, 'm12_drone'); } run(o, 0.7); } assert.ok(o.f.m12_fixed); assert.equal(goal(o), 'm12_load');
    const pick: Record<string, string[]> = { gun: ['пулемёт'], archive: ['реестр', 'реестр'], tie: ['реестр', 'пулемёт'] }; o.ps.forEach((p, i) => talk(o, 'm12_load', [pick[load][i]], p)); assert.ok(o.f.m12_loaded); assert.equal(o.w.m12_load, load === 'gun' ? 'gun' : 'archive');
    const c = o.ps.map(p => p.inv.caps ?? 0); use(o, 'm12_board', o.p, 0); for (let i = 0; i < 2 * SERVER_HZ && !o.r.chairs.of(o.p.id); i++) o.r.update(); assert.ok(o.ps.every(p => o.r.chairs.of(p.id)), 'сели все'); run(o, 10); assert.ok(o.p.s.y > 50); assert.equal(levelAt(o.p.s.x), 4); o.r.chairs.leave(o.p.id); assert.ok(o.r.chairs.of(o.p.id), 'на ходу не выйти');
    run(o, flyTime(9, 2)); assert.ok(o.f.m12_done); assert.ok(o.ps.every(p => !o.r.chairs.of(p.id) && Math.hypot(p.s.x - PADS[2].x, p.s.z - PADS[2].z) < 6)); o.ps.forEach((p, i) => assert.equal((p.inv.caps ?? 0) - c[i], load === 'gun' ? 600 : 900)); assert.equal(!!o.f.m14_a_heli, load === 'gun'); assert.equal(!!o.f.m14_a_reg, load !== 'gun'); assert.ok(!goal(o).startsWith('m12'));
    assert.ok(credits14({ ...o.f, m14_done: true }, o.w, ['A']).some(k => k.title === '«Стрекоза»')); o = reload(o);
    talk(o, 'm12_pad2', ['Холмам']); run(o, flyTime(2, 0) + 1); assert.ok(Math.hypot(o.p.s.x - PADS[0].x, o.p.s.z - PADS[0].z) < 6); assert.ok(o.f.m12_at0); for (const p of o.ps) put(p, PADS[3].x, PADS[3].z + 3.4); run(o, 0.7); talk(o, 'm12_pad3', ['сюда']); run(o, 0.7); assert.ok(o.f.m12_at3);
  });
test('загрузка посреди полёта: никто не висит в воздухе, миссию можно закончить', () => { const o = start(['A']); Object.assign(o.f, { m12_in: true, m12_up: true, m12_papers: true, m12_roof: true, m12_fixed: true, m12_loaded: true }); o.r.legends.set('m12_load', 'gun'); put(o.p, ...T12.board); use(o, 'm12_board', o.p, 3); assert.ok(o.w.m12_fly); const n = reload(o); run(n, 1); assert.ok(!n.w.m12_fly); assert.equal(goal(n), 'm12_fly'); });
test('старое сохранение: M13 начат — башня в журнале; погибший встаёт на своём этаже', () => {
  const o = start(['A']); o.f.m13_door = true; assert.ok(!goal(o).startsWith('m12')); assert.ok(sideQuests({ flags: o.f, legends: o.w } as any).some(q => q.id === 'dragonfly'));
  for (const [x, k] of [[4530, 1], [4570, 2], [4614, 3], [4670, 4]]) { put(o.p, x, 0); o.p.state = PS.Dead; o.r.respawn(o.p); assert.equal(part12(o.p.s.x), k); assert.ok(!void12(o.p.s.x, o.p.s.z)); }
});
test('до точек можно дойти, полёт начинается и кончается на площадках', () => {
  const st = 0.25, seen = new Set<string>(), q: [number, number][] = [T12.lift, T12.lift22, T12.start].map(([x, z]) => [Math.round(x / st), Math.round(z / st)]), bs = WORLD.boxes.filter(b => b.x > 4500 && b.x < 4700);
  while (q.length) { const [x, z] = q.pop()!, k = `${x},${z}`; if (seen.has(k) || void12(x * st, z * st) || bs.some(b => Math.abs(x * st - b.x) < b.w / 2 + 0.35 && Math.abs(z * st - b.z) < b.d / 2 + 0.35)) continue; seen.add(k); q.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]); }
  for (const i of M12_INTERACT.filter(i => i.x > 4500)) assert.ok([...seen].some(k => { const [a, b] = k.split(',').map(Number); return Math.hypot(a * st - i.x, b * st - i.z) < i.r; }), `не дойти: ${i.id}`);
  for (const a of [9, 0, 1, 2, 3]) for (const b of [0, 1, 2, 3]) if (a !== b) { const e = heliAt(a, b, 1e3); assert.ok(e.done && Math.hypot(e.x - PADS[b].x, e.z - PADS[b].z) < 0.01 && e.y < 0.2); } assert.ok(heliAt(9, 2, 0).y > KUPOL.h);
});
