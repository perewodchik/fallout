// Сто первый километр, второй заход (19.12.2026, баги #110–#126): асфальт улицы с бордюрами, ямами и латками, бетонные плиты площади
// перед Арки и брусчатка под турникетами, касса с окошком и кассиршей, указатели на столбах, щит правил на стойках, лотки барахольщиков,
// лачуги из листов на каркасе с проёмами и обжитыми клетушками, кочки и щебень, скальный край плато и дальние хребты за ним.
// Раскладка и столкновения — packages/shared/src/legends/slums.ts и slumRooms.ts (одно описание для вида и сервера).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { bySize, trimFar } from './geoDetail';
import * as THREE from 'three';
import { PLATEAU, PLATEAU_X0, ARCH_KASSY, CARAVANS, ALL_SHACKS, SLUM_FENCES, fenceSpans, SLUM_FRONT, SLUM_SHOPS, SLUM_FRONT_Z, LIDA_SHACK, houseDoorDx, houseRoom, shopCounter, shopThings, shopWalk, SHOP_FLOOR, slumFrontH, SLUM_ROAD, ARCH_PLAZA, ROAD_HOLES, SERP_POINTERS, POINTER_Z, RULES_SIGN, BAR, SLUM_BUMPS, ARCH_VENDORS, SLUM_POOR, vendorStall, KASSA, shackCells, shackFurniture, shackCellAt, type ShackCell, SLUM_GUIDES, GUIDE_H, guideY, TURN_ROTORS, TURNSTILES, turnstileX, rideTime, TOP_STATION_PLAT, TOP_STATION_STAIRS, SERP_GATE_Z, SLUM_DEEP_LAMPS, SLUM_DEEP_FIRES, SLUM_DEEP_BENCHES, SLUM_YARD } from '@db/shared';
import { Kit, MT, W, rnd, noRay, std, clothGeo, type MK } from './PlateauKit';
import { Fire, type Hearth } from './Fire';
import { makeMonorailCar } from './MonorailTrain';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pbr } from './pbr';
import { Inst, Sign, type P as InstP } from './Surface';
import { SKY } from './Sky';
import { PAL } from './style/palette';
import { net } from './net';
import { useCharacter } from './char/useCharacter';
import { wastelandLook } from './SlumStreet';

const P = PLATEAU;
// ——— свои материалы района (общие PlateauKit не трогаем: их же правит поток «графика») ———
const pale = (c: string, k: number) => '#' + new THREE.Color(c).lerp(new THREE.Color(1, 1, 1), k).getHexString();
const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
function makeSlumMats() {
  return {
    // бетонные плиты площади и тротуара, гранитная брусчатка у турникетов, щебень обочины, пыльный суглинок кочек
    slab: pbr('concrete_panel', 3, { color: pale(PAL.concrete, 0.45) }), cobble: pbr('cobblestone', 1.4, { color: pale(PAL.concrete, 0.3) }),
    gravel: pbr('gravel_fine', 1.6, { color: pale(PAL.sand, 0.35) }), loam: pbr('cracked_mud', 4, { color: pale(PAL.sand, 0.25) }),
    // латка на асфальте темнее старого полотна; разметка выгорела до крема; лужа — тёмная гладкая вода
    patch: pbr('asphalt_cracked', 3), paint: std({ color: pale(PAL.cream, 0.2), roughness: 0.9 }),
    puddle: std({ color: mix(PAL.concreteDark, PAL.navy, 0.4), roughness: 0.04, metalness: 0.4 }),
    // листы лачуг: оцинковка, крашеный профлист трёх цветов, фанера, рубероид на крышах, брезент навесов, облезлая крашеная доска
    galv: pbr('galvanized_sheet', 2, { color: pale(PAL.steel, 0.4), metal: 0.5 }), corrTeal: pbr('corrugated_painted', 2, { color: pale(PAL.teal, 0.35) }),
    corrCoral: pbr('corrugated_painted', 2, { color: pale(PAL.coral, 0.3) }), corrCream: pbr('corrugated_painted', 2, { color: pale(PAL.cream, 0.2) }),
    plywood: pbr('plywood', 1.4), felt: pbr('roofing_felt', 2, { color: pale(PAL.concreteDark, 0.3) }), tarp: pbr('tarp_canvas', 2, { color: pale(PAL.navy, 0.35) }),
    tarpG: pbr('tarp_canvas', 2, { color: pale(PAL.grass, 0.3) }), peel: pbr('wood_painted_peeling', 1.4, { color: pale(PAL.teal, 0.3) }),
    plaster: pbr('plaster_peeling', 2.5, { color: pale(PAL.cream, 0.3) }), lino: pbr('linoleum_worn', 2, { color: pale(PAL.coral, 0.4) }),
    plate: pbr('metal_plate', 1.5, { color: pale(PAL.steel, 0.3), metal: 0.6 }), chipped: pbr('paint_chipped_metal', 1.5, { color: pale(PAL.teal, 0.3), metal: 0.4 }),
    tile: pbr('tile_ceramic', 1, { color: pale(PAL.cream, 0.3) }),
    // облезлые фасады домов вдоль улицы (#113): силикатный кирпич под отбитой штукатуркой, потёки под окнами, копоть над трубами буржуек
    brickW: pbr('silicate_brick', 1.2, { color: pale(PAL.cream, 0.35) }), stain: pbr('cracked_concrete_wall', 2, { color: mix(PAL.concreteDark, PAL.sandDark, 0.5) }),
    soot: pbr('cracked_concrete_wall', 2, { color: mix(PAL.concreteDark, PAL.rustDark, 0.35) }),
    // бар «Сто грамм»: барабан крашен когда-то оранжевым, грузовик — кораллом; краска облезла до металла
    drum: pbr('paint_chipped_metal', 2, { color: pale(PAL.mustard, 0.25), metal: 0.4 }), truck: pbr('paint_chipped_metal', 1.6, { color: pale(PAL.coral, 0.2), metal: 0.4 }),
    // дальние хребты: туман сюда не дотягивается (SKY.far 520 м), дымку красим сами в цвет горизонта (Ridges)
    ridge: std({ color: PAL.sandDark, roughness: 1, fog: false, side: THREE.DoubleSide }), ridgeFar: std({ color: PAL.rustDark, roughness: 1, fog: false, side: THREE.DoubleSide }),
    ridgeNear: std({ color: PAL.sandDark, roughness: 1, side: THREE.DoubleSide }),
  };
}
type SM = ReturnType<typeof makeSlumMats>; export type SK = MK | keyof SM;
let sm: SM | null = null; export const SMT = () => sm ??= makeSlumMats();
const FLAT = new Set<string>(['slab', 'cobble', 'gravel', 'loam', 'patch', 'paint', 'puddle', 'road', 'dirt', 'sand', 'ridge', 'ridgeFar']);
/** Сборка китом с материалами района: Kit знает только общие имена, поэтому меши собираем сами (рамки кусков — для world-check) */
function SBuilt({ make }: { make: (k: Kit) => void }) {
  const ms = useMemo(() => {
    const k = new Kit(); make(k); const M = { ...MT(), ...SMT() } as Record<string, THREE.Material>;
    return [...k.parts].map(([key, raw]) => {
      const gs = bySize(raw).map(i => raw[i]);   // крупное первым: вдали рисуем только начало сетки (trimFar), как у Kit и Build
      const pieces = new Float32Array(gs.length * 6), starts = new Int32Array(gs.length); let v = 0;
      gs.forEach((g, i) => { g.computeBoundingBox(); const b = g.boundingBox!; pieces.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6); starts[i] = v; v += g.attributes.position.count; });
      const m = new THREE.Mesh(mergeGeometries(gs), M[key as string]); m.castShadow = !FLAT.has(key as string) && !String(key).endsWith('N'); m.receiveShadow = true; m.raycast = noRay;
      m.userData.pieces = pieces; m.userData.starts = starts; m.userData.boxy = new Uint8Array(gs.length); trimFar(m, gs); return m;
    });
  }, [make]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
const K = (k: Kit) => k as unknown as { box(m: SK, ...a: number[]): Kit; ground(m: SK, x0: number, z0: number, x1: number, z1: number, y?: number): Kit; cyl(m: SK, x: number, y: number, z: number, r: number, h: number, r2?: number, seg?: number, rot?: [number, number, number], open?: boolean): Kit; add(m: SK, g: THREE.BufferGeometry, x: number, y: number, z: number, rot?: [number, number, number]): Kit; sphere(m: SK, x: number, y: number, z: number, r: number, half?: boolean): Kit; torus(m: SK, x: number, y: number, z: number, R: number, r: number, rot?: [number, number, number], arc?: number): Kit };

// ——— земля: асфальт улицы (#110), площадь у Арки (#124), обочины и кочки (#111) ———
function disc(r: number, seg = 14, jag = 0.18, seed = 1) { const g = new THREE.CircleGeometry(r, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position, t = g.attributes.uv;
  for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 3 + seed) * jag + Math.sin(a * 7 + seed * 2) * jag * 0.5; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i), p.getZ(i)); return g; }
function mound(r: number, h: number, seed: number) { const g = new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2); const p = g.attributes.position, t = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 3 + seed) * 0.2 + Math.sin(a * 5 + seed) * 0.1; p.setXYZ(i, p.getX(i) * r * k, p.getY(i) * h, p.getZ(i) * r * k); t.setXY(i, p.getX(i), p.getZ(i)); }
  g.computeVertexNormals(); return g; }
function makeGroundSlum(kk: Kit) {
  const k = K(kk), R = SLUM_ROAD, r = rnd(110), E = P.edge;
  // асфальт той же фактуры, что дорога к воротам Выставки в долине (MT().road), поверх — латки, ямы с лужами, выгоревшая осевая
  k.ground('road', W(R.x0), R.z0, W(R.x1), R.z1, 0.02);
  for (let x = R.x0 + 6; x < R.x1 - 4; x += 3 + r() * 8) if (r() < 0.55) { const w = 1.5 + r() * 4, d = 1 + r() * 3.5, z = R.z0 + 1 + r() * (R.z1 - R.z0 - 2 - d); k.ground('patch', W(x), z, W(x + w), z + d, 0.024); }
  for (let x = R.x0 + 4; x < R.x1 - 4; x += 6) if (r() < 0.7 && Math.abs(x) > 4) k.ground('paint', W(x), P.road.z - 0.07, W(x + 3), P.road.z + 0.07, 0.027);
  ROAD_HOLES.forEach(([x, z, rad], i) => { k.add('gravel', disc(rad, 14, 0.22, i), W(x), 0.028, z); if (i % 2 === 0) k.add('puddle', disc(rad * 0.62, 12, 0.25, i + 3), W(x), 0.032, z); });
  // бордюр из бетонного камня: у площади Арки опущен, у ворот Серпантина — съезд
  for (const [z, s] of [[R.z0, -1], [R.z1, 1]] as [number, number][]) for (let x = E.x0 + 8; x < E.x1 - 1; x += 1.0) {
    if (s < 0 && Math.abs(x) < ARCH_PLAZA.x1 + 0.5) continue; if (r() < 0.06) continue;   // где-то камень выломан
    k.box('concrete', W(x + 0.5), 0.06, z + s * 0.12, 0.96, 0.14 - r() * 0.04, 0.24, (r() - 0.5) * 0.04);
  }
  // северный тротуар из плит до фасадов, южная обочина — щебень и суглинок
  for (const [x0, x1] of [[E.x0 + 8, ARCH_PLAZA.x0], [ARCH_PLAZA.x1, E.x1]] as [number, number][]) k.ground('slab', W(x0), R.walk, W(x1), R.z0, 0.025);
  k.ground('gravel', W(E.x0 + 3), R.z1, W(E.x1 - 2), R.z1 + 3.2, 0.018);
  // площадь Арки: плиты, по краю — гранитный поребрик; под турникетами и у кассы — брусчатка
  const A = ARCH_PLAZA; k.ground('slab', W(A.x0), A.z0 + 1.5, W(A.x1), A.z1, 0.022); k.ground('slab', W(P.arch.x0), A.z0, W(P.arch.x1), A.z0 + 1.5, 0.022);
  k.ground('cobble', W(P.arch.x0 - 0.5), A.z0 - 2.2, W(P.arch.x1 + 0.5), A.z0 + 3.5, 0.026);
  for (const [x] of ARCH_KASSY) k.ground('cobble', W(x - 4.2), ARCH_KASSY[0][1] + 2.2, W(x + 4.2), ARCH_KASSY[0][1] + 5.6, 0.026);
  for (const s of [-1, 1]) k.box('concrete', W(s * A.x1), 0.07, (A.z0 + 1.5 + A.z1) / 2, 0.3, 0.14, A.z1 - A.z0 - 1.5);
  // кочки, щебень и бой у стены и вдоль южной обочины: по низким идут, высокие — куча с коробкой (slums.ts)
  SLUM_BUMPS.forEach(([x, z, rad, h], i) => { k.add(i % 3 ? 'loam' : 'gravel', mound(rad, h, i), W(x), 0, z);
    for (let j = 0; j < 3; j++) { const a = r() * 6.3, d = r() * rad * 0.7; k.box(j % 2 ? 'concrete' : 'patch', W(x + Math.cos(a) * d), h * 0.55, z + Math.sin(a) * d, 0.3 + r() * 0.4, 0.08, 0.2 + r() * 0.3, r() * 3); } });
  // пятна суглинка и щебня по пустырю — SoftGround
}

// ——— край плато и архитектурные границы города (#112, #125, #186, #200): город на скале, а не летающий стол ———
/** Скальная губа по краю: неровные глыбы на кромке обрыва вместо ровной линии (за коробкой границы, столкновения не нужны) */
function rockGeo(r: () => number, s: number) { const g = new THREE.DodecahedronGeometry(1, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.75 + r() * 0.5; p.setXYZ(i, p.getX(i) * s * k * 1.4, p.getY(i) * s * k * 0.7, p.getZ(i) * s * k); }
  const ng = g.toNonIndexed(); ng.computeVertexNormals(); const t = new Float32Array(ng.attributes.position.count * 2); for (let i = 0; i < t.length / 2; i++) { t[i * 2] = ng.attributes.position.getX(i) + ng.attributes.position.getZ(i); t[i * 2 + 1] = ng.attributes.position.getY(i); } ng.setAttribute('uv', new THREE.BufferAttribute(t, 2)); return ng; }
