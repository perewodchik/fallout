// Улица Сто первого километра (#040, #041): дома в 2–4 этажа с лавками на первом этаже, дворы с кучами хлама и остовами,
// голова Серпантина с воротами «ВНИЗ, В ДОЛИНУ» и дорога петлями по скальному отрогу, указатели к ней вдоль улицы,
// люди у дверей лавок. Раскладка и столкновения — packages/shared/src/legends/plateau.ts (SLUM_FRONT, SLUM_HEAPS, SLUM_WRECKS).
import { useMemo, useRef } from 'react';
import { Lods } from './Lods';
import { clusterSimplify, LodInstances } from './geoDetail';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PLATEAU, SLUM_FRONT, SLUM_FRONT_Z, SLUM_SHOPS, SLUM_HEAPS, SLUM_WRECKS, slumFrontH, SERP_GATE_Z, inPlateau, randomLook, houseDoorDx, houseRoom, SHOP_FLOOR, shopWalk, type Look } from '@db/shared';
import { Kit, Built, MT, rnd, W, noRay, std, type MK } from './PlateauKit';
import { Inst, Sign, type P as InstP } from './Surface';
import { wreckGeo, HULK } from './Places';
import { useCharacter } from './char/useCharacter';
import { PAL } from './style/palette';
import { net } from './net';

const P = PLATEAU, FZ = SLUM_FRONT_Z;
const SKINS: MK[] = ['stucCream', 'stucSand', 'stucTeal', 'stucCoral', 'stucMustard'];
const CLOTH: MK[] = ['canvasR', 'canvasG', 'cream', 'sky', 'pink'];

