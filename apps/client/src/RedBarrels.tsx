// Красные бочки с горючим: один список на весь мир (redbarrels.ts), взорванные прячем, на их месте — гарь
import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RED_BARRELS, barrelsDown, levelAt, terrainAt } from '@db/shared';
import { loadGLTF } from './char/character';
import { net } from './net';

const FAR = 130;
export function RedBarrels() {
  const [meshes, set] = useState<[THREE.InstancedMesh, THREE.Matrix4][]>([]);
  useEffect(() => {
    let off = false;
    loadGLTF('props/Barrel_01.glb').then(gl => {
      if (off) return; gl.scene.updateMatrixWorld(true); const out: [THREE.InstancedMesh, THREE.Matrix4][] = [];
      gl.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.morphAttributes = {}; const im = new THREE.InstancedMesh(m.geometry, m.material, RED_BARRELS.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; out.push([im, m.matrixWorld.clone()]); });
      set(out);
    }).catch(() => {});
    return () => { off = true; };
  }, []);
  const soot = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 6, 64, 64, 62); r.addColorStop(0, 'rgba(8,7,6,.95)'); r.addColorStop(0.55, 'rgba(14,11,9,.7)'); r.addColorStop(1, 'rgba(14,11,9,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.4, 4.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), RED_BARRELS.length); m.frustumCulled = false; m.count = 0; m.raycast = () => {}; return m;
  }, []);
  // рисуем только ближние и целые: список короткий, пересчёт — раз в четверть секунды или после взрыва
  const st = useMemo(() => ({ at: 0, n: -1 }), []);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - st.at < 0.25 && st.n === barrelsDown.size) return; st.at = clock.elapsedTime; st.n = barrelsDown.size;
    const t = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), lv = levelAt(net.me.x); let a = 0, b = 0;
    for (const k of RED_BARRELS) {
      if (levelAt(k.x) !== lv || Math.hypot(k.x - net.me.x, k.z - net.me.z) > FAR) continue; const y = terrainAt(k.x, k.z);
      if (barrelsDown.has(k.id)) { soot.setMatrixAt(b++, t.makeTranslation(k.x, y + 0.04, k.z)); continue; }
      t.compose(new THREE.Vector3(k.x, y, k.z), q.setFromAxisAngle(up, k.yaw), one); for (const [m, local] of meshes) m.setMatrixAt(a, t.clone().multiply(local)); a++;
    }
    for (const [m] of meshes) { m.count = a; m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; } soot.count = b; soot.instanceMatrix.needsUpdate = true;
  });
  return <>{meshes.map(([m], i) => <primitive key={i} object={m} />)}<primitive object={soot} /></>;
}
