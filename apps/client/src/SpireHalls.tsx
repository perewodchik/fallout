// Шпиль внутри (уровень 10): вестибюль, кабины лифта, ресторан «Орбита» на 40-м, квартира 58, кабина в машинном зале 45-го.
// Стены, мебель и точки E — packages/shared/src/legends/halls.ts; остальные залы рисует ZavtraHalls.tsx, он же зовёт этот файл.
// Отделка — фактуры Poly Haven (мрамор, орех, паркет ёлочкой, бархат, штукатурка) и модели мебели (CREDITS.md). Аудит — docs/locations/progress-audit/shpil.md
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HALLS, HALL_DOORS, HALL_FURN, LIFT_CABS, CAB, CAB_RIDES, RIDES, ORBITA_STAGE, ORBITA_PIANO, cabState, isBetween, type HallFurn, type HallId, type LiftCab } from '@db/shared';
import { net } from './net';
import { PAL } from './style/palette';
import { pbr } from './pbr';
import { std } from './PlateauKit';
import { MP, Static, type Build, type Mat } from './Vault';
import { Local } from './Points';
import { Inst, type P } from './Surface';
import { pic } from './Vault163';
import { piano } from './Rustford';
import { loadGLTF } from './char/character';
import { adaptSegments } from './geoDetail';
import { WC_WHERE, whereOf } from './wcWhere';

const PI = Math.PI, Q = PI / 2, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif', noRay = () => {};
type V3 = [number, number, number];
const col = (c: string) => new THREE.Color(c), hex = (c: THREE.Color) => '#' + c.getHexString();
const mixc = (a: string, b: string, k: number) => hex(col(a).lerp(col(b), k));
const WHITE = hex(new THREE.Color(1, 1, 1)), BLACK = hex(new THREE.Color(0, 0, 0));
/** Залы, стены и мебель которых рисует этот файл (ZavtraHalls их пропускает) */
export const OWN_SHELL = new Set<HallId>(['spire', 'orbita', 'apt58', 'house7']);
/** Залы, где этот файл строит только стены с панелями; пол, потолок и мебель — ZavtraHalls.tsx */
export const LUX_WALLS = new Set<HallId>(['cosmos', 'slots', 'aurora', 'clinic']);
/** Мебель, которую рисует этот файл; столкновения у неё — из halls.ts, как у всех */
export const OWN_FURN = new Set(['sdesk', 'scol', 'sbench', 'srope', 'surn', 'otable', 'ochair', 'ochamp', 'obar', 'oshelf', 'ostage', 'opiano', 'odrums', 'ospeaker', 'omic', 'obooth', 'ococktail', 'opodium', 'olounge', 'aside', 'abed', 'ashelf', 'aclock', 'acoffee', 'apwall', 'acoats']);

// ——— материалы: фактуры Poly Haven (CC0), тон — из палитры ———
const tinted = (name: string, tile: number, k: V3, o: Parameters<typeof pbr>[2] = {}) => { const m = pbr(name, tile, o).clone(); m.color.setRGB(...k); return m; };
function luxMats() {
  return {
    // мрамор Poly Haven тёплый, бежевый: пол светлее, панели и пилястры — медовые, вставки — тёмные, почти зелёные
    floorMarble: tinted('marble_01', 2.2, [1.25, 1.22, 1.18], { rough: 0.5 }), marbleWarm: tinted('marble_01', 1.4, [1.05, 0.98, 0.9], { rough: 0.45 }),
    marbleDark: tinted('marble_01', 1.1, [0.32, 0.4, 0.36], { rough: 0.4 }), marbleWine: tinted('marble_01', 1.1, [0.62, 0.3, 0.3], { rough: 0.4 }),
    stucco: pbr('white_stucco_02', 3, { color: mixc(PAL.cream, WHITE, 0.35), rough: 0.95, soft: 0.25, wear: false }),
    stuccoRose: pbr('white_stucco_02', 2, { color: mixc(PAL.coral, PAL.cream, 0.55), rough: 0.95, soft: 0.3, wear: false }),
    stuccoTeal: pbr('white_stucco_02', 3, { color: mixc(PAL.teal, PAL.cream, 0.3), rough: 0.95, soft: 0.25, wear: false }), wallNavy: pbr('white_stucco_02', 2, { color: mixc(PAL.navy, PAL.vaultBlue, 0.35), rough: 0.95, soft: 0.2, wear: false }), leatherette: std({ color: mixc(PAL.navy, BLACK, 0.35), roughness: 0.55 }),
    walnut: tinted('black_walnut_veneer_01', 1.2, [0.62, 0.46, 0.36], { rough: 0.55 }), walnutDark: tinted('black_walnut_veneer_01', 1, [0.36, 0.25, 0.2], { rough: 0.6 }),
    parquet: tinted('herringbone_parquet', 2.4, [0.95, 0.85, 0.78], { rough: 0.6 }), parquetOld: tinted('herringbone_parquet', 2, [0.7, 0.66, 0.6], { rough: 0.85 }),
    velour: tinted('velour_velvet', 1.2, [0.82, 0.6, 0.6], { rough: 1 }), velourDark: tinted('velour_velvet', 1.2, [0.5, 0.32, 0.36], { rough: 1 }),
    brass: std({ color: mixc(PAL.mustard, PAL.vaultYellow, 0.4), metalness: 0.85, roughness: 0.3 }), chrome: std({ color: mixc(PAL.steel, WHITE, 0.55), metalness: 0.95, roughness: 0.12 }),
    mirror: std({ color: mixc(PAL.lampMoon, WHITE, 0.6), metalness: 1, roughness: 0.04 }), cloth: std({ color: mixc(PAL.cream, WHITE, 0.75), roughness: 0.9 }),
    ink: std({ color: mixc(PAL.navy, BLACK, 0.7), roughness: 0.6 }),
    bulb: std({ color: PAL.lampWarm, emissive: PAL.lampBulb, emissiveIntensity: 2.2 }), shade: std({ color: PAL.lampSoft, emissive: PAL.lampBar, emissiveIntensity: 1.3, roughness: 0.6 }),
  };
}
let lux: ReturnType<typeof luxMats> | null = null;
const LUX = () => lux ??= luxMats();
type LM = keyof ReturnType<typeof luxMats>;
type Any = LM | Mat;
const matOf = (k: Any): THREE.Material => (LUX() as Record<string, THREE.Material>)[k] ?? MP()[k as Mat];
const SHADOWLESS = new Set<Any>(['floorMarble', 'parquet', 'parquetOld', 'bulb', 'shade', 'glass', 'mirror', 'lamp']);