/** Дом: корпус в штукатурке, цоколь, пояс над лавкой, окна с переплётами и подоконниками, балконы с бельём, водосток, парапет, баки и антенны */
function makeHouses(k: Kit) {
  const r = rnd(4041);
  SLUM_FRONT.forEach(([x, z, w, d, f, shop], hi) => {
    const H = slumFrontH(f), skin = SKINS[Math.floor(r() * SKINS.length)], front = FZ, walk = shopWalk(shop);
    // в лавку входят (#113, slumRooms.ts): корпус над лавкой и подсобка — коробками, первый этаж — стены с витринами и проёмом
    if (!walk) k.box(skin, W(x), H / 2, z, w, H, d, 0, 2);
    else { const D = houseRoom(d), zb = front - D, back = zb - (z - d / 2), F = SHOP_FLOOR;
      k.box(skin, W(x), (F + H) / 2, z, w, H - F, d, 0, 2); if (back > 0.05) k.box(skin, W(x), F / 2, (z - d / 2 + zb) / 2, w, F, back, 0, 2);
      for (const s of [-1, 1]) k.box(skin, W(x + s * (w / 2 - 0.15)), F / 2, zb + D / 2, 0.3, F, D); }
    k.box('concrete', W(x), 0.35, front + 0.06, w + 0.12, 0.7, 0.14);
    k.box('concrete', W(x), 3.85, front + 0.16, w + 0.24, 0.26, 0.36);
    k.box('concrete', W(x), H + 0.3, z, w + 0.45, 0.62, d + 0.45);   // выразительный карниз со свесом со всех сторон (#089)
    for (const s of [-1, 1]) {
      k.box('concrete', W(x + s * (w / 2 - 0.2)), H / 2, front + 0.08, 0.42, H, 0.18);   // лопатки по передним углам
      k.box('concrete', W(x + s * (w / 2 + 0.04)), 0.35, z, 0.1, 0.7, d + 0.08);         // боковой цоколь (#089)
      k.box('concrete', W(x + s * (w / 2 + 0.06)), 3.85, z, 0.16, 0.24, d + 0.14);       // боковая межетажная тяга
    }
    k.cyl('steel', W(x + w / 2 - 0.6), H / 2 + 0.2, front + 0.32, 0.07, H + 0.4, 0.07, 6);   // водосток
    // первый этаж: лавка — витрины, дверь, вывеска на фризе, тент; жильё — окна заколочены
    r(); const dx = houseDoorDx(hi, w, x), door = W(x + dx);   // дверь — общая со столкновениями (slumRooms.ts); жребий r() оставлен, чтобы облик домов не сменился
    const left = x - w / 2 + 0.7, right = x + w / 2 - 0.7, dl = x + dx - 1.05, dr = x + dx + 1.05;
    if (!walk && shop >= 0) {   // казино «Подкова» (#128): дверь обита дерматином на гвоздях, латунная ручка, над ней — голая лампа; E — в зал (halls.ts)
      k.box('concrete', door, 1.2, front + 0.05, 1.5, 2.5, 0.1); k.box('rust', door, 1.12, front + 0.12, 1.2, 2.24, 0.04); k.box('canvasR', door, 1.1, front + 0.15, 1.04, 2.04, 0.03);
      for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) k.sphere('gold', door - 0.39 + b * 0.26, 0.3 + a * 0.33, front + 0.165, 0.02);
      k.box('gold', door + 0.38, 1.05, front + 0.2, 0.05, 0.28, 0.05); k.box('concrete', door, 0.06, front + 0.45, 1.6, 0.12, 0.8);   // ручка, ступенька
      k.box('steel', door, 2.58, front + 0.25, 0.04, 0.04, 0.4); k.sphere('lampN', door, 2.5, front + 0.45, 0.08);
    } else if (!walk) {   // жильё: дверь заколочена крест-накрест, накладка с замком (#113)
      k.box('concrete', door, 1.2, front + 0.05, 1.5, 2.5, 0.1); k.box('planks', door, 1.12, front + 0.12, 1.15, 2.24, 0.06);   // полотно на 2 см впереди цоколя: лицом в лицо мерцало
      for (const a of [-1, 1]) k.add('planks', new THREE.BoxGeometry(1.5, 0.16, 0.05), door, 1.15, front + 0.18, [0, 0, a * 1.0]);
      k.box('steel', door + 0.42, 1.1, front + 0.2, 0.05, 0.22, 0.03); k.box('dark', door + 0.42, 0.96, front + 0.21, 0.1, 0.11, 0.04);
    } else {   // лавка: фасадная стена первого этажа вокруг витрин и проёма, коробка двери, полотно распахнуто внутрь
      const F = SHOP_FLOOR, d0 = x + dx - 0.6, d1 = x + dx + 0.6, gaps = ([[left, dl], [dr, right]] as [number, number][]).filter(([a, b]) => b - a >= 1.2);
      const solid: [number, number][] = []; let at = x - w / 2; for (const [a, b] of [...gaps, [d0, d1]].sort((p, q) => p[0] - q[0])) { if (a - at > 0.02) solid.push([at, a]); at = b; } if (x + w / 2 - at > 0.02) solid.push([at, x + w / 2]);
      for (const [a, b] of solid) k.box(skin, W((a + b) / 2), F / 2, front - 0.15, b - a, F, 0.3);
      for (const [a, b] of gaps) { k.box(skin, W((a + b) / 2), 0.31, front - 0.15, b - a, 0.62, 0.3); k.box(skin, W((a + b) / 2), (2.48 + F) / 2, front - 0.15, b - a, F - 2.48, 0.3); }
      k.box(skin, door, (2.3 + F) / 2, front - 0.15, 1.2, F - 2.3, 0.3);
      for (const s of [-1, 1]) k.box('concrete', door + s * 0.68, 1.2, front + 0.05, 0.16, 2.5, 0.12); k.box('concrete', door, 2.38, front + 0.05, 1.5, 0.16, 0.12); k.box('concrete', door, 0.03, front - 0.1, 1.2, 0.06, 0.5);
      k.box('planks', door - 0.57, 1.12, front - 0.62, 0.05, 2.2, 1.1); k.box('gold', door - 0.52, 1.05, front - 1.05, 0.06, 0.04, 0.14);   // дощатое полотно у косяка, ручка
      for (const y of [0.35, 1.9]) k.box('steel', door - 0.538, y, front - 0.62, 0.014, 0.09, 1.0);   // две полосы петель: полотно читается дверью, а не чёрной плитой
      // входной фонарик и порожек-ступенька у каждой открытой лавки (#129)
      k.box('concrete', door, 0.05, front + 0.36, 1.5, 0.1, 0.55);
      k.box('steel', door, 2.56, front + 0.22, 0.04, 0.04, 0.36); k.sphere('lampN', door, 2.48, front + 0.38, 0.075);
    }
    for (const [a, b] of [[left, dl], [dr, right]] as [number, number][]) {
      if (b - a < 1.2) continue; const cx = W((a + b) / 2), ww = b - a;
      if (!walk && shop < 0) k.box('concrete', cx, 1.55, front + 0.05, ww + 0.16, 2.06, 0.1);
      else if (!walk) { k.box('concrete', cx, 1.55, front + 0.02, ww + 0.16, 2.06, 0.04); k.box('winSlum', cx, 1.55, front + 0.05, ww - 0.1, 1.86, 0.03); for (let m = a + 0.9; m < b - 0.4; m += 0.9) k.box('planks', W(m), 1.55, front + 0.09, 0.12, 1.9, 0.04); }   // «Подкова»: окна закрашены изнутри, светятся ночью, заколочены рейками
      else { k.box('concrete', cx, 0.56, front + 0.05, ww + 0.16, 0.08, 0.36); k.box('concrete', cx, 2.54, front + 0.05, ww + 0.16, 0.12, 0.12); for (const s of [-1, 1]) k.box('concrete', cx + s * (ww / 2 + 0.02), 1.55, front + 0.05, 0.12, 2.0, 0.12); }
      if (walk) {
        k.box('glass', cx, 1.55, front + 0.0, ww - 0.1, 1.86, 0.03);   // витрина прозрачная: видно прилавок и товар (раньше — тёмное стекло)
        for (let m = a + 1.6; m < b - 0.6; m += 1.6) k.box('concrete', W(m), 1.55, front + 0.14, 0.08, 1.86, 0.05);
        if (r() < 0.45) { const down = 0.4 + r() * 0.5; k.box('shutter', cx, 2.5 - down * 0.93, front + 0.17, ww, down * 1.86, 0.05); }
      } else for (let p = 0; p < 4; p++) k.add('planks', new THREE.BoxGeometry(ww - 0.1, 0.32, 0.05), cx, 0.9 + p * 0.42, front + 0.13, [0, 0, (r() - 0.5) * 0.08]);
    }
    if (shop >= 0) {
      k.box('dark', W(x), 3.2, front + 0.12, Math.min(w - 1.6, 7.4), 1.1, 0.08);
      if (r() < 0.75) k.add(r() < 0.5 ? 'canvasR' : 'canvasG', new THREE.BoxGeometry(w - 1.4, 0.05, 1.5), W(x), 2.4, front + 0.72, [0.32, 0, 0]);
      const S = SLUM_SHOPS[shop];
      if (S.red) { k.sphere('redN', door + 0.95, 2.4, front + 0.35, 0.18); k.box('steel', door + 0.95, 2.62, front + 0.22, 0.03, 0.3, 0.26); }
      if (S.horseshoe) { k.torus('goldN', door, 5.0, front + 0.3, 0.9, 0.12, [0, 0, Math.PI], Math.PI * 1.4); k.box('pinkN', W(x), 3.82, front + 0.36, Math.min(w - 1.6, 7.4), 0.07, 0.05); }
    }
    // верхние этажи: окна в ряд, у части — балкон; одно окно из семи заколочено, одно выбито
    const n = Math.max(2, Math.floor(w / 3.1)), sp = w / n;
    for (let fl = 1; fl < f; fl++) {
      const y = 3.8 + (fl - 1) * 3.1 + 1.55;
      for (let i = 0; i < n; i++) {
        const cx = W(x - w / 2 + sp * (i + 0.5)), roll = r();
        k.box('cream', cx, y, front + 0.04, 1.42, 1.74, 0.08);
        k.box(roll < 0.14 ? 'planks' : roll < 0.2 ? 'black' : roll < 0.55 ? 'winSlum' : 'dark', cx, y, front + 0.09, 1.16, 1.48, 0.04);   // треть окон горит ночью
        if (roll >= 0.2) { k.box('cream', cx, y + 0.2, front + 0.12, 1.16, 0.06, 0.03); k.box('cream', cx, y, front + 0.12, 0.06, 1.48, 0.03); }
        k.box('concrete', cx, y - 0.9, front + 0.16, 1.62, 0.08, 0.3);
        if (roll > 0.8) {
          const by = y - 0.98;
          k.box('concrete', cx, by, front + 0.56, 1.9, 0.16, 1.1);
          k.box('steel', cx, by + 0.98, front + 1.08, 1.9, 0.05, 0.05);
          for (const s of [-1, 1]) k.box('steel', cx + s * 0.93, by + 0.98, front + 0.56, 0.05, 0.05, 1.1);
          for (let b = -0.9; b <= 0.91; b += 0.3) k.box('steel', cx + b, by + 0.5, front + 1.08, 0.025, 0.95, 0.025);
          for (let c = 0; c < 3; c++) if (r() < 0.7) k.box(CLOTH[Math.floor(r() * CLOTH.length)], cx - 0.6 + c * 0.6, by + 0.75, front + 1.12, 0.42, 0.5 + r() * 0.2, 0.02);
        }
      }
      if (r() < 0.25) {   // верёвка с бельём поперёк фасада
        const yy = y + 0.95; k.box('black', W(x), yy, front + 0.7, w - 1.2, 0.015, 0.015); for (const s of [-1, 1]) k.box('rust', W(x + s * (w / 2 - 0.6)), yy, front + 0.35, 0.04, 0.04, 0.72); // кронштейны: верёвка держится за стену
        for (let c = 0; c < Math.floor(w / 1.4); c++) if (r() < 0.55) k.box(CLOTH[Math.floor(r() * CLOTH.length)], W(x - w / 2 + 1 + c * 1.4), yy - 0.3, front + 0.7, 0.5, 0.55, 0.02);
      }
      // боковые окна на торцах верхних этажей: дома перестают быть глухими коробками с боков (#089)
      for (const s of [-1, 1]) for (const oz of [-d * 0.24, d * 0.24]) {
        const sx = W(x + s * (w / 2 + 0.04)), sz = z + oz;
        k.box('cream', sx, y, sz, 0.08, 1.66, 1.32);
        k.box(fl % 2 === 0 ? 'winSlum' : 'dark', sx + s * 0.03, y, sz, 0.04, 1.42, 1.08);
        k.box('cream', sx + s * 0.05, y + 0.16, sz, 0.03, 0.05, 1.08);
        k.box('concrete', sx + s * 0.07, y - 0.86, sz, 0.22, 0.08, 1.48);
      }
    }
    // крыша: бак на ножках, антенны, будка выхода
    if (r() < 0.5) { const tx = W(x + (r() - 0.5) * w * 0.5), tz = z - d * 0.2; k.cyl('rust', tx, H + 2.1, tz, 0.95, 1.8, 0.95, 12); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box('steel', tx + sx * 0.6, H + 0.9, tz + sz * 0.6, 0.08, 0.6, 0.08); }
    for (let a = 0, na = 1 + Math.floor(r() * 2); a < na; a++) { const ax = W(x + (r() - 0.5) * w * 0.7), az = z + (r() - 0.5) * d * 0.5, ah = 2 + r() * 1.5;
      k.cyl('steel', ax, H + 0.6 + ah / 2, az, 0.03, ah, 0.03, 5); for (let c = 0; c < 3; c++) k.box('steel', ax, H + 1.4 + c * 0.45 * ah / 2, az, 1.3 - c * 0.3, 0.025, 0.025, r() * 3); }
    if (r() < 0.5) k.box('stucCream', W(x - w / 2 + 2), H + 1.3, z, 2.2, 2, 2.2);
  });
}

