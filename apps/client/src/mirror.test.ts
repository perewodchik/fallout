// Отражение снимается только у близкой воды и только сверху
import { test } from 'node:test';
import assert from 'node:assert/strict';
(globalThis as any).window ??= { devicePixelRatio: 1 }; (globalThis as any).location ??= { search: '' }; (globalThis as any).localStorage ??= { getItem: () => null };
const { pondFor } = await import('./style/mirror');
const pond = (y: number, x0: number, x1: number, z0: number, z1: number) => ({ mesh: null as never, y, x0, x1, z0, z1, u: { uMir: { value: 0 } } });
test('отражение: ближайшая вода, не дальше 70 м, не из-под воды', () => {
  const river = pond(-0.55, -800, 1800, -350, -260), lake = pond(7.4, 1466, 1610, -358, -254), all = [river, lake];
  assert.equal(pondFor(all, 500, 1.6, -240), river); assert.equal(pondFor(all, 500, 1.6, -100), null); assert.equal(pondFor(all, 500, -0.6, -300), null);
  assert.equal(pondFor([lake], 1500, 5, -300), null); assert.equal(pondFor([lake], 1500, 9, -300), lake);
});
