// Город «Завтра» на Восточном плато (П18а): стена Выставки и Арка с турникетами, Проспект Республик с фонтанами и трамвайчиком,
// Шпиль, «Космос» с ракетой, «Изобилие», «Аврора», Колесо, зал автоматов, Парк Чудес, Квартал Будущего, депо, «Здоровье»;
// снаружи — трущобы «Сто первый километр»: станция «Выставка» с эстакадой, Толкучка, бар в бетономешалке, Яма, Котлован.
// Всё процедурное (своих CC0-моделей города нет — вопрос №9 в STATUS.md), склеено в несколько мешей по материалам.
// Толпа: ближние прохожие — настоящие персонажи (пул), дальше 50 м — «ложная толпа» силуэтами одним InstancedMesh.
// Раскладка и столкновения — packages/shared/src/legends/plateau.ts (сервер и клиент считают одно и то же).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  PLATEAU, PLATEAU_X0, PLATEAU_BOXES, SLUM_SHACKS, PROSPECT_LAMPS, PROSPECT_BEDS, PROSPECT_BENCHES, ALLEY_LAMPS, ALLEY_PLANTS, SLUM_LAMPS, SLUM_BARRELS, FIRE_BARRELS, CARAVANS, TOLK_STALLS, RAIL_PILLARS, FUTURE_HOUSES, CROWD_LOOPS, ZAVTRA,
  inPlateau, isBetween, randomLook, type Look,
} from '@db/shared';
import { net } from './net';
import { pbr } from './pbr';
import { Inst, Sign, type P as InstP } from './Surface';
import { useCharacter } from './char/useCharacter';

const X0 = PLATEAU_X0, P = PLATEAU, Pr = P.prospect;
const W = (x: number) => X0 + x;
const noRay = () => {};

// ——— материалы ———
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const neon = (c: string, k = 2.4) => std({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 });
function makeMats() {
  return {
    concrete: pbr('cracked_concrete_wall', 3, { color: '#dcd3bc' }), cream: std({ color: '#e8dfc8', roughness: 0.72 }), white: std({ color: '#f1eee4', roughness: 0.55 }),
    paving: pbr('cracked_concrete_wall', 4, { color: '#b8b09c' }), road: pbr('road_damaged', 8, { color: '#a49c8c' }), sand: pbr('sand_01', 7, { color: '#c9b48e' }),
    dirt: pbr('dry_ground_rocks', 6, { color: '#a08a6c' }), rock: pbr('dry_ground_rocks', 10, { color: '#9a7f62' }),
    steel: pbr('metal_plate', 2, { color: '#a7b0bb', metal: 0.7, rough: 0.4 }), dark: std({ color: '#1d2430', metalness: 0.7, roughness: 0.45 }), black: std({ color: '#0b0c0e', roughness: 0.9 }),
    gold: std({ color: '#e0b040', metalness: 0.82, roughness: 0.28, emissive: '#5a3a06', emissiveIntensity: 0.3 }),
    glass: std({ color: '#6fc3e0', transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false }),
    water: std({ color: '#2b7d9c', transparent: true, opacity: 0.82, roughness: 0.06, metalness: 0.2 }),
    red: std({ color: '#b5382b', roughness: 0.55 }), blue: std({ color: '#2f5f90', roughness: 0.5, metalness: 0.2 }), teal: std({ color: '#2f8f88', roughness: 0.5 }),
    mint: std({ color: '#9ad4bd', roughness: 0.6 }), pink: std({ color: '#e08aa4', roughness: 0.6 }), sky: std({ color: '#86b8d8', roughness: 0.6 }), mustard: std({ color: '#d9a62c', roughness: 0.6 }),
    rust: pbr('rusty_metal_02', 2, { color: '#b08070', metal: 0.5 }), iron: pbr('rusty_corrugated_iron', 2, { color: '#a89584', metal: 0.4 }), planks: pbr('weathered_planks', 1.6),
    shutter: pbr('painted_metal_shutter', 2, { color: '#9fb0b8', metal: 0.4 }), canvasR: std({ color: '#a8463a', roughness: 0.95, side: THREE.DoubleSide }), canvasG: std({ color: '#5d7a48', roughness: 0.95, side: THREE.DoubleSide }),
    cyan: neon('#38e8ff'), pinkN: neon('#ff4fa8'), goldN: neon('#ffc23d'), redN: neon('#ff3b30', 2.8), greenN: neon('#3dff8a'), lampN: neon('#fff1cf', 2), pit: std({ color: '#3a2e24', roughness: 1 }),
  };
}
type Mats = ReturnType<typeof makeMats>; type MK = keyof Mats;
let mats: Mats | null = null; const MT = () => mats ??= makeMats();
const SHADOWLESS = new Set<MK>(['glass', 'water', 'cyan', 'pinkN', 'goldN', 'redN', 'greenN', 'lampN', 'sand', 'road', 'paving', 'dirt', 'pit']);

