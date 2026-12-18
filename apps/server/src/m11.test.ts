// «Всё на зеро»: от ответа Веры до выхода с Регулятором — каждым способом у Скарлетт и каждым исходом, соло и вдвоём, с загрузкой на каждом шаге
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, ES, EXPO_KPP, EXPO_TRANSIT, HALLS, INTERACT, M11_AT, M11_INTERACT, M11_PRICE, PLATEAU, PS, S, SERVER_HZ, WORLD, chapter2Goal, hallAt, levelAt, pw } from '@db/shared';

function room(names = ['A']) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, said: string[] = [], denied: string[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') for (const f of m.fx) { if (f.k === 'say') said.push(`${f.who}: ${f.text}`); if (f.k === 'deny') denied.push(f.text); } };
  r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const ps = names.map(id => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); });
  r.mission.flags.volna_reply = true; r.legends.set('l10_ending', 'pulse'); r.worldTime = 12 * 60;
  return { r, ps, p: ps[0], f: r.mission.flags as Record<string, boolean>, w: r.legends.flags, m11: r.mission.towns.m11, said, denied };
}
type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p, sec?: number) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, sec ?? it.hold + 0.4); for (let i = 0; i < 60 && p.ride; i++) run(o, 0.5); };
const goal = (o: R, p = o.p) => { const g = chapter2Goal(S.hub, { flags: o.f, world: o.w, tapes: [], aired: true, x: p.s.x, z: p.s.z } as any)!; return { ...g, id: g.id.replace('hub_', '') }; };
const talk = (o: R, id: string, picks: string[], p = o.p) => {
  const it = INTERACT.find(i => i.id === id)!; put(p, it.x, it.z); o.r.mission.startUse(p, id); assert.ok(o.r.mission.dlg, `не говорит: ${id} ${o.denied.at(-1)}`);
  for (const t of picks) { const d = o.r.mission.dlg, l = DIALOGS[d.npc][d.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${d.node}: ${t}`); const was = d.node; o.r.mission.choose(p, i); assert.notEqual(o.r.mission.dlg?.node, was, `вариант закрыт: ${t}`); }
  if (DIALOGS[o.r.mission.dlg.npc][o.r.mission.dlg.node].end) o.r.mission.endDialog(); else o.r.mission.dropDialog(); run(o, 0.2);
};
const npcId = (npc: string) => INTERACT.find(i => i.npc === npc && !i.id.startsWith('m11_'))!.id;
/** Сохранить и загрузить: тот же мир в новой комнате */
const reload = (o: R): R => { const n = room(o.ps.map(p => p.name)); for (const k of Object.keys(n.f)) delete n.f[k]; Object.assign(n.f, JSON.parse(JSON.stringify(o.f))); n.r.legends.setMany(JSON.parse(JSON.stringify(o.w))); n.ps.forEach((p, i) => { p.inv = { ...o.ps[i].inv }; p.s = { ...o.ps[i].s }; }); run(n, 0.6); return n; };

const toCase = (o: R) => {
  run(o, 1); assert.ok(o.f.m11_call); assert.equal(goal(o).id, 'm11_case'); const [bx, bz] = EXPO_KPP.booth; assert.ok(Math.hypot(goal(o).at[0][0] - bx, goal(o).at[0][1] - bz) < 4, 'цель — КПП «Серпантин»');
  // сержант находит нас в гостевом списке, едем наверх на машине всем отрядом
  talk(o, 'talk_expo_sgt', ['гостевом списке']); for (const p of o.ps) assert.equal(p.inv.expo_guest_pass, 1, 'пропуск каждому');
  const c = o.r.garage.cars[0]; c.s = { ...c.s, x: EXPO_KPP.x - 5, z: 350, yaw: -Math.PI / 2, vx: 0, vz: 0 }; o.ps.forEach((p, i) => { c.seats[i] = p.id; }); run(o, EXPO_TRANSIT + 0.5);
  for (const p of o.ps) { assert.equal(levelAt(p.s.x), 4, 'наверху'); o.r.garage.leave(p.id); }
  const tin = INTERACT.find(i => i.id === 'zp_turn_in')!; assert.ok(Math.hypot(goal(o).at[0][0] - tin.x, goal(o).at[0][1] - tin.z) < 1, 'цель — турникет Арки');
  o.r.worldTime = 2 * 60; for (const p of o.ps) use(o, 'zp_turn_in', p); assert.ok(o.p.s.z < 226, 'пускают и ночью'); run(o, 1); assert.ok(o.f.m11_met);
  for (const p of o.ps) use(o, 'zavtra_p_casino', p); assert.equal(hallAt(o.p.s.x)!.id, 'cosmos'); use(o, 'm11_case'); assert.ok(o.f.m11_case); assert.equal(goal(o).id, 'm11_price');
};
const keyBy: Record<string, (o: R) => void> = {
  won: o => { o.r.legends.set('card_champion', true); run(o, 0.6); talk(o, npcId('zh_scarlett'), ['Витрина', 'уже выиграли']); },
  talked: o => { talk(o, npcId('zh_veta'), ['экспонат']); assert.ok(o.f.m11_hint); talk(o, npcId('zh_scarlett'), ['Витрина', 'шваброй']); },
  paid: o => { o.p.inv.zavtra_chip = 150; talk(o, npcId('zh_scarlett'), ['Витрина', 'Отдать']); assert.equal(o.w.m11_paid, 150); assert.ok(!o.f.m11_key); o.p.inv.zavtra_chip = 300; talk(o, npcId('zh_scarlett'), ['Витрина', 'Отдать']); assert.equal(o.w.m11_paid, M11_PRICE); assert.equal(o.p.inv.zavtra_chip, 50); },
  robbed: o => { use(o, 'm11_safe'); assert.ok(!o.f.m11_key, 'без навыка сейф не открыть'); o.m11.complete(o.p, 'm11_safe'); assert.ok(o.r.enemies.some((e: any) => e.tag === 'm11_guard')); assert.ok(o.r.legends.zavtra.recOf(o.p.id, 'cosmos').bannedUntilDay >= o.r.worldDay + 3); o.r.enemies = []; },
};
const toSun = (o: R) => { const lift = M11_AT.lift; for (const p of o.ps) use(o, 'zh_out_cosmos', p); assert.equal(goal(o).id, 'm11_lift'); for (const p of o.ps) use(o, 'zavtra_p_spire', p); assert.deepEqual(goal(o).at[0], lift); for (const p of o.ps) use(o, 'zh_up_sun', p); assert.equal(hallAt(o.p.s.x)!.id, 'sun'); assert.equal(goal(o).id, 'm11_take'); };
const opened = (o: R) => {
  if (o.ps.length > 1) { const b = o.ps[1]; use(o, 'm11_lever', b); assert.ok(o.m11.rackOpen, 'напарник держит'); }
  else { use(o, 'm11_rack'); assert.ok(!o.r.mission.dlg, 'под стеклом'); use(o, 'm11_chair'); assert.ok(o.f.m11_wedge); }
};
const out = (o: R) => { assert.equal(o.p.inv.flow_regulator, 1); assert.equal(goal(o).id, 'm11_out'); for (const p of o.ps) { use(o, 'zh_out_sun', p); use(o, 'zh_out_spire', p); p.hp = p.maxHp = 9999; } assert.ok(goal(o).at.length, 'точка у Арки'); for (const p of o.ps) use(o, 'zp_turn_out', p); run(o, 1); assert.ok(o.f.m11_bye); assert.equal(goal(o).id, 'free'); run(o, 40); assert.ok(o.said.some(s => /Вера: .*Катализатор/.test(s))); };

for (const how of ['won', 'talked', 'paid', 'robbed']) test(`Скарлетт: ${how}; загрузка на каждом шаге, темнота, роботы`, () => {
  let o = room(); run(o, 1); o = reload(o); toCase(o); o = reload(o); assert.equal(goal(o).id, 'm11_price'); keyBy[how](o); assert.ok(o.f.m11_key); assert.equal(o.w.m11_scarlett, how);
  o = reload(o); put(o.p, HALLS.cosmos.cx, 10); toSun(o); o = reload(o); opened(o); o = reload(o); talk(o, 'm11_rack', ['Вынуть сразу']); assert.equal(o.w.m11_sun, 'dark'); run(o, 1);
  assert.ok(o.r.enemies.some((e: any) => e.tag === 'm11_bot')); o = reload(o); assert.ok(o.r.enemies.some((e: any) => e.tag === 'm11_bot'), 'роботы есть и после загрузки'); out(o); assert.ok(!o.r.enemies.some((e: any) => e.tag === 'm11_bot' && e.state !== ES.Dead));
});
test('вдвоём: напарник держит рычаг, переходник Ладыги, город со светом', () => {
  const o = room(['A', 'B']), b = o.ps[1]; toCase(o); keyBy.won(o); for (const p of o.ps) { use(o, 'zh_out_cosmos', p); }
  o.p.inv.steel = 4; b.inv.steel = 2; o.p.inv.elec = 1; use(o, 'zavtra_p_slots'); talk(o, npcId('zh_ladyga'), ['Чем заменить', 'Вот детали']); assert.ok(!o.f.m11_adapter, 'не хватает'); assert.equal(o.p.inv.steel, 4, 'и ничего не взяли');
  o.p.inv.elec = 2; b.inv.servo = 2; talk(o, npcId('zh_ladyga'), ['Чем заменить', 'Вот детали']); assert.ok(o.f.m11_adapter); assert.ok(!b.inv.steel && !b.inv.servo);
  use(o, 'zh_out_slots'); for (const p of o.ps) put(p, HALLS.cosmos.cx, 10); toSun(o); opened(o);
  put(b, HALLS.sun.cx, 5); run(o, 0.3); assert.ok(!o.m11.rackOpen, 'отпустил — закрылось'); opened(o); talk(o, 'm11_rack', ['переходник']); assert.equal(o.w.m11_sun, 'swapped'); out(o);
});
test('санитарный день: через разговор о 9:47, прямо в машинном зале; уровень красноречия считают там, где стоят', () => {
  const o = room(); toCase(o); keyBy.talked(o); toSun(o); const secret = Object.entries(DIALOGS.zh_director).find(([, n]) => n.mark === 'm11_947'); assert.ok(secret);
  talk(o, 'm11_dir', ['Регулятор']); o.r.mission.startUse(o.p, 'm11_dir'); const it = INTERACT.find(i => i.id === 'm11_dir')!; put(o.p, it.x, it.z); o.r.mission.startUse(o.p, 'm11_dir');
  const i = DIALOGS.zh_director.start.options!.findIndex(q => q.ok === 'reg'); o.r.mission.choose(o.p, i); assert.equal(o.r.mission.checks()[0].who, 'A', 'проверку видно'); o.r.mission.dropDialog();
  o.f.m11_947 = true; talk(o, 'm11_dir', ['Регулятор', 'Сдержите']); assert.ok(o.f.m11_rest_ok); opened(o); talk(o, 'm11_rack', ['погасит рекламу']); assert.equal(o.w.m11_sun, 'rest'); out(o);
});
test('провалить нельзя: погибший в городе встаёт у Арки; без ключа лифт не едет; после дела вход без билета', () => {
  const o = room(); toCase(o); use(o, 'zh_up_sun'); assert.notEqual(hallAt(o.p.s.x)?.id, 'sun');
  put(o.p, HALLS.cosmos.cx, 10); o.p.state = PS.Dead; o.r.respawn(o.p); assert.ok(Math.hypot(o.p.s.x - pw(0, 0)[0], o.p.s.z - (PLATEAU.wall.z1 - 14)) < 5, `${o.p.s.x},${o.p.s.z}`); assert.equal(levelAt(o.p.s.x), 4); assert.ok(o.f.m11_case);
  Object.assign(o.f, { m11_key: true, m11_regulator: true, m11_bye: true }); delete o.p.inv.zavtra_ticket; o.r.worldTime = 12 * 60; use(o, 'zp_turn_in'); assert.ok(o.p.s.z < PLATEAU.wall.z1 - 4);
});
test('точки свободны, разговоры без тупиков, все условия кем-то ставятся', () => {
  for (const i of M11_INTERACT) assert.ok(!WORLD.boxes.some(b => Math.abs(i.x - b.x) < b.w / 2 + 0.3 && Math.abs(i.z - b.z) < b.d / 2 + 0.3), `в мебели: ${i.id}`);
  for (const id of ['m11_rack', 'zh_director', 'zh_scarlett', 'zh_veta', 'zh_ladyga']) for (const [k, n] of Object.entries(DIALOGS[id])) { assert.ok(n.end || n.options?.length, `${id}.${k}`); for (const q of n.options ?? []) { assert.ok(DIALOGS[id][q.ok], `${id}.${k}→${q.ok}`); if (q.fail) assert.ok(DIALOGS[id][q.fail]); } if (n.options?.length) assert.ok(n.options.some(q => !q.needFlag && !q.check && (!q.hideFlag || k !== 'start')) || k === 'start', `${id}.${k}: выхода нет`); }
});
