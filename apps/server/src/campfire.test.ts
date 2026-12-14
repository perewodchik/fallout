// Серверные тесты привала у костра (А4): проверка опасности, общий привал в 15 м, лечение без снятия
// хвоста радиации, жарка и подгорание, набор для костра, сохранение и точка возрождения, «Переждать».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, ENEMIES, ES, S, CAMPFIRES } from '@db/shared';

function mkRoom(saveDir: string | null = null) {
  WorldRoom.saveDir = saveDir; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (sid: string, heroId = '') => { const c = { sessionId: sid, send: () => {} }; r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId }); return r.players.get(sid); };
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < Math.ceil(sec * 30); i++) r.update(); };

test('привал: нельзя сесть с врагом в погоне рядом; общий привал начинается, когда сели все в 15 м', () => {
  const { r, join } = mkRoom();
  const a = join('A'), b = join('B');
  const fire = CAMPFIRES[0];
  a.s = { ...a.s, x: fire.x + 2, z: fire.z };
  b.s = { ...b.s, x: fire.x + 5, z: fire.z };

  // враг в погоне в 10 м — сесть нельзя
  const g = r.spawnAt(ENEMIES.ghoul, fire.x + 10, fire.z);
  g.state = ES.Chase;
  r.camp.on(a, { do: 'sit', id: fire.id });
  assert.equal(r.camp.fires.get(fire.id).seated.length, 0, 'при враге рядом сесть нельзя');

  // убираем врага: садится только A, но B рядом (5 м) — привал ещё не начался
  r.enemies = [];
  r.camp.on(a, { do: 'sit', id: fire.id });
  run(r, 0.5);
  assert.equal(r.camp.fires.get(fire.id).phase, 'idle', 'ждём второго в 15 м');

  // садится B — привал начался, ХП растёт, но не выше урезанного радиацией максимума
  a.hp = 40; r.setRads(a, 200);   // -10% макс. ХП
  b.s = { ...b.s, x: fire.x - 2, z: fire.z };
  r.camp.on(b, { do: 'sit', id: fire.id });
  run(r, 5);
  assert.equal(r.camp.fires.get(fire.id).phase, 'rest');
  assert.ok(a.hp > 45, `ХП должно расти на привале (${a.hp})`);
  run(r, 40);
  assert.equal(a.hp, a.maxHp, 'лечение упирается в потолок с учётом хвоста радиации');
  assert.ok(r.camp.fires.get(fire.id).question, 'через 15 с появляется вопрос у костра');
  run(r, 25);
  assert.equal(r.camp.isRested('A'), true, 'через 60 с даётся «Отдохнувший»');
});

test('привал: жарка еды (20 с готово, 60 с подгорает), набор для костра, сохранение и возрождение', () => {
  const dir = mkdtempSync(joinPath(tmpdir(), 'db-camp-'));
  const { r, join } = mkRoom(dir);
  const a = join('A', 'hero-camp-1111');
  const fire = CAMPFIRES[0];
  a.s = { ...a.s, x: fire.x + 1.5, z: fire.z };
  a.inv.crabmeat = 2; a.inv.camp_kit = 1;

  // сели соло — сразу привал, сохранение и точка возрождения
  r.camp.on(a, { do: 'sit', id: fire.id });
  run(r, 0.2);
  assert.equal(r.camp.respawnAt, fire.id);
  assert.ok(existsSync(joinPath(dir, 'world.json')), 'при начале привала мир сохраняется');

  // жарка мяса рака
  r.camp.on(a, { do: 'cook', id: fire.id, item: 'crabmeat' });
  r.camp.on(a, { do: 'cook', id: fire.id, item: 'crabmeat' });
  run(r, 21);
  assert.equal(r.camp.fires.get(fire.id).cooking[0].t >= 20, true);
  r.camp.on(a, { do: 'take', id: fire.id, idx: 0 });
  assert.equal(a.inv.crab_roast, 1, 'сняли жареное мясо рака');
  run(r, 42);
  assert.equal(r.camp.fires.get(fire.id).cooking[0].t >= 60, true, 'второй кусок подгорел');

  // «Переждать до полудня» ускоряет время
  r.setWorldTime(8 * 60);
  r.camp.on(a, { do: 'wait', id: fire.id, to: 'noon' });
  assert.equal(r.clockBoost, 30);
  run(r, 9);   // 9 с × 30 мин/с = 270 мин > 240 мин (с 08:00 до 12:00)
  assert.equal(r.clockBoost, 1, 'ожидание завершилось');

  // свой костёр из набора в пустоши
  a.s = { ...a.s, x: 560, z: 20 };
  r.useItem('A', 'camp_kit');
  assert.equal(a.inv.camp_kit ?? 0, 0);
  assert.ok([...r.camp.fires.values()].some((f: any) => f.kit), 'походный костёр поставлен');
  WorldRoom.saveDir = null;
});
