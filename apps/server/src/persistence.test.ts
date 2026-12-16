// Сохранения хоста: житель (опыт, инвентарь, обысканное) и мир (стадия миссии) переживают перезапуск сервера.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, S } from '@db/shared';

function room(dir: string) {
  WorldRoom.saveDir = dir; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = 0;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (sid: string, heroId: string) => { const c = { sessionId: sid, send: () => {} }; r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId }); return c; };
  return { r, join };
}

test('житель и мир сохраняются и загружаются после перезапуска', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-saves-'));
  const a = room(dir), ca = a.join('A', 'hero-aaaa-1111');
  const p = a.r.players.get('A');
  a.r.giveXp(500, 'тест'); p.inv.stim = 7; p.looted.add('locker_post1');
  a.r.mission.flags.code = true; a.r.mission.setStage(S.hvat);
  a.r.setWorldTime(15 * 60 + 30, 3);
  a.r.onLeave(ca); a.r.onDispose();
  // «перезапуск»: новая комната с той же папкой
  const b = room(dir); b.join('A2', 'hero-aaaa-1111');
  const q = b.r.players.get('A2');
  assert.equal(q.xp, 500); assert.equal(q.level, 2); assert.equal(q.inv.stim, 8, '7 своих + 1 из комнаты: на стадии Хвата у жителя уже должен быть пистолет'); assert.equal(q.inv.pistol10, 1); assert.ok(q.looted.has('locker_post1'));
  assert.equal(b.r.mission.stage, S.hvat); assert.ok(b.r.mission.flags.code); assert.ok(b.r.enemies.some((e: any) => e.def.id === 'hvat'), 'Хват снова на посту');
  assert.equal(b.r.worldTime, 15 * 60 + 30); assert.equal(b.r.worldDay, 3);
  // тот же житель со второй вкладки — гость (без загрузки и без записи), сейв не перетрётся
  b.join('A3', 'hero-aaaa-1111'); assert.equal(b.r.players.get('A3').heroId, '');
  WorldRoom.saveDir = null;
});

test('кривые файлы и чужие id не роняют сервер', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-saves-'));
  writeFileSync(join(dir, 'world.json'), '{ сломано');
  const a = room(dir); a.join('A', '../../etc/passwd'); a.join('B', 'ok-but-missing');
  assert.equal(a.r.mission.stage, S.alarm); assert.equal(a.r.players.get('A').xp, 0);
  WorldRoom.saveDir = null;
});

test('начать заново: пока кто-то в игре — отказ, потом житель и мир с нуля, прежнее лежит в архиве, чужой житель цел', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-saves-')), a = room(dir), ca = a.join('A', 'hero-aaaa-1111'), cb = a.join('B', 'hero-bbbb-2222'); a.r.disconnect = async () => a.r.onDispose();
  a.r.giveXp(500, 'тест'); a.r.mission.flags.code = true; a.r.mission.setStage(S.hvat);
  assert.match(await WorldRoom.startOver('hero-aaaa-1111', true), /в игре/); a.r.onLeave(cb); a.r.players.get('A').offline = true;
  assert.equal(await WorldRoom.startOver('hero-aaaa-1111', true), ''); a.r.onLeave(ca);
  assert.ok(!existsSync(join(dir, 'world.json')) && !existsSync(join(dir, 'characters', 'hero-aaaa-1111.json')), 'закрытая комната ничего не дописала'); assert.ok(existsSync(join(dir, 'characters', 'hero-bbbb-2222.json')));
  const [old] = readdirSync(join(dir, 'архив')); assert.ok(existsSync(join(dir, 'архив', old, 'world.json')) && existsSync(join(dir, 'архив', old, 'characters', 'hero-aaaa-1111.json')));
  assert.equal(WorldRoom.info('hero-aaaa-1111').level, 0); assert.ok(WorldRoom.info('hero-bbbb-2222').level > 1);
  const b = room(dir); b.join('A2', 'hero-aaaa-1111'); assert.equal(b.r.players.get('A2').xp, 0); assert.equal(b.r.mission.stage, 0); assert.ok(!b.r.mission.flags.code); b.r.onDispose();
  assert.equal(await WorldRoom.startOver('hero-bbbb-2222', false), ''); assert.ok(existsSync(join(dir, 'world.json')), 'гость мир не трогает'); assert.ok(!existsSync(join(dir, 'characters', 'hero-bbbb-2222.json')));
  assert.equal(await WorldRoom.startOver('../../x', false), ''); WorldRoom.saveDir = null;
});