/** Голова Серпантина: ворота над дорогой у обрыва и дорога петлями вниз по скальному отрогу (вид; сцена спуска — rides) */
function makeSerpentine(k: Kit) {
  const x0 = P.edge.x0, zc = SERP_GATE_Z;
  // ворота: две опоры, ригель с фонарями; вывески вешает Serp()
  for (const s of [-1, 1]) { k.box('steel', W(x0 + 2.5), 3.2, zc + s * 5, 0.45, 6.4, 0.45); k.box('concrete', W(x0 + 2.5), 0.4, zc + s * 5, 1.2, 0.8, 1.2); }   // опоры — там же, где их коробки (plateau.ts)
  k.box('steel', W(x0 + 2.5), 6.2, zc, 0.4, 0.5, 10.6); for (const s of [-1, 1]) { k.box('steel', W(x0 + 2.5), 5.84, zc + s * 2.5, 0.06, 0.24, 0.06); k.sphere('lampN', W(x0 + 2.5), 5.62, zc + s * 2.5, 0.22); }
  // отрог и петли: участки дороги с отбойниками, под каждым — скала до низины
  const segs: [number, number, number, number, number][] = [   // x1 (восток), y1, x2 (запад), y2, z
    [x0, 0, x0 - 72, -14, zc], [x0 - 72, -14, x0 - 10, -27, zc + 15], [x0 - 10, -27, x0 - 96, -46, zc + 30],
  ];
  segs.forEach(([xa, ya, xb, yb, z], i) => {
    const cx = W((xa + xb) / 2), cy = (ya + yb) / 2, len = Math.hypot(xa - xb, ya - yb), ang = Math.atan2(ya - yb, xa - xb);   // коробка вдоль x, симметрична — наклон по знаку
    k.add('road', new THREE.BoxGeometry(len + 2, 0.4, 8), cx, cy - 0.2, z, [0, 0, ang]);
    for (const s of [-1, 1]) k.add('steel', new THREE.BoxGeometry(len, 0.35, 0.12), cx, cy + 0.55, z + s * 4.1, [0, 0, ang]);
    k.add('rock', new THREE.BoxGeometry(len + 10, 60, 15), cx, cy - 30.4, z, [0, 0, ang]);
    // площадка разворота в конце участка
    if (i < segs.length - 1) { const px = W(xb + (i % 2 ? 4 : -4)); k.box('road', px, yb - 0.2, z + 7.5, 12, 0.4, 23); k.box('rock', px, yb - 30.4, z + 7.5, 16, 60, 25); }
  });
  // отрог продолжается за дымку
  k.add('rock', new THREE.BoxGeometry(160, 70, 40), W(x0 - 170), -80, zc + 20, [0, 0.3, 0.18]);
}

