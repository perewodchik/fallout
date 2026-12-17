// Глава «Голос Пустоши» у вышки «Волна»: от окна студии до кассеты Веры № 4, потом её ответ после эфира; цель на каждом шаге своя.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, ES, WORLD, INTERACT, DIALOGS, VOLNA, VOLNA_INTERACT, VOLNA_DIALOGS, VOLNA_DOOR, VOLNA_GATE, VOLNA_PEN, RED_BARRELS, volnaCrowd, inVolnaPen, chapter2Goal, regionAt } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const join = (id: string) => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); };
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); r.mission.startUse(p, id); run(r, it.hold + (it.stand ? 2.8 : 0.2)); };
const talk = (r: any, p: any, npc: string, start: string, picks: string[]) => {
  const at = npc === 'leonya' ? [352.1, 266.8] : [358, 262]; put(p, at[0], at[1]);
  const it = INTERACT.find(i => i.npc === npc)!; r.mission.startUse(p, it.id); assert.equal(r.mission.dlg?.node, start, `${npc}: ${start}`);
  for (const t of picks) { const i = DIALOGS[npc][r.mission.dlg.node].options!.findIndex(o => o.text.includes(t)); assert.ok(i >= 0, t); r.mission.choose(p, i); } run(r, 5.5); r.mission.dlg = null;
};
const goal = (r: any, p: any, aired = false) => chapter2Goal(S.hub, { flags: r.mission.flags, world: r.legends.flags, tapes: [], aired, x: p.s.x, z: p.s.z })!.id;