function makeRim(kk: Kit) {
  const k = K(kk), E = P.edge, r = rnd(125);
  const F = P.flank, zc = P.wall.z1 - P.wall.t / 2;
  /** Участок границы: [x0, z0, x1, z1, выставочный ли (верх/фланги #200) или промышленный периметр Сто первого (#186)] */
  const spans: [number, number, number, number, boolean][] = [
    // Сто первый: юг, восток, запад (с проёмом ворот Серпантина)
    [E.x0, E.z1, E.x1, E.z1, false],
    [E.x1, zc, E.x1, E.z1, false],
    [E.x0, zc, E.x0, SERP_GATE_Z - 6.8, false],
    [E.x0, SERP_GATE_Z + 6.8, E.x0, E.z1, false],
    // Выставочная часть (#200): север, боковые набережные и ступеньки-стыки у южной стены
    [-F, E.z0, F, E.z0, true],
    [-F, E.z0, -F, zc, true],
    [F, E.z0, F, zc, true],
    [E.x0, zc, -F, zc, true],
    [F, zc, E.x1, zc, true],
  ];
  for (const [x0, z0, x1, z1, expo] of spans) {
    const alongX = Math.abs(z1 - z0) < 0.01, len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1) continue;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const nx = alongX ? 0 : (x0 < 0 ? -1 : 1), nz = alongX ? (z0 < 120 ? -1 : 1) : 0;
    // 1. Бетонный парапет-подпорная стена вкопана вниз на 1,4 м и возвышается на 1,15 м (чёткий видимый край города!)
    const wallH = expo ? 1.45 : 1.15, wallT = 0.65;
    k.box('concrete', W(mx), (wallH - 1.4) / 2, mz, alongX ? len + 0.6 : wallT, wallH + 1.4, alongX ? wallT : len + 0.6);
    k.box('dark', W(mx), wallH + 0.08, mz, alongX ? len + 0.7 : wallT + 0.14, 0.16, alongX ? wallT + 0.14 : len + 0.7);
    // 2. Столбы, пролёты ограждения с колючкой/перилами, контрфорсы в скалу и фонари периметра
    const step = expo ? 12 : 10, n = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= n; i++) {
      const f = i / n, px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f;
      // под кромкой — бетонный контрфорс уходит на 12 м в скальный откос
      k.box('concrete', W(px + nx * 0.55), -6.2, pz + nz * 0.55, alongX ? 1.1 : 1.5, 12.4, alongX ? 1.5 : 1.1);
      if (expo) {
        // набережная Выставки: аккуратные каменные тумбы с шарами-фонарями (стыкуется со стеной Выставки на #200)
        k.box('white', W(px), 0.95, pz, 1.15, 1.9, 1.15);
        k.box('gold', W(px), 1.94, pz, 1.25, 0.12, 1.25);
        if (i % 2 === 0) { k.cyl('dark', W(px), 2.15, pz, 0.16, 0.3, 0.24, 8); k.sphere('lampN', W(px), 2.52, pz, 0.32); }
      } else {
        // промышленная граница Сто первого: бетонный столб, стойка колючки и фонари каждые 30 м
        k.box('concrete', W(px), 1.28, pz, 0.82, 2.56, 0.82);
        k.box('dark', W(px), 2.6, pz, 0.92, 0.1, 0.92);
        k.box('steel', W(px + nx * 0.18), 2.95, pz + nz * 0.18, 0.07, 0.7, 0.07);
        if (i % 3 === 1 && i < n) {
          // фонарная мачта на границе
          k.cyl('steel', W(px - nx * 0.35), 2.9, pz - nz * 0.35, 0.06, 5.8, 0.08, 8);
          k.box('steel', W(px - nx * 0.85), 5.75, pz - nz * 0.85, alongX ? 0.08 : 1.1, 0.08, alongX ? 1.1 : 0.08);
          k.sphere('lampN', W(px - nx * 1.3), 5.62, pz - nz * 1.3, 0.18);
        }
      }
      // пролёты забора / решётки между столбами
      if (i < n) {
        const ax = px + (x1 - x0) / n / 2, az = pz + (z1 - z0) / n / 2, slen = len / n - 0.8;
        if (expo) {
          // выставочные перила-балюстрада поверх парапета
          k.box('steel', W(ax), wallH + 0.72, az, alongX ? slen : 0.07, 0.07, alongX ? 0.07 : slen);
          k.box('steel', W(ax), wallH + 0.38, az, alongX ? slen : 0.05, 0.05, alongX ? 0.05 : slen);
          for (let b = -slen / 2 + 0.6; b < slen / 2; b += 1.2) k.box('steel', W(ax + (alongX ? b : 0)), wallH + 0.42, az + (alongX ? 0 : b), 0.05, 0.72, 0.05);
        } else {
          // решётчатый забор с рамой и тремя нитками колючей проволоки сверху (#186)
          for (const dy of [1.55, 2.05, 2.45]) k.box('rust', W(ax), dy, az, alongX ? slen : 0.05, 0.05, alongX ? 0.05 : slen);
          for (let b = -slen / 2 + 0.5; b < slen / 2; b += 0.9) k.box('rust', W(ax + (alongX ? b : 0)), 1.85, az + (alongX ? 0 : b), 0.04, 1.35, 0.04);
          for (const [dy, out] of [[2.78, 0.12], [3.02, 0.2], [3.24, 0.28]]) {
            k.box('steel', W(ax + nx * out), dy, az + nz * out, alongX ? slen + 0.6 : 0.03, 0.03, alongX ? 0.03 : slen + 0.6);
          }
        }
      }
    }
    // 3. Скальные выступы и глыбы за парапетом — рваная естественная бровка обрыва
    for (let a = 0; a < len; a += 3.2 + r() * 4.5) {
      const t = a / len, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, s = 1.0 + r() * 2.1, out = s * 1.4 + 0.8 + r() * 1.6;
      k.add('rock', rockGeo(r, s), W(x + nx * out), s * 0.15 - 0.55, z + nz * out, [0, r() * 6, 0]);
    }
  }
  // Угловые бастионы на стыках ступенек Выставки (#200) и углах плато — убирают любую «кривизну» на стыках
  for (const [bx, bz, h] of [[-F, E.z0, 3.4], [F, E.z0, 3.4], [-F, zc, 4.2], [F, zc, 4.2], [E.x0, zc, 3.2], [E.x1, zc, 3.2], [E.x0, E.z1, 3.0], [E.x1, E.z1, 3.0]] as [number, number, number][]) {
    k.box('concrete', W(bx), h / 2 - 0.6, bz, 2.8, h + 1.2, 2.8);
    k.box('dark', W(bx), h + 0.12, bz, 3.1, 0.24, 3.1);
    k.cyl('dark', W(bx), h + 0.42, bz, 0.2, 0.4, 0.28, 8);
    k.sphere('lampN', W(bx), h + 0.82, bz, 0.38);
  }
}
/** Пустошь внизу и хребты на горизонте: ближние холмы (в тумане), дальние хребты — без тумана, дымку даёт цвет горизонта */
function ring(r: () => number, R0: number, R1: number, yBase: number, hMin: number, hMax: number, n: number, seed: number) {
  const pos: number[] = [], cx = W(0), cz = 100;
  const prof = (a: number) => { const u = a / (Math.PI * 2); return hMin + (hMax - hMin) * (0.5 + 0.28 * Math.sin(u * 6.28 * 3 + seed) + 0.16 * Math.sin(u * 6.28 * 7 + seed * 2) + 0.06 * Math.sin(u * 6.28 * 19 + seed * 3)); };
  const rad = (a: number) => R0 + (R1 - R0) * (0.5 + 0.5 * Math.sin(a * 5 + seed));
  // высота у каждой вершины одна на оба соседних отрезка: раньше левая и правая считались порознь, и хребет выходил пилой
  const hs = Array.from({ length: n }, (_, i) => prof(i / n * Math.PI * 2) * (0.93 + r() * 0.14));
  for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, h0 = hs[i], h1 = hs[(i + 1) % n], r0 = rad(a0), r1 = rad(a1);
    const p = (a: number, R: number, y: number) => [cx + Math.cos(a) * R, y, cz + Math.sin(a) * R];
    const A = p(a0, r0, yBase), Bq = p(a1, r1, yBase), C = p(a0, r0 + 60, yBase + h0), D = p(a1, r1 + 60, yBase + h1);
    pos.push(...A, ...C, ...Bq, ...Bq, ...C, ...D); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
function Ridges() {
  const [near, far, mid] = useMemo(() => { const r = rnd(112), M = SMT();
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.raycast = noRay; o.frustumCulled = false; return o; };
    return [mk(ring(r, 330, 430, -92, 18, 95, 90, 1), M.ridgeNear), mk(ring(r, 1150, 1350, -92, 160, 330, 140, 4), M.ridgeFar), mk(ring(r, 720, 820, -92, 90, 190, 120, 2.5), M.ridge)]; }, []);
  const c = useMemo(() => ({ a: new THREE.Color(PAL.sandDark), b: new THREE.Color(PAL.rustDark), t: new THREE.Color() }), []);
  useFrame(() => { const M = SMT(); (M.ridge as THREE.MeshStandardMaterial).color.copy(c.t.copy(c.a).lerp(SKY.horizon, 0.5)); (M.ridgeFar as THREE.MeshStandardMaterial).color.copy(c.t.copy(c.b).lerp(SKY.horizon, 0.68));
    (M.ridge as THREE.MeshStandardMaterial).emissive.copy(SKY.horizon).multiplyScalar(0.22); (M.ridgeFar as THREE.MeshStandardMaterial).emissive.copy(SKY.horizon).multiplyScalar(0.34); });
  return <><primitive object={near} /><primitive object={mid} /><primitive object={far} /></>;
}

// ——— указатели, щит правил, касса (#114, #122, #121) ———
function makeSigns(kk: Kit) {
  const k = K(kk);
  // указатель: ржавая труба, к ней хомутами прикручена доска-стрелка; доска смотрит на дорогу и уходит в сторону Серпантина
  for (const x of SERP_POINTERS) { k.cyl('rust', W(x), 1.5, POINTER_Z, 0.055, 3, 0.06, 8); k.cyl('rust', W(x), 3.03, POINTER_Z, 0.075, 0.06, 0.075, 8);
    k.box('dark', W(x - 1.25), 2.55, POINTER_Z, 2.5, 0.56, 0.05); for (const y of [2.38, 2.72]) k.box('steel', W(x), y, POINTER_Z, 0.16, 0.05, 0.16); k.box('concrete', W(x), 0.08, POINTER_Z, 0.5, 0.16, 0.5); }
  // указатели к местам в глубине: труба выше, доски-стрелки друг над другом; вглубь — доска вдоль переулка, вдоль улицы — поперёк
  for (const g of SLUM_GUIDES) { k.cyl('rust', W(g.x), GUIDE_H / 2, g.z, 0.055, GUIDE_H, 0.06, 8); k.cyl('rust', W(g.x), GUIDE_H + 0.03, g.z, 0.075, 0.06, 0.075, 8); k.box('concrete', W(g.x), 0.08, g.z, 0.5, 0.16, 0.5);
    g.to.forEach((t, i) => { const y = guideY(i), s = t.dir === 'w' ? -1 : 1; k.box('steel', W(g.x), y, g.z, 0.16, 0.05, 0.16);
      if (t.dir === 'in') k.box('dark', W(g.x), y, g.z + 1.15, 0.05, 0.5, 2.3); else k.box('dark', W(g.x + s * 1.15), y, g.z, 2.3, 0.5, 0.05); }); }
  // щит правил на двух стойках с подкосами и бетонными башмаками
  const S = RULES_SIGN, hh = S.w * 220 / 1024;
  for (const s of [-1, 1]) { const px = S.x + s * (S.w / 2 - 0.4); k.box('steel', W(px), (S.y + hh / 2 + 0.15) / 2, S.z - 0.1, 0.12, S.y + hh / 2 + 0.15, 0.12); k.box('concrete', W(px), 0.15, S.z - 0.1, 0.45, 0.3, 0.45); }
  k.box('dark', W(S.x), S.y, S.z - 0.05, S.w + 0.16, hh + 0.16, 0.06);
  // касса: цоколь, крашеные стены, угловые пилястры, витрина с переплётом и окошком, полка-лоток снаружи, крыша с козырьком; внутри стол, касса, стул, полка, лампа
  ARCH_KASSY.forEach(([x, z], i) => {
    const { w, d, h } = KASSA, fz = z + d / 2, wall: SK = i ? 'paintCoral' : 'paintTeal';
    for (const f of [-1, 1]) { k.box('concrete', W(x), 0.12, z + f * (d / 2 - 0.05), w + 0.2, 0.24, 0.4); k.box('concrete', W(x + f * (w / 2 - 0.05)), 0.12, z, 0.4, 0.24, d + 0.2); }   // цоколь по периметру
    k.box(wall, W(x), h / 2, z - d / 2 + 0.15, w, h, 0.3); for (const s of [-1, 1]) k.box(wall, W(x + s * (w / 2 - 0.15)), h / 2, z, 0.3, h, d - 0.6);
    k.box(wall, W(x), 0.55, fz - 0.15, w, 1.1, 0.3); k.box(wall, W(x), 2.85, fz - 0.15, w, 0.7, 0.3);   // под окном и над ним
    for (const s of [-1, 1]) k.box(wall, W(x + s * 3.0), 1.8, fz - 0.15, 1.0, 1.4, 0.3);
    for (const s of [-1, 1]) for (const f of [-1, 1]) k.box('cream', W(x + s * (w / 2 - 0.1)), h / 2, z + f * (d / 2 - 0.1), 0.26, h, 0.26);
    k.box('glass', W(x), 1.8, fz - 0.15, 5, 1.4, 0.03); for (const mx of [-1.25, 0, 1.25]) k.box('steel', W(x + mx), 1.8, fz - 0.13, 0.06, 1.4, 0.06); k.box('steel', W(x), 2.47, fz - 0.13, 5, 0.06, 0.06);
    if (i === 0) { k.box('dark', W(x), 1.32, fz - 0.12, 0.7, 0.42, 0.05); k.box('steel', W(x), 1.13, fz + 0.12, 1.1, 0.04, 0.5); }   // окошко с полукруглой щелью и лоток для денег
    else { k.box('shutter', W(x), 1.8, fz - 0.1, 5, 1.4, 0.04); k.box('dark', W(x), 1.8, fz - 0.06, 1.6, 0.4, 0.02); }   // правая закрыта жалюзи, табличка «ЗАКРЫТО»
    k.box('white', W(x), h + 0.18, z + 0.2, w + 0.8, 0.36, d + 0.8); k.box('goldN', W(x), h + 0.02, z + d / 2 + 0.6, w + 0.6, 0.05, 0.05);
    k.box('dark', W(x), h + 0.95, fz + 0.32, 5.2, 1.25, 0.06); for (const s of [-1, 1]) k.box('steel', W(x + s * 2.2), h + 0.5, fz + 0.2, 0.08, 0.6, 0.2);   // щит «КАССА» на крыше, на двух упорах
    k.box('planks', W(x - w / 2 - 0.01), 1.05, z - 0.6, 0.04, 2.0, 0.9); k.box('steel', W(x - w / 2 - 0.04), 1.0, z - 0.25, 0.04, 0.04, 0.14);   // дверь кассира сбоку
    k.ground('lino', W(x - w / 2 + 0.3), z - d / 2 + 0.3, W(x + w / 2 - 0.3), z + d / 2 - 0.3, 0.03);
    k.box('planks', W(x), KASSA.desk - 0.03, fz - 0.55, 4.6, 0.06, 0.5); k.box('dark', W(x), KASSA.desk / 2, fz - 0.75, 4.4, KASSA.desk - 0.06, 0.08);
    if (i === 0) { k.box('dark', W(x - 0.9), KASSA.desk + 0.12, fz - 0.55, 0.45, 0.22, 0.35); k.cyl('cream', W(x + 0.8), KASSA.desk + 0.06, fz - 0.5, 0.07, 0.1, 0.07, 10); }   // кассовый аппарат и рулон билетов
    k.box('planks', W(x), 1.6, z - d / 2 + 0.5, w - 1, 0.04, 0.35); k.box('planks', W(x), 2.1, z - d / 2 + 0.5, w - 1, 0.04, 0.35); k.cyl('lampN', W(x), h - 0.15, z, 0.12, 0.1, 0.18, 10);
  });
}

// ——— барахольщики у Арки (#126) ———
function makeVendors(kk: Kit) {
  const k = K(kk), r = rnd(126);
  // бедняки: ящик под сидящим, перед нищим — консервная банка для подаяния и картонка, у сборщицы — мешок с бутылками
  for (const p of SLUM_POOR) { const fz = p.ry ? -1 : 1;
    if (p.sit) { k.box('planks', W(p.x), p.sit / 2, p.z - fz * 0.05, 0.45, p.sit, 0.45); k.box('dark', W(p.x), p.sit / 2, p.z - fz * 0.05, 0.47, 0.04, 0.47); }
    if (p.id === 'zs_beggar') { k.cyl('steel', W(p.x + 0.3), 0.06, p.z + fz * 0.6, 0.06, 0.12, 0.06, 10); k.box('cream', W(p.x - 0.25), 0.01, p.z + fz * 0.55, 0.5, 0.01, 0.35, 0.2); k.box('tarp', W(p.x), 0.02, p.z, 1.0, 0.03, 0.8); }
    if (p.id === 'zs_bottles') { k.sphere('tarpG', W(p.x + 0.55), 0.3, p.z, 0.33); for (let i = 0; i < 3; i++) k.cyl('glass', W(p.x + 0.45 + i * 0.1), 0.62, p.z + (i - 1) * 0.08, 0.035, 0.22, 0.035, 6); }
    if (p.id === 'zs_veteran') { k.cyl('planks', W(p.x + 0.4), 0.55, p.z + 0.25, 0.025, 1.1, 0.025, 6, [0.3, 0, 0.25]); }   // костыль прислонён к ящику
  }
  for (const v of ARCH_VENDORS) { const [sx, sz, sw, sd, sh] = vendorStall(v);
    if (v.stall === 'badges') {   // складной стол, на нём коробки со значками, над ним доска с вымпелами
      k.box('planks', W(sx), sh - 0.03, sz, sw, 0.05, sd); for (const a of [-1, 1]) for (const b of [-1, 1]) k.cyl('steel', W(sx + a * (sw / 2 - 0.08)), (sh - 0.05) / 2, sz + b * (sd / 2 - 0.06), 0.015, sh - 0.05, 0.015, 6);
      for (let i = 0; i < 4; i++) { k.box('dark', W(sx - 0.5 + i * 0.33), sh + 0.03, sz, 0.28, 0.04, 0.4); for (let j = 0; j < 6; j++) k.cyl(j % 3 ? 'gold' : 'red', W(sx - 0.6 + i * 0.33 + (j % 3) * 0.08), sh + 0.055, sz - 0.12 + Math.floor(j / 3) * 0.2, 0.025, 0.01, 0.025, 8); }
      k.box('planks', W(sx), sh + 0.6, sz - 0.25, sw - 0.1, 0.9, 0.03, 0); for (const a of [-1, 1]) k.box('steel', W(sx + a * 0.65), sh + 0.3, sz - 0.25, 0.03, 0.6, 0.03);
      for (let i = 0; i < 5; i++) { k.add(i % 2 ? 'red' : 'mustard', new THREE.ConeGeometry(0.1, 0.36, 3), W(sx - 0.5 + i * 0.25), sh + 0.75, sz - 0.23, [0, 0, Math.PI]); for (let j = 0; j < 3; j++) k.cyl('gold', W(sx - 0.55 + i * 0.25 + j * 0.05), sh + 0.35, sz - 0.23, 0.02, 0.01, 0.02, 6, [Math.PI / 2, 0, 0]); }
    } else if (v.stall === 'seeds') {   // ящик, на нём мешок семечек с гранёным стаканом; табурет бабки — её коробка 'bench'
      k.box('planks', W(sx), 0.25, sz, 0.6, 0.5, 0.45); k.cyl('cream', W(sx), 0.6, sz, 0.22, 0.24, 0.2, 10); k.cyl('planks', W(sx), 0.72, sz, 0.18, 0.02, 0.18, 10);
      k.cyl('glass', W(sx + 0.2), 0.56, sz + 0.12, 0.04, 0.12, 0.035, 6); k.cyl('planks', W(v.x), (v.sit ?? 0.42) - 0.03, v.z + 0.05, 0.2, 0.06, 0.2, 10); for (let i = 0; i < 3; i++) k.cyl('planks', W(v.x + Math.cos(i * 2.1) * 0.13), ((v.sit ?? 0.42) - 0.06) / 2, v.z + 0.05 + Math.sin(i * 2.1) * 0.13, 0.02, (v.sit ?? 0.42) - 0.06, 0.02, 5);
    } else {   // одеяло на плитах, на нём барахло: часы, чайник, сапоги, бюст, книги стопкой
      k.box('canvasR', W(sx), 0.01, sz, sw, 0.02, sd, 0.05); k.box('cream', W(sx + 0.5), 0.07, sz + 0.2, 0.3, 0.1, 0.22); k.cyl('steel', W(sx - 0.6), 0.1, sz + 0.1, 0.11, 0.18, 0.13, 10);
      for (const s of [-1, 1]) k.box('dark', W(sx + 0.1 + s * 0.09), 0.18, sz - 0.15, 0.1, 0.34, 0.24); k.cyl('gold', W(sx + 0.85), 0.12, sz - 0.2, 0.12, 0.2, 0.1, 10); k.sphere('gold', W(sx + 0.85), 0.32, sz - 0.2, 0.11);
      for (let i = 0; i < 4; i++) k.box(i % 2 ? 'red' : 'blue', W(sx - 0.2), 0.04 + i * 0.04, sz + 0.25, 0.26, 0.04, 0.18, r() * 0.4);
    }
  }
}
/** #081 ротор открытого турникета проворачивается на 120°, когда герой проходит его сценой (zp_turn_in / zp_turn_out): толкают штангу
 *  по ходу движения — на вход к северу, на выход к югу. Ось наклонена к проходу, как у тумбы в Plateau.tsx; три штанги, так что после
 *  поворота ротор выглядит как до него — помнить угол не нужно */
