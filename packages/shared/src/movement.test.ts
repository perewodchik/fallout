import { test } from 'node:test';
import assert from 'node:assert/strict';
import { step, spawnState, type Input } from './movement.ts';
const inp = (o: Partial<Input> = {}): Input => ({ seq: 0, mx: 0, mz: 0, yaw: 0, jump: false, sprint: false, crouch: false, ...o });

test('детерминизм: одинаковые вводы дают одинаковый результат', () => {
  let a = spawnState(0), b = spawnState(0);
  for (let i = 0; i < 120; i++) { const x = inp({ seq: i, mz: -1, mx: Math.sin(i), yaw: i * 0.01 }); a = step(a, x, 1 / 60); b = step(b, x, 1 / 60); }
  assert.deepEqual(a, b);
});
test('вперёд при yaw=0 — это −z, скорость ходьбы ~3.4 м/с', () => {
  let s = spawnState(0); s.yaw = 0; const z0 = s.z;
  for (let i = 0; i < 60; i++) s = step(s, inp({ mz: -1 }), 1 / 60);
  assert.ok(s.z < z0 - 2.5 && s.z > z0 - 3.5, `z=${s.z}`);
});
test('стену не пройти', () => {
  let s = { ...spawnState(0), x: -6, z: 9 };
  for (let i = 0; i < 300; i++) s = step(s, inp({ mz: 1 }), 1 / 60);   // назад к южной стене атриума z=11 (x=−6 — глухой участок, не проход)
  assert.ok(s.z < 11 - 0.25 + 1e-6, `z=${s.z}`);
});
test('прыжок поднимает и возвращает на пол', () => {
  let s = spawnState(0), maxY = 0;
  s = step(s, inp({ jump: true }), 1 / 60);
  for (let i = 0; i < 120; i++) { s = step(s, inp(), 1 / 60); maxY = Math.max(maxY, s.y); }
  assert.ok(maxY > 0.6 && s.y === 0 && s.ground);
});
