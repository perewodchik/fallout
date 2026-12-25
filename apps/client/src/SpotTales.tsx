// Вид историй малых мест: вещи, которые ищут и чинят, и то, что меняется в мире после дела.
// Дела, места и столкновения — packages/shared/src/legends/spotTales.ts, сервер — apps/server/src/legends/SpotTales.ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { thin } from './style/thin';
import { BUS_STOPS, DUG_SAFE, GRAVES, HARBOR_LAMPS, LAUNCH, NAMELESS, POOL_POLES, SCOPE, TALES, TRAIN, ZEP_BELL, floorAt } from '@db/shared';
import { net } from './net';
import { Build, Static, type Mat } from './Vault';
import { Inst, Sign } from './Surface';
import { on } from './Points';
import { HelperBot, type HelperLook } from './Figures';
import { Near, screenShape } from './Spots';
import { biplane } from './planeModel';
import { chime } from './sfx';
import { SKY } from './Sky';
import { PAL } from './style/palette';
import { basicMat, stdMat } from './style/materials';

const H = Math.PI / 2, noRay = () => {};
type Draw = (b: Build) => void;
const F = (k: string) => !!net.quest.flags[k];
/** Перерисовать, когда меняются флаги историй */
function useTales() {
  const key = useRef(''), [, up] = useState(0);
  useFrame(() => { const k = Object.entries(net.quest.flags).filter(([n, v]) => v && n.startsWith('pl_')).map(([n]) => n).join(); if (k !== key.current) { key.current = k; up(n => n + 1); } });
}
/** Лампа места: светит только ночью (day — и днём, вполсилы) */
function Glow({ at, color = PAL.lampBulb, power = 9, far = 12, day = 0, flicker = 0 }: { at: [number, number, number]; color?: string; power?: number; far?: number; day?: number; flicker?: number }) {
  const l = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => { l.current.intensity = power * (day + (1 - day) * SKY.night) * (1 - flicker * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 11 + at[0]) * Math.sin(clock.elapsedTime * 7.3))); });
  return <pointLight ref={l} position={at} color={color} intensity={0} distance={far} decay={1.6} />;
}
const book = (b: Build, x: number, y: number, z: number, yaw: number, m: Mat) => { const c = Math.cos(yaw), s = Math.sin(yaw); b.box(m, x, y + 0.02, z, 0.24, 0.04, 0.32, [0, yaw, 0]).box('cream', x + c * 0.008, y + 0.021, z - s * 0.008, 0.235, 0.028, 0.305, [0, yaw, 0]); };
/** Жестяной космонавт с ключиком в спине, 26 см */
const toy = (b: Build, x: number, y: number, z: number, yaw: number, m: Mat = 'red') => {
  const o = new THREE.Vector3(), at = (a: number, h: number, c: number): [number, number, number] => { o.set(a, 0, c).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw); return [x + o.x, y + h, z + o.z]; };
  const box = (q: Mat, a: number, h: number, c: number, w: number, hh: number, d: number) => b.box(q, ...at(a, h, c), w, hh, d, [0, yaw, 0]);
  for (const s of [-0.03, 0.03]) { box('steel', s, 0.045, 0, 0.04, 0.09, 0.05); box('dark', s, 0.01, 0.01, 0.045, 0.02, 0.07); } box(m, 0, 0.13, 0, 0.12, 0.09, 0.075); box('cream', 0, 0.135, 0.039, 0.06, 0.035, 0.004);
  for (const s of [-0.075, 0.075]) box('steel', s, 0.13, 0.015, 0.025, 0.08, 0.035); b.sphere('steel', ...at(0, 0.215, 0), 0.048); b.sphere('glass', ...at(0, 0.217, 0.014), 0.042); box('gold', 0, 0.13, -0.055, 0.05, 0.03, 0.006);
};

