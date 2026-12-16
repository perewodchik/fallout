// Глава «Голос Пустоши» у вышки «Волна»: от окна студии до кассеты Веры № 4, потом её ответ после эфира; цель на каждом шаге своя.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, ES, WORLD, INTERACT, DIALOGS, VOLNA, VOLNA_INTERACT, VOLNA_DIALOGS, VOLNA_DOOR, chapter2Goal, regionAt } from '@db/shared';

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
const goal = (r: any, p: any, aired = false) => chapter2Goal(S.hub, { flags: r.mission.flags, tapes: [], aired, x: p.s.x, z: p.s.z })!.id;

test('глава проходится от окна до кассеты; дверь закрыта, пока вышку не отбили', () => {
  const { r, join } = room(), p = join('A'), f = r.mission.flags; run(r, 0.2);
  assert.equal(goal(r, p), 'hub_tower'); put(p, 355, 268); run(r, 0.2); assert.equal(goal(r, p), 'hub_window');
  assert.ok(WORLD.boxes.includes(VOLNA_DOOR), 'студия завалена');
  talk(r, p, 'leonya', 'start', ['Чем помочь', 'Отобьёмся']); assert.equal(goal(r, p), 'hub_fuel');
  use(r, p, 'volna_gen'); assert.ok(!f.volna_power, 'без солярки генератор не запустить');
  use(r, p, 'volna_fuel'); assert.equal(goal(r, p), 'hub_gen'); use(r, p, 'volna_gen'); assert.ok(f.volna_power); assert.equal(goal(r, p), 'hub_hold');
  let seen = 0;
  for (let i = 0; i < 70 && !f.volna_open; i++) { run(r, 1); p.hp = p.maxHp; p.state = 0; for (const e of r.enemies) if (e.tag === 'volna_wave' && e.state !== ES.Dead) { seen++; e.hp = 0; e.state = ES.Dead; } }
  assert.ok(seen >= 6, `три волны: ${seen}`); assert.ok(f.volna_open); assert.ok(!WORLD.boxes.includes(VOLNA_DOOR)); assert.equal(goal(r, p), 'hub_lamp');
  talk(r, p, 'leonya', 'lamp', ['Давайте лампу']); assert.equal(goal(r, p), 'hub_mast');
  put(p, 348.6, 270); r.mission.startUse(p, 'volna_ladder'); assert.ok(p.ride, 'лезет'); run(r, 16); assert.ok(!p.ride && !f.volna_air, 'сама собой лампа не меняется'); run(r, 1); assert.ok(p.s.y > 29, `стоит на площадке: ${p.s.y}`);
  r.mission.startUse(p, 'volna_fuel'); assert.ok(!p.use); r.mission.startUse(p, 'volna_bulb'); run(r, 8); assert.ok(f.volna_air); r.mission.startUse(p, 'volna_down'); run(r, 14); assert.ok(!p.ride && p.s.y < 2, 'спустился сам'); assert.equal(goal(r, p), 'hub_rec');
  talk(r, p, 'vera_tape', 'start', ['дальше', 'дальше', 'дальше', 'дальше']); assert.ok(f.volna_tape && p.inv.tape4 && p.inv.vinyl_twist); assert.equal(goal(r, p), 'hub_tapes');
});
test('после эфира Вера отвечает; у разговоров нет тупиков; точки достижимы', () => {
  const { r, join } = room(), p = join('A'), f = r.mission.flags; Object.assign(f, { volnaSeen: true, volna_asked: true, volna_can: true, volna_power: true, volna_open: true, volna_lamp: true, volna_air: true, volna_tape: true });
  run(r, 1.2); assert.ok(!f.volna_answer); r.legends.set('l10_ending', 'own_voice'); run(r, 1.2); assert.ok(f.volna_answer); assert.equal(goal(r, p, true), 'hub_reply');
  talk(r, p, 'leonya', 'answer', []); talk(r, p, 'vera_live', 'start', ['Мы из', 'Где', 'Что нам', 'Мы придём'].map((t, i) => i === 1 ? 'Вера, где вы' : t)); assert.ok(f.volna_reply); assert.equal(goal(r, p, true), 'hub_free');
  for (const [n, tree] of Object.entries(VOLNA_DIALOGS)) for (const [k, d] of Object.entries(tree)) { assert.ok(d.end || d.options?.length, `${n}.${k} — тупик`); for (const o of d.options ?? []) assert.ok(tree[o.ok!], `${n}.${k} → ${o.ok}`); }
  assert.equal(regionAt(...VOLNA.studio)?.id, 'volna_studio');
  for (const i of VOLNA_INTERACT) assert.ok([...Array(16)].some((_, k) => [0.1, 0.6, 1.1].some(q => { const x = i.x + Math.sin(k / 2.55) * q, z = i.z + Math.cos(k / 2.55) * q; return q < i.r && !WORLD.boxes.some(b => !b.slab && (b.y ?? 0) < (i.y ?? 0) + 1.8 && b.h > (i.y ?? 0) + 0.1 && Math.abs(x - b.x) < b.w / 2 + 0.3 && Math.abs(z - b.z) < b.d / 2 + 0.3); })), `не подойти: ${i.id}`);
});
