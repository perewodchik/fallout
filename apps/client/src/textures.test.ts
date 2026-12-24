import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TEX_FAR, TEX_NEAR, TEX_STEP, TexQueue, texPlan } from './textures';

const tex = () => { const t = new THREE.Texture(); (t as any).image = { width: 4, height: 4 }; return t; };
const at = (x: number, ...ts: THREE.Texture[]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), ts.map(t => new THREE.MeshStandardMaterial({ map: t }))); m.position.set(x, 0, 0); m.updateMatrixWorld(true); return m; };
/** Видеокарта понарошку: помнит, что в ней лежит */
function card() {
  const on = new Set<THREE.Texture>(), log: THREE.Texture[] = [];
  return { on, log, properties: { get: (t: THREE.Texture) => ({ __webglTexture: on.has(t) ? {} : undefined }) }, initTexture(t: THREE.Texture) { on.add(t); log.push(t); t.addEventListener('dispose', () => on.delete(t)); } };
}

test('в видеокарту едет только то, что рядом, ближнее первым; ушедшее далеко выгружается и возвращается', () => {
  const a = tex(), b = tex(), far = tex(), both = tex(), scene = new THREE.Scene(), gl = card(), q = new TexQueue(), go = (x: number, fog = 300) => { q.scan(gl as any, scene, x, 0, fog); for (let i = 0; i < 9; i++) q.next(gl as any); };
  scene.add(at(100, b), at(10, a), at(2000, far, both), at(30, both));
  go(0); assert.deepEqual(gl.log, [a, both, b], 'ближние первыми, дальней нет');
  assert.ok(!q.moved(TEX_STEP - 5, 0) && q.moved(TEX_STEP + 5, 0));
  go(2000); assert.ok(gl.on.size === 2 && gl.on.has(far) && gl.on.has(both), 'общая текстура осталась, прежние выгружены');
  go(0); assert.ok(gl.on.has(a) && gl.on.has(b) && !gl.on.has(far));
});
test('то, что ещё видно сквозь туман, не выгружается', () => {
  assert.ok(TEX_NEAR < TEX_FAR); assert.equal(texPlan(900, true, 950), 'keep', 'с высоты плато видно дальше'); assert.equal(texPlan(900, true, 300), 'drop'); assert.equal(texPlan(300, false), 'keep');
});