// ——— автокинотеатр ———
const [LX, LZ] = TALES[0].steps[0].at, [RX, RZ] = TALES[0].steps[1].at;
const kinoLamp: Draw = b => { on(b, LX, LZ).cyl('steel', 0.55, 0.72, 0.42, 0.13, 0.1, [H, 0, 0], 0.11, 18).cyl('lamp', 0.55, 0.72, 0.36, 0.1, 0.02, [H, 0, 0], 0.1, 18); };
const kinoReel: Draw = b => { on(b, RX, RZ).cyl('steel', 0, 1.02, -0.75, 0.19, 0.05, [0.16, 0, 0], 0.19, 22).cyl('black', 0, 1.02, -0.75, 0.15, 0.056, [0.16, 0, 0], 0.15, 22); };
const FW = 360, FH = 148;
/** Кадр немого фильма «Берегись кактуса»: бродяга, перекати-поле и кактус, который ходит следом, когда не смотрят */
function frame(g: CanvasRenderingContext2D, t: number) {
  const T = t % 34, ink = PAL.rustDark, hill = PAL.sandDark; g.fillStyle = PAL.lampSoft; g.fillRect(0, 0, FW, FH);
  const text = (a: string, c?: string) => { g.fillStyle = ink; g.fillRect(0, 0, FW, FH); g.strokeStyle = PAL.cream; g.strokeRect(8, 8, FW - 16, FH - 16); g.fillStyle = PAL.cream; g.textAlign = 'center'; g.font = '700 26px Oswald, Bahnschrift, sans-serif'; g.fillText(a, FW / 2, c ? 68 : 82); if (c) { g.font = '500 17px Oswald, Bahnschrift, sans-serif'; g.fillText(c, FW / 2, 98); } };
  if (T < 4) text('БЕРЕГИСЬ КАКТУСА', 'часть вторая'); else if (T > 15 && T < 18) text('— Кажется, за мной следят!'); else if (T > 27 && T < 30) text('Они поженились.'); else if (T > 31) text('КОНЕЦ', 'киностудия «Медногорскфильм»');
  else {
    const s = T * 14; g.fillStyle = hill; g.beginPath(); g.moveTo(0, 100); for (let x = 0; x <= FW; x += 12) g.lineTo(x, 88 + Math.sin((x + s) * 0.02) * 12 + Math.sin((x + s) * 0.051) * 5); g.lineTo(FW, FH); g.lineTo(0, FH); g.fill();
    g.fillStyle = ink; g.fillRect(0, 122, FW, 26); g.beginPath(); g.arc(300, 30, 13, 0, 7); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; g.strokeStyle = ink; g.lineCap = 'round'; g.lineJoin = 'round';
    const end = T > 30, look = !end && T % 6 > 4.4, mx = 205, st = look || end ? 0 : Math.sin(T * 9), cx = end ? 172 : 90 + (T > 18 ? 45 : 0);
    g.lineWidth = 7; g.beginPath(); g.moveTo(mx, 92); g.lineTo(mx + st * 12, 122); g.moveTo(mx, 92); g.lineTo(mx - st * 12, 122); g.stroke(); g.lineWidth = 13; g.beginPath(); g.moveTo(mx, 90); g.lineTo(mx, 72); g.stroke(); g.beginPath(); g.arc(mx + (look ? -3 : 3), 56, 9, 0, 7); g.fill(); g.fillRect(mx - 15, 46, 30, 4); g.fillRect(mx - 9, 36, 18, 11);
    const hop = look || end ? 0 : Math.abs(Math.sin(T * 9)) * 9; g.lineWidth = 17; g.beginPath(); g.moveTo(cx, 118 - hop); g.lineTo(cx, 62 - hop); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(cx, 92 - hop); g.lineTo(cx - 19, 92 - hop); g.lineTo(cx - 19, 72 - hop); g.moveTo(cx, 84 - hop); g.lineTo(cx + 19, 84 - hop); g.lineTo(cx + 19, 66 - hop); g.stroke();
    if (end) { g.fillStyle = PAL.cream; g.beginPath(); g.moveTo(cx - 8, 52); g.lineTo(cx + 8, 52); g.lineTo(cx + 16, 84); g.lineTo(cx - 16, 84); g.fill(); }
  }
  g.strokeStyle = ink; g.globalAlpha = 0.3; g.lineWidth = 1; const sx = (Math.floor(t * 9) * 97) % FW; g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx + 3, FH); g.stroke(); g.globalAlpha = 1;
}
function Film() {
  const { g, map, mat, beam, geo, cone } = useMemo(() => {
    const c = document.createElement('canvas'); c.width = FW; c.height = FH; const g = c.getContext('2d')!, map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.ShapeGeometry(screenShape()), uv = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + 9) / 18, (p.getY(i) + 3.7) / 7.4);
    const mat = basicMat({ map, transparent: true, depthWrite: false }), beam = basicMat({ color: PAL.lampSoft, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const k: [number, number, number][] = [[-8.8, 2.5, 474.6], [8.8, 2.5, 474.6], [8.8, 9.5, 474.6], [-8.8, 9.5, 474.6]], v: number[] = []; for (let i = 0; i < 4; i++) v.push(0, 2.3, 504.9, ...k[i], ...k[(i + 1) % 4]);
    const cone = new THREE.BufferGeometry(); cone.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return { g, map, mat, beam, geo, cone };
  }, []);
  const last = useRef(-1);
  useFrame(({ clock }) => { mat.opacity = 0.5 + 0.45 * SKY.night; mat.color.setScalar(0.85 + 0.35 * SKY.night); beam.opacity = 0.035 * SKY.night; const n = Math.floor(clock.elapsedTime * 12); if (n === last.current || Math.hypot(net.me.x - 700, net.me.z - 474) > 130) return; last.current = n; frame(g, n / 12); map.needsUpdate = true; });
  return <><mesh geometry={geo} material={mat} position={[700, 6, 474.42]} raycast={noRay} renderOrder={1} /><mesh geometry={cone} material={beam} position={[700, 0, 0]} raycast={noRay} renderOrder={3} /><Glow at={[700, 5, 479]} color={PAL.lampSoft} power={26} far={22} flicker={0.35} /></>;
}
function Kino() {
  return <>{!F('pl_kino_lamp') && <Static make={kinoLamp} />}{!F('pl_kino_reel') && <Static make={kinoReel} />}<Glow at={[701, 2.4, 507]} power={5} far={7} day={0.4} />
    {F('pl_kino_start') ? <Film /> : <Sign text="КОНЕЦ ФИЛЬМА" sub="киностудия «Медногорскфильм»" pos={[699, 5.8, 474.42]} w={7} />}</>;
}

// ——— заправка ———
const KASSIR: HelperLook = { h: 1.6, main: PAL.cream, joints: PAL.rust, eyes: PAL.amber,
  hat: b => { b.cyl('orange', 0, 0.02, 0, 0.2, 0.11, undefined, 0.22, 24).box('orange', 0, -0.03, 0.22, 0.26, 0.02, 0.16).box('cream', 0, 0.03, 0.212, 0.1, 0.06, 0.012); },
  chest: b => { b.box('cream', -0.08, 0, 0.27, 0.13, 0.055, 0.015).box('orange', 0.09, 0, 0.27, 0.05, 0.05, 0.02); } };
const azsBook: Draw = b => { const o = on(b, 1138.2, 420); o.box('wood', -0.35, 0.2, -0.75, 0.6, 0.4, 0.45); book(b, 1137.85, floorAt(1138, 419.3) + 0.4, 419.25, 0.4, 'red'); };
const azsCut: Draw = b => { on(b, 1164, 426).box('tech', -0.24, 1.25, 0, 0.18, 0.4, 0.3).cyl('black', -0.42, 0.85, 0.1, 0.018, 0.75, [0, 0, -0.35]).cyl('copper', -0.56, 0.5, 0.1, 0.012, 0.09, [0, 0, -0.35]); };
const azsFix: Draw = b => { on(b, 1164, 426).box('tech', -0.24, 1.25, 0, 0.18, 0.4, 0.3).cyl('copper', -0.24, 1.75, 0, 0.02, 0.6).cyl('black', -0.17, 3.9, 0, 0.018, 4.3);
  for (const s of [-1, 1]) for (const [x, y, w, h] of [[0, 1.05, 3.06, 0.05], [0, -1.05, 3.06, 0.05], [-1.55, 0, 0.05, 2.1], [1.55, 0, 0.05, 2.1]]) b.box('lampR', 1164 + x, floorAt(1164, 426) + 7 + y, 426 + s * 0.17, w, h, 0.05);
  for (const x of [1146, 1150, 1154]) b.box('lamp', x, 4.33, 412, 1.6, 0.05, 0.3); };
function Azs() {
  const lit = F('pl_azs_wire');
  return <><group position={[1150, floorAt(1150, 428.3), 428.3]} rotation-y={Math.PI}><HelperBot look={KASSIR} watch /></group><Glow at={[1150, 2.7, 428]} power={6} far={8} day={0.3} />
    {!F('pl_azs_book') && <Static make={azsBook} />}<Static key={String(lit)} make={lit ? azsFix : azsCut} />{lit && <><Glow at={[1150, 4, 412]} power={16} far={16} /><Glow at={[1164, 7, 428]} color={PAL.neonRed} power={14} far={16} /></>}</>;
}