/** Сборщик: сотни деталей → один меш на материал. UV — в метрах (текстура не тянется). Координаты — мировые */
class Kit {
  parts = new Map<MK, THREE.BufferGeometry[]>();
  add(m: MK, g: THREE.BufferGeometry, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0]) {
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
    return [...this.parts].map(([k, gs]) => { const m = new THREE.Mesh(mergeGeometries(gs), M[k]); m.castShadow = !SHADOWLESS.has(k); m.receiveShadow = true; m.raycast = noRay; return m; });
  }
}
function Built({ make }: { make: (k: Kit) => void }) {
  const ms = useMemo(() => { const k = new Kit(); make(k); return k.meshes(); }, [make]);
  useEffect(() => () => ms.forEach(m => m.geometry.dispose()), [ms]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
const rnd = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// ——— земля, обрыв, стена, Арка ———
function makeGround(k: Kit) {
  const E = P.edge, Wl = P.wall, K = P.kotlovan;
  // плато: внутри стены — мощение, снаружи — утоптанный песок трущоб; Котлован — вырез
  k.ground('paving', W(Wl.x0), Wl.z0, W(Wl.x1), Wl.z1);
  k.ground('sand', W(E.x0), E.z0, W(E.x1), Wl.z0); k.ground('sand', W(E.x0), Wl.z0, W(Wl.x0), Wl.z1); k.ground('sand', W(Wl.x1), Wl.z0, W(E.x1), Wl.z1);
  k.ground('sand', W(E.x0), Wl.z1, W(E.x1), K.z0); k.ground('sand', W(E.x0), K.z1, W(E.x1), E.z1);
  k.ground('sand', W(E.x0), K.z0, W(K.x0), K.z1); k.ground('sand', W(K.x1), K.z0, W(E.x1), K.z1);
  // Проспект, аллея, главная улица трущоб
  k.ground('road', W(P.prospect.x0 - 10), -P.prospect.w / 2, W(P.prospect.x1 + 10), P.prospect.w / 2, 0.02);
  k.ground('road', W(-P.alley.w / 2), P.alley.z0, W(P.alley.w / 2), P.alley.z1 + 4, 0.02);
  k.ground('dirt', W(E.x0), P.road.z - P.road.w / 2, W(E.x1), P.road.z + P.road.w / 2, 0.02);
  k.ground('dirt', W(-50), Wl.z1 + 2, W(50), P.road.z - P.road.w / 2, 0.015);
  // бордюры Проспекта
  for (const s of [-1, 1]) k.box('white', W(0), 0.08, s * (P.prospect.w / 2 + 0.2), 570, 0.16, 0.4, 0, 2);
  // Котлован: уступы вниз, на дне — чёрная вода
  for (let i = 0; i < 6; i++) { const ins = i * 6, d = 2 + i * 2.6; const x0 = K.x0 + ins, x1 = K.x1 - ins, z0 = K.z0 + ins, z1 = K.z1 - ins;
    k.box('rock', W((x0 + x1) / 2), -d / 2 - (i ? 2.6 * (i - 1) : 0) + (i ? 0 : 0), z0 + 3, x1 - x0, i ? 2.6 : 2, 6, 0, 6); k.box('rock', W((x0 + x1) / 2), -d / 2 - (i ? 2.6 * (i - 1) : 0), z1 - 3, x1 - x0, i ? 2.6 : 2, 6, 0, 6);
    k.box('rock', W(x0 + 3), -d / 2 - (i ? 2.6 * (i - 1) : 0), (z0 + z1) / 2, 6, i ? 2.6 : 2, z1 - z0, 0, 6); k.box('rock', W(x1 - 3), -d / 2 - (i ? 2.6 * (i - 1) : 0), (z0 + z1) / 2, 6, i ? 2.6 : 2, z1 - z0, 0, 6); }
  k.ground('pit', W(K.x0 + 34), K.z0 + 34, W(K.x1 - 34), K.z1 - 34, -14.6);
  // край плато: обрыв в низину (низина — далеко, её прячет дымка)
  const drop = 90, ring: [number, number, number, number][] = [[E.x0 - 6, E.z0 - 6, E.x1 + 6, E.z0], [E.x0 - 6, E.z1, E.x1 + 6, E.z1 + 6], [E.x0 - 6, E.z0, E.x0, E.z1], [E.x1, E.z0, E.x1 + 6, E.z1]];
  for (const [x0, z0, x1, z1] of ring) k.box('rock', W((x0 + x1) / 2), -drop / 2 + 0.6, (z0 + z1) / 2, x1 - x0, drop, z1 - z0, 0, 12);
  k.ground('sand', W(E.x0 - 1400), E.z0 - 1400, W(E.x1 + 1400), E.z1 + 1400, -drop);
  // скальные останцы-мезы в низине (силуэты на горизонте)
  const r = rnd(77); for (let i = 0; i < 18; i++) { const a = r() * Math.PI * 2, d = 700 + r() * 500, w = 60 + r() * 120, h = 40 + r() * 70; k.box('rock', W(Math.cos(a) * d), -drop + h / 2, 100 + Math.sin(a) * d, w, h, w * (0.6 + r() * 0.6), r() * 3, 14); }
  // Серпантин: дорога с отбойником уходит за край на западе
  k.box('dirt', W(E.x0 - 18), -1.5, 290, 36, 3, 14, 0, 4); for (const s of [-1, 1]) k.box('steel', W(E.x0 - 18), 0.4, 290 + s * 7, 36, 0.8, 0.3);
}

function makeWall(k: Kit) {
  const Wl = P.wall;
  for (const b of PLATEAU_BOXES) if (b.kind === 'wall') {
    k.box('concrete', b.x, b.h / 2, b.z, b.w, b.h, b.d, 0, 3);
    const X = b.w > b.d, len = X ? b.w : b.d;
    k.box('gold', b.x, b.h + 0.15, b.z, X ? len : b.w + 0.4, 0.3, X ? b.d + 0.4 : len);   // золотой карниз
    k.box('cream', b.x, 1.6, b.z, X ? len : b.w + 0.1, 0.4, X ? b.d + 0.1 : len);
    // пилоны с шарами-фонарями через 24 м
    for (let a = -len / 2 + 6; a < len / 2; a += 24) { const px = b.x + (X ? a : 0), pz = b.z + (X ? 0 : a); k.box('cream', px, b.h / 2 + 0.5, pz, X ? 2 : b.w + 1, b.h + 1, X ? b.d + 1 : 2); k.sphere('lampN', px, b.h + 1.9, pz, 0.6); }
  }
  // Арка «Завтра»: две бетонные ладони, солнце, перемычка с девизом
  const z = Wl.z1;
  for (const s of [-1, 1]) {
    k.box('concrete', W(s * 20), 15, z, 8, 30, 8, 0, 3); k.box('gold', W(s * 20), 30.2, z, 8.6, 0.4, 8.6);
    k.box('concrete', W(s * 15), 34, z, 4, 12, 5, 0, 3); k.add('concrete', new THREE.BoxGeometry(3.4, 14, 4.4), W(s * 10.5), 42, z, [0, 0, s * 0.62]);
    k.add('gold', new THREE.BoxGeometry(0.6, 9, 4.6), W(s * 7.5), 47, z, [0, 0, s * 0.9]);
    for (let i = 0; i < 3; i++) k.box('goldN', W(s * (19.5 + i * 0.01)), 6 + i * 8, z - 4.1, 0.25, 5, 0.2);
  }
  k.cyl('goldN', W(0), 47, z, 6, 1.2, 6, 40, [Math.PI / 2, 0, 0]); k.torus('cyan', W(0), 47, z, 7.4, 0.35, [0, 0, 0]);
  k.box('dark', W(0), 26, z, 32, 3, 3); k.box('gold', W(0), 27.7, z, 33, 0.4, 3.4);
  // турникеты: 12 стоек, три — зелёные; рама металлодетектора посередине
  for (let i = 0; i < 12; i++) { const x = -15 + i * (30 / 11); k.box('steel', W(x), 0.55, z, 0.5, 1.1, 1.4); k.box(i === 4 || i === 6 || i === 8 ? 'greenN' : 'redN', W(x), 1.15, z - 0.55, 0.3, 0.1, 0.1); }
  for (const s of [-1, 1]) k.box('dark', W(s * 1.6), 1.4, z - 2.2, 0.35, 2.8, 0.6); k.box('dark', W(0), 2.9, z - 2.2, 3.6, 0.35, 0.6); k.box('cyan', W(0), 2.7, z - 2.5, 3, 0.08, 0.08);
  // кассы снаружи, бюро Гида-7 и Сберкасса внутри (будки-ротонды)
  for (const [x, bz, m] of [[-30, 240, 'sky'], [30, 240, 'sky'], [-36, 214, 'mint'], [36, 214, 'mustard']] as [number, number, MK][]) {
    k.box(m, W(x), 1.4, bz, 7, 2.8, 4); k.box('glass', W(x), 2.2, bz + (bz > z ? 2.05 : -2.05), 6, 1.4, 0.05); k.box('white', W(x), 3.1, bz, 7.8, 0.4, 4.8); k.box('goldN', W(x), 3.35, bz, 6, 0.1, 0.1);
  }
  // технические ворота на севере (закрыты) и депо за ними
  k.box('shutter', W(-200), 4, Wl.z0 + 1.7, 12, 8, 0.3, 0, 2); k.box('mustard', W(-200), 8.3, Wl.z0 + 1.7, 13, 0.6, 0.5);
}

function makeProspect(k: Kit) {
  const r = rnd(5);
  // фонтаны: гранитные чаши, вода, чаша-ваза в центре
  for (const x of P.fountains) { k.cyl('cream', W(x), 0.4, 0, 7, 0.8, 7, 28); k.cyl('water', W(x), 0.72, 0, 6.4, 0.08, 6.4, 28); k.cyl('cream', W(x), 1.6, 0, 0.8, 2.4, 1.2, 12); k.cyl('gold', W(x), 2.9, 0, 1.8, 0.3, 0.6, 16); }
  // «Дружба»: большая чаша, скульптура на колонне — фигуры держат шар-атом
  const [dx, dz] = P.druzhba; k.cyl('cream', W(dx), 0.45, dz, 13, 0.9, 13, 36); k.cyl('water', W(dx), 0.82, dz, 12.3, 0.08, 12.3, 36);
  k.cyl('concrete', W(dx), 5, dz, 2.6, 10, 2.2, 16); k.sphere('gold', W(dx), 11.8, dz, 2.2); k.torus('gold', W(dx), 11.8, dz, 3.2, 0.12, [Math.PI / 2, 0, 0]); k.torus('gold', W(dx), 11.8, dz, 3.2, 0.12, [Math.PI / 2, 1.05, 0]); k.torus('gold', W(dx), 11.8, dz, 3.2, 0.12, [Math.PI / 2, -1.05, 0]);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; k.box('gold', W(dx + Math.cos(a) * 3.2), 10.6, dz + Math.sin(a) * 3.2, 0.7, 2.4, 0.5, -a); }
  // фонари-шары вдоль Проспекта и аллеи
  for (const x of PROSPECT_LAMPS) for (const s of [-1, 1]) { k.cyl('dark', W(x), 3, s * Pr.lamps, 0.12, 6, 0.18, 8); k.sphere('lampN', W(x), 6.3, s * Pr.lamps, 0.45); }
  for (const z of ALLEY_LAMPS) for (const s of [-1, 1]) { k.cyl('dark', W(s * 13), 3, z, 0.12, 6, 0.18, 8); k.sphere('lampN', W(s * 13), 6.3, z, 0.45); }
  // трамвайные пути (две колеи) и остановки-навесы
  for (const s of [-1, 1]) for (const o of [-0.72, 0.72]) k.box('steel', W(0), 0.05, s * Pr.tram + o, 560, 0.08, 0.12, 0, 4);
  // остановки: узкий навес между колеёй и тротуаром — ни трамвай, ни толпа сквозь него не идут
  for (const x of [-180, -60, 60, 180]) for (const s of [-1, 1]) { const z = s * (Pr.tram + 2.1); k.box('white', W(x + s * 30), 3, z, 8, 0.25, 1.4); for (const ox of [-3.5, 3.5]) k.cyl('steel', W(x + s * 30 + ox), 1.5, z + s * 0.5, 0.08, 3, 0.08, 8); k.box('glass', W(x + s * 30), 1.8, z + s * 0.62, 8, 2, 0.05); }
  // клумбы и скамьи
  for (const [x, s] of PROSPECT_BEDS) { k.box('cream', W(x), 0.3, s * Pr.beds, 3, 0.6, 1.4); k.box('canvasG', W(x), 0.68, s * Pr.beds, 2.6, 0.2, 1); }
  // плакаты «Завтра»: стелы на перекрёстке аллеи
  for (const s of [-1, 1]) { k.box('dark', W(s * 22), 4, 24, 0.8, 8, 3); k.box(s < 0 ? 'cyan' : 'pinkN', W(s * 22), 4, 24, 0.85, 7.4, 0.12); }
}

// ——— павильоны ———
function makePavilions(k: Kit) {
  // Шпиль Прогресса: стилобат ступенями, игла с рёбрами, шар с часами (шар и кольцо — отдельно, светятся)
  const S = P.spire;
  for (let i = 0; i < 3; i++) k.box(i ? 'cream' : 'concrete', W(S.x), (i + 0.5) * S.h / 3, S.z, S.w - i * 8, S.h / 3, S.d - i * 8, 0, 3);
  for (let i = 0; i < 8; i++) k.box('white', W(S.x - 16 + i * 4.6), S.h / 2 + 3, S.z + S.d / 2 - 12.5, 1.2, S.h - 2, 1.2);
  const segs = 8; for (let i = 0; i < segs; i++) { const h = S.towerH / segs, y = S.h + h * (i + 0.5), w = S.tower * (1 - i / segs * 0.62); k.box('white', W(S.x), y, S.z, w, h, w); k.box('gold', W(S.x), y + h / 2, S.z, w + 0.6, 0.35, w + 0.6); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('steel', W(S.x + sx * w / 2), y, S.z + sz * w / 2, 0.7, h, 0.7); }
  k.box('cyan', W(S.x), S.h + S.towerH / 2, S.z + S.tower / 2 + 0.05, 0.3, S.towerH - 12, 0.1);
  // вход в Шпиль: портал и ступени
  k.box('gold', W(S.x), 5, S.z + S.d / 2 + 0.6, 14, 0.5, 1.2); for (let i = 0; i < 4; i++) k.box('cream', W(S.x), 0.1 + i * 0.2, S.z + S.d / 2 + 2 - i * 0.6, 18, 0.2, 1.2);
  // «Космос»: корпус со стеклянным фасадом, купол, ракета на ферме
  const C = P.cosmos;
  k.box('dark', W(C.x), C.h / 2, C.z, C.w, C.h, C.d, 0, 3); k.box('glass', W(C.x), C.h / 2, C.z + C.d / 2 + 0.1, C.w - 6, C.h - 3, 0.1);
  for (let i = 0; i < 9; i++) k.box('gold', W(C.x - C.w / 2 + 3 + i * (C.w - 6) / 8), C.h / 2, C.z + C.d / 2 + 0.25, 0.3, C.h - 3, 0.3);
  k.sphere('glass', W(C.x), C.h, C.z, 14, true); k.torus('pinkN', W(C.x), C.h + 0.2, C.z, 14, 0.3, [Math.PI / 2, 0, 0]);
  k.box('pinkN', W(C.x), C.h - 1.2, C.z + C.d / 2 + 0.4, C.w - 4, 0.3, 0.2); k.box('cyan', W(C.x), 1.0, C.z + C.d / 2 + 0.4, C.w - 4, 0.2, 0.2);
  const [rx, rz] = P.rocket; k.box('concrete', W(rx), 2.5, rz, 14, 5, 14, 0, 3);
  k.cyl('white', W(rx), 5 + 20, rz, 3, 40, 3, 24); k.cyl('red', W(rx), 5 + 40 + 5, rz, 3, 10, 0.2, 24); k.cyl('red', W(rx), 5 + 12, rz, 3.05, 3, 3.05, 24);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.add('red', new THREE.BoxGeometry(0.4, 9, 5), W(rx + Math.cos(a) * 4.5), 9.5, rz + Math.sin(a) * 4.5, [0, -a, 0]); }
  for (const s of [-1, 1]) { k.box('steel', W(rx + s * 6.5), 22, rz, 0.6, 44, 0.6); k.box('steel', W(rx + s * 6.5), 22, rz + 2, 0.6, 44, 0.6); } for (let y = 8; y < 44; y += 6) k.box('steel', W(rx), y, rz + 1, 13.6, 0.3, 0.3);
  // «Изобилие»: барабан и стеклянный купол
  const I = P.izobilie; k.cyl('cream', W(I.x), 4, I.z, I.d / 2, 8, I.d / 2, 40); k.sphere('glass', W(I.x), 8, I.z, I.d / 2 - 1, true); k.torus('goldN', W(I.x), 8.2, I.z, I.d / 2 - 0.5, 0.25, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box('gold', W(I.x + Math.cos(a) * (I.d / 2 + 0.4)), 4, I.z + Math.sin(a) * (I.d / 2 + 0.4), 0.6, 8, 0.6, -a); }
  for (const s of [-1, 1]) k.box('cream', W(I.x + s * (I.w / 2 - 6)), 3, I.z, 8, 6, I.d - 8, 0, 3);
  // «Аврора»: театр с колоннадой и фронтоном
  const A = P.aurora; k.box('cream', W(A.x), A.h / 2, A.z - 4, A.w, A.h, A.d - 8, 0, 3);
  for (let i = 0; i < 10; i++) k.cyl('white', W(A.x - A.w / 2 + 4 + i * (A.w - 8) / 9), A.h / 2 - 1, A.z + A.d / 2 - 2, 1, A.h - 2, 1.1, 14);
  k.box('white', W(A.x), A.h - 0.5, A.z + A.d / 2 - 2, A.w, 1.2, 5); k.add('cream', new THREE.CylinderGeometry(0.01, A.w / 2, 7, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(1, 1, 0.8), W(A.x), A.h + 3, A.z + A.d / 2 - 2, [0, Math.PI / 2, 0]);
  for (let i = 0; i < 3; i++) k.box('cream', W(A.x), 0.1 + i * 0.2, A.z + A.d / 2 + 1 - i * 0.7, A.w - 6, 0.2, 1.4);
  // Колесо обозрения: ноги-фермы (обод с кабинами крутится отдельно)
  const Wh = P.wheel; for (const s of [-1, 1]) for (const f of [-1, 1]) k.add('steel', new THREE.BoxGeometry(0.9, 34, 0.9), W(Wh.x + s * 9 + f * 0.01), 16, Wh.z + f * 5, [f * 0.17, 0, -s * 0.27]);
  k.cyl('dark', W(Wh.x), Wh.r + 3, Wh.z, 1.2, 12, 1.2, 12, [Math.PI / 2, 0, 0]); k.box('pink', W(Wh.x), 1.5, Wh.z + 12, 6, 3, 4);
  // зал автоматов: ангар с полукруглой крышей
  const Au = P.automatics; k.box('cream', W(Au.x), 3, Au.z, Au.w, 6, Au.d, 0, 3); k.cyl('shutter', W(Au.x), 6, Au.z, Au.d / 2, Au.w, Au.d / 2, 24, [0, 0, Math.PI / 2]);
  k.box('glass', W(Au.x), 3, Au.z - Au.d / 2 - 0.1, Au.w - 10, 4.6, 0.1); k.box('goldN', W(Au.x), 6.2, Au.z - Au.d / 2 - 0.3, Au.w - 6, 0.25, 0.2);
  for (let i = 0; i < 12; i++) k.box(i % 3 === 0 ? 'pinkN' : i % 3 === 1 ? 'cyan' : 'goldN', W(Au.x - 33 + i * 6), 1.6, Au.z - Au.d / 2 - 0.25, 1.2, 2.2, 0.1);
  // депо и пневмопочта
  const D = P.depot; k.box('concrete', W(D.x), D.h / 2, D.z, D.w, D.h, D.d, 0, 3); for (let i = 0; i < 4; i++) k.box('shutter', W(D.x - 24 + i * 16), 3, D.z + D.d / 2 + 0.1, 10, 6, 0.2);
  for (let i = 0; i < 3; i++) k.cyl('glass', W(D.x + 20), D.h + 4, D.z - 10 + i * 8, 0.7, 60, 0.7, 10, [0, 0, Math.PI / 2]);
  // «Здоровье»: белый павильон с зелёным крестом
  const H = P.health; k.box('white', W(H.x), H.h / 2, H.z, H.w, H.h, H.d, 0, 3); k.box('greenN', W(H.x), H.h - 2.5, H.z + H.d / 2 + 0.15, 1.2, 4, 0.1); k.box('greenN', W(H.x), H.h - 2.5, H.z + H.d / 2 + 0.15, 4, 1.2, 0.1);
  // Парк Чудес: электродром, «Комета» (руина горок), тир, мороженое; карусель крутится отдельно
  const El = P.electrodrome; k.box('steel', W(El.x), 0.3, El.z, El.w, 0.6, El.d); for (const s of [-1, 1]) { k.box('dark', W(El.x), 3, El.z + s * El.d / 2, El.w, 0.3, 0.3); k.box('dark', W(El.x + s * El.w / 2), 3, El.z, 0.3, 0.3, El.d); }
  k.box('steel', W(El.x), El.h, El.z, El.w, 0.15, El.d); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl('steel', W(El.x + sx * El.w / 2), El.h / 2, El.z + sz * El.d / 2, 0.25, El.h, 0.25, 8);
  for (let i = 0; i < 7; i++) { const a = i * 0.9; k.box(i % 2 ? 'red' : 'blue', W(El.x - 12 + i * 4), 0.9, El.z + Math.sin(a) * 8, 2, 0.8, 1.4, a); }
  k.add('rust', new THREE.BoxGeometry(30, 1, 3), W(232), 7, 86, [0, 0, 0.12]); k.add('rust', new THREE.BoxGeometry(3, 1, 24), W(246), 5, 98, [0.2, 0, 0]);
  for (let i = 0; i < 6; i++) k.cyl('rust', W(220 + i * 5), 3.4, 86, 0.25, 6.8, 0.25, 8);
  k.box('canvasR', W(148), 2.9, 152, 12.6, 0.15, 4.6); k.box('planks', W(148), 1.1, 150.4, 12, 1.1, 0.8); k.box('pink', W(118), 1.5, 136, 4, 3, 4); k.sphere('mint', W(118), 3.4, 136, 1.4);
  // Квартал Будущего: домики с круглыми окнами, плоской крышей-козырьком и цветной дверью
  const doors: MK[] = ['red', 'blue', 'teal', 'mustard', 'pink', 'sky'];
  FUTURE_HOUSES.forEach(([x, z], i) => { const Hh = P.houses; k.box('white', W(x), Hh.h / 2, z, Hh.w, Hh.h, Hh.d, 0, 3); k.box(doors[i % doors.length], W(x), Hh.h + 0.2, z + 1, Hh.w + 2, 0.4, Hh.d + 3);
    k.box(doors[(i + 2) % doors.length], W(x - 3), 1.2, z + Hh.d / 2 + 0.05, 1.4, 2.4, 0.1); k.cyl('glass', W(x + 2.5), 3.4, z + Hh.d / 2 + 0.05, 1.3, 0.1, 1.3, 20, [Math.PI / 2, 0, 0]); k.torus('gold', W(x + 2.5), 3.4, z + Hh.d / 2 + 0.1, 1.35, 0.1);
    k.box('cream', W(x), 0.35, z + Hh.d / 2 + 4, Hh.w, 0.7, 0.2); });
}

// ——— Сто первый километр ———
function makeSlum(k: Kit) {
  const r = rnd(101), walls: MK[] = ['iron', 'rust', 'planks', 'iron', 'shutter'];
  // лачуги: ряд из 2–4 клетушек из жести и досок, у каждой своя крыша-скат
  for (const [x, z, w, d, h] of SLUM_SHACKS) {
    const n = Math.max(2, Math.round(w / 7)), cw = w / n;
    for (let i = 0; i < n; i++) { const cx = x - w / 2 + cw * (i + 0.5), hh = h * (0.85 + r() * 0.3), m = walls[Math.floor(r() * walls.length)];
      k.box(m, W(cx), hh / 2, z, cw - 0.1, hh, d, 0, 2); k.add(r() < 0.5 ? 'iron' : 'rust', new THREE.BoxGeometry(cw + 0.5, 0.12, d + 1.2), W(cx), hh + 0.3, z, [r() < 0.5 ? 0.18 : -0.18, 0, 0]);
      k.box('dark', W(cx + (r() - 0.5) * cw * 0.4), 1, z + d / 2 + 0.03, 1, 2, 0.06); if (r() < 0.4) k.box('canvasR', W(cx), 2.2, z + d / 2 + 1, cw * 0.8, 0.06, 2); }
  }
  // Толкучка: лотки под тентами
  TOLK_STALLS.forEach(([x, z], i) => { k.box('planks', W(x), 0.55, z, 5, 1.1, 3); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('steel', W(x + sx * 2.4), 1.3, z + sz * 1.4, 0.06, 2.6, 0.06, 6); k.add(i % 2 ? 'canvasR' : 'canvasG', new THREE.BoxGeometry(5.6, 0.06, 3.6), W(x), 2.65, z, [0.12, 0, 0]); });
  // бар «Сто грамм»: лежачий барабан бетономешалки с прорезанной дверью и кабина грузовика
  const B = P.bar; k.cyl('rust', W(B.x), B.h / 2, B.z, B.d / 2 + 0.5, B.w, B.d / 2 - 0.5, 20, [0, 0, Math.PI / 2]); for (let i = 0; i < 4; i++) k.torus('steel', W(B.x - 6 + i * 4), B.h / 2, B.z, B.d / 2 + 0.6, 0.18, [0, Math.PI / 2, 0]);
  k.box('dark', W(B.x), 1.2, B.z - B.d / 2 - 0.2, 1.6, 2.4, 0.4); k.box('red', W(B.x + B.w / 2 + 2.5), 1.8, B.z, 4, 3.6, B.d - 1); k.box('goldN', W(B.x), 3.3, B.z - B.d / 2 - 0.35, 4, 0.1, 0.1);
  // Яма: арена из покрышек и сетки, прожектора на мачтах
  const Y = P.yama; for (const [mx, mz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.cyl('steel', W(Y.x + mx * (Y.s / 2 + 2)), 5, Y.z + mz * (Y.s / 2 + 2), 0.18, 10, 0.18, 8); k.box('lampN', W(Y.x + mx * (Y.s / 2 + 2)), 10.2, Y.z + mz * (Y.s / 2 + 2), 1.4, 0.6, 0.6); }
  k.ground('dirt', W(Y.x - Y.s / 2), Y.z - Y.s / 2, W(Y.x + Y.s / 2), Y.z + Y.s / 2, 0.03);
  for (const b of PLATEAU_BOXES) if (b.kind === 'fence') { k.box('steel', b.x, b.h / 2, b.z, Math.max(b.w, 0.08), b.h, Math.max(b.d, 0.08)); const X = b.w > b.d, len = X ? b.w : b.d; for (let a = -len / 2; a <= len / 2; a += 3) k.cyl('dark', b.x + (X ? a : 0), b.h / 2 + 0.2, b.z + (X ? 0 : a), 0.07, b.h + 0.4, 0.07, 6); }
  // труба коллектора на краю Котлована (выход канализации)
  k.cyl('concrete', W(P.pipe[0]), 1.6, P.pipe[1], 1.8, 7, 1.8, 18, [Math.PI / 2, 0, 0], true); k.cyl('black', W(P.pipe[0]), 1.6, P.pipe[1] - 3.4, 1.6, 0.05, 1.6, 18, [Math.PI / 2, 0, 0]);
  // клиника Ады, часовня, штаб Гвоздя (контейнеры)
  const Cl = P.clinic; k.box('cream', W(Cl.x), Cl.h / 2, Cl.z, Cl.w, Cl.h, Cl.d); k.box('redN', W(Cl.x), Cl.h - 1, Cl.z - Cl.d / 2 - 0.1, 0.6, 2, 0.1); k.box('redN', W(Cl.x), Cl.h - 1, Cl.z - Cl.d / 2 - 0.1, 2, 0.6, 0.1);
  const Ch = P.chapel; k.box('planks', W(Ch.x), Ch.h / 2, Ch.z, Ch.w, Ch.h, Ch.d, 0, 2); k.cyl('planks', W(Ch.x), Ch.h + 3, Ch.z - Ch.d / 2 + 3, 2.2, 6, 2.2, 8); k.sphere('gold', W(Ch.x), Ch.h + 6.5, Ch.z - Ch.d / 2 + 3, 1.6);
  const G = P.gvozd; for (let i = 0; i < 3; i++) k.box(i === 1 ? 'blue' : 'rust', W(G.x - 6 + i * 6), G.h / 4 + (i === 1 ? G.h / 2 : 0), G.z, 5.8, G.h / 2, G.d, 0, 2); k.box('rust', W(G.x), G.h / 4, G.z, 5.8, G.h / 2, G.d);
  // станция «Выставка», эстакада монорельса до края плато, караванный двор
  const St = P.station; k.box('concrete', W(St.x), St.h / 2, St.z, St.w, St.h, St.d, 0, 3); k.box('white', W(St.x), St.h + 0.4, St.z, St.w + 4, 0.8, St.d + 6);
  k.box('glass', W(St.x), 3, St.z - St.d / 2 - 0.1, St.w - 8, 4, 0.1); k.box('cyan', W(St.x), St.h - 1, St.z - St.d / 2 - 0.2, St.w - 6, 0.2, 0.2);
  k.box('concrete', W((P.edge.x0 + St.x) / 2 - 8), P.rail.h + 0.6, P.rail.z, St.x - P.edge.x0 + 4, 1.2, 2.4, 0, 3); k.box('steel', W((P.edge.x0 + St.x) / 2 - 8), P.rail.h + 1.5, P.rail.z, St.x - P.edge.x0 + 4, 0.6, 0.8);
  for (const x of RAIL_PILLARS) k.box('concrete', W(x), P.rail.h / 2, P.rail.z, 2.2, P.rail.h, 2.2, 0, 3);
  k.box('white', W(St.x - 4), P.rail.h + 2.4, P.rail.z + 0.2, 14, 3, 3); k.box('blue', W(St.x - 4), P.rail.h + 2.4, P.rail.z + 1.75, 14, 1, 0.1);   // вагон «Стрелы» у платформы
  for (const [x, z] of CARAVANS) { k.box('planks', W(x), 1.4, z, 7, 2.2, 3); k.cyl('canvasR', W(x), 2.6, z, 1.6, 7, 1.6, 10, [0, 0, Math.PI / 2], true); for (const s of [-1, 1]) k.cyl('dark', W(x + s * 2.4), 0.55, z + 1.6, 0.55, 0.15, 0.55, 12, [Math.PI / 2, 0, 0]); }
  // дым и свет: бочки-жаровни вдоль улицы
  for (const x of FIRE_BARRELS) { k.cyl('rust', W(x), 0.5, P.road.z - 9, 0.45, 1, 0.45, 12); k.cyl('goldN', W(x), 1.02, P.road.z - 9, 0.38, 0.05, 0.38, 10); }
}

// ——— то, что движется: колесо, карусель, трамвай, фонтанные струи, вывески ———
function Movers() {
  const wheel = useRef<THREE.Group>(null!), carousel = useRef<THREE.Group>(null!), tram = useRef<THREE.Group>(null!), tram2 = useRef<THREE.Group>(null!), jets = useRef<THREE.Group>(null!), orb = useRef<THREE.Group>(null!);
  const M = MT();
  const wheelParts = useMemo(() => { const k = new Kit(), R = P.wheel.r;
    k.torus('steel', 0, 0, 0, R, 0.35); k.torus('steel', 0, 0, 2.4, R, 0.35); k.torus('pinkN', 0, 0, 1.2, R + 0.4, 0.15);
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; k.add('steel', new THREE.BoxGeometry(0.25, R, 0.25), Math.cos(a) * R / 2, Math.sin(a) * R / 2, 1.2, [0, 0, a - Math.PI / 2]); }
    return k.meshes(); }, []);
  const cabins = useMemo(() => Array.from({ length: 18 }, (_, i) => i / 18 * Math.PI * 2), []);
  const carParts = useMemo(() => { const k = new Kit(); k.cyl('pink', 0, 0.3, 0, 7.6, 0.6, 7.6, 32); k.cyl('gold', 0, 2, 0, 0.5, 4, 0.5, 12); k.cyl('canvasR', 0, 4.3, 0, 0.3, 1.6, 8, 24);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.cyl('gold', Math.cos(a) * 5.6, 2, Math.sin(a) * 5.6, 0.06, 4, 0.06, 6); k.box(i % 2 ? 'white' : 'sky', Math.cos(a) * 5.6, 1.4, Math.sin(a) * 5.6, 0.5, 1, 1.6, -a); } return k.meshes(); }, []);
  const tramParts = useMemo(() => { const k = new Kit(); k.box('red', 0, 1.6, 0, 9, 2.4, 2.4); k.box('cream', 0, 3, 0, 9.2, 0.5, 2.5); k.box('glass', 0, 2.1, 1.22, 8, 1, 0.05); k.box('glass', 0, 2.1, -1.22, 8, 1, 0.05); k.box('dark', 0, 0.35, 0, 8, 0.5, 2); k.cyl('steel', 0, 4.1, 0, 0.05, 1.8, 0.05, 6, [0.5, 0, 0]); return k.meshes(); }, []);
  const tram2Parts = useMemo(() => tramParts.map(m => m.clone()), [tramParts]);
  const clock = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#f3e9c8'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = '#2a2a2a'; g.lineWidth = 6;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); g.lineTo(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116); g.stroke(); }
    const hand = (a: number, l: number, w: number) => { g.lineWidth = w; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l); g.stroke(); };
    const [hh, mm] = ZAVTRA.frozenClock.split(':').map(Number); hand((hh % 12 + mm / 60) / 12 * Math.PI * 2, 64, 10); hand(mm / 60 * Math.PI * 2, 96, 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, []);
  useFrame(({ clock: c }, dt) => {
    const t = c.elapsedTime, dark = net.legends.flags.opening_outcome === 'blackout';
    if (!dark) { wheel.current.rotation.z += dt * 0.05; carousel.current.rotation.y += dt * 0.5; orb.current.rotation.y = t * 0.3; }
    const L = 540, a = ((t * 7) % L) - L / 2, b = L / 2 - ((t * 7 + 270) % L);
    tram.current.position.x = W(a); tram2.current.position.x = W(b);
    jets.current.children.forEach((j, i) => { j.scale.y = 0.8 + Math.sin(t * 3 + i) * 0.2; });
  });
  const S = P.spire, top = S.h + S.towerH;
  return (
    <>
      <group ref={wheel} position={[W(P.wheel.x), P.wheel.r + 3, P.wheel.z - 1.2]}>
        {wheelParts.map((m, i) => <primitive key={i} object={m} />)}
        {cabins.map((a, i) => <mesh key={i} position={[Math.cos(a) * P.wheel.r, Math.sin(a) * P.wheel.r - 1.4, 1.2]} material={i % 3 ? M.sky : M.pink} castShadow><boxGeometry args={[1.8, 2.2, 1.8]} /></mesh>)}
      </group>
      <group ref={carousel} position={[W(P.carousel[0]), 0, P.carousel[1]]}>{carParts.map((m, i) => <primitive key={i} object={m} />)}</group>
      <group ref={tram} position={[W(0), 0, -Pr.tram]}>{tramParts.map((m, i) => <primitive key={i} object={m} />)}</group>
      <group ref={tram2} position={[W(0), 0, Pr.tram]} rotation-y={Math.PI}>{tram2Parts.map((m, i) => <primitive key={i} object={m} />)}</group>
      <group ref={jets}>
        {[...P.fountains.map(x => [x, 0, 3.4]), [P.druzhba[0] + 7, P.druzhba[1], 4], [P.druzhba[0] - 7, P.druzhba[1], 4], [P.druzhba[0], P.druzhba[1] + 7, 4], [P.druzhba[0], P.druzhba[1] - 7, 4]].map(([x, z, h], i) =>
          <mesh key={i} position={[W(x), 0.8 + h / 2, z]} material={M.water}><cylinderGeometry args={[0.12, 0.35, h, 8, 1, true]} /></mesh>)}
      </group>
      {/* шар Шпиля с часами 09:47 и неоновое кольцо */}
      <group ref={orb} position={[W(S.x), top + 6, S.z]}>
        <mesh material={M.gold}><sphereGeometry args={[6, 32, 20]} /></mesh>
        <mesh rotation-x={Math.PI / 2}><torusGeometry args={[9, 0.35, 8, 64]} /><primitive object={M.cyan} attach="material" /></mesh>
      </group>
      <mesh position={[W(S.x), top + 6, S.z + 6.05]}><circleGeometry args={[4.2, 32]} /><meshStandardMaterial map={clock} emissive="#ffe9b0" emissiveMap={clock} emissiveIntensity={0.5} /></mesh>
      <pointLight position={[W(S.x), top + 6, S.z + 10]} color="#ffd98a" intensity={60} distance={60} decay={1.6} />
    </>
  );
}

