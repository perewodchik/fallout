import test from 'node:test';
import assert from 'node:assert/strict';
import { clockLabel, clockPhase, isBetween, minutesUntil, parseHHMM, wrapTime, clockRateFor, START_WORLD_TIME } from './clock.ts';

test('часы долины: метки времени, переход через полночь, фазы и ожидание', () => {
  assert.equal(clockLabel(START_WORLD_TIME), '08:00');
  assert.equal(clockLabel(0), '00:00');
  assert.equal(clockLabel(12 * 60 + 5), '12:05');
  assert.equal(clockLabel(1440 + 90), '01:30');
  assert.equal(wrapTime(-30), 1410);
  assert.equal(parseHHMM('09:47'), 587);

  assert.equal(clockPhase(3 * 60), 'ночь');
  assert.equal(clockPhase(8 * 60), 'утро');
  assert.equal(clockPhase(12 * 60), 'день');
  assert.equal(clockPhase(19 * 60), 'вечер');
  assert.equal(clockPhase(23 * 60), 'ночь');

  // обычный интервал и переход через полночь
  assert.equal(isBetween(10 * 60, '08:00', '17:00'), true);
  assert.equal(isBetween(17 * 60, '08:00', '17:00'), false);
  assert.equal(isBetween(23 * 60, '20:00', '06:00'), true);
  assert.equal(isBetween(2 * 60, '20:00', '06:00'), true);
  assert.equal(isBetween(10 * 60, '20:00', '06:00'), false);

  // ожидание до целевого часа
  assert.equal(minutesUntil(22 * 60, '06:00'), 8 * 60);
  assert.equal(minutesUntil(8 * 60, '12:00'), 4 * 60);
  assert.equal(minutesUntil(6 * 60, '06:00'), 24 * 60);

  // по умолчанию 24 реальные минуты = 1 игровой час в минуту (1 игровая мин / с)
  assert.equal(clockRateFor(24), 1);
});
