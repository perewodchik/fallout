// Мусор посёлков пустоши: доски, кирпичный бой, шлакоблоки, банки, бутылки, газеты, покрышки, листы ржавого железа.
// Больше всего — у стен (туда сметает ветер и туда же сваливают), меньше — по всему месту. Раскладка детерминирована (wildRng),
// столкновений нет: всё ниже колена, кроме досок и листов, прислонённых вплотную к стене. Сетки слиты по материалу и квадрату 40 м:
// cull.ts прячет квадраты вдали, а вызовов отрисовки — пара на квадрат.
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLACES, WORLD, levelAt, terrainAt, wildRng, type Box } from '@db/shared';
import { LITTER, LITTER_COL } from './style/materials';
import { meterBox, pbr } from './pbr';

/** Город «Прогресс» — свой (ведёт другая работа), форт Ордена и Пост № 3 держат в порядке */
const SKIP = new Set(['zavtra', 'arsenal', 'elevator']);
/** У каких коробок сметает мусор: стены, хлам, машины, трейлеры */
const WALLISH = new Set(['hut', 'scrap', 'ruin', 'wall', 'container', 'trailer', 'hull', 'kiosk', 'wreck', 'tyres', 'prop', 'shack', 'fence', 'tent', 'wagon', 'pile']);
const CELL = 40;

type Mat = 'plank' | 'block' | 'sheet' | 'paper' | 'glass' | 'rubber' | 'tin' | 'brick';
/** у какого материала куска тень: матовое — из-за покрышек */
const GROUP: Record<Mat, 'plank' | 'block' | 'sheet' | 'matte' | 'shiny'> = { plank: 'plank', block: 'block', sheet: 'sheet', paper: 'matte', rubber: 'matte', brick: 'matte', tin: 'shiny', glass: 'shiny' };
const SHADOW = { plank: true, block: true, sheet: true, matte: true, shiny: false };
let MATS: Record<keyof typeof SHADOW, THREE.Material> | null = null;
const mats = () => (MATS ??= {
  plank: pbr('weathered_planks', 1), block: pbr('concrete_panel', 1), sheet: pbr('rusty_corrugated_iron', 1),
  matte: LITTER.matte, shiny: LITTER.shiny,
});

const COL = Object.fromEntries(Object.entries(LITTER_COL).map(([k, v]) => [k, v.map(c => new THREE.Color(c))])) as Record<keyof typeof LITTER_COL, THREE.Color[]>;

// ——— заготовки ———
const strip = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return g; };
const BASE = {
  can: () => strip(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 8, 1)),
  bottle: () => strip(new THREE.LatheGeometry([[0, 0], [0.034, 0], [0.036, 0.01], [0.036, 0.15], [0.03, 0.18], [0.014, 0.2], [0.014, 0.25], [0.016, 0.255], [0, 0.256]].map(([x, y]) => new THREE.Vector2(x, y)), 8)),
  paper: () => { const g = strip(new THREE.PlaneGeometry(0.21, 0.3, 2, 1)); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.01) p.setY(i, 0.022); g.computeVertexNormals(); return g; },
  wad: () => { const g = strip(new THREE.SphereGeometry(0.05, 5, 4)); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.75 + 0.5 * Math.abs(Math.sin(p.getX(i) * 91 + p.getY(i) * 57 + p.getZ(i) * 33)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); } g.computeVertexNormals(); return g; },
  tire: () => { const g = strip(new THREE.TorusGeometry(0.3, 0.1, 6, 12)); g.rotateX(Math.PI / 2); return g; },
  brick: () => strip(new THREE.BoxGeometry(0.25, 0.065, 0.12)),
  half: () => strip(new THREE.BoxGeometry(0.12, 0.065, 0.12)),
};
type BaseName = keyof typeof BASE;
const baseCache = new Map<BaseName, THREE.BufferGeometry>();
const base = (n: BaseName) => { let g = baseCache.get(n); if (!g) { g = BASE[n](); baseCache.set(n, g); } return g; };

interface Bucket { mat: keyof typeof SHADOW; parts: THREE.BufferGeometry[]; cx: number; cz: number }
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();

