// Враг за забором: по прямой не пройти — обходит, а не топчется. Раньше 2 боя из 40 в поле не кончались: рейдер и отряд стояли в трёх метрах по разные стороны одного щита
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, ENEMIES, floorAt } from '@db/shared';
WorldRoom.saveDir = null;
test('рейдер, упёршийся в преграду, находит обход: рукопашник добирается до цели, стрелок — до прямой видимости', () => {
  for (const kind of ['raider', 'raider_rifle']) {
    const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; WorldRoom.noEnemies = true; WorldRoom.arena = true; r.onCreate();
    r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
    const p = r.players.get('A'); p.s = { ...p.s, x: 634.1, z: 657.64, vx: 0, vz: 0, y: floorAt(634.1, 657.64) }; p.hp = p.maxHp = 1e6;
    const e = r.spawnAt(ENEMIES[kind], 631.74, 655.28); e.tag = 'wild:test'; assert.ok(!r.los(e.x, e.z, p.s.x, p.s.z), 'между ними преграда');
    let ok = false; for (let i = 0; i < 20 * 30 && !ok; i++) { if (i % 60 === 0) { e.hp = e.maxHp; r.damageEnemy(p, e, 1, 'торс', false); } r.tick++; r.updateEnemies(); r.fx = []; ok = p.hp < p.maxHp; } assert.ok(ok, `${kind} так и стоит: ${e.x.toFixed(1)}, ${e.z.toFixed(1)}`);
  }
});