function TurnRotors() {
  const list = useMemo(() => Object.entries(TURN_ROTORS).map(([id, i]) => ({ id, i, sign: id.endsWith('_in') ? 1 : -1 })), []), refs = useRef<(THREE.Group | null)[]>([]);
  const geo = useMemo(() => ({ arm: new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), hub: new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12) }), []), mat = MT().steel;
  useFrame(() => { const now = performance.now();
    list.forEach(({ id, sign }, n) => { let a = 0;
      for (const rd of net.rides.values()) if (rd.id === id) { const t = (now - rd.at) / 1000, f = Math.min(1, Math.max(0, (t - 1.25) / 0.9)); if (t < rideTime(id) + 0.5) a = Math.max(a, f * f * (3 - 2 * f)); }
      const g = refs.current[n]; if (g) g.rotation.y = sign * a * Math.PI * 2 / 3; }); });
  return <>{list.map(({ i }, n) => <group key={i} position={[W(turnstileX(i)) + 0.2, 0.95, P.wall.z1]} rotation-x={-Math.PI / 4}>
    <mesh geometry={geo.hub} material={mat} />
    <group ref={el => { refs.current[n] = el; }}>{[0, 1, 2].map(j => <group key={j} rotation-y={j * Math.PI * 2 / 3 + (TURNSTILES.open.includes(i) ? 0.35 : 0)}>
      <mesh geometry={geo.arm} material={mat} position={[0.25, 0, 0]} rotation-z={-Math.PI / 2} /></group>)}</group>
  </group>)}</>;
}
function VendorProps() {
  const junk = ARCH_VENDORS.find(v => v.stall === 'junk')!, [sx, sz] = vendorStall(junk);
  const radio = useMemo<InstP[]>(() => [[W(sx - 0.15), sz - 0.2, 0.3, 0.6]], [sx, sz]), clock = useMemo<InstP[]>(() => [[W(sx + 0.5), sz + 0.25, -0.4, 0.8, 0.12]], [sx, sz]);
  return <><Inst name="vintage_radio_transceiver" list={radio} /><Inst name="vintage_telephone_wall_clock" list={clock} /></>;
}

