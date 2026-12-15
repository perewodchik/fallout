// Прокачка на сервере: очки навыков и перки с браслета, сохранение у хоста, действие перков, бонусы к опыту.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, skillValue, derived, xpTotal, PS, REVIVE_TIME, ENEMIES } from '@db/shared';

function room(dir: string | null, profile = DEFAULT_PROFILE) {
  WorldRoom.saveDir = dir; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = 0;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const sent: any[] = [];
  const join = (sid: string, heroId = '', prof = profile) => { const c = { sessionId: sid, send: (t: string, m: any) => sent.push([sid, t, m]) }; r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: prof, heroId }); return c; };
  return { r, join, sent };
}
const lastInv = (sent: any[], sid: string) => [...sent].reverse().find(([s, t]) => s === sid && t === 'inv')?.[2];

test('прокачка: уровень даёт очки навыков, браслет вкладывает их, сервер проверяет', () => {
  const { r, join, sent } = room(null); join('A');
  const p = r.players.get('A');
  r.progress('A', { k: 'skill', skill: 'Наука', n: 5 });
  assert.equal(r.fx.at(-1).k, 'deny', 'на 1-м уровне очков нет');
  r.giveXp(xpTotal(3), 'тест'); assert.equal(p.level, 3);
  assert.equal(lastInv(sent, 'A').prog.skillPts, 30, 'два уровня × (10 + ИНТ 5)');
  const before = skillValue(p.profile, 'Наука');
  r.progress('A', { k: 'skill', skill: 'Наука', n: 12 });
  assert.equal(skillValue(p.profile, 'Наука'), before + 12, 'навык вырос и на сервере');
  assert.equal(lastInv(sent, 'A').prog.skillPts, 18);
  r.progress('A', { k: 'skill', skill: 'Медицина', n: 18 });
  assert.equal(p.medSkill, skillValue(p.profile, 'Медицина'), 'кэш навыка лечения обновлён');
  r.progress('A', { k: 'skill', skill: 'Наука', n: 1 }); assert.equal(r.fx.at(-1).k, 'deny');
  r.progress('A', { k: 'взлом' }); r.progress('A', null); r.progress('A', { k: 'perk', id: '__proto__' });   // мусор не роняет
});

test('прокачка: перки берутся раз в 2 уровня, «Живучий» сразу прибавляет здоровье', () => {
  const { r, join } = room(null); join('A');
  const p = r.players.get('A');
  r.progress('A', { k: 'perk', id: 'cover' }); assert.equal(p.prog.perks.length, 0, '1-й уровень — перка нет');
  r.giveXp(xpTotal(4), 'тест');
  r.progress('A', { k: 'perk', id: 'cover' }); r.progress('A', { k: 'perk', id: 'tough' }); r.progress('A', { k: 'perk', id: 'lucky' });
  assert.deepEqual(p.prog.perks, ['cover', 'tough'], 'третий — только на 6-м');
  assert.equal(p.baseMaxHp, derived(DEFAULT_PROFILE).hp + 30); assert.equal(p.hp, p.maxHp);
  assert.equal(r.fx.filter((f: any) => f.k === 'perk').length, 2);
});

test('прокачка: очки и перки переживают перезапуск сервера', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-prog-'));
  const a = room(dir), ca = a.join('A', 'hero-prog-0001');
  a.r.giveXp(xpTotal(4), 'тест');
  a.r.progress('A', { k: 'skill', skill: 'Ремонт', n: 20 }); a.r.progress('A', { k: 'perk', id: 'tough' });
  a.r.onLeave(ca); a.r.onDispose();
  const b = room(dir); b.join('A2', 'hero-prog-0001');
  const q = b.r.players.get('A2');
  assert.deepEqual(q.prog.up, { 'Ремонт': 20 }); assert.deepEqual(q.prog.perks, ['tough']);
  assert.equal(q.hp, derived(DEFAULT_PROFILE).hp + 30, 'вход с полным здоровьем, «Живучий» учтён');
  WorldRoom.saveDir = null;
});

test('перки в деле: «Санитар» поднимает вдвое быстрее, «Везунчик» спасает от смерти раз в 10 минут', () => {
  const { r, join } = room(null); join('A'); join('B');
  const a = r.players.get('A'), b = r.players.get('B');
  a.prog = { up: { 'Медицина': 40 }, perks: ['medic'], stat: {} }; a.level = 2; r.refreshProfile(a);
  b.s = { ...a.s, x: a.s.x + 0.5 }; b.hp = 0; b.state = PS.Down; b.timer = 30;
  a.reviveHeld = 1;
  for (let t = 0; t < REVIVE_TIME / 2 + 0.1; t += 1 / 30) r.updateRevives();
  assert.equal(b.state, PS.Ok, 'встал за 2 с'); assert.equal(b.hp, Math.round(b.maxHp * 0.5));
  // Везунчик
  b.prog = { up: {}, perks: ['lucky'], stat: {} }; b.base = { ...b.base, stats: { ...b.base.stats, 'УДЧ': 9 } }; r.refreshProfile(b);
  r.hurt(b, 9999, -1); assert.equal(b.state, PS.Ok); assert.equal(b.hp, 1);
  r.hurt(b, 9999, -1); assert.equal(b.state, PS.Down, 'второй раз сразу — уже нет');
});

test('бонусы к опыту: предыстория «Отличник» +5%', () => {
  const { r, join } = room(null); join('A'); join('B', '', { ...DEFAULT_PROFILE, bg: 2 });
  r.giveXp(1000, 'тест');
  assert.equal(r.players.get('A').xp, 1000); assert.equal(r.players.get('B').xp, 1050);
});

test('«Прикрою!»: +25% по врагу, который бьёт напарника', () => {
  const { r, join } = room(null); join('A'); join('B');
  const a = r.players.get('A');
  a.prog = { up: {}, perks: ['cover'], stat: {} }; a.level = 2; r.refreshProfile(a);
  const e1 = r.spawnAt(ENEMIES.raider, 50, 50), e2 = r.spawnAt(ENEMIES.raider, 60, 60);
  e1.state = e2.state = 1; e1.target = 'B'; e2.target = 'A';
  r.damageEnemy(a, e1, 10, 'торс', false); r.damageEnemy(a, e2, 10, 'торс', false);
  assert.equal(e1.maxHp - e1.hp, 12.5); assert.equal(e2.maxHp - e2.hp, 10);
});
