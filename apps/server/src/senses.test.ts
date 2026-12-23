// Чутьё лагерных врагов: насторожился → бой → поиск → вернулся; через стены весь лагерь не поднимается.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, ENEMIES, SERVER_HZ } from '@db/shared';
WorldRoom.saveDir = null;
function room(at: [number, number][], tag = 'wild:test') {
  const r = new WorldRoom() as any; let t = 1e6; r.now = () => t; const heard: string[] = [];
  r.broadcast = (k: string, m: any) => { if (k === 'fx') for (const f of m.fx) if (f.k === 'shout') heard.push(f.mood); }; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = true; r.onCreate(); r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const p = r.players.get('A'); p.god = true; const es = at.map(([x, z]) => { const e = r.spawnAt(ENEMIES.raider, x, z); e.tag = tag; return e; });
  const put = (x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; p.hp = p.maxHp; };
  return { r, p, es, put, heard, run: (s: number) => { for (let i = 0; i < s * SERVER_HZ; i++) { t += 1000 / SERVER_HZ; r.senses; r.updateEnemies(); for (const f of r.fx) if (f.k === 'shout') heard.push(f.mood); r.fx = []; p.hp = p.maxHp; } } };
}
test('увидел издали: сперва настораживается, через миг — в бой, с возгласами', () => {
  const { es, put, run, heard } = room([[640, 660]]); put(640, 638); run(0.4); assert.equal(es[0].mind.mood, 'wary'); run(1); assert.equal(es[0].mind.mood, 'fight'); assert.deepEqual(heard.slice(0, 1), ['wary']);
});
test('сквозь стену не видит: стоит спокойно, хотя цель в радиусе', () => { const { r, es, put, run } = room([[640, 660]]); r.los = () => false; put(640, 640); run(5); assert.equal(es[0].mind.mood, 'calm'); assert.ok(Math.hypot(es[0].x - 640, es[0].z - 660) < 0.1); });
test('потерял: ищет 15–25 с и возвращается на место', () => {
  const { r, es, put, run, heard } = room([[640, 660]]); put(640, 645); run(2); assert.equal(es[0].mind.mood, 'fight'); r.los = () => false; put(640, 590); run(5); assert.equal(es[0].mind.mood, 'search');
  run(9); assert.equal(es[0].mind.mood, 'search', 'раньше 15 с не бросает'); run(18); assert.equal(es[0].mind.mood, 'calm'); run(40); assert.ok(Math.hypot(es[0].x - 640, es[0].z - 660) < 3, `вернулся: ${es[0].x}, ${es[0].z}`); assert.ok(heard.includes('search') && heard.includes('home'));
});
test('крик поднимает соседа рядом; дальний за стеной идёт проверить, а не в бой', () => {
  const { r, p, es, put, run } = room([[640, 660], [645, 660], [640, 685]]); r.los = (a: number, b: number, c: number, d: number) => Math.hypot(a - c, b - d) < 18; put(640, 612); r.damageEnemy(p, es[0], 5, 'торс', false); run(0.1);
  assert.equal(es[0].mind.mood, 'fight'); assert.equal(es[1].mind.mood, 'fight'); assert.equal(es[2].mind.mood, 'wary');
});
test('шум: идёт к месту выстрела; волны сценария чутья не имеют — идут на цель сразу', () => {
  const { r, es, put, run } = room([[640, 660]]); r.los = () => false; put(640, 590); assert.ok(r.senses.hear(es[0], 640, 648, 30)); run(4); assert.ok(es[0].z < 658, 'пошёл проверить');
  const w = room([[640, 660]], 'raid'); w.r.los = () => false; w.put(640, 640); w.run(1); assert.ok(w.es[0].z < 659.5); assert.equal(w.es[0].mind, undefined);
});