// ——— лачуги (#115, #116): листы на каркасе, у каждой клетушки своя крыша; треть клетушек открыта и обжита ———
const SHEETS: SK[] = ['iron', 'galv', 'corrTeal', 'rust', 'corrCoral', 'plywood', 'corrCream', 'iron', 'peel'];
function makeShacks(kk: Kit) {
  const k = K(kk), r = rnd(116);
  ALL_SHACKS.forEach(({ s, i: si }) => {
    if (si === 0) {   // лачуга Воронец — глухая, вход — дверь зала (Plateau.tsx); стены теми же листами
      const [x, z, w, d, h] = LIDA_SHACK; for (let p = 0; p < 4; p++) k.box(SHEETS[(p + 2) % SHEETS.length], W(x - w / 2 + w / 8 + p * w / 4), h / 2, z, w / 4 - 0.02, h, d, 0);
      k.add('felt', new THREE.BoxGeometry(w + 0.6, 0.1, d + 1.2), W(x), h + 0.25, z, [0.12, 0, 0]); return;
    }
    for (const c of shackCells(s, si)) cell(k, c, r);
  });
  // заборы из листа между соседями: столбы из трубы, листы разного цвета внахлёст, поверху у части — колючка; калитка открыта
  for (const f of SLUM_FENCES) for (const [a, b] of fenceSpans(f)) {
    const z = f[2], h = f[3]; for (const px of [a, b]) k.cyl('rust', W(px), h / 2 + 0.05, z, 0.04, h + 0.1, 0.045, 6);
    for (let x = a; x < b - 0.05;) { const sw = Math.min(0.9 + r() * 0.3, b - x), hh = h - r() * 0.25; k.add(SHEETS[Math.floor(r() * 5)], new THREE.BoxGeometry(sw + 0.03, hh, 0.04), W(x + sw / 2), hh / 2, z + (r() - 0.5) * 0.04, [(r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.03]); x += sw; }
    k.box('rust', W((a + b) / 2), h * 0.75, z + 0.05, b - a, 0.06, 0.04);   // прожилина
    if (r() < 0.4) k.box('dark', W((a + b) / 2), h + 0.12, z, b - a, 0.02, 0.02);   // колючка поверху
  }
}
function cell(k: ReturnType<typeof K>, c: ShackCell, r: () => number) {
  const w = c.cw - 0.1, { d, h } = c, fs = c.north ? -1 : 1, fz = c.z + fs * d / 2, bz = c.z - fs * d / 2, door = c.cx + c.dx;
  const mat = () => SHEETS[Math.floor(r() * SHEETS.length)];
  // каркас: столбы по углам и у двери, обвязка поверху
  for (const sx of [-1, 1]) for (const z of [fz, bz]) k.box('planks', W(c.cx + sx * (w / 2 - 0.06)), h / 2, z - fs * 0.06 * (z === fz ? 1 : -1), 0.12, h, 0.12);
  // стены — листами по 1,0–1,4 м, каждый своего цвета и чуть кривой; у открытой — тонкие, у закрытой — на всю коробку
  const sheetRow = (z: number, x0: number, x1: number, y0: number, y1: number, out: number) => { for (let x = x0; x < x1 - 0.05;) { const sw = Math.min(1 + r() * 0.4, x1 - x), m = mat();
    k.add(m, new THREE.BoxGeometry(sw + 0.04, y1 - y0, 0.04), W(x + sw / 2), (y0 + y1) / 2, z + out * (0.02 + r() * 0.02), [0, 0, (r() - 0.5) * 0.03]); x += sw; } };
  if (!c.open) { k.box(mat(), W(c.cx), h / 2, c.z, w - 0.04, h, d - 0.04); sheetRow(fz, c.cx - w / 2, c.cx + w / 2, 0, h, fs);   // листы внахлёст — только с лица: сзади хватает коробки своего листа
    // дверь заперта: доски, накладка и висячий замок, или подпёрта ломом
    k.box(r() < 0.5 ? 'peel' : 'plywood', W(door), 1.0, fz + fs * 0.07, 0.95, 2.0, 0.05); k.box('steel', W(door + 0.36), 1.05, fz + fs * 0.11, 0.05, 0.2, 0.03); k.box('dark', W(door + 0.36), 0.92, fz + fs * 0.12, 0.09, 0.1, 0.04);
    if (r() < 0.4) for (const a of [-1, 1]) k.add('planks', new THREE.BoxGeometry(1.25, 0.14, 0.04), W(door), 1.05, fz + fs * 0.12, [0, 0, a * 0.95]);
  } else {
    const t = 0.14;   // стены — как коробки slumRooms.ts (лист 0,14 м на каркасе)
    k.box(mat(), W(c.cx), h / 2, bz + fs * t / 2, w, h, t); for (const sx of [-1, 1]) k.box(mat(), W(c.cx + sx * (w / 2 - t / 2)), h / 2, c.z, t, h, d);
    const l1 = door - 0.5, r0 = door + 0.5; k.box(mat(), W((c.cx - w / 2 + l1) / 2), h / 2, fz - fs * t / 2, l1 - (c.cx - w / 2), h, t); k.box(mat(), W((r0 + c.cx + w / 2) / 2), h / 2, fz - fs * t / 2, c.cx + w / 2 - r0, h, t);
    k.box(mat(), W(door), (2 + h) / 2, fz - fs * t / 2, 1.0, h - 2, t);
    // дверь распахнута внутрь, коробка двери, порог из доски
    for (const sx of [-1, 1]) k.box('planks', W(door + sx * 0.52), 1.0, fz, 0.08, 2.0, 0.16); k.box('planks', W(door), 2.03, fz, 1.12, 0.08, 0.16); k.box('planks', W(door), 0.03, fz, 1.0, 0.06, 0.24);
    k.box('peel', W(door - 0.48), 1.0, fz - fs * 0.5, 0.06, 1.95, 0.9);
    // пол — фанера и выцветший линолеум, на стенах внутри — газеты и коврик
    k.ground(r() < 0.5 ? 'lino' : 'plywood', W(c.cx - w / 2 + t), Math.min(fz, bz) + t, W(c.cx + w / 2 - t), Math.max(fz, bz) - t, 0.03);
    k.box('canvasR', W(c.cx), 1.4, bz + fs * (t + 0.01), Math.min(1.6, w - 1), 1.0, 0.01);
    for (const f of shackFurniture(c)) { const [fx, fzz] = shackCellAt(c, f.u, f.v), X = W(fx);
      if (f.what === 'cot') { k.box('steel', X, 0.25, fzz, f.w, 0.06, f.d); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('steel', X + a * (f.w / 2 - 0.04), 0.13, fzz + b * (f.d / 2 - 0.04), 0.04, 0.26, 0.04);
        k.box('cream', X, 0.36, fzz, f.w - 0.1, 0.16, f.d - 0.08); k.box('tarp', X + 0.3, 0.47, fzz, f.w * 0.6, 0.06, f.d - 0.06); k.box('cream', X - f.w / 2 + 0.3, 0.49, fzz, 0.4, 0.1, f.d * 0.6); }
      else if (f.what === 'table') { k.box('planks', X, f.h - 0.03, fzz, f.w, 0.05, f.d); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('planks', X + a * (f.w / 2 - 0.05), (f.h - 0.05) / 2, fzz + b * (f.d / 2 - 0.05), 0.05, f.h - 0.05, 0.05);
        k.cyl('steel', X, f.h + 0.07, fzz - 0.2, 0.08, 0.14, 0.07, 10); k.cyl('glass', X + 0.1, f.h + 0.1, fzz + 0.25, 0.04, 0.2, 0.04, 8); }
      else { k.box('dark', X, 0.45, fzz, f.w, 0.9, f.d); k.box('rust', X, 0.93, fzz, f.w + 0.04, 0.06, f.d + 0.04); k.box('goldN', X, 0.35, fzz + (c.north ? -1 : 1) * (f.d / 2 + 0.005), 0.25, 0.14, 0.01);
        k.cyl('rust', X, (0.95 + h + 0.9) / 2, fzz, 0.07, h + 0.9 - 0.95, 0.07, 8); k.cyl('rust', X, h + 1.0, fzz, 0.13, 0.12, 0.1, 8); }   // буржуйка, труба выходит сквозь крышу
    }
    k.cyl('dark', W(c.cx), h - 0.15, c.z, 0.005, 0.3, 0.005, 4); k.sphere('lampN', W(c.cx), h - 0.33, c.z, 0.05);   // лампочка на проводе
  }
  // крыша: скат к проходу, рубероид или профлист на лагах, свес над дверью; придавлена покрышкой или кирпичами
  const roof: SK = r() < 0.5 ? 'felt' : r() < 0.5 ? 'iron' : 'galv', tilt = fs * 0.12;
  k.add(roof, new THREE.BoxGeometry(w + 0.4, 0.06, d + 1.0), W(c.cx), h + 0.12, c.z + fs * 0.3, [tilt, 0, 0]);
  for (const a of [-1, 0, 1]) k.box('planks', W(c.cx + a * (w / 2 - 0.2)), h + 0.04, c.z + fs * 0.3, 0.08, 0.08, d + 0.8);
  if (r() < 0.45) k.cyl('dark', W(c.cx + (r() - 0.5) * w * 0.6), h + 0.3, c.z + (r() - 0.5) * d * 0.5, 0.35, 0.2, 0.35, 12);
  else for (let i = 0; i < 3; i++) k.box('brick', W(c.cx - w / 3 + i * w / 3), h + 0.26, c.z + (r() - 0.5) * d * 0.4, 0.25, 0.12, 0.12);
  // навес над входом на двух жердях (у половины), окно с плёнкой или ставней
  if (r() < 0.5) { const tz = fz + fs * 1.1; k.add(r() < 0.5 ? 'tarp' : 'tarpG', new THREE.BoxGeometry(2.2, 0.03, 1.6), W(door), 2.25, tz, [-fs * 0.15, 0, 0]); for (const sx of [-1, 1]) k.cyl('planks', W(door + sx * 1.05), 1.1, fz + fs * 1.85, 0.035, 2.2, 0.035, 6); }
  const wx = c.cx + (c.dx > 0 ? -1 : 1) * Math.min(1.6, w / 2 - 0.9); k.box('planks', W(wx), 1.5, fz + fs * 0.06, 0.9, 0.7, 0.04); k.box(r() < 0.5 ? 'glass' : 'plywood', W(wx), 1.5, fz + fs * 0.08, 0.72, 0.52, 0.02);
}

// ——— лавки первых этажей изнутри (#113): пол, потолок с лампой, прилавок, полки с товаром своей лавки ———
type Goods = { c: SK[]; kind: 'box' | 'can' | 'bottle' | 'tyre' | 'mix' };
const GOODS: Goods[] = [
  { c: ['cream', 'tarp', 'canvasR'], kind: 'box' }, { c: ['dark', 'mustard', 'rust'], kind: 'box' }, { c: ['blue', 'glass', 'sky'], kind: 'bottle' },
  { c: ['glass', 'canvasG', 'teal'], kind: 'bottle' }, { c: ['gold', 'dark', 'steel', 'cream'], kind: 'mix' }, { c: ['red', 'gold', 'dark'], kind: 'mix' },
  { c: ['pink', 'cream', 'red'], kind: 'box' }, { c: ['glass', 'cream', 'blue'], kind: 'bottle' }, { c: ['steel', 'rust', 'red'], kind: 'can' },
  { c: ['dark', 'teal', 'cream'], kind: 'mix' }, { c: ['cream', 'red', 'mint'], kind: 'box' }, { c: ['dark', 'red', 'blue'], kind: 'box' },
  { c: ['dark', 'cream', 'pink'], kind: 'mix' }, { c: ['dark', 'steel'], kind: 'tyre' },
];
/** Одна вещь ремесла в лавке. a — вдоль x от стены в зал, b — вдоль z; размеры те же, что у коробки столкновения (slumRooms.ts) */
function shopThing(k: ReturnType<typeof K>, q: ReturnType<typeof shopThings>[number], shop: number) {
  const { w, d, h, wall } = q, H = Math.PI / 2, X = (a: number) => W(q.x - wall * a), Z = (b: number) => q.z + b;
  const box = (m: SK, a: number, y: number, b: number, bw: number, bh: number, bd: number, r = 0) => k.box(m, X(a), y, Z(b), bw, bh, bd, r), cyl = (m: SK, a: number, y: number, b: number, r: number, ch: number, r2 = r, seg = 12, rot?: [number, number, number]) => k.cyl(m, X(a), y, Z(b), r, ch, r2, seg, rot);
  const legs = (m: SK, y: number, t = 0.06) => { for (const s of [-1, 1]) for (const e of [-1, 1]) box(m, s * (w / 2 - t), y / 2, e * (d / 2 - t), t, y, t); };
  const bedding = (y: number, m: SK) => { box('cream', 0, y + 0.07, 0, w - 0.08, 0.14, d - 0.1); box(m, 0, y + 0.13, d * 0.14, w - 0.02, 0.08, d * 0.66); box('cream', 0, y + 0.19, -d / 2 + 0.28, w * 0.66, 0.1, 0.34, 0.06); };
  switch (q.t) {
    case 'bunk': for (const s of [-1, 1]) for (const e of [-1, 1]) cyl('rust', s * (w / 2 - 0.03), h / 2, e * (d / 2 - 0.03), 0.025, h, 0.025, 8);
      for (const y of [0.38, 1.28]) { box('steel', 0, y, 0, w, 0.05, d); bedding(y + 0.02, y < 1 ? 'tarpG' : 'canvasR'); } for (const y of [0.6, 0.9, 1.2, 1.5]) cyl('steel', 0, y, d / 2 - 0.03, 0.016, w - 0.05, 0.016, 6, [0, 0, H]); break;
    case 'bed': box('planks', 0, 0.2, 0, w, 0.3, d); bedding(0.35, 'canvasR'); box('peel', 0, h / 2, -d / 2 + 0.04, w, h, 0.07); break;
    case 'couch': legs('steel', 0.46, 0.05); box('dark', 0, 0.5, 0, w, 0.1, d); box('cream', 0, 0.56, 0.1, w - 0.1, 0.02, d - 0.3); box('dark', 0, 0.6, -d / 2 + 0.2, w - 0.08, 0.1, 0.36); break;
    case 'sofa': box(shop === 6 ? 'canvasR' : 'canvasG', 0, 0.27, -0.03, w, 0.34, d - 0.1); box(shop === 6 ? 'canvasR' : 'canvasG', 0, 0.55, d / 2 - 0.1, w, 0.6, 0.18); for (const s of [-1, 1]) box('planks', s * (w / 2 - 0.05), 0.36, 0, 0.1, 0.56, d); box('mustard', 0.4, 0.55, 0.08, 0.36, 0.32, 0.12, 0.2); break;
    case 'bench': case 'radios': legs('planks', 0.84, 0.08); box('planks', 0, 0.87, 0, w, 0.07, d); box('planks', 0, 0.3, 0, w - 0.1, 0.04, d - 0.1); box('plywood', -w / 2 + 0.03, 1.45, 0, 0.03, 0.9, d);
      if (q.t === 'bench') { box('steel', 0.18, 0.98, 0.7, 0.16, 0.16, 0.2); cyl('dark', 0.32, 1, 0.7, 0.015, 0.26, 0.015, 6, [H, 0, 0]); for (let i = 0; i < 3; i++) { cyl('dark', -0.31, 1.25 + i * 0.22, -0.15, 0.018, 0.95, 0.018, 7, [H, 0, 0]); box('planks', -0.31, 1.22 + i * 0.22, 0.42, 0.04, 0.12, 0.34); } for (let i = 0; i < 9; i++) cyl('gold', 0.05 + (i % 3) * 0.05, 0.94, -0.6 + Math.floor(i / 3) * 0.05, 0.012, 0.07, 0.012, 6); box('tarpG', 0, 0.42, -0.5, 0.4, 0.2, 0.5); }
      else { for (let i = 0; i < 3; i++) { const b = -0.68 + i * 0.66; box((['peel', 'cream', 'corrCoral'] as const)[i], -0.12, 1.07, b, 0.3, 0.32, 0.46); box('dark', 0.035, 1.12, b, 0.01, 0.16, 0.36); for (const e of [-1, 1]) cyl('gold', 0.045, 0.98, b + e * 0.13, 0.03, 0.03, 0.03, 10, [0, 0, H]); } for (let i = 0; i < 6; i++) { cyl('glass', -0.2, 1.52, -0.75 + i * 0.3, 0.035, 0.12, 0.035, 8); cyl('dark', -0.2, 1.44, -0.75 + i * 0.3, 0.03, 0.04, 0.03, 8); } box('planks', -0.22, 1.41, 0, 0.24, 0.03, d - 0.1); cyl('rust', 0.1, 0.42, 0.4, 0.22, 0.2, 0.22, 14); } break;
    case 'safe': box('dark', 0, h / 2, 0, w, h, d); box('steel', 0, h / 2, -d / 2 - 0.005, w - 0.12, h - 0.14, 0.02); cyl('gold', 0.05, h * 0.55, -d / 2 - 0.03, 0.07, 0.04, 0.07, 14, [H, 0, 0]); break;
    case 'cistern': for (const s of [-1, 1]) box('planks', s * 0.4, 0.2, 0, 0.16, 0.4, d); cyl('blue', 0, 1.1, 0, w / 2 - 0.02, 1.4, w / 2 - 0.02, 24); for (const y of [0.45, 1.1, 1.75]) cyl('steel', 0, y, 0, w / 2, 0.05, w / 2, 24); cyl('steel', 0, 1.84, 0, 0.3, 0.08, 0.3, 16); cyl('gold', w / 2 + 0.06, 0.62, 0, 0.03, 0.16, 0.03, 8, [0, 0, H]); box('red', w / 2 + 0.1, 0.7, 0, 0.03, 0.03, 0.14); cyl('steel', w / 2 + 0.12, 0.14, 0, 0.14, 0.28, 0.17, 12); break;
    case 'canisters': for (let i = 0; i < 6; i++) { const a = -0.42 + (i % 3) * 0.42, y = i < 3 ? 0.2 : 0.6; box(i % 2 ? 'blue' : 'glass', a, y, 0, 0.34, 0.38, 0.5); cyl('dark', a, y + 0.2, -0.14, 0.04, 0.04, 0.04, 8); } break;
    case 'hightable': cyl('steel', 0, 0.02, 0, 0.24, 0.04, 0.24, 16); cyl('steel', 0, 0.5, 0, 0.035, 1, 0.035, 8); cyl('planks', 0, h - 0.03, 0, w / 2, 0.06, w / 2, 20); cyl('glass', 0.1, h + 0.05, 0.08, 0.03, 0.1, 0.035, 8); cyl('glass', -0.12, h + 0.05, -0.04, 0.03, 0.1, 0.035, 8); cyl('glass', 0.02, h + 0.13, -0.15, 0.045, 0.26, 0.04, 8); cyl('cream', -0.05, h + 0.01, 0.17, 0.09, 0.02, 0.1, 12); break;
    case 'glasscase': box('planks', 0, 0.3, 0, w, 0.6, d); box('glass', 0, 0.8, 0, w - 0.03, 0.38, d - 0.03); for (const s of [-1, 1]) for (const e of [-1, 1]) box('gold', s * (w / 2 - 0.012), 0.8, e * (d / 2 - 0.012), 0.025, 0.4, 0.025); box('planks', 0, h - 0.01, 0, w, 0.03, d); box('canvasR', 0, 0.61, 0, w - 0.06, 0.02, d - 0.06); for (let i = 0; i < 5; i++) { cyl('gold', 0.12, 0.66, -0.7 + i * 0.34, 0.045, 0.02, 0.045, 14); box(i % 2 ? 'steel' : 'gold', -0.12, 0.66, -0.62 + i * 0.3, 0.1, 0.06, 0.08, i); } break;
    case 'clock': box('planks', 0, h / 2, 0, w - 0.1, h, d - 0.06); box('planks', 0, 0.12, 0, w, 0.24, d); box('planks', 0, h - 0.22, 0, w, 0.44, d); cyl('cream', 0, h - 0.24, -d / 2 - 0.005, 0.16, 0.02, 0.16, 20, [H, 0, 0]); box('dark', 0, h - 0.19, -d / 2 - 0.02, 0.015, 0.1, 0.01); box('dark', 0.03, h - 0.24, -d / 2 - 0.02, 0.07, 0.015, 0.01); box('dark', 0, 0.95, -d / 2 + 0.025, 0.24, 1, 0.01); cyl('gold', 0.03, 0.75, -d / 2 + 0.015, 0.06, 0.01, 0.06, 14, [H, 0, 0]); break;
    case 'barber': {   // кресло лицом к зеркалу на стене; под зеркалом полка с пузырьками
      cyl('steel', 0, 0.03, 0, 0.3, 0.06, 0.32, 18); cyl('steel', 0, 0.25, 0, 0.06, 0.4, 0.06, 12); const m = shop === 12 ? 'dark' : 'canvasR'; box(m, 0, 0.5, 0, 0.56, 0.14, 0.52); box(m, 0.29, 0.86, 0, 0.12, 0.66, 0.5); box(m, 0.29, h - 0.05, 0, 0.1, 0.16, 0.28); for (const e of [-1, 1]) box('steel', 0, 0.72, e * 0.33, 0.5, 0.05, 0.07); box('steel', -0.36, 0.2, 0, 0.12, 0.03, 0.4);
      const far = -(w / 2 + (shop === 12 ? 0.9 : 0.75)) + 0.02; box('planks', far, 1.5, 0, 0.03, 1, 0.76); box('sky', far + 0.02, 1.5, 0, 0.01, 0.9, 0.66); box('planks', far + 0.09, 0.95, 0, 0.18, 0.04, 0.8); for (let i = 0; i < 4; i++) cyl((['glass', 'red', 'cream', 'blue'] as const)[i], far + 0.1, 1.04, -0.27 + i * 0.17, 0.03, 0.14, 0.03, 8); break; }
    case 'crates': for (const [a, y, b, s] of [[-0.02, 0.24, -0.6, 0.1], [0, 0.24, 0.02, -0.05], [-0.03, 0.24, 0.62, 0.04], [-0.02, 0.7, -0.28, 0.08], [0, 0.7, 0.34, -0.1]] as const) { box('planks', a, y, b, 0.86, 0.45, 0.54, s); box('cream', a + 0.44, y, b, 0.01, 0.2, 0.3, s); } for (let i = 0; i < 10; i++) cyl((['red', 'steel', 'mustard'] as const)[i % 3], -0.2 + (i % 3) * 0.2, i < 7 ? 1 : 1.2, -0.35 + Math.floor(i / 3) * 0.24 + (i > 6 ? -0.3 : 0), 0.07, 0.17, 0.07, 10); break;
    case 'cabinet': box('cream', 0, h / 2, 0.02, w, h, d - 0.04); box('dark', 0, 1.28, -d / 2 + 0.03, w - 0.12, 1.05, 0.01); for (const y of [0.85, 1.2, 1.55]) { box('steel', 0, y, -d / 2 + 0.04, w - 0.12, 0.02, 0.06); for (let i = 0; i < 6; i++) cyl((['glass', 'cream', 'red', 'blue'] as const)[(i + Math.round(y * 10)) % 4], -0.32 + i * 0.128, y + 0.09, -d / 2 + 0.045, 0.035, 0.15, 0.035, 8); } box('glass', 0, 1.28, -d / 2 - 0.0, w - 0.12, 1.05, 0.01); break;
    case 'seats': for (let i = 0; i < 3; i++) { const a = -0.62 + i * 0.62; box('canvasR', a, 0.43, 0, 0.5, 0.08, 0.46); box('canvasR', a, 0.7, d / 2 - 0.05, 0.5, 0.42, 0.06); } for (let i = 0; i < 4; i++) { box('dark', -0.93 + i * 0.62, 0.32, 0, 0.05, 0.64, d - 0.06); } break;
  }
}
function makeShops(kk: Kit) {
  const k = K(kk), r = rnd(113), F = SHOP_FLOOR;
  SLUM_FRONT.forEach(([x, z, w, d, , shop], hi) => {
    if (!shopWalk(shop)) return;
    const front = z + d / 2, D = houseRoom(d), zb = front - D, door = x + houseDoorDx(hi, w, x), iw = w - 0.6, G = GOODS[shop % GOODS.length];
    k.ground(shop % 3 === 0 ? 'tile' : 'lino', W(x - iw / 2), zb, W(x + iw / 2), front - 0.3, 0.03);
    k.box('plaster', W(x), F - 0.04, zb + D / 2, iw, 0.06, D - 0.3); for (const s of [-1, 1]) k.box('plaster', W(x + s * (iw / 2 - 0.01)), F / 2, zb + D / 2 - 0.15, 0.02, F - 0.1, D - 0.3);
    k.box('plaster', W(x), F / 2, zb + 0.01, iw, F - 0.1, 0.02);
    // лампа под потолком: абажур, ночью светится (winSlum — тот же жёлтый, что окна Сто первого)
    k.cyl('dark', W(x), F - 0.3, zb + D / 2, 0.01, 0.5, 0.01, 4); k.cyl('winSlum', W(x), F - 0.62, zb + D / 2, 0.08, 0.18, 0.32, 12, undefined, true); k.sphere('lampN', W(x), F - 0.66, zb + D / 2, 0.06);
    // прилавок: короб из досок с крашеной столешницей; полки у задней стены на стойках
    const [cx, cz, cw, cd] = shopCounter(x, w, zb, door);
    k.box(shop % 2 ? 'peel' : 'planks', W(cx), 0.47, cz, cw, 0.94, cd); k.box(shop % 2 ? 'dark' : 'chipped', W(cx), 0.97, cz, cw + 0.06, 0.06, cd + 0.08);
    const sw = w - 0.8;
    for (const y of [0.45, 1.05, 1.65, 2.2]) k.box('planks', W(x), y, zb + 0.22, sw, 0.04, 0.44);
    for (let sx = -sw / 2; sx <= sw / 2 + 0.01; sx += sw / Math.max(1, Math.round(sw / 1.6))) k.box('steel', W(x + sx), 1.1, zb + 0.04, 0.04, 2.2, 0.04);
    // товар на трёх полках; в койках и номерах полки пустые, кроме нижней со стопками белья
    for (const y of shop === 0 || shop === 6 ? [0.47] : [0.47, 1.07, 1.67]) for (let gx = -sw / 2 + 0.25; gx < sw / 2 - 0.2;) {
      const c = G.c[Math.floor(r() * G.c.length)], kind = G.kind === 'mix' ? (['box', 'can', 'bottle'] as const)[Math.floor(r() * 3)] : G.kind;
      if (r() < 0.18) { gx += 0.4; continue; }   // где-то пусто: торговля идёт
      if (kind === 'box') { const bw = 0.25 + r() * 0.3, bh = 0.15 + r() * 0.3; k.box(c, W(x + gx + bw / 2), y + 0.02 + bh / 2, zb + 0.24, bw, bh, 0.3); gx += bw + 0.05; }
      else if (kind === 'can') { for (let i = 0; i < 3; i++) k.cyl(c, W(x + gx + 0.06), y + 0.08 + i * 0.13, zb + 0.24, 0.055, 0.12, 0.055, 6); gx += 0.15; }
      else if (kind === 'bottle') { k.cyl(c, W(x + gx + 0.05), y + 0.15, zb + 0.24, 0.045, 0.26, 0.045, 5); k.cyl(c, W(x + gx + 0.05), y + 0.32, zb + 0.24, 0.018, 0.08, 0.02, 4); gx += 0.13; }
      else { k.cyl('dark', W(x + gx + 0.28), y + 0.3, zb + 0.24, 0.28, 0.2, 0.28, 12, [Math.PI / 2, 0, 0]); gx += 0.6; }
    }
    // на прилавке: весы или касса, газета; у двери — коврик из мешковины
    k.box('dark', W(cx - cw / 4), 1.1, cz, 0.35, 0.2, 0.3); k.box('cream', W(cx + cw / 4), 1.01, cz, 0.4, 0.01, 0.3, 0.3);
    k.box('canvasG', W(door), 0.035, front - 0.9, 1.0, 0.01, 0.7);
    // своё у каждой: шиномонтаж — покрышки столбом, аптека — крест, рюмочная — бочонок, номера — занавеска, видеосалон — экран
    const name = SLUM_SHOPS[shop].name;
    if (name.startsWith('ШИНО')) for (let i = 0; i < 4; i++) k.cyl('dark', W(x + (door > x ? -1 : 1) * (w / 2 - 0.8)), 0.12 + i * 0.22, front - 1.2, 0.36, 0.2, 0.36, 14);   // коробка — slumRooms.ts SHOP_EXTRA
    if (name.startsWith('АПТЕКА')) { k.box('redN', W(x), 2.85, zb + 0.03, 0.6, 0.18, 0.02); k.box('redN', W(x), 2.85, zb + 0.03, 0.18, 0.6, 0.02); }
    if (name.startsWith('РЮМОЧ')) k.cyl('planks', W(cx + cw / 2 - 0.3), 1.22, cz, 0.22, 0.45, 0.22, 12, [0, 0, Math.PI / 2]);
    if (name.startsWith('НОМЕРА')) k.box('canvasR', W(x + (door > x ? 1 : -1) * (sw / 2 - 0.6)), 1.5, zb + 0.5, 1.1, 3, 0.03);
    if (name.startsWith('ВИДЕО')) { k.box('dark', W(x), 2.6, zb + 0.5, 1.6, 0.9, 0.08); k.box('sky', W(x), 2.6, zb + 0.55, 1.45, 0.78, 0.01); }
    if (name.startsWith('ПАРИК')) { const sx = door > x ? -1 : 1; k.box('glass', W(x + sx * (iw / 2 - 0.02)), 1.6, front - 1.6, 0.01, 0.9, 0.7); }
    if (name.startsWith('ЛОМБАРД')) for (let i = 0; i < 9; i++) k.box('steel', W(cx - cw / 2 + 0.1 + i * cw / 8), 1.55, cz - 0.2, 0.02, 1.1, 0.02);   // решётка над прилавком
    for (const q of shopThings(shop, x, w, front, door)) shopThing(k, q, shop);
    // койки и номера: вместо товара — доска с ключами; тату — листы с эскизами на боковой стене
    if (shop === 0 || shop === 6) { const n = 12; k.box('plywood', W(cx), 1.55, zb + 0.5, 1.9, 1, 0.04); for (let i = 0; i < n; i++) { const a = cx - 0.78 + (i % 6) * 0.31, y = i < 6 ? 1.82 : 1.42; k.cyl('gold', W(a), y, zb + 0.535, 0.012, 0.05, 0.012, 6, [Math.PI / 2, 0, 0]); if (r() < 0.7) { k.box('steel', W(a), y - 0.09, zb + 0.535, 0.03, 0.14, 0.01); k.box('mustard', W(a), y - 0.2, zb + 0.535, 0.08, 0.1, 0.012); } } }
    if (shop === 12) for (let i = 0; i < 8; i++) k.box(i % 3 ? 'cream' : 'canvasR', W(x + (door > x ? 1 : -1) * (iw / 2 - 0.03)), 1.35 + (i % 2) * 0.5, front - 1.2 - Math.floor(i / 2) * 0.5, 0.01, 0.4, 0.3);
    void r;
  });
}

// ——— бар «Сто грамм» (#117): барабан бетономешалки на бетонных опорах, тамбур с дверью, вывеска на трубах, грузовик-кухня ———
function makeBar(kk: Kit) {
  const k = K(kk), b = P.bar, x = b.x, z = b.z, { r, rEnd, mid, cy } = BAR, L = mid / 2 + 3;
  // барабан: токарный профиль, ось — вдоль x; по нему приварены рёбра (не обручи на отлёте), спереди сварной шов
  const prof = [new THREE.Vector2(0.01, -L), new THREE.Vector2(rEnd, -L), new THREE.Vector2(r, -mid / 2), new THREE.Vector2(r, mid / 2), new THREE.Vector2(rEnd, L), new THREE.Vector2(0.01, L)];
  const lathe = new THREE.LatheGeometry(prof, 28); const t = lathe.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * Math.PI * 2 * r, t.getY(i) * 2 * L);
  k.add('drum', lathe, W(x), cy, z, [0, 0, Math.PI / 2]);
  for (const a of [-3, -1, 1, 3]) k.torus('rust', W(x + a), cy, z, r + 0.02, 0.07, [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) { k.torus('rust', W(x + s * (L - 0.05)), cy, z, rEnd - 0.05, 0.12, [0, Math.PI / 2, 0]); k.cyl('dark', W(x + s * (L + 0.05)), cy, z, 0.9, 0.3, 0.9, 16, [0, 0, Math.PI / 2]); }   // горловины торцов
  // лежит на бетонных опорах: под барабаном не пусто
  for (const s of [-1, 1]) k.box('concrete', W(x + s * 2.6), 0.35, z, 1.2, 0.7, 2 * r - 0.6);
  // тамбур из листа, дверь — стальная, на петлях, с ручкой и смотровым окошком; над ней козырёк и лампа на кронштейне; ступень из поддона
  const [vw, vd, vh] = BAR.vest, fz = z - r - vd + 0.7;
  k.box('plate', W(x), vh / 2, fz + vd / 2, vw, vh, vd); k.box('rust', W(x), vh + 0.05, fz + vd / 2 - 0.1, vw + 0.5, 0.08, vd + 0.6);
  k.box('dark', W(x), 1.06, fz - 0.03, 1.0, 2.08, 0.06); for (const s of [-1, 1]) k.box('rust', W(x + s * 0.56), 1.06, fz - 0.05, 0.1, 2.16, 0.08); k.box('rust', W(x), 2.17, fz - 0.05, 1.22, 0.1, 0.08);
  for (const y of [0.45, 1.7]) k.box('steel', W(x - 0.5), y, fz - 0.08, 0.08, 0.16, 0.05);   // петли
  k.box('gold', W(x + 0.36), 1.05, fz - 0.09, 0.05, 0.22, 0.04); k.box('black', W(x), 1.6, fz - 0.065, 0.3, 0.16, 0.01);   // ручка и окошко
  k.box('planks', W(x), 0.07, fz - 0.55, 1.4, 0.14, 1.0); k.box('steel', W(x), vh - 0.2, fz - 0.35, 0.04, 0.04, 0.6); k.sphere('lampN', W(x), vh - 0.32, fz - 0.62, 0.11);
  // вывеска на двух трубах, растяжки к барабану
  for (const s of [-1, 1]) { k.cyl('rust', W(x + s * BAR.postX), 3.8, z - b.d / 2 - 0.45, 0.07, 7.6, 0.08, 8); k.box('concrete', W(x + s * BAR.postX), 0.12, z - b.d / 2 - 0.45, 0.45, 0.24, 0.45); }
  k.box('dark', W(x), b.h + 0.8, z - b.d / 2 - 0.5, 7.2, 1.62, 0.08);
  // грузовик-кухня: кабина носом на север, капот, рама, кузов-будка с окном раздачи, колёса
  const T = BAR.truck, tx = x + T.dx, n = z - T.l / 2;
  k.box('dark', W(tx), 0.75, z, T.w - 0.5, 0.25, T.l - 0.4);   // рама
  k.box('truck', W(tx), 1.75, n + 0.9, T.w, 1.8, 1.8); k.box('truck', W(tx), 1.15, n + 0.05, T.w - 0.2, 0.7, 0.4);   // кабина и бампер-капот
  k.box('glass', W(tx), 2.2, n - 0.01, T.w - 0.4, 0.75, 0.02); for (const s of [-1, 1]) k.box('glass', W(tx + s * (T.w / 2 + 0.01)), 2.2, n + 0.9, 0.02, 0.7, 1.1);
  for (const s of [-1, 1]) k.sphere('cream', W(tx + s * 0.9), 1.15, n - 0.15, 0.13);
  k.box('chipped', W(tx), 1.85, z + 1.3, T.w + 0.1, 2.3, T.l - 2.4); k.box('dark', W(tx - T.w / 2 - 0.06), 1.9, z + 1.2, 0.04, 0.8, 1.6); k.box('planks', W(tx - T.w / 2 - 0.25), 1.48, z + 1.2, 0.4, 0.05, 1.7);   // окно раздачи и полка
  for (const zz of [n + 1.1, z + 2.4]) for (const s of [-1, 1]) k.cyl('dark', W(tx + s * (T.w / 2 - 0.2)), 0.55, zz, 0.55, 0.32, 0.55, 14, [0, 0, Math.PI / 2]);
  k.cyl('rust', W(tx + 0.6), 3.4, z + 2.8, 0.08, 0.8, 0.08, 8);   // труба печки из крыши будки
}

// ——— фургоны караванщиков (#079) и станция «Выставка» (#088) ———
function makeCaravans(kk: Kit) {
  const k = K(kk), r = rnd(79);
  for (const [x, z] of CARAVANS) {   // коробка — 7 × 3,2 м (plateau.ts): кузов 5,6 м, впереди дышло
    const bx = x + 0.5, L = 5.6, B = 2.3, y0 = 0.95;
    k.box('dark', W(bx), y0 - 0.12, z, L + 0.2, 0.18, B - 0.3);   // рама
    k.box('planks', W(bx), y0 + 0.04, z, L, 0.08, B);   // пол
    for (const s of [-1, 1]) { k.box('planks', W(bx), y0 + 0.6, z + s * (B / 2 - 0.04), L, 1.1, 0.08); k.box('planks', W(bx + s * (L / 2 - 0.04)), y0 + 0.6, z, 0.08, 1.1, B); }
    for (let i = 0; i < 4; i++) k.box('rust', W(bx - L / 2 + 0.3 + i * (L - 0.6) / 3), y0 + 0.6, z + (B / 2 + 0.01), 0.08, 1.12, 0.03);   // оковка
    // тент на дугах: полукруг брезента, дуги ржавые
    k.cyl(r() < 0.5 ? 'tarp' : 'tarpG', W(bx), y0 + 1.15, z, B / 2 + 0.06, L - 0.1, B / 2 + 0.06, 14, [0, 0, Math.PI / 2], true);
    for (let i = 0; i < 4; i++) k.torus('rust', W(bx - L / 2 + 0.4 + i * (L - 0.8) / 3), y0 + 1.15, z, B / 2 + 0.08, 0.035, [0, Math.PI / 2, 0], Math.PI);
    // колёса со спицами, оси, дышло с поперечиной, фонарь на крюке, ступенька сзади
    for (const ax of [bx - L / 2 + 1.1, bx + L / 2 - 1.1]) { k.cyl('dark', W(ax), 0.55, z, 0.06, B + 0.5, 0.06, 6, [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) { const wz = z + s * (B / 2 + 0.15); k.torus('dark', W(ax), 0.55, wz, 0.5, 0.07); k.cyl('rust', W(ax), 0.55, wz, 0.1, 0.14, 0.1, 8, [Math.PI / 2, 0, 0]);
        for (let sp = 0; sp < 6; sp++) k.add('planks', new THREE.BoxGeometry(0.05, 0.9, 0.05), W(ax), 0.55, wz, [0, 0, sp * Math.PI / 6]); } }
    k.add('planks', new THREE.BoxGeometry(1.6, 0.1, 0.1), W(bx - L / 2 - 0.75), 0.75, z, [0, 0, -0.25]); k.box('planks', W(bx - L / 2 - 1.4), 0.55, z, 0.1, 0.1, 1.1);
    k.cyl('steel', W(bx + L / 2 - 0.2), y0 + 1.8, z + B / 2, 0.08, 0.2, 0.08, 8); k.sphere('lampN', W(bx + L / 2 - 0.2), y0 + 1.65, z + B / 2, 0.06);
    k.box('planks', W(bx + L / 2 + 0.25), 0.5, z, 0.35, 0.06, 0.9);
    for (let i = 0; i < 2; i++) k.box('planks', W(bx - 1 + i * 1.1), y0 + 0.4, z, 0.7, 0.6, 0.6, r());   // ящики в кузове
  }
}
function makeStation(kk: Kit) {
  const k = K(kk), St = P.station, fz = St.z - St.d / 2, n = 8, step = St.w / n;
  const TP = TOP_STATION_PLAT, TS = TOP_STATION_STAIRS;
  // 1. Вестибюль станции
  k.box('concrete', W(St.x), St.h / 2, St.z, St.w, St.h, St.d, 0);
  k.box('white', W(St.x), St.h + 0.4, St.z, St.w + 4, 0.8, St.d + 6); k.box('steel', W(St.x), St.h + 0.02, fz - 2.95, St.w + 4, 0.1, 0.1);
  k.box('concrete', W(St.x), 0.3, fz - 0.06, St.w + 0.1, 0.6, 0.12);   // цоколь
  for (let i = 0; i <= n; i++) k.box('cream', W(Math.min(Math.max(St.x - St.w / 2 + i * step, St.x - St.w / 2 + 0.3), St.x + St.w / 2 - 0.3)), St.h / 2, fz - 0.05, 0.6, St.h, 0.1);
  for (let i = 0; i < n; i++) { const cx = St.x - St.w / 2 + (i + 0.5) * step; if (i === n / 2 - 1 || i === n / 2) continue;
    k.box('dark', W(cx), 3.4, fz - 0.03, step - 0.9, 4.6, 0.04); k.box('glass', W(cx), 3.4, fz - 0.08, step - 0.9, 4.6, 0.03);
    for (const y of [2.3, 4.5]) k.box('steel', W(cx), y, fz - 0.1, step - 0.9, 0.06, 0.05); k.box('steel', W(cx), 3.4, fz - 0.1, 0.06, 4.6, 0.05); }
  // портал входа в вестибюль
  k.box('dark', W(St.x), 1.6, fz - 0.05, step * 2 - 0.9, 3.2, 0.06); for (const s of [-1, 1]) k.box('glass', W(St.x + s * 0.9), 1.4, fz - 0.1, 1.7, 2.6, 0.03); k.box('steel', W(St.x), 1.4, fz - 0.11, 0.08, 2.6, 0.05);
  k.box('white', W(St.x), 2.98, fz - 1.6, step * 2 + 1, 0.22, 3.2); k.box('steel', W(St.x), 2.84, fz - 3.15, step * 2 + 1, 0.12, 0.1);
  const cx = St.x + St.w / 2 - step / 2; k.cyl('cream', W(cx), 6.35, fz - 0.05, 0.55, 0.12, 0.55, 24, [Math.PI / 2, 0, 0]); k.box('dark', W(cx), 6.5, fz - 0.12, 0.05, 0.36, 0.02); k.add('dark', new THREE.BoxGeometry(0.05, 0.26, 0.02), W(cx + 0.1), 6.3, fz - 0.12, [0, 0, -2.1]); k.box('steel', W(cx), (6.85 + St.h) / 2, fz - 0.06, 0.1, St.h - 6.85 + 0.02, 0.08);
  k.box('cyan', W(St.x), St.h - 0.6, fz - 0.09, St.w - 6, 0.15, 0.15);

  // 2. Балка монорельса до конца перрона, дополнительные опоры и тупиковый буфер (#184)
  const bx0 = P.edge.x0 - 2, bx1 = TP.x1 + 1.5;
  k.box('concrete', W((bx0 + bx1) / 2), P.rail.h - 0.35, P.rail.z, bx1 - bx0, 1.1, 1.6);
  k.box('steel', W((bx0 + bx1) / 2), P.rail.h + 0.22, P.rail.z, bx1 - bx0, 0.16, 0.65);
  for (const x of [-124, -104]) { k.box('concrete', W(x), (P.rail.h - 0.9) / 2, P.rail.z, 1.5, P.rail.h - 0.9, 1.5); k.box('concrete', W(x), P.rail.h - 1.0, P.rail.z, 2.0, 0.45, 2.4); }
  // тупиковый упор с красным фонарём в конце балки
  k.box('dark', W(bx1 - 0.5), P.rail.h + 0.75, P.rail.z, 0.7, 1.2, 1.8); k.box('mustard', W(bx1 - 0.88), P.rail.h + 0.85, P.rail.z, 0.06, 0.45, 1.5); k.sphere('redN', W(bx1 - 0.5), P.rail.h + 1.5, P.rail.z, 0.16);

  // 3. Полноценный верхний перрон, навес 50-х, скамьи, валидатор и детализированный вагон «Стрела» (#184, #175)
  const px = (TP.x0 + TP.x1) / 2, pz = (TP.z0 + TP.z1) / 2, pw = TP.x1 - TP.x0, pd = TP.z1 - TP.z0, py = TP.y;
  k.box('concrete', W(px), py - 0.22, pz, pw, 0.45, pd);
  k.box('gold', W(px), py + 0.015, TP.z0 + 0.28, pw, 0.02, 0.18);
  for (const x of [-126, -118, -108, -98.6]) k.box('concrete', W(x), (py - 0.45) / 2, 152.2, 0.75, py - 0.45, 0.75);
  // навес над верхним перроном
  for (const x of [-128, -118, -108, -98.2]) k.cyl('steel', W(x), py + 1.65, TP.z1 - 0.22, 0.1, 3.3, 0.1, 8);
  k.box('white', W(px), py + 3.4, pz - 0.15, pw + 0.8, 0.28, pd + 1.1);
  k.box('cyan', W(px), py + 3.28, TP.z0 - 0.72, pw + 0.6, 0.08, 0.06);
  for (const x of [-123, -115, -107, -100]) { k.box('dark', W(x), py + 3.22, pz, 1.8, 0.08, 0.24); k.box('lampN', W(x), py + 3.17, pz, 1.55, 0.03, 0.14); }
  // перила верхнего перрона (с посадочными проёмами к дверям вагона и выходом на лестницу x = -99.8..-97.4)
  const prail = (a: number, b: number, z: number) => {
    if (b - a < 0.2) return;
    k.box('steel', W((a + b) / 2), py + 1.0, z, b - a, 0.05, 0.05);
    k.box('steel', W((a + b) / 2), py + 0.52, z, b - a, 0.035, 0.035);
    const cnt = Math.max(1, Math.round((b - a) / 1.6));
    for (let i = 0; i <= cnt; i++) k.box('steel', W(a + (b - a) * i / cnt), py + 0.5, z, 0.05, 1.0, 0.05);
  };
  prail(TP.x0 + 0.06, -118.8, TP.z0 + 0.06);
  prail(-116.3, -113.7, TP.z0 + 0.06);
  prail(-111.2, TP.x1 - 0.06, TP.z0 + 0.06);
  prail(TP.x0 + 0.06, TS.upper.x0, TP.z1 - 0.06);
  for (const x of [TP.x0 + 0.06, TP.x1 - 0.06]) {
    k.box('steel', W(x), py + 1.0, pz, 0.05, 0.05, pd);
    k.box('steel', W(x), py + 0.52, pz, 0.035, 0.035, pd);
    for (const z of [TP.z0 + 0.1, pz, TP.z1 - 0.1]) k.box('steel', W(x), py + 0.5, z, 0.05, 1.0, 0.05);
  }
  // скамьи и тумба валидатора наверху
  for (const x of [-123, -106]) { k.box('planks', W(x), py + 0.45, TP.z1 - 0.55, 1.6, 0.06, 0.45); k.box('planks', W(x), py + 0.8, TP.z1 - 0.34, 1.6, 0.4, 0.05); for (const s of [-1, 1]) k.box('dark', W(x + s * 0.7), py + 0.22, TP.z1 - 0.55, 0.06, 0.44, 0.4); }
  k.box('steel', W(-115), py + 0.52, TP.z0 + 0.25, 0.55, 1.04, 0.34); k.box('greenN', W(-115.1), py + 0.96, TP.z0 + 0.43, 0.1, 0.06, 0.02);
  // ретро-вагон монорельса «Стрела» 50-х (тот же, что внизу!)
  makeMonorailCar(kk, W(-115), P.rail.h + 0.25, P.rail.z, 1);

  // 4. Честная двухмаршевая лестница с верхнего перрона вниз на площадь станции (#184, вид из тех же координат, что TOP_STATION_STAIRS)
  const bar3 = (m: SK, a: [number, number, number], b: [number, number, number], t: number) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
    k.add(m, new THREE.BoxGeometry(t, t, len + 0.04), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, [-Math.asin(dy / len), Math.atan2(dx, dz), 0]);
  };
  const drawFlight = (f: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }, steps: number, solidBase = false) => {
    const cx2 = (f.x0 + f.x1) / 2, fw = f.x1 - f.x0, fl = f.z1 - f.z0, dy = (f.y1 - f.y0) / steps;
    for (let i = 0; i < steps; i++) {
      const z = f.z0 + (i + 0.5) * fl / steps, top = Math.max(f.y0 + i * dy, f.y0 + (i + 1) * dy);
      k.box('concrete', W(cx2), top - 0.09, z, fw, 0.18, fl / steps + 0.02);
      if (solidBase && top > 0.25) k.box('concrete', W(cx2), (top - 0.16) / 2, z, fw - 0.06, top - 0.16, fl / steps + 0.02);
    }
    for (const sx of [f.x0 + 0.15, f.x1 - 0.15]) bar3('concrete', [W(sx), f.y0 - 0.22, f.z0], [W(sx), f.y1 - 0.22, f.z1], 0.34);
    for (const sx of [f.x0 + 0.06, f.x1 - 0.06]) {
      bar3('steel', [W(sx), f.y0 + 1.0, f.z0], [W(sx), f.y1 + 1.0, f.z1], 0.05);
      bar3('steel', [W(sx), f.y0 + 0.52, f.z0], [W(sx), f.y1 + 0.52, f.z1], 0.035);
      for (let i = 0; i <= 7; i++) { const t = i / 7; k.box('steel', W(sx), f.y0 + (f.y1 - f.y0) * t + 0.5, f.z0 + fl * t, 0.05, 1.0, 0.05); }
    }
  };
  drawFlight(TS.upper, 25, true);
  drawFlight(TS.lower, 25);
  // промежуточная площадка на y = 4.5 + колонны до земли + перила + лампа
  const M = TS.mid, mx = (M.x0 + M.x1) / 2, mz = (M.z0 + M.z1) / 2, mw = M.x1 - M.x0, md = M.z1 - M.z0;
  k.box('concrete', W(mx), M.y - 0.18, mz, mw, 0.36, md);
  for (const x of [M.x0 + 0.3, M.x1 - 0.3]) k.box('concrete', W(x), (M.y - 0.36) / 2, M.z1 - 0.3, 0.45, M.y - 0.36, 0.45);
  for (const x of [TS.lower.x0 + 0.25, TS.lower.x1 - 0.25]) k.box('concrete', W(x), 1.1, (TS.lower.z0 + TS.lower.z1) / 2, 0.36, 2.2, 0.36);
  // перила промежуточной площадки (юг, запад, восток)
  k.box('steel', W(mx), M.y + 1.0, M.z1 - 0.06, mw, 0.05, 0.05); k.box('steel', W(mx), M.y + 0.52, M.z1 - 0.06, mw, 0.035, 0.035);
  for (let i = 0; i <= 4; i++) k.box('steel', W(M.x0 + mw * i / 4), M.y + 0.5, M.z1 - 0.06, 0.05, 1.0, 0.05);
  for (const x of [M.x0 + 0.06, M.x1 - 0.06]) { k.box('steel', W(x), M.y + 1.0, mz, 0.05, 0.05, md); k.box('steel', W(x), M.y + 0.52, mz, 0.035, 0.035, md); k.box('steel', W(x), M.y + 0.5, mz, 0.05, 1.0, 0.05); }
  // аккуратный портал входа на лестницу снизу (для вывески «НА ПЕРРОН ▲»)
  const lx = (TS.lower.x0 + TS.lower.x1) / 2;
  for (const s of [-1, 1]) k.cyl('steel', W(lx + s * 1.15), 1.6, TS.lower.z0 - 0.1, 0.06, 3.2, 0.07, 8);
  k.box('dark', W(lx), 2.95, TS.lower.z0 - 0.1, 2.5, 0.55, 0.08);
  k.ground('slab', W(TS.lower.x0 - 1.5), 147.2, W(TS.lower.x1 + 1.2), TS.lower.z0, 0.026);
}

