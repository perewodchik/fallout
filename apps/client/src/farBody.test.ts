// Дальняя копия тела (char/farBody.ts): легче, без щелей на швах, кости те же; ступени не щёлкают у границы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bodyLevel, farBody } from './char/farBody';

/** Труба со швом развёртки: первый и последний столбец — в одном месте, но с разным u */
function tube() {
  const g = new THREE.CylinderGeometry(0.1, 0.1, 1, 32, 40, true), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = g.attributes.position.getY(i) > 0 ? 3 : 7; sw[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
test('дальняя копия: треугольников меньше, форма и привязка к костям на месте', () => {
  const g = tube(), f = farBody(g, 0.05), P = f.attributes.position, B = f.attributes.skinIndex;
  assert.ok(f.index!.count < g.index!.count / 3, `${f.index!.count} из ${g.index!.count}`);
  f.computeBoundingBox(); assert.ok(f.boundingBox!.max.y > 0.45 && f.boundingBox!.max.x > 0.09);
  for (let i = 0; i < P.count; i++) assert.equal(B.getX(i), P.getY(i) > 0 ? 3 : 7, 'кость — от той же вершины, что и место');
});
test('дальняя копия: на шве развёртки нет щели и нет размазанной текстуры', () => {
  const f = farBody(tube(), 0.05), P = f.attributes.position, U = f.attributes.uv, I = f.index!, edges = new Map<string, number>(), key = (v: number) => [P.getX(v), P.getY(v), P.getZ(v)].map(q => q.toFixed(5)).join();
  for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; assert.ok(Math.max(...v.map(i => U.getX(i))) - Math.min(...v.map(i => U.getX(i))) < 0.5, 'треугольник через всю текстуру');
    for (let k = 0; k < 3; k++) { const e = [key(v[k]), key(v[(k + 1) % 3])].sort().join('|'); edges.set(e, (edges.get(e) ?? 0) + 1); } }
  for (const [e, n] of edges) if (n === 1) assert.ok(e.split('|').every(p => Math.abs(Math.abs(+p.split(',')[1]) - 0.5) < 0.05), `щель посреди трубы: ${e}`);   // открыты только торцы
});
test('ступени детальности: у границы не мигают', () => {
  assert.equal(bodyLevel(5, 0), 0); assert.equal(bodyLevel(8.5, 0), 0); assert.equal(bodyLevel(8.5, 1), 1); assert.equal(bodyLevel(12, 0), 1); assert.equal(bodyLevel(23, 2), 2); assert.equal(bodyLevel(23, 1), 1); assert.equal(bodyLevel(60, 0), 2);
});
