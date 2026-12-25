import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DWELLERS, INTERACT, dwellerPosAt, moveWalkers } from './index.ts';

test('точка разговора и карманы ходят вместе с жителем', () => {
  const talks = DWELLERS.flatMap(d => { const i = INTERACT.find(i => i.id === `talk_${d.id}`); return i ? [{ d, i }] : []; }); let moved = 0;
  for (const t of [3 * 60, 7 * 60, 9 * 60, 12 * 60, 13.5 * 60, 19 * 60, 23 * 60]) {
    moveWalkers(t, () => false); for (const { d, i } of talks) { const p = dwellerPosAt(d, t); if (p.x !== d.x || p.z !== d.z) moved++; assert.ok(Math.hypot(p.x - i.x, p.z - i.z) < 0.01, `${d.name} в ${t / 60} ч: точка в стороне`); }
  }
  assert.ok(moved > 60, `кто-то должен ходить: ${moved}`); moveWalkers(10 * 60, () => false);
});
test('с кем говорят — тот стоит', () => {
  const i = INTERACT.find(i => i.id === 'talk_v12_zoya')!; moveWalkers(10 * 60, () => false); const x = i.x; moveWalkers(19 * 60, n => n === 'v12_zoya'); assert.equal(i.x, x); moveWalkers(19 * 60, () => false); assert.ok(Math.abs(i.x - x) > 5); moveWalkers(10 * 60, () => false);
});