/** Сборщик: детали → один меш на материал, UV в метрах (как Kit города), мировые координаты */
class Lux {
  parts = new Map<Any, THREE.BufferGeometry[]>(); private where = new Map<Any, string[]>();
  add(m: Any, g: THREE.BufferGeometry, x: number, y: number, z: number, rot: V3 = [0, 0, 0]) {
    if (WC_WHERE()) { if (!this.where.has(m)) this.where.set(m, []); this.where.get(m)!.push(whereOf(new Error().stack)); }
    g = adaptSegments(g); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const ng = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(a)) ng.deleteAttribute(a);
    if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    (this.parts.get(m) ?? this.parts.set(m, []).get(m)!).push(ng); return this;
  }
  box(m: Any, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0) {
    const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.normal, p = g.attributes.position, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z; t.setXY(i, ax > 0.5 ? Z : X, ay > 0.5 ? Z : Y); }
    return this.add(m, g, x, y, z, [rx, ry, 0]);
  }
  cyl(m: Any, x: number, y: number, z: number, r: number, h: number, r2 = r, seg = 20, rot?: V3) {
    const g = new THREE.CylinderGeometry(r2, r, h, seg), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * PI * 2 * Math.max(r, r2), t.getY(i) * h);
    return this.add(m, g, x, y, z, rot);
  }
  ball(m: Any, x: number, y: number, z: number, r: number) { return this.add(m, new THREE.SphereGeometry(r, 16, 10), x, y, z); }
  torus(m: Any, x: number, y: number, z: number, R: number, r: number, rot: V3 = [Q, 0, 0]) { return this.add(m, new THREE.TorusGeometry(R, r, 8, Math.max(24, Math.round(R * 14))), x, y, z, rot); }
  tube(m: Any, pts: V3[], r: number) { return this.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 12, r, 6), 0, 0, 0); }
  meshes() {
    return [...this.parts].map(([k, gs]) => {
      const pieces = new Float32Array(gs.length * 6), starts = new Int32Array(gs.length); let v = 0;
      gs.forEach((g, i) => { g.computeBoundingBox(); const b = g.boundingBox!; pieces.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6); starts[i] = v; v += g.attributes.position.count; });
      const m = new THREE.Mesh(mergeAll(gs), matOf(k)); m.castShadow = !SHADOWLESS.has(k); m.receiveShadow = true; m.raycast = noRay; Object.assign(m.userData, { pieces, starts }); if (this.where.has(k)) m.userData.where = this.where.get(k); return m;
    });
  }
}
function mergeAll(gs: THREE.BufferGeometry[]) {
  const n = gs.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
  for (const g of gs) { const c = g.attributes.position.count; pos.set(g.attributes.position.array as Float32Array, o * 3); nor.set(g.attributes.normal.array as Float32Array, o * 3); uv.set(g.attributes.uv.array as Float32Array, o * 2); o += c; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); r.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return r;
}
function Built({ make }: { make: (k: Lux) => void }) {
  const ms = useMemo(() => { const k = new Lux(); make(k); return k.meshes(); }, [make]);
  useEffect(() => () => ms.forEach(m => m.geometry.dispose()), [ms]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
/** Точка в своей системе: x, z — от (ox, oz), повёрнутые на yaw (0 — лицом на юг, как мебель залов) */
const turn = (ox: number, oz: number, yaw: number) => (x: number, z: number): [number, number] => [ox + x * Math.cos(yaw) + z * Math.sin(yaw), oz - x * Math.sin(yaw) + z * Math.cos(yaw)];

// ——— надписи ———
function Glow({ text, pos, rot = 0, w = 3, color = PAL.amber, k = 1.4, bg = 'rgba(6,8,14,1)' }: { text: string; pos: V3; rot?: number; w?: number; color?: string; k?: number; bg?: string }) {
  const map = useMemo(() => pic(1024, 200, g => { g.fillStyle = bg; g.fillRect(0, 0, 1024, 200); g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 128; g.font = `700 ${px}px ${FONT}`; const tw = g.measureText(text).width; if (tw > 940) g.font = `700 ${px *= 940 / tw}px ${FONT}`; g.shadowColor = color; g.shadowBlur = 30; g.strokeStyle = color; g.lineWidth = 5; g.strokeText(text, 512, 104); g.shadowBlur = 0; g.fillStyle = WHITE; g.fillText(text, 512, 104); }), [text, color, bg]);
  return <mesh position={pos} rotation-y={rot} raycast={noRay}><planeGeometry args={[w, w * 200 / 1024]} /><meshStandardMaterial map={map} emissiveMap={map} emissive={WHITE} emissiveIntensity={k} roughness={0.4} /></mesh>;
}
/** Латунная табличка с гравировкой: строки сверху вниз */
function Plaque({ lines, pos, rot = 0, w = 0.9, h = 1.1 }: { lines: string[]; pos: V3; rot?: number; w?: number; h?: number }) {
  const map = useMemo(() => pic(512, Math.round(512 * h / w), g => {
    const H = g.canvas.height, gr = g.createLinearGradient(0, 0, 512, H); gr.addColorStop(0, mixc(PAL.mustard, WHITE, 0.25)); gr.addColorStop(0.5, PAL.mustard); gr.addColorStop(1, mixc(PAL.mustard, BLACK, 0.25)); g.fillStyle = gr; g.fillRect(0, 0, 512, H);
    g.strokeStyle = mixc(PAL.bronze, BLACK, 0.3); g.lineWidth = 6; g.strokeRect(14, 14, 484, H - 28); g.fillStyle = mixc(PAL.bronze, BLACK, 0.45); g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = (H - 60) / lines.length; lines.forEach((l, i) => { let px = i ? 34 : 46; g.font = `${i ? 500 : 700} ${px}px ${FONT}`; const tw = g.measureText(l).width; if (tw > 450) g.font = `${i ? 500 : 700} ${px *= 450 / tw}px ${FONT}`; g.fillText(l, 256, 30 + step * (i + 0.5)); });
  }), [lines, w, h]);
  return <mesh position={pos} rotation-y={rot} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} metalness={0.6} roughness={0.35} /></mesh>;
}
/** Картина в раме: рисунок — функция холста */
function Painting({ pos, rot = 0, w, h, draw, px = 512 }: { pos: V3; rot?: number; w: number; h: number; /** ширина холста */ px?: number; draw: (g: CanvasRenderingContext2D, W: number, H: number) => void }) {
  const map = useMemo(() => pic(px, Math.round(px * h / w), g => draw(g, px, g.canvas.height)), [draw, w, h, px]);
  return <mesh position={pos} rotation-y={rot} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={0.7} /></mesh>;
}

// ——— лифт: кабина, двери, шкала этажей, кнопки ———
type CabKey = keyof typeof LIFT_CABS;
const CAB_KEYS = Object.keys(LIFT_CABS) as CabKey[];
/** Две створки с каждой стороны (телескопом): быстрая и медленная, в открытом виде прячутся за щёки портала */
const LEAF = CAB.door / 4, DOOR_H = 2.3, JAMB = (CAB.w + 2 * CAB.t - CAB.door) / 2;
/** Что сейчас с кабиной: двери (1 — открыты), этаж на табло, едет ли, куда; по поездкам всех игроков (net.rides) */
function cabNow(key: CabKey) {
  const c = LIFT_CABS[key]; let doors = 0, floor = c.floor, move = false, busy = false, to = 0;
  for (const r of net.rides.values()) {
    const pair = CAB_RIDES[r.id], R = RIDES[r.id]; if (!pair || !R) continue; const t = (performance.now() - r.at) / 1000; if (t < 0 || t > R.in + R.out) continue;
    const s = cabState(r.id, t); if (!s) continue; const [a, b] = pair;
    if (a === key && t < R.in) { doors = Math.max(doors, s.doors); floor = s.floor; move ||= s.move !== null; busy = true; to = LIFT_CABS[b].floor; }
    else if (b === key) { busy = true; to = c.floor; if (t < R.in) floor = s.floor; else { doors = Math.max(doors, s.doors); floor = c.floor; } }
  }
  return { doors, floor, move, busy, to };
}
/** Угол стрелки шкалы: этажи 1–58 на полукруге */
const dialAngle = (f: number) => (f - 1) / 57 * 2.5 - 1.25;
function cabShell(k: Lux, c: LiftCab, hall: HallId) {
  const yaw = c.dir > 0 ? 0 : PI, at = turn(c.x, c.z, yaw), B = (m: Any, x: number, y: number, z: number, w: number, h: number, d: number) => { const [X, Z] = at(x, z); k.box(m, X, y, Z, w, h, d, yaw); };
  const W = CAB.w, D = CAB.d, t = CAB.t, half = W / 2 + t, dark = hall === 'sun' ? 'walnutDark' : 'marbleDark';
  // корпус снаружи: бока в ореховых панелях с латунными полосами, карниз
  for (const s of [-1, 1]) { B('walnut', s * (W / 2 + t / 2), CAB.top / 2, -D / 2 + t / 2 - 0.003, t, CAB.top, D + t - 0.006); B('brass', s * (half + 0.008), 1.1, -D / 2, 0.01, 0.05, D); B('brass', s * (half + 0.008), CAB.top - 0.25, -D / 2, 0.01, 0.05, D); B(dark, s * (half + 0.013), 0.1, -D / 2 + t / 2 + 0.003, 0.02, 0.2, D + t - 0.01); }
  B('walnutDark', 0, CAB.top + 0.08, -D / 2 + t / 2, 2 * half + 0.2, 0.16, D + t + 0.2); B('brass', 0, CAB.top + 0.17, t + 0.1, 2 * half + 0.22, 0.04, 0.04);
  // портал: щёки из тёмного мрамора, латунный наличник, фриз над дверями со шкалой этажей
  for (const s of [-1, 1]) { B(dark, s * (CAB.door / 2 + JAMB / 2 - 0.003), CAB.top / 2, t / 2, JAMB - 0.006, CAB.top, t); B('brass', s * (CAB.door / 2 + 0.05), DOOR_H / 2 + 0.03, t + 0.015, 0.1, DOOR_H + 0.06, 0.03); }
  B('brass', 0, DOOR_H + 0.07, t + 0.015, CAB.door + 0.2, 0.08, 0.03); B('walnut', 0, (DOOR_H + CAB.top) / 2, t / 2, CAB.door, CAB.top - DOOR_H, t);
  const [dx, dz] = at(0, t + 0.02); k.cyl('brass', dx, 2.78, dz, 0.36, 0.03, 0.36, 40, [Q, yaw, 0]); const [fx, fz] = at(0, t + 0.035); k.cyl('ink', fx, 2.78, fz, 0.31, 0.01, 0.31, 40, [Q, yaw, 0]);
  B(dark, 0, 2.6, t + 0.035, 0.8, 0.06, 0.05);
  // кнопка вызова на правой щеке (если смотреть на двери)
  B('brass', -(CAB.door / 2 + JAMB / 2), 1.15, t + 0.012, 0.14, 0.28, 0.025);
  // внутри: пол-ковёр, стены орехом, латунный поручень, зеркало на задней стене, потолок с плафоном, пульт этажей
  B('velourDark', 0, 0.016, -D / 2, W - 0.01, 0.024, D - 0.01); B('walnut', 0, CAB.h / 2, -D + 0.03, W - 0.03, CAB.h, 0.06); B('brass', 0, 1.45, -D + 0.064, 1.18, 1.38, 0.004); B('mirror', 0, 1.45, -D + 0.072, 1.1, 1.3, 0.008);
  for (const s of [-1, 1]) { B('brass', s * (W / 2 - 0.06), 0.95, -D / 2 - 0.1, 0.04, 0.04, D - 0.4); B('walnutDark', s * (W / 2 - 0.009), 0.5, -D / 2 + 0.03, 0.01, 1, D - 0.08); }
  B('brass', 0, 0.95, -D + 0.12, W - 0.2, 0.04, 0.04);
  B('walnutDark', 0, CAB.h + 0.04, -D / 2, W, 0.08, D); B('shade', 0, CAB.h - 0.005, -D / 2, 1.1, 0.02, 1.2); B('brass', 0, CAB.h - 0.012, -D / 2, 1.2, 0.012, 1.3);
  B('brass', CAB.door / 2 + JAMB / 2, 1.25, -0.012, 0.2, 0.5, 0.02);
}
const DIAL_TEX = () => pic(512, 512, g => {
  g.fillStyle = mixc(PAL.cream, WHITE, 0.4); g.beginPath(); g.arc(256, 300, 240, PI, 0); g.fill(); g.strokeStyle = mixc(PAL.bronze, BLACK, 0.4); g.lineWidth = 4; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const f of [1, 10, 20, 30, 40, 45, 58]) { const a = dialAngle(f) - Q, r0 = 175, r1 = 215; g.beginPath(); g.moveTo(256 + Math.cos(a) * r0, 300 + Math.sin(a) * r0); g.lineTo(256 + Math.cos(a) * r1, 300 + Math.sin(a) * r1); g.stroke(); g.fillStyle = f === 58 ? PAL.danger : mixc(PAL.navy, BLACK, 0.4); g.font = `700 ${f === 1 ? 44 : 38}px ${FONT}`; g.fillText(f === 1 ? 'В' : String(f), 256 + Math.cos(a) * 140, 300 + Math.sin(a) * 140); }
  for (let f = 1; f <= 58; f += 3) { const a = dialAngle(f) - Q; g.beginPath(); g.moveTo(256 + Math.cos(a) * 200, 300 + Math.sin(a) * 200); g.lineTo(256 + Math.cos(a) * 215, 300 + Math.sin(a) * 215); g.stroke(); }
});
/** Табло внутри кабины: номер этажа светится, при движении — стрелка */
function useDigits() {
  return useMemo(() => { const e = document.createElement('canvas'); e.width = 256; e.height = 96; const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return { g: e.getContext('2d')!, t, last: '' }; }, []);
}
function Cab({ k }: { k: CabKey }) {
  const c = LIFT_CABS[k], yaw = c.dir > 0 ? 0 : PI, leaves = useRef<THREE.Group[]>([]), needle = useRef<THREE.Group>(null!), call = useRef<THREE.MeshStandardMaterial>(null!), lamp = useRef<THREE.MeshStandardMaterial>(null!);
  const dial = useMemo(DIAL_TEX, []), dig = useDigits(), shown = useRef(0), hold = useRef(0), angle = useRef(dialAngle(c.floor));
  const make = useMemo(() => (b: Lux) => cabShell(b, c, c.hall), [c]);
  const brass = useMemo(() => (LUX().brass as THREE.MeshStandardMaterial).clone(), []), ink = LUX().ink;
  useFrame((_, dt) => {
    const s = cabNow(k);
    // двери: открываются вместе с поездкой; после выхода постоят и закроются сами
    if (s.doors >= shown.current || s.busy) { shown.current = s.doors; hold.current = 0.6; } else if ((hold.current -= dt) < 0) shown.current = Math.max(0, shown.current - dt / 0.5);
    const o = shown.current; leaves.current.forEach((g, i) => { if (!g) return; const side = i < 2 ? -1 : 1, fast = i % 2 === 0; g.position.x = side * ((fast ? LEAF / 2 : LEAF * 1.5) + (fast ? 2 : 1) * LEAF * o); });
    angle.current += (dialAngle(s.floor) - angle.current) * Math.min(1, dt * 6); needle.current.rotation.z = -angle.current;
    call.current.emissiveIntensity = s.busy ? 2.4 : 0.15; lamp.current.emissiveIntensity = s.move ? 1.1 + Math.sin(performance.now() / 70) * 0.12 : 1.3;
    const txt = `${s.floor}${s.move ? (s.to > s.floor ? ' ▲' : ' ▼') : ''}`; if (txt !== dig.last) { const g = dig.g; g.fillStyle = mixc(PAL.rustDark, BLACK, 0.6); g.fillRect(0, 0, 256, 96); g.fillStyle = PAL.amber; g.shadowColor = PAL.amber; g.shadowBlur = 14; g.font = `700 70px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 52); g.shadowBlur = 0; dig.t.needsUpdate = true; dig.last = txt; }
  });
  const t = CAB.t;
  return <group>
    <Built make={make} />
    <group position={[c.x, 0, c.z]} rotation-y={yaw}>
      {/* створки: латунь с гравированными лучами; быстрая ближе к кабине */}
      {[0, 1, 2, 3].map(i => <group key={i} ref={e => { if (e) leaves.current[i] = e; }} position={[0, DOOR_H / 2, i % 2 === 0 ? -0.075 : -0.035]}>
        <mesh material={brass} castShadow raycast={noRay}><boxGeometry args={[LEAF + 0.02, DOOR_H, 0.03]} /></mesh>
        {[0.55, 0, -0.55].map(y => <mesh key={y} position={[0, y, 0.017]} material={ink} raycast={noRay}><boxGeometry args={[LEAF - 0.06, 0.012, 0.004]} /></mesh>)}
        <mesh position={[0, 0.75, -0.017]} material={ink} raycast={noRay}><boxGeometry args={[LEAF - 0.06, 0.012, 0.004]} /></mesh>
      </group>)}
      {/* шкала этажей над дверями и стрелка */}
      <mesh position={[0, 2.78, t + 0.041]} raycast={noRay}><circleGeometry args={[0.3, 40, 0, PI]} /><meshStandardMaterial map={dial} roughness={0.5} /></mesh>
      <group ref={needle} position={[0, 2.66, t + 0.05]}><mesh position={[0, 0.13, 0]} material={ink} raycast={noRay}><boxGeometry args={[0.014, 0.26, 0.006]} /></mesh><mesh material={brass} raycast={noRay}><cylinderGeometry args={[0.025, 0.025, 0.02, 12]} /></mesh></group>
      {/* кнопка вызова: горит, пока кабина занята */}
      <mesh position={[-(CAB.door / 2 + JAMB / 2), 1.15, t + 0.03]} rotation-x={Q} raycast={noRay}><cylinderGeometry args={[0.035, 0.035, 0.015, 16]} /><meshStandardMaterial ref={call} color={PAL.lampWarm} emissive={PAL.amber} emissiveIntensity={0.15} /></mesh>
      {/* внутри: пульт с тремя кнопками, табло над дверями, плафон */}
      {[2, 40, 45].map((f, i) => <mesh key={f} position={[CAB.door / 2 + JAMB / 2, 1.38 - i * 0.12, -0.025]} rotation-x={Q} raycast={noRay}><cylinderGeometry args={[0.025, 0.025, 0.012, 14]} /><meshStandardMaterial color={PAL.cream} emissive={PAL.amber} emissiveIntensity={(f === 2 ? 1 : f) === c.floor ? 0.3 : 1.2} /></mesh>)}
      <mesh position={[0, 2.48, -0.005]} rotation-y={PI} raycast={noRay}><planeGeometry args={[0.42, 0.16]} /><meshStandardMaterial map={dig.t} emissiveMap={dig.t} emissive={WHITE} emissiveIntensity={1.2} /></mesh>
      <mesh position={[0, CAB.h - 0.02, -CAB.d / 2]} rotation-x={Q} raycast={noRay}><planeGeometry args={[1.0, 1.1]} /><meshStandardMaterial ref={lamp} color={PAL.lampSoft} emissive={PAL.lampWarm} emissiveIntensity={1.3} side={THREE.DoubleSide} /></mesh>
    </group>
  </group>;
}
/** Кабины лифта в этом зале; табличка над порталом — куда везёт */
export function SpireLift({ hall }: { hall: HallId }) {
  const ks = CAB_KEYS.filter(k => LIFT_CABS[k].hall === hall);
  const label: Record<CabKey, string> = { spireW: '40 · РЕСТОРАН «ОРБИТА»', spireE: '45 · МАШИННЫЙ ЗАЛ · ПО КЛЮЧУ', orbita: 'ВЕСТИБЮЛЬ · ВЫХОД', sun: 'ВЕСТИБЮЛЬ' };
  return <>{ks.map(k => { const c = LIFT_CABS[k], s = c.dir; return <group key={k}><Cab k={k} /><Glow text={label[k]} pos={[c.x, CAB.top + 0.42, c.z + s * (CAB.t + 0.12)]} rot={s > 0 ? 0 : PI} w={2.3} k={1.1} color={PAL.lampBar} /></group>; })}</>;
}

// ——— стены и пол залов Шпиля ———
const T = 0.5;
interface Shell { floor?: Any; wall: Any; low: Any; lowH: number; rail: Any; ceil?: Any; skirt: Any; /** шаг пилястр, м */ pil?: number; pilM?: Any }
const SHELL: Partial<Record<HallId, Shell>> = {
  // казино и театр: бархат, орех и латунь вместо убежищного листа с заклёпками
  cosmos: { wall: 'wallNavy', low: 'walnutDark', lowH: 1.2, rail: 'brass', skirt: 'walnutDark', pil: 5, pilM: 'walnut' },
  slots: { wall: 'stuccoTeal', low: 'leatherette', lowH: 1.3, rail: 'chrome', skirt: 'walnutDark', pil: 7, pilM: 'chrome' },
  aurora: { wall: 'stucco', low: 'velour', lowH: 1.6, rail: 'brass', ceil: 'stucco', skirt: 'walnutDark', pil: 5, pilM: 'stucco' },
  clinic: { wall: 'stucco', low: 'kafel', lowH: 1.5, rail: 'chrome', skirt: 'chrome' },
  spire: { floor: 'floorMarble', wall: 'stucco', low: 'marbleWarm', lowH: 3.2, rail: 'brass', ceil: 'stucco', skirt: 'marbleDark' },
  orbita: { floor: 'parquet', wall: 'stucco', low: 'walnut', lowH: 1.1, rail: 'brass', ceil: 'navy', skirt: 'walnutDark' },
  apt58: { floor: 'parquetOld', wall: 'stuccoRose', low: 'walnutDark', lowH: 0.9, rail: 'walnut', ceil: 'cream', skirt: 'walnutDark' },
  // Дом № 7 Баргузиных: светлая штукатурка, орех, паркет — богатый дом рядом с лачугой Воронец, где стены из ржавого листа
  house7: { floor: 'parquet', wall: 'stucco', low: 'walnut', lowH: 1.0, rail: 'brass', ceil: 'stucco', skirt: 'walnutDark' },
};
/** Стены по контуру зала: штукатурка, внизу панели, поручень-полоса, плинтус, карниз. skip — [ось, от, до] проёмы без панелей */
function shell(k: Lux, id: HallId, skip: { side: 'n' | 's' | 'e' | 'w'; a: number; b: number; y0?: number; y1?: number }[] = []) {
  const H = HALLS[id], s = SHELL[id]!, w = H.x1 - H.x0, d = H.z1 - H.z0, cz = (H.z0 + H.z1) / 2;
  if (s.floor) k.box(s.floor, H.cx, -0.05, cz, w + T, 0.1, d + T); if (s.ceil) k.box(s.ceil, H.cx, H.h + 0.08, cz, w + T, 0.16, d + T);
  const sides: ['n' | 's' | 'e' | 'w', number, number, number, boolean, number][] = [['n', H.cx, H.z0 + T / 2, w, true, 1], ['s', H.cx, H.z1 - T / 2, w, true, -1], ['w', H.x0 + T / 2, cz, d, false, 1], ['e', H.x1 - T / 2, cz, d, false, -1]];
  for (const [side, x, z, len, alongX, inward] of sides) {
    k.box(s.wall, alongX ? x : x - inward * T / 2, H.h / 2 + (s.ceil ? 0 : 0.02), alongX ? z - inward * T / 2 : z, alongX ? len + T : T, H.h + (s.ceil ? 0 : 0.04), alongX ? T : len + T);
    // проёмы режут нижние панели на куски
    const cuts = skip.filter(q => q.side === side && (q.y0 ?? 0) < s.lowH).sort((a, b) => a.a - b.a), lo = alongX ? x - len / 2 : z - len / 2, hi = alongX ? x + len / 2 : z + len / 2;
    const runs: [number, number][] = []; let a = lo; for (const q of cuts) { const qa = (alongX ? H.cx : 0) + q.a, qb = (alongX ? H.cx : 0) + q.b; if (qa > a) runs.push([a, qa]); a = Math.max(a, qb); } if (a < hi) runs.push([a, hi]);
    for (const [r0, r1] of runs) { const m = (r0 + r1) / 2, l = r1 - r0, put = (mat: Any, y: number, h: number, t: number, o: number) => k.box(mat, alongX ? m : x + inward * (t / 2 + o), y, alongX ? z + inward * (t / 2 + o) : m, alongX ? l : t, h, alongX ? t : l);   // от стены на 6–12 мм: задние грани не мерцают
      put(s.low, s.lowH / 2, s.lowH, 0.05, 0.006); put(s.rail, s.lowH + 0.03, 0.07, 0.08, 0.009); put(s.skirt, 0.09, 0.18, 0.08, 0.012); }
    const put = (mat: Any, y: number, h: number, t: number) => k.box(mat, alongX ? x : x + inward * (t / 2 + 0.006), y, alongX ? z + inward * (t / 2 + 0.006) : z, alongX ? len - 0.02 : t, h, alongX ? t : len - 0.02);
    if (s.pil) { const n = Math.round(len / s.pil), top = H.h - 0.5; for (let i = 1; i < n; i++) if (!skip.some(q => q.side === side && Math.abs((q.a + q.b) / 2 + (alongX ? H.cx : 0) - (alongX ? x : z) - (len * i / n - len / 2)) < (q.b - q.a) / 2 + 0.2)) pilaster(k, s, alongX ? x - len / 2 + len * i / n : x + inward * 0.075, alongX ? z + inward * 0.075 : z - len / 2 + len * i / n, alongX, top); }
    k.box('brass', alongX ? x : x + inward * 0.069, H.h - 0.12, alongX ? z + inward * 0.069 : z, alongX ? len - 0.02 : 0.12, 0.08, alongX ? 0.12 : len - 0.02); put(s.skirt === 'walnutDark' && id !== 'spire' ? 'walnutDark' : 'stucco', H.h - 0.32, 0.32, 0.18);
  }
}

/** Пилястра: узкая доска от поручня до карниза с латунной базой и капителью */
function pilaster(k: Lux, s: Shell, x: number, z: number, alongX: boolean, top: number) {
  const b = (m: Any, y: number, w: number, h: number, t: number) => k.box(m, x, y, z, alongX ? w : t, h, alongX ? t : w), y0 = s.lowH + 0.07;
  b(s.pilM!, (y0 + top) / 2, 0.34, top - y0 - 0.06, 0.09); b('brass', y0 + 0.07, 0.42, 0.14, 0.13); b('brass', top - 0.09, 0.44, 0.18, 0.135);   // тоньше 15 см от стены: вывески висят перед пилястрой
}
/** «Аврора»: стена между фойе и залом (три куска) и перемычки над проходами — тот же бархат и штукатурка с обеих сторон */
function auroraMid(k: Lux) {
  const H = HALLS.aurora, s = SHELL.aurora!, z = 7, run = (x0: number, x1: number) => { const m = (x0 + x1) / 2, l = x1 - x0; k.box(s.wall, m, H.h / 2, z, l, H.h, T);
    for (const q of [-1, 1]) { const put = (mat: Any, y: number, h: number, t: number, o: number) => k.box(mat, m, y, z + q * (T / 2 + t / 2 + o), l - 0.02, h, t); put(s.low, s.lowH / 2, s.lowH, 0.05, 0.006); put(s.rail, s.lowH + 0.03, 0.07, 0.08, 0.009); put(s.skirt, 0.09, 0.18, 0.08, 0.012); put('brass', H.h - 0.12, 0.08, 0.12, 0.009); } };
  run(H.cx - 8.5, H.cx + 8.5); run(H.x0, H.x0 + 7); run(H.x1 - 7, H.x1); for (const [x, dz, w] of HALL_DOORS) k.box(s.wall, x, (3.4 + H.h) / 2, dz, w, H.h - 3.4, T);
}
/** Стены залов из LUX_WALLS */
export function LuxWalls({ id }: { id: HallId }) {
  const make = useMemo(() => (k: Lux) => { shell(k, id, [{ side: 's', a: -1.8, b: 1.8 }]); if (id === 'aurora') auroraMid(k); }, [id]);
  return <Built make={make} />;
}

// ——— вестибюль ———
/** Часы над входом: стрелки на 9:47, как на самом Шпиле */
function clockFace(g: CanvasRenderingContext2D) {
  g.fillStyle = mixc(PAL.cream, WHITE, 0.5); g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill(); g.strokeStyle = mixc(PAL.bronze, BLACK, 0.3); g.lineWidth = 10; g.stroke(); g.fillStyle = mixc(PAL.navy, BLACK, 0.4); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 54px ${FONT}`;
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = i / 12 * PI * 2 - Q; g.fillText(n, 256 + Math.cos(a) * 195, 256 + Math.sin(a) * 195); });
  const hand = (a: number, l: number, w: number) => { g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a - Q) * l, 256 + Math.sin(a - Q) * l); g.stroke(); };
  g.strokeStyle = mixc(PAL.navy, BLACK, 0.5); hand((9 + 47 / 60) / 12 * PI * 2, 120, 16); hand(47 / 60 * PI * 2, 185, 9); g.fillStyle = PAL.mustard; g.beginPath(); g.arc(256, 256, 16, 0, 7); g.fill();
}
function vestibule(k: Lux) {
  const H = HALLS.spire, X = (x: number) => H.cx + x;
  shell(k, 'spire', [{ side: 's', a: -2, b: 2 }]);
  // пол: тёмная кайма в метре от стен, роза ветров из тёмного и винного мрамора в латунном кольце
  for (const [x, z, w, d] of [[0, H.z0 + 1.6, 25.2, 0.5], [0, H.z1 - 1.6, 25.2, 0.5], [-12.6, 0, 0.5, 28.7], [12.6, 0, 0.5, 28.7]]) k.box('marbleDark', X(x), 0.0045, z, w, 0.006, d);
  const rz = 2.4; k.cyl('marbleDark', X(0), 0.0045, rz, 3.2, 0.008, 3.2, 64); k.cyl('floorMarble', X(0), 0.007, rz, 2.6, 0.008, 2.6, 64); k.torus('brass', X(0), 0.012, rz, 3.2, 0.035); k.torus('brass', X(0), 0.012, rz, 2.6, 0.025);
  // лучи начинаются за серединой и не пересекаются: в одной плоскости разные краски мерцали бы
  for (let i = 0; i < 16; i++) { const a = i * PI / 8 + PI / 16, L = i % 2 ? 1.7 : 2.45, r0 = 0.97, c = (r0 + L) / 2; k.box(i % 2 ? 'marbleWine' : 'marbleDark', X(0) + Math.sin(a) * c, i % 2 ? 0.01475 : 0.0135, rz + Math.cos(a) * c, 0.3, i % 2 ? 0.0175 : 0.006, L - r0, a); }   // винные лучи чуть выше тёмных
  k.cyl('marbleDark', X(0), 0.0135, rz, 0.95, 0.006, 0.95, 40); k.cyl('brass', X(0), 0.024, rz, 0.42, 0.016, 0.42, 32);
  // ковровая дорожка: от дверей до розы и от розы до стойки, с латунными прутьями
  for (const [z0, z1] of [[15.6, rz + 3.4], [rz - 3.4, -9.8]]) { const m = (z0 + z1) / 2, l = Math.abs(z0 - z1); k.box('velour', X(0), 0.019, m, 3.4, 0.02, l); for (const s of [-1, 1]) k.box('brass', X(s * 1.74), 0.02, m, 0.06, 0.03, l); }
  // пилястры по боковым стенам, между ними — бархатные знамёна
  for (const s of [-1, 1]) {
    for (const z of [-12, -6, 0, 6, 12]) { const x = X(s * (14 - T / 2 - 0.14)); k.box('marbleWarm', x, 6.0, z, 0.28, 12.0, 0.9); k.box('brass', x - s * 0.02, 12.05, z, 0.36, 0.3, 1.06); k.box('marbleDark', x - s * 0.02, 0.25, z, 0.36, 0.5, 1.04); k.box('brass', x - s * 0.02, 3.23, z, 0.34, 0.1, 1.0); }
    for (const z of [-9, -3, 3, 9]) { const x = X(s * (14 - T / 2 - 0.08)); k.box('velour', x, 7.7, z, 0.05, 6, 1.7); k.box('brass', x - s * 0.04, 10.75, z, 0.06, 0.06, 2); k.cyl('brass', x - s * 0.06, 8.6, z, 0.38, 0.02, 0.38, 28, [0, 0, Q]); k.cyl('ink', x - s * 0.07, 8.6, z, 0.3, 0.02, 0.3, 28, [0, 0, Q]); k.box('brass', x - s * 0.08, 8.6, z, 0.02, 0.5, 0.05); }
  }
  // мозаика в латунной раме; фриз над лифтами
  const mz = H.z0 + T / 2; k.box('brass', X(0), 11.9, mz + 0.12, 12.9, 0.3, 0.16); k.box('brass', X(0), 1.5, mz + 0.12, 12.9, 0.3, 0.16); for (const s of [-1, 1]) k.box('brass', X(s * 6.45), 6.7, mz + 0.12, 0.3, 10.7, 0.16);
  for (const s of [-1, 1]) { k.box('marbleDark', X(s * 10.1), 10.4, mz + 0.06, 6.8, 0.6, 0.1); k.box('brass', X(s * 10.1), 10.08, mz + 0.1, 6.8, 0.05, 0.06); }   // фриз — по бокам от мозаики
  // кессонный потолок и две люстры-кольца
  for (let i = 1; i < 6; i++) k.box('stucco', X(-14 + i * 28 / 6), H.h - 0.25, 0, 0.5, 0.5, 31.5); for (let i = 1; i < 7; i++) k.box('stucco', X(0), H.h - 0.25, -16 + i * 32 / 7, 27.5, 0.5, 0.5);
  for (let i = 1; i < 6; i++) k.box('brass', X(-14 + i * 28 / 6), H.h - 0.51, 0, 0.12, 0.02, 31.5);
  // вход: двойные двери из латуни и стекла, фрамуга, часы 9:47 над ними
  const dz = H.z1 - T / 2; k.box('brass', X(0), 1.75, dz - 0.06, 3.6, 3.5, 0.12); k.box('glass', X(0), 1.7, dz - 0.14, 3.2, 3.2, 0.03); k.box('brass', X(0), 1.7, dz - 0.16, 0.08, 3.2, 0.04); k.box('marbleDark', X(0), 3.75, dz - 0.1, 4.4, 0.5, 0.2);
  for (const s of [-1, 1]) { k.box('marbleDark', X(s * 2.0), 1.9, dz - 0.12, 0.4, 3.8, 0.24); k.box('brass', X(s * 0.22), 1.2, dz - 0.2, 0.04, 0.8, 0.04); }
  k.cyl('brass', X(0), 7.6, dz - 0.08, 1.35, 0.12, 1.35, 48, [Q, 0, 0]);
}
function vestibuleVault(b: Build) {
  const H = HALLS.spire, x = H.cx;
  for (const z of [-6, 4]) { b.cyl('gold', x, 11.8, z, 0.04, 2.4); for (const [r, y] of [[2.2, 10.5], [1.4, 11.1]] as const) { b.torus('gold', x, y, z, r, 0.06, [Q, 0, 0]); for (let k = 0; k < r * 10; k++) { const a = k / (r * 10) * PI * 2; b.sphere('lamp', x + Math.sin(a) * r, y + 0.14, z + Math.cos(a) * r, 0.09); } } }
}
function deskAndCo(k: Lux, f: HallFurn) {
  const o = turn(f.x, f.z, f.yaw), at = (lx: number, y: number, lz: number, fn: (X: number, Z: number) => void) => { const [X, Z] = o(lx, lz); fn(X, Z); void y; };
  const B = (m: Any, lx: number, y: number, lz: number, w: number, h: number, d: number) => at(lx, y, lz, (X, Z) => k.box(m, X, y, Z, w, h, d, f.yaw)), C = (m: Any, lx: number, y: number, lz: number, r: number, h: number, r2 = r, seg = 20) => at(lx, y, lz, (X, Z) => k.cyl(m, X, y, Z, r, h, r2, seg));
  const { w, d, h } = f;
  switch (f.t) {
    case 'sdesk':   // стойка дежурного: орех с латунными полосами, круглые торцы, мраморная столешница, лампы под зелёным стеклом, звонок, книга гостей
      B('walnut', 0, h / 2, 0, w - d, h - 0.06, d - 0.1); for (const s of [-1, 1]) C('walnut', s * (w - d) / 2, h / 2, 0, d / 2 - 0.05, h - 0.06, d / 2 - 0.05, 28);
      B('marbleDark', 0, h - 0.01, 0, w - d + 0.1, 0.06, d + 0.04); for (const s of [-1, 1]) C('marbleDark', s * (w - d) / 2, h - 0.01, 0, d / 2 + 0.02, 0.06, d / 2 + 0.02, 28);
      for (const y of [0.12, h - 0.15]) B('brass', 0, y, d / 2 - 0.04, w - d, 0.04, 0.02); for (let i = -3; i <= 3; i++) B('brass', i * 0.8, h / 2, d / 2 - 0.045, 0.03, h - 0.4, 0.02);
      for (const s of [-1, 1]) { C('brass', s * 2.2, h + 0.05, -0.1, 0.09, 0.04); C('brass', s * 2.2, h + 0.22, -0.1, 0.012, 0.32); C('emerald', s * 2.2, h + 0.4, -0.1, 0.06, 0.1, 0.16, 16); C('bulb', s * 2.2, h + 0.34, -0.1, 0.12, 0.01); }
      C('brass', 0.9, h + 0.06, 0.15, 0.05, 0.06, 0.08, 14); B('wine', -0.6, h + 0.045, 0.05, 0.5, 0.05, 0.36); B('cloth', -0.6, h + 0.073, 0.05, 0.47, 0.008, 0.33); B('black', 1.6, h + 0.07, -0.15, 0.24, 0.1, 0.18); break;
    case 'scol': {   // колонна: база из тёмного мрамора, латунные кольца, медовый ствол, латунная капитель
      const r = w * 0.38; k.box('marbleDark', f.x, 0.25, f.z, w, 0.5, w); k.cyl('brass', f.x, 0.56, f.z, r + 0.08, 0.12, r + 0.1, 32); k.cyl('marbleWarm', f.x, h / 2, f.z, r, h - 1.3, r * 0.94, 32);
      for (const y of [3.23, 7.2]) k.torus('brass', f.x, y, f.z, r + 0.01, 0.035); k.cyl('brass', f.x, h - 0.55, f.z, r * 1.3, 0.5, r, 32); k.box('brass', f.x, h - 0.2, f.z, w + 0.2, 0.3, w + 0.2); break; }
    case 'sbench':   // банкетка: орех, бархатная подушка и спинка в стёжку, латунные ножки
      B('walnut', 0, 0.22, 0, d > w ? d : w, 0.14, 0.6); B('velour', 0, 0.36, 0.05, (d > w ? d : w) - 0.1, 0.14, 0.55); B('velour', 0, 0.72, -0.28, (d > w ? d : w) - 0.1, 0.62, 0.14); B('walnut', 0, 1.05, -0.28, (d > w ? d : w), 0.06, 0.18);
      for (const s of [-1, 1]) for (const q of [-0.2, 0.2]) C('brass', s * ((d > w ? d : w) / 2 - 0.15), 0.08, q, 0.03, 0.16); break;
    case 'srope': {   // латунные стойки с бархатным канатом
      const L = Math.max(w, d), ax = d > w; for (const s of [-1, 1]) { const px = f.x + (ax ? 0 : s * L / 2), pz = f.z + (ax ? s * L / 2 : 0); k.cyl('brass', px, 0.032, pz, 0.16, 0.04, 0.16, 20); k.cyl('brass', px, 0.48, pz, 0.025, 0.92); k.ball('brass', px, 0.96, pz, 0.05); }
      const p = (u: number): V3 => [f.x + (ax ? 0 : (u - 0.5) * L), 0.9 - Math.sin(u * PI) * 0.22, f.z + (ax ? (u - 0.5) * L : 0)]; k.tube('velour', [0, 0.25, 0.5, 0.75, 1].map(p), 0.03); break; }
    case 'surn': k.cyl('brass', f.x, 0.33, f.z, 0.14, 0.6, 0.1, 20); k.cyl('brass', f.x, 0.66, f.z, 0.2, 0.14, 0.14, 20); k.cyl('cloth', f.x, 0.73, f.z, 0.18, 0.005, 0.18, 20); k.cyl('brass', f.x, 0.032, f.z, 0.18, 0.04, 0.18, 20); break;
    // ——— «Орбита» ———
    case 'otable':   // круглый стол под скатертью до пола: тарелки, бокалы, лампа под абажуром
      k.cyl('cloth', f.x, 0.38, f.z, 0.72, 0.76, 0.76, 32); k.cyl('cloth', f.x, 0.765, f.z, 0.72, 0.012, 0.72, 32);
      for (const s of [-1, 1]) { k.cyl('cloth', f.x, 0.779, f.z + s * 0.42, 0.13, 0.006, 0.13, 20); k.cyl('brass', f.x, 0.773, f.z + s * 0.42, 0.14, 0.003, 0.14, 20); k.cyl('glass', f.x + 0.22, 0.86, f.z + s * 0.32, 0.03, 0.16, 0.03, 10); k.box('chrome', f.x - 0.2, 0.775, f.z + s * 0.42, 0.02, 0.006, 0.18); }
      k.cyl('brass', f.x, 0.8, f.z, 0.06, 0.05); k.cyl('brass', f.x, 0.92, f.z, 0.012, 0.22); k.cyl('shade', f.x, 1.06, f.z, 0.07, 0.11, 0.12, 16); break;
    case 'ochamp': {   // горка шампанского: пять ярусов фужеров на столе со скатертью
      k.cyl('cloth', f.x, 0.4, f.z, 0.7, 0.8, 0.78, 32); k.cyl('brass', f.x, 0.81, f.z, 0.66, 0.02, 0.66, 32);
      for (let t = 0; t < 5; t++) { const R = 0.48 - t * 0.11, n = Math.max(1, Math.round(R * 22)), y = 0.82 + t * 0.15; for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + t, gx = f.x + Math.sin(a) * R, gz = f.z + Math.cos(a) * R; k.cyl('glass', gx, y + 0.04, gz, 0.012, 0.08, 0.012, 6); k.cyl('glass', gx, y + 0.11, gz, 0.025, 0.06, 0.055, 10); k.cyl('shade', gx, y + 0.12, gz, 0.045, 0.01, 0.045, 10); } }
      k.cyl('emerald', f.x + 0.5, 0.95, f.z + 0.42, 0.045, 0.28, 0.045, 12); k.cyl('emerald', f.x + 0.5, 1.13, f.z + 0.42, 0.015, 0.1, 0.04, 10); k.cyl('chrome', f.x - 0.48, 0.9, f.z + 0.46, 0.1, 0.18, 0.12, 16); break; }
    case 'obar':   // стойка бара: ореховые филёнки, мраморная столешница, латунная подножка, подсветка
      B('walnut', 0, h / 2, 0, d, h - 0.06, w - 0.15); B('marbleDark', 0, h, 0, d + 0.1, 0.06, w + 0.1); for (let i = 0; i < 8; i++) B('walnutDark', -d / 2 + 0.5 + i * (d - 1) / 7, h / 2, (w - 0.15) / 2 + 0.01, 0.6, h - 0.4, 0.02);
      B('brass', 0, 0.22, w / 2 + 0.15, d, 0.04, 0.04); B('shade', 0, h - 0.12, (w - 0.15) / 2 + 0.02, d - 0.2, 0.03, 0.02); for (let i = 0; i < 4; i++) B('glass', -d / 2 + 1 + i * 2, h + 0.1, -0.1, 0.07, 0.14, 0.07); break;
    case 'oshelf':   // за баром: зеркало, стеклянные полки с подсветкой, бутылки
      B('walnutDark', 0, h / 2, -w / 2 + 0.05, d, h, 0.08); B('mirror', 0, 1.65, -w / 2 + 0.13, d - 0.6, 1.5, 0.01);
      for (const y of [1.1, 1.55, 2.0]) { B('glass', 0, y, 0.0, d - 0.4, 0.03, w * 0.6); B('shade', 0, y - 0.02, w * 0.3, d - 0.4, 0.012, 0.012); for (let i = 0; i < (d - 0.6) / 0.24; i++) { const bx = -d / 2 + 0.4 + i * 0.24, m: Any = (['emerald', 'glass', 'wine', 'copper', 'cloth'] as Any[])[(i * 7 + Math.round(y * 10)) % 5], bh = 0.2 + ((i * 13) % 5) * 0.03; B(m, bx, y + 0.015 + bh / 2, 0, 0.07, bh, 0.07); } }
      B('walnutDark', 0, h - 0.05, -w / 2 + 0.15, d + 0.1, 0.1, 0.3); break;
    case 'ostage': {   // эстрада: паркетный настил, ореховый борт с латунью и лампочками, задник — бархатный занавес на южной стене
      k.box('parquet', f.x + 0.05, h / 2, f.z - 0.05, w - 0.1, h, d - 0.1);   // от стен на 10 см: там панели и занавес
      k.box('walnutDark', f.x, h / 2 - 0.006, f.z - d / 2 + 0.018, w, h - 0.012, 0.06); k.box('walnutDark', f.x + w / 2 - 0.018, h / 2 - 0.006, f.z, 0.06, h - 0.012, d - 0.03);
      k.box('brass', f.x, h + 0.005, f.z - d / 2 + 0.03, w, 0.02, 0.08); k.box('brass', f.x + w / 2 - 0.03, h + 0.005, f.z, 0.08, 0.02, d);
      for (let i = 0; i < 12; i++) k.ball('bulb', f.x - w / 2 + 0.4 + i * (w - 0.8) / 11, h / 2, f.z - d / 2 - 0.005, 0.045); for (let i = 0; i < 8; i++) k.ball('bulb', f.x + w / 2 + 0.005, h / 2, f.z - d / 2 + 0.4 + i * (d - 0.8) / 7, 0.045);
      const wz = HALLS.orbita.z1 - T / 2; for (let i = 0; i < 18; i++) k.box(i % 2 ? 'velour' : 'velourDark', f.x - w / 2 + 0.25 + i * (w - 0.5) / 17, 2.5, wz - 0.12 - (i % 2) * 0.08, (w - 0.5) / 17 + 0.08, 4.2, 0.1);
      k.box('brass', f.x + 0.01, 4.62, wz - 0.11, w - 0.02, 0.12, 0.2); for (let i = 0; i < 40; i++) k.box('brass', f.x - w / 2 + 0.15 + i * (w - 0.3) / 39, 4.45, wz - 0.24, 0.03, 0.22, 0.02);
      const wx = HALLS.orbita.x0 + T / 2; for (let i = 0; i < 9; i++) k.box(i % 2 ? 'velour' : 'velourDark', wx + 0.12 + (i % 2) * 0.08, 2.5, f.z + d / 2 - 0.4 - i * 0.55, 0.1, 4.2, 0.6);
      // ферма с прожекторами над эстрадой
      k.box('chrome', f.x, 4.5, f.z - 1.6, w - 0.6, 0.06, 0.06); for (let i = 0; i < 4; i++) { const lx = f.x - w / 2 + 1.2 + i * (w - 2.4) / 3; k.cyl('ink', lx, 4.3, f.z - 1.6, 0.11, 0.26, 0.13, 14, [0.6, 0, 0]); k.cyl('bulb', lx, 4.2, f.z - 1.48, 0.1, 0.01, 0.1, 14, [0.6, 0, 0]); } break; }
    case 'odrums': {   // ударная установка джаз-оркестра
      const y = ORBITA_STAGE.h; k.cyl('cloth', f.x, y + 0.36, f.z, 0.3, 0.36, 0.3, 24, [Q, 0, 0]); k.cyl('wine', f.x, y + 0.36, f.z - 0.005, 0.31, 0.33, 0.31, 24, [Q, 0, 0]); k.cyl('brass', f.x, y + 0.36, f.z, 0.315, 0.04, 0.315, 24, [Q, 0, 0]);
      for (const [dx, dz, r, hh] of [[0.5, -0.2, 0.17, 0.62], [-0.45, -0.15, 0.18, 0.6], [0.15, -0.35, 0.13, 0.82]] as const) { k.cyl('wine', f.x + dx, y + hh, f.z + dz, r, 0.16, r, 18); k.cyl('cloth', f.x + dx, y + hh + 0.081, f.z + dz, r - 0.01, 0.005, r - 0.01, 18); k.cyl('chrome', f.x + dx, y + hh / 2, f.z + dz, 0.012, hh); }
      for (const [dx, dz, yy] of [[-0.7, 0.1, 1.05], [0.75, 0.15, 1.15]] as const) { k.cyl('chrome', f.x + dx, y + yy / 2, f.z + dz, 0.012, yy); k.cyl('brass', f.x + dx, y + yy, f.z + dz, 0.24, 0.008, 0.24, 24); }
      k.cyl('walnutDark', f.x, y + 0.24, f.z + 0.55, 0.17, 0.08, 0.17, 16); k.cyl('chrome', f.x, y + 0.11, f.z + 0.55, 0.02, 0.22); break; }
    case 'ospeaker': {   // колонка: ореховый шкаф, сетка из ткани, латунные уголки
      const y = ORBITA_STAGE.h, hh = h - y, axZ = w >= d, side = f.z > HALLS.orbita.z1 - 2 ? -1 : 1; k.box('walnut', f.x, y + hh / 2, f.z, w, hh, d);   // смотрит в зал: на север или на восток
      if (axZ) { k.box('ink', f.x, y + hh / 2, f.z + side * (d / 2 + 0.005), w - 0.1, hh - 0.12, 0.01); for (const yy of [0.4, 0.95]) k.cyl('walnutDark', f.x, y + yy, f.z + side * (d / 2 + 0.012), 0.16, 0.01, 0.16, 20, [Q, 0, 0]); }
      else { k.box('ink', f.x + d / 2 + 0.005, y + hh / 2, f.z, 0.01, hh - 0.12, d - 0.1); for (const yy of [0.4, 0.95]) k.cyl('walnutDark', f.x + d / 2 + 0.012, y + yy, f.z, 0.16, 0.01, 0.16, 20, [0, 0, Q]); }
      k.box('brass', f.x, y + hh + 0.012, f.z, w + 0.02, 0.024, d + 0.02); break; }
    case 'omic': { const y = ORBITA_STAGE.h; k.cyl('chrome', f.x, y + 0.015, f.z, 0.14, 0.03, 0.14, 20); k.cyl('chrome', f.x, y + 0.78, f.z, 0.012, 1.5); k.cyl('chrome', f.x, y + 1.58, f.z + 0.06, 0.01, 0.16, 0.01, 8, [0.6, 0, 0]); k.ball('chrome', f.x, y + 1.66, f.z + 0.12, 0.045); break; }
    case 'obooth':   // диван-кабинка: высокая бархатная спинка в стёжку, ореховый цоколь
      B('walnutDark', 0, 0.12, 0.05, w, 0.24, d - 0.1); B('velour', 0, 0.36, 0.08, w - 0.1, 0.2, d - 0.2); B('velour', 0, 0.85, -d / 2 + 0.12, w, 1.1, 0.24); B('brass', 0, 1.42, -d / 2 + 0.12, w + 0.04, 0.04, 0.28);
      for (let i = 0; i < 6; i++) for (const yy of [0.7, 1.05]) B('velourDark', -w / 2 + 0.4 + i * (w - 0.8) / 5, yy, -d / 2 + 0.25, 0.05, 0.05, 0.02); break;
    case 'ococktail': k.cyl('shade', f.x, 0.36, f.z, 0.05, 0.06, 0.07, 12); k.cyl('glass', f.x + 0.15, 0.36, f.z + 0.1, 0.03, 0.12, 0.03, 10); break;
    case 'opodium':   // конторка метрдотеля: книга брони и лампа
      B('walnut', 0, h / 2, 0, w, h, d); B('marbleDark', 0, h + 0.02, 0, w + 0.06, 0.04, d + 0.06); B('wine', 0.05, h + 0.06, 0, 0.36, 0.04, 0.26); B('cloth', 0.05, h + 0.083, 0, 0.33, 0.006, 0.23); C('brass', -0.22, h + 0.18, -0.12, 0.012, 0.32); C('shade', -0.22, h + 0.36, -0.12, 0.05, 0.08, 0.09, 14); break;
    // ——— квартира 58 ———
    case 'aside': if (f.z < -5) { k.box('ink', f.x, 0.59, f.z, 0.14, 0.05, 0.09); k.cyl('chrome', f.x + 0.03, 0.62, f.z, 0.015, 0.015, 0.015, 8, [Q, 0, 0]); k.cyl('glass', f.x - 0.15, 0.62, f.z + 0.08, 0.03, 0.12, 0.03, 10); } else { k.cyl('brass', f.x, 0.58, f.z, 0.05, 0.05); k.cyl('cloth', f.x, 0.67, f.z, 0.02, 0.14, 0.02, 10); } break;
    case 'abed':   // матрас, плед, подушка — на рамку из модели
      k.box('cloth', f.x - 0.05, 0.57, f.z, 1.9, 0.16, 0.86); k.box('wine', f.x - 0.25, 0.66, f.z, 1.5, 0.04, 0.9); k.box('cloth', f.x + 0.72, 0.7, f.z, 0.34, 0.12, 0.62); break;
    case 'acoffee': k.cyl('cloth', f.x, 0.395, f.z, 0.32, 0.004, 0.32, 24); break;
  }
}
function vestibuleRoom(k: Lux) { vestibule(k); for (const f of HALL_FURN.spire) deskAndCo(k, f); }
/** Модели мебели и посуды из Poly Haven, по точкам мебели залов */
const spireProps = () => { const f = HALL_FURN.spire, desk = f.find(q => q.t === 'sdesk')!; return { vase: [[desk.x - 2.7, desk.z + 0.1, 0, 2.2, 1.18], [desk.x + 2.7, desk.z + 0.1, 0, 2.2, 1.18]] as P[], plant: f.filter(q => q.t === 'sbench').map(q => [q.x - Math.sign(q.x - HALLS.spire.cx) * 0.1, q.z + 2.6, 0, 1.1] as P) }; };
export function SpireVestibule() {
  const p = useMemo(spireProps, []), H = HALLS.spire, dz = H.z1 - T / 2, mz = H.z0 + T / 2;
  return <>
    <Built make={vestibuleRoom} /><Static make={vestibuleVault} top={H.h} /><SpireLift hall="spire" />
    <Inst name="ceramic_vase_01" list={p.vase} /><Inst name="potted_plant_02" list={p.plant} />
    <Painting pos={[H.cx, 7.6, dz - 0.15]} rot={PI} w={2.5} h={2.5} draw={clockFace} />
    <Glow text="МЫ ЖДЁМ ВАС С 2077 ГОДА" pos={[H.cx, 12.5, mz + 0.22]} w={7} color={PAL.vaultYellow} />
    <Plaque lines={['ЭТАЖИ ШПИЛЯ', '1 · ВЕСТИБЮЛЬ', '40 · РЕСТОРАН «ОРБИТА»', '45 · МАШИННЫЙ ЗАЛ', 'ВХОД ПО КЛЮЧУ', '58 · —']} pos={[H.cx - 8.4, 1.9, mz + 0.07]} w={1.2} h={1.5} />
    <Plaque lines={['ГОСТЯМ ВЫСТАВКИ', 'В СПЕЦОВКЕ И С ГРУЗОМ —', 'СЛУЖЕБНЫЙ ХОД', 'ЧЕРЕЗ ДВОР']} pos={[H.cx + 3.6, 1.7, dz - 0.2]} rot={PI} w={1.1} h={0.8} />
    <Plaque lines={['ДЕЖУРНЫЙ ДИРЕКЦИИ']} pos={[H.cx, 0.72, -10.6 + 0.56]} w={1.4} h={0.26} />
  </>;
}