const crowd = (r: any) => volnaCrowd(r.legends.flags), loose = (r: any) => r.enemies.filter((e: any) => e.tag === 'volna_crowd' && e.state !== ES.Dead);
/** Ток дан, толпа вышла */
const powered = (names = ['A']) => {
  const { r, join } = room(), ps = names.map(join), f = r.mission.flags; run(r, 0.2); for (const p of ps) put(p, 337, 268);
  Object.assign(f, { volnaSeen: true, volna_asked: true, volna_can: true }); use(r, ps[0], 'volna_gen'); run(r, 1.2); return { r, ps, p: ps[0], f, join };
};
const swap = (r: any, p: any, id: string) => { use(r, p, id); put(p, 337, 268); };
/** Увести всех на площадку и закрыть */
const lead = (r: any, p: any) => {
  run(r, 25); swap(r, p, 'volna_spk_mast'); run(r, 22); swap(r, p, 'volna_spk_pen');
  for (let i = 0; i < 70 && loose(r).some((e: any) => !inVolnaPen(e.x, e.z)); i++) run(r, 1);
  swap(r, p, 'volna_gate');
};
test('гулей уводят музыкой: динамик за динамиком, ворота, никто не ранен', () => {
  for (const names of [['A'], ['A', 'B']]) {
    const { r, p, f } = powered(names), n = crowd(r).total; assert.ok(n >= 7 && loose(r).length === n, `толпа: ${n}`);
    const hp = p.hp; lead(r, p); run(r, 1.2);
    assert.equal(crowd(r).penned, n, 'все на площадке'); assert.ok(f.volna_open && f.volna_twist, 'дверь открыта, танец выучен'); assert.equal(p.hp, hp, 'никого не тронули');
    assert.ok(WORLD.boxes.includes(VOLNA_GATE)); run(r, 10); assert.equal(r.enemies.filter((e: any) => e.tag === 'volna_fans' && inVolnaPen(e.x, e.z)).length, n, 'публика остаётся внутри');
    swap(r, p, 'volna_gate'); assert.ok(!WORLD.boxes.includes(VOLNA_GATE), 'ворота можно открыть снова'); run(r, 5); assert.equal(r.enemies.filter((e: any) => e.tag === 'volna_fans' && inVolnaPen(e.x, e.z)).length, n, 'и они не разбегаются');
  }
});
test('от студии до площадки музыку не слышно: нужен средний динамик', () => {
  const { r, p } = powered(); run(r, 25); swap(r, p, 'volna_spk_pen'); run(r, 20); assert.ok(loose(r).every((e: any) => !inVolnaPen(e.x, e.z)));
});
test('можно перестрелять или подорвать бочкой: вышка тоже свободна, но танца не будет', () => {
  const { r, p, f } = powered(); run(r, 25); const n = crowd(r).left;
  for (const e of loose(r)) { e.x = 345.4 + (e.id % 3) * 0.6; e.z = 280.6; } r.barrels.light(RED_BARRELS.find(b => b.x === 345.4)!.id, p.id); run(r, 1.2); assert.ok(crowd(r).left < n, 'бочка достаёт толпу');
  for (const e of loose(r)) r.damageEnemy(p, e, 999, 'торс', false); run(r, 1.5); assert.ok(f.volna_open && !f.volna_twist); assert.ok(crowd(r).killed >= n - 1);
});
test('загрузка посреди увода: толпа ровно та, что осталась; старая оборона сразу начинается с толпы', () => {
  const { r, p, f } = powered(); run(r, 2); const n = crowd(r).total; for (const e of loose(r).slice(0, 2)) r.damageEnemy(p, e, 999, 'торс', false);
  r.legends.set('volna_penned', 3); for (const e of loose(r).slice(0, 3)) e.tag = 'volna_fans'; r.enemies = []; run(r, 2.2);   // так выглядит мир после загрузки
  assert.equal(loose(r).length, n - 5); assert.equal(r.enemies.filter((e: any) => e.tag === 'volna_fans').length, 3); assert.ok(!f.volna_open);
  r.enemies = []; r.legends.flags = {}; run(r, 2.2); assert.equal(loose(r).length, crowd(r).total); assert.ok(crowd(r).total > 0);
});
test('застрявший гуль сам возвращается к динамику', () => {
  const { r } = powered(); run(r, 2); const e = loose(r)[0]; r.enemies = [e]; r.moveEnemy = () => {}; e.x = 352; e.z = 262; run(r, 22); assert.ok(Math.hypot(e.x - 361.5, e.z - 270.5) < 6);
});
test('глава проходится от окна до кассеты; дверь закрыта, пока гули под окнами', () => {
  const { r, join } = room(), p = join('A'), f = r.mission.flags; run(r, 0.2);
  assert.equal(goal(r, p), 'hub_tower'); put(p, 355, 268); run(r, 0.2); assert.equal(goal(r, p), 'hub_window');
  assert.ok(WORLD.boxes.includes(VOLNA_DOOR), 'студия завалена');
  talk(r, p, 'leonya', 'start', ['Чем помочь', 'Увести', 'Красиво']); assert.equal(goal(r, p), 'hub_fuel');
  use(r, p, 'volna_gen'); assert.ok(!f.volna_power, 'без солярки генератор не запустить');
  use(r, p, 'volna_fuel'); assert.equal(goal(r, p), 'hub_gen'); use(r, p, 'volna_gen'); assert.ok(f.volna_power); assert.equal(goal(r, p), 'hub_hold');
  talk(r, p, 'leonya', 'lamp', ['Давайте лампу']); assert.ok(f.volna_lamp, 'лампу дают сразу, через окно'); lead(r, p); run(r, 1.2);
  assert.ok(f.volna_open); assert.ok(!WORLD.boxes.includes(VOLNA_DOOR)); assert.equal(goal(r, p), 'hub_mast');
  put(p, 348.6, 270); r.mission.startUse(p, 'volna_ladder'); assert.ok(p.ride, 'лезет'); run(r, 16); assert.ok(!p.ride && !f.volna_air, 'сама собой лампа не меняется'); run(r, 1); assert.ok(p.s.y > 29, `стоит на площадке: ${p.s.y}`);
  r.mission.startUse(p, 'volna_fuel'); assert.ok(!p.use); r.mission.startUse(p, 'volna_bulb'); run(r, 8); assert.ok(f.volna_air); r.mission.startUse(p, 'volna_down'); run(r, 14); assert.ok(!p.ride && p.s.y < 2, 'спустился сам'); assert.equal(goal(r, p), 'hub_rec');
  talk(r, p, 'vera_tape', 'start', ['дальше', 'дальше', 'дальше', 'дальше']); assert.ok(f.volna_tape && p.inv.tape4 && p.inv.vinyl_twist); assert.equal(goal(r, p), 'hub_tapes');
});
test('после эфира Вера отвечает; у разговоров нет тупиков; точки достижимы', () => {
  const { r, join } = room(), p = join('A'), f = r.mission.flags; Object.assign(f, { volnaSeen: true, volna_asked: true, volna_can: true, volna_power: true, volna_open: true, volna_lamp: true, volna_air: true, volna_tape: true });
  run(r, 1.2); assert.ok(!f.volna_answer); r.legends.set('l10_ending', 'own_voice'); run(r, 1.2); assert.ok(f.volna_answer); assert.equal(goal(r, p, true), 'hub_reply');
  talk(r, p, 'leonya', 'answer', []); talk(r, p, 'vera_live', 'start', ['Мы из', 'Где', 'Что нам', 'Мы придём'].map((t, i) => i === 1 ? 'Вера, где вы' : t)); assert.ok(f.volna_reply); assert.equal(goal(r, p, true), 'hub_m11_case', 'дальше — город «Прогресс»');
  for (const [n, tree] of Object.entries(VOLNA_DIALOGS)) for (const [k, d] of Object.entries(tree)) { assert.ok(d.end || d.options?.length, `${n}.${k} — тупик`); for (const o of d.options ?? []) assert.ok(tree[o.ok!], `${n}.${k} → ${o.ok}`); }
  assert.equal(regionAt(...VOLNA.studio)?.id, 'volna_studio');
  for (const i of VOLNA_INTERACT) assert.ok([...Array(16)].some((_, k) => [0.1, 0.6, 1.1].some(q => { const x = i.x + Math.sin(k / 2.55) * q, z = i.z + Math.cos(k / 2.55) * q; return q < i.r && !WORLD.boxes.some(b => !b.slab && (b.y ?? 0) < (i.y ?? 0) + 1.8 && b.h > (i.y ?? 0) + 0.1 && Math.abs(x - b.x) < b.w / 2 + 0.3 && Math.abs(z - b.z) < b.d / 2 + 0.3); })), `не подойти: ${i.id}`);
});
test('Лёня учитывает уже собранные плёнки и не отправляет искать их снова', () => {
  const { r, join } = room(); join('A'); const f = r.mission.flags;
  Object.assign(f, { volnaSeen: true, volna_asked: true, volna_can: true, volna_power: true, volna_open: true, volna_lamp: true, volna_air: true, volna_tape: true });
  assert.equal(r.mission.towns.volna.startNode(), 'tape');
  r.legends.tapes.found = ['voice_01', 'voice_02'];
  assert.equal(r.mission.towns.volna.startNode(), 'tapes_some');
  r.legends.tapes.found = ['voice_01', 'voice_02', 'voice_03', 'voice_04'];
  assert.equal(r.mission.towns.volna.startNode(), 'tapes_ready');
  assert.ok(!VOLNA_DIALOGS.leonya.tapes_ready.options!.some(o => o.ok === 'where'), 'при всех плёнках нет ветки «Где искать плёнки?»');
});