function Signs() {
  const S = P.spire, C = P.cosmos, A = P.aurora, I = P.izobilie, Au = P.automatics, z = P.wall.z1;
  return (
    <>
      <Sign text="ЗАВТРА НАСТУПИЛО!" sub="ВЫСТАВКА «ЗАВТРА-2077» · ВХОД ПО БИЛЕТАМ" pos={[W(0), 26, z + 1.6]} w={30} color="#ffe38a" bg="#141a26" />
      <Sign text="ЗАВТРА НАСТУПИЛО!" sub="ВЫ — В БУДУЩЕМ, ТОВАРИЩИ" pos={[W(0), 26, z - 1.6]} rot={Math.PI} w={30} color="#ffe38a" bg="#141a26" />
      <Sign text="ПРАВИЛА ПОСЕЩЕНИЯ" sub="1. Оружие — в камеру хранения · 2. Не драться · 5. Закрыто с 23:00" pos={[W(-8), 3.4, z + 6]} w={7} color="#38e8ff" bg="#0d1520" />
      <Sign text="КАССА" sub="Суточный билет: 100 крышек / 25 жетонов" pos={[W(-30), 3.9, 242.6]} w={5} />
      <Sign text="КАССА" sub="Почётный посетитель — 2 000 крышек" pos={[W(30), 3.9, 242.6]} w={5} />
      <Sign text="СПРАВОЧНОЕ БЮРО" sub="Робот Гид-7 · экскурсии" pos={[W(-36), 3.9, 216.6]} w={5.4} color="#9affd8" bg="#0d1a18" />
      <Sign text="СБЕРКАССА" sub="обмен крышек на жетоны" pos={[W(36), 3.9, 216.6]} w={5.4} />
      <Sign text="КОСМОС" sub="КАЗИНО · РУЛЕТКА · ОЧКО · КОСТИ" pos={[W(C.x), C.h + 3.4, C.z + C.d / 2 + 0.6]} w={24} color="#ff6fb8" bg="#1a0d18" />
      <Sign text="ШПИЛЬ ПРОГРЕССА" sub="ДИРЕКЦИЯ ВЫСТАВКИ · ЛИФТ НА 60 ЭТАЖЕЙ" pos={[W(S.x), S.h + 1.4, S.z + S.d / 2 - 7.4]} w={16} color="#ffe38a" bg="#141a26" />
      <Sign text="АВРОРА" sub="ТЕАТР · СЕГОДНЯ: «ЗАВТРА — ЭТО МЫ»" pos={[W(A.x), A.h + 1.2, A.z + A.d / 2 + 0.8]} w={18} color="#ffd0e0" bg="#2a1420" />
      <Sign text="ИЗОБИЛИЕ" sub="УНИВЕРМАГ ДОСТАТКА" pos={[W(I.x), 7, I.z + I.d / 2 + 0.6]} w={14} color="#9dff8a" bg="#10200c" />
      <Sign text="ИГРОВЫЕ АВТОМАТЫ" sub="«СПУТНИК» · «ЭЛЕКТРОИППОДРОМ»" pos={[W(Au.x), 8.6, Au.z - Au.d / 2 - 0.4]} rot={Math.PI} w={20} color="#ffe38a" bg="#141a26" />
      <Sign text="ПАРК ЧУДЕС" sub="КАРУСЕЛЬ · ЭЛЕКТРОДРОМ · ТИР" pos={[W(120), 5, 44]} rot={Math.PI} w={10} color="#38e8ff" bg="#0d1520" />
      <Sign text="КВАРТАЛ БУДУЩЕГО" sub="образцовые дома для образцовых семей" pos={[W(30), 4, -127]} w={9} />
      <Sign text="ЗДОРОВЬЕ" sub="павильон медицины" pos={[W(P.health.x), P.health.h + 1.4, P.health.z + P.health.d / 2 + 0.4]} w={12} color="#9dff8a" bg="#10200c" />
      <Sign text="СТАНЦИЯ «ВЫСТАВКА»" sub="монорельс «Стрела»" pos={[W(P.station.x), P.station.h - 2.6, P.station.z - P.station.d / 2 - 0.3]} rot={Math.PI} w={12} color="#38e8ff" bg="#0d1520" />
      <Sign text="СТО ГРАММ" sub="бар · слухи · сто грамм и огурец" pos={[W(P.bar.x), P.bar.h + 0.8, P.bar.z - P.bar.d / 2 - 0.6]} rot={Math.PI} w={7} color="#ffb347" bg="#1a0f06" />
      <Sign text="ТОЛКУЧКА" sub="меняем всё на всё" pos={[W(P.tolkuchka.x), 4.2, P.tolkuchka.z - 26]} rot={Math.PI} w={8} color="#ffb347" bg="#1a0f06" />
      <Sign text="ЯМА" sub="бои по пятницам" pos={[W(P.yama.x - P.yama.s / 2 - 1), 3.4, P.yama.z]} rot={-Math.PI / 2} w={5} color="#ff6a4a" bg="#1a0806" />
      <Sign text="СТО ПЕРВЫЙ КИЛОМЕТР" sub="до Выставки — рукой подать" pos={[W(-326), 4, 280]} rot={Math.PI / 2} w={9} color="#ffb347" bg="#1a0f06" />
    </>
  );
}