// ——— метеостанция ———
const vane: Draw = b => { b.box('red', 0, 0, 0.1, 0.03, 0.05, 1.1).box('red', 0, 0, -0.55, 0.03, 0.34, 0.34).cyl('red', 0, 0, 0.72, 0.09, 0.2, [H, 0, 0], 0.005, 10).cyl('steel', 0, -0.12, 0, 0.035, 0.26); };
const nest: Draw = b => { const y = floorAt(1380, 904) + 1.84; for (let i = 0; i < 26; i++) { const a = i * 2.4; b.box(i % 3 ? 'wood' : 'hay', 1380 + Math.cos(a) * 0.22, y + 0.02 + (i % 5) * 0.03, 904 + Math.sin(a) * 0.22, 0.03, 0.03, 0.34 + (i % 4) * 0.05, [0.1 * (i % 3 - 1), -a + (i % 3) * 0.2, 0]); } for (const [x, z] of [[-0.05, 0.03], [0.06, 0.02], [0, -0.06]]) b.sphere('cream', 1380 + x, y + 0.07, 904 + z, 0.045); };
const panel = (lit: boolean): Draw => b => { on(b, 1359.72, 898).box('tech', 0, 1.42, 0, 0.18, 0.62, 0.46).box('dark', 0.1, 1.5, 0, 0.02, 0.26, 0.34).box('red', 0.13, lit ? 1.58 : 1.42, 0, 0.08, 0.14, 0.05).ball(lit ? 'lampG' : 'lampR', 0.1, 1.28, 0.1, 0.03); };
const panelOn = panel(true), panelOff = panel(false);
const dish: Draw = b => { b.torus('steel', 0, 0, 0, 2.12, 0.05, [0, 0, 0], Math.PI * 0.8).box('steel', 2.12, 0, 0, 0.16, 0.7, 1.1).box('steel', 0, 2.1, 0, 0.3, 0.16, 0.3); };
function Meteo() {
  const v = useRef<THREE.Group>(null!), d = useRef<THREE.Group>(null!), g = floorAt(1370, 898), dome = F('pl_meteo_dome'), free = F('pl_meteo_vane');
  useFrame(({ clock }, dt) => { const t = clock.elapsedTime; if (free) v.current.rotation.y = 0.8 + Math.sin(t * 0.31) * 0.9 + Math.sin(t * 1.7) * 0.14 * (1 + SKY.storm * 4); if (dome) d.current.rotation.y += dt * 0.9; });
  return <><group ref={v} position={[1376, g + 8.22, 898]}><Static make={vane} /></group><group ref={d} position={[1358, g + 8, 898]}><Static make={dish} /></group>{!F('pl_meteo_box') && <Static make={nest} />}
    <Static key={String(dome)} make={dome ? panelOn : panelOff} />{dome && <Glow at={[1358, g + 10.6, 898]} color={PAL.neonRed} power={8} far={14} flicker={1} />}<Glow at={[1369, 2.6, 892]} color={PAL.lampCold} power={6} far={9} day={0.3} /></>;
}

// ——— карьер ———
const key1: Draw = b => { on(b, 1381.2, 736.4).ring('gold', 0, 0.68, 0, 0.05, 0.008, [H, 0, 0]).box('steel', 0.09, 0.675, 0, 0.1, 0.012, 0.025).box('cream', -0.1, 0.675, 0.03, 0.1, 0.008, 0.06); };
const sandHeap = (h: number): Draw => b => { const { x, z } = DUG_SAFE, y = floorAt(x, z); for (const [a, c, r, k] of h ? [[0, 0, 0.95, 1.1], [0.55, 0.3, 0.6, 0.6], [-0.5, 0.25, 0.6, 0.7]] : [[1.15, -0.3, 0.8, 0.75], [-0.95, -0.65, 0.7, 0.55], [0.3, -1.05, 0.85, 0.6]]) b.add('sand', new THREE.ConeGeometry(r, k, 14, 2), [x + a, y + k / 2 - 0.05, z + c], [0, a * 3, 0]); };
const heap = sandHeap(1), pit = sandHeap(0);
const dugSafe: Draw = b => { const o = on(b, DUG_SAFE.x, DUG_SAFE.z, 0.12); o.box('tech', 0, 0.5, 0, 0.8, 1, 0.66, [0.08, 0, 0.05]).box('dark', 0, 0.52, 0.335, 0.66, 0.82, 0.03, [0.08, 0, 0.05]).box('tech', 0, 0.52, 0.36, 0.6, 0.76, 0.03, [0.08, 0, 0.05]).ring('steel', 0.1, 0.58, 0.4, 0.07, 0.014).cyl('gold', -0.14, 0.62, 0.39, 0.05, 0.03, [H, 0, 0]); };
function Karier() {
  const dug = F('pl_karier_dig');
  return <><Inst name="wooden_military_crate" list={KEY_CRATE} />{!F('pl_karier_key') && <Static make={key1} />}<Static key={String(dug)} make={dug ? pit : heap} />{dug && <Static make={dugSafe} />}<Glow at={[1382, 1.8, 731]} color={PAL.lampFire} power={9} far={11} flicker={0.4} /></>;
}
const KEY_CRATE: [number, number, number, number][] = [[1381.2, 736.6, 0, 1]];

// ——— сошедший состав ———
const CAR = TRAIN[2], carDoor: Draw = b => { const o = on(b, CAR.x, CAR.z, CAR.yaw); o.box('black', 0.3, 2.3, 1.5, 2.2, 2.1, 0.02).box('green', -2.25, 2.35, 1.56, 2.4, 2.2, 0.05).box('steel', -1.4, 2.2, 1.6, 0.08, 0.7, 0.05); for (const [x, y] of [[-0.45, 1.42], [0.25, 1.42], [0.95, 1.42], [-0.1, 1.86], [0.65, 1.86]]) o.box('crateBox', x, y, 1.56, 0.6, 0.4, 0.16); };
const seal: Draw = b => { const o = on(b, CAR.x, CAR.z, CAR.yaw); o.cyl('copper', 0.12, 1.75, 1.54, 0.055, 0.03, [H, 0, 0], 0.055, 16).cyl('steel', 0.12, 1.86, 1.53, 0.008, 0.2); };
const log: Draw = b => { on(b, 978.6, 904.1).box('dark', -0.45, 1.36, 0, 0.16, 0.08, 0.1); book(b, 978.6, floorAt(977.5, 903) + 1.33, 904.1, 0.3, 'navy'); };
const spill: Draw = b => { const y = floorAt(966.6, 902.6); toy(b, 966.4, y, 902.6, 0.5); toy(b, 966.9, y, 902.4, -0.4, 'teal'); };
const SPILL_BOX: [number, number, number, number][] = [[967.6, 901.9, 0.4, 1], [968.2, 902.4, 1.2, 0.9]];
function Poezd() {
  const open = F('pl_poezd_open');
  return <>{!F('pl_poezd_log') && <Static make={log} />}{open ? <><Static make={carDoor} /><Static make={spill} /><Inst name="cardboard_box_01" list={SPILL_BOX} /></> : <Static make={seal} />}<Glow at={[957.4, 1.4, 904.6]} power={6} far={9} /></>;
}

