// Финал линии «Прогресс» в мире: счётный пост у Арки (Z12) и помост Открытия перед Шпилем (Z14).
// Столкновения, места людей и точек — packages/shared/src/legends/opening.ts; ход церемонии решает сервер (legends/Opening.ts), здесь только вид:
// чехол, прожекторы, ленточка, ножницы, гости, толпа, конфетти и то, каким помост остаётся после финала
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COUNT_BOX, COUNT_DESK, OPEN_CROWD, OPEN_CUSHION, OPEN_DESK, OPEN_PANEL, OPEN_RIBBON, OPEN_STAGE, OPENING_ENDINGS, PLATEAU, SOUTH_STOPS, ZAVTRA, inPlateau, type OpeningEnding, type Shopper } from '@db/shared';
import { flagOn, net } from './net';
import { Built, MT, W, type Kit } from './PlateauKit';
import { One, useHere } from './MarketFolk';
import { cityLook } from './SlumStreet';
import { Sign } from './Surface';
import { PAL } from './style/palette';
import { sfx } from './sfx';

const G = OPEN_STAGE, ZB = G.z - G.d / 2, ZF = G.z + G.d / 2, X0 = W(G.x), R = OPEN_RIBBON;
/** Настил: доски на подмостях, белая кромка с золотой полосой, задник из двух мачт и перекладины */
function makeStage(k: Kit) {
  k.box('planks', X0, G.h - 0.05, G.z, G.w, 0.1, G.d); k.box('dark', X0, (G.h - 0.1) / 2, G.z, G.w - 0.3, G.h - 0.1, G.d - 0.3);
  for (const s of [-1, 1]) { k.box('white', X0, G.h / 2, G.z + s * (G.d / 2 - 0.05), G.w, G.h - 0.12, 0.08); k.box('gold', X0, G.h - 0.06, G.z + s * (G.d / 2 + 0.005), G.w, 0.05, 0.03); k.box('white', X0 + s * (G.w / 2 - 0.05), G.h / 2, G.z, 0.08, G.h - 0.12, G.d - 0.1); }
  for (const s of [-1, 1]) {
    const x = X0 + s * G.mast; k.cyl('steel', x, G.mastH / 2, ZB + 0.3, 0.09, G.mastH, 0.07, 12); k.cyl('dark', x, G.h + 0.06, ZB + 0.3, 0.2, 0.12, 0.2, 12); k.sphere('gold', x, G.mastH + 0.08, ZB + 0.3, 0.12);
    k.box('steel', x - s * 0.32, 4.1, ZB + 0.3, 0.5, 0.06, 0.06);   // скоба под прожектор
    k.box('red', X0 + s * 2.6, 0.1, ZB - 0.35, 1.2, 0.2, 0.5);
  }
  k.box('steel', X0, G.mastH - 0.12, ZB + 0.3, G.mast * 2, 0.07, 0.07); k.box('steel', X0, 3.95, ZB + 0.3, G.mast * 2, 0.05, 0.05);
  // пульт трансляции: проигрыватель, катушки, микрофон на стойке
  const [dx, dz] = OPEN_DESK, X = W(dx), Y = G.h + 1;
  k.box('blue', X, G.h + 0.47, dz, 1.24, 0.94, 0.62); k.box('steel', X, G.h + 0.97, dz, 1.3, 0.06, 0.7); k.box('dark', X, G.h + 0.55, dz + 0.32, 1, 0.5, 0.02);
  for (const s of [-1, 1]) { k.cyl('steel', X - 0.2 + s * 0.2, Y + 0.06, dz - 0.05, 0.16, 0.03, 0.16, 20); k.cyl('dark', X - 0.2 + s * 0.2, Y + 0.08, dz - 0.05, 0.05, 0.04, 0.05, 10); }
  k.box('goldN', X + 0.42, Y + 0.02, dz + 0.1, 0.18, 0.04, 0.1); k.cyl('steel', X + 0.42, Y + 0.16, dz - 0.15, 0.012, 0.32, 0.012, 6); k.sphere('dark', X + 0.42, Y + 0.34, dz - 0.15, 0.05);
  // тумба с подушкой
  const [cx, cz] = OPEN_CUSHION; k.box('white', W(cx), G.h + 0.46, cz, 0.5, 0.92, 0.5); k.box('gold', W(cx), G.h + 0.94, cz, 0.56, 0.04, 0.56); k.box('red', W(cx), G.h + 1, cz, 0.46, 0.09, 0.46);
  // щиток питания с гнездом под ядро памяти и рубильником; кабель под настил
  const [px, pz] = OPEN_PANEL; k.box('steel', W(px), G.h + 0.95, pz, 0.66, 1.1, 0.28); k.box('dark', W(px), G.h + 0.2, pz, 0.5, 0.4, 0.2); k.box('dark', W(px) - 0.12, G.h + 1.15, pz + 0.15, 0.22, 0.3, 0.03); k.cyl('gold', W(px) + 0.17, G.h + 1.2, pz + 0.15, 0.08, 0.04, 0.08, 14, [Math.PI / 2, 0, 0]);
  k.box('red', W(px) - 0.12, G.h + 1.2, pz + 0.21, 0.05, 0.2, 0.1); k.box('mustard', W(px), G.h + 0.7, pz + 0.146, 0.5, 0.08, 0.01);
  for (const s of [-1, 1]) { k.cyl('gold', X0 + s * R.x, G.h + 0.62, R.z, 0.045, 1.24, 0.035, 12); k.cyl('gold', X0 + s * R.x, G.h + 0.03, R.z, 0.15, 0.06, 0.1, 16); k.sphere('gold', X0 + s * R.x, G.h + 1.28, R.z, 0.07); }
}
const makeRibbon = (k: Kit) => { k.box('red', X0, G.h + R.y - 0.1, R.z, R.x * 2 - 0.08, 0.13, 0.015); for (const s of [-1, 1]) k.box('red', X0 + s * 0.12, G.h + R.y - 0.06, R.z + 0.02, 0.2, 0.16, 0.02, s * 0.3); k.box('red', X0, G.h + R.y - 0.08, R.z + 0.03, 0.09, 0.1, 0.05); };
/** После ножниц: две половины свисают со стоек */
const makeCutRibbon = (k: Kit) => { for (const s of [-1, 1]) { k.box('red', X0 + s * (R.x - 0.07), G.h + 0.72, R.z + 0.03, 0.13, 0.95, 0.015); k.box('red', X0 + s * (R.x - 0.3), G.h + 0.012, R.z + 0.12, 0.42, 0.014, 0.13, s * 0.4); } };
const makeScissors = (k: Kit) => { const [cx, cz] = OPEN_CUSHION, y = G.h + 1.06, X = W(cx); for (const s of [-1, 1]) { k.box('gold', X + s * 0.015, y, cz - 0.07, 0.03, 0.012, 0.26, s * 0.12); k.torus('gold', X + s * 0.05, y, cz + 0.11, 0.042, 0.011, [Math.PI / 2, 0, 0]); } };
/** До того как распорядительница сняла чехол: тумба, пульт и стойки под брезентом, вокруг листья и ведро */
const makeCover = (k: Kit) => {
  const [cx, cz] = OPEN_CUSHION, [dx, dz] = OPEN_DESK; k.box('canvasG', W(cx), G.h + 0.595, cz, 0.7, 1.15, 0.7); k.box('canvasG', W(dx), G.h + 0.615, dz, 1.42, 1.19, 0.82);
  k.box('canvasG', X0, G.h + 0.68, R.z, R.x * 2 + 0.4, 1.36, 0.3);
};
/** Прожектор на мачте: корпус, линза, козырёк */
const makeLamp = (k: Kit, s: number) => { const x = X0 + s * (G.mast - 0.6), z = ZB + 0.42; k.cyl('dark', x, 4.12, z, 0.24, 0.42, 0.19, 18, [Math.PI / 2 + 0.55, 0, 0]); k.cyl('steel', x, 4.0, z + 0.2, 0.26, 0.05, 0.26, 18, [Math.PI / 2 + 0.55, 0, 0]); k.box('dark', x, 4.32, z + 0.2, 0.4, 0.02, 0.24); };
const lamp1 = (k: Kit) => makeLamp(k, -1), lamp2 = (k: Kit) => makeLamp(k, 1);
const makeLens = (s: number) => (k: Kit) => k.cyl('lampN', X0 + s * (G.mast - 0.6), 3.98, ZB + 0.66, 0.21, 0.03, 0.21, 18, [Math.PI / 2 + 0.55, 0, 0]), lens1 = makeLens(-1), lens2 = makeLens(1);
/** Гирлянда бригады Кости: от мачты к мачте и к краям настила */
const makeGarland = (k: Kit) => { for (let i = 0; i <= 22; i++) { const u = i / 22 * 2 - 1, x = X0 + u * (G.mast - 0.15), y = G.mastH - 0.35 - (1 - u * u) * 0.55; k.sphere(i % 3 ? 'lampN' : i % 2 ? 'goldN' : 'redN', x, y, ZB + 0.4, 0.05); if (i < 22) k.box('dark', x + 0.25, y + 0.05, ZB + 0.4, 0.5, 0.012, 0.012); } };
/** Счётный пост: стол, стул, книга, табло на столбе; шкаф датчика у стены */
function makeCount(k: Kit) {
  const [x, z] = COUNT_DESK, X = W(x); k.box('planks', X, 0.76, z, 1.6, 0.06, 0.78); for (const s of [-1, 1]) k.box('teal', X + s * 0.66, 0.37, z, 0.24, 0.72, 0.66);
  k.box('cream', X - 0.2, 0.81, z, 0.42, 0.04, 0.3); k.box('dark', X + 0.42, 0.86, z + 0.05, 0.24, 0.14, 0.2); k.cyl('steel', X + 0.42, 0.95, z + 0.05, 0.03, 0.06, 0.03, 10); k.cyl('white', X - 0.62, 0.84, z - 0.1, 0.05, 0.1, 0.06, 14);
  const px = X + 1.6; for (const s of [-1, 1]) k.cyl('steel', px, 1.35, z + s * 0.62, 0.05, 2.7, 0.05, 10); k.box('dark', px, 2.15, z, 0.16, 0.86, 1.44); k.box('gold', px, 2.6, z, 0.2, 0.05, 1.5);
  const [bx, bz] = COUNT_BOX, B = W(bx); k.box('steel', B, 0.88, bz, 0.36, 1.6, 0.76); k.box('dark', B, 0.05, bz, 0.4, 0.1, 0.8); k.box('dark', B - 0.19, 1.15, bz, 0.02, 0.7, 0.56); k.cyl('gold', B - 0.21, 1.1, bz + 0.12, 0.1, 0.05, 0.1, 16, [0, 0, Math.PI / 2]); k.box('red', B - 0.205, 1.35, bz - 0.15, 0.02, 0.05, 0.2);
}
/** Союз: штабель мешков с зерном и стол раздачи у помоста */
const makeUnion = (k: Kit) => { for (let i = 0; i < 9; i++) k.box('canvasG', X0 - 8.4 + (i % 3) * 0.75, 0.2 + Math.floor(i / 3) * 0.36, G.z + 1.6 + (Math.floor(i / 3) % 2) * 0.12, 0.68, 0.34, 0.46, (i % 2 - 0.5) * 0.12); k.box('planks', X0 - 7.6, 0.78, G.z + 2.9, 2, 0.06, 0.7); for (const s of [-1, 1]) k.box('planks', X0 - 7.6 + s * 0.85, 0.38, G.z + 2.9, 0.08, 0.76, 0.6); };
/** Тёмный город: свечи в банках по кромке настила */
const CANDLES: [number, number][] = [[-5.4, ZF - 0.3], [-3.9, ZF - 0.25], [-2.6, ZF - 0.3], [2.7, ZF - 0.28], [4.1, ZF - 0.25], [5.5, ZF - 0.3], [-0.6, ZF - 0.7], [0.8, ZF - 0.65]];
const makeCandles = (k: Kit) => { for (const [x, z] of CANDLES) { k.cyl('glass', W(x), G.h + 0.07, z, 0.05, 0.14, 0.05, 10); k.cyl('cream', W(x), G.h + 0.05, z, 0.025, 0.1, 0.025, 8); k.sphere('goldN', W(x), G.h + 0.13, z, 0.018); } };