/** Невидимые коробки для луча камеры: за павильоном камера не проваливается внутрь */
function Colliders() {
  const m = useMemo(() => {
    const gs = PLATEAU_BOXES.filter(b => b.kind !== 'bound' && b.kind !== 'water' && b.kind !== 'fence' && b.h > 2.5).map(b => { const g = new THREE.BoxGeometry(b.w, b.h, b.d); g.translate(b.x, b.h / 2, b.z); return g; });
    return new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ visible: false }));
  }, []);
  return <primitive object={m} />;
}

// ——— толпа ———
interface Walker { loop: number; off: number; sp: number; lat: number; inside: boolean; color: THREE.Color }
const LOOPS = CROWD_LOOPS.map(l => { const pts = l.pts, seg: number[] = []; let len = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; seg.push(Math.hypot(b[0] - a[0], b[1] - a[1])); len += seg[i]; } return { ...l, seg, len }; });
const CLOTH = ['#8a6a4a', '#4b5a6a', '#6a4a5a', '#3f5f4f', '#9a8a6a', '#5a5a5a', '#a0522d', '#2f4f6f', '#7a7a3a', '#b8a888'];
const WALKERS: Walker[] = (() => { const r = rnd(2077), out: Walker[] = []; LOOPS.forEach((l, li) => { for (let i = 0; i < l.n; i++) out.push({ loop: li, off: (i + r() * 0.8) / l.n, sp: (0.9 + r() * 0.6) * (r() < 0.5 ? 1 : -1), lat: (r() - 0.5) * 3.2, inside: l.inside, color: new THREE.Color(CLOTH[Math.floor(r() * CLOTH.length)]) }); }); return out; })();
/** Где прохожий в момент t (местные координаты): позиция и направление */
function walkerAt(w: Walker, t: number, out: { x: number; z: number; yaw: number }) {
  const l = LOOPS[w.loop]; let s = ((w.off * l.len + w.sp * t) % l.len + l.len) % l.len, i = 0;
  while (s > l.seg[i] && i < l.seg.length - 1) s -= l.seg[i++];
  const a = l.pts[i], b = l.pts[(i + 1) % l.pts.length], f = s / Math.max(0.01, l.seg[i]), dx = (b[0] - a[0]) / l.seg[i], dz = (b[1] - a[1]) / l.seg[i];
  out.x = a[0] + (b[0] - a[0]) * f - dz * w.lat; out.z = a[1] + (b[1] - a[1]) * f + dx * w.lat; out.yaw = Math.atan2(dx * Math.sign(w.sp), dz * Math.sign(w.sp));
}
const NEAR = 50, SLOTS = 10;
const crowd = { x: new Float32Array(WALKERS.length), z: new Float32Array(WALKERS.length), yaw: new Float32Array(WALKERS.length), on: new Uint8Array(WALKERS.length), slot: new Int16Array(SLOTS).fill(-1) };
/** Силуэт прохожего вдали: ноги, корпус, голова — низкополигонный, цвет одежды — на экземпляр */
function silhouette() {
  const parts = [new THREE.CylinderGeometry(0.09, 0.08, 0.85, 6).translate(-0.1, 0.43, 0), new THREE.CylinderGeometry(0.09, 0.08, 0.85, 6).translate(0.1, 0.43, 0),
    new THREE.CylinderGeometry(0.2, 0.16, 0.65, 8).translate(0, 1.18, 0), new THREE.SphereGeometry(0.12, 8, 6).translate(0, 1.64, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5).translate(-0.25, 1.15, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5).translate(0.25, 1.15, 0)];
  return mergeGeometries(parts.map(g => g.toNonIndexed()));
}
function Crowd() {
  const im = useMemo(() => { const m = new THREE.InstancedMesh(silhouette(), new THREE.MeshStandardMaterial({ roughness: 0.9 }), WALKERS.length); WALKERS.forEach((w, i) => m.setColorAt(i, w.color)); m.castShadow = false; m.raycast = noRay; m.frustumCulled = false; return m; }, []);
  const tmp = useMemo(() => ({ o: { x: 0, z: 0, yaw: 0 }, m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), e: new THREE.Euler() }), []);
  const next = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, night = isBetween(net.worldTimeNow(), '23:00', '07:00'), mx = net.me.x - X0, mz = net.me.z;
    let n = 0;
    WALKERS.forEach((w, i) => {
      walkerAt(w, t, tmp.o); const on = !(night && w.inside); crowd.x[i] = tmp.o.x; crowd.z[i] = tmp.o.z; crowd.yaw[i] = tmp.o.yaw; crowd.on[i] = on ? 1 : 0;
      if (!on || crowd.slot.includes(i)) return;
      tmp.p.set(W(tmp.o.x), Math.abs(Math.sin(t * 6 + i)) * 0.05, tmp.o.z); tmp.q.setFromEuler(tmp.e.set(0, tmp.o.yaw, 0)); tmp.s.setScalar(0.95 + (i % 7) * 0.02);
      im.setMatrixAt(n, tmp.m.compose(tmp.p, tmp.q, tmp.s)); im.setColorAt(n, w.color); n++;
    });
    im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    // раз в 0,3 с: ближайшие прохожие получают настоящих персонажей (кто ушёл дальше — отдаёт место)
    if (t < next.current) return; next.current = t + 0.3;
    const d2 = (i: number) => (crowd.x[i] - mx) ** 2 + (crowd.z[i] - mz) ** 2;
    for (let s = 0; s < SLOTS; s++) { const i = crowd.slot[s]; if (i >= 0 && (!crowd.on[i] || d2(i) > (NEAR + 6) ** 2)) crowd.slot[s] = -1; }
    const want = WALKERS.map((_, i) => i).filter(i => crowd.on[i] && !crowd.slot.includes(i) && d2(i) < NEAR * NEAR).sort((a, b) => d2(a) - d2(b));
    for (let s = 0; s < SLOTS && want.length; s++) if (crowd.slot[s] < 0) crowd.slot[s] = want.shift()!;
  });
  return <primitive object={im} />;
}
const LOOKS: Look[] = Array.from({ length: SLOTS }, (_, i) => ({ ...randomLook(), num: '', dirt: 0.1 + (i % 4) * 0.15 }));
const EXTRA = { bracelet: false, weapon: false };
/** Один из ближних прохожих — настоящий персонаж; кого он изображает, решает Crowd */
function Passer({ slot }: { slot: number }) {
  const ch = useCharacter(LOOKS[slot], 'walk', EXTRA);
  const g = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    if (!ch || !g.current) return; const i = crowd.slot[slot]; g.current.visible = i >= 0; if (i < 0) return;
    g.current.position.set(W(crowd.x[i]), 0, crowd.z[i]); ch.root.rotation.y = crowd.yaw[i];
    if (ch.anim !== 'walk') ch.play('walk', { fade: 0.2 }); ch.update(dt);
  });
  return <group ref={g} visible={false}>{ch && <primitive object={ch.root} />}</group>;
}

