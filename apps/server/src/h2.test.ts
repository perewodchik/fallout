// Ограбление «Первый Атомный»: подготовка, три способа, замок, золото по ящикам, подмога, погоня, расчёт, провал и загрузка посреди дела
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANK, DIALOGS, ES, GOLD2, H2_AT, H2_INTERACT, HAUL, INTERACT, MARTA, S, SERVER_HZ, WORLD, floorAt, h2Goal, haulParse, sideQuests } from '@db/shared';
import { room } from './storyRoom.ts';

type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: floorAt(x, z), vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, sec ?? it.hold + 0.4); };
const open = (o: R, id: string, p = o.p) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); const d = [...o.r.mission.talks.values()].at(-1) as any; assert.ok(d, `не говорит: ${id} ${o.denied.at(-1)}`); return d; };
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  open(o, id, p); for (const t of picks) { const d = o.r.mission.dlg, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${d.npc}.${d.node}: ${t}`); o.r.mission.choose(p, i); }
  const d = o.r.mission.dlg; if (d && DIALOGS[d.npc][d.node].end) o.r.mission.endDialog(); else o.r.mission.dropDialog(); run(o, 0.7);
};
const reload = (o: R): R => {
  const n = room(o.ps.map(p => p.name)); for (const k of Object.keys(n.f)) delete n.f[k]; Object.assign(n.f, JSON.parse(JSON.stringify(o.f))); n.r.legends.setMany(JSON.parse(JSON.stringify(o.w)));
  const M = n.r.mission.towns.h2; n.r.mission.towns.h2 = new M.constructor(n.r.mission, n.r); n.ps.forEach((p, i) => { p.inv = { ...o.ps[i].inv }; p.hp = p.maxHp = 1e6; put(p, o.ps[i].s.x, o.ps[i].s.z); }); run(n, 0.7); return n;
};
const alive = (o: R, tag: string) => o.r.enemies.filter((e: any) => e.tag === tag && e.state !== ES.Dead && !e.passive).length;
const kill = (o: R, tag: string) => { let n = 0; for (const e of [...o.r.enemies]) if (e.tag === tag && e.state !== ES.Dead) { o.r.damageEnemy(o.p, e, 99999, 'торс', false); n++; } return n; };
const step = (o: R) => sideQuests({ flags: o.f, legends: o.w } as any).find(q => q.id === 'atom')?.step;
const shut = (id: string) => WORLD.h2.includes(id as never);
const start = (names: string[]) => { const o = room(names); o.f.h1_met = o.f.h1_done = o.f.h1_unlocked = true; for (const p of o.ps) { p.hp = p.maxHp = 1e6; o.r.give(p, { caps: 1000 }, ''); } run(o, 0.7); assert.equal(step(o), 'meet'); talk(o, 'talk_h1_marta', ['Есть ещё', 'Берёмся']); assert.ok(o.f.h2_met); run(o, 1); assert.equal(step(o), 'prep'); return o; };
const card = (o: R, how = '250 крышек') => { talk(o, 'talk_h2_zav', [how]); assert.ok(o.f.h2_card); };
const jam = (o: R) => { use(o, 'h2_sw1'); use(o, 'h2_sw2', o.ps.at(-1)); use(o, 'h2_coil'); assert.ok(o.f.h2_jam); };
const cutter = (o: R) => { o.f.h2_crew_off = true; use(o, 'h2_torch'); assert.ok(o.f.h2_cutter); };
const plan = (o: R, t: string) => { run(o, 1); assert.equal(step(o), 'plan'); talk(o, 'h2_board', [t]); };
const lock = (o: R, sec: number) => { use(o, 'h2_lockon'); assert.ok(o.f.h2_lock); put(o.p, 912, 330); run(o, sec); assert.ok(o.f.h2_vault && o.f.h2_open, `замок ${o.w.h2_left}`); };
/** Ящики в кузов у ворот, до Марты; chase — ждём ли погоню */
const bring = (o: R, n: number) => {
  const c = o.r.garage.cars.find((c: any) => c.type !== 'bus' && !o.r.garage.dead(c)), at = (x: number, z: number) => { c.s = { ...c.s, x, z, y: floorAt(x, z), yaw: Math.PI / 2, vx: 0, vz: 0 }; }; at(911.7, 316); run(o, 0.2); let k = 0;
  for (const id of GOLD2) { if (k >= n || !haulParse(o.w[id] as string)) continue; use(o, id); assert.equal(o.p.carrying, HAUL, `${id}: ${o.denied.at(-1)}`); put(o.p, c.s.x, c.s.z + c.def.hw + 0.6); o.r.garage.toggle(o.p); assert.equal(haulParse(o.w[id] as string)!.car, c.id); run(o, 0.2); k++; }
  o.r.garage.toggle(o.p); assert.ok(o.r.garage.of(o.p.id)); let seen = 0; for (let z = 310; z > 60; z -= 4) { at(940, z); if (o.ps[1]) put(o.ps[1], 943, z); run(o, 0.25); seen = Math.max(seen, alive(o, 'h2_chase')); }
  const got = Number(o.w.h2_in ?? 0); at(MARTA.drop[0], MARTA.drop[1] + 3); run(o, 1); assert.equal(o.w.h2_in, got + n); o.r.garage.leave(o.p.id); run(o, 0.7); return seen;
};
const sum = (o: R, n: number) => { const c = o.ps.map(p => p.inv.caps ?? 0); talk(o, 'talk_h1_marta', [n === 3 ? 'Считай' : 'Хватит']); assert.ok(o.f.h2_done); o.ps.forEach((p, i) => assert.equal((p.inv.caps ?? 0) - c[i], 1500 + 2500 * n)); run(o, 0.7); assert.equal(step(o), 'done'); assert.equal(WORLD.h2.length, 0, 'банк открыт'); assert.ok(o.f.h1_dun); };

for (const names of [['A'], ['A', 'B']]) {
  test(`громко, ${names.length} чел.: глушилка, замок с маховиком, волны, три ящика, погоня`, () => {
    let o = start(names); jam(o); card(o); plan(o, 'Громко'); o = reload(o); assert.equal(step(o), 'shield'); assert.ok(shut('front')); use(o, 'h2_shield'); assert.ok(o.f.h2_hot && !shut('front')); assert.equal(alive(o, 'h2_tur'), 0, 'турели заглушены'); assert.ok(kill(o, 'h2_men') >= 2);
    use(o, 'h2_staffdoor'); assert.ok(!shut('staff') && shut('vault')); use(o, 'h2_lockon'); const l = Number(o.w.h2_left); use(o, 'h2_crank'); run(o, 0.5); assert.ok(Number(o.w.h2_left) <= l - 9); let waves = 0; for (let i = 0; i < 12 && !o.f.h2_vault; i++) { put(o.p, 912, 330); run(o, 4); waves += kill(o, 'h2_men'); } assert.ok(o.f.h2_vault && waves >= 2, `подмога ${waves}`);
    o = reload(o); assert.ok(o.f.h2_open && GOLD2.every(g => haulParse(o.w[g] as string)), 'золото пережило перезапуск'); use(o, 'h2_art'); use(o, 'h2_lever'); assert.ok(!shut('gate')); kill(o, 'h2_men'); assert.ok(bring(o, 3) > 0, 'погоня'); assert.ok(o.f.h2_home); sum(o, 3); assert.equal(o.w.synd_heat, 3); assert.ok(!o.f.h2_work_on);
  });
  test(`тихо, ${names.length} чел.: Тумба отвлечена, без боя; управляющий вернулся на работу`, () => {
    const o = start(names); for (const p of o.ps) p.profile = { ...p.profile, up: { ...p.profile.up, 'Красноречие': 90 } }; card(o, 'вас вызывают'); jam(o); plan(o, 'Тихо'); use(o, 'h2_enter'); assert.ok(o.f.h2_go && !o.f.h2_hot && o.f.h2_boss_on); assert.equal(step(o), 'staff');
    if (o.ps[1]) open(o, 'talk_h2_boss', o.ps[1]); else { talk(o, 'talk_h2_boss', ['Вот карта', 'ревизор']); assert.ok(o.f.h2_away); } use(o, 'h2_staffdoor'); assert.ok(o.f.h2_staff && !o.f.h2_hot); lock(o, 47); assert.ok(!o.f.h2_hot);
    put(o.p, 906, 331); use(o, GOLD2[0]); assert.equal(o.p.carrying, HAUL); o.r.carry(o.p.id); run(o, 0.2); assert.equal(o.p.carrying, ''); bring(o, 1); assert.ok(!o.f.h2_hot); run(o, 0.7); assert.ok(o.f.h2_some); assert.equal(step(o), 'haul'); sum(o, 1); assert.equal(o.w.synd_heat, 1); assert.ok(o.f.h2_work_on && !o.f.h2_zav_on); talk(o, 'talk_h2_work', ['Как работа', 'Удачного']);
  });
  test(`хитро, ${names.length} чел.: коллектор, решётка, сторожа, ворота и тревога`, () => {
    const o = start(names); cutter(o); card(o, 'Вы уволены'.slice(0, 0) + 'лопнул'); assert.ok(!o.f.h2_zav_on || o.w.h2_zav === 'fired'); plan(o, 'Хитро'); use(o, 'h2_down'); assert.ok(o.f.h2_go && !o.f.h2_hot && shut('front')); assert.ok(Math.hypot(o.p.s.x - H2_AT.inside[0], o.p.s.z - H2_AT.inside[1]) < 1); if (o.ps[1]) use(o, 'h2_down', o.ps[1]);
    assert.equal(step(o), 'cut'); if (o.ps[1]) { const [a, b] = ['h2_grate1', 'h2_grate2'].map(id => INTERACT.find(i => i.id === id)!); put(o.p, a.x, a.z); put(o.ps[1], b.x, b.z); o.r.mission.startUse(o.p, a.id); o.r.mission.startUse(o.ps[1], b.id); run(o, 12.5); } else { use(o, 'h2_grate1'); use(o, 'h2_grate2'); }
    assert.ok(!shut('grate') && shut('vault') && o.f.h2_open); assert.ok(kill(o, 'h2_rob') >= 1, 'сторожа'); o.denied.length = 0; use(o, GOLD2[0]); assert.ok(!o.p.carrying); use(o, 'h2_wheel'); assert.ok(!shut('vault')); assert.ok(!o.f.h2_hot); use(o, 'h2_lever'); run(o, 15); assert.ok(o.f.h2_hot && alive(o, 'h2_men') >= 2); assert.ok(alive(o, 'h2_tur') === 2, 'без глушилки турели живы'); kill(o, 'h2_men'); kill(o, 'h2_tur'); bring(o, 2); assert.equal(o.w.h2_in, 2); put(o.p, ...MARTA.at); run(o, 0.7); sum(o, 2);
  });
}
test('подстанция: под током бьёт, пружины поднимают рубильники', () => { const o = start(['A']); const hp = o.p.hp; use(o, 'h2_coil', o.p, 0.3); assert.ok(o.p.hp < hp && !o.f.h2_jam); use(o, 'h2_sw1'); run(o, 26); use(o, 'h2_sw2'); use(o, 'h2_coil'); assert.ok(!o.f.h2_jam); use(o, 'h2_sw1'); use(o, 'h2_coil'); assert.ok(o.f.h2_jam); });
test('бригада: за резак дерутся; с пульта уходит на обед', () => { const o = start(['A']); put(o.p, ...H2_AT.cutter); run(o, 0.5); use(o, 'h2_torch', o.p, 0.5); assert.ok(alive(o, 'h2_crew') >= 2); kill(o, 'h2_crew'); use(o, 'h2_torch'); assert.ok(o.f.h2_cutter); const q = start(['A']); put(q.p, ...H2_AT.crewPanel); run(q, 0.5); q.r.mission.towns.h2.complete(q.p, 'h2_crew'); run(q, 0.6); use(q, 'h2_torch'); assert.ok(q.f.h2_cutter); assert.equal(alive(q, 'h2_crew'), 0); });
test('тихо: служебная дверь на глазах у Тумбы — тревога', () => { const o = start(['A']); card(o); cutter(o); plan(o, 'Тихо'); use(o, 'h2_enter'); use(o, 'h2_staffdoor', o.p, 1.2); assert.ok(o.f.h2_hot); run(o, 0.5); assert.ok(alive(o, 'h2_men') >= 1); });
test('провал до хранилища — банк заперт, попытка снова; после — довезённое остаётся, остаток возвращают; загрузка посреди боя', () => {
  let o = start(['A']); jam(o); card(o); plan(o, 'Громко'); use(o, 'h2_shield'); o.r.mission.foesLost(); run(o, 1); assert.ok(!o.f.h2_go && shut('front') && o.f.h2_plan_loud); assert.equal(alive(o, 'h2_men'), 0); use(o, 'h2_shield'); o = reload(o); assert.ok(!o.f.h2_go); assert.equal(step(o), 'shield');
  use(o, 'h2_shield'); kill(o, 'h2_men'); use(o, 'h2_staffdoor'); lock(o, 46); use(o, 'h2_lever'); bring(o, 1); o.r.mission.foesLost(); run(o, 1); assert.equal(o.w.h2_in, 1); assert.ok(!o.f.h2_open && GOLD2.every(g => !haulParse(o.w[g] as string))); assert.equal(step(o), 'shield'); assert.ok(o.f.h2_some);
  use(o, 'h2_shield'); kill(o, 'h2_men'); use(o, 'h2_staffdoor'); lock(o, 46); assert.equal(GOLD2.filter(g => haulParse(o.w[g] as string)).length, 2); use(o, 'h2_lever'); bring(o, 2); assert.ok(o.f.h2_home); sum(o, 3);
});
test('ушли от банка: без хранилища дело закрывается, остаток золота забирают', () => { const o = start(['A']); jam(o); card(o); plan(o, 'Громко'); use(o, 'h2_shield'); put(o.p, 0, 0); run(o, 27); assert.ok(!o.f.h2_go); use(o, 'h2_shield'); kill(o, 'h2_men'); use(o, 'h2_staffdoor'); lock(o, 46); put(o.p, 600, 400); o.r.mission.towns.h2.heatT = 239; run(o, 3); assert.ok(!o.f.h2_open && !o.f.h2_go); assert.equal(step(o), 'shield'); });
test('до всех точек можно подойти, проёмы шире тела, у целей есть место', () => {
  for (const i of H2_INTERACT) if (!GOLD2.includes(i.id)) { let ok = false; for (let a = 0; a < 24 && !ok; a++) for (const d of [0, 0.4, 0.8, 1.1]) { const x = i.x + Math.sin(a / 24 * 6.283) * d, z = i.z + Math.cos(a / 24 * 6.283) * d; if (d < i.r && !WORLD.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + 0.36 && Math.abs(z - b.z) < b.d / 2 + 0.36)) ok = true; } assert.ok(ok, i.id); }
  assert.equal(h2Goal({}, []), null); assert.equal(h2Goal({ h1_done: true }, [])!.at.length, 1); for (let x = BANK.x0 - 2; x < BANK.x1 + 6; x += 2) for (let z = BANK.z0; z <= BANK.z1; z += 2) assert.ok(Math.abs(floorAt(x, z)) < 0.05, `пол ${x},${z}: ${floorAt(x, z)}`); assert.equal(S.hub > 0, true);
});
