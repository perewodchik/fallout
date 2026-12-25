// Клавиша E: выбирает то, на что смотришь; у каждой пары соседних точек можно взять обе.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTERACT, type Box } from '@db/shared';
import { behindWall, pick, type Cand, type Kind } from './target.ts';

const c = (kind: Kind, x: number, z: number, d = Math.hypot(x, z)) => ({ kind, x, z, d, v: kind }) as Cand & { kind: Kind };
const me = { x: 0, y: 0, z: 0 }, open = () => false;
const from = (x: number, z: number, tx: number, tz: number) => ({ me: { x, y: 0, z }, eye: { x, z }, yaw: Math.atan2(-(tx - x), -(tz - z)) });

test('взгляд важнее близости; в пустом конусе — ближайшая', () => {
  const list = [c('point', 1, 0), c('loot', 0, -1.8)];
  assert.equal(pick(list, { me, eye: me, yaw: 0 }, open)!.kind, 'loot'); assert.equal(pick(list, { me, eye: me, yaw: -Math.PI / 2 }, open)!.kind, 'point');
  assert.equal(pick(list, { me, eye: me, yaw: Math.PI * 0.75 }, open)!.kind, 'point');
});
test('сумка с врага под ногами не прячет дело перед глазами, но сама по себе берётся', () => {
  const eye = { x: 0.5, z: 2.4 }, bag = { ...c('loot', 0.1, -0.4), pen: 1.2 }; assert.equal(pick([bag, c('point', 0, -1.3)], { me, eye, yaw: 0 }, open)!.kind, 'point');
  assert.equal(pick([bag, c('point', 1.6, 0)], { me, eye, yaw: 0 }, open)!.kind, 'loot'); assert.equal(pick([{ ...bag, x: -0.6, z: -0.8 }, c('point', 1.1, -1)], { me, eye, yaw: 0.35 }, open)!.kind, 'loot', 'смотрит на сумку — берёт сумку');
});
test('костёр и стул не перебивают человека; цель за стеной — последняя', () => {
  assert.equal(pick([c('fire', 0, -2), c('point', 0.2, -2)], { me, eye: me, yaw: 0 }, open)!.kind, 'point');
  assert.equal(pick([c('point', 0, -1), c('loot', 1.5, 0)], { me, eye: me, yaw: 0 }, q => q.kind === 'point')!.kind, 'loot');
});
test('стена между — видно, полка под вещью — не стена', () => {
  const wall: Box = { x: 0, z: -1, w: 4, d: 0.2, h: 3, kind: 'wall' }, shelf: Box = { x: 0, z: -2, w: 1, d: 0.5, h: 2, kind: 'crate' }, desk: Box = { ...wall, h: 1 };
  assert.ok(behindWall(me, { x: 0, z: -2 }, [wall])); assert.ok(!behindWall(me, { x: 0, z: -2 }, [shelf])); assert.ok(!behindWall(me, { x: 0, z: -2 }, [desk]));
});
test('каждую из двух соседних точек мира можно выбрать взглядом', () => {
  const bad: string[] = [];
  for (let i = 0; i < INTERACT.length; i++) for (let j = i + 1; j < INTERACT.length; j++) {
    const a = INTERACT[i], b = INTERACT[j], gap = Math.hypot(a.x - b.x, a.z - b.z); if (gap > 0.9 || gap < 0.25) continue;
    // встаём сбоку от пары, в 1,2 м от середины
    const nx = -(b.z - a.z) / gap, nz = (b.x - a.x) / gap, x = (a.x + b.x) / 2 + nx * 1.2, z = (a.z + b.z) / 2 + nz * 1.2;
    const list = [a, b].map(p => ({ kind: 'point' as Kind, x: p.x, z: p.z, d: Math.hypot(p.x - x, p.z - z), v: p.id }));
    for (const p of [a, b]) if (pick(list, from(x, z, p.x, p.z), open)!.v !== p.id) bad.push(`${a.id}/${b.id}`);
  }
  assert.deepEqual(bad, []);
});