// ——— роботы Выставки: постовые ПС-4 у Арки и уборщики «Метёлка» на Проспекте ———
function Robots() {
  const M = MT(), heads = useRef<THREE.Group[]>([]), sweepers = useRef<THREE.Group[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    heads.current.forEach((h, i) => { if (h) h.rotation.y = Math.sin(t * 0.6 + i * 2) * 0.9; });
    sweepers.current.forEach((g, i) => { if (!g) return; const L = 520, s = ((t * 0.9 + i * 170) % L), back = Math.floor((t * 0.9 + i * 170) / L) % 2 === 1, x = back ? 260 - s : -260 + s;
      g.position.set(W(x), 0, i % 2 ? 9.5 : -9.5); g.rotation.y = back ? -Math.PI / 2 : Math.PI / 2; g.children[1].rotation.y = t * 8; });
  });
  const post = (x: number, z: number, i: number, face: number) => (
    <group key={i} position={[W(x), 0, z]} rotation-y={face}>
      <mesh position-y={0.9} material={M.dark} castShadow><cylinderGeometry args={[0.45, 0.6, 1.8, 14]} /></mesh>
      <mesh position-y={1.95} material={M.gold}><cylinderGeometry args={[0.5, 0.5, 0.25, 14]} /></mesh>
      <group position-y={2.35} ref={el => { if (el) heads.current[i] = el; }}>
        <mesh material={M.steel} castShadow><sphereGeometry args={[0.42, 16, 12]} /></mesh>
        <mesh position={[0, 0.02, 0.36]} material={M.redN}><boxGeometry args={[0.5, 0.1, 0.1]} /></mesh>
      </group>
      <mesh position={[0, 3.2, 0]} material={M.dark}><cylinderGeometry args={[0.03, 0.03, 1.2, 4]} /></mesh>
    </group>
  );
  return (
    <>
      {post(-9, 224, 0, Math.PI)}{post(9, 224, 1, Math.PI)}{post(-24, 236, 2, 0)}{post(24, 236, 3, 0)}
      {[0, 1, 2].map(i => (
        <group key={i} ref={el => { if (el) sweepers.current[i] = el; }}>
          <mesh position-y={0.55} material={M.mint} castShadow><boxGeometry args={[0.9, 0.7, 1.3]} /></mesh>
          <mesh position={[0, 0.12, 0.7]} material={M.dark}><cylinderGeometry args={[0.35, 0.35, 0.12, 10]} /></mesh>
          <mesh position={[0, 1.1, -0.2]} material={M.cyan}><sphereGeometry args={[0.14, 8, 6]} /></mesh>
        </group>
      ))}
    </>
  );
}