/** Дальние останцы-мезы: ярусы с осыпью, рваный край (вместо гладких коробок) */
function mesaGeo(r: () => number, w: number, h: number) {
  const parts: THREE.BufferGeometry[] = []; let y = 0, rad = w / 2;
  for (let t = 0; t < 3; t++) {
    const hh = h * (t === 0 ? 0.45 : t === 1 ? 0.4 : 0.15), top = rad * (t === 2 ? 0.95 : 0.78 + r() * 0.1), g = new THREE.CylinderGeometry(top, rad, hh, 11, 3);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), j = 1 + Math.sin(a * 3 + t * 2 + w) * 0.12 + Math.sin(a * 7 + h) * 0.06; p.setX(i, p.getX(i) * j); p.setZ(i, p.getZ(i) * j); }
    g.translate(0, y + hh / 2, 0); parts.push(g.toNonIndexed()); y += hh; rad = top * (t === 1 ? 0.7 : 0.82);
  }
  const g = new THREE.BufferGeometry(), all = parts.map(p => p.attributes.position.array as Float32Array), n = all.reduce((s, a) => s + a.length, 0), pos = new Float32Array(n); let o = 0; for (const a of all) { pos.set(a, o); o += a.length; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const uv = new Float32Array(n / 3 * 2); for (let i = 0; i < n / 3; i++) { uv[i * 2] = (pos[i * 3] + pos[i * 3 + 2]) * 0.5; uv[i * 2 + 1] = pos[i * 3 + 1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
export function makeMesas(k: Kit, drop: number) {
  const r = rnd(77);
  for (let i = 0; i < 18; i++) { const a = r() * Math.PI * 2, d = 700 + r() * 500, w = 60 + r() * 120, h = 40 + r() * 70; k.add('rock', mesaGeo(r, w, h), W(Math.cos(a) * d), -drop, 100 + Math.sin(a) * d, [0, r() * 3, 0]); }
}

/** Вывески лавок, ворот Серпантина и указатели к нему вдоль улицы */
function Signs() {
  const shops = SLUM_FRONT.filter(h => h[5] >= 0);
  // указатели «СЕРПАНТИН» на столбах — SlumOverhaul.tsx (#114)
  return (
    <>
      {shops.map(([x, , w, , , s]) => { const S = SLUM_SHOPS[s]; return <Sign key={s} text={S.name} sub={S.sub} pos={[W(x), 3.2, FZ + 0.18]} w={Math.min(w - 1.8, 7.2)} color={S.color} />; })}
      <Sign text="ВНИЗ, В ДОЛИНУ" sub="Серпантин · до ворот Выставки в долине" pos={[W(P.edge.x0 + 2.75), 5.25, SERP_GATE_Z]} rot={Math.PI / 2} w={9} color={PAL.amber} />
      <Sign text="СТО ПЕРВЫЙ КИЛОМЕТР" sub="до Выставки — рукой подать" pos={[W(P.edge.x0 + 2.25), 5.25, SERP_GATE_Z]} rot={-Math.PI / 2} w={9} color={PAL.amber} />
    </>
  );
}

/** Кучи хлама во дворах: листы, ящики, доски вперемешку, сверху покрышки */
function Heaps() {
  const im = useMemo(() => {
    const r = rnd(808), ms: THREE.Matrix4[] = [], cs: THREE.Color[] = [], pal = [PAL.rust, PAL.rustDark, PAL.wood, PAL.woodDark, PAL.steel, PAL.concrete, PAL.teal, PAL.coral];
    // куча сложена стенкой: столбики хлама по сетке, каждый кусок лежит на предыдущем; бока крутые (там коробка столкновения), горб посередине
    for (const [x, z, rad, h] of SLUM_HEAPS) for (let gx = -rad + 0.6; gx < rad; gx += 1.2) for (let gz = -rad + 0.6; gz < rad; gz += 1.2) {
      const edge = Math.max(Math.abs(gx), Math.abs(gz)) / rad, top = h * (0.6 + 0.4 * (1 - edge)) * (0.8 + r() * 0.2);
      for (let y = 0; y < top - 0.15;) {
        const sy = Math.min(0.3 + r() * 0.5, top - y), s = 1.05 + r() * 0.5;
        // крайний ряд — мельче, без сдвига и почти без поворота: иначе углы торчат за коробку столкновения (check:world «насквозь»)
        const e = edge > 0.85, j = e ? 0 : 1, jx = (r() - 0.5) * 0.2 * j, jz = (r() - 0.5) * 0.2 * j, yaw = e ? (r() - 0.5) * 0.5 : r() * 6.3;
        ms.push(new THREE.Matrix4().compose(new THREE.Vector3(W(x + gx + jx), y + sy / 2, z + gz + jz), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.25, yaw, (r() - 0.5) * 0.25)), new THREE.Vector3(s * (e ? 0.6 : 1), sy, s * (0.7 + r() * 0.4) * (e ? 0.6 : 1))));
        cs.push(new THREE.Color(pal[Math.floor(r() * pal.length)])); y += sy * 0.9;
      }
    }
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ roughness: 0.9, metalness: 0.2 }), ms.length);
    ms.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, cs[i]); }); m.castShadow = m.receiveShadow = true; m.raycast = noRay; return m;
  }, []);
  const tyres = useMemo(() => { const r = rnd(809), out: InstP[] = []; for (const [x, z, rad, h] of SLUM_HEAPS) for (let i = 0; i < 4; i++) { const a = r() * 6.3, d = r() * rad * 0.6; out.push([W(x + Math.cos(a) * d), z + Math.sin(a) * d, r() * 6, 1, h * (0.95 - 0.3 * d / rad)]); } return out; }, []);
  return <><primitive object={im} /><Inst name="old_tyre" list={tyres} /></>;
}

