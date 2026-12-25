// Отсечение невидимого: персонаж прячется и показывается только целиком
import { test } from 'node:test';
import assert from 'node:assert/strict';
(globalThis as any).window ??= { devicePixelRatio: 1 }; (globalThis as any).location ??= { search: '' }; (globalThis as any).localStorage ??= { getItem: () => null };
const THREE = await import('three'), { cullBegin, cullEnd } = await import('./cull');
test('перенос посреди обхода не режет персонажа: рука со старым местом остаётся с телом', () => {
  const scene = new THREE.Scene(), body = new THREE.Group(), man = new THREE.Group(), box = () => new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3)); man.name = 'character';
  const arm = new THREE.Group(), hand = box(); arm.add(hand); man.add(box(), arm); body.add(man); scene.add(body);
  const cam = new THREE.PerspectiveCamera(70, 1.6, 0.1, 400); cam.position.set(4900, 1.6, 0); cam.lookAt(4910, 1, 0);
  body.position.set(4150, 0, 0); scene.updateMatrixWorld(true); const old = [arm.matrixWorld.clone(), hand.matrixWorld.clone()];
  body.position.set(4905, 0, 0); scene.updateMatrixWorld(true); arm.matrixWorld.copy(old[0]); hand.matrixWorld.copy(old[1]);   // обход застал руку на старом месте
  for (let f = 0; f < 4; f++) { cullBegin(scene, cam, 4905, 0, 40, false, { x: 0, y: 1, z: 0 }, 0); assert.ok(arm.visible && hand.visible && man.visible, `кадр ${f}: спрятан кусок персонажа`); cullEnd(); }
});