// ——— готовые CC0-предметы: фонари, бочки, ящики, покрышки, отбойники ———
function Props() {
  const r = rnd(9);
  const lamps: InstP[] = [], barrels: InstP[] = [], tyres: InstP[] = [], crates: InstP[] = [], barriers: InstP[] = [], benches: InstP[] = [], plants: InstP[] = [];
  for (const x of SLUM_LAMPS) lamps.push([W(x), P.road.z + 9.5, 0]);
  for (const [x, z, ry] of SLUM_BARRELS) barrels.push([W(x), z, ry]);
  for (let a = 0; a < Math.PI * 2; a += 0.35) tyres.push([W(P.yama.x + Math.cos(a) * (P.yama.s / 2 - 1.2)), P.yama.z + Math.sin(a) * (P.yama.s / 2 - 1.2), a]);
  for (const [x, z] of TOLK_STALLS) { crates.push([W(x - 1.5), z + 2.1, r() * 3]); if (r() < 0.6) crates.push([W(x + 1.6), z + 2.2, r() * 3]); }
  for (let i = 0; i < 8; i++) barriers.push([W(-338 + i * 2.4), 296, 0]);
  for (const [x, s] of PROSPECT_BENCHES) benches.push([W(x), s * Pr.beds, s < 0 ? 0 : Math.PI]);
  for (const z of ALLEY_PLANTS) plants.push([W(-11), z, 0, 1.6], [W(11), z, 0, 1.6]);
  return <>
    <Inst name="street_lamp_01" list={lamps} /><Inst name="Barrel_01" list={barrels} /><Inst name="old_tyre" list={tyres} />
    <Inst name="wooden_military_crate" list={crates} /><Inst name="concrete_road_barrier" list={barriers} /><Inst name="wooden_picnic_table" list={benches} /><Inst name="potted_plant_02" list={plants} />
  </>;
}

