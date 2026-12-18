// Общие кирпичики города «Прогресс»: материалы, сборщик мешей с UV в метрах, сид-генератор. Пользуются Plateau.tsx и PlateauLife.tsx
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { adaptSegments } from './geoDetail';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATEAU_X0 } from '@db/shared';
import { pbr } from './pbr';
import { PAL } from './style/palette';
import { WC_WHERE, whereOf } from './wcWhere';

export const W = (x: number) => PLATEAU_X0 + x;
export const noRay = () => {};
// ——— материалы ———
export const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
export const neon = (c: string, k = 2.4) => std({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 });
const fade = (c: string) => '#' + new THREE.Color(c).lerp(new THREE.Color(PAL.cream), 0.55).getHexString();
export function makeMats() {
  return {
    concrete: pbr('cracked_concrete_wall', 3, { color: '#dcd3bc', soft: 0.4 }), cream: std({ color: '#e8dfc8', roughness: 0.72 }), white: std({ color: '#f1eee4', roughness: 0.55 }),
    paving: pbr('cracked_concrete_wall', 4, { color: '#b8b09c', soft: 0.6 }), road: pbr('road_damaged', 8, { color: '#a49c8c' }), sand: pbr('sand_01', 7, { color: '#c9b48e' }),
    dirt: pbr('dry_ground_rocks', 6, { color: '#a08a6c' }), rock: pbr('dry_ground_rocks', 10, { color: '#9a7f62' }),
    steel: std({ color: '#a7b0bb', metalness: 0.75, roughness: 0.32 }) /* нержавейка города гладкая: рифлёный лист был на столбах, рельсах и турникетах */, dark: std({ color: '#1d2430', metalness: 0.7, roughness: 0.45 }), black: std({ color: '#0b0c0e', roughness: 0.9 }),
    gold: std({ color: '#e0b040', metalness: 0.82, roughness: 0.28, emissive: '#5a3a06', emissiveIntensity: 0.3 }),
    glass: std({ color: '#6fc3e0', transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false }),
    water: std({ color: '#2b7d9c', transparent: true, opacity: 0.82, roughness: 0.06, metalness: 0.2 }),
    red: std({ color: '#b5382b', roughness: 0.55 }), blue: std({ color: '#2f5f90', roughness: 0.5, metalness: 0.2 }), teal: std({ color: '#2f8f88', roughness: 0.5 }),
    mint: std({ color: '#9ad4bd', roughness: 0.6 }), pink: std({ color: '#e08aa4', roughness: 0.6 }), sky: std({ color: '#86b8d8', roughness: 0.6 }), mustard: std({ color: '#d9a62c', roughness: 0.6 }),
    rust: pbr('rusty_metal_02', 2, { color: '#b08070', metal: 0.5 }), iron: pbr('rusty_corrugated_iron', 2, { color: '#a89584', metal: 0.4 }), planks: pbr('weathered_planks', 1.6),
    shutter: pbr('painted_metal_shutter', 2, { color: '#9fb0b8', metal: 0.4 }), canvasR: std({ color: '#a8463a', roughness: 0.95, side: THREE.DoubleSide }), canvasG: std({ color: '#5d7a48', roughness: 0.95, side: THREE.DoubleSide }),
    // штукатурка домов Сто первого: выгоревшая эмаль поверх бетона (палитра, разбавленная кремом); узор трещин смягчён (soft),
    // иначе город завтрашнего дня на кадрах стенда читался скалой из песчаника
    stucCream: pbr('cracked_concrete_wall', 3, { color: PAL.cream, soft: 0.4 }), stucSand: pbr('cracked_concrete_wall', 3, { color: PAL.sand, soft: 0.4 }),
    stucTeal: pbr('cracked_concrete_wall', 3, { color: fade(PAL.teal), soft: 0.4 }), stucCoral: pbr('cracked_concrete_wall', 3, { color: fade(PAL.coral), soft: 0.4 }), stucMustard: pbr('cracked_concrete_wall', 3, { color: fade(PAL.mustard), soft: 0.4 }),
    cyan: neon('#38e8ff'), pinkN: neon('#ff4fa8'), goldN: neon('#ffc23d'), redN: neon('#ff3b30', 2.8), greenN: neon('#3dff8a'), lampN: neon('#fff1cf', 2), pit: std({ color: '#3a2e24', roughness: 1 }),
  };
}
export type Mats = ReturnType<typeof makeMats>; export type MK = keyof Mats;
let mats: Mats | null = null; export const MT = () => mats ??= makeMats();
const SHADOWLESS = new Set<MK>(['glass', 'water', 'cyan', 'pinkN', 'goldN', 'redN', 'greenN', 'lampN', 'sand', 'road', 'paving', 'dirt', 'pit']);

