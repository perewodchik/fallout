// Ограбление «Золотой Телец»: подготовка, три способа, груз, погоня, вскрытие, злость Синдиката, провал и загрузка посреди дела
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGS, ES, H1_AT, H1_INTERACT, HAUL, INTERACT, MARTA, PLANS1, PS, S, SERVER_HZ, WORLD, floorAt, h1Goal, haulParse, hook1, sideQuests } from '@db/shared';
import { room } from './storyRoom.ts';

type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: floorAt(x, z), vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, sec ?? it.hold + 0.4); };
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); assert.ok(o.r.mission.dlg, `не говорит: ${id} ${o.denied.at(-1)}`);
  for (const t of picks) { const d = o.r.mission.dlg, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${d.npc}.${d.node}: ${t}`); o.r.mission.choose(p, i); }
  const d = o.r.mission.dlg; if (d && DIALOGS[d.npc][d.node].end) o.r.mission.endDialog(); else o.r.mission.dropDialog(); run(o, 0.7);
};
const reload = (o: R): R => {
  const n = room(o.ps.map(p => p.name)); for (const k of Object.keys(n.f)) delete n.f[k]; Object.assign(n.f, JSON.parse(JSON.stringify(o.f))); n.r.legends.setMany(JSON.parse(JSON.stringify(o.w)));
  const M = n.r.mission.towns.h1; n.r.mission.towns.h1 = new M.constructor(n.r.mission, n.r); n.ps.forEach((p, i) => { p.inv = { ...o.ps[i].inv }; p.hp = p.maxHp = 1e6; put(p, o.ps[i].s.x, o.ps[i].s.z); }); run(n, 0.7); return n;
};
const alive = (o: R, tag: string) => o.r.enemies.filter((e: any) => e.tag === tag && e.state !== ES.Dead).length;
const kill = (o: R, tag: string) => { let n = 0; for (const e of [...o.r.enemies]) if (e.tag === tag && e.state !== ES.Dead) { o.r.damageEnemy(o.p, e, 99999, 'торс', false); n++; } return n; };
const skill = (p: any, red: number) => { p.profile = { ...p.profile, up: { ...p.profile.up, 'Красноречие': red } }; };
const step = (o: R) => (sideQuests({ flags: o.f, legends: o.w } as any).find(q => q.id === 'calf'))?.step;
const start = (names: string[]) => { const o = room(names); o.r.legends.set('h1_unlocked', true); for (const p of o.ps) { p.hp = p.maxHp = 1e6; o.r.give(p, { caps: 1000 }, ''); } run(o, 0.7); assert.equal(step(o), 'meet'); talk(o, 'talk_h1_marta', ['Сколько', 'Берёмся']); assert.ok(o.f.h1_met); run(o, 1); return o; };
const prep = (o: R) => { talk(o, 'talk_h1_courier', ['150 крышек']); assert.ok(o.f.h1_sched); assert.equal(step(o), 'prep'); use(o, 'h1_spikes'); assert.ok(o.f.h1_spikes); talk(o, 'talk_h1_post', ['200 крышек']); use(o, 'h1_trunk'); assert.ok(o.f.h1_uniform); run(o, 1); assert.equal(step(o), 'plan'); };
const plan = (o: R, p: string) => { talk(o, 'h1_board', [{ loud: 'Громко', quiet: 'Тихо', trick: 'Хитро' }[p]!]); assert.ok(o.f[`h1_plan_${p}`]); use(o, { loud: 'h1_lay', quiet: 'h1_stand', trick: 'h1_beacon' }[p]!); assert.ok(o.f.h1_go); run(o, 40); assert.ok(o.f.h1_stop, 'караван встал'); };
/** Погрузить, довезти, сгрузить */
const bring = (o: R, chase: boolean) => {
  const c = o.r.garage.cars.find((c: any) => c.type !== 'bus' && !o.r.garage.dead(c)), [sx, sz] = haulParse(o.w.h1_haul) ? [haulParse(o.w.h1_haul)!.x, haulParse(o.w.h1_haul)!.z] : [0, 0]; c.s = { ...c.s, x: sx, z: sz + 5, y: floorAt(sx, sz + 5), yaw: Math.PI / 2, vx: 0, vz: 0 };
  use(o, 'h1_safe'); assert.equal(o.p.carrying, HAUL); if (o.ps[1]) { use(o, 'h1_safe', o.ps[1]); assert.equal(haulParse(o.w.h1_haul)!.by.length, 2); } put(o.p, c.s.x, c.s.z + c.def.hw + 0.6); if (o.ps[1]) put(o.ps[1], c.s.x + 1, c.s.z + c.def.hw + 0.6); o.r.garage.toggle(o.p); assert.equal(haulParse(o.w.h1_haul)!.car, c.id); assert.ok(o.ps.every(p => !p.carrying)); run(o, 0.2);
  o.r.garage.toggle(o.p); assert.ok(o.r.garage.of(o.p.id), 'сел'); let seen = 0;
  for (let x = c.s.x; x > 640; x -= 3) { c.s = { ...c.s, x, z: 47, y: floorAt(x, 47) }; if (o.ps[1]) put(o.ps[1], x, 50); run(o, 0.2); seen = Math.max(seen, alive(o, 'h1_chase')); }
  assert.equal(seen > 0, chase, 'погоня'); const [dx, dz] = MARTA.drop; c.s = { ...c.s, x: dx, z: dz + 3, vx: 0, vz: 0 }; run(o, 1); assert.ok(o.f.h1_home, 'сейф на поддоне'); assert.equal(alive(o, 'h1_chase'), 0); o.r.garage.leave(o.p.id); run(o, 0.5);
};
for (const names of [['A'], ['A', 'B']]) {
  test(`громко, ${names.length} чел.: бой, две волны, погоня, взрыв сейфа, злость 2 и дозор`, () => {
    let o = start(names); prep(o); o = reload(o); plan(o, 'loud'); run(o, 1); assert.ok(o.f.h1_hot); let n = kill(o, 'h1_men'); run(o, 10); n += kill(o, 'h1_men'); assert.ok(n >= 4, `охраны ${n}`); kill(o, 'h1_buggy'); run(o, 23); assert.ok(alive(o, 'h1_chase'), 'подкрепление'); kill(o, 'h1_chase');
    use(o, 'h1_hook_loud'); assert.ok(o.f.h1_loose); o = reload(o); assert.ok(o.f.h1_loose, 'сейф пережил перезапуск'); bring(o, true);
    for (const p of o.ps) p.inv.nade = 0; use(o, 'h1_boom'); assert.ok(!o.f.h1_done); o.r.give(o.p, { nade: 2 }, ''); const c = o.ps.map(p => p.inv.caps ?? 0), hp = o.p.hp; use(o, 'h1_boom'); run(o, 5); assert.ok(o.f.h1_done); assert.ok(o.p.hp < hp); o.ps.forEach((p, i) => assert.equal(p.inv.caps - c[i], 3000));
    assert.equal(o.w.synd_heat, 2); run(o, 1); assert.ok(o.f.h1_dun); put(o.p, ...H1_AT.post); run(o, 2); talk(o, 'talk_h1_post', ['[В бой]']); assert.ok(o.f.h1_fight_post); run(o, 1); assert.ok(kill(o, 'h1_guard') >= 2); run(o, 1); assert.equal(o.w.synd_heat, 1); assert.ok(!o.f.h1_fight_post);
    put(o.p, 0, 0); o.r.mission.towns.h1.duns = 0.1; run(o, 1); put(o.p, ...H1_AT.post); run(o, 1); talk(o, 'talk_h1_post', ['300 крышек']); assert.equal(o.w.synd_heat, 0); run(o, 1); assert.ok(!o.f.h1_dun && !o.f.h1_post_on); assert.equal(step(o), 'done');
  });
  test(`тихо, ${names.length} чел.: старший отвлечён, без боя и без злости; Марта берёт долю`, () => {
    const o = start(names); prep(o); plan(o, 'quiet'); assert.equal(step(o), 'hook'); if (o.ps[1]) { talkOpen(o, 'talk_h1_senior', ['Телец-три'], o.ps[1]); use(o, 'h1_hook_quiet'); } else { talk(o, 'talk_h1_senior', ['Телец-три', 'дерево']); assert.ok(o.f.h1_away); use(o, 'h1_hook_quiet'); }
    assert.ok(o.f.h1_loose); assert.ok(!o.f.h1_hot); bring(o, true); const c = o.ps.map(p => p.inv.caps); talk(o, 'talk_h1_marta', ['Пятая']); o.ps.forEach((p, i) => assert.equal(p.inv.caps - c[i], 3600)); assert.equal(o.w.synd_heat, 0); run(o, 1); assert.ok(!o.f.h1_dun);
  });
  test(`хитро, ${names.length} чел.: взяли на мушку, отмычка`, () => {
    const o = start(names); prep(o); for (const p of o.ps) skill(p, 90); plan(o, 'trick'); assert.equal(step(o), 'yield'); talk(o, 'talk_h1_yield', ['на мушке']); assert.ok(o.f.h1_gave, o.said.slice(-3).join('\n')); assert.equal(alive(o, 'h1_men'), 0); use(o, 'h1_hook_trick'); assert.ok(o.f.h1_loose); assert.equal(o.w.h1_end, 'give');
    bring(o, true); const c = o.ps.map(p => p.inv.caps); o.r.mission.towns.h1.complete(o.p, 'h1_pick'); o.ps.forEach((p, i) => assert.equal(p.inv.caps - c[i], 4500)); assert.equal(o.w.synd_heat, 1);
  });
}
const talkOpen = (o: R, id: string, picks: string[], p: any) => { const it = INTERACT.find(i => i.id === id)!; put(p, it.x, it.z); o.r.mission.startUse(p, id); const d0 = [...o.r.mission.talks.values()].find((t: any) => t.npc === id.slice(5)) as any; assert.ok(d0, 'разговор'); for (const t of picks) { const d = o.r.mission.talkOf?.(p) ?? d0, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, t); o.r.mission.choose(p, i); } };

test('тихо, но у сцепки без отвлечения — тревога', () => { const o = start(['A']); prep(o); plan(o, 'quiet'); use(o, 'h1_hook_quiet', o.p, 1.5); assert.ok(o.f.h1_hot); run(o, 1); assert.ok(alive(o, 'h1_men') >= 2); });
test('курьер: спугнули — побежал, догнали; убежал — вернулся', () => {
  const o = start(['A']); talk(o, 'talk_h1_courier', ['сумку']); assert.ok(o.f.h1_run); put(o.p, 0, 0); run(o, 70); assert.equal(alive(o, 'h1_runner'), 0); run(o, 62); assert.ok(o.f.h1_cour_on, 'вернулся');
  talk(o, 'talk_h1_courier', ['сумку']); run(o, 2); const e = o.r.enemies.find((e: any) => e.tag === 'h1_runner'); assert.ok(e); put(o.p, e.x, e.z); run(o, 0.3); assert.ok(o.f.h1_sched);
});
test('сундук дозора без разговора — бой, победа открывает сундук; шипы можно сварить', () => {
  const o = start(['A']); put(o.p, ...H1_AT.trunk); run(o, 1); o.r.mission.startUse(o.p, 'h1_trunk'); run(o, 0.5); assert.ok(o.f.h1_fight_post); assert.ok(kill(o, 'h1_guard') >= 2); run(o, 0.5); use(o, 'h1_trunk'); assert.ok(o.f.h1_uniform);
  o.p.profile = { ...o.p.profile, up: { 'Ремонт': 60 } }; o.r.give(o.p, { steel: 10 }, ''); talk(o, 'talk_h1_marta', ['шипы', 'Сварим']); assert.ok(o.f.h1_spikes); assert.equal(o.p.inv.steel ?? 0, 0);
});
test('провал: отряд пал в бою — караван ушёл, попытка снова; загрузка посреди засады; ушли от каравана', () => {
  let o = start(['A']); prep(o); plan(o, 'loud'); o.r.mission.foesLost(); run(o, 1); assert.ok(!o.f.h1_go && !o.f.h1_hot && o.f.h1_plan_loud); assert.equal(step(o), 'lay'); assert.equal(alive(o, 'h1_men') + alive(o, 'h1_truck'), 0);
  use(o, 'h1_lay'); run(o, 40); assert.ok(o.f.h1_stop); o = reload(o); assert.ok(!o.f.h1_go && !o.f.h1_hot); assert.equal(step(o), 'lay'); use(o, 'h1_lay'); run(o, 40); assert.ok(o.f.h1_stop); put(o.p, 0, 0); run(o, 45); assert.ok(!o.f.h1_go);
  talk(o, 'h1_board', ['Хитро']); assert.ok(o.f.h1_plan_trick && !o.f.h1_plan_loud);
});
test('груз: положил, напарник вышел, упал, машина взорвалась; отряд пал в дороге — сейф увезли', () => {
  const o = start(['A', 'B']); prep(o); plan(o, 'loud'); use(o, 'h1_hook_loud'); assert.ok(o.f.h1_loose); kill(o, 'h1_men'); kill(o, 'h1_buggy'); const at = () => haulParse(o.w.h1_haul)!;
  use(o, 'h1_safe'); use(o, 'h1_safe', o.ps[1]); put(o.ps[1], o.p.s.x + 9, o.p.s.z); run(o, 0.2); assert.equal(at().by.length, 1); assert.equal(o.ps[1].carrying, ''); o.r.carry(o.p.id); run(o, 0.2); assert.equal(at().by.length, 0); assert.equal(o.p.carrying, '');
  use(o, 'h1_safe'); const [x, z] = [o.p.s.x, o.p.s.z]; o.p.state = PS.Down; run(o, 0.2); assert.equal(at().by.length, 0); assert.ok(Math.hypot(at().x - x, at().z - z) < 2); o.p.state = PS.Ok;
  use(o, 'h1_safe', o.ps[1]); o.r.onLeave({ sessionId: 'B' }); run(o, 0.3); assert.equal(at().by.length, 0);
  const c = o.r.garage.cars[1]; c.s = { ...c.s, x: at().x, z: at().z + 4, vx: 0, vz: 0 }; use(o, 'h1_safe'); put(o.p, c.s.x, c.s.z + c.def.hl + 0.8); o.r.garage.toggle(o.p); if (at().car) { c.fuse = 1; run(o, 0.2); assert.equal(at().car, 0); }
  o.r.mission.foesLost(); run(o, 1); assert.ok(!o.f.h1_loose && !o.w.h1_haul); assert.equal(o.p.carrying, '');
});
test('до всех точек можно подойти, у каждой цели есть место', () => {
  for (const i of H1_INTERACT) if (i.id !== 'h1_safe') { let ok = false; for (let a = 0; a < 24 && !ok; a++) for (const d of [0, 0.5, 1, 1.4]) { const x = i.x + Math.sin(a / 24 * 6.283) * d, z = i.z + Math.cos(a / 24 * 6.283) * d; if (d < i.r && !WORLD.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + 0.36 && Math.abs(z - b.z) < b.d / 2 + 0.36 && Math.abs(b.x - x) < 60 && !(b as any).yaw)) ok = true; } assert.ok(ok, i.id); }
  for (const p of PLANS1) { const { drop } = hook1(p); assert.ok(!WORLD.boxes.some(b => Math.abs(drop[0] - b.x) < b.w / 2 + 0.5 && Math.abs(drop[1] - b.z) < b.d / 2 + 0.5), p); }
  assert.equal(h1Goal({}, null), null); assert.equal(h1Goal({ h1_unlocked: true }, null)!.at.length, 1);
});
