import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { REGIONS, WORLD, nearBoxes, rayBox } from '@db/shared';
import { clampCameraSafe, clearCamHeaders, keepAboveGround, nearHeaders, pointInBox, registerCamHeader, resolveThirdPersonCamera } from './cameraCollide.ts';

function camBasis(yaw: number, pitch: number) {
  const e = new THREE.Euler(pitch, yaw, 0, 'YXZ');
  const right = new THREE.Vector3(1, 0, 0).applyEuler(e).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyEuler(e).normalize();
  const back = new THREE.Vector3(0, 0.12, 1).applyEuler(e).normalize();
  return { right, up, back };
}

describe('Коллизия камеры (#170, #171) и лимит текстур земли (#173)', () => {
  it('#170: у лестницы жилого уровня (x=142, z=0, pitch=-0.58) камера не входит в перемычку над проёмом', () => {
    clearCamHeaders();
    // Перемычка из Vault.tsx doorway(b, 140, 0, 2.4, 'z', L2) (door=2.45, h=3.6, t=0.5)
    registerCamHeader({ x: 140, z: 0, y: 2.45 - 0.14, h: 3.6 + 0.05, w: 0.5 + 0.28, d: 2.4 + 0.2, kind: 'wall' });
    const head = { x: 142.0, y: 1.6, z: 0.0 };
    const { right, up, back } = camBasis(4.49, -0.58);
    const boxes = [...nearBoxes(WORLD.boxes, head.x, head.z), ...nearHeaders(head.x, head.z, 10)];
    const res = resolveThirdPersonCamera({ head, right, up, back, wantSide: 0.62, wantBack: 3.1, boxes, regions: REGIONS, margin: 0.24 });
    // имитируем ограничение потолка underSlab (ceil = 3.6, LID = 0.34)
    const clampedY = { ...res.pos, y: Math.min(res.pos.y, 3.6 - 0.34) };
    const pos = clampCameraSafe(clampedY, head, boxes, 0.21);

    const header = nearHeaders(140, 0, 5)[0];
    assert.ok(header, 'перемычка зарегистрирована');
    assert.equal(pointInBox(pos, header, 0.18), false, `камера попала в перемычку: ${JSON.stringify(pos)}`);
    // прямая видимость от головы до камеры не пересекает перемычку
    const dx = pos.x - head.x, dy = pos.y - head.y, dz = pos.z - head.z, L = Math.hypot(dx, dy, dz);
    if (L > 1e-3) {
      const t = rayBox(head, { x: dx / L, y: dy / L, z: dz / L }, header);
      assert.ok(t > L - 0.01, `между головой и камерой оказалась перемычка (t=${t.toFixed(2)} < L=${L.toFixed(2)})`);
    }
  });

  it('#171: перед дверью комнаты А1 (x=143.04, z=1.69, yaw=4.79) камера не проваливается сквозь стену в комнату', () => {
    clearCamHeaders();
    registerCamHeader({ x: 143, z: 2, y: 2.45 - 0.14, h: 3.6 + 0.05, w: 1.6 + 0.2, d: 0.5 + 0.28, kind: 'wall' });
    const head = { x: 143.04, y: 1.6, z: 1.69 };
    const { right, up, back } = camBasis(4.79, -0.34);
    const boxes = [...nearBoxes(WORLD.boxes, head.x, head.z), ...nearHeaders(head.x, head.z, 10)];
    const res = resolveThirdPersonCamera({ head, right, up, back, wantSide: 0.62, wantBack: 3.1, boxes, regions: REGIONS, margin: 0.24 });
    const pos = clampCameraSafe(res.pos, head, boxes, 0.21);

    // стена коридора идёт на z = 2.0 (толщина 0.5 -> z=1.75..2.25); камера обязана остаться на стороне коридора (z < 1.80)
    assert.ok(pos.z < 1.80, `камера ушла в стену или комнату А1: z=${pos.z.toFixed(3)} (x=${pos.x.toFixed(2)})`);
    // и не пересекает ни одну стену по пути от головы к камере
    const dx = pos.x - head.x, dy = pos.y - head.y, dz = pos.z - head.z, L = Math.hypot(dx, dy, dz);
    if (L > 1e-3) {
      for (const b of boxes) {
        if (b.kind !== 'wall') continue;
        const t = rayBox(head, { x: dx / L, y: dy / L, z: dz / L }, b);
        assert.ok(t > L - 0.02, `между головой и камерой стена ${JSON.stringify(b)} (t=${t.toFixed(2)} < L=${L.toFixed(2)})`);
      }
    }
  });

  it('#173: шейдер земли Wasteland.tsx не превышает лимит 16 sampler2D (с учётом map, normalMap, envMap и shadowMap)', () => {
    const src = readFileSync(fileURLToPath(new URL('./Wasteland.tsx', import.meta.url)), 'utf8');
    const m = src.match(/function groundMaterial\(\)[\s\S]*?return mat;\r?\n\}/);
    assert.ok(m, 'нашли groundMaterial в Wasteland.tsx');
    const customSamplers = [...m[0].matchAll(/uniform\s+sampler2D\s+([^;]+);/g)]
      .flatMap(g => g[1].split(',').map((s: string) => s.trim()).filter(Boolean));
    // + map + normalMap + envMap + directionalShadowMap = +4 встроенных сэмплера Three.js
    const total = customSamplers.length + 4;
    assert.ok(total <= 16, `слишком много sampler2D в шейдере земли: ${total} (${customSamplers.join(', ')}) > 16 (лимит ANGLE/Metal)!`);
  });
});

it('камера не уходит под землю, когда смотрят вверх, и не прячется за склон', () => {
  const flat = () => 0, rayFlat = (o: { y: number }, d: { y: number }) => d.y < 0 ? o.y / -d.y : Infinity;
  for (const back of [3.1, 6.2, 9]) for (const pitch of [0.2, 0.5, 0.9]) {
    const pivot = { x: 0, y: 1.95, z: 0 }, pos = { x: 0, y: 1.95 - Math.sin(pitch) * back, z: Math.cos(pitch) * back };
    keepAboveGround(pos, pivot, flat, rayFlat);
    assert.ok(pos.y >= 0.29, `камера на ${pos.y.toFixed(2)} м при взгляде вверх ${pitch}`); assert.ok(pos.z > 1.2, 'камера не въехала в машину');
  }
  const hill = (_x: number, z: number) => z > 3 ? 5 : 0, pos = { x: 0, y: 2.2, z: 6 };   // склон за спиной
  keepAboveGround(pos, { x: 0, y: 1.95, z: 0 }, hill, (_o, _d, far) => Math.min(far, 3)); assert.ok(pos.z < 3 && pos.y > 0.29, 'камера осталась внутри склона');
  const under = { x: 0, y: -2, z: 2 }; keepAboveGround(under, { x: 0, y: -1.4, z: 0 }, flat, rayFlat); assert.equal(under.y, -2, 'в подвале землю не слушаем');
});