// ——— погост ———
const plates = NAMELESS.map((n, i): Draw => b => { on(b, n.plate[0], n.plate[1], i * 1.3).box('wood', 0, 0.05, 0, 0.62, 0.035, 0.24, [0.06, 0, 0.05]).cyl('rust', 0.26, 0.07, 0.07, 0.01, 0.03).cyl('rust', -0.26, 0.05, 0.07, 0.01, 0.03); });
const keepsakes: Draw = b => {
  const g = (i: number) => on(b, GRAVES[i][0], GRAVES[i][1]);
  g(0).cyl('dark', 0.24, 0.24, 0.1, 0.08, 0.08).cyl('glass', 0.24, 0.35, 0.1, 0.065, 0.15).cyl('dark', 0.24, 0.45, 0.1, 0.085, 0.05, undefined, 0.05).ring('steel', 0.24, 0.52, 0.1, 0.06, 0.008).cyl('amber', 0.24, 0.33, 0.1, 0.02, 0.06);
  for (const s of [-0.06, 0.06]) g(5).box('red', 0.2 + s, 0.235, 0.3, 0.07, 0.03, 0.2, [0.2, 0, 0]).box('red', 0.2 + s, 0.26, 0.23, 0.07, 0.05, 0.07).cyl('red', 0.2 + s, 0.23, 0.21, 0.012, 0.07);
  g(9).cyl('steel', 0.52, 0.17, 0.1, 0.13, 0.3, [0, 0, 0.1], 0.17, 20).ring('hay', 0.52, 0.34, 0.1, 0.14, 0.02, [H, 0, 0]);
};
const candles: Draw = b => { GRAVES.forEach(([x, z], i) => { const y = floorAt(x, z), a = x + (i % 2 ? 0.22 : -0.22); b.cyl('cream', a, y + 0.26, z + 0.85, 0.025, 0.13).add('lamp', new THREE.ConeGeometry(0.012, 0.045, 6), [a, y + 0.35, z + 0.85]); }); };
function Pogost() {
  return <><Static make={keepsakes} />{NAMELESS.map((n, i) => <group key={n.id}>{!F(`pl_pogost_${n.id}`) && <Static make={plates[i]} />}{F(`pl_pogost_g_${n.id}`) && <Sign text={n.name} sub={n.sub} pos={[GRAVES[n.grave][0], floorAt(...GRAVES[n.grave]) + 1.12, GRAVES[n.grave][1] - 0.44]} w={0.86} color={PAL.cream} bg={PAL.woodDark} />}</group>)}
    {F('pl_pogost_done') && <><Static make={candles} /><Glow at={[463, 0.9, 780.4]} color={PAL.lampFire} power={6} far={9} flicker={0.3} /><Glow at={[479, 0.9, 780.4]} color={PAL.lampFire} power={6} far={9} flicker={0.3} /></>}</>;
}

// ——— автобаза ———
const belt: Draw = b => { on(b, 624.5, 888).ring('black', -0.95, 0.93, 0.12, 0.15, 0.02, [H, 0, 0]).ring('black', -0.95, 0.96, 0.12, 0.13, 0.02, [H, 0, 0]); };
const akb: Draw = b => { on(b, 632.4, 890).box('black', -0.5, 1.94, 0.4, 0.3, 0.2, 0.2).cyl('red', -0.58, 2.06, 0.4, 0.02, 0.04).cyl('steel', -0.42, 2.06, 0.4, 0.02, 0.04); };
const busLit: Draw = b => { for (const s of [-0.9, 0.9]) b.cyl('lamp', 620.55, floorAt(616, 922) + 1, 922 + s, 0.13, 0.03, [0, 0, H], 0.13, 16); for (let i = 0; i < 6; i++) for (const s of [-1.25, 1.25]) b.box('pane', 616 - 3.6 + i * 1.4, floorAt(616, 922) + 2.12, 922 + s, 1.12, 0.76, 0.02); };
const busPole: Draw = b => { on(b, 613.6, 927.2).cyl('steel', 0, 1.3, 0, 0.05, 2.6).box('concrete', 0, 0.06, 0, 0.36, 0.12, 0.36); };
const shelter: Draw = b => { b.dusty = true; const o = on(b, 508.6, -252.4); o.box('teal', 0, 1.15, 0, 0.12, 2.3, 3.2).box('roofR', -0.75, 2.42, 0, 1.9, 0.08, 3.6, [0, 0, 0.06]).box('wood', -0.35, 0.45, 0, 0.42, 0.06, 2.4); for (const z of [-1, 1]) o.box('steel', -0.35, 0.22, z, 0.06, 0.44, 0.34); for (const z of [-1.5, 1.5]) o.box('steel', -1.5, 1.2, z, 0.07, 2.4, 0.07); b.dusty = false; };
function Smoke({ at }: { at: [number, number, number] }) {
  const g = useRef<THREE.Group>(null!), m = useMemo(() => stdMat({ color: PAL.concreteDark, transparent: true, opacity: 0.16, depthWrite: false, roughness: 1 }), []);
  useFrame(({ clock }) => g.current.children.forEach((p, i) => { const k = (clock.elapsedTime * 0.45 + i / 5) % 1; p.position.set(-k * 1.1, k * 0.9, Math.sin(i * 2) * 0.1); p.scale.setScalar((0.08 + k * 0.32) * (1 - k * 0.4)); }));
  return <group ref={g} position={at}>{[0, 1, 2, 3, 4].map(i => <mesh key={i} material={m} raycast={noRay}><sphereGeometry args={[1, 10, 8]} /></mesh>)}</group>;
}
function Depo() {
  const go = F('pl_depo_start');
  return <>{!F('pl_depo_belt') && <Static make={belt} />}{!F('pl_depo_akb') && <Static make={akb} />}<Static make={busPole} /><Sign text="МАРШРУТ № 7" sub={go ? 'Ржавый Брод' : 'временно, с 2077 года'} pos={[613.6, floorAt(613.6, 927.2) + 2.3, 927.26]} w={1.3} color={PAL.cream} bg={PAL.navy} /><Sign text="МАРШРУТ № 7" sub={go ? 'Ржавый Брод' : 'временно, с 2077 года'} pos={[613.6, floorAt(613.6, 927.2) + 2.3, 927.14]} rot={Math.PI} w={1.3} color={PAL.cream} bg={PAL.navy} />
    {go && <><Static make={busLit} /><Glow at={[623, 1.1, 922]} power={12} far={13} /><Smoke at={[611.3, floorAt(612, 922) + 0.5, 921.2]} /></>}<Glow at={[650, 2.6, 918]} power={6} far={8} day={0.3} /></>;
}
function FordStop() { const go = F('pl_depo_start'); return <><Static make={shelter} /><Sign text="МАРШРУТ № 7" sub={go ? 'автобаза № 5' : 'временно, с 2077 года'} pos={[508.5, floorAt(508.6, -252.4) + 1.8, -252.4]} rot={-H} w={2} color={PAL.cream} bg={PAL.navy} />{go && <Glow at={[507.6, 2.1, -252.4]} power={7} far={9} />}</>; }