// ——— «Орбита» ———
/** Вид из окна 40-го этажа: внизу Выставка с проспектом и колесом, слева за стеной Сто первый, дальше пустошь и горы.
 *  Холст 4096 точек на 34 м стекла: на 512 огни расплывались в квадраты. Днём и ночью — разные картины */
const nightView = (g: CanvasRenderingContext2D, W: number, H: number) => cityView(g, W, H, true);   // квартира 58: там вечно ночь накануне открытия
const dark = (t: number) => isBetween(t, '19:30', '05:30');
function cityView(g: CanvasRenderingContext2D, W: number, H: number, night: boolean) {
  let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296), hz = H * 0.5;
  const dim = (c: string, k: number) => night ? mixc(c, mixc(PAL.navy, BLACK, 0.7), k) : c;
  const sky = g.createLinearGradient(0, 0, 0, hz);
  if (night) { sky.addColorStop(0, mixc(PAL.navy, BLACK, 0.75)); sky.addColorStop(1, mixc(PAL.navy, BLACK, 0.25)); } else { sky.addColorStop(0, mixc(PAL.teal, PAL.cream, 0.35)); sky.addColorStop(1, mixc(PAL.cream, PAL.sand, 0.2)); }
  g.fillStyle = sky; g.fillRect(0, 0, W, hz + 2);
  if (night) {
    for (let i = 0; i < 1100; i++) { g.globalAlpha = 0.25 + r() * 0.65; g.fillStyle = PAL.lampSoft; g.beginPath(); g.arc(r() * W, r() * hz * 0.92, 0.5 + r() * r() * 1.3, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = PAL.lampMoon; g.shadowColor = PAL.lampMoon; g.shadowBlur = 40; g.beginPath(); g.arc(W * 0.8, H * 0.15, H * 0.045, 0, 7); g.fill(); g.shadowBlur = 0;
  } else for (let i = 0; i < 26; i++) {   // перистые облака полосами
    const x = r() * W, y = H * (0.06 + r() * 0.3), w = W * (0.05 + r() * 0.1), c = g.createRadialGradient(0, 0, 0, 0, 0, w); c.addColorStop(0, 'rgba(255,250,238,0.4)'); c.addColorStop(1, 'rgba(255,250,238,0)');
    g.save(); g.translate(x, y); g.scale(1, 0.05 + r() * 0.05); g.fillStyle = c; g.fillRect(-w, -w, w * 2, w * 2); g.restore();
  }
  // горы в три слоя: дальние растворяются в небе
  for (let k = 0; k < 3; k++) {
    const base = hz - H * (0.03 - k * 0.02), amp = H * (0.12 - k * 0.028), p = k * 5.3, air = night ? mixc(PAL.navy, BLACK, 0.35 + k * 0.13) : mixc(PAL.rust, PAL.cream, 0.68 - k * 0.17);
    g.fillStyle = air; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) { const u = x / W * 40; g.lineTo(x, base - amp * Math.max(0.05, 0.45 + 0.3 * Math.sin(u * 0.5 + p) + 0.17 * Math.sin(u * 1.37 + p * 2) + 0.07 * Math.sin(u * 4.1 + p) + 0.025 * Math.sin(u * 11 + p))); } g.lineTo(W, H); g.fill();
  }
  const land = g.createLinearGradient(0, hz, 0, H); land.addColorStop(0, dim(mixc(PAL.sand, PAL.cream, 0.35), 0.86)); land.addColorStop(1, dim(PAL.sandDark, 0.84)); g.fillStyle = land; g.fillRect(0, hz, W, H - hz);
  g.fillStyle = dim(PAL.grass, 0.88); for (let i = 0; i < 900; i++) { const t = r(), y = hz + t * t * H * 0.5; g.globalAlpha = 0.35; g.fillRect(r() * W, y, 2 + t * 9, 1 + t * 2); } g.globalAlpha = 1;
  /** Дом: фасад, теневой торец, крыша, окна в ряд; k — насколько близко */
  const house = (x: number, y: number, w: number, h: number, c: string, k: number) => {
    g.fillStyle = dim(c, 0.8); g.fillRect(x, y - h, w, h); g.fillStyle = dim(mixc(c, PAL.rustDark, 0.45), 0.85); g.fillRect(x + w, y - h, w * 0.28, h); g.fillStyle = dim(mixc(c, PAL.cream, 0.35), 0.75); g.fillRect(x - 1, y - h - 2 * k, w * 1.28 + 2, 2 * k);
    const px = 5 * k, py = 7 * k; for (let yy = y - h + 3 * k; yy < y - py * 0.7; yy += py) for (let xx = x + 2 * k; xx < x + w - 2 * k; xx += px) {
      const lit = night && r() < 0.42; g.fillStyle = lit ? r() < 0.8 ? PAL.lampWarm : PAL.lampCold : dim(mixc(PAL.navy, PAL.rustDark, 0.35), 0.75); g.globalAlpha = lit ? 0.6 + r() * 0.4 : 0.8; g.fillRect(xx, yy, 2.4 * k, 3.4 * k); } g.globalAlpha = 1;
  };
  // стена Выставки и город за ней: ряды домов от дальних к ближним
  g.fillStyle = dim(PAL.concrete, 0.78); g.fillRect(W * 0.27, hz + H * 0.035, W * 0.73, H * 0.02);
  const cols = [PAL.cream, PAL.concrete, PAL.coral, PAL.teal, PAL.mustard, PAL.cream].map(c => mixc(c, PAL.sand, 0.38));
  for (let q = 0; q < 6; q++) {
    const k = 0.7 + q * 0.42, y = hz + H * (0.075 + q * q * 0.0135 + q * 0.012);
    for (let x = W * (0.285 - q * 0.004) + r() * 20 * k; x < W; x += (16 + r() * 26) * k) { const w = (12 + r() * 16) * k; if (Math.abs(x + w / 2 - W * 0.56) > (14 + q * 3.5) * k) house(x, y, w, (8 + r() * 17) * k, cols[Math.floor(r() * 6)], k); x += w; }
  }
  // проспект к Арке: полотно сходится к горизонту, фонари парами
  g.fillStyle = dim(PAL.concreteDark, 0.8); g.beginPath(); g.moveTo(W * 0.558, hz + H * 0.06); g.lineTo(W * 0.562, hz + H * 0.06); g.lineTo(W * 0.578, H); g.lineTo(W * 0.542, H); g.fill();
  g.fillStyle = dim(PAL.cream, 0.7); for (let i = 0; i < 16; i++) { const t = (i / 16) ** 2, y = hz + H * 0.065 + t * H * 0.43, k = 1 + t * 3; g.fillRect(W * 0.56 - k * 0.4, y, k * 0.8, 1 + t * 9); }
  for (let i = 0; i < 22; i++) { const t = (i / 21) ** 2, y = hz + H * 0.065 + t * H * 0.43; for (const e of [-1, 1]) { const x = W * 0.56 + e * W * (0.003 + t * 0.0175), R = 1 + t * 3.2; g.fillStyle = dim(PAL.steel, 0.6); g.fillRect(x - R * 0.2, y - R * 6, Math.max(1, R * 0.4), R * 6); if (night) { const l = g.createRadialGradient(x, y - R * 6, 0, x, y - R * 6, R * 6); l.addColorStop(0, 'rgba(255,217,160,0.95)'); l.addColorStop(0.2, 'rgba(255,207,138,0.4)'); l.addColorStop(1, 'rgba(255,190,112,0)'); g.fillStyle = l; g.fillRect(x - R * 6, y - R * 12, R * 12, R * 12); } } }
  // ракета «Космоса» и колесо обозрения
  const rx = W * 0.44, ry = H * 0.8, rh = H * 0.36; g.fillStyle = dim(PAL.cream, 0.45); g.beginPath(); g.moveTo(rx, ry - rh); g.quadraticCurveTo(rx + rh * 0.1, ry - rh * 0.7, rx + rh * 0.075, ry); g.lineTo(rx - rh * 0.075, ry); g.quadraticCurveTo(rx - rh * 0.1, ry - rh * 0.7, rx, ry - rh); g.fill();
  g.fillStyle = dim(PAL.coral, 0.4); for (const e of [-1, 1]) { g.beginPath(); g.moveTo(rx + e * rh * 0.075, ry - rh * 0.3); g.lineTo(rx + e * rh * 0.17, ry + 3); g.lineTo(rx + e * rh * 0.07, ry); g.fill(); } g.fillRect(rx - rh * 0.085, ry - rh * 0.62, rh * 0.17, rh * 0.05);
  const wx = W * 0.7, wy = H * 0.7, wr = H * 0.15; g.lineCap = 'round'; g.strokeStyle = dim(PAL.steel, 0.5); g.lineWidth = 3; g.beginPath(); g.moveTo(wx - wr * 0.5, wy + wr * 1.25); g.lineTo(wx, wy); g.lineTo(wx + wr * 0.5, wy + wr * 1.25); g.stroke();
  g.strokeStyle = night ? PAL.neonRed : PAL.coral; g.lineWidth = 2.5; for (const q of [1, 0.9]) { g.beginPath(); g.arc(wx, wy, wr * q, 0, 7); g.stroke(); } g.lineWidth = 1;
  for (let k = 0; k < 18; k++) { const a = k / 18 * PI * 2, cx = wx + Math.cos(a) * wr, cy = wy + Math.sin(a) * wr; g.beginPath(); g.moveTo(wx, wy); g.lineTo(cx, cy); g.stroke(); g.fillStyle = night ? PAL.lampBulb : k % 2 ? PAL.mustard : PAL.teal; g.beginPath(); g.arc(cx, cy + 4, 4.5, 0, 7); g.fill(); }
  // Сто первый за стеной: низкие крыши вразброс, ночью жаровни
  for (let q = 0; q < 4; q++) for (let i = 0; i < 26; i++) { const k = 0.7 + q * 0.5, x = r() * W * (0.25 - q * 0.004), y = hz + H * (0.11 + q * 0.1 + r() * 0.05), w = (9 + r() * 12) * k, h = (4 + r() * 4) * k, c = [PAL.rust, PAL.wood, PAL.concreteDark, PAL.steel][Math.floor(r() * 4)]; g.fillStyle = dim(c, 0.84); g.fillRect(x, y - h, w, h); g.fillStyle = dim(mixc(c, PAL.sand, 0.35), 0.8); g.beginPath(); g.moveTo(x - 2, y - h); g.lineTo(x + w * 0.2, y - h - 3 * k); g.lineTo(x + w * 1.15, y - h - 3 * k); g.lineTo(x + w + 2, y - h); g.fill();
    if (night && r() < 0.3) { const R = 7 * k, l = g.createRadialGradient(x, y, 0, x, y, R * 2); l.addColorStop(0, 'rgba(255,190,100,0.95)'); l.addColorStop(0.25, 'rgba(255,140,60,0.45)'); l.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = l; g.fillRect(x - R * 2, y - R * 2, R * 4, R * 4); } }
  if (!night) { const haze = g.createLinearGradient(0, hz - H * 0.08, 0, hz + H * 0.2); haze.addColorStop(0, 'rgba(217,204,174,0)'); haze.addColorStop(0.4, 'rgba(217,204,174,0.45)'); haze.addColorStop(1, 'rgba(217,204,174,0)'); g.fillStyle = haze; g.fillRect(0, hz - H * 0.08, W, H * 0.28); }
}
/** Панорамное стекло «Орбиты»: картина по часу, вид чуть сдвигается за идущим — город не наклеен на стену */
function CityWindow({ pos, w, h }: { pos: V3; w: number; h: number }) {
  const [night, setNight] = useState(() => dark(net.worldTimeNow()));
  const map = useMemo(() => { const t = pic(4096, Math.round(4096 * h / w), g => cityView(g, 4096, g.canvas.height, night)); return t; }, [night, w, h]);
  // запас картины по краям — в развёртке плоскости (0,03…0,97), сдвиг вида — смещением: повтор меньше единицы проверка мира читает как растянутую плитку
  const geo = useMemo(() => { const q = new THREE.PlaneGeometry(w, h), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 0.03 + uv.getX(i) * 0.94); return q; }, [w, h]);
  useEffect(() => () => map.dispose(), [map]);
  useFrame(() => { const d = dark(net.worldTimeNow()); if (d !== night) setNight(d); map.offset.x = Math.max(-0.03, Math.min(0.03, (net.me.x - pos[0]) * 0.0017)); });
  return <mesh position={pos} raycast={noRay} geometry={geo}><meshBasicMaterial map={map} toneMapped={false} /></mesh>;
}
function orbitaRoom(k: Lux) {
  const H = HALLS.orbita, X = (x: number) => H.cx + x;
  shell(k, 'orbita', [{ side: 'n', a: -17, b: 17 }, { side: 's', a: -1.3, b: 1.3 }]);
  const nz = H.z0 + T / 2; k.box('walnut', X(0), 0.4, nz + 0.115, 35.4, 0.8, 0.2); k.box('marbleDark', X(0), 0.82, nz + 0.25, 35.5, 0.05, 0.5);
  for (let i = 0; i <= 8; i++) k.box('brass', X(-17 + i * 4.25), 2.6, nz + 0.46, 0.12, 3.7, 0.08); k.box('brass', X(0), 4.45, nz + 0.46, 34.2, 0.12, 0.1); k.box('brass', X(0), 0.8, nz + 0.46, 34.2, 0.06, 0.1);
  // ковёр под столами у окна, танцевальный круг перед эстрадой
  k.box('velourDark', X(0), 0.0065, -6.6, 32, 0.012, 11.4); for (const z of [-12.3, -0.9]) k.box('brass', X(0), 0.012, z, 32, 0.008, 0.06); for (const s of [-1, 1]) k.box('brass', X(s * 16), 0.012, -6.6, 0.06, 0.008, 11.4);
  k.box('velour', X(0), 0.0085, 6.2, 3, 0.016, 10.6); for (const s of [-1, 1]) k.box('brass', X(s * 1.52), 0.014, 6.2, 0.05, 0.01, 10.6);
  const dx = X(-10.5), dz = 4.8; k.cyl('marbleDark', dx, 0.0055, dz, 2.4, 0.01, 2.4, 48); k.cyl('floorMarble', dx, 0.008, dz, 2.1, 0.01, 2.1, 48); k.torus('brass', dx, 0.014, dz, 2.4, 0.03); for (let i = 0; i < 24; i++) { const a = i * PI / 12, L = i % 2 ? 1.5 : 1.95, c = (0.68 + L) / 2; k.box(i % 2 ? 'marbleWine' : 'marbleDark', dx + Math.sin(a) * c, i % 2 ? 0.01575 : 0.0145, dz + Math.cos(a) * c, 0.14, i % 2 ? 0.0175 : 0.006, L - 0.68, a); } k.cyl('brass', dx, 0.022, dz, 0.62, 0.02, 0.62, 32);
  // бра на западной стене
  for (const z of [-10, -3.5, 1.5, 7.2]) { const x = X(-18 + T / 2 + 0.1); k.box('brass', x, 2.2, z, 0.04, 0.3, 0.12); k.cyl('shade', x + 0.14, 2.45, z, 0.08, 0.2, 0.12, 14); }
  for (const f of HALL_FURN.orbita) deskAndCo(k, f);
}
function orbitaVault(b: Build) {
  const H = HALLS.orbita, x = H.cx;
  for (const cx of [-12, 0, 12]) { b.cyl('gold', x + cx, 4.85, -6.5, 0.03, 0.3); b.torus('gold', x + cx, 4.6, -6.5, 1.1, 0.04, [Q, 0, 0]); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; b.sphere('lamp', x + cx + Math.sin(a) * 1.1, 4.5, -6.5 + Math.cos(a) * 1.1, 0.06); } }
  for (let k = 0; k < 90; k++) { const s = Math.sin(k * 91.7) * 43758.5, r1 = s - Math.floor(s), s2 = Math.sin(k * 47.3) * 12345.6, r2 = s2 - Math.floor(s2); b.sphere('lamp', x - 17 + r1 * 34, H.h - 0.02, -13.5 + r2 * 27, 0.025); }
  piano(new Local(b, x + ORBITA_PIANO[0], ORBITA_STAGE.h, ORBITA_PIANO[1], 0));
}
const orbitaProps = () => { const chairs = HALL_FURN.orbita.filter(f => f.t === 'ochair').map(f => [f.x, f.z, f.yaw, 1] as P), cocktail = HALL_FURN.orbita.filter(f => f.t === 'ococktail').map(f => [f.x, f.z, 0, 0.6] as P), lounge = HALL_FURN.orbita.filter(f => f.t === 'olounge').map(f => [f.x, f.z, f.yaw, 1] as P); return { chairs, cocktail, lounge }; };
const paint1 = (g: CanvasRenderingContext2D, W: number, H: number) => { const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, mixc(PAL.navy, BLACK, 0.5)); s.addColorStop(1, PAL.teal); g.fillStyle = s; g.fillRect(0, 0, W, H); g.fillStyle = PAL.cream; g.beginPath(); g.moveTo(W * 0.5, H * 0.08); g.lineTo(W * 0.56, H * 0.9); g.lineTo(W * 0.44, H * 0.9); g.fill(); g.fillStyle = PAL.mustard; g.fillRect(W * 0.3, H * 0.88, W * 0.4, H * 0.06); g.strokeStyle = PAL.vaultYellow; g.lineWidth = 3; for (let i = 0; i < 9; i++) { const a = -PI + i / 8 * PI; g.beginPath(); g.moveTo(W * 0.5, H * 0.08); g.lineTo(W * 0.5 + Math.cos(a) * W * 0.4, H * 0.08 + Math.sin(a) * W * 0.1 + W * 0.1); g.stroke(); } g.strokeStyle = PAL.mustard; g.lineWidth = 18; g.strokeRect(0, 0, W, H); };
const paint2 = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = mixc(PAL.navy, BLACK, 0.6); g.fillRect(0, 0, W, H); g.fillStyle = PAL.coral; g.beginPath(); g.arc(W * 0.35, H * 0.55, W * 0.22, 0, 7); g.fill(); g.strokeStyle = PAL.cream; g.lineWidth = 4; g.beginPath(); g.ellipse(W * 0.35, H * 0.55, W * 0.34, W * 0.08, -0.3, 0, 7); g.stroke(); g.fillStyle = PAL.cream; g.beginPath(); g.arc(W * 0.78, H * 0.25, 10, 0, 7); g.fill(); g.fillRect(W * 0.76, H * 0.25, 4, 40); g.strokeStyle = PAL.mustard; g.lineWidth = 18; g.strokeRect(0, 0, W, H); };
const paint3 = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = PAL.cream; g.fillRect(0, 0, W, H); g.fillStyle = PAL.lawn; g.fillRect(0, H * 0.62, W, H * 0.38); g.fillStyle = PAL.teal; for (let i = 0; i < 5; i++) g.fillRect(W * (0.08 + i * 0.18), H * (0.38 + (i % 2) * 0.06), W * 0.12, H * 0.3); g.fillStyle = PAL.coral; g.fillRect(W * 0.1, H * 0.85, W * 0.8, H * 0.04); g.strokeStyle = PAL.mustard; g.lineWidth = 18; g.strokeRect(0, 0, W, H); };
export function OrbitaHall() {
  const H = HALLS.orbita, p = useMemo(orbitaProps, []), nz = H.z0 + T / 2;
  return <>
    <Built make={orbitaRoom} /><Static make={orbitaVault} top={H.h} /><SpireLift hall="orbita" />
    <Inst name="dining_chair_02" list={p.chairs} /><Inst name="coffee_table_round_01" list={p.cocktail} /><Inst name="mid_century_lounge_chair" list={p.lounge} />
    <CityWindow pos={[H.cx, 2.62, nz + 0.33]} w={34} h={3.64} />
    <Glow text="ОРБИТА" pos={[H.cx, 4.35, H.z1 - T / 2 - 0.05]} rot={PI} w={3.2} color={PAL.amber} k={1.6} />
    <Glow text="ДЖАЗ-ОРКЕСТР «ПЕРИГЕЙ»" pos={[H.cx + ORBITA_STAGE.x, 3.9, H.z1 - T / 2 - 0.3]} rot={PI} w={3.6} color={PAL.lampStage} k={1.2} />
    <Plaque lines={['40-й ЭТАЖ', 'ВИД НА ДОЛИНУ', 'ГОСТЕЙ ПРОСЯТ', 'НЕ СМОТРЕТЬ ВНИЗ', 'ПОСЛЕ ДЕСЕРТА']} pos={[H.cx + 17.7, 1.9, 11.4]} rot={-Q} w={0.9} h={1.1} />
    {([[-6.6, 1.1, paint1], [-1, 1.4, paint2], [4.6, 1.1, paint3]] as const).map(([z, w, d]) => <Painting key={z} pos={[H.x0 + T / 2 + 0.03, 2.6, z]} rot={Q} w={w * 1.3} h={w * 1.6} draw={d} />)}
  </>;
}