const BANNER: Record<OpeningEnding | '', [text: string, sub: string]> = {
  '': ['ТОРЖЕСТВЕННОЕ ОТКРЫТИЕ', '23 октября 2077 года · 9:47'], director: ['ВЫСТАВКА ОТКРЫТА', 'ЗАВТРА — ЭТО МЫ'], free: ['ВХОД СВОБОДНЫЙ', 'БЕЗ БИЛЕТОВ · БЕЗ СЧЁТЧИКОВ'], union: ['СОЮЗ ЮЖНЫХ ОБЩИН', 'ПОРЯДОК И ХЛЕБ · С 21:00 ПО ДОМАМ'],
  families: ['СОВЕТ АРЕНДАТОРОВ', 'ВХОД 200 КРЫШЕК · УЛЫБКА БЕСПЛАТНО'], revolution: ['ПРОСПЕКТ НАШ', 'моем сами, гуляем сами'], blackout: ['САНИТАРНЫЙ ДЕНЬ', ''],
};
const drawCount = (c: HTMLCanvasElement, n: number) => { const g = c.getContext('2d')!; g.fillStyle = PAL.rustDark; g.fillRect(0, 0, 512, 256); g.fillStyle = PAL.neonTeal; g.font = '700 34px Oswald, sans-serif'; g.textAlign = 'center'; g.fillText('НАС УЖЕ', 256, 52);
  const d = String(n).padStart(7, '0'); for (let i = 0; i < 7; i++) { const x = 20 + i * 68; g.fillStyle = PAL.navy; g.fillRect(x, 80, 60, 112); g.fillStyle = PAL.vaultYellow; g.font = '700 76px monospace'; g.fillText(d[i], x + 30, 162); } g.fillStyle = PAL.cream; g.font = '400 26px Oswald, sans-serif'; g.fillText('каждый щелчок — человек', 256, 232); };

