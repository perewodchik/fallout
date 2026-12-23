import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ROOMS, lookFrom, roomAt, throughRoom, throughRoomBox } from './rooms.ts';

const ball = (x: number, y: number, z: number, r = 1) => new THREE.Sphere(new THREE.Vector3(x, y, z), r);
test('из комнаты улицу видно только через проём', () => {
  assert.ok(ROOMS.length > 8, `комнат ${ROOMS.length}`);
  for (const q of ROOMS) {
    const x = (q.a + q.b) / 2, z = q.z0 + 1.2; assert.equal(roomAt(x, 1.6, z), q); assert.equal(lookFrom({ x, y: 1.6, z }), q);
    assert.ok(throughRoom(ball(x, 1.6, q.z1 + 30)), 'прямо за дверью — видно');
    assert.ok(throughRoom(ball(q.x0, 1, q.z0, 0.2)), 'угол самой комнаты — видно');
    assert.ok(!throughRoom(ball(x, 1.6, q.z0 - 20)), 'за задней стеной — нет');
    assert.ok(!throughRoom(ball(x + 60, 1.6, z)), 'за боковой стеной — нет');
    assert.ok(!throughRoom(ball(x, 60, q.z1 + 4)), 'высоко над дверью — нет');
    // всё, что лежит на луче сквозь проём, обязано быть видно: иначе в двери появились бы дыры
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 6; j++) for (const k of [1.5, 4, 40]) {
      const px = q.a + (q.b - q.a) * i / 10, py = q.top * j / 6, at = ball(x + (px - x) * k, 1.6 + (py - 1.6) * k, z + (q.z1 - z) * k, 0.01); if (at.center.z <= q.z1) continue;
      assert.ok(throughRoom(at), `дыра в проёме ${px.toFixed(1)} ${py.toFixed(1)} ×${k}`);
    }
  }
});
test('длинная сетка квартала за стеной не рисуется, а перед дверью — рисуется', () => {
  const box = (x0: number, z0: number, x1: number, z1: number) => new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, 8, z1));
  for (const q of ROOMS) {
    const x = (q.a + q.b) / 2; lookFrom({ x, y: 1.6, z: q.z0 + 1.2 });
    assert.ok(throughRoomBox(box(x - 150, q.z1 + 20, x + 150, q.z1 + 60))); assert.ok(!throughRoomBox(box(x - 150, q.z0 - 60, x + 150, q.z0 - 20)));
    assert.ok(!throughRoomBox(box(x + 40, q.z0, x + 150, q.z1 + 1))); assert.ok(throughRoomBox(box(q.x0, q.z0, q.x1, q.z1)));
  }
});
test('на улице и в дверях ничего лишнего не прячем', () => {
  for (const q of ROOMS) for (const z of [q.z1 - 0.3, q.z1 + 3]) { assert.equal(lookFrom({ x: (q.a + q.b) / 2, y: 1.6, z }), null); assert.ok(throughRoom(ball(q.x0 - 50, 1, q.z0 - 50))); }
});