function build() {
  const buckets = new Map<string, Bucket>();
  const put = (mat: Mat, g: THREE.BufferGeometry, x: number, y: number, z: number, pitch: number, yaw: number, roll: number, sx = 1, sy = 1, sz = 1, color?: THREE.Color) => {
    e.set(pitch, yaw, roll, 'YXZ'); q.setFromEuler(e); m4.compose(p3.set(x, y, z), q, s3.set(sx, sy, sz));
    const c = g.clone().applyMatrix4(m4);
    if (color) { const n = c.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; } c.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), gm = GROUP[mat], key = `${gm}:${cx}:${cz}`;
    let b = buckets.get(key); if (!b) buckets.set(key, b = { mat: gm, parts: [], cx, cz }); b.parts.push(c);
  };

  for (const place of PLACES) {
    if (SKIP.has(place.id) || levelAt(place.x) !== 4) continue;
    const r = wildRng([...place.id].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261));
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
    const near = WORLD.boxes.filter(b => b.kind !== 'bound' && b.kind !== 'door' && Math.abs(b.x - place.x) < place.r + 12 && Math.abs(b.z - place.z) < place.r + 12);
    const lowAt = (b: Box) => (b.y ?? 0) <= terrainAt(b.x, b.z) + 0.3;
    const walls = near.filter(b => WALLISH.has(b.kind) && b.h >= 1.2 && Math.max(b.w, b.d) >= 0.8 /* к столбу и треноге лист не прислонить */ && lowAt(b) && Math.hypot(b.x - place.x, b.z - place.z) < place.r);
    const tall = near.filter(b => b.h >= 2 && lowAt(b) && b.kind !== 'water');
    const inside = (x: number, z: number, m = 0.06) => near.some(b => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);
    // внутри постройки: стена в 7 м с каждой из четырёх сторон
    const ray = (x: number, z: number, dx: number, dz: number) => tall.some(b => {
      if (dx) { if (Math.abs(z - b.z) > b.d / 2) return false; const f = dx > 0 ? b.x - b.w / 2 - x : x - (b.x + b.w / 2); return f > -0.5 && f < 7; }
      if (Math.abs(x - b.x) > b.w / 2) return false; const f = dz > 0 ? b.z - b.d / 2 - z : z - (b.z + b.d / 2); return f > -0.5 && f < 7;
    });
    const indoors = (x: number, z: number) => ray(x, z, 1, 0) && ray(x, z, -1, 0) && ray(x, z, 0, 1) && ray(x, z, 0, -1);
    const ok = (x: number, z: number) => !inside(x, z) && !indoors(x, z);

    /** Одна штука (или кучка) в точке; nx, nz — от стены наружу, если у стены */
    const drop = (x: number, z: number, nx: number, nz: number, atWall: boolean) => {
      const g0 = terrainAt(x, z), yaw = r() * Math.PI * 2, k = r();
      if (k < 0.14) {   // доска: лежит или стоит у стены
        const L = 1.3 + r() * 0.8, w = 0.14 + r() * 0.06, g = meterBox(L, 0.025, w);
        if (atWall && r() < 0.35) {
          const a = 0.17 + r() * 0.1, wy = Math.atan2(nx, nz), d = Math.sin(a) * L / 2 + 0.03;
          const vg = meterBox(w, L, 0.025), bx = x - nx * 0.25 + nx * d, bz = z - nz * 0.25 + nz * d;   // вплотную: точка у стены сдвинута назад
          if (ok(bx, bz)) put('plank', vg, bx, terrainAt(bx, bz) + Math.cos(a) * L / 2 - 0.02, bz, -a, wy, (r() - 0.5) * 0.12);
          return;
        }
        const dx = Math.cos(yaw) * L / 2, dz = -Math.sin(yaw) * L / 2;
        if (!ok(x + dx, z + dz) || !ok(x - dx, z - dz)) return;
        const pitch = Math.atan2(terrainAt(x + dx, z + dz) - terrainAt(x - dx, z - dz), L);
        put('plank', g, x, g0 + 0.005, z, 0, yaw, pitch); return;
      }
      if (k < 0.24) {   // кирпичный бой: кучка
        const n = 3 + Math.floor(r() * 6);
        for (let i = 0; i < n; i++) {
          const bx = x + (r() - 0.5) * 0.7, bz = z + (r() - 0.5) * 0.7; if (!ok(bx, bz)) continue;
          const half = r() < 0.35, up = i > 2 && r() < 0.4 ? 0.065 : 0;
          put('brick', base(half ? 'half' : 'brick'), bx, terrainAt(bx, bz) + 0.028 + up, bz, (r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3, 1, 1, 1, pick(COL.brick));
        }
        return;
      }
      if (k < 0.3) {   // шлакоблоки: один-три
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) { const bx = x + (r() - 0.5) * 0.8, bz = z + (r() - 0.5) * 0.8; if (ok(bx, bz)) put('block', meterBox(0.39, 0.19, 0.19), bx, terrainAt(bx, bz) + 0.085, bz, 0, r() * 6.28, (r() - 0.5) * 0.15); }
        return;
      }
      if (k < 0.5) {   // банки: по одной-три, лежат, часть смята
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const bx = x + (r() - 0.5) * 0.6, bz = z + (r() - 0.5) * 0.6, flat = r() < 0.35; if (!ok(bx, bz)) continue;
          if (r() < 0.2) put('tin', base('can'), bx, terrainAt(bx, bz) + 0.06, bz, 0, r() * 6.28, 0, 1, 1, 1, pick(COL.tin));
          else put('tin', base('can'), bx, terrainAt(bx, bz) + (flat ? 0.016 : 0.031), bz, Math.PI / 2, r() * 6.28, 0, flat ? 1.25 : 1, 1, flat ? 0.45 : 1, pick(COL.tin));
        }
        return;
      }
      if (k < 0.64) {   // бутылки: лежат, иногда стоит одна
        const n = 1 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) {
          const bx = x + (r() - 0.5) * 0.5, bz = z + (r() - 0.5) * 0.5; if (!ok(bx, bz)) continue;
          if (r() < 0.25) put('glass', base('bottle'), bx, terrainAt(bx, bz), bz, 0, r() * 6.28, 0, 1, 1, 1, pick(COL.glass));
          else put('glass', base('bottle'), bx, terrainAt(bx, bz) + 0.034, bz, Math.PI / 2, r() * 6.28, 0, 1, 1, 1, pick(COL.glass));
        }
        return;
      }
      if (k < 0.84) {   // бумага: газеты и комки
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const bx = x + (r() - 0.5) * 1.2, bz = z + (r() - 0.5) * 1.2; if (!ok(bx, bz)) continue;
          if (r() < 0.4) put('paper', base('wad'), bx, terrainAt(bx, bz) + 0.03, bz, 0, r() * 6.28, 0, 1, 1, 1, pick(COL.paper));
          else put('paper', base('paper'), bx, terrainAt(bx, bz) + 0.012, bz, (r() - 0.5) * 0.1, r() * 6.28, (r() - 0.5) * 0.1, 0.8 + r() * 0.6, 1, 0.8 + r() * 0.6, pick(COL.paper));
        }
        return;
      }
      if (k < 0.91) {   // покрышки: одна или стопка
        const n = r() < 0.6 ? 1 : 2 + Math.floor(r() * 2), tilt = n === 1 ? (r() - 0.5) * 0.3 : 0;
        if (!ok(x + 0.42, z) || !ok(x - 0.42, z) || !ok(x, z + 0.42) || !ok(x, z - 0.42)) return;
        for (let i = 0; i < n; i++) put('rubber', base('tire'), x + (r() - 0.5) * 0.06, g0 + 0.095 + i * 0.2, z + (r() - 0.5) * 0.06, tilt, yaw, 0, 1, 1.1, 1, pick(COL.rubber));
        return;
      }
      // лист ржавого железа: лежит или прислонён
      const L = 1.4 + r() * 0.6, W = 0.6 + r() * 0.3;
      if (atWall && r() < 0.5) {
        const a = 0.14 + r() * 0.08, wy = Math.atan2(nx, nz), d = Math.sin(a) * L / 2 + 0.03, bx = x - nx * 0.25 + nx * d, bz = z - nz * 0.25 + nz * d;
        if (ok(bx, bz)) put('sheet', meterBox(W, L, 0.012), bx, terrainAt(bx, bz) + Math.cos(a) * L / 2 - 0.02, bz, -a, wy, (r() - 0.5) * 0.1);
        return;
      }
      const dx = Math.cos(yaw) * L / 2, dz = -Math.sin(yaw) * L / 2;
      if (!ok(x + dx, z + dz) || !ok(x - dx, z - dz)) return;
      put('sheet', meterBox(L, 0.012, W), x, Math.max(terrainAt(x + dx, z + dz), terrainAt(x - dx, z - dz), g0) + 0.01, z, (r() - 0.5) * 0.08, yaw, 0);
    };

    // у стен: по периметру коробки, в 0.1–0.6 м от неё
    let left = Math.min(700, Math.round(place.r * 14));
    const per = walls.map(b => 2 * (b.w + b.d)), total = per.reduce((a, b) => a + b, 0) || 1;
    const wallN = Math.round(left * 0.7);
    for (let i = 0; i < wallN; i++) {
      let u = r() * total, j = 0; while (j < walls.length - 1 && u > per[j]) u -= per[j++];
      const b = walls[j]; if (!b) break;
      const side = u < b.w ? 0 : u < b.w + b.d ? 1 : u < 2 * b.w + b.d ? 2 : 3, off = 0.1 + r() * 0.5;
      let x = b.x, z = b.z, nx = 0, nz = 0;
      if (side === 0) { x += (r() - 0.5) * b.w; z += b.d / 2 + off; nz = 1; }
      else if (side === 1) { z += (r() - 0.5) * b.d; x += b.w / 2 + off; nx = 1; }
      else if (side === 2) { x += (r() - 0.5) * b.w; z -= b.d / 2 + off; nz = -1; }
      else { z += (r() - 0.5) * b.d; x -= b.w / 2 + off; nx = -1; }
      if (!ok(x, z)) continue;
      drop(x, z, nx, nz, true);
    }
    // по всему месту: реже и мельче (без досок и листов — те только у стен)
    left -= wallN;
    for (let i = 0; i < left * 2 && left > 0; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * place.r * 0.85, x = place.x + Math.cos(a) * d, z = place.z + Math.sin(a) * d;
      if (!ok(x, z)) continue;
      drop(x, z, 0, 0, false); left--;
    }
  }

  const M = mats(), out: { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean; x: number; z: number }[] = [];
  for (const b of buckets.values()) {
    const geo = mergeGeometries(b.parts, false); for (const p of b.parts) p.dispose();
    if (!geo) continue; geo.computeBoundingSphere();
    out.push({ geo, mat: M[b.mat], shadow: SHADOW[b.mat], x: (b.cx + 0.5) * CELL, z: (b.cz + 0.5) * CELL });
  }
  return out;
}

/** Дальше этого от центра квадрата мусор не рисуем: банка за сотню метров — меньше пикселя, а вызов отрисовки стоит как у дома */
const SEE = 130;
export function Litter() {
  const parts = useMemo(build, []);
  const refs = useRef<(THREE.Mesh | null)[]>([]), tick = useRef(0);
  useEffect(() => () => { for (const p of parts) p.geo.dispose(); }, [parts]);
  useFrame(({ camera }) => {
    if (tick.current++ % 8) return;
    const { x, z } = camera.position;
    parts.forEach((p, i) => { const m = refs.current[i]; if (m) m.visible = Math.hypot(p.x - x, p.z - z) < SEE; });
  });
  return <group name="litter">{parts.map((p, i) => <mesh key={i} ref={el => { refs.current[i] = el; }} geometry={p.geo} material={p.mat} castShadow={p.shadow} receiveShadow visible={false} />)}</group>;
}