/** Табло счётчицы: цифры догоняют счёт на глазах, со щелчками */
function Tablo() {
  const { c, tex, mat } = useMemo(() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return { c, tex, mat: new THREE.MeshBasicMaterial({ map: tex, toneMapped: true }) }; }, []);
  const shown = useRef(-1), next = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.08;
    const want = Number(net.legends.flags.visitors_count ?? ZAVTRA.startVisitors); if (want === shown.current) return;
    const d = Math.hypot(net.me.x - W(COUNT_DESK[0]), net.me.z - COUNT_DESK[1]);
    if (shown.current < 0 || d > 60) shown.current = want; else { const left = want - shown.current; shown.current += Math.sign(left) * Math.max(1, Math.ceil(Math.abs(left) / 14)); if (Math.random() < 0.5) sfx('clank', d, 0, 0.25, 1.8); }
    drawCount(c, shown.current); tex.needsUpdate = true;
  });
  return <mesh position={[W(COUNT_DESK[0]) + 1.51, 2.15, COUNT_DESK[1]]} rotation-y={-Math.PI / 2} material={mat} raycast={() => {}}><planeGeometry args={[1.36, 0.72]} /></mesh>;
}

const still = (x: number, z: number, yaw: number, anim: Shopper['anim'] = 'idle'): Shopper => ({ x: W(x), z, yaw, anim });
const GROUP: [number, number][] = [[-1.5, 0.7], [-0.6, 1.5], [0.9, 1.3], [1.7, 0.5]];
const SOUTH = SOUTH_STOPS.map(([[x, z], yaw]) => GROUP.map(([a, b], i) => still(x + a, z + b, yaw + (i % 2 ? 0.4 : -0.3), i % 2 ? 'talk' : 'idle')));
const GORA = [[-3.2, 4.6], [-2.1, 5.4], [-3.6, 6], [-1.3, 4.5]].map(([a, b], i) => still(PLATEAU.tolkuchka.x + a, PLATEAU.tolkuchka.z + b, i * 1.7, i % 2 ? 'talk' : 'idle'));
/** Кто потом гуляет у помоста: Сто первый после свободного входа, часовые Союза, жители со свечами */
const AFTER: Partial<Record<OpeningEnding, Shopper[]>> = {
  free: [still(-4.5, 51, 0.6, 'talk'), still(-3.6, 51.8, -2.4), still(3.4, 50.6, -0.8, 'talk'), still(2.6, 51.4, 2.2), still(8.6, 47.5, -1.2), still(-9.4, 48.6, 1.4, 'talk')],
  revolution: [still(-3, 43.6, 0.2, 'talk'), still(-1.2, 43.8, -0.4), still(1.6, 44, 0.3, 'talk'), still(-4.6, 51, 0.6, 'talk'), still(-3.6, 51.8, -2.4), still(5.4, 50.2, -0.8)],
  union: [still(-7.6, 46.4, 0), still(-7.2, 49.4, Math.PI), still(-6.4, 50, Math.PI), still(-5.6, 50.5, Math.PI), still(7.4, 48.4, 0)],
  blackout: [still(-3.4, 49.2, Math.PI), still(-1.6, 49.6, Math.PI), still(2.2, 49.3, Math.PI, 'talk'), still(3.8, 49.8, 2.7)],
};