// ——— Яма (#187): бойцовская арена с входной аркой, профлистом, сеткой-клеткой, трибунами, рингом и фермами прожекторов ———
function makeYama(kk: Kit) {
  const k = K(kk), Y = P.yama, hs = Y.s / 2, r = rnd(187);
  // утрамбованное дно арены и меловой круг ринга
  k.ground('dirt', W(Y.x - hs), Y.z - hs, W(Y.x + hs), Y.z + hs, 0.03);
  k.ground('loam', W(Y.x - 6.5), Y.z - 6.5, W(Y.x + 6.5), Y.z + 6.5, 0.036);
  k.torus('paint', W(Y.x), 0.045, Y.z, 5.2, 0.09, [Math.PI / 2, 0, 0]);
  // четыре столба ринга с канатами (внутри круга радиусом 5,6 м — не мешают ходить, но задают центр боя!)
  const ringR = 5.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.cyl('rust', W(Y.x + sx * ringR), 0.85, Y.z + sz * ringR, 0.07, 1.7, 0.08, 8);
    k.box(sx * sz > 0 ? 'red' : 'blue', W(Y.x + sx * ringR), 1.0, Y.z + sz * ringR, 0.18, 0.9, 0.18);
  }
  for (const y of [0.55, 1.0, 1.45]) {
    for (const s of [-1, 1]) {
      k.box('cream', W(Y.x), y, Y.z + s * ringR, ringR * 2, 0.03, 0.03);
      k.box('cream', W(Y.x + s * ringR), y, Y.z, 0.03, 0.03, ringR * 2);
    }
  }
  // ограждение Ямы: снизу — щиты из профлиста/ржавого железа на столбах, сверху (1,6..2,8 м) — сетка-клетка с обвязкой
  const fenceSeg = (x0: number, z0: number, x1: number, z1: number) => {
    const alongX = Math.abs(z1 - z0) < 0.01, len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.round(len / 2.2));
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, mx = x0 + (x1 - x0) * (a + b) / 2, mz = z0 + (z1 - z0) * (a + b) / 2, seg = len / n;
      const mat: SK = (['iron', 'rust', 'corrCoral', 'corrTeal', 'galv'] as SK[])[Math.floor(r() * 5)];
      // нижний щит (0..1.6 м)
      k.box(mat, W(mx), 0.8, mz, alongX ? seg - 0.04 : 0.18, 1.6, alongX ? 0.18 : seg - 0.04);
      // решётка-клетка сверху (1.6..2.8 м)
      for (const hy of [1.62, 2.2, 2.78]) k.box('dark', W(mx), hy, mz, alongX ? seg : 0.08, 0.06, alongX ? 0.08 : seg);
      const bars = Math.max(2, Math.round(seg / 0.55));
      for (let j = 1; j < bars; j++) {
        const f = a + (b - a) * j / bars;
        k.box('steel', W(x0 + (x1 - x0) * f), 2.2, z0 + (z1 - z0) * f, 0.03, 1.16, 0.03);
      }
      // стойка-двутавр на стыке секций
      const px = x0 + (x1 - x0) * a, pz = z0 + (z1 - z0) * a;
      k.box('dark', W(px), 1.45, pz, 0.16, 2.9, 0.16);
    }
    k.box('dark', W(x1), 1.45, z1, 0.16, 2.9, 0.16);
  };
  fenceSeg(Y.x - hs, Y.z - hs, Y.x + hs, Y.z - hs);
  fenceSeg(Y.x - hs, Y.z + hs, Y.x + hs, Y.z + hs);
  fenceSeg(Y.x + hs, Y.z - hs, Y.x + hs, Y.z + hs);
  fenceSeg(Y.x - hs, Y.z - hs, Y.x - hs, Y.z - 4);
  fenceSeg(Y.x - hs, Y.z + 4, Y.x - hs, Y.z + hs);

  // входная арка с прочным креплением вывески «ЯМА» (больше не летает! #187)
  const gx = Y.x - hs;
  for (const s of [-1, 1]) {
    const gz = Y.z + s * 3.55;
    k.box('concrete', W(gx), 0.25, gz, 0.72, 0.5, 0.72);
    k.box('rust', W(gx), 2.35, gz, 0.36, 4.7, 0.36);
    for (const dy of [1.2, 2.4, 3.6]) k.box('steel', W(gx), dy, gz, 0.44, 0.08, 0.44);
  }
  // ферменная перемычка над входом и подложка щита вывески
  k.box('dark', W(gx), 4.05, Y.z, 0.28, 1.35, 7.4);
  for (const y of [3.35, 4.75]) k.box('rust', W(gx), y, Y.z, 0.42, 0.14, 7.6);
  // лампочки над входом в Яму
  for (let i = -3; i <= 3; i++) k.sphere(i % 2 ? 'redN' : 'goldN', W(gx - 0.24), 3.22, Y.z + i * 0.9, 0.09);

  // зрительские скамьи-трибуны в два яруса вдоль северной, южной и восточной стен (внутри коробок bench)
  const benchRow = (x: number, z: number, len: number, alongX: boolean) => {
    k.box('planks', W(x), 0.45, z, alongX ? len : 0.48, 0.08, alongX ? 0.48 : len);
    k.box('planks', W(x + (alongX ? 0 : 0.3)), 0.82, z + (alongX ? (z < Y.z ? -0.3 : 0.3) : 0), alongX ? len : 0.44, 0.08, alongX ? 0.44 : len);
    const n = Math.max(2, Math.round(len / 2.8));
    for (let i = 0; i <= n; i++) {
      const o = -len / 2 + len * i / n;
      k.box('concrete', W(x + (alongX ? o : 0)), 0.22, z + (alongX ? 0 : o), 0.35, 0.44, 0.35);
      k.box('dark', W(x + (alongX ? o : 0.3)), 0.41, z + (alongX ? (z < Y.z ? -0.3 : 0.3) : o), 0.14, 0.82, 0.14);
    }
  };
  benchRow(Y.x + 1, Y.z - hs + 1.2, Y.s - 6, true);
  benchRow(Y.x + 1, Y.z + hs - 1.2, Y.s - 6, true);
  benchRow(Y.x + hs - 1.2, Y.z, Y.s - 6, false);

  // столик букмекера у входа с ящиками и лампой
  const bx = Y.x - hs - 1.5, bz = Y.z - 5.6;
  k.box('planks', W(bx), 0.46, bz, 1.3, 0.92, 0.8);
  k.box('dark', W(bx), 0.95, bz, 1.38, 0.06, 0.86);
  k.box('planks', W(bx + 0.1), 1.45, bz + 0.38, 1.2, 0.9, 0.06);
  k.cyl('steel', W(bx - 0.55), 1.35, bz - 0.3, 0.025, 0.8, 0.025, 6);
  k.sphere('lampN', W(bx - 0.55), 1.78, bz - 0.3, 0.09);

  // 4 решётчатые мачты прожекторов по углам арены (с двойными фонарями, направленными на ринг)
  for (const [mx, mz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = Y.x + mx * (hs + 2), pz = Y.z + mz * (hs + 2);
    k.box('concrete', W(px), 0.25, pz, 0.85, 0.5, 0.85);
    for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) k.box('steel', W(px + dx), 5.0, pz + dz, 0.06, 10.0, 0.06);
    for (let y = 1.4; y < 9.8; y += 1.4) {
      k.box('steel', W(px), y, pz + 0.18, 0.4, 0.05, 0.05); k.box('steel', W(px), y, pz - 0.18, 0.4, 0.05, 0.05);
      k.box('steel', W(px + 0.18), y, pz, 0.05, 0.05, 0.4); k.box('steel', W(px - 0.18), y, pz, 0.05, 0.05, 0.4);
    }
    // площадка и два направленных прожектора наверху
    k.box('dark', W(px), 9.95, pz, 0.9, 0.12, 0.9);
    const a = Math.atan2(-mx, -mz);
    for (const off of [-0.35, 0.35]) {
      const fx = px + Math.cos(a) * off, fz = pz - Math.sin(a) * off;
      k.add('dark', new THREE.BoxGeometry(0.55, 0.45, 0.42), W(fx), 10.32, fz, [0.35, a, 0]);
      k.add('lampN', new THREE.BoxGeometry(0.46, 0.36, 0.04), W(fx + Math.sin(a) * 0.22), 10.25, fz + Math.cos(a) * 0.22, [0.35, a, 0]);
    }
  }
}