// ——— аэродром ———
const plane: Draw = b => biplane(b, 0, 0, 0, 0, 2);
const stand: Draw = b => { const o = on(b, ...LAUNCH); for (const z of [-0.45, 0.45]) { o.box('wood', -0.2, 0.4, z, 0.06, 0.84, 0.06, [0, 0, -0.2]).box('wood', 0.2, 0.4, z, 0.06, 0.84, 0.06, [0, 0, 0.2]); } o.box('wood', 0, 0.82, 0, 0.34, 0.05, 1.2).box('yellow', -0.15, 0.86, 0, 0.03, 0.05, 1.2).box('yellow', 0.15, 0.86, 0, 0.03, 0.05, 1.2); };
const fan: Draw = b => { const o = on(b, 1214.6, 191.9); o.box('wood', 0, 0.36, 0, 0.46, 0.72, 0.46).cyl('teal', 0, 0.75, 0, 0.12, 0.05).cyl('teal', 0, 0.88, 0, 0.025, 0.22).cyl('teal', 0, 1.02, 0.02, 0.06, 0.14, [H, 0, 0]).ring('steel', 0, 1.02, -0.1, 0.17, 0.008); for (let i = 0; i < 3; i++) o.box('cream', Math.cos(i * 2.09) * 0.08, 1.02 + Math.sin(i * 2.09) * 0.08, -0.09, 0.13, 0.05, 0.01, [0.2, 0, i * 2.09]); };
const fanless: Draw = b => { on(b, 1214.6, 191.9).box('wood', 0, 0.36, 0, 0.46, 0.72, 0.46).cyl('teal', 0, 0.75, 0, 0.12, 0.05).cyl('teal', 0, 0.88, 0, 0.025, 0.22); };
function Aero() {
  const g = useRef<THREE.Group>(null!), up = F('pl_aero_launch'), t0 = useRef(-1), y = floorAt(1222, 180), was = useRef(up);
  useFrame(({ clock }) => {
    const o = g.current, t = clock.elapsedTime; if (!up) { o.position.set(1240, floorAt(1240, 166) + 1.4, 165.9); o.rotation.set(0, 0.9, 0); return; }
    if (t0.current < 0) t0.current = was.current ? t - 100 : t; const s = t - t0.current;   // при нас взлетает с подставки, иначе уже в небе
    const run = Math.min(1, s / 5), a = s * 0.42, r = 20 * run * run, h = y + 0.92 + 11 * THREE.MathUtils.smoothstep(s, 0.6, 9) + Math.sin(t * 0.7) * 0.8 * run;
    o.position.set(LAUNCH[0] + Math.sin(a) * r, h, LAUNCH[1] + (1 - Math.cos(a)) * r); o.rotation.set(-0.25 * (1 - THREE.MathUtils.smoothstep(s, 6, 9)), a + H * run, -0.35 * run, 'YXZ');
  });
  return <><group ref={g} scale={0.16} userData={{ hangs: true }}><Static make={plane} /></group><Static make={stand} /><Static key={String(F('pl_aero_motor'))} make={F('pl_aero_motor') ? fanless : fan} /><Glow at={[1241, 3.4, 164]} power={12} far={13} day={0.3} /></>;
}

// ——— колхоз ———
const seeds: Draw = b => { const o = on(b, 805.6, 156.8); o.ball('burlap', -0.55, 0.95, -0.2, 0.11).cyl('burlap', -0.55, 1.05, -0.2, 0.04, 0.08, undefined, 0.07, 12).ring('hay', -0.55, 1.03, -0.2, 0.045, 0.008, [H, 0, 0]); };
const puddle: Draw = b => { const o = on(b, 777.6, 170); b.stain(777.9, floorAt(777.9, 169.6) + 0.03, 169.4, 1); o.cyl('rust', -0.3, 0.9, 0, 0.05, 0.6, [0, 0, H]).cyl('rust', 0, 0.72, 0, 0.05, 0.36).cyl('water', 0, 0.3, 0, 0.022, 0.56); };
const tap: Draw = b => { on(b, 777.4, 170.4).ring('red', 0, 1.15, 0, 0.16, 0.022, [0, H, 0]).cyl('rust', -0.2, 1.15, 0, 0.04, 0.4, [0, 0, H]); };
const greens = (k: number): Draw => b => { for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) b.sprout(819.7 + j * 0.85 + (i % 2) * 0.3, floorAt(823, 158) + 0.22, 154.5 + i * 1.6 + ((j * 7) % 3 - 1) * 0.14, k * (0.85 + ((i * 5 + j * 3) % 4) * 0.12), k > 0.4 && (i + j) % 3 === 0 ? 'lime' : undefined, 6); };
const shoots = greens(0.2), grown = greens(0.5);
function Ferma() {
  const done = F('pl_ferma_done'), sown = F('pl_ferma_sow');
  return <>{!F('pl_ferma_seed') && <Static make={seeds} />}<Static make={tap} />{F('pl_ferma_water') && <Static make={puddle} />}{sown && <Static key={String(done)} make={done ? grown : shoots} />}<Glow at={[815, 2.3, 176]} power={7} far={9} /></>;
}