/** Конфетти над помостом: 160 листков одним экземпляром, 25 с после ножниц */
function Confetti() {
  const N = 160, t = useRef(0), im = useRef<THREE.InstancedMesh>(null!), o = useMemo(() => new THREE.Object3D(), []), M = useMemo(() => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), []);
  const p = useMemo(() => Array.from({ length: N }, (_, i) => { const r = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }; return { x: (r(1) - 0.5) * 15, z: G.z + 1 + r(2) * 9, y: 6 + r(3) * 12, v: 0.7 + r(4) * 0.6, w: r(5) * 6 }; }), []);
  useFrame((_, dt) => { t.current += dt; p.forEach((q, i) => { const y = Math.max(0.03, q.y - q.v * t.current); o.position.set(X0 + q.x + Math.sin(t.current + q.w) * 0.3, y, q.z); o.rotation.set(y > 0.04 ? t.current * 3 + q.w : Math.PI / 2, q.w, y > 0.04 ? t.current * 2 : 0); o.updateMatrix(); im.current.setMatrixAt(i, o.matrix); if (!im.current.userData.c) im.current.setColorAt(i, new THREE.Color([PAL.coral, PAL.vaultYellow, PAL.teal, PAL.cream][i % 4])); }); im.current.userData.c = true; im.current.instanceMatrix.needsUpdate = true; });
  return <instancedMesh ref={im} args={[undefined, M, N]} frustumCulled={false} raycast={() => {}}><planeGeometry args={[0.09, 0.05]} /></instancedMesh>;
}