/** Сборщик: сотни деталей → один меш на материал. UV — в метрах (текстура не тянется). Координаты — мировые */
export class Kit {
  parts = new Map<MK, THREE.BufferGeometry[]>();
  /** коробка или плоскость без наклона: её рамка совпадает с гранями (для проверки мерцания в tools/world-check) */
  private boxy = new Map<MK, number[]>();
  private where = new Map<MK, string[]>();
  add(m: MK, g: THREE.BufferGeometry, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0]) {
    if (WC_WHERE()) { if (!this.where.has(m)) this.where.set(m, []); this.where.get(m)!.push(whereOf(new Error().stack)); }
    if (!this.boxy.has(m)) this.boxy.set(m, []); this.boxy.get(m)!.push((g.type === 'BoxGeometry' || g.type === 'PlaneGeometry') && rot.every(r => Math.abs(Math.sin(r * 2)) < 1e-6) ? 1 : 0);
    g = adaptSegments(g);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const ng = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(a)) ng.deleteAttribute(a);
    if (!this.parts.has(m)) this.parts.set(m, []); this.parts.get(m)!.push(ng); return this;
  }
  box(m: MK, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, _uv = 0) {
    const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.normal, p = g.attributes.position, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z; t.setXY(i, ax > 0.5 ? Z : X, ay > 0.5 ? Z : Y); }   // UV в метрах, плитку задаёт материал (pbr tile)
    return this.add(m, g, x, y, z, [0, ry, 0]);
  }
  /** Плоскость земли (в метрах UV) */
  ground(m: MK, x0: number, z0: number, x1: number, z1: number, y = 0) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1); g.rotateX(-Math.PI / 2); const p = g.attributes.position, t = g.attributes.uv;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (let i = 0; i < p.count; i++) t.setXY(i, (p.getX(i) + cx) / 1, (p.getZ(i) + cz) / 1);
    return this.add(m, g, cx, y, cz);
  }
  cyl(m: MK, x: number, y: number, z: number, r: number, h: number, r2 = r, seg = 16, rot?: [number, number, number], open = false) {
    const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, open), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * Math.PI * 2 * Math.max(r, r2), t.getY(i) * h);
    return this.add(m, g, x, y, z, rot);
  }
  sphere(m: MK, x: number, y: number, z: number, r: number, half = false) {
    const g = new THREE.SphereGeometry(r, 28, 16, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * r * 3, t.getY(i) * r * 1.5);
    return this.add(m, g, x, y, z);
  }
  torus(m: MK, x: number, y: number, z: number, R: number, r: number, rot: [number, number, number] = [0, 0, 0], arc = Math.PI * 2) { return this.add(m, new THREE.TorusGeometry(R, r, 8, Math.max(24, Math.round(R * 6)), arc), x, y, z, rot); }
  meshes() {
    const M = MT();
    return [...this.parts].map(([k, gs]) => {
      // рамки и начала кусков — для проверки мира (tools/world-check): слитый меш в полгорода иначе проверить нельзя
      const pieces = new Float32Array(gs.length * 6), starts = new Int32Array(gs.length); let v = 0;
      gs.forEach((g, i) => { g.computeBoundingBox(); const b = g.boundingBox!; pieces.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6); starts[i] = v; v += g.attributes.position.count; });
      const m = new THREE.Mesh(mergeGeometries(gs), M[k]); m.castShadow = !SHADOWLESS.has(k); m.receiveShadow = true; m.raycast = noRay; m.userData.pieces = pieces; m.userData.starts = starts; m.userData.boxy = Uint8Array.from(this.boxy.get(k) ?? []); if (this.where.has(k)) m.userData.where = this.where.get(k); return m;
    });
  }
}
export function Built({ make }: { make: (k: Kit) => void }) {
  const ms = useMemo(() => { const k = new Kit(); make(k); return k.meshes(); }, [make]);
  useEffect(() => () => ms.forEach(m => m.geometry.dispose()), [ms]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
export const rnd = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

