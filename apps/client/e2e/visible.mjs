// Все ли точки «E» и ящики видны: над каждой точкой пускаем лучи сверху и смотрим, есть ли модель. Пустые — списком.
// npx tsx visible.mjs (сервер с DEBUG_CMDS, URL — куда заходить)
import { player, MASHA, browser } from './bots.mjs';
import { INTERACT, CONTAINERS, levelAt, terrainAt } from '../../../packages/shared/src/index.ts';
const pts = [...INTERACT.filter(i => !i.npc).map(i => ({ id: i.id, name: i.name, x: i.x, z: i.z, r: i.r })), ...CONTAINERS.map(c => ({ id: 'ящик:' + c.id, name: c.name, x: c.x, z: c.z, r: 1 }))].map(p => ({ ...p, lv: levelAt(p.x), y: levelAt(p.x) === 4 ? terrainAt(p.x, p.z) : 0 }));
const a = await player(MASHA), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m);
// обойти места, чтобы всё, что грузится по приближению, загрузилось
const seen = []; for (const p of pts) if (!seen.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < 70)) seen.push([p.x, p.z]);
for (const at of seen) { await dbg({ at }); await a.waitForTimeout(1500); } await a.waitForTimeout(3000);
const bad = await a.evaluate(pts => {
  const s = window.__scene, Ray = window.__THREE.Raycaster, M = window.__THREE.Mesh.prototype.raycast, I = window.__THREE.InstancedMesh.prototype.raycast, V = window.__THREE.Vector3, down = new V(0, -1, 0), out = [];
  s.updateMatrixWorld(true); const ms = []; s.traverse(o => { if (!o.isMesh || !o.geometry?.attributes?.position || o.userData.ground) return; if (o.geometry.type === 'SphereGeometry' && o.geometry.parameters?.radius > 100) return; let g = o; while (g) { if (g.name === 'land') return; g = g.parent; }
    let box; if (o.isInstancedMesh) { o.computeBoundingBox(); box = o.boundingBox.clone(); } else { o.geometry.computeBoundingBox(); box = o.geometry.boundingBox.clone(); } ms.push({ o, b: box.applyMatrix4(o.matrixWorld) }); });
  const rc = new Ray(); rc.camera = window.__cam;
  for (const p of pts) {
    let best = -9, who = '', small = false; const near = ms.filter(m => m.b.min.x < p.x + 1 && m.b.max.x > p.x - 1 && m.b.min.z < p.z + 1 && m.b.max.z > p.z - 1 && m.b.min.y < p.y + 2.5 && m.b.max.y > p.y + 0.04);
    for (const [dx, dz] of [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3], [.7, 0], [-.7, 0], [0, .7], [0, -.7], [.5, .5], [-.5, .5], [.5, -.5], [-.5, -.5]]) {
      rc.set(new V(p.x + dx, p.y + 2.4, p.z + dz), down); rc.far = 2.36;
      for (const { o } of near) { const hits = []; (o.isInstancedMesh ? I : M).call(o, rc, hits); for (const h of hits) { const y = h.point.y - p.y; const sz = o.isInstancedMesh ? 1 : Math.max(0, Math.min(...[o.b3 ??= (() => { const b = o.geometry.boundingBox; return [b.max.x - b.min.x, b.max.z - b.min.z]; })()][0])); if (y > 0.05 && Math.hypot(dx, dz) < 0.75 && sz < 3) small = true; if (y > 0.05 && y > best) { best = y; let g = o, n = ''; while (g && n.length < 60) { if (g.name) n += '/' + g.name; g = g.parent; } who = n; } } }
    }
    if (best < 0.06) out.push(p); else if (!small) out.push({ ...p, weak: who || 'крупная сетка', h: best });
  } return out;
}, pts);
console.log(`точек ${pts.length}, без модели ${bad.filter(b => !b.weak).length}, только стена или общая сетка рядом ${bad.filter(b => b.weak).length}`); for (const b of bad) console.log(`${b.weak ? '? ' : ''}L${b.lv} ${b.x.toFixed(1)},${b.z.toFixed(1)} ${b.id} — ${b.name}${b.weak ? ` [${b.weak} h${b.h.toFixed(2)}]` : ''}`);
await browser.close();