function Crowd() {
  const up = useRef(0), cheer = useMemo(() => () => up.current, []), here = (id: string) => id === 'city' ? true : id === 'slum' ? !!(flagOn('z14_guest_101') || flagOn('z14_storm')) : id === 'shop' ? net.legends.flags.shop_freed === true : !!flagOn('z14_guest_union');
  const [sets, setSets] = useState('city'), next = useRef(0);
  useFrame(({ clock }, dt) => {
    up.current = THREE.MathUtils.damp(up.current, flagOn('z14_done') && !flagOn('z14_blackout') && !flagOn('z14_families') ? 1 : 0, 3, dt);
    if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.4; const s = ['city', 'slum', 'shop', 'union'].filter(here).join(); if (s !== sets) setSets(s);
  });
  return <>{OPEN_CROWD.map(([x, z, set], i) => sets.split(',').includes(set) && <One key={i} i={i + 60} q={still(x, z, Math.PI + Math.atan2(-x, 14) * -0.5, i % 5 ? 'idle' : 'talk')} cheer={cheer} look={set === 'city' ? cityLook(i * 3) : undefined} city={set === 'city'} />)}</>;
}

/** Всё вместе. Стоит в Plateau.tsx рядом с рингом Ямы */
export function OpeningScene() {
  const near = useHere(() => inPlateau(net.me.x) && Math.hypot(net.me.x - X0, net.me.z - G.z) < 90), arch = useHere(() => inPlateau(net.me.x) && Math.abs(net.me.z - 118) < 80);
  const [f, setF] = useState<Record<string, boolean>>({}), next = useRef(0), sig = useRef(''), key = useRef<THREE.PointLight>(null!), fill = useRef<THREE.PointLight>(null!), lens = useRef<THREE.Group>(null!), eye = useRef<THREE.Mesh>(null!);
  const lampM = useMemo(() => ({ red: new THREE.MeshStandardMaterial({ color: PAL.danger, emissive: PAL.danger, emissiveIntensity: 2.4 }), off: MT().dark, green: new THREE.MeshStandardMaterial({ color: PAL.radGreen, emissive: PAL.radGreen, emissiveIntensity: 1.6 }) }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, lit = !!flagOn('z14_light') && !flagOn('z14_blackout'), low = flagOn('z14_dim') ? 0 : flagOn('z14_flicker') ? (Math.sin(t * 19) * Math.sin(t * 7.3) > 0 ? 0.9 : 0.12) : 1;
    key.current.intensity = fill.current.intensity = lit ? 22 * low : 0; if (lens.current) lens.current.visible = lit && low > 0.5;
    eye.current.material = flagOn('z12_heard') && !flagOn('z12_last') && !flagOn('z12_done') ? flagOn('z12_eye') ? lampM.red : lampM.green : lampM.off;
    if (t < next.current) return; next.current = t + 0.25;
    const w: Record<string, boolean> = { cover: !flagOn('z14_heard') && !flagOn('z14_done'), l1: !!flagOn('z14_lamp1'), l2: !!flagOn('z14_lamp2'), crew: !!flagOn('z14_crew'), take: !!flagOn('z14_scissors') || !!flagOn('z14_done'), done: !!flagOn('z14_done'), run: !!(flagOn('z14_run')),
      s1: !!flagOn('z12_heard') && !flagOn('z12_s2'), s2: !!flagOn('z12_s2') && !flagOn('z12_s3'), s3: !!flagOn('z12_s3') && !flagOn('z12_south'), gora: !!flagOn('z12_heard') && !flagOn('z12_gora') && !flagOn('z12_done') };
    for (const e of OPENING_ENDINGS) w[e] = !!flagOn(`z14_${e}`);
    const s = JSON.stringify(w); if (s !== sig.current) { sig.current = s; setF(w); }
  });
  const end = OPENING_ENDINGS.find(e => f[e]) ?? '', [text, sub] = BANNER[end], party = f.run && f.done && end !== 'blackout';
  return <group name="opening">
    <Built make={makeStage} /><Built make={makeCount} /><Tablo />
    <mesh ref={eye} position={[W(COUNT_BOX[0]) - 0.1, 1.78, COUNT_BOX[1]]}><sphereGeometry args={[0.07, 12, 8]} /></mesh>
    {f.cover && <Built make={makeCover} />}{!f.cover && (f.done && end !== 'blackout' && end !== 'free' ? <Built make={makeCutRibbon} /> : <Built make={makeRibbon} />)}{!f.cover && !f.take && <Built make={makeScissors} />}
    {f.l1 && <Built make={lamp1} />}{f.l2 && <Built make={lamp2} />}<group ref={lens} visible={false}>{f.l1 && <Built make={lens1} />}{f.l2 && <Built make={lens2} />}{f.crew && <Built make={makeGarland} />}</group>
    <pointLight ref={key} position={[X0 - 4, 3.4, ZB + 2.6]} color={PAL.lampStage} distance={20} decay={1.5} intensity={0} /><pointLight ref={fill} position={[X0 + 4, 3.4, ZB + 2.6]} color={PAL.lampSoft} distance={20} decay={1.5} intensity={0} />
    <Sign key={text} text={text} sub={sub || undefined} pos={[X0, 4.72, ZB + 0.37]} w={9.6} color={end === 'blackout' ? PAL.steel : PAL.vaultYellow} bg={end === 'revolution' ? PAL.coral : PAL.navy} />
    {end === 'union' && <Built make={makeUnion} />}{end === 'blackout' && <><Built make={makeCandles} /><pointLight position={[X0, 0.9, ZF - 0.4]} color={PAL.lampFire} intensity={7} distance={10} decay={1.7} /></>}
    {near && f.run && <Crowd />}{near && party && <Confetti />}
    {near && !f.run && end && AFTER[end]?.map((q, i) => <One key={`${end}${i}`} i={i + 90} q={q} />)}
    {arch && ([f.s1, f.s2, f.s3] as boolean[]).map((on, s) => on && SOUTH[s].map((q, i) => <One key={`s${s}${i}`} i={i + 110} q={q} />))}{arch && f.gora && GORA.map((q, i) => <One key={`g${i}`} i={i + 120} q={q} />)}
  </group>;
}
