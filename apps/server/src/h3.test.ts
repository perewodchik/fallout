// Ограбление «Арсенал-9»: подготовка, три способа, сетки, лифт и трос с ящиком в руках, кладовщица, смена, броневик, расчёт, провал и загрузка посреди дела
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASE3, DIALOGS, ES, GRIDS9, H3_INTERACT, H3_AT, HATCH9, HAUL, HEAD9, INTERACT, MARTA, SERVER_HZ, SHIFT9, SILO, WORLD, floorAt, gridOn, h3Goal, haulParse, in17, sideQuests, wantedFlag } from '@db/shared';
import { room } from './storyRoom.ts';

type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: floorAt(x, z), vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, sec ?? it.hold + 0.4); };
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); assert.ok(o.r.mission.dlg, `не говорит: ${id} ${o.denied.at(-1)}`);
  for (const t of picks) { const d = o.r.mission.dlg, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${d.npc}.${d.node}: ${t}`); o.r.mission.choose(p, i); }
  const d = o.r.mission.dlg; if (d && DIALOGS[d.npc][d.node].end) o.r.mission.endDialog(); else if (d) o.r.mission.dropDialog(); run(o, 0.7);
};
const reload = (o: R): R => {
  const n = room(o.ps.map(p => p.name)); for (const k of Object.keys(n.f)) delete n.f[k]; Object.assign(n.f, JSON.parse(JSON.stringify(o.f))); n.r.legends.setMany(JSON.parse(JSON.stringify(o.w)));
  const M = n.r.mission.towns.h3; n.r.mission.towns.h3 = new M.constructor(n.r.mission, n.r); n.ps.forEach((p, i) => { p.inv = { ...o.ps[i].inv }; p.hp = p.maxHp = 1e6; put(p, o.ps[i].s.x, o.ps[i].s.z); }); run(n, 0.7); return n;
};
const alive = (o: R, tag: string) => o.r.enemies.filter((e: any) => e.tag === tag && e.state !== ES.Dead && !e.passive).length;
const kill = (o: R, tag: string) => { for (const e of [...o.r.enemies]) if (e.tag === tag && e.state !== ES.Dead) o.r.damageEnemy(o.p, e, 99999, 'торс', false); };
const step = (o: R) => sideQuests({ flags: o.f, legends: o.w } as any).find(q => q.id === 'silo')?.step;
const shut = (id: string) => WORLD.h3.includes(id as never);
const start = (names: string[]) => {
  const o = room(names); for (const k of ['h1_met', 'h1_done', 'h1_unlocked', 'h2_met', 'h2_done', 'm12_done']) o.f[k] = true; for (const p of o.ps) { p.hp = p.maxHp = 1e6; o.r.give(p, { caps: 1000 }, ''); }
  run(o, 0.7); assert.equal(step(o), 'meet'); talk(o, 'talk_h1_marta', ['Есть ещё дело', 'Берёмся']); assert.ok(o.f.h3_met); assert.equal(step(o), 'prep'); return o;
};
const pass = (o: R) => { talk(o, 'talk_h3_knight', ['200 крышек']); assert.ok(o.f.h3_pass); };
const horn = (o: R) => { use(o, 'h3_take_horn'); assert.ok(o.f.h3_horn); };
const winch = (o: R) => { o.f.h3_jacked = true; use(o, 'h3_take_winch'); assert.ok(o.f.h3_winch); };
const plan = (o: R, t: string) => { run(o, 1); assert.equal(step(o), 'plan'); talk(o, 'h3_board', [t]); };
const car = (o: R) => o.r.garage.cars.find((c: any) => c.type !== 'bus' && !o.r.garage.dead(c));
const park = (c: any, x: number, z: number) => { c.s = { ...c.s, x, z, y: floorAt(x, z), yaw: Math.PI / 2, vx: 0, vz: 0 }; };
const ride = (o: R, p: any, at: readonly [number, number]) => { put(p, ...at as [number, number]); run(o, 2.3); };
/** Ящик взяли внизу, подняли, положили в машину */
const lift = (o: R, id: string, trick = false) => {
  use(o, id); assert.equal(o.p.carrying, HAUL, `${id}: ${o.denied.at(-1)}`); ride(o, o.p, trick ? SILO.hoist : SILO.cab); assert.ok(!in17(o.p.s.x), 'поднялись'); assert.equal(o.p.carrying, HAUL, 'ящик в руках'); const c = car(o); put(o.p, c.s.x, c.s.z + c.def.hw + 0.6); o.r.garage.toggle(o.p); assert.equal(haulParse(o.w[id] as string)?.car, c.id, `${id} в кузов: ${o.denied.at(-1)}`);
};
const home = (o: R) => {
  const c = car(o); o.r.garage.toggle(o.p); assert.ok(o.r.garage.of(o.p.id), 'сели'); let seen = 0; for (let x = c.s.x; x > 536; x -= 4) run(o, 0.02);
  for (let k = 0; k <= 60; k++) { const x = 560 + (MARTA.drop[0] - 560) * k / 60, z = 636 + (MARTA.drop[1] + 3 - 636) * k / 60; park(c, x, z); run(o, 0.3); seen = Math.max(seen, alive(o, 'h3_chase')); } run(o, 1); o.r.garage.leave(o.p.id); run(o, 0.7); return seen;
};
const sum = (o: R, n: number, tesla: boolean) => { const c = o.ps.map(p => p.inv.caps ?? 0); talk(o, 'talk_h1_marta', [n === 3 ? 'Считай' : 'Хватит']); assert.ok(o.f.h3_done, 'расчёт'); o.ps.forEach((p, i) => { assert.equal((p.inv.caps ?? 0) - c[i], 2000 + 1000 * n); assert.equal(p.inv.tesla ?? 0, tesla ? 1 : 0); }); assert.equal(step(o), 'done'); };

for (const names of [['A'], ['A', 'B']]) {
  const n = names.length;
  test(`тихо, ${n} чел.: жетон, лифт, щит, приказ Ворона, три ящика без тревоги`, () => {
    let o = start(names); for (const p of o.ps) p.profile = { ...p.profile, up: { ...p.profile.up, 'Красноречие': 95 } }; pass(o); horn(o); plan(o, 'Тихо'); assert.equal(step(o), 'enter'); assert.ok(shut('head')); assert.ok(o.r.mission.towns.fortPass(), 'жетон пускает в форт'); o = reload(o);
    for (const p of o.ps) p.profile = { ...p.profile, up: { ...p.profile.up, 'Красноречие': 95 } }; use(o, 'h3_enter'); assert.ok(o.f.h3_go && !shut('head')); park(car(o), 496, 645); for (const p of o.ps) ride(o, p, HEAD9.cab); assert.ok(o.ps.every(p => in17(p.s.x)), 'лифт вниз'); assert.equal(step(o), 'grids');
    use(o, 'h3_dark1'); assert.ok(o.f.h3_dark); for (let x = 4811; x < 4837; x += 0.12) { put(o.p, x, 0); run(o, 0.03); } assert.ok(!o.f.h3_hot, 'щит погасил сетки'); use(o, 'h3_open_pass'); assert.ok(!shut('store')); talk(o, 'talk_h3_clerk', ['Приказ Ворона']); assert.ok(o.f.h3_order);
    run(o, 15); for (const id of CASE3) { put(o.p, 4845, 0); use(o, 'h3_dark2'); lift(o, id); ride(o, o.p, HEAD9.cab); } assert.ok(!o.f.h3_hot, 'тихо до конца'); put(o.p, car(o).s.x, car(o).s.z + 1.6); assert.equal(home(o), 0, 'погони нет'); assert.ok(o.f.h3_home); sum(o, 3, true); assert.equal(o.w.h3_end, 'clean'); assert.ok(!o.f[wantedFlag('arsenal')]);
  });
  test(`громко, ${n} чел.: ревун, бой внизу, привод двери, волны, броневик, розыск`, () => {
    const o = start(names); horn(o); winch(o); plan(o, 'Громко'); use(o, 'h3_blow'); assert.ok(o.f.h3_go && o.f.h3_hot && !shut('head')); park(car(o), 496, 645); for (const p of o.ps) ride(o, p, HEAD9.cab); assert.ok(alive(o, 'h3_men') >= 2); let waves = 0;
    for (let i = 0; i < 5; i++) { kill(o, 'h3_men'); run(o, 20); if (alive(o, 'h3_men')) waves++; } assert.ok(waves >= 2 && waves <= 3, `волны ${waves}`); kill(o, 'h3_men'); use(o, 'h3_open_force'); assert.ok(o.f.h3_store); lift(o, CASE3[0]); put(o.p, car(o).s.x, car(o).s.z + 1.6); assert.ok(home(o) >= 1, 'броневик'); assert.equal(o.w.h3_in, 1);
    assert.ok(!o.f.h3_home); assert.ok(o.f.h3_some); sum(o, 1, true); assert.ok(o.f[wantedFlag('arsenal')]); assert.ok(!o.f.h3_go && shut('head'));
  });
  test(`хитро, ${n} чел.: машина у люка, трос, сторожа, тревога через время`, () => {
    const o = start(names); pass(o); winch(o); plan(o, 'Хитро'); const c = car(o); park(c, 300, 300); o.denied.length = 0; use(o, 'h3_hook'); assert.ok(!o.f.h3_go, 'пошло без машины: ' + JSON.stringify(o.r.garage.cars.map((c: any) => [c.type, c.s.x | 0, c.s.z | 0, c.gone]))); assert.ok(/машин/.test(o.denied.at(-1) ?? ''), 'без машины нельзя'); park(c, 541, 656.4); use(o, 'h3_hook'); assert.ok(o.f.h3_go && o.f.h3_lid && shut('lid') && shut('head'));
    for (const p of o.ps) { use(o, 'h3_rope', p); assert.ok(in17(p.s.x)); } assert.equal(alive(o, 'h3_rob'), 0, 'дремлют'); use(o, CASE3[1]); assert.equal(alive(o, 'h3_rob'), 2, 'проснулись'); kill(o, 'h3_rob'); o.r.carry(o.p.id); run(o, 0.2); lift(o, CASE3[1], true); assert.ok(!o.f.h3_hot); use(o, 'h3_rope'); run(o, 23); assert.ok(o.f.h3_hot, 'люк нашли'); kill(o, 'h3_men');
    lift(o, CASE3[2], true); put(o.p, c.s.x, c.s.z + 1.6); home(o); assert.equal(o.w.h3_in, 2); sum(o, 2, false);
  });
}
const inside = (o: R) => { pass(o); horn(o); plan(o, 'Тихо'); use(o, 'h3_enter'); ride(o, o.p, HEAD9.cab); assert.ok(in17(o.p.s.x)); };
test('сетка: горящая жжёт и поднимает тревогу, погасшая пропускает', () => {
  const o = start(['A']); inside(o); const t = () => o.r.now() / 1000; let g = 0; while (gridOn(0, t()) && g++ < 400) run(o, 1 / 30); assert.ok(!gridOn(0, t())); put(o.p, GRIDS9[0], 0); run(o, 0.1); assert.ok(!o.f.h3_hot); put(o.p, GRIDS9[0] + 1.5, 0); run(o, 0.1);
  const hp = o.p.hp; g = 0; while (!gridOn(1, t()) && g++ < 400) run(o, 1 / 30); put(o.p, GRIDS9[1], 0); run(o, 0.1); assert.ok(o.p.hp < hp && o.f.h3_hot);
});
test('Накладная: один ящик по жетону, второй — тревога; отправили к лифту — считает, вернувшись', () => {
  const o = start(['A']); inside(o); o.f.h3_store = true; talk(o, 'talk_h3_clerk', ['Выдайте один']); use(o, CASE3[0]); assert.ok(!o.f.h3_hot); o.r.carry(o.p.id); run(o, 0.2); talk(o, 'talk_h3_clerk', ['лифт искрит']); assert.ok(o.f.h3_away && !o.f.h3_clerk_on); use(o, CASE3[1]); assert.ok(!o.f.h3_hot, 'не видит'); run(o, 46); assert.ok(o.f.h3_hot, 'пересчитала');
});
test('смена приходит, если тянуть', () => { const o = start(['A']); inside(o); run(o, SHIFT9 - 5); assert.ok(!o.f.h3_hot); run(o, 6); assert.ok(o.f.h3_hot && alive(o, 'h3_men') > 0); });
test('провал: всех наверх, довезённое остаётся; загрузка посреди дела не запирает внизу', () => {
  let o = start(['A', 'B']); inside(o); use(o, CASE3[0]); o = reload(o); assert.ok(!o.f.h3_go && o.f.h3_plan_quiet); assert.ok(o.ps.every(p => !in17(p.s.x)), 'внизу никого'); assert.ok(CASE3.every(k => !haulParse(o.w[k] as string)));
  use(o, 'h3_enter'); ride(o, o.p, HEAD9.cab); o.r.mission.foesLost(); run(o, 1); assert.ok(!o.f.h3_go && !in17(o.p.s.x)); assert.equal(o.r.enemies.filter((e: any) => /^h3_/.test(e.tag)).length, 0); assert.equal(o.r.power.suits.filter((s: any) => s.id === 'h3_proto').length, 0);
});
test('ушли — шахту закрыли', () => { const o = start(['A']); pass(o); horn(o); plan(o, 'Тихо'); use(o, 'h3_enter'); put(o.p, 0, 0); run(o, 62); assert.ok(!o.f.h3_go && shut('head')); });
test('прототип: надел внизу, поднялся — остаётся у отряда и после дела', () => {
  const o = start(['A']); inside(o); const s = o.r.power.suits.find((s: any) => s.id === 'h3_proto'); assert.ok(s); s.by = o.p.id; ride(o, o.p, SILO.cab); assert.ok(!in17(o.p.s.x)); run(o, 0.5); o.r.mission.foesLost(); run(o, 1); assert.ok(o.r.power.suits.some((s: any) => s.id === 'h3_proto'), 'костюм уехал с игроком');
});
test('до всех точек можно подойти, у целей есть место, люк и будка на ровном', () => {
  for (const i of H3_INTERACT) { let ok = false; for (let a = 0; a < 24 && !ok; a++) for (const d of [0, 0.4, 0.8, 1.1, 1.4]) { const x = i.x + Math.sin(a / 24 * 6.283) * d, z = i.z + Math.cos(a / 24 * 6.283) * d; if (d < i.r && !WORLD.boxes.some(b => (b.y ?? 0) < 1.6 && b.h > 0.35 && Math.abs(x - b.x) < b.w / 2 + 0.36 && Math.abs(z - b.z) < b.d / 2 + 0.36)) ok = true; } assert.ok(ok, `не подойти: ${i.id}`); }
  assert.equal(h3Goal({}, []), null); for (const [x, z] of [H3_AT.post, H3_AT.horn, H3_AT.winch, H3_AT.jack, HATCH9.drop, HEAD9.out, HEAD9.cab]) assert.ok(Math.abs(floorAt(x, z)) < 0.05, `${x},${z}: ${floorAt(x, z)}`); for (const p of [SILO.cab, SILO.down, SILO.hoist, SILO.rope, SILO.clerk, SILO.suit]) assert.ok(!WORLD.boxes.some(b => (b.y ?? 0) < 1.6 && Math.abs(p[0] - b.x) < b.w / 2 + 0.3 && Math.abs(p[1] - b.z) < b.d / 2 + 0.3), `занято ${p}`);
});