// ——— турбаза ———
const radiola: Draw = b => { on(b, 426.6, 936.7).box('wood', 0, 0.3, 0, 0.7, 0.6, 0.46).box('dark', 0, 0.36, -0.235, 0.56, 0.36, 0.01); };
const RADIOLA: [number, number, number, number, number][] = [[426.6, 936.7, Math.PI, 1, 0.6]];
/** Гирлянда провисает между столбиками вокруг бассейна */
const garland = (lit: boolean): Draw => b => {
  const y = floorAt(440, 922), p = [POOL_POLES[0], POOL_POLES[1], POOL_POLES[3], POOL_POLES[2]]; for (const [x, z] of p) b.cyl('wood', x, y + 1.7, z, 0.06, 3.4, undefined, 0.05);
  for (let i = 0; i < 4; i++) { const [ax, az] = p[i], [cx, cz] = p[(i + 1) % 4], n = 9, at = (k: number): [number, number, number] => [ax + (cx - ax) * k, y + 3.3 - Math.sin(k * Math.PI) * 0.55, az + (cz - az) * k];
    for (let j = 0; j < n; j++) { const a = new THREE.Vector3(...at(j / n)), c = new THREE.Vector3(...at((j + 1) / n)), d = c.clone().sub(a), g = new THREE.CylinderGeometry(0.009, 0.009, d.length(), 4); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); b.add('black', g, a.add(c).multiplyScalar(0.5).toArray() as [number, number, number]);
      if (j) { const q = at(j / n); b.cyl('black', q[0], q[1] - 0.04, q[2], 0.014, 0.05).sphere((lit ? ['lamp', 'lampR', 'amber', 'lampG'] : ['glass'])[j % (lit ? 4 : 1)] as Mat, q[0], q[1] - 0.1, q[2], 0.045); } } }
  on(b, ...POOL_POLES[3]).box('tech', 0.1, 1.2, 0.1, 0.24, 0.36, 0.12).box('red', 0.1, lit ? 1.28 : 1.14, 0.18, 0.05, 0.12, 0.05);
};
const lampsOn = garland(true), lampsOff = garland(false);
/** Вальс музыкальной шкатулки: нота, доли; играет радиола в клубе */
const WALTZ: [number, number][] = [[392, 0], [494, 1], [587, 2], [784, 3], [740, 5], [659, 6], [587, 7], [494, 8], [523, 9], [440, 11], [392, 12], [494, 13], [587, 14], [659, 15], [587, 17], [523, 18], [494, 19], [440, 20], [392, 21]], BASS = [196, 196, 165, 220, 196, 220, 147, 196];
function Lager() {
  const flag = useRef<THREE.Mesh>(null!), beat = useRef(-1), up = F('pl_lager_flag'), music = F('pl_lager_radio'), lit = F('pl_lager_lamp'), y = floorAt(448, 918), h = useRef(up ? 1 : 0);
  const m = useMemo(() => thin(stdMat({ color: PAL.teal, roughness: 0.95, side: THREE.DoubleSide }), 0.7), []), geo = useMemo(() => new THREE.PlaneGeometry(1.5, 0.9, 14, 1).translate(0.8, 0, 0), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, p = geo.attributes.position; h.current = Math.min(1, h.current + (up ? dt / 4 : 0)); flag.current.position.y = y + 1.4 + 5 * h.current; const k = h.current;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) - 0.05, top = i < 15 ? 0.45 : -0.45; p.setZ(i, Math.sin(x * 4.2 - t * 5) * 0.12 * x * k + (1 - k) * Math.sin(i % 15) * 0.05); p.setY(i, top - (1 - k) * (i % 15) / 14 * 1.0); } p.needsUpdate = true;
    if (!music) return; const d = Math.hypot(net.me.x - 426.6, net.me.z - 936.7); if (d > 48) return; const n = Math.floor(t / 0.34); if (n === beat.current) return; beat.current = n;
    const q = n % 24, note = WALTZ.find(w => w[1] === q); if (note) chime(note[0], d, 0, 0.5); if (q % 3 === 0) chime(BASS[q / 3], d, 0, 0.45); else chime(BASS[Math.floor(q / 3)] * 1.5, d, 0, 0.16);
  });
  return <><mesh ref={flag} geometry={geo} material={m} position={[448.05, y + 1.4, 918]} castShadow receiveShadow raycast={noRay} userData={{ hangs: true }} /><Static make={radiola} /><Inst name="vintage_radio_transceiver" list={RADIOLA as never} /><Static key={String(lit)} make={lit ? lampsOn : lampsOff} />{lit && <><Glow at={[438, 2.8, 922]} power={11} far={11} /><Glow at={[442, 2.8, 924]} color={PAL.lampFire} power={9} far={11} /></>}</>;
}

// ——— «Буревестник» ———
const zepLog: Draw = b => { book(b, 1259.7, floorAt(1259.7, 312) + 0.92, 311.7, 1.5, 'leather'); };
const zepBox: Draw = b => { on(b, 1263, 307.5).box('orange', 0, 0.6, 0, 0.42, 0.26, 0.24, [0.1, 0, 0]).box('dark', 0, 0.6, 0.13, 0.3, 0.05, 0.02).cyl('steel', 0.16, 0.76, 0, 0.02, 0.1); };
const bellGeo = () => new THREE.LatheGeometry([[0.001, 0.4], [0.09, 0.39], [0.13, 0.33], [0.15, 0.2], [0.19, 0.08], [0.25, 0], [0.22, 0.01], [0.16, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)), 26);
const zepFound: Draw = b => { b.add('bronze', bellGeo(), [1231, floorAt(1231, 302.9) + 0.06, 303.2], [0.9, 0.4, 0]); b.stain(1231, floorAt(1231, 303.2) + 0.03, 303.2, 0.6); };
const zepStand = (hung: boolean): Draw => b => { const o = on(b, ...ZEP_BELL); for (const s of [-0.6, 0.6]) o.box('wood', s, 1.02, 0, 0.11, 2.08, 0.11).box('wood', s, 0.06, 0, 0.14, 0.12, 0.7); o.box('wood', 0, 2.06, 0, 1.5, 0.11, 0.13); if (hung) { b.add('bronze', bellGeo(), [ZEP_BELL[0], floorAt(...ZEP_BELL) + 1.46, ZEP_BELL[1]]); o.cyl('steel', 0, 1.92, 0, 0.02, 0.18).cyl('dark', 0, 1.48, 0, 0.03, 0.12).cyl('hay', 0, 1.26, 0, 0.012, 0.34); } };
const standHung = zepStand(true), standBare = zepStand(false);
function Zep() {
  const done = F('pl_zep_done');
  return <>{!F('pl_zep_log') && <Static make={zepLog} />}{!F('pl_zep_box') && <Static make={zepBox} />}{!F('pl_zep_bell') && <Static make={zepFound} />}<Static key={String(done)} make={done ? standHung : standBare} />{done && <Sign text="«БУРЕВЕСТНИК»" sub="развернули сами" pos={[ZEP_BELL[0], floorAt(...ZEP_BELL) + 2.32, ZEP_BELL[1] + 0.08]} w={1.4} color={PAL.cream} bg={PAL.navy} />}<Glow at={[1281, 1.4, 318.4]} color={PAL.lampFire} power={7} far={10} flicker={0.4} /></>;
}

