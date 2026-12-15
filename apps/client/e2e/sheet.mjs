// Контактные листы: каждая точка «E» и ящик крупно, в центре кадра. npx tsx sheet.mjs --shots папка [фильтр по id]
import { player, MASHA, browser, shots } from './bots.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { INTERACT, CONTAINERS, levelAt, terrainAt } from '../../../packages/shared/src/index.ts';
const f = process.argv[process.argv.indexOf('--shots') + 2], re = f ? new RegExp(f) : /./;
let pts = [...INTERACT.filter(i => !i.npc && !i.shop).map(i => ({ id: i.id, x: i.x, z: i.z })), ...CONTAINERS.map(c => ({ id: 'box_' + c.id, x: c.x, z: c.z }))].map(p => ({ ...p, y: levelAt(p.x) === 4 ? terrainAt(p.x, p.z) : 0 })).filter(p => re.test(p.id));
// обходим по соседству, чтобы меньше грузить
const order = []; while (pts.length) { const l = order.at(-1) ?? pts[0]; pts.sort((p, q) => Math.hypot(p.x - l.x, p.z - l.z) - Math.hypot(q.x - l.x, q.z - l.z)); order.push(pts.shift()); }
const a = await player(MASHA), dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m); await a.setViewportSize({ width: 480, height: 300 });
await a.addStyleTag({ content: '.hud, .hud *{ visibility: hidden !important }' }); mkdirSync(`${shots}/sheet`, { recursive: true }); await dbg({ time: 660 });
let last = null; const names = [];
for (const [i, p] of order.entries()) {
  const at = [p.x + 0.6, p.z + 0.6]; if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 25) { await dbg({ at }); await a.waitForTimeout(last && Math.hypot(last.x - p.x, last.z - p.z) < 90 ? 2500 : 5000); last = p; if (i % 40 < 3) await dbg({ time: 660 }); }
  await a.evaluate(p => {
    const T = window.__THREE, o = new T.Vector3(p.x, p.y + 0.7, p.z); let best = null, bd = -1; const ms = window.__sheetM ??= []; if (!ms.length || window.__sheetAt !== p.x) { ms.length = 0; window.__scene.traverseVisible(q => { if (q.isMesh && !q.isInstancedMesh && q.geometry.boundingSphere !== undefined) ms.push(q); }); window.__sheetAt = p.x; }
    const rc = new T.Raycaster(); for (let k = 0; k < 12; k++) { const t = k / 12 * 6.283, d = new T.Vector3(Math.cos(t), 0.55, Math.sin(t)).normalize(), s = o.clone().addScaledVector(d, 0.5); rc.set(s, d); rc.far = 2.6; let far = 2.6; for (const m of ms) { const h = []; T.Mesh.prototype.raycast.call(m, rc, h); for (const q of h) far = Math.min(far, q.distance); } far += 0.5; if (far > bd + 0.05) { bd = far; best = d; } }
    const c = o.clone().addScaledVector(best, Math.max(0.9, bd - 0.2)); window.__free = [c.x, c.y, c.z, p.x, p.y + 0.6, p.z];
  }, p);
  await a.waitForTimeout(350); await a.screenshot({ path: `${shots}/sheet/${String(i).padStart(3, '0')}.jpg`, quality: 80 }); names.push(p.id); writeFileSync(`${shots}/sheet/names.json`, JSON.stringify(names));
}
writeFileSync(`${shots}/sheet/names.json`, JSON.stringify(names)); console.log(names.length, 'снимков'); await browser.close();