// ——— квартира 58 ———
function aptRoom(k: Lux) {
  const H = HALLS.apt58, X = (x: number) => H.cx + x, nz = H.z0 + T / 2;
  shell(k, 'apt58', [{ side: 'n', a: -4.2, b: 0.2, y0: 0.85 }, { side: 's', a: -0.8, b: 0.8 }]);
  // окно на север: подоконник, рама, тяжёлые шторы; дверь на лестницу; старый ковёр
  k.box('walnutDark', X(-2), 0.43, nz + 0.025, 4.4, 0.86, 0.05); k.box('walnut', X(-2), 0.86, nz + 0.18, 4.4, 0.06, 0.36); for (const s of [-1, 0, 1]) k.box('walnut', X(-2 + s * 2), 1.7, nz + 0.06, 0.08, 1.7, 0.08); k.box('walnut', X(-2), 2.56, nz + 0.06, 4.2, 0.08, 0.08); k.box('walnut', X(-2), 1.7, nz + 0.06, 4.1, 0.05, 0.05);
  for (const s of [-1, 1]) k.box('velourDark', X(-2 + s * 2.35), 1.55, nz + 0.16, 0.6, 2.9, 0.08); k.box('walnutDark', X(-2), 3.0, nz + 0.14, 5.4, 0.06, 0.06);
  const sz = H.z1 - T / 2; k.box('walnutDark', X(0), 1.05, sz - 0.04, 1.2, 2.1, 0.06); k.box('walnut', X(0), 2.15, sz - 0.06, 1.4, 0.1, 0.1); for (const s of [-1, 1]) k.box('walnut', X(s * 0.65), 1.05, sz - 0.06, 0.1, 2.1, 0.1); k.box('brass', X(0.42), 1.0, sz - 0.1, 0.04, 0.16, 0.04);
  k.box('velourDark', X(-1), 0.004, -1.5, 6, 0.006, 4); k.box('wine', X(-1), 0.011, -1.5, 5.6, 0.006, 3.6);
  // спальня за перегородкой, фотографии на ней, стопки книг, вешалка у двери
  for (const f of HALL_FURN.apt58) if (f.t === 'apwall') {
    k.box('stuccoRose', f.x, f.h / 2, f.z, f.w, f.h, f.d); k.box('walnut', f.x, 1.55, f.z - f.d / 2 - 0.02, f.w + 0.08, 3.1, 0.06);
    for (const s of [-1, 1]) { k.box('walnutDark', f.x + s * (f.w / 2 + 0.02), 0.45, f.z, 0.04, 0.9, f.d - 0.02); k.box('walnut', f.x + s * (f.w / 2 + 0.03), 0.93, f.z, 0.06, 0.07, f.d - 0.02); }
  } else if (f.t === 'acoats') {
    k.box('walnutDark', f.x, 1.7, f.z + 0.24, f.w, 0.16, 0.24); for (let i = 0; i < 4; i++) k.box('brass', f.x - 0.45 + i * 0.3, 1.66, f.z + 0.05, 0.03, 0.06, 0.1); k.box('velourDark', f.x - 0.45, 1.13, f.z + 0.02, 0.36, 0.98, 0.12); k.box('wine', f.x + 0.15, 1.26, f.z + 0.02, 0.3, 0.72, 0.1);
    k.box('walnut', f.x, 0.4, f.z - 0.02, f.w, 0.05, 0.3); for (const s of [-1, 1]) k.box('walnut', f.x + s * (f.w / 2 - 0.05), 0.2, f.z - 0.02, 0.05, 0.38, 0.28); for (const s of [-1, 1]) k.box('black', f.x - 0.3 + s * 0.07, 0.05, f.z - 0.02, 0.1, 0.1, 0.27);
  }
  ([[6.4, -1.5, 5], [6.95, -0.45, 7], [4.35, -6.9, 4], [-6.6, 3.1, 3]] as const).forEach(([x, z, n], q) => { for (let i = 0; i < n; i++) k.box((['wine', 'emerald', 'walnut', 'cloth', 'velourDark'] as Any[])[(i * 3 + q) % 5], X(x) + ((i * 7 + q) % 3 - 1) * 0.02, 0.03 + i * 0.05, z, 0.3, 0.045, 0.22, ((i * 5 + q) % 4 - 1.5) * 0.12); });
  for (const f of HALL_FURN.apt58) deskAndCo(k, f);
}
/** Напольные часы: стрелки остановлены на 9:47 (у модели они отдельными узлами) */
function StoppedClock({ f }: { f: HallFurn }) {
  const [g, setG] = useState<THREE.Object3D | null>(null);
  useEffect(() => { let off = false; loadGLTF('props/vintage_grandfather_clock_01.glb').then(gl => { if (off) return; const o = gl.scene.clone(true); o.traverse(n => { if (n.name.endsWith('HourHand')) n.rotation.z = 0.335; if (n.name.endsWith('MinuteHand')) n.rotation.z = -1.035; if ((n as THREE.Mesh).isMesh) n.castShadow = true; }); setG(o); }).catch(() => {}); return () => { off = true; }; }, []);
  return g ? <primitive object={g} position={[f.x, 0, f.z]} rotation-y={f.yaw} /> : null;
}
const aptProps = () => {
  const f = HALL_FURN.apt58, one = (t: string) => f.filter(q => q.t === t), desk = f.find(q => q.t === 'writing')!, cof = one('acoffee')[0];
  return { bed: one('abed').map(q => [q.x, q.z, q.yaw, 1] as P), side: one('aside').map(q => [q.x, q.z, q.yaw, 1] as P), shelf: one('ashelf').map(q => [q.x, q.z, q.yaw, 1] as P),
    coffee: [[cof.x, cof.z, 0, 0.8]] as P[], vase: [[cof.x + 0.1, cof.z - 0.05, 0, 1, 0.4]] as P[], chairs: one('ochair').map(q => [q.x, q.z, q.yaw, 1] as P), frame: [[desk.x - 0.55, desk.z - 0.15, -Q + 0.4, 1, desk.h]] as P[] };
};
export function Apt58() {
  const H = HALLS.apt58, p = useMemo(aptProps, []), clock = HALL_FURN.apt58.find(f => f.t === 'aclock')!, nz = H.z0 + T / 2;
  return <>
    <Built make={aptRoom} /><StoppedClock f={clock} />
    <Inst name="old_bed_frame" list={p.bed} /><Inst name="side_table_01" list={p.side} /><Inst name="wooden_bookshelf_worn" list={p.shelf} /><Inst name="coffee_table_round_01" list={p.coffee} /><Inst name="ceramic_vase_01" list={p.vase} /><Inst name="standing_picture_frame_01" list={p.frame} />
    <Inst name="dining_chair_02" list={p.chairs} />
    {[paint3, paint1, paint2].map((d, i) => <Painting key={i} pos={[H.cx + 3.8 - 0.12, 1.75 + (i % 2) * 0.12, 3.4 + i * 0.95]} rot={-Q} w={0.6} h={0.75} px={256} draw={d} />)}
    <Painting pos={[H.cx - 2, 1.7, nz + 0.04]} w={4} h={1.6} px={1400} draw={nightView} />
  </>;
}
// ——— Дом № 7 (Квартал Будущего): только стены, пол и дверь; мебель и стекло в сад — ZavtraHalls.tsx ———
function house7Room(k: Lux) {
  const H = HALLS.house7, X = (x: number) => H.cx + x, sz = H.z1 - T / 2;
  shell(k, 'house7', [{ side: 's', a: -3.3, b: 11.3 }]);
  // торшеры и ковёр: островок у телевизора
  k.box('velour', X(4), 0.012, -6.2, 5.2, 0.024, 3.2); k.box('brass', X(4), 0.008, -6.2, 5.36, 0.016, 3.36);
  k.box('walnutDark', X(0), 1.1, sz - 0.03, 1.3, 2.2, 0.05); k.box('brass', X(0), 2.25, sz - 0.05, 1.5, 0.08, 0.08); for (const s of [-1, 1]) k.box('brass', X(s * 0.7), 1.12, sz - 0.05, 0.08, 2.24, 0.08); k.box('brass', X(0.45), 1.0, sz - 0.08, 0.03, 0.2, 0.03);
}
export function House7() { return <Built make={house7Room} />; }
/** Что дорисовать в зале Шпиля; зовёт ZavtraHalls.tsx (EXTRA) */
export function SpireRoom({ id }: { id: HallId }) {
  return id === 'spire' ? <SpireVestibule /> : id === 'orbita' ? <OrbitaHall /> : id === 'apt58' ? <Apt58 /> : id === 'sun' ? <SpireLift hall="sun" /> : id === 'house7' ? <House7 /> : null;
}