// ——— Тихая Гавань ———
/** Железный фонарь на кронштейне у стены трейлера */
const lantern = (l: (typeof HARBOR_LAMPS)[number], lit: boolean): Draw => b => {
  const y = floorAt(l.x, l.z), [x, z] = l.east ? [1013.78, l.z] : [l.x, l.z - 0.22], [wx, wz] = l.east ? [1013.5, l.z] : [l.x, l.z - 0.5];
  b.box('rust', (x + wx) / 2, y + 2.24, (z + wz) / 2, l.east ? 0.36 : 0.04, 0.04, l.east ? 0.04 : 0.36).cyl('dark', x, y + 2.17, z, 0.015, 0.12).cyl('dark', x, y + 2.09, z, 0.11, 0.06, undefined, 0.03, 12).cyl('glass', x, y + 1.96, z, 0.07, 0.2, undefined, 0.07, 12).cyl('dark', x, y + 1.84, z, 0.09, 0.05, undefined, 0.09, 12);
  for (let i = 0; i < 4; i++) b.cyl('dark', x + Math.cos(i * H) * 0.078, y + 1.96, z + Math.sin(i * H) * 0.078, 0.007, 0.22); if (lit) b.sphere('amber', x, y + 1.95, z, 0.04); else b.cyl('cream', x, y + 1.91, z, 0.02, 0.08);
};
const LANTERNS = HARBOR_LAMPS.map(l => [lantern(l, false), lantern(l, true)]);
function Harbor() { return <>{HARBOR_LAMPS.map((l, i) => { const lit = F(`pl_harbor_l${i}`); return <group key={i}><Static key={String(lit)} make={LANTERNS[i][lit ? 1 : 0]} />{lit && <Glow at={[l.east ? 1014 : l.x, 1.95, l.east ? l.z : l.z + 0.05]} color={PAL.lampBulb} power={8} far={11} flicker={0.12} />}</group>; })}</>; }

// ——— «Око» ———
const OKO_CRATES: [number, number, number, number][] = [[943.8, 470.8, 0, 1], [947.4, 493.5, Math.PI, 1]];
const lens: Draw = b => { on(b, 943.8, 470.8).box('velvet', 0, 0.66, 0.05, 0.26, 0.04, 0.22).cyl('gold', 0, 0.695, 0.05, 0.085, 0.03, undefined, 0.085, 22).cyl('glass', 0, 0.7, 0.05, 0.07, 0.034, undefined, 0.07, 22); };
const scope = (glassy: boolean): Draw => b => {
  const o = on(b, SCOPE[0], SCOPE[1], -2.6); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; o.box('wood', Math.sin(a) * 0.2, 0.56, Math.cos(a) * 0.2, 0.045, 1.16, 0.045, [-0.34 * Math.cos(a), 0, 0.34 * Math.sin(a)]); } o.cyl('gold', 0, 1.14, 0, 0.055, 0.12);
  o.cyl('navy', 0, 1.38, 0.12, 0.075, 1.0, [0.95, 0, 0], 0.095, 20).cyl('gold', 0, 1.67, 0.525, 0.105, 0.09, [0.95, 0, 0], 0.105, 20).cyl('gold', 0, 1.08, -0.3, 0.04, 0.16, [0.95, 0, 0], 0.05, 16); if (glassy) o.cyl('glass', 0, 1.7, 0.565, 0.09, 0.012, [0.95, 0, 0], 0.09, 20);
};
const scopeOn = scope(true), scopeOff = scope(false);
function Oko() { const fit = F('pl_oko_fit'); return <><Inst name="wooden_military_crate" list={OKO_CRATES} />{!F('pl_oko_lens') && <Static make={lens} />}<Static key={String(fit)} make={fit ? scopeOn : scopeOff} /><Glow at={[949.6, 1.2, 496.4]} power={5} far={8} /></>; }

// ——— школа ———
const primers: Draw[] = [b => { book(b, 617, floorAt(617, 216) + 0.0, 216.05, 0.4, 'red'); }, b => { book(b, 604.8, floorAt(604.8, 217) + 0.95, 216.85, -0.3, 'teal'); }, b => { book(b, 632.6, floorAt(632.6, 239) + 0.75, 239.4, 0.2, 'red'); }];
const bellPost = (hung: boolean): Draw => b => { const o = on(b, 625.6, 243); for (const s of [-0.5, 0.5]) o.box('wood', s, 1.05, 0, 0.08, 2.1, 0.08); o.box('wood', 0, 2.06, 0, 1.16, 0.09, 0.1); b.add('bronze', bellGeo(), [625.6, floorAt(625.6, 243) + 1.5, 243]); o.cyl('steel', 0, 1.95, 0, 0.015, 0.14); if (hung) o.cyl('dark', 0, 1.5, 0, 0.028, 0.12).cyl('hay', 0, 1.3, 0, 0.01, 0.32); };
const bellOn = bellPost(true), bellOff = bellPost(false);
const deskLamp: Draw = b => { on(b, 611, 224.6).cyl('dark', -0.55, 0.83, 0, 0.07, 0.05).cyl('glass', -0.55, 0.95, 0, 0.055, 0.18).ball('amber', -0.55, 0.93, 0, 0.03).cyl('dark', -0.55, 1.06, 0, 0.06, 0.04, undefined, 0.03); };
const lesson: Draw = b => { const y = floorAt(607, 226); book(b, 604, y + 0.75, 225, 1.5, 'red'); book(b, 606.6, y + 0.75, 228, 1.6, 'teal'); book(b, 611.2, y + 0.8, 224.6, 0.2, 'red'); };
const toys: Draw = b => { const y = floorAt(607, 226); toy(b, 604.3, y + 0.75, 224.95, 1.2); toy(b, 606.9, y + 0.75, 228.1, 0.6, 'teal'); toy(b, 606.4, y + 0.75, 225.1, 1.9, 'yellow'); toy(b, 610.5, y + 0.8, 224.75, -1.3); toy(b, 604.2, y + 0.75, 228, 1.4, 'orange'); };
const TOY_BOX: [number, number, number, number][] = [[611.9, 226.6, 0.3, 1]];
function School() {
  const rung = F('pl_school_bell');
  return <>{primers.map((m, i) => !F(`pl_school_b${i}`) && <Static key={i} make={m} />)}<Static key={`b${rung}`} make={rung ? bellOn : bellOff} /><Static make={deskLamp} /><Glow at={[610, 1.7, 225.6]} power={8} far={9} day={0.15} />{F('pl_school_done') && <Static make={lesson} />}{F('pl_toys_given') && <><Static make={toys} /><Inst name="cardboard_box_01" list={TOY_BOX} /></>}</>;
}