/** Свет Выставки: неон Арки, фонари Проспекта, прожектора Ямы — в бюджет ламп попадут ближайшие */
function Lights() {
  const L: [number, number, number, string, number][] = [[0, 12, 236, '#ffd98a', 40], [0, 10, 220, '#9ff0ff', 26], [-110, 6, -52, '#ff6fb8', 30], [0, 8, -58, '#ffe38a', 30], [110, 6, -52, '#ffd0e0', 22],
    [-170, 5, 76, '#ffe38a', 22], [0, 6, 110, '#cfeeff', 22], [40, 9, 405, '#ffe8c4', 30], [-130, 4, 384, '#ffb347', 16], [-60, 4, 335, '#ffb347', 16], [-230, 6, 304, '#9ff0ff', 18], [-322, 4, 288, '#ffb347', 14]];
  return <>{L.map(([x, y, z, c, k], i) => <pointLight key={i} position={[W(x), y, z]} color={c} intensity={k} distance={30} decay={1.6} />)}</>;
}

/** Весь город. Монтируется, когда герой подходит к восточному краю долины (≥ 820 м) — дальше остаётся */
export function Plateau() {
  const [ready, setReady] = useState(false);
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { if (!ready && net.me.x > 820) setReady(true); if (g.current) g.current.visible = inPlateau(net.me.x); });
  const ground = useMemo(() => makeGround, []), wall = useMemo(() => makeWall, []), pros = useMemo(() => makeProspect, []), pav = useMemo(() => makePavilions, []), slum = useMemo(() => makeSlum, []);
  if (!ready) return <group ref={g} />;
  return (
    <group ref={g} name="plateau">
      <Built make={ground} /><Built make={wall} /><Built make={pros} /><Built make={pav} /><Built make={slum} />
      <Movers /><Signs /><Colliders /><Crowd /><Robots /><Props /><Lights />
      {Array.from({ length: SLOTS }, (_, i) => <Passer key={i} slot={i} />)}
    </group>
  );
}
/** Долина (Surface) не рисуется, пока герой на плато: они в полутора километрах и друг друга не видят */
export function OffPlateau({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { if (g.current) g.current.visible = !inPlateau(net.me.x); });
  return <group ref={g}>{children}</group>;
}