// ——— Часовня (#185), Клиника Ады и Штаб Гвоздя: настоящая архитектура вместо глухих кубов ———
function makeLandmarks(kk: Kit) {
  const k = K(kk);
  // 1. ЧАСОВНЯ (#185): цоколь с контрфорсами, оштукатуренные и дощатые стены, двускатная крыша со свесами, окна, крыльцо и звонница с колоколом
  const Ch = P.chapel, chx = Ch.x, chz = Ch.z, chw = Ch.w, chd = Ch.d, chh = Ch.h, fz = chz - chd / 2;
  k.box('concrete', W(chx), 0.35, chz, chw + 0.35, 0.7, chd + 0.35);
  k.box('plaster', W(chx), chh / 2 + 0.2, chz, chw, chh - 0.4, chd);
  // деревянная обшивка цокольного пояса и вертикальные пилястры-контрфорсы по бокам
  k.box('planks', W(chx), 1.35, chz, chw + 0.08, 1.3, chd + 0.08);
  for (let dz = -chd / 2 + 1.2; dz <= chd / 2 - 1.1; dz += 3.8) {
    for (const s of [-1, 1]) k.box('concrete', W(chx + s * (chw / 2 + 0.16)), chh * 0.45, chz + dz, 0.34, chh * 0.9, 0.55);
  }
  // двускатная крыша со свесами и закрытыми фронтонами
  const roofRise = 3.2, slopeRun = chw / 2 + 0.7, slopeAng = Math.atan2(roofRise, chw / 2), slopeLen = Math.hypot(slopeRun, Math.tan(slopeAng) * slopeRun);
  for (const s of [-1, 1]) {
    k.add('felt', new THREE.BoxGeometry(slopeLen, 0.18, chd + 1.2), W(chx + s * slopeRun / 2), chh + roofRise - Math.tan(slopeAng) * slopeRun / 2, chz, [0, 0, -s * slopeAng]);
    k.box('rust', W(chx + s * (chw / 2 + 0.65)), chh - 0.25, chz, 0.14, 0.2, chd + 1.2);
  }
  k.cyl('rust', W(chx), chh + roofRise + 0.06, chz, 0.14, chd + 1.2, 0.14, 8, [Math.PI / 2, 0, 0]);
  // фронтоны спереди и сзади (треугольники)
  const gableShape = new THREE.Shape(); gableShape.moveTo(-chw / 2, 0); gableShape.lineTo(chw / 2, 0); gableShape.lineTo(0, roofRise); gableShape.closePath();
  for (const gz of [fz, chz + chd / 2 - 0.2]) k.add('plaster', new THREE.ExtrudeGeometry(gableShape, { depth: 0.2, bevelEnabled: false }), W(chx), chh, gz);
  // высокие окна с рамами и тёплым светом ночью вдоль обеих боковых стен и на фасаде
  for (let i = 0; i < 4; i++) {
    const wz = fz + 2.7 + i * 4.1;
    for (const s of [-1, 1]) {
      const wx = chx + s * (chw / 2 + 0.04);
      k.box('planks', W(wx), 4.2, wz, 0.12, 3.2, 1.35);
      k.box('winSlum', W(wx + s * 0.04), 4.2, wz, 0.04, 2.85, 1.05);
      k.box('planks', W(wx + s * 0.06), 4.2, wz, 0.04, 2.85, 0.08);
      k.box('planks', W(wx + s * 0.06), 4.75, wz, 0.04, 0.08, 1.05);
    }
  }
  // круглое окно-роза на северном фронтоне
  k.cyl('planks', W(chx), 6.2, fz - 0.06, 0.95, 0.14, 0.95, 16, [Math.PI / 2, 0, 0]);
  k.cyl('winSlum', W(chx), 6.2, fz - 0.11, 0.78, 0.06, 0.78, 16, [Math.PI / 2, 0, 0]);
  // парадный вход с севера: крыльцо со ступенями, навес на двух столбах, двустворчатая дверь с оковкой, фонарь
  for (let j = 0; j < 2; j++) k.box('concrete', W(chx), 0.12 + j * 0.16, fz - 1.3 + j * 0.45, 3.6 - j * 0.4, 0.24 + j * 0.16, 1.4 - j * 0.4);
  k.box('planks', W(chx), 1.85, fz - 0.06, 2.2, 3.1, 0.14);
  k.box('rust', W(chx), 1.85, fz - 0.13, 0.08, 3.0, 0.05);
  for (const s of [-1, 1]) {
    k.box('planks', W(chx + s * 1.65), 1.9, fz - 1.5, 0.22, 3.6, 0.22);
    k.box('rust', W(chx + s * 0.55), 1.6, fz - 0.14, 0.9, 0.08, 0.04);
  }
  k.box('felt', W(chx), 3.75, fz - 0.9, 3.9, 0.18, 2.0);
  k.box('steel', W(chx), 3.55, fz - 1.7, 0.06, 0.24, 0.06); k.sphere('lampN', W(chx), 3.35, fz - 1.7, 0.14);
  // ярусная колокольня-звонница с подвешенным колоколом и золочёным куполом со шпилем
  const bz = fz + 3.2, by = chh + 1.8;
  k.box('plaster', W(chx), by + 1.4, bz, 4.4, 3.2, 4.4);
  k.box('concrete', W(chx), by + 3.05, bz, 4.8, 0.25, 4.8);
  // открытая звонница: 4 угловых столба + бронзовый колокол на балке
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('planks', W(chx + sx * 1.65), by + 4.5, bz + sz * 1.65, 0.42, 2.7, 0.42);
  k.box('planks', W(chx), by + 5.75, bz, 3.8, 0.22, 0.22);
  k.cyl('steel', W(chx), by + 5.45, bz, 0.07, 0.65, 0.07, 8);
  k.cyl('gold', W(chx), by + 4.7, bz, 0.35, 1.05, 0.65, 14);
  k.box('felt', W(chx), by + 6.0, bz, 4.6, 0.35, 4.6);
  // барабан и золотой купол со шпилем
  k.cyl('plaster', W(chx), by + 6.75, bz, 1.35, 1.2, 1.45, 12);
  k.sphere('gold', W(chx), by + 7.9, bz, 1.45);
  k.cyl('gold', W(chx), by + 10.1, bz, 0.06, 2.0, 0.12, 8);
  k.box('gold', W(chx), by + 10.35, bz, 0.85, 0.08, 0.08);
  // плиточная дорожка к входу в часовню (#185)
  k.ground('slab', W(chx - 2.6), fz - 9.5, W(chx + 2.6), fz - 1.5, 0.025);

  // 2. КЛИНИКА АДЫ: цоколь, оштукатуренный медпункт с большими окнами, козырьком, пандусом и светящимся красным крестом
  const Cl = P.clinic, clx = Cl.x, clz = Cl.z, clw = Cl.w, cld = Cl.d, clh = Cl.h, clf = clz - cld / 2;
  k.box('concrete', W(clx), 0.28, clz, clw + 0.3, 0.56, cld + 0.3);
  k.box('plaster', W(clx), clh / 2 + 0.15, clz, clw, clh - 0.3, cld);
  k.box('paintTeal', W(clx), 0.95, clz, clw + 0.06, 0.85, cld + 0.06);
  k.box('felt', W(clx), clh + 0.12, clz, clw + 0.9, 0.26, cld + 1.0);
  k.box('white', W(clx), clh + 0.28, clf - 0.45, clw + 0.95, 0.12, 0.14);
  // козырёк над входом на двух стойках + двустворчатая дверь с окошками + ступенька
  k.box('white', W(clx), 2.85, clf - 1.0, 3.6, 0.16, 2.0);
  for (const s of [-1, 1]) k.cyl('steel', W(clx + s * 1.55), 1.4, clf - 1.8, 0.06, 2.8, 0.06, 8);
  k.box('concrete', W(clx), 0.08, clf - 0.55, 2.4, 0.16, 1.1);
  k.box('steel', W(clx), 1.25, clf - 0.05, 1.9, 2.35, 0.08);
  for (const s of [-1, 1]) k.box('glass', W(clx + s * 0.44), 1.55, clf - 0.09, 0.62, 0.9, 0.03);
  // окна с тёплым светом и переплётами на фасаде и сбоку
  for (const ox of [-3.9, 3.9]) {
    k.box('white', W(clx + ox), 2.25, clf - 0.05, 2.1, 1.5, 0.08);
    k.box('winSlum', W(clx + ox), 2.25, clf - 0.09, 1.85, 1.25, 0.04);
    k.box('white', W(clx + ox), 2.25, clf - 0.11, 0.07, 1.25, 0.03);
  }
  for (const s of [-1, 1]) for (const oz of [-1.8, 1.8]) {
    k.box('white', W(clx + s * (clw / 2 + 0.04)), 2.25, clz + oz, 0.08, 1.5, 1.8);
    k.box('winSlum', W(clx + s * (clw / 2 + 0.08)), 2.25, clz + oz, 0.04, 1.25, 1.55);
  }
  // светящийся красный крест на стальной раме над козырьком
  k.box('dark', W(clx), clh + 1.1, clf - 0.15, 2.2, 2.0, 0.12);
  k.box('redN', W(clx), clh + 1.1, clf - 0.24, 0.48, 1.55, 0.06);
  k.box('redN', W(clx), clh + 1.1, clf - 0.24, 1.55, 0.48, 0.06);
  k.ground('slab', W(clx - 2.4), clf - 6.0, W(clx + 2.4), clf - 0.9, 0.025);

  // 3. ШТАБ ГВОЗДЯ: три рельефных грузовых контейнера в два яруса, с гофрами, настилом, ограждением, лестницей и антенной
  const G = P.gvozd, gw = G.w / 3 - 0.12, gh = G.h / 2;
  const container = (cx2: number, cy: number, cz2: number, m: SK) => {
    k.box(m, W(cx2), cy, cz2, gw, gh, G.d);
    for (const s of [-1, 1]) {
      k.box('dark', W(cx2 + s * (gw / 2 - 0.08)), cy, cz2, 0.18, gh + 0.04, G.d + 0.04);
      for (let z = -G.d / 2 + 0.6; z < G.d / 2 - 0.4; z += 0.9) k.box('dark', W(cx2 + s * (gw / 2 + 0.02)), cy, cz2 + z, 0.04, gh - 0.24, 0.14);
    }
    k.box('dark', W(cx2), cy, cz2 - G.d / 2 - 0.04, gw - 0.5, gh - 0.35, 0.06);
    k.box('steel', W(cx2), cy, cz2 - G.d / 2 - 0.08, 0.06, gh - 0.4, 0.04);
  };
  container(G.x - G.w / 3, gh / 2, G.z, 'corrCoral');
  container(G.x, gh / 2, G.z, 'rust');
  container(G.x + G.w / 3, gh / 2, G.z, 'iron');
  container(G.x, gh + gh / 2, G.z, 'corrTeal');
  // окно-бойница и прожектор на верхнем контейнере, перила на крыше боковых контейнеров
  k.box('winSlum', W(G.x), gh + gh * 0.55, G.z - G.d / 2 - 0.09, 1.4, 0.65, 0.04);
  k.box('planks', W(G.x - G.w / 3), gh + 0.05, G.z, gw - 0.2, 0.08, G.d - 0.4);
  k.box('steel', W(G.x - G.w / 3), gh + 0.95, G.z - G.d / 2 + 0.1, gw - 0.2, 0.05, 0.05);
  for (const ox of [-gw / 2 + 0.2, 0, gw / 2 - 0.2]) k.box('steel', W(G.x - G.w / 3 + ox), gh + 0.5, G.z - G.d / 2 + 0.1, 0.05, 0.95, 0.05);
  // приставная стальная лестница на второй ярус + антенна на крыше
  for (const dx of [-0.28, 0.28]) k.box('steel', W(G.x - G.w / 3 + dx), gh / 2 + 0.2, G.z - G.d / 2 - 0.2, 0.05, gh + 0.4, 0.05);
  for (let y = 0.35; y < gh + 0.1; y += 0.35) k.box('steel', W(G.x - G.w / 3), y, G.z - G.d / 2 - 0.2, 0.56, 0.035, 0.035);
  k.cyl('steel', W(G.x + 1.2), G.h + 1.6, G.z, 0.04, 3.2, 0.05, 6);
  k.sphere('redN', W(G.x + 1.2), G.h + 3.25, G.z, 0.1);
}