// ——— «Колесо» ———
/** Обод со спицами и лампами: рама и основание остались в TownLife.tsx (bigWheel) */
const rim: Draw = b => {
  b.torus('black', 0, 0, 0, 2.95, 0.5).torus('dark', 0, 0, 0, 2.42, 0.16).torus('rust', 0, 0, 0, 1.1, 0.12); b.cyl('rust', 0, 0, 0, 0.55, 0.8, [H, 0, 0], 0.55, 20).cyl('gold', 0, 0, 0, 0.2, 0.9, [H, 0, 0], 0.2, 14);
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; b.box('black', Math.cos(a) * 3.42, Math.sin(a) * 3.42, 0, 0.2, 0.42, 0.8, [0, 0, a]); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.box('rust', Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0, 1.9, 0.2, 0.14, [0, 0, a]); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; b.sphere(i % 2 ? 'lamp' : 'amber', Math.cos(a) * 2.42, Math.sin(a) * 2.42, 0.2, 0.09); }
};
const drive = (on1: boolean): Draw => b => { const o = on(b, 304.95, 3.3, H); o.box('orange', 0, 0.62, 0, 0.62, 0.4, 0.36).cyl('steel', 0, 0.66, 0, 0.17, 0.72, [0, 0, H], 0.17, 16).box('dark', 0, 0.86, 0, 0.5, 0.05, 0.3).cyl('black', 0.2, 1.0, 0, 0.03, 0.3).cyl('rust', -0.42, 0.66, 0, 0.13, 0.06, [0, 0, H], 0.13, 16); if (on1) o.box('black', -0.42, 1.5, -0.3, 0.05, 1.8, 0.02, [-0.32, 0, 0]).box('black', -0.42, 1.5, -0.1, 0.05, 1.8, 0.02, [-0.32, 0, 0]); };
const driveOn = drive(true), driveOff = drive(false);
const strap: Draw = b => { on(b, 341.8, -23.82).box('black', 0.3, 1.25, 0, 0.06, 0.9, 0.02).box('black', 0.42, 1.2, 0, 0.06, 0.8, 0.02).box('cream', 0.36, 1.62, 0.02, 0.1, 0.22, 0.02, [0, 0, 0.1]).box('teal', 0.24, 1.6, 0.02, 0.1, 0.2, 0.02, [0, 0, -0.1]); };
const grease: Draw = b => { on(b, 330, 23).cyl('yellow', 0, 1, -0.05, 0.09, 0.15); };
function WheelCamp() {
  const w = useRef<THREE.Group>(null!), go = F('pl_wheel_start'), v = useRef(go ? 0.5 : 0);
  useFrame((_, dt) => { v.current += ((go ? 0.5 : 0) - v.current) * Math.min(1, dt * 0.4); w.current.rotation.z -= v.current * dt; });
  return <><group position={[304, floorAt(304, 1.6) + 4, 1.6]} rotation-y={H}><group ref={w} userData={{ hangs: true }}><Static make={rim} /></group></group><Static key={String(go)} make={go ? driveOn : driveOff} /><Glow at={[346.6, 2.5, 21.6]} power={9} far={9} day={0.5} /><Glow at={[342, 2.5, -21.6]} color={PAL.lampFire} power={7} far={8} day={0.4} />{!F('pl_wheel_belt') && <Static make={strap} />}{!F('pl_wheel_grease') && <Static make={grease} />}</>;
}

const PLACES: [{ x: number; z: number; live?: number }, () => React.ReactNode][] = [
  [{ x: 330, z: 0, live: 260 }, WheelCamp],
  [{ x: 700, z: 490 }, Kino], [{ x: 1150, z: 420 }, Azs], [{ x: 1370, z: 900 }, Meteo], [{ x: 1390, z: 720 }, Karier], [{ x: 960, z: 900 }, Poezd], [{ x: 470, z: 772 }, Pogost], [{ x: 636, z: 906 }, Depo], [{ x: BUS_STOPS.ford[0], z: BUS_STOPS.ford[1] }, FordStop],
  [{ x: 1230, z: 172 }, Aero], [{ x: 800, z: 168 }, Ferma], [{ x: 440, z: 920 }, Lager], [{ x: 1260, z: 306 }, Zep], [{ x: 1010, z: 250 }, Harbor], [{ x: 948, z: 484 }, Oko], [{ x: 620, z: 230 }, School],
];
/** Дальше этого предметы дела не ставим вовсе: место собирается, когда к нему подходят */
const LIVE = 150;
function Place({ at, C }: { at: { x: number; z: number; live?: number }; C: () => React.ReactNode }) {
  useTales(); const [on, set] = useState(import.meta.env.SSR);   // без браузера (check:world) кадров нет: собираем сразу, иначе анализ мира не видит вещей дел
 
  useFrame(() => { const near = Math.hypot(net.me.x - at.x, net.me.z - at.z) < (at.live ?? LIVE) + (on ? 20 : 0); if (near !== on) set(near); });
  return on ? <Near s={at}><C /></Near> : null;
}
export function SpotTales() { return <>{PLACES.map(([at, C], i) => <Place key={i} at={at} C={C} />)}</>; }
