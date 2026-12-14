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
import { pathStep, regionAt, levelAt, WORLD as W2 } from './world.ts';
test('уровни и путь через проёмы', () => {
  assert.equal(levelAt(0), 1); assert.equal(levelAt(90), 3); assert.equal(levelAt(160), 2);
  assert.equal(regionAt(143, 6)?.id, 'a1'); assert.equal(regionAt(160, 0), undefined, 'коридор — хаб');
  // из комнаты А1 к цели в Б2 — сначала к своему проёму
  const [x, z] = pathStep(141, 7, 161, 6); assert.ok(Math.abs(x - 143) < 0.1 && z > 2, `${x},${z}`);
  // из коридора к цели в медотсеке — к проёму медотсека снаружи
  const [x2, z2] = pathStep(150, 0, 170, 6); assert.ok(Math.abs(x2 - 169) < 0.1 && z2 < 2.25);
  // симуляция: дойти по шагам из А1 в Б2, не застряв
  let s = { ...spawnState(0), x: 141, z: 7 };
  for (let i = 0; i < 1500; i++) {
    const [wx, wz] = pathStep(s.x, s.z, 161, 6); const dx = wx - s.x, dz = wz - s.z, d = Math.hypot(dx, dz);
    if (Math.hypot(s.x - 161, s.z - 6) < 0.5) break;
    s = step(s, inp({ yaw: Math.atan2(-dx, -dz), mz: d > 0.05 ? -1 : 0 }), 1 / 60, W2.boxes);
  }
  assert.ok(Math.hypot(s.x - 161, s.z - 6) < 0.6, `дошёл: ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
});