/** Остовы машин во дворах и у Серпантина */
function Wrecks() {
  // вблизи полный кузов, дальше стянутые копии: семь полных остовов — 250 тысяч треугольников, и рисовались они из любой точки города
  const lods = useMemo(() => (['farmer', 'sand'] as const).flatMap((type, ti) => {
    const geo = wreckGeo(type), mine = SLUM_WRECKS.filter((_, i) => i % 2 === ti); if (!geo || !mine.length) return [];
    const cols = [PAL.rust, PAL.teal, PAL.coral, PAL.sandDark];
    return [new LodInstances([[geo], [clusterSimplify(geo, 0.1, false)], [clusterSimplify(geo, 0.22, false)]], [HULK],
      mine.map(([x, z, a]) => new THREE.Matrix4().compose(new THREE.Vector3(W(x), -0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, a, -0.05)), new THREE.Vector3(1, 1, 1))), [35, 110, 526], mine.map((_, i) => new THREE.Color(cols[(i + ti) % cols.length])))];
  }), []);
  return <Lods lods={lods} />;
}

/** Люди у дверей лавок: стоят, курят, ждут. Видны только вблизи */
const WEAR = [PAL.sandDark, PAL.wood, PAL.rust, PAL.concreteDark, PAL.navy, PAL.teal, PAL.woodDark];
/** Облик по номеру: у всех игроков и при каждой встрече один и тот же человек */
const lookRnd = (i: number) => rnd(Math.imul(i + 1, 0x9e3779b1));
export const wastelandLook = (i: number): Look => ({ ...randomLook(false, lookRnd(i)), suit: WEAR[i % WEAR.length], trim: WEAR[(i + 3) % WEAR.length], num: '', dirt: 0.3 + (i % 4) * 0.12 });
/** Гости Выставки: чистые костюмы и платья-жакеты цвета выгоревшей эмали — издалека отличимы от Сто первого */
const CITY: [string, string][] = [[PAL.cream, PAL.coral], [PAL.navy, PAL.mustard], [PAL.teal, PAL.navy], [PAL.concrete, PAL.coral], [PAL.coral, PAL.navy], [PAL.sand, PAL.teal], [PAL.steel, PAL.mustard], [PAL.mustard, PAL.navy]];
export const cityLook = (i: number): Look => { const [suit, trim] = CITY[i * 5 % CITY.length]; return { ...randomLook(false, lookRnd(i + 500)), suit, trim, num: '', dirt: 0.02 }; };
const LOITER = SLUM_FRONT.filter(h => h[5] >= 0).slice(0, 8).map(([x, , w, , , s], i) => ({ x: x + (i % 2 ? -1 : 1) * Math.min(2.5, w / 3), z: FZ + 1.1, yaw: (i % 3 - 1) * 0.5, look: { ...wastelandLook(i), ...(SLUM_SHOPS[s].red ? { sex: 'f' as const } : {}) } }));
const EXTRA = { bracelet: false, weapon: false, outfit: 'work' as const };
function Loiterer({ i }: { i: number }) {
  const L = LOITER[i], ch = useCharacter(L.look, 'idle', EXTRA), g = useRef<THREE.Group>(null!);
  useFrame((_, dt) => { if (!ch || !g.current) return; const near = inPlateau(net.me.x) && Math.hypot(net.me.x - W(L.x), net.me.z - L.z) < 70; g.current.visible = near; if (near) ch.update(dt); });
  return <group ref={g} position={[W(L.x), 0, L.z]} rotation-y={L.yaw}>{ch && <primitive object={ch.root} />}</group>;
}

/** Свет улицы: красный фонарь «Номеров», неон «Подковы», фонари ворот Серпантина */
function Lights() {
  const L = SLUM_FRONT.flatMap(([x, , , , , s]): [number, number, string, number][] => s < 0 ? [] : SLUM_SHOPS[s].red ? [[x, 2.6, PAL.neonRed, 8]] : SLUM_SHOPS[s].horseshoe ? [[x, 4.6, PAL.amber, 14]] : []);
  return <>
    {L.map(([x, y, c, k], i) => <pointLight key={i} position={[W(x), y, FZ + 1.5]} color={c} intensity={k} distance={14} decay={1.8} />)}
    <pointLight position={[W(P.edge.x0 + 4), 5.4, SERP_GATE_Z]} color={PAL.amber} intensity={10} distance={20} decay={1.7} />
  </>;
}

export function SlumStreet() {
  const houses = useMemo(() => makeHouses, []), serp = useMemo(() => makeSerpentine, []);
  return (
    <>
      <Built make={houses} /><Built make={serp} /><Signs /><Heaps /><Wrecks /><Lights />
      {LOITER.map((_, i) => <Loiterer key={i} i={i} />)}
    </>
  );
}