// ——— Насыщение глубины Сто первого (#078, #185, #186): фонари в переулках, жаровни, скамьи, дорожки вдоль южной границы ———
// ——— задние стены (Ю4): часовня, клиника и глухие спины лачуг со стороны переулков ———
function makeBacks(kk: Kit) {
  const k = K(kk), r = rnd(404), Cl = P.clinic, Ch = P.chapel, cb = Cl.z + Cl.d / 2, hb = Ch.z + Ch.d / 2;
  const pipe = (x: number, z: number, h: number) => { k.cyl('rust', W(x), h / 2 + 0.1, z, 0.06, h - 0.2, 0.06, 8); for (const y of [0.9, h * 0.5, h - 0.6]) k.box('steel', W(x), y, z - 0.05, 0.2, 0.05, 0.08); };
  // клиника: два окна с занавеской света, чёрный ход, водостоки, вытяжка и отбитая штукатурка до кирпича
  for (const ox of [-4, 4]) { k.box('white', W(Cl.x + ox), 2.25, cb + 0.05, 1.7, 1.4, 0.08); k.box('winSlum', W(Cl.x + ox), 2.25, cb + 0.1, 1.45, 1.15, 0.04); k.box('white', W(Cl.x + ox), 2.25, cb + 0.13, 0.07, 1.15, 0.03); k.box('stain', W(Cl.x + ox + 0.5), 1.46, cb + 0.05, 0.3, 0.16, 0.06); }
  k.box('steel', W(Cl.x), 1.3, cb + 0.06, 1.05, 2.1, 0.08); k.box('dark', W(Cl.x + 0.38), 1.25, cb + 0.12, 0.05, 0.2, 0.04); k.box('concrete', W(Cl.x), 0.12, cb + 0.5, 1.5, 0.24, 0.9); k.box('felt', W(Cl.x), 2.62, cb + 0.45, 1.6, 0.08, 0.9);
  for (const s of [-1, 1]) pipe(Cl.x + s * (Cl.w / 2 - 0.35), cb + 0.12, Cl.h);
  k.box('galv', W(Cl.x + 1.9), 2.9, cb + 0.2, 0.5, 0.5, 0.36); k.cyl('galv', W(Cl.x + 1.9), 4.35, cb + 0.24, 0.12, 2.5, 0.12, 10);
  k.box('brickW', W(Cl.x - 1.7), 3.7, cb + 0.02, 1.3, 0.8, 0.05); k.box('brickW', W(Cl.x - 1.3), 3.2, cb + 0.02, 0.7, 0.4, 0.05);
  // часовня: два узких окна, заколоченная дверца ризницы, водостоки, кирпич из-под штукатурки, поленница у стены не ставим — там тропа
  for (const s of [-1, 1]) { k.box('planks', W(Ch.x + s * 4), 4.2, hb + 0.05, 1.35, 3.0, 0.12); k.box('winSlum', W(Ch.x + s * 4), 4.2, hb + 0.1, 1.05, 2.65, 0.05); k.box('planks', W(Ch.x + s * 4), 4.2, hb + 0.14, 0.08, 2.65, 0.04); k.box('planks', W(Ch.x + s * 4), 4.7, hb + 0.14, 1.05, 0.08, 0.04); pipe(Ch.x + s * (Ch.w / 2 - 0.4), hb + 0.14, Ch.h - 0.2); }
  k.box('peel', W(Ch.x), 1.45, hb + 0.08, 1.1, 2.1, 0.08); for (const a of [-1, 1]) k.add('planks', new THREE.BoxGeometry(1.5, 0.16, 0.05), W(Ch.x), 1.5, hb + 0.15 + (a > 0 ? 0.055 : 0), [0, 0, a * 0.6]);
  k.box('brickW', W(Ch.x + 1.4), 5.9, hb + 0.02, 1.6, 0.9, 0.05); k.box('brickW', W(Ch.x - 1.8), 3.3, hb + 0.02, 0.9, 0.7, 0.05); k.box('stain', W(Ch.x - 4), 2.4, hb + 0.03, 0.9, 0.5, 0.05);
  // лачуги: у запертых клетушек сзади окошко под фанерой, вытяжка или заплата
  ALL_SHACKS.forEach(({ s, i }) => { if (!i) return; for (const c of shackCells(s, i)) { if (c.open) continue; const o = c.north ? 1 : -1, z = c.z + o * (c.d / 2 - 0.07), x = c.cx + (r() - 0.5) * (c.cw - 2.6), what = r();
    if (what < 0.45) { k.box('planks', W(x), 1.55, z + o * 0.08, 1.0, 0.75, 0.05); k.box(r() < 0.4 ? 'winSlum' : r() < 0.5 ? 'plywood' : 'glass', W(x), 1.55, z + o * 0.115, 0.82, 0.57, 0.03); k.box('planks', W(x), 1.55, z + o * 0.14, 0.05, 0.57, 0.03); }
    else if (what < 0.7) { k.box('dark', W(x), 1.5, z + o * 0.07, 0.34, 0.34, 0.05); k.cyl('rust', W(x), 1.5, z + o * 0.17, 0.08, 0.2, 0.08, 8, [Math.PI / 2, 0, 0]); k.cyl('rust', W(x), (1.42 + c.h + 0.7) / 2, z + o * 0.28, 0.08, c.h - 0.72, 0.08, 8); k.cyl('dark', W(x), c.h + 0.75, z + o * 0.28, 0.13, 0.08, 0.1, 8); }
    k.add((['rust', 'galv', 'corrTeal', 'plywood'] as SK[])[Math.floor(r() * 4)], new THREE.BoxGeometry(0.9 + r() * 0.5, 0.7 + r() * 0.5, 0.03), W(c.cx + (x > c.cx ? -1 : 1) * (c.cw / 2 - 1.0)), 0.75 + r() * 0.6, z + o * 0.06, [0, 0, (r() - 0.5) * 0.16]); } });
}
// ——— обжитые пустыри (Ю2): размеры и места — SLUM_YARD (slums.ts), отсюда же столкновения ———
const YARD_PIT = SLUM_YARD.find(y => y[0] === 'pit')!, YARD_FIRE: Hearth[] = [[W(YARD_PIT[1]), 0.12, YARD_PIT[2], 0.6, 0.7]];
function makeYard(kk: Kit) {
  const k = K(kk), r = rnd(171);
  const logs = (x: number, z: number, w: number, d: number, h: number) => { const along = w > d, L = along ? w : d, R = 0.1;   // поленница: торцы наружу, по краям колья
    for (let y = R; y < h - R; y += R * 1.8) for (let u = -L / 2 + R + (Math.round(y / R / 1.8) % 2) * R; u < L / 2 - R; u += R * 2.02) { const l = (along ? d : w) - 0.06 - r() * 0.1, rr = R * (0.8 + r() * 0.2);
      k.cyl('planks', W(x + (along ? u : 0)), y, z + (along ? 0 : u), rr, l, rr, 7, along ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]); }
    for (const s of [-1, 1]) k.box('dark', W(x + (along ? s * (L / 2 - 0.03) : 0)), h / 2, z + (along ? 0 : s * (L / 2 - 0.03)), 0.06, h, 0.06); };
  for (const [kind, x, z, w, d, h] of SLUM_YARD) switch (kind) {
    case 'pit': for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.box(i % 3 ? 'concrete' : 'brickW', W(x + Math.cos(a) * 0.54), 0.12, z + Math.sin(a) * 0.54, 0.28, 0.24 + (i % 2) * 0.05, 0.2, -a); }
      for (const s of [-1, 1]) k.cyl('rust', W(x + s * 0.62), 0.75, z, 0.025, 1.5, 0.025, 6); k.cyl('rust', W(x), 1.5, z, 0.022, 1.3, 0.022, 6, [0, 0, Math.PI / 2]);   // рогатки, перекладина, котёл
      k.cyl('dark', W(x), 1.25, z, 0.012, 0.5, 0.012, 5); k.cyl('dark', W(x), 0.88, z, 0.2, 0.3, 0.27, 14); k.cyl('rust', W(x), 1.03, z, 0.28, 0.03, 0.28, 14); break;
    case 'table': k.box('planks', W(x), h - 0.03, z, w, 0.06, d); for (const sx of [-1, 1]) { for (const sz of [-1, 1]) k.box('planks', W(x + sx * (w / 2 - 0.15)), (h - 0.06) / 2, z + sz * (d / 2 - 0.1), 0.08, h - 0.06, 0.08); }
      for (let i = 0; i < 5; i++) { const bx = x - w / 2 + 0.35 + i * 0.52, bz = z + (i % 2 ? 0.2 : -0.2); k.cyl(i % 2 ? 'cream' : 'steel', W(bx), h + 0.03, bz, 0.07, 0.06, 0.11, 10); }
      k.cyl('steel', W(x + 0.3), h + 0.1, z, 0.1, 0.2, 0.1, 12); k.box('planks', W(x - 0.5), h + 0.015, z + 0.05, 0.4, 0.03, 0.22, 0.2); k.add('canvasG', clothGeo(4.9, 4.5, 0.28, 5), W(x), 2.54, z, [0, 0, 0]); break;   // миски, котелок, доска; сверху брезент на жердях
    case 'post': k.cyl('planks', W(x), h / 2, z, 0.05, h, 0.065, 7); break;
    case 'bench': k.box('planks', W(x), h - 0.03, z, w, 0.06, d); for (const s of [-1, 1]) k.box('planks', W(x + (w > d ? s * (w / 2 - 0.25) : 0)), (h - 0.06) / 2, z + (w > d ? 0 : s * (d / 2 - 0.25)), w > d ? 0.1 : d > w ? w - 0.08 : 0.1, h - 0.06, w > d ? d - 0.08 : 0.1); break;
    case 'crate': k.box('plywood', W(x), h / 2, z, w - 0.04, h, d - 0.04, 0.06); k.box('planks', W(x), h * 0.75, z, w, 0.07, d, 0.06); break;
    case 'wood': logs(x, z, w, d, h); break;
    case 'drums': for (const s of [-1, 1]) { k.cyl(s < 0 ? 'corrTeal' : 'rust', W(x + s * 0.35), h / 2, z, 0.32, h, 0.32, 16); for (const y of [0.3, 0.62]) k.torus('rust', W(x + s * 0.35), y, z, 0.325, 0.014, [Math.PI / 2, 0, 0]); } break;
    case 'boiler': k.box('brickW', W(x), 0.3, z, w, 0.6, d); k.box('dark', W(x), 0.26, z - d / 2 - 0.005, 0.45, 0.32, 0.03); k.cyl('steel', W(x), 0.86, z, 0.44, 0.52, 0.44, 20); k.cyl('rust', W(x), 1.13, z, 0.47, 0.03, 0.47, 20); k.cyl('rust', W(x + 0.6), 1.35, z + 0.3, 0.07, 1.5, 0.07, 8); k.cyl('dark', W(x + 0.6), 2.13, z + 0.3, 0.12, 0.07, 0.09, 8); break;
    case 'tubs': k.box('planks', W(x), 0.42, z, w, 0.06, d - 0.1); for (const sx of [-1, 1]) k.box('planks', W(x + sx * (w / 2 - 0.15)), 0.2, z, 0.08, 0.4, d - 0.15);
      for (const s of [-1, 1]) { k.cyl('galv', W(x + s * 0.47), 0.6, z, 0.28, 0.3, 0.36, 18); k.cyl('cream', W(x + s * 0.47), 0.74, z, 0.33, 0.02, 0.33, 18); } k.add('galv', new THREE.BoxGeometry(0.34, 0.5, 0.03), W(x + 0.47), 0.84, z - 0.05, [0.4, 0, 0]); break;   // тазы с пеной и стиральная доска
    case 'pump': k.box('concrete', W(x), 0.06, z, 0.8, 0.12, 0.8); k.cyl('chipped', W(x), 0.72, z, 0.08, 1.2, 0.1, 12); k.sphere('chipped', W(x), 1.33, z, 0.1); k.cyl('steel', W(x + 0.16), 0.95, z, 0.03, 0.28, 0.03, 8, [0, 0, 1.25]); k.add('rust', new THREE.BoxGeometry(0.6, 0.04, 0.04), W(x - 0.28), 1.36, z, [0, 0, -0.35]); k.cyl('galv', W(x + 0.32), 0.25, z, 0.11, 0.26, 0.14, 12); break;
    case 'bed': k.box('dirt', W(x), 0.13, z, w - 0.1, 0.26, d - 0.1); for (const s of [-1, 1]) { k.box('planks', W(x), h / 2, z + s * (d / 2 - 0.03), w, h, 0.05); k.box('planks', W(x + s * (w / 2 - 0.03)), h / 2, z, 0.05, h, d - 0.12); } break;
    case 'butt': k.cyl('rust', W(x), h / 2, z, 0.34, h, 0.34, 16); k.cyl('puddle', W(x), h - 0.04, z, 0.31, 0.02, 0.31, 16); for (const y of [0.33, 0.66]) k.torus('rust', W(x), y, z, 0.345, 0.014, [Math.PI / 2, 0, 0]); break;
    case 'saw': for (const s of [-1, 1]) for (const a of [-1, 1]) k.add('planks', new THREE.BoxGeometry(0.07, 1.0, 0.07), W(x + s * 0.5 + a * 0.04), 0.42, z, [a * 0.6, 0, 0]); k.box('planks', W(x), 0.3, z, 1.1, 0.06, 0.06); k.cyl('planks', W(x), 0.66, z, 0.12, w, 0.13, 9, [0, 0, Math.PI / 2]); k.box('steel', W(x + 0.25), 0.82, z, 0.02, 0.14, 0.9); break;
    case 'reel': k.cyl('planks', W(x), h - 0.04, z, 0.64, 0.08, 0.64, 20); k.cyl('planks', W(x), 0.04, z, 0.64, 0.08, 0.64, 20); k.cyl('planks', W(x), h / 2, z, 0.28, h - 0.16, 0.28, 14); k.cyl('glass', W(x + 0.2), h + 0.12, z - 0.1, 0.04, 0.24, 0.04, 8); for (let i = 0; i < 6; i++) k.box('cream', W(x - 0.25 + (i % 3) * 0.13), h + 0.004, z + 0.1 + Math.floor(i / 3) * 0.18, 0.08, 0.006, 0.12, i); break;   // катушка вместо стола, на ней партия в карты
  }
}
/** Всходы на грядках и ботва */
function Beds() {
  const list = useMemo(() => { const r = rnd(18), out: InstP[] = []; for (const [k, x, z, w] of SLUM_YARD) if (k === 'bed') for (let u = -w / 2 + 0.4; u < w / 2 - 0.2; u += 0.55) out.push([W(x + u), z + (r() - 0.5) * 0.3, r() * 6.28, 0.42 + r() * 0.18, 0.24]); return out; }, []);
  return <Inst name="shrub_02" list={list} shadow={false} />;
}
/** Пятна суглинка и щебня по пустырю: край растворяется в земле (прозрачность вершин), а не режет её многоугольником */
function SoftGround() {
  const ms = useMemo(() => (['loam', 'gravel'] as const).map((key, m) => {
    const r = rnd(111 + m), E = P.edge, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], seg = 22, rings = [0.45, 0.75, 1], alpha = [0.85, 0.55, 0];
    for (let i = 0; i < 38; i++) { const cx = W(E.x0 + 8 + r() * (E.x1 - E.x0 - 16)), cz = SLUM_FRONT_Z + 19 + r() * (E.z1 - SLUM_FRONT_Z - 26), rad = 2.2 + r() * 3.6, y = 0.008 + (i % 6) * 0.0012 + m * 0.0006, b = pos.length / 3, s = r() * 9;
      const put = (x: number, z: number, a: number) => { pos.push(x, y, z); uv.push(x, z); col.push(1, 1, 1, a); }; put(cx, cz, key === 'loam' ? 0.95 : 0.7);
      rings.forEach((q, j) => { for (let a = 0; a < seg; a++) { const t = a / seg * Math.PI * 2, k = q * rad * (1 + Math.sin(t * 3 + s) * 0.16 + Math.sin(t * 5 + s * 2 + j) * 0.1); put(cx + Math.cos(t) * k, cz + Math.sin(t) * k * 0.8, alpha[j] * (key === 'loam' ? 1 : 0.65) * (0.85 + 0.15 * Math.sin(t * 4 + s))); } });
      for (let a = 0; a < seg; a++) { const n = (a + 1) % seg; idx.push(b, b + 1 + n, b + 1 + a); for (let j = 0; j < 2; j++) { const p = b + 1 + j * seg, q = p + seg; idx.push(p + a, p + n, q + a, p + n, q + n, q + a); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    const mat = key === 'loam' ? pbr('cracked_mud', 4, { color: pale(PAL.sand, 0.25), rough: 0.99 }) : pbr('gravel_fine', 1.6, { color: pale(PAL.sand, 0.35), rough: 0.99 });
    mat.vertexColors = true; mat.transparent = true; mat.depthWrite = false; const me = new THREE.Mesh(g, mat); me.receiveShadow = true; me.raycast = noRay; me.renderOrder = 1; return me;
  }), []);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
function makeDeepLife(kk: Kit) {
  const k = K(kk);
  // фонарные столбы вдоль переулков и южной окраинной улочки
  for (const [x, z] of SLUM_DEEP_LAMPS) {
    k.box('concrete', W(x), 0.15, z, 0.46, 0.3, 0.46);
    k.cyl('rust', W(x), 2.65, z, 0.07, 5.3, 0.09, 8);
    k.box('steel', W(x), 5.2, z - 0.45, 0.07, 0.07, 1.0);
    k.cyl('dark', W(x), 5.1, z - 0.92, 0.22, 0.16, 0.1, 10);
    k.sphere('lampN', W(x), 4.98, z - 0.92, 0.15);
  }
  // бочки-жаровни в глубине квартала (тёплые ориентиры у Часовни, Ямы, переулков)
  for (const [x, z] of SLUM_DEEP_FIRES) {
    k.cyl('rust', W(x), 0.5, z, 0.38, 1.0, 0.38, 12);
    k.cyl('goldN', W(x), 1.01, z, 0.32, 0.05, 0.32, 10);
    k.box('planks', W(x + 0.55), 0.16, z + 0.25, 0.42, 0.32, 0.32, 0.4);
  }
  // дворовые скамьи
  for (const [x, z, ry] of SLUM_DEEP_BENCHES) {
    const side = Math.abs(Math.sin(ry)) > 0.7;
    k.box('planks', W(x), 0.46, z, side ? 0.48 : 1.8, 0.07, side ? 1.8 : 0.48);
    for (const s of [-1, 1]) k.box('dark', W(x + (side ? 0 : s * 0.72)), 0.22, z + (side ? s * 0.72 : 0), 0.12, 0.44, 0.38);
  }
  // натоптанная окраинная дорожка из бетонных плит вдоль южного парапета (убирает ощущение голого пустыря на #186)
  for (let x = -152; x <= 148; x += 24) {
    k.ground('gravel', W(x), 229.5, W(x + 22), 233.5, 0.018);
  }
}

/** Глухие торцы домов, что смотрят на площадь Арки (#090: «хрень за домами» — голая стена у площади): выцветшая роспись по штукатурке */
const MURALS = (() => { const west = SLUM_FRONT.filter(h => h[0] < 0).sort((a, b) => b[0] - a[0])[0], east = SLUM_FRONT.filter(h => h[0] > 0).sort((a, b) => a[0] - b[0])[0];
  return [{ h: west, s: 1, text: 'ЛУЧШЕЕ — ВПЕРЕДИ!', sub: 'Выставка «Прогресс-2077» · вход через Арку' }, { h: east, s: -1, text: 'ПЕЙТЕ КВАС', sub: 'холодный · у Арки · 3 крышки' }]; })();
/** #113 фактуры домов вдоль улицы: штукатурка на простенках облетела до кирпича, под подоконниками — потёки, из форточек торчат трубы
 *  буржуек с копотью над окном (в домах топят чем придётся). Всё — на 1–3 см перед стеной, на простенках между окнами и выше 3,4 м */
function makeWear(kk: Kit) {
  const k = K(kk), r = rnd(1130), fz = SLUM_FRONT_Z;
  SLUM_FRONT.forEach(([x, , w, , f]) => {
    const n = Math.max(2, Math.floor(w / 3.1)), sp = w / n, cxs = Array.from({ length: n }, (_, i) => x - w / 2 + sp * (i + 0.5));   // окна — как в SlumStreet.makeHouses
    const piers = ([[x - w / 2 + 0.45, cxs[0] - 0.98], ...cxs.slice(1).map((c, i) => [cxs[i] + 0.98, c - 0.98]), [cxs[n - 1] + 0.98, x + w / 2 - 0.45]] as [number, number][]).filter(([a, b]) => b - a > 0.45);
    for (let fl = 1; fl < f; fl++) { const y = 3.8 + (fl - 1) * 3.1 + 1.55;
      for (const [a, b] of piers) if (r() < 0.4) {   // отбитая штукатурка: кирпич, по краю — светлый скол
        const pw = Math.min(b - a - 0.04, 0.45 + r() * 0.75), px = a + pw / 2 + r() * (b - a - pw), ph = 0.35 + r() * 0.65, py = y - 0.45 + r() * 0.9;
        k.box(r() < 0.55 ? 'brick' : 'brickW', W(px), py, fz + 0.02, pw, ph, 0.02); k.box('cream', W(px), py + ph / 2 + 0.03, fz + 0.025, pw * (0.6 + r() * 0.4), 0.06, 0.03);
      }
      for (const c of cxs) { const roll = r();
        if (roll < 0.3) { const sx = W(c + (r() - 0.5) * 0.7), sw = 0.2 + r() * 0.25; k.box('stain', sx, y - 1.2, fz + 0.015, sw, 0.5, 0.015); k.box('stain', sx + (r() - 0.5) * sw * 0.3, y - 1.65, fz + 0.015, sw * 0.55, 0.42, 0.015); }   // потёк под подоконником сужается книзу
        else if (roll < 0.42) {   // труба буржуйки из форточки: колено вверх, над окном копоть
          const px = W(c + 0.35), py = y + 0.45; k.cyl('steel', px, py, fz + 0.27, 0.07, 0.42, 0.07, 8, [Math.PI / 2, 0, 0]); k.cyl('steel', px, py + 0.5, fz + 0.48, 0.07, 1.0, 0.07, 8);
          k.cyl('dark', px, py + 1.04, fz + 0.48, 0.12, 0.08, 0.12, 8); k.box('soot', px, y + 1.35, fz + 0.015, 0.55, 0.9, 0.015);
        }
      }
    }
  });
}
/** Всё неподвижное района — одним китом: один меш на материал (раньше девять китов давали ~200 вызовов отрисовки) */
function makeAll(k: Kit) { for (const f of [makeGroundSlum, makeRim, makeSigns, makeVendors, makeShacks, makeShops, makeBar, makeCaravans, makeStation, makeYama, makeLandmarks, makeBacks, makeDeepLife, makeYard, makeWear]) f(k); }
/** Весь второй заход района. Монтирует Plateau.tsx рядом с SlumStreet */
export function SlumOverhaul() {
  const Y = P.yama, hs = Y.s / 2, TS = TOP_STATION_STAIRS, lx = (TS.lower.x0 + TS.lower.x1) / 2;
  return <group name="slum-overhaul">
    <SBuilt make={makeAll} /><SoftGround /><Beds /><Fire at={YARD_FIRE} level={() => Math.hypot(net.me.x - YARD_FIRE[0][0], net.me.z - YARD_FIRE[0][2]) < 90 ? 1 : 0} /><Ridges /><VendorProps /><TurnRotors />
    {SERP_POINTERS.map(x => <group key={x}>
      <Sign text="СЕРПАНТИН ►" sub="в долину" pos={[W(x - 1.25), 2.55, POINTER_Z - 0.03]} rot={Math.PI} w={2.4} color={PAL.amber} />
      <Sign text="◄ СЕРПАНТИН" sub="в долину" pos={[W(x - 1.25), 2.55, POINTER_Z + 0.03]} w={2.4} color={PAL.amber} />
    </group>)}
    {SLUM_GUIDES.flatMap(g => g.to.map((t, i) => { const y = guideY(i), k = `${g.x}-${i}`;
      return t.dir === 'in' ? <group key={k}><Sign text={'◄ ' + t.text} sub={t.sub} pos={[W(g.x) + 0.03, y, g.z + 1.15]} rot={Math.PI / 2} w={2.2} color={PAL.cream} /><Sign text={t.text + ' ►'} sub={t.sub} pos={[W(g.x) - 0.03, y, g.z + 1.15]} rot={-Math.PI / 2} w={2.2} color={PAL.cream} /></group>
        : <group key={k}><Sign text={t.dir === 'w' ? t.text + ' ►' : '◄ ' + t.text} sub={t.sub} pos={[W(g.x + (t.dir === 'w' ? -1.15 : 1.15)), y, g.z - 0.03]} rot={Math.PI} w={2.2} color={PAL.cream} /><Sign text={t.dir === 'w' ? '◄ ' + t.text : t.text + ' ►'} sub={t.sub} pos={[W(g.x + (t.dir === 'w' ? -1.15 : 1.15)), y, g.z + 0.03]} w={2.2} color={PAL.cream} /></group>; }))}
    {MURALS.map(({ h: [x, z, w, d, f], s, text, sub }) => <Sign key={text} text={text} sub={sub} pos={[W(x + s * (w / 2 + 0.02)), Math.min(slumFrontH(f) - 1.6, 4.6), z]} rot={s * Math.PI / 2} w={Math.min(d - 1.5, 8)} color={PAL.cream} bg={PAL.rustDark} />)}
    <Sign text="ЗАКРЫТО" pos={[W(ARCH_KASSY[1][0]), 1.8, ARCH_KASSY[1][1] + KASSA.d / 2 - 0.03]} w={1.5} color={PAL.neonRed} />
    {/* Вывеска Ямы — жёстко закреплена на входной арке с обеих сторон (#187) */}
    <Sign text="ЯМА" sub="бои по пятницам · вход свободный" pos={[W(Y.x - hs - 0.16), 4.05, Y.z]} rot={-Math.PI / 2} w={6.6} color={PAL.neonRed} bg={PAL.rustDark} />
    <Sign text="ЯМА" sub="бои по пятницам" pos={[W(Y.x - hs + 0.16), 4.05, Y.z]} rot={Math.PI / 2} w={6.6} color={PAL.neonRed} bg={PAL.rustDark} />
    {/* Вывеска лестницы на перрон верхней станции «Выставка» (#184) */}
    <Sign text="НА ПЕРРОН ▲" sub="поезд «Стрела» вниз, в долину" pos={[W(lx), 2.95, TS.lower.z0 - 0.15]} rot={Math.PI} w={2.35} color={PAL.neonTeal} bg={PAL.navy} />
    <Sign text="ПОСАДКА · «СТРЕЛА»" sub="[E] вниз, в долину" pos={[W(-115), TOP_STATION_PLAT.y + 0.72, TOP_STATION_PLAT.z0 + 0.44]} w={0.78} color={PAL.cream} bg={PAL.navy} />
    {/* Вывески Часовни, Клиники Ады и Штаба Гвоздя (#185) */}
    <Sign text="ЧАСОВНЯ" sub="тихое место · открыто всем" pos={[W(P.chapel.x), 3.75, P.chapel.z - P.chapel.d / 2 - 1.92]} rot={Math.PI} w={3.4} color={PAL.vaultYellow} bg={PAL.woodDark} />
    <Sign text="КЛИНИКА АДЫ" sub="приём бесплатный · бинт и антирад" pos={[W(P.clinic.x), 3.35, P.clinic.z - P.clinic.d / 2 - 0.12]} rot={Math.PI} w={5.2} color={PAL.radGreen} bg={PAL.navy} />
    <Sign text="ШТАБ КТЛ-101" sub="люди Гвоздя · чужим не лезть" pos={[W(P.gvozd.x), P.gvozd.h * 0.9, P.gvozd.z - P.gvozd.d / 2 - 0.14]} rot={Math.PI} w={3.8} color={PAL.amber} bg={PAL.rustDark} />
    {/* Предупреждающие таблички по южному парапету (#186) */}
    {[-110, 0, 110].map(x => <Sign key={x} text="КРАЙ ПЛАТО · ОБРЫВ" sub="прохода нет" pos={[W(x), 1.95, P.edge.z1 - 0.08]} rot={Math.PI} w={2.6} color={PAL.mustard} bg={PAL.rustDark} />)}
    {/* Тёплый свет в глубине Сто первого и на верхнем перроне (бюджет lights.tsx выберет ближайшие) */}
    <pointLight position={[YARD_FIRE[0][0], 1.3, YARD_FIRE[0][2]]} color={PAL.lampFire} intensity={14} distance={13} decay={1.6} />
    <pointLight position={[W(P.chapel.x), 4.2, P.chapel.z - P.chapel.d / 2 - 3]} color={PAL.lampWarm} intensity={16} distance={26} decay={1.6} />
    <pointLight position={[W(P.clinic.x), 3.8, P.clinic.z - P.clinic.d / 2 - 2.5]} color={PAL.lampCold} intensity={16} distance={24} decay={1.6} />
    <pointLight position={[W(-115), TOP_STATION_PLAT.y + 2.8, TOP_STATION_PLAT.z0 + 2]} color={PAL.lampCold} intensity={18} distance={24} decay={1.6} />
    <pointLight position={[W(-97), TOP_STATION_STAIRS.mid.y + 2.5, TOP_STATION_STAIRS.mid.z0 + 1]} color={PAL.lampWarm} intensity={14} distance={20} decay={1.6} />
  </group>;
}
