// Отделка Убежища 67 (уровни 1–3): стеновые панели, рёбра, потолки, трубы, свет, пропы и видимые переходы между уровнями.
// Ориентир — настоящие бункеры холодной войны: двухцветная покраска (тёмный низ, светлый верх), стальные рёбра, трубы и кабели по стенам,
// лампы в клетках, разметка на полу, толстая гермодверь; серверная — машинный зал 60-х: фальшпол, шкафы с лентами, пульт оператора.
// Столкновения — packages/shared/src/world.ts. Здесь всё неподвижное собирается в один меш на материал; лучи камеры и пуль его не видят,
// для них — невидимые простые коробки (Colliders).
import { PAL } from './style/palette';
import { wear } from './style/wear';
import { thin } from './style/thin';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WC_WHERE, whereOf } from './wcWhere';
import { adaptSegments, bySize, trimFar } from './geoDetail';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD, RIDES, S, alarmOn, levelAt, type Box, type M00Door } from '@db/shared';
import { net } from './net';
import { RoomPips } from './PipProp';
import { Inst, type P } from './Surface';
import { pbr } from './pbr';
import { lampOf } from './lights';
import { at } from './Soundscape';
import { combatUI } from './combat';
import { jobK } from './char/work';
import { Fire, makeBlasts, type Hearth } from './Fire';
import { Reactor, CargoSign, cab } from './Reactor';
import { registerCamHeader } from './cameraCollide';

const noRay = () => {};
const FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';

// ——— материалы ———
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Масляное пятно: кляксы, гуще к середине, край рваный */
const blot = () => canvas(256, 256, g => {
  const h = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i < 90; i++) { const a = h(i) * 6.28, r = h(i + 200) ** 0.7 * 84, s = (1 - r / 128) * 34 * (0.4 + h(i + 400)), x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.34)'); q.addColorStop(0.7, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
}, false);
/** Колея: след протектора поперёк ленты, местами стёрт */
const rutMap = () => canvas(64, 512, g => {
  const h = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
  for (let y = 0; y < 512; y += 8) { const k = Math.max(0, 0.15 + 0.85 * Math.sin(y / 512 * 6.28 + 1) ** 2 - h(y) * 0.35), m = 4 + h(y + 3) * 9; g.fillStyle = `rgba(255,255,255,${(k * 0.45).toFixed(2)})`; g.fillRect(m, y, 64 - m * 2, 8); g.fillStyle = `rgba(255,255,255,${(k * 0.6).toFixed(2)})`; g.fillRect(m + 3, y + 1, 26 - m, 4); g.fillRect(36, y + 3, 26 - m, 4); }
});
let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
/** Крашеный металл: выцветшие пятна, подтёки, сколы до грунта и ржавчины по кромкам листов, царапины; seam — шаг стыков, доля плитки */
const paint = (base: string, seams: number[] = []) => canvas(1024, 1024, g => {
  const N = 1024; g.fillStyle = base; g.fillRect(0, 0, N, N);
  const blob = (x: number, y: number, r: number, c: string) => { for (const ox of x < r ? [0, N] : x > N - r ? [0, -N] : [0]) for (const oy of y < r ? [0, N] : y > N - r ? [0, -N] : [0]) { const a = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); a.addColorStop(0, c); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } };
  for (let i = 0; i < 130; i++) blob(rnd() * N, rnd() * N, 40 + rnd() * 170, `rgba(${rnd() < 0.5 ? '0,0,0' : '255,250,235'},${0.03 + rnd() * 0.045})`);
  for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${rnd() < 0.55 ? '0,0,0' : '255,255,255'},${rnd() * 0.055})`; g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 3, 1 + rnd() * 2); }
  for (let i = 0; i < 34; i++) { const x = rnd() * N, y = rnd() * N * 0.75, l = 60 + rnd() * 260, w = 2 + rnd() * 7, a = g.createLinearGradient(0, y, 0, y + l); a.addColorStop(0, `rgba(70,40,18,${0.1 + rnd() * 0.16})`); a.addColorStop(1, 'rgba(70,40,18,0)'); g.fillStyle = a; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w * 0.6, y + l); g.lineTo(x + w * 0.3, y + l); g.fill(); }
  for (let i = 0; i < 110; i++) { g.strokeStyle = `rgba(${rnd() < 0.55 ? '15,15,15' : '255,255,255'},${0.05 + rnd() * 0.13})`; g.lineWidth = 0.7 + rnd() * 1.3; const x = rnd() * N, y = rnd() * N, k = rnd() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * k, y + (rnd() - 0.5) * k * 0.4); g.stroke(); }
  // скол: светлый ободок грунта, внутри ржавчина
  const chip = (x: number, y: number, r: number) => { const pts = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.28, q = r * (0.5 + rnd() * 0.75); return [x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q]; }); for (const [k, c] of [[1.35, 'rgba(206,198,176,.5)'], [1, '#4a3324'], [0.55, '#7a4424']] as [number, string][]) { g.fillStyle = c; g.beginPath(); for (const [px, py] of pts) g.lineTo(x + (px - x) * k, y + (py - y) * k); g.fill(); } };
  for (let i = 0; i < 16; i++) chip(rnd() * N, rnd() * N, 1.5 + rnd() * rnd() * 8);
  for (const s of seams) {
    const x = s * N; blob((x + N - 1) % N, rnd() * N, 120, 'rgba(45,28,14,.16)'); const gr = g.createLinearGradient(x - 26, 0, x + 34, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.45, 'rgba(20,14,8,.3)'); gr.addColorStop(0.55, 'rgba(20,14,8,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 26, 0, 60, N);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, 0, 5, N); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 5, 0, 2.5, N);
    for (let y = 40; y < N; y += 128) for (const dx of [-22, 30]) { const X = x + dx < 0 ? x + dx + N : x + dx; g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(X, y + 3, 8, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.24)'; g.beginPath(); g.arc(X, y, 5.5, 0, 7); g.fill(); const a = g.createLinearGradient(0, y + 6, 0, y + 70); a.addColorStop(0, 'rgba(96,50,20,.34)'); a.addColorStop(1, 'rgba(96,50,20,0)'); if (rnd() < 0.6) { g.fillStyle = a; g.fillRect(X - 3, y + 6, 5, 64); } }
    for (let i = 0; i < 22; i++) chip(x + 8 + rnd() * 10, rnd() * N, 2 + rnd() * 5);
  }
});
/** Рельеф и блеск под краску: швы, заклёпки, вмятины — чтобы листы ловили свет. Общие на все цвета */
const relief = new Map<string, { bumpMap: THREE.Texture; roughnessMap: THREE.Texture }>();
function reliefOf(seams: number[], kind: 'sheet' | 'tile' | 'plain' = 'sheet') {
  const key = kind + seams.join(), hit = relief.get(key); if (hit) return hit; const N = 512;
  const raw = (t: THREE.Texture) => { t.colorSpace = THREE.NoColorSpace; return t; };
  const bumpMap = raw(canvas(N, N, g => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 26; i++) { const r = 14 + rnd() * 60, x = r + rnd() * (N - 2 * r), y = r + rnd() * (N - 2 * r), a = g.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, `rgba(${rnd() < 0.7 ? '0,0,0' : '255,255,255'},${0.06 + rnd() * 0.12})`); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 5000; i++) { const v = rnd() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},.05)`; g.fillRect(rnd() * N, rnd() * N, 2, 2); }
    for (const s of seams) { const x = s * N; g.fillStyle = '#1c1c1c'; g.fillRect(x, 0, 3, N); g.fillStyle = '#9a9a9a'; g.fillRect(x + 3, 0, 9, N); for (let y = 20; y < N; y += 64) for (const dx of [-11, 15]) { const X = x + dx < 0 ? x + dx + N : x + dx, a = g.createRadialGradient(X, y, 0, X, y, 4.5); a.addColorStop(0, '#fff'); a.addColorStop(0.7, '#d8d8d8'); a.addColorStop(1, '#808080'); g.fillStyle = a; g.beginPath(); g.arc(X, y, 4.5, 0, 7); g.fill(); } }
    if (kind === 'tile') { g.strokeStyle = '#151515'; g.lineWidth = 9; g.strokeRect(0, 0, N, N); g.strokeStyle = '#b0b0b0'; g.lineWidth = 4; g.strokeRect(9, 9, N - 18, N - 18); }
  }));
  const roughnessMap = raw(canvas(N, N, g => {
    g.fillStyle = 'rgb(0,200,0)'; g.fillRect(0, 0, N, N); for (let i = 0; i < 70; i++) { const r = 20 + rnd() * 90, x = r + rnd() * (N - 2 * r), y = r + rnd() * (N - 2 * r), a = g.createRadialGradient(x, y, 0, x, y, r), v = rnd() < 0.55 ? 255 : 120; a.addColorStop(0, `rgba(0,${v},0,.32)`); a.addColorStop(1, `rgba(0,${v},0,0)`); g.fillStyle = a; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(0,${rnd() < 0.5 ? 255 : 110},0,.3)`; g.lineWidth = 1 + rnd() * 2; const x = rnd() * N, y = rnd() * N; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 40); g.stroke(); }
  }));
  const r = { bumpMap, roughnessMap }; relief.set(key, r); return r;
}
/** Плитка пола: фаска, крошка, затёртый проход, потёки грязи в швах */
const tileTex = (base: string) => canvas(512, 512, g => {
  const N = 512; g.fillStyle = base; g.fillRect(0, 0, N, N); for (let i = 0; i < 9000; i++) { const v = rnd(); g.fillStyle = v < 0.45 ? `rgba(0,0,0,${rnd() * 0.16})` : v < 0.9 ? `rgba(255,255,255,${rnd() * 0.12})` : `rgba(${rnd() < 0.5 ? '150,110,70' : '90,130,140'},${rnd() * 0.22})`; g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 3, 1 + rnd() * 3); }
  for (let i = 0; i < 14; i++) { const x = rnd() * N, y = rnd() * N, r = 30 + rnd() * 110, a = g.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, `rgba(${rnd() < 0.6 ? '20,16,12' : '230,225,210'},${0.05 + rnd() * 0.08})`); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(0, 0, N, N); }
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${rnd() < 0.6 ? '10,10,10' : '240,240,235'},${0.06 + rnd() * 0.12})`; g.lineWidth = 0.8 + rnd() * 1.6; const x = rnd() * N, y = rnd() * N; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - 0.5) * 120, y + (rnd() - 0.5) * 60, x + (rnd() - 0.5) * 200, y + (rnd() - 0.5) * 90); g.stroke(); }
  for (const [x0, y0, x1, y1] of [[0, 0, 26, 0], [N, 0, N - 26, 0], [0, 0, 0, 26], [0, N, 0, N - 26]]) { const a = g.createLinearGradient(x0, y0, x1, y1); a.addColorStop(0, 'rgba(22,16,10,.55)'); a.addColorStop(1, 'rgba(22,16,10,0)'); g.fillStyle = a; g.fillRect(0, 0, N, N); }
  g.strokeStyle = '#1d2122'; g.lineWidth = 9; g.strokeRect(0, 0, N, N); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2.5; g.strokeRect(7, 7, N - 14, N - 14); for (let i = 0; i < 5; i++) { const q = rnd() * N, r = 4 + rnd() * 10; g.fillStyle = '#24211d'; g.beginPath(); g.arc(rnd() < 0.5 ? 2 : N - 2, q, r, 0, 7); g.fill(); }
});
/** Крашеный лист целиком: цвет, рельеф, блеск. Шероховатость поднята: карта блеска её приглушает */
const sheet = (base: string, seams: number[], o: THREE.MeshStandardMaterialParameters = {}) => std({ map: paint(base, seams), ...reliefOf(seams), bumpScale: 2.4, ...o, roughness: Math.min(1, (o.roughness ?? 0.55) * 1.28) });
const hazard = () => canvas(128, 128, g => { g.fillStyle = '#d9a520'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#17181a'; for (const o of [-128, 0, 128]) { g.beginPath(); g.moveTo(o, 128); g.lineTo(o + 64, 128); g.lineTo(o + 192, 0); g.lineTo(o + 128, 0); g.fill(); } for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(40,30,20,${rnd() * 0.4})`; g.fillRect(rnd() * 128, rnd() * 128, 3, 2); } });
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
/** копия pbr() другого цвета; clone() не переносит шейдерные добавки — износ ставится заново */
const tinted = (m: THREE.MeshStandardMaterial, color: string, o: THREE.MeshStandardMaterialParameters = {}) => { const c = m.clone(); c.color.set(color); c.vertexColors = true; c.setValues(o); if (m.userData.wear) wear(c, m.userData.wear, { local: m.userData.wearLocal }); return c; };

/** Краски, общие для чистых стен убежища и облезлых — в посёлках */
const C = { cream: '#b7ae97', blue: '#38597a', teal: '#2a5661', lime: '#efe6cf', mint: '#a9cfc0', roofR: '#b5503a', roofB: '#3a7f8c' };
/** Под открытым небом те же стены и крыши берут выветренную текстуру; в убежище и во сне 163 — чистые */
const OUTDOOR: Partial<Record<string, string>> = { lime: 'limeOut', mint: 'mintOut', cream: 'creamOut', teal: 'tealOut', blue: 'blueOut', wood: 'woodOut', roofR: 'roofROut', roofB: 'roofBOut', rib: 'ribOut', orange: 'orangeOut' };
/** Сон 163: лагерь только что покрасили. Штукатурка, доски и черепица без сколов, клёпки и потёков — подмену видно, лишь когда сон трещит */
const DREAM: Partial<Record<string, string>> = { lime: 'limeNew', mint: 'mintNew', white: 'limeNew', wood: 'woodNew', roofR: 'roofRNew', roofB: 'roofBNew', orange: 'orangeNew' };
/** Ровная свежая краска: цвет — свой, от штукатурки только тихое зерно в рельефе (карта цвета давала пятна, похожие на плесень) */
const freshPaint = (c: string) => { const q = pbr('white_stucco_02', 2.4, { wear: false }); return std({ color: c, roughness: 0.82, metalness: 0, normalMap: q.normalMap, normalScale: new THREE.Vector2(0.18, 0.18) }); };
function makeMats() {
  return {
    cream: sheet(C.cream, [0], { metalness: 0.15, roughness: 0.6 }), blue: sheet(C.blue, [0], { metalness: 0.25, roughness: 0.5 }),
    slab: sheet('#8c8e88', [0], { metalness: 0.05, roughness: 0.86 }),
    tech: sheet('#7d8a88', [0], { metalness: 0.3, roughness: 0.55 }), green: sheet('#3c5a50', [0], { metalness: 0.25, roughness: 0.5 }),
    rib: sheet('#59646c', [], { metalness: 0.55, roughness: 0.45 }), dark: std({ color: '#23282c', metalness: 0.6, roughness: 0.5 }), black: std({ color: '#08090a', metalness: 0.2, roughness: 0.9 }),
    yellow: sheet('#d8a624', [], { metalness: 0.2, roughness: 0.55 }), hazard: std({ map: hazard(), metalness: 0.2, roughness: 0.6 }), red: sheet('#9a2a1e', [], { metalness: 0.3, roughness: 0.5 }),
    copper: std({ color: '#a8643a', metalness: 0.85, roughness: 0.38 }), bronze: std({ color: PAL.bronze, metalness: 0.75, roughness: 0.5 }), pipe: sheet('#7c8a86', [], { metalness: 0.5, roughness: 0.42 }), steel: tinted(pbr('metal_plate', 1, { metal: 1 }), '#8d9499'), steelRound: sheet(PAL.steel, [], { metalness: 0.6, roughness: 0.45 }),
    floorTech: tinted(pbr('metal_plate', 1, { metal: 1 }), '#5d676e', { roughness: 0.85 }), concrete: tinted(pbr('cracked_concrete_wall', 1, { soft: 0.45 }), '#8f8d86'), ceil: std({ map: canvas(512, 512, g => { g.fillStyle = '#7f827c'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '20,20,20'},${rnd() * 0.07})`; g.fillRect(rnd() * 512, rnd() * 512, 3, 3); } for (let i = 0; i < 26; i++) { const x = rnd() * 512, y = rnd() * 512, r = 15 + rnd() * 70, a = g.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, `rgba(80,58,32,${0.05 + rnd() * 0.09})`); a.addColorStop(0.6, 'rgba(80,58,32,.04)'); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(0, 0, 512, 512); } g.strokeStyle = '#3c3f3c'; g.lineWidth = 6; g.strokeRect(0, 0, 256, 256); g.strokeRect(256, 256, 256, 256); g.strokeRect(0, 0, 512, 512); }), roughness: 1, metalness: 0 }),
    // масло и колеи на земле: полупрозрачная наклейка с рваным краем вместо чёрных овалов и лент
    stain: std({ map: blot(), color: PAL.rustDark, transparent: true, opacity: 0.8, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    rut: std({ map: rutMap(), color: PAL.rustDark, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    water: std({ color: PAL.teal, transparent: true, opacity: 0.78, roughness: 0.08, metalness: 0.1 }),
    deck: sheet('#86705f', [0, 0.5], { metalness: 0.08, roughness: 0.92 }), rust: tinted(pbr('rusty_metal_02', 1, { metal: 1 }), '#a39a90'), shutter: tinted(pbr('painted_metal_shutter', 1, { metal: 0.4 }), '#8fa0aa'), wood: std({ map: canvas(512, 512, g => { for (let i = 0; i < 8; i++) { const y = i * 64, l = 26 + rnd() * 9; g.fillStyle = `hsl(${24 + rnd() * 5},${34 + rnd() * 8}%,${l}%)`; g.fillRect(0, y, 512, 64); for (let k = 0; k < 34; k++) { g.strokeStyle = `rgba(${rnd() < 0.65 ? '25,12,4' : '190,140,90'},${0.06 + rnd() * 0.13})`; g.lineWidth = 0.6 + rnd() * 1.6; const yy = y + rnd() * 64; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(170, yy + rnd() * 8 - 4, 340, yy + rnd() * 8 - 4, 512, yy); g.stroke(); } g.fillStyle = 'rgba(10,5,2,.6)'; g.fillRect(0, y, 512, 2.5); g.fillRect((i * 197) % 512, y, 2.5, 64); } }), roughness: 0.62 }), leather: std({ color: '#4a2c1c', roughness: 0.55 }), white: std({ color: '#d9d8cf', roughness: 0.55 }), cloth: thin(tinted(pbr('tarp_canvas', 1), '#3f6391', { roughness: 0.95 }), 0.6),
    pane: std({ color: PAL.lampSoft, emissive: PAL.lampBulb, emissiveIntensity: 0.55, roughness: 0.15 }),   // окна домиков Улицы Счастья: внутри всегда горит
    lamp: std({ color: '#fff6df', emissive: '#ffefc8', emissiveIntensity: 2.4 }), cold: std({ color: '#e8f6ff', emissive: '#bfe4ff', emissiveIntensity: 2.2 }), amber: std({ color: '#ffb347', emissive: '#ff9a20', emissiveIntensity: 2 }), grow: std({ color: '#ffd0ff', emissive: '#d56bff', emissiveIntensity: 1.6 }), sky: std({ color: '#fff2d2', emissive: '#ffe9bd', emissiveIntensity: 2.6 }),
    crateBox: tinted(pbr('plywood', 1), PAL.sand, { roughness: 0.85, vertexColors: false }), doorLeaf: new THREE.MeshStandardMaterial({ map: paint('#6f7c82', [0]), metalness: 0.55, roughness: 0.4 }), prop: new THREE.MeshStandardMaterial({ color: '#8a6a42', roughness: 0.8 }),
    rail: std({ color: '#c9a227', metalness: 0.5, roughness: 0.45 }), leaf: std({ color: '#3f7a3a', roughness: 0.9, side: THREE.DoubleSide }), soil: std({ color: '#2c2018', roughness: 1 }),
    glass: std({ color: '#8fb6c4', transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.1, depthWrite: false }), checker: std({ map: canvas(128, 128, g => { g.fillStyle = '#b9b29e'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#4b5f6b'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(30,25,20,${rnd() * 0.16})`; g.fillRect(rnd() * 128, rnd() * 128, 4, 3); } }), roughness: 0.45, metalness: 0.05 }),
    // кафель 15 см (медотсеки, лаборатории, кухни, бары) и линолеум «под паркет», протёртый на ходу (классы, кабинеты, лавки)
    kafel: tinted(pbr('tile_ceramic', 1), '#d9d6ca'), kafelGrime: tinted(pbr('tile_ceramic', 0.6, { wear: 'stone' }), '#a39b8b', { roughness: 0.85 }) /* кафель в лачугах: мельче, затоптан и в копоти */, lino: tinted(pbr('linoleum_worn', 1), '#d2c4b0', { roughness: 0.9 }),
    tile: std({ map: tileTex('#646b6e'), ...reliefOf([], 'tile'), bumpScale: 2, metalness: 0.15, roughness: 0.72 }),
    crust: std({ map: paint('#b06f2c'), roughness: 0.85 }), teal: sheet(C.teal, [0], { metalness: 0.25, roughness: 0.52 }),
    // Убежище 189 «Чёт-Нечет»: изумрудный низ, винный ковролин, латунь, зелёное сукно
    // лагерь «Утро» (сон 163): побелка, крашеный шифер, берёзы и хвоя; skin — лица спящих в капсулах
    lime: std({ map: paint(C.lime, [0]), metalness: 0, roughness: 0.9 }), mint: std({ map: paint(C.mint, [0]), metalness: 0, roughness: 0.85 }), roofR: std({ map: paint(C.roofR, [0, 0.25, 0.5, 0.75]), metalness: 0.05, roughness: 0.75 }), roofB: std({ map: paint(C.roofB, [0, 0.25, 0.5, 0.75]), metalness: 0.05, roughness: 0.75 }),
    // дома посёлков под открытым небом (Build.dusty): штукатурка облезла до кирпича, крашеные доски шелушатся, профлист в сколах, шифер в лишайнике
    limeNew: freshPaint(C.lime), mintNew: freshPaint(C.mint), roofBNew: freshPaint(C.roofB),
    woodNew: pbr('weathered_planks', 1.6, { color: C.lime, soft: 0.5, wear: false }), roofRNew: pbr('clay_roof_tiles_02', 1.6, { color: C.lime, soft: 0.5, wear: false }), orangeNew: pbr('clay_roof_tiles_02', 1.6, { color: PAL.lampSoft, soft: 0.4, wear: false }),
    // комнаты сельских домов: выгоревшая штукатурка без заклёпок и уличных потёков
    homeLime: freshPaint(PAL.cream), homeMint: freshPaint(PAL.grass),
    limeOut: tinted(pbr('plaster_peeling', 1), C.lime), mintOut: tinted(pbr('plaster_peeling', 1), C.mint), creamOut: tinted(pbr('plaster_peeling', 1), C.cream),
    tealOut: tinted(pbr('wood_painted_peeling', 1), C.teal), blueOut: tinted(pbr('wood_painted_peeling', 1), C.blue), woodOut: tinted(pbr('weathered_planks', 1), PAL.sand),
    roofROut: tinted(pbr('corrugated_painted', 1, { metal: 0.4 }), C.roofR), roofBOut: tinted(pbr('corrugated_painted', 1, { metal: 0.4 }), C.roofB),
    digger: tinted(pbr('paint_chipped_metal', 1, { metal: 0.3 }), PAL.mustard),   // краска землеройной техники: выгоревшая, в сколах
    ribOut: tinted(pbr('slate_corrugated', 1), PAL.concrete), orangeOut: tinted(pbr('clay_roof_tiles_02', 0.8), PAL.cream),
    birch: std({ map: canvas(128, 256, g => { g.fillStyle = '#ece7da'; g.fillRect(0, 0, 128, 256); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(30,28,26,${0.4 + rnd() * 0.5})`; g.fillRect(rnd() * 128, rnd() * 256, 8 + rnd() * 26, 2 + rnd() * 4); } }), roughness: 0.95 }), crown: std({ color: '#6fa544', roughness: 1, flatShading: true }), pine: std({ color: '#3c7440', roughness: 1, flatShading: true }),
    gravel: tinted(pbr('gravel_fine', 1), '#8d8778', { roughness: 1 }), asphaltY: std({ color: '#a08a66', metalness: 0, roughness: 1 }), beach: std({ color: '#cfae74', metalness: 0, roughness: 1 }), skin: std({ color: '#d9b095', roughness: 0.75 }),
    // залы города «Прогресс»: неон, бархат, мрамор, тёмно-синие стены
    lampB: std({ color: '#bdeeff', emissive: '#27b8ff', emissiveIntensity: 2.4 }), lampP: std({ color: '#ffc4e6', emissive: '#ff3fa4', emissiveIntensity: 2.2 }), lampR: std({ color: '#ffb0a0', emissive: '#ff3a20', emissiveIntensity: 1.8 }), lampG: std({ color: '#c8ffd8', emissive: '#2fe07a', emissiveIntensity: 1.6 }),
    navy: std({ map: paint('#1c2a52', [0]), metalness: 0.2, roughness: 0.6 }), velvet: std({ map: paint('#7a1828'), metalness: 0, roughness: 0.95 }), carpetB: std({ map: paint('#2a3364'), metalness: 0, roughness: 1 }), carpetR: std({ map: paint('#6a1c26'), metalness: 0, roughness: 1 }),
    marble: std({ map: canvas(512, 512, g => { g.fillStyle = '#d9d2c2'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '120,104,88' : '255,252,244'},${0.1 + rnd() * 0.2})`; g.lineWidth = 0.6 + rnd() * 2.4; g.beginPath(); let x = rnd() * 512, y = rnd() * 512; g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x += (rnd() - 0.5) * 160, y += rnd() * 90); g.stroke(); } g.strokeStyle = 'rgba(70,58,46,.5)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512); }), metalness: 0.1, roughness: 0.3 }),
    emerald: std({ map: paint('#1d4f40', [0]), metalness: 0.2, roughness: 0.55 }), wine: std({ map: paint('#4a1c24', [0]), metalness: 0.05, roughness: 0.85 }),
    gold: std({ color: '#d9ab3f', metalness: 0.8, roughness: 0.35 }), felt: std({ map: paint('#175442', [0]), metalness: 0, roughness: 0.95 }), orange: std({ map: paint('#e88234'), metalness: 0.2, roughness: 0.5 }), sand: std({ map: paint('#c9bfa6', [0]), metalness: 0.1, roughness: 0.66 }), burlap: thin(tinted(pbr('tarp_canvas', 0.6), '#8f7a52', { roughness: 0.96 }), 0.35), hay: std({ map: paint('#b08a3a', [0]), roughness: 1 }),
    grate: std({ map: canvas(128, 128, g => { g.fillStyle = '#50585c'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#0a0c0d'; for (let x = 6; x < 128; x += 16) for (let y = 4; y < 128; y += 32) g.fillRect(x, y, 9, 24); }), metalness: 0.6, roughness: 0.5 }),
  };
}
let mats: ReturnType<typeof makeMats> | null = null;
export const M = () => mats ??= makeMats();
const plain = new Map<string, THREE.Material>();
/** Те же краски для отдельных мешей: у них нет цвета вершин, и без этой копии они выходят чёрными */
export const MP = () => new Proxy({} as ReturnType<typeof makeMats>, { get: (_, k: string) => { let m = plain.get(k); if (!m) { m = (M() as any)[k] as THREE.Material; if (m.vertexColors) { m = m.clone(); m.vertexColors = false; } plain.set(k, m); } return m; } });
export type Mat = keyof ReturnType<typeof makeMats>;
export type V3 = [number, number, number];

/** Сборщик неподвижной геометрии: сотни коробок и труб → один меш на материал */
/** Размер плитки текстуры, м: как у Build.box */
export const tileOf = (mat: Mat) => mat === 'wood' ? 1.4 : mat === 'hazard' ? 0.5 : 2;
/** UV в метрах для коробки в её собственных осях (у Local: предметы через on()) */
export function boxUV(g: THREE.BufferGeometry, unit: number) {
  const n = g.attributes.normal, p = g.attributes.position, t = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); t.setXY(i, (ax > 0.5 ? p.getZ(i) : p.getX(i)) / unit, (ay > 0.5 ? p.getZ(i) : p.getY(i)) / unit); }
  return g;
}
/** UV в метрах для цилиндра: бок — по окружности и образующей, торцы — по x/z (ox, oz — сдвиг, чтобы соседние торцы не повторялись) */
export function cylUV(g: THREE.CylinderGeometry, r: number, r2: number, h: number, unit: number, ox = 0, oz = 0) {
  const t = g.attributes.uv as THREE.BufferAttribute, p = g.attributes.position, idx = g.index!, side = g.groups[0], onSide = new Uint8Array(t.count);
  for (let j = side.start; j < side.start + side.count; j++) onSide[idx.getX(j)] = 1;
  const around = Math.PI * (r + r2), slant = Math.hypot(h, r - r2);
  for (let i = 0; i < t.count; i++) t.setXY(i, onSide[i] ? t.getX(i) * around / unit : (p.getX(i) + ox) / unit, onSide[i] ? t.getY(i) * slant / unit : (p.getZ(i) + oz) / unit);
  return g;
}
/** UV в метрах для шара */
export function ballUV(g: THREE.SphereGeometry, r: number, unit: number) {
  const t = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * 2 * Math.PI * r / unit, t.getY(i) * Math.PI * r / unit); return g;
}

export class Build {
  private parts = new Map<Mat, THREE.BufferGeometry[]>();
  private where = new Map<Mat, string[]>();
  private softs = new Map<Mat, boolean[]>();
  /** top — высота потолка: у пола и под потолком стены темнее (грязь и тень в углах) */
  constructor(private top = 0) {}
  /** Пыль пустоши: краска тусклее и теплее, у земли грязнее */
  dusty = false; /** свежая краска сна 163 */ fresh = false;
  /** Мягкое (бельё на верёвке, занавеска, брезентовый полог): тело его раздвигает, столкновения нет — проверка мира не ищет у него коробку */
  soft = false;
  add(mat: Mat, g: THREE.BufferGeometry, pos: V3, rot: V3 = [0, 0, 0]) {
    // рифлёный лист годится для плоских листов; на трубе, кольце и шаре его рисунок ложится чешуёй и читается как мятый чёрный мешок (кадр стенда 22-44)
    if (mat === 'steel' && g.type !== 'BoxGeometry') mat = 'steelRound';
    if (this.dusty) mat = (OUTDOOR[mat] ?? mat) as Mat; else if (this.fresh) mat = (DREAM[mat] ?? mat) as Mat;
    g = adaptSegments(g);
    // UV в метрах для цилиндров и шаров — уже после упрощения сетки, оно пересоздаёт геометрию (коробки размечают box и Local.box)
    const gp = (g as THREE.CylinderGeometry | THREE.SphereGeometry).parameters as Record<string, number> | undefined;
    if (g.type === 'CylinderGeometry' && gp) cylUV(g as THREE.CylinderGeometry, gp.radiusBottom, gp.radiusTop, gp.height, tileOf(mat), pos[0], pos[2]);
    else if (g.type === 'SphereGeometry' && gp) ballUV(g as THREE.SphereGeometry, gp.radius, tileOf(mat));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const p = g.attributes.position, c = new Float32Array(p.count * 3), shade = this.top && !/lamp|cold|amber|grow|sky/.test(mat);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = shade ? 0.62 + 0.38 * THREE.MathUtils.smoothstep(y, -0.05, 0.9) - 0.3 * THREE.MathUtils.smoothstep(y, this.top - 0.9, this.top + 0.1) : 1; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
    if (this.dusty && !/lamp|cold|amber|grow|glass/.test(mat)) { const v = 0.86 + 0.14 * Math.abs(Math.sin(pos[0] * 12.9 + pos[2] * 78.2 + pos[1] * 3.7)); for (let i = 0; i < p.count; i++) { const g0 = 0.74 + 0.26 * THREE.MathUtils.smoothstep(p.getY(i), 0, 1.1), k = v * g0; c[i * 3] *= 0.74 * k; c[i * 3 + 1] *= 0.62 * k; c[i * 3 + 2] *= 0.5 * k; } }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const ng = g.index ? g.toNonIndexed() : g; ng.deleteAttribute('uv1');
    if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat)!.push(ng);
    if (WC_WHERE()) { if (!this.where.has(mat)) { this.where.set(mat, []); this.softs.set(mat, []); } this.where.get(mat)!.push(whereOf(new Error().stack)); this.softs.get(mat)!.push(this.soft); }
    return this;
  }
  /** Пятно на земле поперечником 2r: масло, сажа */
  stain(x: number, y: number, z: number, r: number) { return this.add('stain', new THREE.PlaneGeometry(r * 2.4, r * 2.1), [x, y, z], [-Math.PI / 2, (x * 7 + z * 3) % 6.28, 0]); }
  /** Кустик на грядке: стебель и листья в разные стороны вместо шара на палочке; h — высота, fruit — плоды среди листьев */
  sprout(x: number, y: number, z: number, h: number, fruit?: Mat, n = 6) {
    const q = Math.abs(Math.sin(x * 12.9 + z * 78.2)); this.box('leaf', x, y + h * 0.45, z, 0.018, h * 0.9, 0.018);
    for (let k = 0; k < n; k++) { const a = q * 6.28 + k * 2.4, t = (k + 0.6) / n, l = h * (0.62 - t * 0.3), up = 0.35 + t * 0.7; this.box(k % 3 ? 'leaf' : 'pine', x + Math.sin(a) * l * 0.42, y + h * (0.22 + t * 0.62), z + Math.cos(a) * l * 0.42, l * 0.42, 0.006, l, [-up, a, 0]); }
    if (fruit) for (const k of [0, 1]) this.sphere(fruit, x + Math.sin(q * 9 + k * 3) * h * 0.2, y + h * (0.4 + k * 0.2), z + Math.cos(q * 9 + k * 3) * h * 0.2, 0.045);
    return this;
  }
  /** Грани уже поставленных коробок: «ось+сторона+координата» → прямоугольники. Две разные краски в одной плоскости мерцают при движении камеры */
  private faces = new Map<string, [at: number, u0: number, u1: number, v0: number, v1: number, mat: Mat][]>();
  /** Если грань ложится в плоскость чужой — вынести её на 5 мм наружу */
  private lift(mat: Mat, axis: number, side: number, at: number, u0: number, u1: number, v0: number, v1: number) {
    const key = (a: number) => `${axis}${side}${Math.round(a * 100)}`, hit = (a: number) => [-0.01, 0, 0.01].some(o => this.faces.get(key(a + o))?.some(f => (f[5] !== mat || this.dusty) && Math.abs(f[0] - a) < 0.0035 && Math.min(u1, f[2]) - Math.max(u0, f[1]) > 0.02 && Math.min(v1, f[4]) - Math.max(v0, f[3]) > 0.02));
    let a = at; for (let i = 0; i < 8 && hit(a); i++) a += side * 0.005;
    const k = key(a), l = this.faces.get(k); if (l) l.push([a, u0, u1, v0, v1, mat]); else this.faces.set(k, [[a, u0, u1, v0, v1, mat]]); return a;
  }
  /** Коробка с текстурой в метрах; uv — размер плитки, м. Высокие грани режутся по высоте, чтобы затенение было плавным */
  box(mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number, rot?: V3, uv = 2) {
    if (mat === 'hazard') uv = 0.5; if (mat === 'wood') uv = 1.4;
    if (!rot || !(rot[0] || rot[1] || rot[2])) {
      const X0 = x - w / 2, X1 = x + w / 2, Y0 = y - h / 2, Y1 = y + h / 2, Z0 = z - d / 2, Z1 = z + d / 2;
      const x0 = this.lift(mat, 0, -1, X0, Y0, Y1, Z0, Z1), x1 = this.lift(mat, 0, 1, X1, Y0, Y1, Z0, Z1), z0 = this.lift(mat, 2, -1, Z0, X0, X1, Y0, Y1), z1 = this.lift(mat, 2, 1, Z1, X0, X1, Y0, Y1), y1 = this.lift(mat, 1, 1, Y1, X0, X1, Z0, Z1), y0 = h > 0.06 && Y0 > 1.8 ? this.lift(mat, 1, -1, Y0, X0, X1, Z0, Z1) : Y0;
      x = (x0 + x1) / 2; w = x1 - x0; y = (y0 + y1) / 2; h = y1 - y0; z = (z0 + z1) / 2; d = z1 - z0;
    }
    const g = new THREE.BoxGeometry(w, h, d, 1, h > 1.2 ? Math.min(8, Math.ceil(h / 0.6)) : 1, 1), n = g.attributes.normal, p = g.attributes.position, t = g.attributes.uv;
    const ox = rot ? 0 : x, oy = rot ? 0 : y, oz = rot ? 0 : z;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), X = p.getX(i) + ox, Y = p.getY(i) + oy, Z = p.getZ(i) + oz; t.setXY(i, (ax > 0.5 ? Z : X) / uv, (ay > 0.5 ? Z : Y) / uv); }
    return this.add(mat, g, [x, y, z], rot);
  }
  /** Цилиндр; UV в метрах ставит add(): раньше они шли 0..1 на всю деталь — пятно гравия r 2.6 м брало треть текстуры, а тонкая труба сжимала её в кашу */
  cyl(mat: Mat, x: number, y: number, z: number, r: number, h: number, rot?: V3, r2 = r, seg = 14) { return this.add(mat, new THREE.CylinderGeometry(r2, r, h, seg), [x, y, z], rot); }
  /** Труба вдоль x или z между двумя точками, с хомутами */
  pipe(mat: Mat, x0: number, z0: number, x1: number, z1: number, y: number, r = 0.07, clamps = true) {
    const len = Math.hypot(x1 - x0, z1 - z0), alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rot: V3 = alongX ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];
    this.cyl(mat, cx, y, cz, r, len, rot, r, 12);
    if (clamps) for (let a = 0.8; a < len; a += 2.4) { const k = a / len - 0.5; this.cyl('dark', cx + (x1 - x0) * k, y, cz + (z1 - z0) * k, r * 1.28, 0.07, rot, r * 1.28, 12); }
    return this;
  }
  sphere(mat: Mat, x: number, y: number, z: number, r: number) { return this.add(mat, new THREE.SphereGeometry(r, 18, 12), [x, y, z]); }
  torus(mat: Mat, x: number, y: number, z: number, r: number, t: number, rot?: V3, arc = Math.PI * 2) { return this.add(mat, new THREE.TorusGeometry(r, t, r > 2 ? 10 : 8, r > 2 ? 72 : r > 1 ? 44 : 28, arc), [x, y, z], rot); }
  meshes() {
    return [...this.parts].map(([k, raw]) => { const order = bySize(raw), gs = order.map(i => raw[i]), m = new THREE.Mesh(mergeGeometries(gs.map(g => { for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) g.deleteAttribute(a); return g; })), M()[k]); m.castShadow = k !== 'glass' && k !== 'ceil'; m.receiveShadow = true; m.raycast = noRay; trimFar(m, gs);
      const w0 = this.where.get(k), w = w0 && order.map(i => w0[i]); if (w) {   // для проверки мира: рамка и строка каждого куска, как у PlateauKit
        const pieces = new Float32Array(gs.length * 6), starts = new Int32Array(gs.length); let v = 0;
        gs.forEach((g, i) => { g.computeBoundingBox(); const b = g.boundingBox!; pieces.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6); starts[i] = v; v += g.attributes.position.count; });
        Object.assign(m.userData, { pieces, starts, where: w, build: true, soft: Uint8Array.from(order, i => +this.softs.get(k)![i]) });
      }
      return m; });
  }
}
export function Static({ make, top = 0 }: { make: (b: Build) => void; top?: number }) {
  const ms = useMemo(() => { const b = new Build(top); make(b); return b.meshes(); }, [make, top]);
  useEffect(() => () => ms.forEach(m => m.geometry.dispose()), [ms]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}

// ——— стены ———
export interface Style { h: number; low: Mat; up: Mat; rib: number; dado: number; door: number }
/** Одна стена из столкновений: светлый верх, цветной низ, полоса, плинтус, карниз, рёбра жёсткости */
export function wall(b: Build, w: Box, s: Style) {
  const X = w.w >= w.d, len = X ? w.w : w.d, t = X ? w.d : w.w, put = (m: Mat, y: number, h: number, over: number) => b.box(m, w.x, y, w.z, X ? len + (over > 0.04 ? 0 : 0.002) : t + over * 2, h, X ? t + over * 2 : len + (over > 0.04 ? 0 : 0.002));
  put(s.up, s.h / 2, s.h, 0); put(s.low, s.dado / 2, s.dado, 0.03); put('dark', 0.09, 0.18, 0.055); put('yellow', s.dado + 0.04, 0.07, 0.04); put('rib', s.h - 0.14, 0.28, 0.06); if (s.h > 5) { put('rib', 3.55, 0.22, 0.05); put('dark', 3.4, 0.05, 0.06); }
  const n = Math.max(1, Math.round(len / s.rib)); if (len > 1.2) for (let i = 0; i <= n; i++) { const a = Math.max(-len / 2 + 0.08, Math.min(len / 2 - 0.08, -len / 2 + len * i / n)); b.box('rib', w.x + (X ? a : 0), s.h / 2, w.z + (X ? 0 : a), X ? 0.16 : t + 0.16, s.h, X ? t + 0.16 : 0.16); }
}
/** Следы жизни на стенах и полу: потёки под трубами, копоть, натоптанные дорожки, пятна масла, трещины. Один меш на вид */
const DECALS = {
  leak: () => canvas(256, 512, g => { for (let i = 0; i < 16; i++) { const x = 30 + rnd() * 196, w = 4 + rnd() * 22, l = 160 + rnd() * 340, a = g.createLinearGradient(0, 0, 0, l); a.addColorStop(0, `rgba(${rnd() < 0.5 ? '84,44,16' : '30,26,20'},${0.28 + rnd() * 0.3})`); a.addColorStop(1, 'rgba(40,24,10,0)'); g.fillStyle = a; g.beginPath(); g.moveTo(x - w / 2, 0); g.lineTo(x + w / 2, 0); g.lineTo(x + w / 6, l); g.lineTo(x - w / 6, l); g.fill(); } }, false),
  scuff: () => canvas(512, 512, g => { for (let i = 0; i < 70; i++) { const x = 60 + rnd() * 392, y = 60 + rnd() * 392, e = 1 - Math.hypot(x - 256, y - 256) / 256; g.strokeStyle = `rgba(${rnd() < 0.75 ? '12,11,10' : '225,220,205'},${Math.max(0, e) * (0.08 + rnd() * 0.22)})`; g.lineWidth = 2 + rnd() * 9; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, 14 + rnd() * 70, rnd() * 6, rnd() * 6 + 0.5); g.stroke(); } const a = g.createRadialGradient(256, 256, 0, 256, 256, 250); a.addColorStop(0, 'rgba(26,20,14,.3)'); a.addColorStop(1, 'rgba(26,20,14,0)'); g.fillStyle = a; g.fillRect(0, 0, 512, 512); }, false),
  oil: () => canvas(256, 256, g => { for (let i = 0; i < 9; i++) { const x = 90 + rnd() * 76, y = 90 + rnd() * 76, r = 20 + rnd() * 60, a = g.createRadialGradient(x, y, r * 0.4, x, y, r); a.addColorStop(0, 'rgba(10,9,8,.5)'); a.addColorStop(1, 'rgba(10,9,8,0)'); g.fillStyle = a; g.fillRect(0, 0, 256, 256); } for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(10,9,8,.55)'; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1 + rnd() * 5, 0, 7); g.fill(); } }, false),
  crack: () => canvas(512, 512, g => { const go = (x: number, y: number, a: number, w: number, n: number) => { for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * 16, ny = y + Math.sin(a) * 16; g.strokeStyle = 'rgba(8,8,8,.72)'; g.lineWidth = w * (1 - i / n) + 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 2, y + 3); g.lineTo(nx + 2, ny + 3); g.stroke(); x = nx; y = ny; a += (rnd() - 0.5) * 0.9; if (w > 1.6 && rnd() < 0.2) go(x, y, a + (rnd() < 0.5 ? 1 : -1) * 0.9, w * 0.6, 8); } }; for (let i = 0; i < 3; i++) go(256, 256, i * 2.1 + rnd(), 4, 15); }, false),
  soot: () => canvas(256, 512, g => { for (let i = 0; i < 40; i++) { const y = 500 - rnd() * 460, x = 128 + (rnd() - 0.5) * 90, r = 26 + (500 - y) * 0.16, a = g.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, 'rgba(6,5,5,.28)'); a.addColorStop(1, 'rgba(6,5,5,0)'); g.fillStyle = a; g.fillRect(0, 0, 256, 512); } }, false),
};
/** x, y, z, ширина, высота, поворот: число — стена лицом на этот угол, 'f' — на полу */
type Decal = [keyof typeof DECALS, number, number, number, number, number, number | 'f'];
export function Decals({ list }: { list: Decal[] }) {
  const ms = useMemo(() => (Object.keys(DECALS) as (keyof typeof DECALS)[]).flatMap(k => {
    const gs = list.filter(d => d[0] === k).map(([, x, y, z, w, h, r], i) => { const g = new THREE.PlaneGeometry(w, h); if (r === 'f') { g.rotateZ(i * 1.7); g.rotateX(-Math.PI / 2); } else g.rotateY(r); g.translate(x, y, z); return g; }); if (!gs.length) return [];
    const m = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshStandardMaterial({ map: tex('decal' + k, DECALS[k]), transparent: true, depthWrite: false, roughness: k === 'oil' ? 0.6 : 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.raycast = noRay; m.renderOrder = 1; return [m];
  }), [list]);
  return <>{ms.map((m, i) => <primitive key={i} object={m} />)}</>;
}
/** Дорожки и пятна по площади: n штук в прямоугольнике */
const strew = (x0: number, x1: number, z0: number, z1: number, n: number, y = 0.018): Decal[] => Array.from({ length: n }, (_, i): Decal => { const k = i % 5; return [k === 3 ? 'oil' : k === 4 ? 'crack' : 'scuff', x0 + rnd() * (x1 - x0), y + i * 0.0004, z0 + rnd() * (z1 - z0), 1 + rnd() * 1.6, 1 + rnd() * 1.6, 'f']; });
const N_ = 0, S_ = Math.PI, E_ = -Math.PI / 2, W_ = Math.PI / 2;   // куда смотрит стена: северная — на юг и т.д.
const DEC3: Decal[] = [...strew(70.5, 83, 6, 12.4, 14), ...strew(85.5, 103, 9.1, 10.9, 12, 0.02), ...strew(88, 100, 2.8, 7.6, 7), ['soot', 79.5, 3.1, 4.29, 1.9, 2.2, N_], ['soot', 78.2, 3.2, 4.3, 1.3, 1.9, N_], ['soot', 83.69, 3.1, 6.4, 1.7, 2.0, E_], ['leak', 72.3, 2.6, 4.29, 1.1, 1.9, N_], ['leak', 90, 1.7, 8.8, 1.0, 1.7, N_], ['leak', 97.2, 1.75, 8.8, 1.3, 1.8, N_], ['leak', 102.2, 1.7, 8.8, 0.8, 1.6, N_], ['leak', 87, 1.9, 11.2, 1.0, 2.0, S_], ['leak', 99.6, 2, 11.2, 1.2, 2.1, S_], ['crack', 92, 2.6, 11.2, 1.3, 1.3, S_], ['leak', 80.4, 2.5, 13.71, 1.2, 2, S_]];
const DEC2: Decal[] = [...strew(142, 181, -1.2, 1.2, 22), ...strew(152, 168, -11, -3, 14), ...strew(147, 172, 3, 8.5, 12), ['leak', 152.2, 2.4, -1.74, 1.1, 1.8, N_], ['leak', 170.5, 2.3, -1.74, 0.9, 1.7, N_], ['leak', 160.5, 2.4, 1.74, 1.2, 1.9, S_], ['crack', 175, 2.5, 1.74, 1.4, 1.4, S_], ['leak', 164, 2.1, -11.98, 1.3, 2, N_], ['leak', 156, 2.4, 8.98, 1.0, 1.7, S_]];
const DEC1: Decal[] = [...strew(-9, 9, -9, 9, 26), ...strew(-3, 3, 12, 18.5, 9), ...strew(-16.5, -6, 13, 18.5, 8), ...strew(-3, 3, -13, -11.6, 4), ['leak', -17.95, 2.1, -4, 1.5, 2.4, W_], ['leak', -17.95, 2.1, 6.8, 1.1, 2.2, W_], ['leak', 17.95, 2.1, 5, 1.4, 2.4, E_], ['leak', 17.95, 2, -8.6, 1.1, 2.2, E_], ['crack', -15.5, 3, -10.95, 1.8, 1.8, N_], ['leak', -8.3, 5.9, -10.94, 1.4, 1.6, N_], ['leak', 8.6, 5.9, -10.94, 1.6, 1.6, N_], ['crack', 12.5, 2.8, 10.95, 1.5, 1.5, S_], ['leak', -10.9, 2.6, 19.2, 1.0, 1.6, S_]];
/** Проём: толстая рама, порог с разметкой и стена над ним. axis — вдоль чего идёт стена */
export function doorway(b: Build, x: number, z: number, w: number, axis: 'x' | 'z', s: Style, t = 0.5, H = s.door) {
  const X = axis === 'x', B = (m: Mat, a: number, y: number, l: number, h: number, d: number) => b.box(m, x + (X ? a : 0), y, z + (X ? 0 : a), X ? l : d, h, X ? d : l);
  if (s.h > H) {
    B(s.up, 0, (s.h + H) / 2, w, s.h - H, t);
    // перемычка над дверным проёмом: в WORLD.boxes её нет (там проход), регистрируем для коллизии камеры (#170)
    registerCamHeader({ x, z, y: H - 0.14, h: s.h + 0.05, w: X ? w + 0.2 : t + 0.28, d: X ? t + 0.28 : w + 0.2, kind: 'wall' });
  }
  B('rib', 0, s.h - 0.14, w, 0.28, t + 0.12);
  for (const k of [-1, 1]) { B('rib', k * (w / 2 - 0.03), H / 2, 0.22, H, t + 0.24); B('hazard', k * (w / 2 - 0.145), 0.8, 0.02, 1.3, t + 0.02); }
  B('rib', 0, H + 0.02, w + 0.16, 0.26, t + 0.24); B('steel', 0, 0.012, w - 0.2, 0.024, t + 0.5); B('hazard', 0, 0.013, w - 0.3, 0.026, 0.12);
}
/** Плафон под потолком: корпус, трубка, решётка */
export function tube(b: Build, x: number, y: number, z: number, len = 1.5, alongX = true, mat: Mat = 'lamp') {
  const L = (m: Mat, dy: number, l: number, h: number, d: number, o = 0) => b.box(m, x + (alongX ? 0 : o), y + dy, z + (alongX ? o : 0), alongX ? l : d, h, alongX ? d : l);
  L('rib', -0.03, len + 0.16, 0.06, 0.34); L(mat, -0.085, len, 0.05, 0.12, -0.07); L(mat, -0.085, len, 0.05, 0.12, 0.07); for (const k of [-0.5, 0, 0.5]) b.box('dark', x + (alongX ? k * len : 0), y - 0.09, z + (alongX ? 0 : k * len), alongX ? 0.03 : 0.36, 0.09, alongX ? 0.36 : 0.03);
}
export const wallsIn = (f: (b: Box) => boolean) => WORLD.boxes.filter(b => b.kind === 'wall' && f(b)).filter((b, i, a) => a.findIndex(o => o.x === b.x && o.z === b.z && o.w === b.w && o.d === b.d) === i);

// ——— картинки: плакаты, экраны, таблички ———
/** Плакат «Купол-Строй» с Атомчиком — улыбающимся атомом */
function posterTex(kind: number) {
  const [bg, ink, a, b, small] = [['#d9c38a', '#8f2b1d', 'КУПОЛ —', 'ЭТО СЕМЬЯ!', '«Купол-Строй» заботится о вас'], ['#9dc0b4', '#1f4152', 'ЧИСТОТА —', 'ЭТО БЕЗОПАСНОСТЬ', 'мойте руки после смены'], ['#d8b24a', '#1d2a36', 'ДВЕРЬ ЗАКРЫТА —', 'ТЫ ЗАЩИЩЁН', 'снаружи ничего нет. совсем'], ['#c7cdb6', '#7a3018', 'НЕ БЕГАЙ', 'ПО ЛЕСТНИЦЕ', 'Атомчик упал. не будь Атомчиком']][kind];
  return canvas(384, 544, g => {
    g.fillStyle = bg; g.fillRect(0, 0, 384, 544); g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(14, 14, 356, 516);
    g.save(); g.translate(192, 222); for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-20, -170); g.lineTo(20, -170); g.fill(); } g.restore();
    g.save(); g.translate(192, 215); g.lineWidth = 7; g.strokeStyle = ink; for (const r of [0.5, -0.5, Math.PI / 2]) { g.save(); g.rotate(r); g.beginPath(); g.ellipse(0, 0, 118, 38, 0, 0, 7); g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(112, 12, 10, 0, 7); g.fill(); g.restore(); }
    g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(-40, 45); g.lineTo(-58, 110); g.lineTo(-76, 112); g.moveTo(40, 45); g.lineTo(58, 110); g.lineTo(76, 112); g.moveTo(-50, 0); g.lineTo(-98, 34); g.moveTo(50, -8); g.lineTo(96, -58); g.stroke();
    g.fillStyle = '#f3e3b0'; g.beginPath(); g.arc(0, 0, 58, 0, 7); g.fill(); g.lineWidth = 6; g.stroke(); g.fillStyle = ink; for (const x of [-20, 20]) { g.beginPath(); g.ellipse(x, -14, 6, 12, 0, 0, 7); g.fill(); } g.lineWidth = 6; g.beginPath(); g.arc(0, 4, 30, 0.35, Math.PI - 0.35); g.stroke(); g.restore();
    g.fillStyle = ink; g.textAlign = 'center'; const fit = (t: string, y: number, px: number) => { g.font = `700 ${px}px ${FONT}`; const w = g.measureText(t).width; if (w > 328) g.font = `700 ${px * 328 / w | 0}px ${FONT}`; g.fillText(t, 192, y); }; fit(a, 396, 50); fit(b, 452, 54); g.font = `500 21px ${FONT}`; g.fillText(small, 192, 498);
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(70,50,25,${rnd() * 0.13})`; g.fillRect(rnd() * 384, rnd() * 544, 2 + rnd() * 10, 1 + rnd() * 3); } g.fillStyle = 'rgba(60,40,20,.1)'; g.fillRect(0, 268, 384, 3); g.fillRect(190, 0, 3, 544);
  }, false);
}
const SCREENS = [
  ['ОПЕКУН / УЗЕЛ 3', 'ядро ........ НОРМА', 'жители ...... 1000', 'дверь ....... ЗАКРЫТА', 'снаружи ..... <нет данных>', 'ночной доступ: 4 ЧЕЛ.', '> ТРЕВОГА ПЕРЕДАНА_'],
  ['СИСТЕМА ЖИЗНЕОБЕСПЕЧЕНИЯ', 'воздух ███████░░ 78%', 'вода   █████░░░░ 54%', 'ток    ████████░ 91%', 'фильтр № 7 — ЗАМЕНИТЬ', 'фильтр № 9 — ЗАМЕНИТЬ'],
  ['ЖУРНАЛ УЗЛА', '03:12 вход: НЕ В СПИСКЕ', '03:14 стойка 6: 94 °C', '03:15 стойка 6: ДЫМ', '03:15 охрана вызвана', '03:16 дверь: открыта'],
  ['МЕНЮ · ВТОРНИК', 'борщ «Восход» ........ 2 талона', 'каша с котлетой ...... 3 талона', 'яйцо и морковь ....... 1 талон', 'тушёнка «Купол» ...... 4 талона', 'добавка .............. НЕ ПОЛОЖЕНА'],
];
const screenTex = (i: number, color = '#62ffa0') => canvas(512, 360, g => {
  g.fillStyle = '#04110a'; g.fillRect(0, 0, 512, 360); g.fillStyle = color; g.font = '600 26px Iosevka, Consolas, monospace';
  SCREENS[i].forEach((t, k) => { g.globalAlpha = k ? 0.85 : 1; g.fillText(t, 26, 50 + k * 44); }); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 360; y += 4) g.fillRect(0, y, 512, 2);
}, false);
const cache = new Map<string, THREE.Texture>(); const tex = (k: string, f: () => THREE.Texture) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k)!; };
export function Poster({ pos, rot = 0, kind, s = 1 }: { pos: V3; rot?: number; kind: number; s?: number }) {
  return <mesh position={pos} rotation-y={rot} raycast={noRay}><planeGeometry args={[0.78 * s, 1.1 * s]} /><meshStandardMaterial map={tex('poster' + kind, () => posterTex(kind))} roughness={0.85} polygonOffset polygonOffsetFactor={-2} /></mesh>;
}
export function Screen({ pos, rot = [0, 0, 0], w = 0.6, h = 0.42, kind = 0, color }: { pos: V3; rot?: V3; w?: number; h?: number; kind?: number; color?: string }) {
  const map = tex(`scr${kind}${color ?? ''}`, () => screenTex(kind, color));
  return <mesh position={pos} rotation={new THREE.Euler(...rot, 'YXZ')} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={1.5} roughness={0.25} /></mesh>;
}
/** Трафарет на полу или стене: стрелка и надпись — куда ведёт проход */
export function Stencil({ text, pos, rot = [-Math.PI / 2, 0, 0], w = 2.2, h = 0.55, arrow = 0, color = '#e0ad2a' }: { text: string; pos: V3; rot?: V3; w?: number; h?: number; arrow?: -1 | 0 | 1; color?: string }) {
  const map = useMemo(() => canvas(1024, Math.round(1024 * h / w), g => {
    const H = g.canvas.height; g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center'; const aw = arrow ? H * 0.9 : 0, room = 980 - aw; let px = H * 0.72; g.font = `700 ${px}px ${FONT}`; const tw = g.measureText(text).width; if (tw > room) g.font = `700 ${px *= room / tw}px ${FONT}`;
    g.fillText(text, 512 - arrow * aw / 2, H / 2); if (arrow) { g.save(); g.translate(arrow > 0 ? 1010 : 14, H / 2); g.scale(arrow, 1); g.beginPath(); g.moveTo(0, 0); g.lineTo(-H * 0.4, -H * 0.36); g.lineTo(-H * 0.4, -H * 0.13); g.lineTo(-H * 0.8, -H * 0.13); g.lineTo(-H * 0.8, H * 0.13); g.lineTo(-H * 0.4, H * 0.13); g.lineTo(-H * 0.4, H * 0.36); g.fill(); g.restore(); }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.5})`; g.fillRect(rnd() * 1024, rnd() * H, 2 + rnd() * 16, 1 + rnd() * 4); }
  }, false), [text, w, h, arrow, color]);
  return <mesh position={pos} rotation={new THREE.Euler(...rot, 'YXZ')} raycast={noRay} renderOrder={1}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} transparent roughness={0.8} polygonOffset polygonOffsetFactor={-3} depthWrite={false} /></mesh>;
}

/** Огоньки на стойках: несколько сотен точек одним вызовом, часть мигает */
function Leds({ at, size = 0.022, near }: { at: [number, number, number, number][]; size?: number; near: [number, number] }) {
  const m = useMemo(() => { const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ toneMapped: false }), at.length), t = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); at.forEach(([x, y, z, r], i) => { im.setMatrixAt(i, t.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, r, 0)), new THREE.Vector3(1, 1, 1))); im.setColorAt(i, new THREE.Color('#37ff8a')); }); im.raycast = noRay; im.computeBoundingSphere(); return im; }, [at, size]);
  const next = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current || Math.hypot(net.me.x - near[0], net.me.z - near[1]) > 24) return; next.current = clock.elapsedTime + 0.13;
    const hot = alarmOn(net.quest.stage, net.quest.flags), c = led; for (let k = 0; k < at.length / 5; k++) { const i = Math.floor(Math.random() * at.length), r = Math.random(); c.set(r < 0.35 ? '#0a1f14' : r < (hot ? 0.55 : 0.82) ? '#37ff8a' : r < (hot ? 0.72 : 0.96) ? '#ffb52e' : '#ff3a24'); m.setColorAt(i, c); } m.instanceColor!.needsUpdate = true;
  });
  return <primitive object={m} />;
}
const led = new THREE.Color();

/** Показывать детей, только пока игрок на этом уровне: уровни далеко друг от друга, и рисовать чужой незачем */
export function OnLevel({ n, children }: { n: number; children: ReactNode }) { const g = useRef<THREE.Group>(null!); useFrame(() => { g.current.visible = levelAt(net.me.x) === n; }); return <group ref={g}>{children}</group>; }

/** Невидимые простые коробки для лучей камеры и выстрелов: стены, мебель, потолки, полы */
export function Colliders() {
  const ms = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    const out = WORLD.boxes.filter(b => b.x < 250 && !['rock', 'door', 'bound'].includes(b.kind)).map(b => add(b.x, b.h / 2, b.z, b.w, b.h, b.d));
    for (const [x0, x1, z0, z1, y] of [[-18.5, 18.5, -11.5, 11.5, 7], [-18.5, 18.5, 11.2, 19.8, 3.8], [-7.5, 7.5, -27, -11.2, 6], [67.8, 104.2, 3.8, 14.2, 4.2], [86.8, 101.2, -9.8, 8.4, 4.2], [104.2, 109, 8.4, 11.6, 5.6], [87.8, 100.2, 11.5, 17.4, 4.2], [79.8, 108.2, 17.4, 41.2, 8], [102, 106, 41.2, 44.4, 2.9], [-15.4, -11.6, 19.7, 22.8, 2.9], [-1.6, 1.6, 19.7, 22.2, 2.6], [135, 185, -2.2, 9.5, 3.6], [149.8, 170.2, -12.5, -2, 3.6]]) out.push(add((x0 + x1) / 2, y + 0.1, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0));
    for (const [x0, x1, z0, z1] of [[-18.5, 18.5, -28, 22.8], [67.8, 109, 3.8, 44.4], [86.8, 101.2, -9.8, 3.8], [139.6, 185, -12.5, 9.5]]) out.push(add((x0 + x1) / 2, -0.1, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0));
    for (const s of [-1, 1]) out.push(add(s * 16.9, 3.75, 0, 2.6, 0.3, 22));   // галереи атриума
    return out;
  }, []);
  return <group name="colliders">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}

// ——————————————————————————————— уровень 3: серверная, тоннель, реактор ———————————————————————————————
export const L3: Style = { h: 4.2, low: 'green', up: 'tech', rib: 2.2, dado: 1.2, door: 2.7 };
const RACKS: [number, number, number, number][] = [];   // x, z, поворот лица, вид
for (let i = 0; i < 10; i++) RACKS.push([70.56 + i * 1.12, 4.8, 0, i === 8 ? 2 : i % 3 === 1 ? 1 : 0]);
for (let i = 0; i < 6; i++) RACKS.push([76.95 + i * 1.06, 13.25, Math.PI, i === 4 ? 1 : 0]);
const rackLeds: [number, number, number, number][] = [];
for (const [x, z, r, kind] of RACKS) if (kind !== 2) { const s = r ? -1 : 1; for (let y = 0.42; y < 1.95; y += 0.17) if (kind === 0 || y < 0.9) for (let k = 0; k < 7; k++) if (rnd() < 0.8) rackLeds.push([x - 0.36 + k * 0.065, y, z + s * 0.517, r]); }

function makeTech(b: Build) {
  for (const w of wallsIn(w => w.x > 60 && w.x < 120)) if (w.z < 14.5 && !(w.z === 11.5 && w.x > 87 && w.x < 101 && w.w < 6) && !(w.z > 11.6 && w.x > 85)) wall(b, w, w.x > 104.2 ? { ...L3, h: 5.6 } : L3);
  doorway(b, 84, 10, 2.4, 'z', L3); doorway(b, 94, 11.5, 2.4, 'x', L3); doorway(b, 104, 10, 2.4, 'z', { ...L3, h: 5.6 }, 0.5, 3.78);
  b.box('floorTech', 94, -0.05, 10, 20.4, 0.1, 3.2, undefined, 1.4); b.box('tile', 76, -0.05, 9, 16, 0.1, 10, undefined, 0.8);
  b.box('ceil', 76, 4.28, 9, 16, 0.16, 10); b.box('ceil', 94, 4.28, 10, 20.4, 0.16, 3.4);
  // ——— тир охраны (M00): дверь из тоннеля, стойка, стол, барьер, дорожки к мишеням, пулеуловитель
  doorway(b, 94, 8.5, 2.4, 'x', L3); b.box('floorTech', 94, -0.05, -0.5, 14.2, 0.1, 18, undefined, 1.4); b.box('ceil', 94, 4.28, -0.5, 14.2, 0.16, 18.2);
  b.box('wood', 94, 0.98, 2, 13.5, 0.08, 0.74); b.box('tech', 94, 0.47, 2, 13.5, 0.94, 0.5); b.box('hazard', 94, 0.9, 2.28, 13.5, 0.1, 0.03); for (let x = 88; x <= 100; x += 2) b.box('rib', x, 0.5, 2, 0.12, 1, 0.72);
  for (const x of [90.8, 94, 97.2]) { b.box('rib', x, 2.6, 2, 0.05, 3.2, 0.06); b.box('yellow', x, 0.012, -3.4, 0.07, 0.024, 10); }
  for (let y = 0.3; y < 2.9; y += 0.42) b.box('wood', 94, y, -9.05, 13.4, 0.36, 0.34); b.box('dark', 94, 3.1, -9.0, 13.5, 0.14, 0.5);
  b.box('tech', 87.6, 1, 4.8, 0.5, 2, 2.2); b.box('dark', 87.88, 1.1, 4.8, 0.06, 1.7, 2.0); for (let i = 0; i < 5; i++) { const z = 4 + i * 0.4; b.box('steel', 87.97, 1.5, z, 0.1, 0.06, 0.2); b.box('black', 87.98, 1.4, z - 0.06, 0.07, 0.18, 0.06); } b.box('green', 88.05, 0.35, 4.8, 0.5, 0.4, 1.6);
  b.box('wood', 88.4, 0.82, 7.6, 1.8, 0.07, 0.8); for (const k of [-0.8, 0.8]) b.box('rib', 88.4 + k, 0.4, 7.6, 0.07, 0.8, 0.7); b.box('leather', 88.6, 0.875, 7.45, 0.42, 0.04, 0.3); b.box('white', 88.6, 0.9, 7.45, 0.36, 0.01, 0.26);
  for (const x of [90.5, 94, 97.5]) { tube(b, x, 4.19, 5.6, 1.5); tube(b, x, 4.19, -5, 1.5, true, 'cold'); }
  // ——— серверная: фальшпол с решётками вдоль стоек, обдув снизу светится
  b.box('grate', 75.6, 0.012, 5.75, 11.2, 0.024, 0.55, undefined, 0.5); b.box('grate', 79.6, 0.012, 12.3, 6.4, 0.024, 0.55, undefined, 0.5);
  for (const [x, z, r, kind] of RACKS) {
    const s = r ? -1 : 1, f = (m: Mat, dx: number, y: number, dz: number, w: number, h: number, d: number) => b.box(m, x + dx * s, y, z + dz * s, w, h, d);
    f('dark', 0, 1.1, 0, 1.0, 2.2, 0.96); f('rib', 0, 0.08, 0.02, 1.02, 0.16, 1.0); f('rib', 0, 2.14, 0.02, 1.02, 0.12, 1.0); for (const k of [-1, 1]) f('rib', k * 0.47, 1.1, 0.48, 0.08, 2.0, 0.06);
    if (kind === 0) for (let y = 0.35; y < 2; y += 0.17) { f('black', 0, y + 0.05, 0.485, 0.84, 0.15, 0.03); f('rib', 0.28, y + 0.05, 0.5, 0.2, 0.09, 0.02); f('yellow', 0.43, y + 0.05, 0.505, 0.03, 0.06, 0.02); }
    else if (kind === 1) { f('black', 0, 1.42, 0.485, 0.84, 0.98, 0.03); for (const k of [-0.21, 0.21]) { reel(b, x + k, 1.6 - (k > 0 ? 0 : 0.04), z + s * 0.51, s, k > 0 ? 0.15 : 0.11); } f('rib', 0, 1.16, 0.51, 0.3, 0.16, 0.04); for (let y = 0.35; y < 0.9; y += 0.17) f('black', 0, y + 0.05, 0.485, 0.84, 0.15, 0.03); }
    else { f('black', 0, 1.1, 0.4, 0.84, 1.9, 0.2); for (let i = 0; i < 9; i++) b.box('rust', x - 0.3 + rnd() * 0.6, 0.4 + rnd() * 1.4, z + s * (0.42 + rnd() * 0.1), 0.3 + rnd() * 0.25, 0.05, 0.14, [rnd() - 0.5, rnd() - 0.5, rnd() * 1.2 - 0.6]); b.box('dark', x + 0.62, 1.0, z + s * 0.92, 0.9, 1.9, 0.05, [0, 1.05, 0.06]); }   // горелая стойка: дверца висит
  }
  // ленточные накопители у восточной стены
  for (const dz of [-0.9, 0, 0.9]) { const z = 6.6 + dz; b.box('tech', 83.25, 1, z, 0.78, 2, 0.84); b.box('black', 82.85, 1.38, z, 0.02, 1.0, 0.7); for (const [y, k] of [[1.62, -0.16], [1.62, 0.16]]) { reel(b, 82.83, y, z + k, 0, k > 0 ? 0.13 : 0.09); } b.box('rib', 82.84, 1.12, z, 0.03, 0.12, 0.4); b.box('green', 82.85, 0.45, z, 0.02, 0.7, 0.7); }
  // пульт оператора: дуга столов с наклонной панелью
  b.box('tech', 69.1, 0.4, 8.6, 0.9, 0.8, 3.5); b.box('dark', 69.1, 0.82, 8.6, 1.04, 0.06, 3.64); b.box('tech', 68.72, 1.12, 8.6, 0.4, 0.62, 3.5); b.box('dark', 68.97, 1.12, 8.6, 0.03, 0.52, 3.3); b.box('dark', 69.42, 0.9, 8.6, 0.42, 0.04, 3.2, [0, 0, 0.18]);
  for (let i = 0; i < 26; i++) b.box(i % 7 === 0 ? 'red' : i % 5 === 0 ? 'yellow' : 'white', 69.36 + (i % 3) * 0.09, 0.925 + (2 - i % 3) * -0.016 + 0.02, 7.2 + (i * 0.37) % 2.9, 0.05, 0.03, 0.05);
  for (const z of [7.3, 8.6, 9.9]) { b.box('dark', 68.95, 1.16, z, 0.1, 0.5, 0.7); }
  // ядро «Опекуна»: колонна от пола до потолка
  const cx = 77.6, cz = 8.8; b.cyl('dark', cx, 0.16, cz, 1.12, 0.32, undefined, 1.05, 32); b.torus('hazard', cx, 0.33, cz, 1.02, 0.05, [Math.PI / 2, 0, 0]); b.cyl('tech', cx, 0.72, cz, 0.92, 0.8, undefined, 0.78, 8); b.cyl('dark', cx, 3.5, cz, 0.6, 1.4, undefined, 1.0, 8); b.cyl('rib', cx, 4.08, cz, 1.1, 0.24, undefined, 1.1, 32);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; b.box('rib', cx + Math.sin(a) * 0.86, 0.84, cz + Math.cos(a) * 0.86, 0.09, 1.3, 0.14, [0, a, 0]); b.box('rib', cx + Math.sin(a) * 0.86, 3.3, cz + Math.cos(a) * 0.86, 0.09, 1.3, 0.14, [0, a, 0]); }
  for (const y of [1.52, 2.6]) { b.torus('rib', cx, y, cz, 0.86, 0.05, [Math.PI / 2, 0, 0]); b.torus('yellow', cx, y + (y > 2 ? -0.05 : 0.05), cz, 0.88, 0.012, [Math.PI / 2, 0, 0]); }   // «глаз» ездит по этим двум кольцам — рёбер на его высоте нет
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; b.box('dark', cx + Math.sin(a) * 0.86, 1.25, cz + Math.cos(a) * 0.86, 0.74, 0.5, 0.16, [0, a, 0]); }
  // кабельные лотки: от ядра к рядам стоек
  const tray = (x0: number, z0: number, x1: number, z1: number, y: number) => { const X = x0 !== x1, l = Math.abs(x1 - x0) + Math.abs(z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2; for (const k of [-0.26, 0.26]) b.box('rib', x + (X ? 0 : k), y, z + (X ? k : 0), X ? l : 0.04, 0.1, X ? 0.04 : l); for (let a = 0; a <= l; a += 0.4) b.box('rib', x + (X ? a - l / 2 : 0), y - 0.04, z + (X ? 0 : a - l / 2), X ? 0.05 : 0.54, 0.02, X ? 0.54 : 0.05); for (const [k, m, r] of [[-0.17, 'black', 0.045], [-0.07, 'red', 0.025], [0, 'black', 0.04], [0.09, 'yellow', 0.022], [0.17, 'black', 0.05]] as [number, Mat, number][]) b.pipe(m, x0 + (X ? 0 : k), z0 + (X ? k : 0), x1 + (X ? 0 : k), z1 + (X ? k : 0), y + 0.01, r, false); };
  tray(69, 5.1, 83.7, 5.1, 3.3); tray(76.4, 13, 83.7, 13, 3.3); tray(77.6, 5.1, 77.6, 13, 3.42); tray(73, 5.1, 73, 13.7, 3.3);
  for (const [x, z] of RACKS) b.cyl('black', x, 2.7, z, 0.06, 1.2); for (const [x, z] of [[77.1, 8.4], [78.1, 9.2], [77.1, 9.2], [78.1, 8.4]]) b.cyl('black', x, 3.4, z, 0.09, 1.5);
  for (const [x, z] of [[71, 7.2], [71, 11], [75, 11], [81, 7.2], [81, 11]]) tube(b, x, 4.19, z, 1.5, true, 'cold');
  for (const x of [70, 74, 78, 82]) b.box('rib', x + 0.2, 4.1, 9, 0.18, 0.2, 10);
  // труба пожаротушения, вентили
  b.pipe('red', 68.4, 13.5, 83.6, 13.5, 3.85, 0.06); b.pipe('red', 68.45, 4.4, 68.45, 13.5, 3.85, 0.06); b.cyl('red', 68.5, 1.9, 12.6, 0.06, 3.9); handwheel(b, 68.5, 1.4, 12.6, 'x', 0.15, 0.3); b.cyl('rib', 68.5, 1.4, 12.6, 0.1, 0.26, undefined, 0.1, 16); for (const y of [0.6, 2.4, 3.4]) { b.box('rib', 68.36, y, 12.6, 0.24, 0.05, 0.2); } b.cyl('dark', 68.5, 0.06, 12.6, 0.11, 0.12);
  // ——— тоннель: кольца-рёбра, трубы по стенам, кабели, решётка посередине
  for (const x of [85.6, 88, 90.4, 97.6, 100, 102.4]) { for (const z of [8.82, 11.18]) b.box('rib', x, 2.1, z, 0.3, 4.2, 0.2); b.box('rib', x, 3.98, 10, 0.3, 0.3, 2.6); for (const [z, r] of [[9.12, 0.7], [10.88, -0.7]]) b.box('rib', x, 3.62, z, 0.26, 0.95, 0.12, [r, 0, 0]); }
  b.box('grate', 94, 0.012, 10, 19.4, 0.024, 0.8, undefined, 0.5);
  b.pipe('copper', 84.4, 9.0, 103.6, 9.0, 2.65, 0.1); b.pipe('pipe', 84.4, 9.02, 103.6, 9.02, 2.95, 0.13); b.pipe('red', 84.4, 8.9, 92.6, 8.9, 2.4, 0.045); b.pipe('red', 95.4, 8.9, 103.6, 8.9, 2.4, 0.045); b.pipe('pipe', 84.4, 11.02, 92.6, 11.02, 2.9, 0.12); b.pipe('pipe', 95.4, 11.02, 103.6, 11.02, 2.9, 0.12); b.pipe('copper', 84.4, 11.1, 92.6, 11.1, 2.6, 0.05); b.pipe('copper', 95.4, 11.1, 103.6, 11.1, 2.6, 0.05);
  for (const y of [1.55, 1.63, 1.71]) { b.pipe('black', 84.4, 8.83, 92.6, 8.83, y, 0.022); b.pipe('black', 95.4, 8.83, 103.6, 8.83, y, 0.022); } for (const x of [87, 99]) { b.cyl('rib', x, 2.65, 9.0, 0.14, 0.24, [0, 0, Math.PI / 2], 0.14, 16); handwheel(b, x, 2.65, 9.0, 'z', 0.17, 0.28); }
  for (const x of [86.8, 92, 96.2, 101.2]) tube(b, x, 4.19, 10, 1.2);
  { const c = WORLD.boxes.find(c => c.kind === 'crate' && c.x === 99.5)!; b.box('green', c.x, c.h / 2, c.z, c.w, c.h, c.d); for (const y of [0.06, c.h - 0.05]) b.box('rib', c.x, y, c.z, c.w + 0.05, 0.1, c.d + 0.05); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('rib', c.x + sx * (c.w / 2 - 0.03), c.h / 2, c.z + sz * (c.d / 2 - 0.03), 0.1, c.h, 0.1); b.box('yellow', c.x, 0.6, c.z, c.w + 0.012, 0.08, c.d + 0.012); }   // ящик в тоннеле, на нём стоит коробка
  // ——— лестница на жилой уровень: ступени, перила, дверь наверху
  stairs(b, 104.5, 10, 2.2, 1, 12, 0.3, 0.2); b.box('steel', 108.4, 2.36, 10, 0.5, 0.1, 2.3); b.box('rib', 108.62, 3.6, 10, 0.1, 2.5, 1.9); b.box('blue', 108.56, 3.5, 10, 0.08, 2.2, 1.5); b.box('hazard', 108.5, 2.6, 10, 0.04, 0.3, 1.5); b.box('lamp', 108.5, 4.85, 10, 0.1, 0.12, 1.3); b.box('ceil', 106.4, 5.68, 10, 4.8, 0.16, 3.3); tube(b, 106, 5.58, 10, 1.3);
  // рабочий стол у входа: бобины, журналы
  b.box('wood', 72.4, 0.8, 12.9, 3, 0.07, 0.7); for (const k of [-1.35, 0, 1.35]) b.box('rib', 72.4 + k, 0.39, 12.9, 0.08, 0.78, 0.6); b.box('tech', 73.3, 0.4, 12.9, 0.8, 0.76, 0.6); for (const [x, y] of [[72.6, 0.86], [72.62, 0.9], [72.58, 0.94]]) b.cyl('black', x, y, 12.85, 0.17, 0.03, undefined, 0.17, 24); for (let i = 0; i < 5; i++) b.box((['red', 'blue', 'leather', 'green', 'yellow'] as Mat[])[i], 73.2 + i * 0.07, 0.98, 12.98, 0.055, 0.28, 0.2);
}
/** Маховик вентиля на трубе: корпус, шток, обод со спицами. axis — куда смотрит (в плюс) */
function handwheel(b: Build, x: number, y: number, z: number, axis: 'x' | 'z', r: number, out: number) {
  const X = axis === 'x', p = (d: number): V3 => X ? [x + d, y, z] : [x, y, z + d], rot: V3 = X ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];
  b.cyl('rib', ...p(out * 0.35), 0.05, out * 0.5, rot, 0.06, 14); b.cyl('steel', ...p(out * 0.6), 0.018, out * 0.9, rot, 0.018, 10); b.torus('red', ...p(out), r, r * 0.1, X ? [0, Math.PI / 2, 0] : [0, 0, 0]); b.cyl('red', ...p(out), r * 0.24, 0.05, rot, r * 0.24, 14);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + 0.3; b.box('red', ...p(out), X ? 0.02 : r * 1.95, 0.028, X ? r * 1.95 : 0.02, X ? [a, 0, 0] : [0, 0, a]); }
}
/** Бобина с лентой: тёмная намотка, стальной обод, трёхлучевая ступица. s = ±1 — смотрит вдоль z, 0 — на запад */
function reel(b: Build, x: number, y: number, z: number, s: number, tape: number) {
  const r: V3 = s ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], o = (d: number): V3 => s ? [x, y, z + s * d] : [x - d, y, z];
  b.cyl('black', ...o(0.01), tape, 0.03, r, tape, 26); b.torus('steel', ...o(0.02), 0.165, 0.008, s ? [0, 0, 0] : [0, Math.PI / 2, 0]); b.cyl('rib', ...o(0.02), 0.045, 0.04, r, 0.045, 16);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + x * 7 + z * 5; b.box('steel', ...o(0.03), s ? 0.32 : 0.008, 0.022, s ? 0.008 : 0.32, s ? [0, 0, a] : [a, 0, 0], 0.5); }
}
/** Лестничный марш вдоль x: dir 1 — ступени уходят вправо; rise < 0 — вниз */
function stairs(b: Build, x0: number, z: number, w: number, dir: 1 | -1, n: number, run: number, rise: number) {
  const up = rise > 0, a = Math.atan2(rise, run) * dir, l = Math.hypot(n * run, n * rise), mx = x0 + dir * n * run / 2, my = n * rise / 2;
  for (let i = 0; i < n; i++) { const x = x0 + dir * (i + 0.5) * run, y = up ? (i + 1) * rise : -(i + 1) * Math.abs(rise); b.box('steel', x, y - 0.04, z, run + 0.03, 0.08, w, undefined, 1); b.box('yellow', x - dir * (run / 2 - 0.02) * (up ? 1 : -1), y + 0.003, z, 0.05, 0.02, w); b.box('dark', x + dir * (run / 2 - 0.02), y - Math.abs(rise) / 2 * (up ? 1 : -1) - 0.02, z, 0.03, Math.abs(rise), w); }
  for (const s of [-1, 1]) { const zz = z + s * (w / 2 - 0.04); b.box('dark', mx, my - 0.12, zz, l, 0.3, 0.06, [0, 0, a]); b.cyl('rail', mx, my + 0.95, zz, 0.03, l, [0, 0, a + Math.PI / 2]); for (let i = 0; i <= n; i += 3) b.cyl('rail', x0 + dir * i * run, i * rise + 0.45, zz, 0.02, 1.0); }
}
/** Створка двери пролога: закрыта по флагам миссии, открывается вверх; после пролога не видна */
function M00DoorLeaf({ id, x, z, axis }: { id: M00Door; x: number; z: number; axis: 'x' | 'z' }) {
  const g = useRef<THREE.Group>(null!), k = useRef(0);
  useFrame((_, dt) => { const shut = WORLD.m00.includes(id) ? 1 : 0; k.current += (shut - k.current) * (1 - Math.exp(-dt * 5)); g.current.visible = k.current > 0.02; g.current.position.y = (1 - k.current) * 2.6; });
  return <group ref={g} position={[x, 0, z]} rotation-y={axis === 'x' ? 0 : Math.PI / 2} visible={false}>
    <mesh position-y={1.35} material={MP().tech} raycast={noRay}><boxGeometry args={[2.36, 2.7, 0.14]} /></mesh>
    {[0.5, 1.35, 2.2].map(y => <mesh key={y} position-y={y} material={MP().rib} raycast={noRay}><boxGeometry args={[2.2, 0.14, 0.2]} /></mesh>)}
    <mesh position-y={1.0} material={MP().hazard} raycast={noRay}><boxGeometry args={[2.3, 0.22, 0.17]} /></mesh>
  </group>;
}
/** Гермодверь поста: толстый лист с засовом; поднимается, когда засов сняли изнутри. Снаружи — табличка «заперто» */
function PostDoor() {
  const g = useRef<THREE.Group>(null!), bolt = useRef<THREE.Group>(null!), k = useRef(WORLD.post ? 1 : 0), P = MP();
  useFrame((_, dt) => { k.current += ((WORLD.post ? 1 : 0) - k.current) * (1 - Math.exp(-dt * 3)); g.current.position.y = (1 - k.current) * 2.75; const j = jobK('post_door'); bolt.current.position.x = -0.75 + (WORLD.post ? j * 0.55 : 0.55); });
  return <group position={[-10, 0, 11.25]}><group ref={g}>
    <mesh position-y={1.42} material={P.tech} raycast={noRay} castShadow receiveShadow><boxGeometry args={[1.96, 2.84, 0.16]} /></mesh>
    {[0.35, 1.0, 1.85, 2.5].map(y => <mesh key={y} position-y={y} material={P.rib} raycast={noRay}><boxGeometry args={[1.9, 0.12, 0.24]} /></mesh>)}{[-0.88, 0.88].map(x => <mesh key={x} position={[x, 1.42, 0]} material={P.rib} raycast={noRay}><boxGeometry args={[0.12, 2.8, 0.22]} /></mesh>)}
    <mesh position-y={0.68} material={P.hazard} raycast={noRay}><boxGeometry args={[1.64, 0.26, 0.2]} /></mesh>
    <group position={[0, 2.16, -0.09]} rotation-y={Math.PI}><Face w={1.2} h={0.3} map={label('postd', 'ПОСТ ОХРАНЫ', 'заперто изнутри', '#7d2418', '#f0e2c4')} /></group>
    <group ref={bolt} position={[-0.75, 1.25, 0.2]}><mesh rotation-z={Math.PI / 2} material={P.steel} raycast={noRay} castShadow><cylinderGeometry args={[0.035, 0.035, 0.95, 14]} /></mesh><mesh position={[0, 0.0, 0.1]} rotation-x={Math.PI / 2} material={P.red} raycast={noRay}><capsuleGeometry args={[0.025, 0.14, 6, 12]} /></mesh></group>
    {[-0.55, 0.0, 0.5].map(x => <mesh key={x} position={[x, 1.25, 0.17]} material={P.yellow} raycast={noRay}><boxGeometry args={[0.08, 0.16, 0.14]} /></mesh>)}
    <group position={[0.1, 1.62, 0.09]}><Face w={1.0} h={0.25} map={label('postin', 'ЗАСОВ', 'выход в атриум')} /></group>
  </group></group>;
}
/** Надпись или лицевая панель на щитке */
function Face({ w, h, z = 0.001, map, glow = 0 }: { w: number; h: number; z?: number; map: THREE.Texture; glow?: number }) { return <mesh position-z={z} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={0.55} metalness={0.15} emissive={glow ? '#ffffff' : '#000000'} emissiveMap={glow ? map : null} emissiveIntensity={glow} /></mesh>; }
const label = (key: string, text: string, sub = '', bg = '#d7b03a', fg = '#17181a') => tex(key, () => canvas(512, 128, g => { g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112); g.fillStyle = fg; g.textAlign = 'center'; g.font = `700 ${sub ? 50 : 62}px ${FONT}`; g.fillText(text, 256, sub ? 62 : 86, 470); if (sub) { g.font = `600 32px ${FONT}`; g.fillText(sub, 256, 104, 470); } for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(40,25,10,${rnd() * 0.25})`; g.fillRect(rnd() * 512, rnd() * 128, 2 + rnd() * 8, 1 + rnd() * 2); } }, false));
/** Рубильник на стене: щит, шкала, дуга-прорезь, рукоять с резиновой ручкой поперёк. on() — включён; угол и ось — те же, что у рук героя (char/work.ts) */
function Lever({ pos, title, on, job, floor = false }: { pos: V3; title: string; on: () => boolean; job: string; floor?: boolean }) {
  const arm = useRef<THREE.Group>(null!), lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#200', emissive: '#ff3020', emissiveIntensity: 2 }), []);
  useFrame((_, dt) => { const o = on() || jobK(job) > 0; arm.current.rotation.x += ((o ? 0.9 : -0.6) - arm.current.rotation.x) * (1 - Math.exp(-dt * 8)); lamp.emissive.set(on() ? '#45ff7a' : '#ff3020'); });
  const P = MP();
  return <group position={pos}>
    {!floor && <><mesh position={[0, 0.2, -0.16]} material={P.rib} raycast={noRay} castShadow><boxGeometry args={[0.56, 1.22, 0.08]} /></mesh><mesh position={[0, 0.2, -0.115]} material={P.tech} raycast={noRay}><boxGeometry args={[0.5, 1.14, 0.03]} /></mesh>
      {[-0.24, 0.24].flatMap(x => [-0.33, 0.73].map(y => <mesh key={`${x}${y}`} position={[x, y, -0.11]} rotation-x={Math.PI / 2} material={P.steel} raycast={noRay}><cylinderGeometry args={[0.018, 0.018, 0.03, 8]} /></mesh>))}
      <group position={[0, 0.68, -0.098]}><Face w={0.46} h={0.12} map={label(`lev-${title}`, title)} /></group><mesh position={[0, 1.3, -0.15]} material={P.pipe} raycast={noRay}><cylinderGeometry args={[0.028, 0.028, 1.0, 10]} /></mesh></>}
    <mesh position={[0.17, 0.42, -0.09]} rotation-x={Math.PI / 2} material={lamp} raycast={noRay}><cylinderGeometry args={[0.032, 0.036, 0.05, 16]} /></mesh>
    <mesh position-z={-0.09} material={P.black} raycast={noRay}><boxGeometry args={[0.07, 0.56, 0.02]} /></mesh>
    {[-0.055, 0.055].map(x => <mesh key={x} position={[x, 0, -0.03]} material={P.yellow} raycast={noRay} castShadow><boxGeometry args={[0.022, 0.2, 0.16]} /></mesh>)}<mesh rotation-z={Math.PI / 2} material={P.steel} raycast={noRay}><cylinderGeometry args={[0.028, 0.028, 0.17, 14]} /></mesh>
    <group ref={arm}><mesh position-y={0.17} material={P.steel} raycast={noRay} castShadow><boxGeometry args={[0.032, 0.36, 0.02]} /></mesh><mesh position-y={0.36} rotation-z={Math.PI / 2} material={P.red} raycast={noRay} castShadow><capsuleGeometry args={[0.024, 0.17, 6, 14]} /></mesh>{[-0.06, -0.02, 0.02, 0.06].map(x => <mesh key={x} position={[x, 0.36, 0]} rotation-y={Math.PI / 2} material={P.black} raycast={noRay}><torusGeometry args={[0.025, 0.004, 6, 16]} /></mesh>)}</group>
  </group>;
}
/** Кодовая панель: козырёк, экранчик с набранными цифрами, двенадцать клавиш с гравировкой */
function Keypad() {
  const keys = useMemo(() => canvas(384, 512, g => { g.fillStyle = '#59636a'; g.fillRect(0, 0, 384, 512); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.07})`; g.fillRect(rnd() * 384, rnd() * 512, 12, 2); } '123456789*0#'.split('').forEach((c, i) => { const x = 30 + (i % 3) * 114, y = 20 + Math.floor(i / 3) * 122; g.fillStyle = '#1b2125'; g.fillRect(x - 5, y - 5, 106, 112); const a = g.createLinearGradient(0, y, 0, y + 102); a.addColorStop(0, '#f0eadb'); a.addColorStop(1, '#b9b1a0'); g.fillStyle = a; g.beginPath(); g.roundRect(x, y, 96, 102, 14); g.fill(); g.fillStyle = c === '*' ? '#a82c1c' : c === '#' ? '#1f6e3c' : '#22262a'; g.font = `700 70px ${FONT}`; g.textAlign = 'center'; g.fillText(c, x + 48, y + (c === '*' ? 88 : 76)); }); }, false), []);
  const scr = useMemo(() => { const c = document.createElement('canvas'); c.width = 256; c.height = 80; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, t }; }, []), was = useRef('');
  useFrame(() => {
    const f = net.quest.flags, power = !f.m00 || f.m00_wedge || f.m00_door || f.m00_held, k = jobK('m00_panel'), txt = !power ? 'НЕТ ПИТАНИЯ' : !f.m00 || f.m00_door ? 'ОТКРЫТО' : k ? ('1961'.slice(0, Math.min(4, Math.floor(k * 4.6))) + '____').slice(0, 4).split('').join(' ') : 'ВВЕДИТЕ КОД';
    if (txt === was.current) return; was.current = txt; const g = scr.c.getContext('2d')!; g.fillStyle = power ? '#0d2a18' : '#250b08'; g.fillRect(0, 0, 256, 80); g.fillStyle = power ? '#6dffa0' : '#ff6a4a'; g.font = `700 ${k ? 56 : 36}px ${FONT}`; g.textAlign = 'center'; g.fillText(txt, 128, k ? 60 : 53, 240); scr.t.needsUpdate = true;
  });
  const P = MP();
  return <group position={[85, 1.36, 11.22]} rotation-y={Math.PI}>
    <mesh position-z={0.02} material={P.rib} raycast={noRay} castShadow><boxGeometry args={[0.4, 0.6, 0.06]} /></mesh><mesh position-z={0.04} material={P.yellow} raycast={noRay}><boxGeometry args={[0.35, 0.54, 0.03]} /></mesh>
    <group position={[0, -0.06, 0]}><Face w={0.27} h={0.36} z={0.058} map={keys} /></group><group position={[0, 0.19, 0]}><Face w={0.28} h={0.088} z={0.058} map={scr.t} glow={1.1} /></group>
    <mesh position={[0, 0.315, 0.08]} rotation-x={0.25} material={P.rib} raycast={noRay} castShadow><boxGeometry args={[0.42, 0.02, 0.16]} /></mesh><mesh position={[0, 1.52, 0]} material={P.pipe} raycast={noRay}><cylinderGeometry args={[0.022, 0.022, 1.96, 10]} /></mesh>
    <group position={[0, 0.48, 0.01]}><Face w={0.5} h={0.125} map={label('keypad', 'СЕРВЕРНАЯ', 'код · журнал дежурств')} /></group>
  </group>;
}
/** Пульт в кабине: три круглые кнопки, нужная горит; нажатая утапливается и вспыхивает */
export function LiftPanel({ pos, rot, floor, job }: { pos: V3; rot: number; floor: 1 | 2 | 3; job: string }) {
  const cap = useRef<THREE.Group>(null!), lit = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ff9a20', emissiveIntensity: 1 }), []), P = MP();
  useFrame(({ clock }) => { const k = jobK(job), on = k > 0.45 || [...net.rides.values()].some(r => r.id === job); cap.current.position.z = 0.035 - (k > 0.42 && k < 0.7 ? 0.018 : 0); lit.emissiveIntensity = on ? 3.4 : 1.1 + Math.sin(clock.elapsedTime * 3) * 0.35; });
  return <group position={pos} rotation-y={rot}>
    <mesh material={P.steel} raycast={noRay} castShadow><boxGeometry args={[0.3, 0.74, 0.04]} /></mesh><mesh position-z={0.012} material={P.dark} raycast={noRay}><boxGeometry args={[0.25, 0.68, 0.03]} /></mesh>
    <group position={[0, 0.27, 0.028]}><Face w={0.22} h={0.06} map={label('lift', 'ЭТАЖ')} /></group>
    {([1, 2, 3] as const).map(n => { const y = (floor - n) * 0.15, body = <><mesh rotation-x={Math.PI / 2} material={n === floor ? lit : P.white} raycast={noRay}><cylinderGeometry args={[0.04, 0.043, 0.03, 26]} /></mesh><group position-z={0.016}><mesh raycast={noRay}><circleGeometry args={[0.034, 22]} /><meshBasicMaterial map={tex(`lift${n}`, () => canvas(96, 96, g => { g.fillStyle = n === floor ? '#ffdf9a' : '#e8e2d2'; g.fillRect(0, 0, 96, 96); g.fillStyle = '#1c1d1f'; g.font = `700 74px ${FONT}`; g.textAlign = 'center'; g.fillText(String(n), 48, 75); }, false))} /></mesh></group></>;
      return <group key={n} position-y={y * 1}><mesh position-z={0.03} raycast={noRay} material={P.steel}><torusGeometry args={[0.05, 0.007, 8, 28]} /></mesh>{n === floor ? <group ref={cap} position-z={0.035}>{body}</group> : <group position-z={0.035}>{body}</group>}</group>; })}
  </group>;
}
/** Кнопка вызова у дверей лифта */
function CallPlate({ pos, rot }: { pos: V3; rot: number }) { const P = MP(); return <group position={pos} rotation-y={rot}><mesh material={P.steel} raycast={noRay} castShadow><boxGeometry args={[0.2, 0.36, 0.03]} /></mesh><mesh position={[0, 0.02, 0.02]} rotation-x={Math.PI / 2} raycast={noRay} material={P.amber}><cylinderGeometry args={[0.04, 0.045, 0.03, 24]} /></mesh><mesh position={[0, 0.02, 0.018]} raycast={noRay} material={P.dark}><torusGeometry args={[0.052, 0.008, 8, 26]} /></mesh><group position={[0, -0.11, 0.017]}><Face w={0.16} h={0.05} map={label('call', 'ЛИФТ')} /></group></group>; }

/** Пожар в серверной: горят две стойки, кабель в лотке, пол и ленты. Раз в несколько секунд что-то рвётся */
const BURN: Hearth[] = [[79.5, 0.3, 5.45, 1.35, 2.5], [78.38, 0.9, 5.4, 0.95, 1.6], [80.7, 0.02, 6.0, 1.1, 1.25], [81.6, 3.2, 5.1, 1.0, 0.75], [83.0, 1.95, 6.3, 0.75, 1.15], [76.4, 3.2, 5.1, 0.7, 0.55]];
export const burning = () => net.quest.stage === S.alarm && !net.quest.flags.fireOut && alarmOn(net.quest.stage, net.quest.flags);
function RackFire() {
  const blasts = useMemo(() => makeBlasts(2), []), t = useRef(1.2), was = useRef(false), flash = useRef(0);
  const level = () => burning() ? 1 - THREE.MathUtils.smoothstep(jobK('fire'), 0.12, 0.98) : 0;
  useFrame(({ clock }, dt) => {
    const on = burning() && !net.quest.done, k = level(); if (on && !was.current) t.current = 0.9; was.current = on;
    if (on && k > 0.5 && (t.current -= dt) <= 0) {   // первый раз рвёт сильно — с него и начинается тревога; потом хлопают блоки питания
      const first = !net.quest.flags.fireOut && flash.current === 0, [x, y, z] = first ? [79.6, 1.5, 5.7] : [[78.4, 1.5, 5.6], [81.6, 3.2, 5.3], [82.9, 1.8, 6.4], [80.4, 1.1, 5.6]][Math.floor(Math.random() * 4)], d = Math.hypot(net.me.x - x, net.me.z - z);
      blasts.go(x, y, z, first ? 1.5 : 0.55); at(first ? 'boom' : 'spark', x, z, first ? 1.3 : 1.2); if (!first) at('boom', x, z, 0.35); flash.current = first ? 1 : 0.5; if (d < 12) combatUI.shake = Math.max(combatUI.shake, (first ? 0.9 : 0.25) * (1 - d / 12)); t.current = 5 + Math.random() * 6;
    }
    blasts.update(dt); if (flash.current > 0) flash.current = Math.max(0.001, flash.current - dt * 2.5);
    const l = lampOf('racks'); if (l && k > 0.02) { const c = clock.elapsedTime, f = 0.8 + Math.sin(c * 13) * 0.09 + Math.sin(c * 23 + 1) * 0.08 + Math.sin(c * 5) * 0.06; l.position.set(80 + Math.sin(c * 9) * 0.05, 1.8, 6.7); l.color.set('#ff5a1e'); l.distance = 13; l.intensity = 30 * k * f + flash.current * 90; }
  });
  return <><Fire at={BURN} level={level} /><primitive object={blasts.root} /></>;
}

const STASH: P[] = [[107.1, 38.6, -Math.PI / 2]];
function Tech() {
  const props = useMemo(() => ({
    chair: [[70.7, 7.6, -1.2], [70.9, 9.4, -1.9]] as P[], ext: [[83.5, 11.55, -Math.PI / 2], [103.5, 9.15, -Math.PI / 2]] as P[], cam: [[83.6, 8.5, -2.3, 1, 3.4], [84.5, 9.1, 0.9, 1, 3.4]] as P[],
    boxes: [[71.5, 12.95, 0.3, 0.9, 0.835], [99.5, 9.2, 0.4, 1, 1.0]] as P[], cart: [[75.1, 12.9, 0.05, 0.8]] as P[], power: [[86.8, 11.22, Math.PI, 1.6, 1.5], [98.4, 11.22, Math.PI, 1.6, 1.5], [68.3, 5.8, Math.PI / 2, 1.6, 1.6]] as P[], tool: [[81.9, 12.3, 2.6]] as P[], lamp: [[84.32, 8.75, Math.PI / 2, 1, 2.3]] as P[], alarm: [[84.28, 11.35, Math.PI / 2, 1.6, 1.5]] as P[],
  }), []);
  return (
    <>
      <Static make={makeTech} top={4.2} /><Decals list={DEC3} />
      <Leds at={rackLeds} near={[77, 9]} />
      <GuardianCore /><RackFire /><Reactor />
      <M00DoorLeaf id="range" x={94} z={8.5} axis="x" /><M00DoorLeaf id="server" x={84} z={10} axis="z" /><M00DoorLeaf id="reactor" x={94} z={11.5} axis="x" /><Lever pos={[88.8, 1.25, 8.95]} title="ПИТАНИЕ ПАНЕЛИ" job="m00_lever" on={() => { const f = net.quest.flags; return !f.m00 || !!(f.m00_wedge || f.m00_door || f.m00_held); }} /><Keypad /><Inst name="old_military_crate" list={STASH} /><LiftPanel pos={[105.53, 1.28, 42.2]} rot={-Math.PI / 2} floor={1} job="cargo3" />
      <Stencil text="ТИР" pos={[94, 0.03, 9.4]} w={1} h={0.4} /><Stencil text="НЕ ЗАХОДИТЬ ЗА БАРЬЕР" pos={[94, 0.03, 2.9]} w={4.4} h={0.42} color="#b5261a" /><Poster pos={[100.73, 2.2, 5.2]} rot={-Math.PI / 2} kind={2} s={1.1} />
      <Screen pos={[69.03, 1.18, 7.3]} rot={[0, Math.PI / 2, 0]} kind={1} /><Screen pos={[69.03, 1.18, 8.6]} rot={[0, Math.PI / 2, 0]} kind={0} /><Screen pos={[69.03, 1.18, 9.9]} rot={[0, Math.PI / 2, 0]} kind={2} color="#ffb84a" />
      <Inst name="SchoolChair_01" list={props.chair} /><Inst name="korean_fire_extinguisher_01" list={props.ext} /><Inst name="security_camera_01" list={props.cam} /><Inst name="cardboard_box_01" list={props.boxes} /><Inst name="industrial_storage_cart" list={props.cart} /><Inst name="power_box_01" list={props.power} /><Inst name="metal_toolbox" list={props.tool} /><Inst name="fire_alarm" list={props.alarm} />
      <Poster pos={[68.27, 2.35, 11.6]} rot={Math.PI / 2} kind={0} s={1.15} /><Poster pos={[91.3, 1.95, 11.2]} rot={Math.PI} kind={3} s={0.8} /><Poster pos={[83.73, 2.2, 12.4]} rot={-Math.PI / 2} kind={1} />
      <Stencil text="ВЫХОД · ЛЕСТНИЦА" pos={[81, 0.03, 10]} w={3.2} h={0.5} arrow={1} /><Stencil text="ЛЕСТНИЦА · УРОВЕНЬ 2" pos={[100.4, 0.03, 10]} w={3.6} h={0.5} arrow={1} /><Stencil text="РЕАКТОР" pos={[94, 0.03, 10.75]} w={1.6} h={0.4} /><Stencil text="2" pos={[108.5, 3.75, 10]} rot={[0, -Math.PI / 2, 0]} w={1} h={1} />
      <Stencil text="03" pos={[84.27, 2.2, 8.2]} rot={[0, Math.PI / 2, 0]} w={0.8} h={0.8} />
      <Beacon pos={[83.74, 3.25, 10]} rot={-Math.PI / 2} /><Beacon pos={[90.6, 3.3, 8.76]} /><Beacon pos={[101.2, 3.4, 8.76]} />
    </>
  );
}
/** «Глаз» ядра: светится, медленно крутит кольцо и следит за игроком; в тревогу — красный */
function GuardianCore() {
  const ring = useRef<THREE.Group>(null!), eye = useRef<THREE.Group>(null!);
  const plasma = useMemo(() => canvas(512, 256, g => { g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 46; i++) { const y = rnd() * 256, h = 1 + rnd() * 7; g.fillStyle = `rgba(255,255,255,${0.12 + rnd() * 0.5})`; g.fillRect(0, y, 512, h); } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.6 ? '0,0,0' : '255,255,255'},${0.2 + rnd() * 0.5})`; g.fillRect(Math.floor(rnd() * 64) * 8, Math.floor(rnd() * 32) * 8, 6 + rnd() * 40, 5); } for (let x = 0; x < 512; x += 64) { g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x, 0, 5, 256); } }), []);
  const glow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0a2028', emissive: '#58d8ff', emissiveIntensity: 1.8 }), []), column = useMemo(() => new THREE.MeshStandardMaterial({ color: '#050a0c', emissive: '#58d8ff', emissiveMap: plasma, emissiveIntensity: 2, roughness: 0.3 }), [plasma]), tmp = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, hot = alarmOn(net.quest.stage, net.quest.flags) && !net.quest.done; glow.emissive.lerp(tmp.set(hot ? '#ff3b1f' : '#58d8ff'), Math.min(1, dt * 3)); glow.emissiveIntensity = (hot ? 2 : 1.6) + Math.sin(t * (hot ? 7 : 1.4)) * 0.4;
    column.emissive.copy(glow.emissive); column.emissiveIntensity = glow.emissiveIntensity * 0.9; plasma.offset.y = t * (hot ? 0.16 : 0.05); plasma.offset.x = Math.floor(t * (hot ? 6 : 1.5)) * 0.125;
    ring.current.rotation.y += dt * (hot ? 1.1 : 0.25); const light = lampOf('core'); if (light) { light.color.copy(glow.emissive); light.intensity = hot ? 9 + Math.sin(t * 7) * 4 : 9; }
    const a = Math.atan2(net.me.x - 77.6, net.me.z - 8.8); let d = a - eye.current.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); eye.current.rotation.y += d * Math.min(1, dt * 2.5);
  });
  return (
    <group position={[77.6, 0, 8.8]}>
      <mesh position-y={2.05} material={column} raycast={noRay}><cylinderGeometry args={[0.42, 0.42, 1.5, 24]} /></mesh>
      <group ref={ring} position-y={2.85}>{Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[Math.sin(i * Math.PI / 6) * 0.62, 0, Math.cos(i * Math.PI / 6) * 0.62]} rotation-y={i * Math.PI / 6} material={i % 3 ? MP().rib : glow} raycast={noRay}><boxGeometry args={[0.2, 0.16, 0.1]} /></mesh>)}</group>
      <group ref={eye} position-y={2.05}><mesh position-z={0.72} rotation-x={Math.PI / 2} material={MP().rib} raycast={noRay}><cylinderGeometry args={[0.36, 0.42, 0.26, 28]} /></mesh><mesh position-z={0.86} material={glow} raycast={noRay} scale={[1, 1, 0.35]}><sphereGeometry args={[0.29, 24, 16]} /></mesh><mesh position-z={0.97} raycast={noRay}><circleGeometry args={[0.09, 20]} /><meshBasicMaterial color="#050808" /></mesh>{[-0.47, 0.49].map(y => <mesh key={y} position={[0, y, 0.84]} material={MP().steel} raycast={noRay}><boxGeometry args={[0.34, 0.14, 0.16]} /></mesh>)}</group>
      {[0, 1, 2, 3].map(i => <Screen key={i} pos={[Math.sin(i * Math.PI / 2) * 0.945, 1.25, Math.cos(i * Math.PI / 2) * 0.945]} rot={[0, i * Math.PI / 2, 0]} w={0.6} h={0.38} kind={i % 3} />)}
    </group>
  );
}
/** Проблесковый маяк на стене: плита с болтами, кронштейн, цоколь, красный плафон в решётке; внутри крутится отражатель. pos — точка на стене, rot — куда смотрит стена */
export function Beacon({ pos, rot = 0 }: { pos: V3; rot?: number }) {
  const g = useRef<THREE.Group>(null!), halo = useRef<THREE.Sprite>(null!), m = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a1208', emissive: '#ff2a12', emissiveIntensity: 0, transparent: true, opacity: 0.72, roughness: 0.15 }), []), hot = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffd8c8', emissive: '#ff5a30', emissiveIntensity: 0 }), []), P = MP();
  const map = tex('halo', () => canvas(128, 128, c => { const a = c.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, 'rgba(255,90,50,.9)'); a.addColorStop(0.3, 'rgba(255,40,16,.35)'); a.addColorStop(1, 'rgba(255,30,10,0)'); c.fillStyle = a; c.fillRect(0, 0, 128, 128); }, false));
  useFrame(({ clock }) => { const on = (alarmOn(net.quest.stage, net.quest.flags) && levelAt(net.me.x) === 3) || net.reactor != null || (net.quest.stage === S.door && net.door > 0.01), t = clock.elapsedTime * 6, k = Math.max(0, Math.sin(t)); g.current.rotation.y = t; m.emissiveIntensity = on ? 0.9 + k * 2.2 : 0.06; hot.emissiveIntensity = on ? 5 : 0; halo.current.visible = on; halo.current.material.opacity = 0.25 + k * 0.75; halo.current.scale.setScalar(0.7 + k * 0.5); });
  return <group position={pos} rotation-y={rot}>
    <mesh position-z={0.015} material={P.rib} raycast={noRay} castShadow><boxGeometry args={[0.26, 0.34, 0.03]} /></mesh>{[-0.1, 0.1].flatMap(x => [-0.13, 0.13].map(y => <mesh key={`${x}${y}`} position={[x, y, 0.035]} rotation-x={Math.PI / 2} material={P.steel} raycast={noRay}><cylinderGeometry args={[0.014, 0.014, 0.02, 6]} /></mesh>))}
    <mesh position={[0, -0.03, 0.13]} material={P.rib} raycast={noRay} castShadow><boxGeometry args={[0.07, 0.05, 0.22]} /></mesh><mesh position={[0, -0.09, 0.09]} rotation-x={-0.75} material={P.rib} raycast={noRay}><boxGeometry args={[0.04, 0.03, 0.2]} /></mesh>
    <group position={[0, 0, 0.2]}>
      <mesh material={P.dark} raycast={noRay} castShadow><cylinderGeometry args={[0.1, 0.12, 0.07, 20]} /></mesh><mesh position-y={0.04} material={P.yellow} raycast={noRay}><cylinderGeometry args={[0.104, 0.104, 0.015, 20]} /></mesh>
      <mesh position-y={0.11} material={m} raycast={noRay}><cylinderGeometry args={[0.078, 0.085, 0.13, 20, 1, true]} /></mesh><mesh position-y={0.175} material={m} raycast={noRay}><sphereGeometry args={[0.078, 20, 10, 0, 7, 0, Math.PI / 2]} /></mesh>
      <group ref={g} position-y={0.12}><mesh position-z={0.02} material={hot} raycast={noRay}><boxGeometry args={[0.07, 0.11, 0.012]} /></mesh><mesh position-z={-0.012} material={P.steel} raycast={noRay}><boxGeometry args={[0.09, 0.13, 0.015]} /></mesh></group>
      {[0, 1, 2, 3].map(i => <mesh key={i} rotation-y={i * Math.PI / 4} position-y={0.11} material={P.steel} raycast={noRay}><torusGeometry args={[0.1, 0.005, 6, 20, Math.PI]} /></mesh>)}<mesh position-y={0.11} rotation-x={Math.PI / 2} material={P.steel} raycast={noRay}><torusGeometry args={[0.1, 0.005, 6, 24]} /></mesh>
      <sprite ref={halo} position-y={0.12} raycast={noRay}><spriteMaterial map={map} blending={THREE.AdditiveBlending} depthWrite={false} transparent /></sprite>
    </group>
  </group>;
}

// ——————————————————————————————— уровень 2: жилой ———————————————————————————————
const L2: Style = { h: 3.6, low: 'blue', up: 'cream', rib: 3, dado: 1.15, door: 2.45 };
/** Булка с хрустящей коркой */
function loaf(b: Build, x: number, y: number, z: number, r: number, k = 1) { const g = new THREE.SphereGeometry(0.05 * k, 10, 8); g.scale(1, 0.75, 1.9); b.add('crust', g, [x, y, z], [0, r, 0]); }
/** Обед на подносе: тарелка, стакан, вилка и одно из блюд дня */
function meal(b: Build, x: number, y: number, z: number, kind: number) {
  b.box('tech', x, y + 0.012, z, 0.44, 0.02, 0.32); for (const k of [-1, 1]) { b.box('rib', x + k * 0.215, y + 0.025, z, 0.012, 0.025, 0.32); b.box('rib', x, y + 0.025, z + k * 0.155, 0.44, 0.025, 0.012); }
  b.cyl('white', x - 0.06, y + 0.032, z, 0.085, 0.018, undefined, 0.115, 24);
  if (kind === 0) { b.cyl('white', x - 0.06, y + 0.06, z, 0.07, 0.05, undefined, 0.1, 24); b.cyl('red', x - 0.06, y + 0.083, z, 0.09, 0.008, undefined, 0.09, 24); for (let i = 0; i < 5; i++) b.box(i % 2 ? 'leaf' : 'white', x - 0.06 + Math.sin(i * 2) * 0.045, y + 0.09, z + Math.cos(i * 2) * 0.045, 0.022, 0.006, 0.016, [0, i, 0]); }   // борщ
  else if (kind === 1) { for (let i = 0; i < 12; i++) b.sphere('sand', x - 0.09 + rnd() * 0.07, y + 0.05 + rnd() * 0.015, z - 0.05 + rnd() * 0.1, 0.018); for (const k of [-0.035, 0.03]) { const g = new THREE.SphereGeometry(0.04, 12, 8); g.scale(1, 0.5, 0.75); b.add('crust', g, [x, y + 0.055, z + k]); } b.sphere('leaf', x - 0.1, y + 0.05, z + 0.06, 0.02); }   // каша с котлетами
  else if (kind === 2) { for (let i = 0; i < 4; i++) b.box('orange', x - 0.1 + i * 0.026, y + 0.052, z, 0.018, 0.02, 0.12, [0, 0.2 * i, 0]); b.sphere('yellow', x - 0.02, y + 0.048, z + 0.03, 0.026); b.sphere('yellow', x - 0.02, y + 0.048, z - 0.035, 0.026); }   // овощи и яйца
  else { b.cyl('green', x - 0.06, y + 0.085, z, 0.042, 0.09); b.cyl('steel', x - 0.06, y + 0.132, z, 0.043, 0.006); b.cyl('steel', x - 0.005, y + 0.14, z, 0.04, 0.004, [0, 0, 1.1]); }   // тушёнка
  b.cyl(kind % 2 ? 'amber' : 'white', x + 0.14, y + 0.07, z - 0.08, 0.03, 0.09); loaf(b, x + 0.13, y + 0.045, z + 0.08, 0.6 + kind, 0.75); b.box('steel', x + 0.06, y + 0.027, z, 0.008, 0.005, 0.16);
}
function makeHome(b: Build) {
  for (const w of wallsIn(w => w.x > 120 && w.x < 250)) { const down = w.x < 139.8 && w.x < 140; if (down && w.x !== 140) { b.box('tech', w.x, 0.5, w.z, w.w, 6.2, w.d); continue; } wall(b, w, L2); }
  for (const [x, w] of [[143, 1.6], [149, 1.6], [155, 1.6], [161, 1.6], [169, 2.4]]) doorway(b, x, 2, w, 'x', L2); doorway(b, 159.5, -2, 3, 'x', L2, 0.5, 2.7); doorway(b, 140, 0, 2.4, 'z', L2); doorway(b, 182, 0, 2.4, 'z', L2);
  b.box('tile', 161, -0.05, 0, 42.4, 0.1, 4, undefined, 1); b.box('checker', 160, -0.05, -7.1, 20.4, 0.1, 10.4, undefined, 1.2); b.box('wood', 152, -0.05, 5.6, 24.4, 0.1, 7.2); b.box('checker', 169, -0.05, 5.6, 10, 0.1, 7.2, undefined, 0.8);
  b.box('ceil', 161, 3.68, -1.5, 42.6, 0.16, 22); for (let x = 141.5; x < 182; x += 4) b.box('rib', x, 3.5, 0, 0.24, 0.22, 4);
  for (let x = 143.5; x < 182; x += 4) tube(b, x, 3.59, 0, 1.5); for (const x of [143, 149, 155, 161, 169]) tube(b, x, 3.59, 6, 1.1, true, x === 169 ? 'cold' : 'lamp'); for (const x of [153, 160, 167]) for (const z of [-5, -9.5]) tube(b, x, 3.59, z, 1.5);
  // коридор: поручни, трубы под потолком, кабель
  b.pipe('pipe', 140.4, -1.45, 181.7, -1.45, 3.2, 0.12); b.pipe('copper', 140.4, -1.62, 181.7, -1.62, 2.98, 0.05); b.pipe('red', 140.4, 1.6, 181.7, 1.6, 3.25, 0.06); b.box('yellow', 161, 0.006, -0.9, 41, 0.012, 0.08);
  for (const [x0, x1] of [[140.6, 157.8], [161.3, 181.6]]) b.pipe('rail', x0, -1.66, x1, -1.66, 0.95, 0.03);
  // комнаты: кровать с одеялом и подушкой, полка с книгами, коврик, тумба
  for (const [i, x] of [141, 147, 153, 159].entries()) {
    b.box('rib', x, 0.36, 7.8, 1.0, 0.08, 2.0); for (const z of [6.85, 8.75]) { b.box('rib', x, 0.55, z, 1.0, 0.7, 0.06); for (const k of [-0.46, 0.46]) b.box('rib', x + k, 0.45, z, 0.07, 0.9, 0.07); } b.box('white', x, 0.48, 7.8, 0.92, 0.18, 1.9); b.box(i % 2 ? 'leather' : 'cloth', x, 0.56, 7.45, 0.97, 0.1, 1.25); b.box('white', x, 0.63, 8.5, 0.62, 0.12, 0.36, [0.12, 0, 0]);
    b.box('wood', x + 1.5, 1.7, 9.0, 1.3, 0.04, 0.26); for (let k = 0; k < 9; k++) b.box((['red', 'blue', 'green', 'leather', 'yellow'] as Mat[])[(k + i) % 5], x + 1.02 + k * 0.085, 1.72 + 0.12 + (k % 3) * 0.015, 9.02, 0.06, 0.24 + (k % 3) * 0.03, 0.18); b.box(i % 2 ? 'red' : 'green', x + 2, 0.008, 5.2, 1.9, 0.016, 1.3); b.box('wood', x + 1.05, 0.28, 8.8, 0.5, 0.56, 0.42);
    b.box('wood', x + 3.1, 0.72, 8.75, 1.4, 0.05, 0.6); for (const k of [-0.62, 0.62]) b.box('rib', x + 3.1 + k, 0.35, 8.75, 0.05, 0.7, 0.5);
  }
  // личное: А1 — радиолюбитель с гитарой, А2 — цветы и фотографии, Б1 — боксёр и шахматы, Б2 — модели и рисунки
  {
    const mug = (x: number, z: number, m: Mat) => { b.cyl(m, x, 0.8, z, 0.038, 0.1, undefined, 0.042, 16); b.torus(m, x + 0.05, 0.8, z, 0.026, 0.007); }, photo = (x: number, y: number, z: number, m: Mat, t = 0) => { b.box('wood', x, y, z, 0.26, 0.34, 0.025, [0, 0, t]); b.box('cream', x, y, z - 0.015, 0.21, 0.29, 0.006, [0, 0, t]); b.box(m, x, y - 0.05, z - 0.02, 0.17, 0.14, 0.004, [0, 0, t]); b.sphere('skin', x, y + 0.055, z - 0.02, 0.035); };
    // А1
    mug(143.65, 8.6, 'blue'); b.box('wood', 144.3, 0.86, 8.85, 0.46, 0.24, 0.2); b.box('burlap', 144.22, 0.86, 8.745, 0.24, 0.17, 0.01); b.cyl('gold', 144.44, 0.89, 8.74, 0.03, 0.02, [Math.PI / 2, 0, 0]); b.box('black', 143.95, 0.755, 8.6, 0.22, 0.015, 0.16, [0, 0.2, 0]); b.cyl('steel', 143.98, 0.78, 8.6, 0.012, 0.04);
    b.cyl('wood', 140.48, 0.3, 5.2, 0.2, 0.09, [Math.PI / 2, 0, 0], 0.2); b.cyl('wood', 140.48, 0.58, 5.2, 0.15, 0.09, [Math.PI / 2, 0, 0], 0.15); b.cyl('black', 140.48, 0.44, 5.15, 0.05, 0.01, [Math.PI / 2, 0, 0]); b.box('leather', 140.48, 1, 5.18, 0.055, 0.62, 0.03); b.box('leather', 140.48, 1.36, 5.18, 0.09, 0.14, 0.025); b.box('rib', 140.48, 0.05, 5.2, 0.4, 0.1, 0.22); b.box('rib', 140.48, 0.75, 5.27, 0.04, 1.4, 0.03);   // гитара на стойке
    photo(143.2, 1.75, 8.97, 'blue'); photo(143.55, 1.7, 8.97, 'green', 0.05);
    // А2
    mug(149.65, 8.6, 'yellow'); for (const [x, k] of [[150.4, 0], [150.65, 1]]) { b.cyl('orange', x, 0.82, 8.85, 0.07, 0.13, undefined, 0.09, 16); for (let i = 0; i < 6; i++) { const a = i + k; b.box('leaf', x + Math.sin(a) * 0.07, 0.98, 8.85 + Math.cos(a) * 0.07, 0.05, 0.012, 0.22, [0.9, a, 0]); } b.sphere(k ? 'red' : 'yellow', x, 1.1, 8.85, 0.035); }
    for (let i = 0; i < 5; i++) photo(149.2 + i * 0.36, 1.72 + (i % 2) * 0.12, 8.97, (['red', 'green', 'blue', 'teal', 'yellow'] as Mat[])[i], (i % 3 - 1) * 0.05); b.box('red', 148.1, 0.05, 6.55, 0.1, 0.09, 0.24); b.box('red', 148.26, 0.05, 6.6, 0.1, 0.09, 0.24, [0, 0.2, 0]);
    // Б1
    mug(155.65, 8.6, 'red'); for (let i = 0; i < 64; i++) b.box((i + (i >> 3)) % 2 ? 'wood' : 'cream', 156.1 + (i % 8) * 0.045, 0.755, 8.55 + (i >> 3) * 0.045, 0.045, 0.02, 0.045); for (let i = 0; i < 12; i++) b.cyl(i % 2 ? 'dark' : 'cream', 156.1 + (i * 3 % 8) * 0.045, 0.795, 8.55 + (i * 5 % 8) * 0.045, 0.014, 0.06, undefined, 0.008);
    b.cyl('steel', 153, 2.95, 5, 0.012, 1.3); b.cyl('leather', 153, 1.75, 5, 0.17, 1.1, undefined, 0.17, 20); for (const y of [1.3, 2.2]) b.cyl('dark', 153, y, 5, 0.174, 0.06, undefined, 0.174, 20); photo(155.3, 1.75, 8.97, 'red'); for (const s of [-1, 1]) b.sphere('red', 154.05 + s * 0.09, 0.64, 8.75, 0.085);
    // Б2
    mug(161.65, 8.6, 'green'); b.cyl('white', 162.35, 0.98, 8.8, 0.05, 0.4, undefined, 0.05, 16); b.cyl('red', 162.35, 1.24, 8.8, 0.05, 0.13, undefined, 0.004, 16); for (let i = 0; i < 3; i++) b.box('red', 162.35 + Math.sin(i * 2.1) * 0.07, 0.83, 8.8 + Math.cos(i * 2.1) * 0.07, 0.012, 0.14, 0.1, [0, i * 2.1, 0]);
    for (let i = 0; i < 4; i++) { const x = 161.2 + i * 0.42, y = 1.7 + (i % 2) * 0.14; b.box('cream', x, y, 8.985, 0.32, 0.24, 0.01, [0, 0, (i - 1.5) * 0.05]); b.cyl(i % 2 ? 'yellow' : 'orange', x - 0.06, y + 0.04, 8.976, 0.04, 0.006, [Math.PI / 2, 0, 0], 0.04, 16); b.box(i % 2 ? 'green' : 'blue', x, y - 0.07, 8.977, 0.26, 0.05, 0.005); } b.box('sand', 159.3, 0.2, 6.3, 0.4, 0.38, 0.3, [0, 0.3, 0]);
  }
  for (const x of [145.4, 151.4, 157.4, 163.4, 173.3]) { const d = x > 170 ? 1.6 : 1.2; b.box('blue', x, 1, 4, 0.6, 2, d); for (const z of d > 1.4 ? [3.6, 4.4] : [3.7, 4.3]) { b.box('rib', x - 0.31, 1.02, z, 0.02, 1.84, 0.55); for (const y of [1.6, 1.66, 1.72]) b.box('black', x - 0.325, y, z, 0.01, 0.025, 0.34); b.box('yellow', x - 0.335, 1.05, z + 0.2, 0.03, 0.14, 0.03); } }
  // медотсек: койка, ширма, хирургическая лампа, шкаф, монитор
  b.box('rib', 166.5, 0.4, 7.8, 1, 0.1, 2); b.box('white', 166.5, 0.55, 7.8, 0.94, 0.2, 1.94); b.box('cloth', 166.5, 0.66, 7.4, 0.96, 0.04, 1.1); b.box('white', 166.5, 0.72, 8.55, 0.6, 0.12, 0.36); for (const k of [0, 1, 2]) b.box('cloth', 167.75, 1.15, 7 + k * 0.66, 0.03, 1.6, 0.62, [0, (k % 2 - 0.5) * 0.35, 0]);
  b.cyl('rib', 166.5, 3.2, 6.9, 0.03, 0.8); b.cyl('white', 166.5, 2.72, 6.9, 0.36, 0.16, undefined, 0.12, 24); b.cyl('cold', 166.5, 2.63, 6.9, 0.3, 0.03, undefined, 0.3, 24); b.cyl('rib', 165.5, 0.95, 7, 0.02, 1.9); b.box('glass', 165.5, 1.75, 7, 0.14, 0.26, 0.08); b.box('tech', 172.2, 1.85, 9.18, 1.9, 0.9, 0.04); for (const y of [1.4, 1.84, 2.3]) b.box('white', 172.2, y, 9.04, 1.9, 0.035, 0.3); for (const k of [-0.95, 0, 0.95]) b.box('white', 172.2 + k, 1.85, 9.04, 0.04, 0.93, 0.3); b.box('glass', 172.2, 1.85, 8.89, 1.86, 0.86, 0.01); for (let k = 0; k < 18; k++) { const h = 0.12 + (k * 7 % 5) * 0.035; b.cyl((['red', 'white', 'green', 'copper', 'cloth'] as Mat[])[k * 3 % 5], 171.36 + (k % 9) * 0.205 + (k % 9 > 3 ? 0.05 : 0), (k < 9 ? 1.42 : 1.86) + h / 2, 9.04, 0.045, h); }
  b.box('white', 172.6, 0.85, 7.2, 1.6, 0.06, 0.8); b.box('tech', 172.6, 0.42, 7.2, 1.5, 0.82, 0.7); b.box('red', 169, 2.95, 1.7, 0.1, 0.32, 0.02); b.box('red', 169, 2.95, 1.7, 0.32, 0.1, 0.02);
  // кафетерий: столы с лавками, раздача, меню
  for (const [x, z] of [[154, -6], [160, -6], [154, -9.5], [160, -9.5]]) { b.box('white', x, 0.77, z, 2.4, 0.06, 1.0); b.box('rib', x, 0.73, z, 2.44, 0.04, 1.04); for (const k of [-0.8, 0.8]) { b.box('rib', x + k, 0.38, z, 0.1, 0.74, 0.1); b.box('rib', x + k, 0.05, z, 0.1, 0.08, 1.2); } for (const s of [-1, 1]) { b.box('red', x, 0.46, z + s * 0.86, 2.2, 0.07, 0.3); for (const k of [-0.8, 0.8]) b.box('rib', x + k, 0.22, z + s * 0.86, 0.06, 0.44, 0.06); } for (let k = 0; k < 3; k++) meal(b, x - 0.8 + k * 0.78, 0.8, z + (k % 2 - 0.5) * 0.46, (k + Math.round(x + z)) % 4); }
  b.box('tech', 150.75, 0.5, -8, 0.7, 1, 5.4); b.box('white', 150.8, 1.03, -8, 0.86, 0.06, 5.5); b.box('glass', 151.1, 1.35, -8, 0.03, 0.5, 5.2); b.box('rib', 150.95, 1.62, -8, 0.4, 0.04, 5.3); for (let k = 0; k < 6; k++) {   // раздача: гастроёмкости с едой, половники, хлеб, кастрюли
    const z = -10.2 + k * 0.85; b.box('steel', 150.72, 1.075, z, 0.5, 0.05, 0.66); b.box('dark', 150.72, 1.095, z, 0.42, 0.02, 0.58); const m = (['orange', 'leaf', 'sand', 'red', 'copper', 'yellow'] as Mat[])[k];
    for (let i = 0; i < 26; i++) { const X = 150.55 + rnd() * 0.34, Z = z - 0.24 + rnd() * 0.48; if (k === 1 || k === 4) b.box(m, X, 1.12 + rnd() * 0.03, Z, 0.07, 0.03, 0.045, [rnd(), rnd() * 3, rnd()]); else b.sphere(m, X, 1.115 + rnd() * 0.025, Z, 0.03 + rnd() * 0.02); }
    b.cyl('steel', 150.86, 1.2, z + 0.16, 0.009, 0.3, [0.5, 0, -0.5]);
  }
  for (const z of [-5.75, -5.45]) { b.cyl('steel', 150.62, 1.2, z, 0.13, 0.26); b.cyl('rib', 150.62, 1.335, z, 0.135, 0.02); b.sphere('black', 150.62, 1.36, z, 0.022); }   // кастрюли
  b.box('wood', 150.9, 1.1, -10.62, 0.36, 0.08, 0.24); for (let i = 0; i < 4; i++) loaf(b, 150.78 + i * 0.08, 1.17, -10.62, 0);
  // кухня за раздачей: полки с консервами и крупой, ящики овощей, холодильник
  b.box('steel', 150.42, 1.72, -9.2, 0.3, 0.03, 2.4); for (let i = 0; i < 16; i++) { const z = -10.3 + i * 0.145; if (i % 4 === 3) b.box('sand', 150.42, 1.84, z, 0.13, 0.2, 0.09); else b.cyl((['red', 'green', 'yellow'] as Mat[])[i % 3], 150.42, 1.79, z, 0.045, 0.12); }
  for (const [x, z, m] of [[151.6, -11.6, 'orange'], [152.2, -11.6, 'leaf'], [152.8, -11.6, 'red']] as [number, number, Mat][]) { for (const k of [-1, 1]) { b.box('wood', x + k * 0.25, 0.16, z, 0.03, 0.3, 0.42); b.box('wood', x, 0.16, z + k * 0.2, 0.5, 0.26, 0.03); } b.box('wood', x, 0.04, z, 0.5, 0.03, 0.4); for (let i = 0; i < 16; i++) { if (m === 'leaf') b.sphere('leaf', x - 0.17 + (i % 4) * 0.11, 0.24 + Math.floor(i / 12) * 0.07, z - 0.12 + (Math.floor(i / 4) % 3) * 0.12, 0.07); else b.sphere(m, x - 0.18 + rnd() * 0.36, 0.24 + rnd() * 0.08, z - 0.13 + rnd() * 0.26, 0.05); } }
  b.box('white', 154.6, 1.0, -11.65, 0.85, 2.0, 0.7); b.box('rib', 154.6, 1.35, -11.29, 0.8, 0.02, 0.02); for (const y of [0.9, 1.6]) b.box('steel', 154.28, y, -11.27, 0.03, 0.34, 0.05);
  // чайный столик у стены: самовар, стаканы в подстаканниках, пирожки
  b.box('wood', 163.4, 0.76, -11.6, 1.7, 0.06, 0.7); for (const k of [-0.75, 0.75]) b.box('rib', 163.4 + k, 0.37, -11.6, 0.07, 0.74, 0.6); b.cyl('copper', 162.9, 0.98, -11.6, 0.12, 0.3, undefined, 0.15, 20); b.cyl('copper', 162.9, 1.17, -11.6, 0.15, 0.08, undefined, 0.07, 20); b.sphere('copper', 162.9, 1.26, -11.6, 0.06); b.cyl('copper', 162.9, 0.92, -11.43, 0.016, 0.1, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) { b.cyl('amber', 163.3 + (i % 3) * 0.14, 0.845, -11.72 + Math.floor(i / 3) * 0.16, 0.034, 0.1); b.cyl('steel', 163.3 + (i % 3) * 0.14, 0.82, -11.72 + Math.floor(i / 3) * 0.16, 0.04, 0.05); } b.cyl('white', 163.98, 0.8, -11.55, 0.17, 0.02, undefined, 0.17, 24); for (let i = 0; i < 6; i++) loaf(b, 163.98 + Math.sin(i) * 0.09, 0.835 + (i > 3 ? 0.05 : 0), -11.55 + Math.cos(i * 1.9) * 0.08, i, 0.7);
  b.box('dark', 150.3, 2.35, -8, 0.06, 1.0, 4.2);
  // ——— лестница вниз в техтоннели
  stairs(b, 139.65, 0, 2.2, -1, 12, 0.3, -0.2); b.box('rib', 135.75, -1.1, 0, 0.1, 2.5, 1.9); b.box('green', 135.82, -1.2, 0, 0.08, 2.2, 1.5); b.box('hazard', 135.88, -2.1, 0, 0.04, 0.3, 1.5); b.box('amber', 135.9, 0.25, 0, 0.08, 0.1, 1.2); b.box('ceil', 137.6, 3.68, 0, 4.8, 0.16, 3.3); b.box('concrete', 137.6, -2.5, 0, 4.4, 0.1, 2.5);
  // ——— кабина лифта
  b.box('steel', 183.4, 0.01, 0, 2.4, 0.05, 2.36, undefined, 0.8); for (const s of [-1, 1]) { b.box('shutter', 183.4, 1.3, s * 1.17, 2.3, 2.5, 0.04); if (s < 0) b.pipe('rail', 182.5, s * 1.08, 184.3, s * 1.08, 1.0, 0.025, false); } b.box('shutter', 184.46, 1.3, 0, 0.04, 2.5, 2.3); b.box('rib', 183.4, 2.62, 0, 2.4, 0.1, 2.4); b.box('lamp', 183.4, 2.555, 0, 1.2, 0.04, 0.9);
  // ——— вентиляция в кафетерии: короб, открытая шахта, снятая решётка, ящик-ступенька
  b.box('black', 168.5, 1.45, -11.98, 1.15, 0.95, 0.06); for (const [w, h, dx, dy] of [[1.4, 0.13, 0, 0.53], [1.4, 0.13, 0, -0.53], [0.13, 1.2, 0.64, 0], [0.13, 1.2, -0.64, 0]]) b.box('hazard', 168.5 + dx, 1.45 + dy, -11.92, w, h, 0.14); b.box('rib', 168.5, 2.85, -11.85, 1.3, 1.5, 0.7); b.box('shutter', 168.5, 2.85, -11.48, 1.1, 1.3, 0.03); b.box('rib', 164, 3.25, -11.85, 9, 0.55, 0.7); for (let x = 160; x < 168; x += 1.3) b.box('dark', x, 3.25, -11.85, 0.06, 0.6, 0.76);
}
function Home() {
  const P = useMemo(() => ({
    stool: [143, 149, 155, 161].map(x => [x + 1.1, 8.0, x, 0.55] as P), ext: [[158.0 - 0.35, -1.6, 0], [171, 1.6, Math.PI], [181.5, -1.5, -0.8]] as P[], cam: [[140.5, 1.6, 0.8 + Math.PI / 2, 1, 2.95], [181.5, -1.5, -1.2, 1, 2.95]] as P[], clock: [[157.2, -1.72, 0, 1.4, 2.5], [150.28, -4.2, Math.PI / 2, 1.8, 2.6]] as P[], phone: [[174.6, 1.72, Math.PI, 1, 1.5]] as P[], lampD: [143.9, 149.9, 155.9, 161.9].map((x, i) => [x + 0.7, 8.85, 2 + i, 0.8, 0.82] as P),
    sofa: [[176.4, 1.35, Math.PI, 0.9], [146.2, -1.35, 0, 0.9]] as P[], plant: [[178.1, 1.45, 0], [144.6, -1.45, 1], [152, -2.9, 2], [167.5, -2.8, 4]] as P[], cabinet: [[170.0, 8.85, Math.PI, 0.95]] as P[], med: [[172.2, 7.2, 0.4, 1, 0.88], [171.8, 9.04, 0, 0.7, 2.33]] as P[], wheel: [[165, 3.2, 2.4]] as P[], lamps: [[146, -1.73, 0, 1, 2.35], [154, -1.73, 0, 1, 2.35], [166, -1.73, 0, 1, 2.35], [174, -1.73, 0, 1, 2.35]] as P[], boxes: [[169.6, -8.6, 0.4], [169.4, -8, 1], [169.5, -8.4, 2, 1, 0.34]] as P[], alarm: [[151.9, -1.73, 0, 1.6, 1.5], [167, 1.73, Math.PI, 1.6, 1.5]] as P[],
  }), []);
  return (
    <>
      <Static make={makeHome} top={3.6} /><Decals list={DEC2} />
      <Inst name="metal_stool_01" list={P.stool} /><Inst name="korean_fire_extinguisher_01" list={P.ext} /><Inst name="security_camera_01" list={P.cam} /><Inst name="wall_clock" list={P.clock} /><Inst name="vintage_telephone_wall_clock" list={P.phone} /><Inst name="desk_lamp_arm_01" list={P.lampD} /><Inst name="sofa_02" list={P.sofa} /><Inst name="potted_plant_02" list={P.plant} /><Inst name="drawer_cabinet" list={P.cabinet} /><Inst name="medical_box" list={P.med} /><Inst name="wheelchair_01" list={P.wheel} /><Inst name="industrial_wall_lamp" list={P.lamps} /><Inst name="cardboard_box_01" list={P.boxes} /><Inst name="fire_alarm" list={P.alarm} />
      <Poster pos={[148, 1.95, -1.72]} kind={0} /><Poster pos={[156, 1.95, -1.72]} kind={1} /><Poster pos={[164.4, 1.95, -1.72]} kind={2} /><Poster pos={[178.4, 1.95, -1.72]} kind={3} /><Plan pos={[151, 2.0, -1.71]} s={0.75} /><Plan pos={[179.6, 2.0, 1.71]} rot={Math.PI} s={0.75} /><Poster pos={[146.3, 1.9, 7.2]} rot={Math.PI / 2} kind={2} s={0.9} /><Poster pos={[163.7, 1.9, 7.2]} rot={-Math.PI / 2} kind={0} s={0.9} /><Poster pos={[160, 2.1, -11.97]} kind={0} s={1.5} /><Poster pos={[156, 2.0, -11.97]} kind={1} s={1.2} />
      <Screen pos={[173.98, 1.9, 6]} rot={[0, -Math.PI / 2, 0]} w={0.01} h={0.01} /><Screen pos={[150.34, 2.35, -8]} rot={[0, Math.PI / 2, 0]} w={3.9} h={0.95} kind={3} color="#ffcf7a" />
      <Stencil text="ВНИЗ · ТЕХТОННЕЛИ" pos={[142, 0.03, 0]} rot={[-Math.PI / 2, 0, 0]} w={2.8} h={0.46} arrow={-1} /><Stencil text="ЛИФТ · УРОВЕНЬ 1" pos={[179.8, 0.03, 0]} w={2.8} h={0.46} arrow={1} /><Stencil text="3" pos={[135.9, -0.9, 0]} rot={[0, Math.PI / 2, 0]} w={0.9} h={0.9} /><Stencil text="ВЕНТИЛЯЦИЯ" pos={[168.5, 2.88, -11.455]} rot={[0, 0, 0]} w={1.05} h={0.3} /><Stencil text="1" pos={[184.42, 1.75, -0.5]} rot={[0, -Math.PI / 2, 0]} w={0.6} h={0.6} />
      <LiftPanel pos={[183.6, 1.28, 1.11]} rot={Math.PI} floor={1} job="lift2" /><CallPlate pos={[181.73, 1.3, 1.6]} rot={-Math.PI / 2} /><RoomPips /><VentCover /><VentLadder /><VentCrate /><LiftDoors x={182} z={0} axis="z" on={['lift2', 'lift1']} open={(t, id) => id === 'lift2' ? t < 0.35 : t > RIDES.lift1.in} />
    </>
  );
}
/** Створки лифта: закрываются, когда кабина поехала, и открываются на месте. open(t) — по секундам сцены перехода */
export function LiftDoors({ x, z, axis, open, on, wide = 1.1, h = 2.48 }: { x: number; z: number; axis: 'x' | 'z'; open: (t: number, id: string) => boolean; on: string[]; wide?: number; h?: number }) {
  const a = useRef<THREE.Mesh>(null!), b = useRef<THREE.Mesh>(null!), k = useRef(1);
  useFrame((_, dt) => {
    let want = true; for (const r of net.rides.values()) if (on.includes(r.id)) want = open((performance.now() - r.at) / 1000, r.id) && want;
    k.current += Math.max(-dt * 2.2, Math.min(dt * 2.2, (want ? 1 : 0) - k.current)); const e = THREE.MathUtils.smootherstep(k.current, 0, 1) * (wide - 0.08), o = wide / 2 + e;
    if (axis === 'z') { a.current.position.z = -o; b.current.position.z = o; } else { a.current.position.x = -o; b.current.position.x = o; }
  });
  const g: V3 = axis === 'z' ? [0.07, h, wide] : [wide, h, 0.07], o0 = wide / 2 + wide - 0.08;   // с первого кадра — открыты (k = 1), а не сложены посреди проёма
  return <group position={[x, h / 2 + 0.01, z]}>{[a, b].map((r, i) => <mesh key={i} ref={r} position={axis === 'z' ? [0, 0, i ? o0 : -o0] : [i ? o0 : -o0, 0, 0]} raycast={noRay} material={MP().doorLeaf} castShadow receiveShadow><boxGeometry args={g} /></mesh>)}</group>;
}
/** В одиночку подсаживать некому: ящик стоит рядом с вентиляцией и встаёт под неё, когда игрок лезет */
function VentCrate() {
  const g = useRef<THREE.Group>(null!); useFrame((_, dt) => { const solo = net.roster.size <= 1, up = net.quest.flags.ladder || [...net.rides.values()].some(r => r.id === 'vent'); g.current.visible = solo; g.current.position.x = THREE.MathUtils.lerp(g.current.position.x, up ? 168.5 : 169.45, 1 - Math.exp(-dt * 8)); });
  return <group ref={g} position={[169.45, 0.27, -11.65]}><mesh material={MP().crateBox} raycast={noRay} castShadow><boxGeometry args={[0.6, 0.54, 0.5]} /></mesh></group>;
}
/** Верёвочная лестница из вентиляции: появляется, когда первый пролез и сбросил её */
function VentLadder() {
  const g = useRef<THREE.Group>(null!); useFrame(() => { g.current.visible = !!net.quest.flags.ladder; });
  return <group ref={g} position={[168.5, 0, -11.78]}>{[-0.2, 0.2].map(x => <mesh key={x} position={[x, 0.55, 0]} material={MP().prop} raycast={noRay}><cylinderGeometry args={[0.014, 0.014, 1.1, 6]} /></mesh>)}{[0.15, 0.42, 0.69, 0.96].map(y => <mesh key={y} position={[0, y, 0.01]} rotation-z={Math.PI / 2} material={MP().prop} raycast={noRay}><cylinderGeometry args={[0.02, 0.02, 0.46, 8]} /></mesh>)}</group>;
}
/** Решётка вентиляции: пока не открыта — закрывает шахту, подставили ящик или подсадили — висит на одной петле */
function VentCover() {
  const g = useRef<THREE.Group>(null!); useFrame((_, dt) => { const open = net.quest.flags.ladder || [...net.rides.values()].some(r => r.id === 'vent') ? 1 : 0, k = g.current.userData.k = THREE.MathUtils.lerp(g.current.userData.k ?? open, open, Math.min(1, dt * 5)); g.current.rotation.set(0, -k * 1.9, -k * 0.12); });
  return <group ref={g} position={[167.95, 1.45, -11.84]}><group position-x={0.55}>{[-0.5, 0.5].map(x => <mesh key={x} position-x={x} material={MP().steel} raycast={noRay}><boxGeometry args={[0.08, 1, 0.05]} /></mesh>)}{Array.from({ length: 8 }, (_, i) => <mesh key={i} position-y={-0.42 + i * 0.12} rotation-x={0.6} material={MP().steel} raycast={noRay}><boxGeometry args={[1.0, 0.085, 0.015]} /></mesh>)}</group></group>;
}

// ——————————————————————————————— уровень 1: атриум, пост, офис, гермодверь ———————————————————————————————
const L1: Style = { h: 7, low: 'blue', up: 'cream', rib: 3.7, dado: 1.3, door: 3.1 };
const LOW1: Style = { ...L1, h: 3.8 };
function makeEntry(b: Build) {
  for (const w of wallsIn(w => w.x < 60 && w.z < 19.6)) wall(b, w, w.z > 12 ? LOW1 : L1);
  for (const x of [-10, 0, 10]) doorway(b, x, 11.25, x ? 2 : 4, 'x', L1);
  // полы: плиты с «ковровой дорожкой» от лифта к двери и кругом в центре
  b.box('tile', 0, -0.05, 0, 36.4, 0.1, 22.4, undefined, 1.2); b.box('tile', 0, -0.05, 15.4, 8.4, 0.1, 8.2, undefined, 1.2); b.box('floorTech', -11.2, -0.05, 15.4, 14, 0.1, 8.2, undefined, 1.4); b.box('wood', 11.2, -0.05, 15.4, 14, 0.1, 8.2); b.box('red', 10, 0.012, 16.6, 5.4, 0.024, 3.6); b.box('yellow', 10, 0.008, 16.6, 5.7, 0.016, 3.9);
  for (const s of [-1, 1]) b.box('yellow', s * 1.6, 0.006, 6.6, 0.1, 0.012, 9); b.box('blue', 0, 0.003, 6.6, 3.1, 0.006, 9); b.cyl('blue', 0, 0.005, -1, 3.4, 0.01, undefined, 3.4, 56); b.add('yellow', new THREE.RingGeometry(3.4, 3.6, 64), [0, 0.012, -1], [-Math.PI / 2, 0, 0]); b.add('yellow', new THREE.RingGeometry(2.6, 2.68, 64), [0, 0.014, -1], [-Math.PI / 2, 0, 0]);
  b.box('ceil', 0, 7.08, 0, 36.6, 0.16, 22.6); b.box('ceil', 0, 3.88, 15.6, 36.6, 0.16, 8.2);
  // колонны: стальной сердечник, бетонная база, капитель и подкосы к балкам
  for (const x of [-5.5, 5.5]) for (const z of [-4, 4]) { b.box('rib', x, 3.5, z, 0.62, 7, 0.62); b.box('slab', x, 0.5, z, 0.92, 1.0, 0.92); b.box('hazard', x, 1.06, z, 0.9, 0.14, 0.9); b.box('blue', x, 2, z, 0.7, 1.7, 0.7); for (const k of [-1, 1]) { b.box('rib', x + k * 0.75, 6.2, z, 1.6, 0.16, 0.22, [0, 0, k * 0.75]); b.box('rib', x, 6.2, z + k * 0.75, 0.22, 0.16, 1.6, [-k * 0.75, 0, 0]); } b.box('lamp', x, 2.95, z, 0.74, 0.1, 0.74); }
  for (const z of [-8, -4, 0, 4, 8]) { b.box('rib', 0, 6.78, z, 36, 0.4, 0.26); b.box('dark', 0, 6.56, z, 36, 0.05, 0.4); } for (const x of [-11, -5.5, 5.5, 11]) b.box('rib', x, 6.85, 0, 0.22, 0.26, 22);
  // «купол»: световой фонарь над центром — эмблема «Купол-Строй»
  for (const [r, y] of [[3.5, 6.5], [2.4, 6.75], [1.2, 6.9]]) b.torus('rib', 0, y, -1, r, 0.1, [Math.PI / 2, 0, 0]); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.box('rib', Math.sin(a) * 2.3, 6.72, -1 + Math.cos(a) * 2.3, 0.08, 0.1, 2.5, [0.18, a, 0]); } b.torus('lamp', 0, 6.42, -1, 3.2, 0.07, [Math.PI / 2, 0, 0]); b.cyl('lamp', 0, 6.95, -1, 1.1, 0.04, undefined, 1.1, 32);
  for (const x of [-12, 12]) for (const z of [-6, 0, 6]) tube(b, x, 6.64, z + (z ? 0 : 1), 2); for (const x of [-14, -8, 8, 14]) tube(b, x, 3.79, 15.4, 1.5); tube(b, 0, 3.79, 15.4, 1.5);
  // галереи второго яруса вдоль боковых стен: настил, перила, двери и окна верхних кабинетов
  for (const s of [-1, 1]) {
    b.box('steel', s * 16.9, 3.75, 0, 2.5, 0.16, 22, undefined, 1.2); b.box('hazard', s * 15.64, 3.75, 0, 0.04, 0.2, 22); b.box('rib', s * 15.7, 3.6, 0, 0.14, 0.2, 22); for (let z = -10; z <= 10; z += 2) b.cyl('rail', s * 15.7, 4.35, z, 0.025, 1.1); for (const y of [4.35, 4.88]) b.pipe('rail', s * 15.7, -11, s * 15.7, 11, y, 0.03, false); for (const z of [-7.4, -2.6, 2.6, 7.4]) b.box('rib', s * 16.9, 3.2, z, 1.9, 0.14, 0.14, [0, 0, s * 0.5]);
    for (const z of [-5, 0, 5]) { b.box('dark', s * 17.94, 5.4, z, 0.08, 1.2, 2.3); b.box('lamp', s * 17.9, 5.4, z, 0.03, 1.0, 2.1); for (const k of [-0.5, 0, 0.5]) b.box('dark', s * 17.87, 5.4, z + k, 0.03, 1.0, 0.06); for (let y = 5.05; y < 5.9; y += 0.14) b.box('rib', s * 17.86, y, z, 0.02, 0.05, 2.1); } for (const z of [-8, 8]) { b.box('rib', s * 17.96, 4.9, z, 0.1, 2.1, 1.1); b.box('green', s * 17.92, 4.85, z, 0.1, 1.95, 0.9); }
    b.pipe('pipe', s * 17.75, -10.8, s * 17.75, 10.8, 3.25, 0.14); b.pipe('copper', s * 17.8, -10.8, s * 17.8, 10.8, 2.95, 0.06); b.pipe('red', s * 17.82, -10.8, s * 17.82, 10.8, 2.75, 0.045);
  }
  // грядки под фитолампами: единственная зелень убежища
  for (const [x, z] of [[-14.2, -7.4], [14.2, 3.2], [-14.2, 7.2]]) { for (const [w, d, dx, dz] of [[2.4, 0.08, 0, 0.55], [2.4, 0.08, 0, -0.55], [0.08, 1.1, 1.2, 0], [0.08, 1.1, -1.2, 0]]) b.box('green', x + dx, 0.28, z + dz, w, 0.56, d); b.box('soil', x, 0.46, z, 2.3, 0.1, 1.0); for (const k of [-1.1, 1.1]) b.box('rib', x + k, 1.1, z, 0.05, 1.7, 0.05); b.box('rib', x, 1.95, z, 2.4, 0.08, 0.3); b.box('grow', x, 1.895, z, 2.2, 0.03, 0.18); for (let k = 0; k < 26; k++) { const px = x - 1 + rnd() * 2, pz = z - 0.4 + rnd() * 0.8, h = 0.2 + rnd() * 0.35; for (const r of [0, 1.3, 2.4]) b.box('leaf', px, 0.5 + h / 2, pz, 0.16, h, 0.004, [rnd() * 0.7 - 0.35, r + rnd(), rnd() * 0.6 - 0.3]); } }
  // скамьи вокруг колонн
  for (const x of [-5.5, 5.5]) for (const s of [-1, 1]) { b.box('wood', x, 0.45, 4 + s * 0.68, 1.6, 0.06, 0.4); for (const k of [-0.6, 0.6]) b.box('rib', x + k, 0.22, 4 + s * 0.68, 0.06, 0.44, 0.34); }
  // ящики-укрытия: армейские, с обвязкой
  for (const c of WORLD.boxes.filter(c => c.kind === 'crate' && c.x < 60)) { b.box('green', c.x, c.h / 2, c.z, c.w, c.h, c.d); for (const y of [0.06, c.h - 0.05]) b.box('rib', c.x, y, c.z, c.w + 0.05, 0.1, c.d + 0.05); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('rib', c.x + sx * (c.w / 2 - 0.03), c.h / 2, c.z + sz * (c.d / 2 - 0.03), 0.1, c.h, 0.1); b.box('yellow', c.x, c.h * 0.6, c.z, c.w + 0.012, 0.08, c.d + 0.012); }
  // шкафы с костюмами химзащиты у двери, автоматы с газировкой, столики с шашками, доска объявлений, фонтанчик
  b.box('rib', -7, 1.1, -10.72, 2.5, 2.2, 0.5); for (let i = 0; i < 3; i++) { const x = -7.8 + i * 0.8; b.box('black', x, 1.12, -10.46, 0.7, 1.96, 0.02); b.box('yellow', x, 1.05, -10.43, 0.46, 1.1, 0.06); for (const k of [-0.15, 0.15]) b.box('yellow', x + k, 0.4, -10.43, 0.17, 0.5, 0.06); b.sphere('yellow', x, 1.78, -10.4, 0.16); b.box('dark', x, 1.78, -10.26, 0.2, 0.12, 0.04); b.box('glass', x, 1.12, -10.4, 0.72, 2.0, 0.02); } b.box('hazard', -7, 2.28, -10.6, 2.5, 0.14, 0.3);
  for (const [z, m] of [[-1.2, 'red'], [0.2, 'blue']] as [number, Mat][]) { b.box(m, 17.45, 1.05, z, 0.8, 2.1, 1.1); b.box('cold', 17.04, 1.45, z - 0.14, 0.03, 0.95, 0.66); for (let i = 0; i < 12; i++) b.cyl((['red', 'copper', 'green', 'yellow'] as Mat[])[i % 4], 17.0, 1.1 + Math.floor(i / 4) * 0.31, z - 0.38 + (i % 4) * 0.16, 0.045, 0.2); b.box('dark', 17.04, 1.4, z + 0.36, 0.03, 0.5, 0.2); b.box('black', 17.03, 0.42, z - 0.1, 0.03, 0.26, 0.7); b.box('lamp', 17.04, 2.0, z, 0.03, 0.14, 0.96); }
  for (const [x, z] of [[9.5, 7.4], [-8.8, 6.6]]) { b.cyl('white', x, 0.76, z, 0.6, 0.06, undefined, 0.6, 32); b.cyl('rib', x, 0.38, z, 0.06, 0.74); b.cyl('rib', x, 0.03, z, 0.34, 0.06, undefined, 0.3, 24); b.box('checker', x, 0.8, z, 0.44, 0.02, 0.44, undefined, 0.22); for (let i = 0; i < 9; i++) b.cyl(i % 2 ? 'red' : 'black', x - 0.16 + (i % 3) * 0.16, 0.82, z - 0.16 + Math.floor(i / 3) * 0.16, 0.03, 0.02); }
  b.box('wood', -17.95, 1.9, 2.6, 0.06, 1.5, 2.6); b.box('rib', -17.9, 2.68, 2.6, 0.1, 0.08, 2.7); b.box('rib', -17.9, 1.12, 2.6, 0.1, 0.08, 2.7); for (let i = 0; i < 14; i++) b.box((['white', 'cream', 'yellow', 'cloth'] as Mat[])[i % 4], -17.9, 1.45 + (i % 3) * 0.42 + rnd() * 0.08, 1.55 + (i % 7) * 0.34, 0.012, 0.3, 0.22, [rnd() * 0.2 - 0.1, 0, 0]);
  b.box('tech', -17.75, 0.5, 5.2, 0.5, 1.0, 0.6); b.box('steel', -17.75, 1.02, 5.2, 0.52, 0.06, 0.62); b.cyl('rail', -17.8, 1.16, 5.2, 0.02, 0.24);
  // терминалы у боковых стен и пульт с рычагом у двери
  for (const [x, z, s] of [[-17.6, -2, 1], [17.6, -6, -1]]) { b.box('tech', x, 0.55, z, 0.8, 1.1, 1.2); b.box('dark', x + s * 0.02, 1.12, z, 0.86, 0.06, 1.26); b.box('tech', x - s * 0.12, 1.5, z, 0.5, 0.72, 1.0); b.box('dark', x + s * 0.14, 1.5, z, 0.04, 0.6, 0.86); b.box('dark', x + s * 0.28, 1.17, z, 0.26, 0.04, 0.8, [0, 0, -s * 0.15]); b.box('amber', x - s * 0.12, 1.92, z, 0.12, 0.1, 0.12); }
  b.box('tech', 4.6, 0.6, -9.8, 1.1, 1.2, 0.7); b.box('hazard', 4.6, 0.16, -9.8, 1.14, 0.3, 0.74); b.box('dark', 4.6, 1.23, -9.8, 1.2, 0.06, 0.8); b.box('dark', 4.35, 1.42, -10, 0.5, 0.36, 0.1, [-0.4, 0, 0]); b.box('rib', 4.95, 1.28, -9.75, 0.2, 0.1, 0.4);
  // пилоны по бокам портала двери (сам портал — VaultDoor.tsx), балка над ним, разметка
  for (const s of [-1, 1]) { b.box('slab', s * 4.95, 3.5, -10.72, 0.7, 7, 0.75); b.box('hazard', s * 4.95, 0.7, -10.32, 0.7, 1.4, 0.06); b.cyl('copper', s * 4.95, 3.4, -10.2, 0.1, 3.6); b.cyl('rib', s * 4.95, 1.7, -10.2, 0.16, 1.5); b.box('rib', s * 4.95, 5.2, -10.28, 0.5, 0.3, 0.34); } b.box('hazard', 0, 0.014, -9.9, 7, 0.028, 0.5);
  // пост охраны: стол дежурного с мониторами, карта, шкафы, оружейная пирамида
  b.box('tech', -11, 0.42, 15, 2.9, 0.84, 0.9); b.box('dark', -11, 0.87, 15, 3.1, 0.06, 1.05); for (const k of [-0.9, 0, 0.9]) { b.box('dark', -11 + k, 1.2, 14.8, 0.7, 0.54, 0.4); b.box('dark', -11 + k, 0.92, 14.9, 0.3, 0.06, 0.3); }
  for (const [x, z, w, d] of [[-17.6, 13.5, 0.7, 2.6], [-17.6, 17.5, 0.7, 2.6], [17.6, 13.5, 0.7, 2.4]]) { b.box(x < 0 ? 'blue' : 'wood', x, 1.05, z, w, 2.1, d); const f = x < 0 ? 1 : -1; for (let i = 0; i < 4; i++) { const zz = z - d / 2 + (i + 0.5) * d / 4; b.box(x < 0 ? 'rib' : 'wood', x + f * 0.36, 1.05, zz, 0.02, 1.96, d / 4 - 0.05); if (x < 0) for (const y of [1.7, 1.77, 1.84]) b.box('black', x + f * 0.375, y, zz, 0.01, 0.025, 0.34); b.box('yellow', x + f * 0.385, 1.1, zz + 0.2, 0.03, 0.14, 0.03); } }
  b.box('rib', -6.5, 1.05, 18.95, 3, 2.1, 0.4); b.box('dark', -6.5, 1.1, 18.72, 2.8, 1.8, 0.04); for (let i = 0; i < 6; i++) { b.box('black', -7.6 + i * 0.44, 1.15, 18.62, 0.06, 1.1, 0.1); b.box('wood', -7.6 + i * 0.44, 0.72, 18.6, 0.07, 0.36, 0.14, [0.12, 0, 0]); } b.box('yellow', -6.5, 1.5, 18.6, 2.8, 0.04, 0.06);
  // проёмы и кабины: грузовой подъёмник с реактора и лифт с жилого уровня
  doorway(b, -13.5, 19.5, 3, 'x', LOW1, 0.5, 2.9); cab(b, -13.5, 21.1, 3, 3); doorway(b, 0, 19.5, 2.4, 'x', LOW1, 0.5, 2.55); cab(b, 0, 20.75, 2.4, 2.3, 2.6);
  // офис смотрителя: массивный стол, глобус, панели дерева, портрет, сейф
  b.box('wood', 10, 0.4, 17.3, 3.1, 0.8, 1.0); b.box('leather', 10, 0.83, 17.3, 3.3, 0.06, 1.2); b.box('rail', 10, 0.8, 17.3, 3.32, 0.03, 1.22); b.box('dark', 9.4, 1.1, 17.35, 0.6, 0.46, 0.42); for (const [x, z, w, d] of [[11.4, 19.2, 13.2, 0.06], [17.95, 16.9, 0.06, 3.8], [4.55, 15.4, 0.06, 7.4]]) b.box('wood', x, 0.75, z, w, 1.5, d); b.sphere('blue', 6.1, 1.05, 18.3, 0.3); b.cyl('rail', 6.1, 0.4, 18.3, 0.16, 0.8, undefined, 0.05); b.torus('rail', 6.1, 1.05, 18.3, 0.35, 0.02, [0, 0.4, 0]);
  b.box('dark', 16.8, 0.65, 18.6, 1.1, 1.3, 0.9); b.box('steel', 16.8, 0.65, 18.13, 0.94, 1.14, 0.05); b.torus('rail', 16.8, 0.7, 18.06, 0.14, 0.02); b.cyl('rail', 16.5, 0.7, 18.08, 0.045, 0.06, [Math.PI / 2, 0, 0]); b.box('rail', 11.3, 2.3, 19.2, 1.2, 1.5, 0.04);
  // вентиляция: сюда вылезают из кафетерия — короб под потолком, решётка лежит на полу
  b.box('rib', 13.5, 2.95, 12.0, 1.4, 0.9, 1.0); b.box('black', 13.5, 2.95, 12.52, 1.1, 0.66, 0.03); for (const [w, h, dx, dy] of [[1.3, 0.1, 0, 0.36], [1.3, 0.1, 0, -0.36], [0.1, 0.8, 0.6, 0], [0.1, 0.8, -0.6, 0]]) b.box('steel', 13.5 + dx, 2.95 + dy, 12.53, w, h, 0.08); b.box('rib', 9, 3.4, 11.95, 8.5, 0.6, 0.8); for (let i = 0; i < 7; i++) b.box('steel', 14.7, 0.05 + i * 0.002, 13.0 + i * 0.1, 1.0, 0.015, 0.06, [0.5, 0.3, 0]);
  // пещера: настил, крепь из балок, прожектор у выхода
  b.box('rust', 0, 0.012, -13.6, 5, 0.024, 4.4, undefined, 2); for (const z of [-16, -20, -24]) { for (const s of [-1, 1]) b.box('wood', s * 5.7, 2.4, z, 0.34, 4.8, 0.34, [0, 0, s * 0.05]); b.box('wood', 0, 4.8, z, 12, 0.36, 0.36); }   // что видно в пролом — CaveMouth (Level.tsx)
}
function Entry() {
  const P = useMemo(() => ({
    ext: [[-4.6, 10.8, Math.PI], [4.55, 12.2, -Math.PI / 2], [-17.6, 9.6, Math.PI / 2]] as P[], cam: [[-17.6, -10.6, 0.8, 1.2, 3.1], [17.6, 10.6, -2.4, 1.2, 3.1], [3.9, 12, -0.7, 1, 3.1]] as P[], clock: [[0, 10.94, Math.PI, 3.4, 5.2], [-9.6, 19.2, Math.PI, 1.3, 3.1]] as P[], plant: [[2.7, 18.4, 0, 1.2], [-2.7, 18.4, 2, 1.2], [16.9, 16.2, 1, 1.2], [5.2, 12.3, 3, 1.2]] as P[], sofa: [[-13.5, 10.45, Math.PI], [6.2, 10.45, Math.PI], [14.5, 10.45, Math.PI]] as P[], chairs: [[10, 18.4, 0]] as P[],
    stool: [[-11.6, 16.2, 0, 0.55], [-10.2, 16.3, 1, 0.55]] as P[], cabinet: [[7.2, 18.9, Math.PI]] as P[], lamp: [[11.2, 17.4, 2.4, 0.9, 0.95]] as P[], phone: [[-4.55, 13.2, -Math.PI / 2, 1, 1.5], [8.6, 11.55, 0, 1, 1.5]] as P[], desk: [[-14.2, 12.3, 0, 0.9]] as P[], tool: [[-14, 12.3, 0.4, 1, 0.71], [6.4, -9.9, 1]] as P[], boxes: [[-16.9, 15.5, 0.3], [-16.8, 15.6, 1, 1, 0.34], [16.8, -10, 0.5], [16.3, -10.2, 1.3], [16.6, -10.1, 0.1, 1, 0.34]] as P[], cart: [[12.6, -9.9, 0.1, 0.9]] as P[], gen: [[-12, -10, 0.1]] as P[], alarm: [[-4.4, 10.97, Math.PI, 2, 1.6], [4.4, 10.97, Math.PI, 2, 1.6]] as P[], wl: [[-8, -10.97, 0, 1.6, 3.0], [8, -10.97, 0, 1.6, 3.0], [-14, -10.97, 0, 1.6, 3.0], [14, -10.97, 0, 1.6, 3.0], [-6, 10.97, Math.PI, 1.6, 2.6], [6, 10.97, Math.PI, 1.6, 2.6]] as P[], crate: [[4.9, -13.4, 0.2], [-5.2, -17.4, 1], [-5.4, 12.6, Math.PI / 2]] as P[],
  }), []);
  return (
    <>
      <Static make={makeEntry} top={7} /><Decals list={DEC1} />
      <Inst name="korean_fire_extinguisher_01" list={P.ext} /><Inst name="security_camera_01" list={P.cam} /><Inst name="wall_clock" list={P.clock} /><Inst name="potted_plant_02" list={P.plant} /><Inst name="sofa_02" list={P.sofa} /><Inst name="ArmChair_01" list={P.chairs} /><Inst name="metal_stool_01" list={P.stool} /><Inst name="drawer_cabinet" list={P.cabinet} /><Inst name="desk_lamp_arm_01" list={P.lamp} /><Inst name="vintage_telephone_wall_clock" list={P.phone} /><Inst name="metal_office_desk" list={P.desk} /><Inst name="metal_toolbox" list={P.tool} /><Inst name="cardboard_box_01" list={P.boxes} /><Inst name="industrial_storage_cart" list={P.cart} /><Inst name="portable_generator" list={P.gen} /><Inst name="fire_alarm" list={P.alarm} /><Inst name="industrial_wall_lamp" list={P.wl} /><Inst name="old_military_crate" list={P.crate} />
      <Screen pos={[-17.44, 1.5, -2]} rot={[0, Math.PI / 2, 0]} w={0.8} h={0.54} kind={0} /><Screen pos={[17.44, 1.5, -6]} rot={[0, -Math.PI / 2, 0]} w={0.8} h={0.54} kind={2} color="#ffb84a" /><Screen pos={[4.35, 1.44, -9.94]} rot={[-0.4, 0, 0]} w={0.44} h={0.3} kind={1} />
      {[-0.9, 0, 0.9].map((k, i) => <Screen key={k} pos={[-11 + k, 1.2, 15.01]} w={0.58} h={0.42} kind={i} />)}<Screen pos={[9.4, 1.11, 17.12]} rot={[0, Math.PI, 0]} w={0.48} h={0.34} kind={2} />
      <Poster pos={[-12.6, 2.1, -10.96]} kind={0} s={1.5} /><Poster pos={[-9.4, 2.1, -10.96]} kind={2} s={1.5} /><Poster pos={[9.6, 2.1, -10.96]} kind={1} s={1.5} /><Poster pos={[7.7, 2.1, 10.96]} rot={Math.PI} kind={0} s={1.3} /><Poster pos={[-13.9, 2.1, 10.96]} rot={Math.PI} kind={1} s={1.3} /><Poster pos={[-3.96, 2, 14.6]} rot={Math.PI / 2} kind={3} s={1.2} /><Poster pos={[3.96, 2, 14.6]} rot={-Math.PI / 2} kind={2} s={1.2} /><Poster pos={[11.3, 2.3, 19.17]} rot={Math.PI} kind={2} s={1.2} />
      <Atom /><Banner pos={[-11, 5.2, -10.8]} /><Banner pos={[11, 5.2, -10.8]} />
      <Stencil text="67" pos={[0, 0.03, -1]} rot={[-Math.PI / 2, 0, 0]} w={3.4} h={2.6} /><Stencil text="ГЕРМОДВЕРЬ · НЕ СТОЯТЬ" pos={[0, 0.04, -8.9]} w={5} h={0.55} /><Stencil text="1" pos={[-2.1, 2.2, 19.2]} rot={[0, Math.PI, 0]} w={0.9} h={0.9} /><Plan pos={[-6.6, 2.2, 10.94]} rot={Math.PI} /><Plan pos={[-9.6, 2.0, 19.2]} rot={Math.PI} s={0.8} /><Plan pos={[-3.95, 2.1, 17.3]} rot={Math.PI / 2} s={0.8} /><Stencil text="ПОВЕРХНОСТЬ" pos={[0, 0.05, -14.6]} w={3.4} h={0.6} color="#d8d0b8" />
      <LiftDoors x={0} z={19.6} axis="x" wide={1.2} on={['lift2', 'lift1']} open={(t, id) => id === 'lift1' ? t < 0.35 : t > RIDES.lift2.in} /><LiftDoors x={-13.5} z={19.6} axis="x" wide={1.5} h={2.86} on={['cargo1', 'cargo3']} open={(t, id) => id === 'cargo1' ? t < 0.35 : t > RIDES.cargo3.in} /><CargoSign pos={[-13.5, 3.2, 19.16]} rot={Math.PI} to="ПОДЪЁМНИК ↓ РЕАКТОР" />
      <Beacon pos={[-4.95, 4.6, -10.34]} /><Beacon pos={[4.95, 4.6, -10.34]} />
      <Lever floor pos={[4.6, 1.3, -9.5]} title="" job="lever" on={() => net.door > 0.01 || !!net.quest.flags.doorOpen} /><PostDoor /><LiftPanel pos={[1.12, 1.28, 20.6]} rot={-Math.PI / 2} floor={2} job="lift1" /><LiftPanel pos={[-12.06, 1.28, 20.9]} rot={-Math.PI / 2} floor={3} job="cargo1" /><CallPlate pos={[1.75, 1.3, 19.23]} rot={Math.PI} /><CallPlate pos={[-11.6, 1.3, 19.23]} rot={Math.PI} />
    </>
  );
}
/** Подвесной атом под световым фонарём атриума: электроны бегут по орбитам, на тревоге — красные */
function Atom() {
  const g = useRef<THREE.Group>(null!), es = useRef<THREE.Group>(null!), glow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#123', emissive: '#8fe4ff', emissiveIntensity: 2.2 }), []);
  const [red, gold, rib] = useMemo(() => [['#b8402c', 0.2], ['#d8a624', 0.4], ['#c9a227', 0.6]].map(([c, m]) => new THREE.MeshStandardMaterial({ color: c as string, metalness: m as number, roughness: 0.4 })), []);
  const orbits = useMemo(() => [0, 1, 2].map(i => new THREE.Euler(Math.PI / 2 - 0.5, 0, i * Math.PI / 3 * 2, 'ZXY')), []), v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => { const t = clock.elapsedTime; g.current.rotation.y = t * 0.15; glow.emissive.set(net.reactor != null ? '#ff4a20' : '#8fe4ff'); es.current.children.forEach((m, i) => { const a = t * (0.9 + i * 0.22) + i * 2; m.position.copy(v.set(Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0).applyEuler(orbits[i])); }); });
  return (
    <group position={[0, 5.2, -1]}>
      <mesh position-y={0.9} material={rib} raycast={noRay}><cylinderGeometry args={[0.025, 0.025, 1.6, 8]} /></mesh>
      <group ref={g}>
        {Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, y = 1 - (i + 0.5) * 2 / 9, q = Math.sqrt(1 - y * y); return <mesh key={i} position={[Math.cos(a) * q * 0.19, y * 0.19, Math.sin(a) * q * 0.19]} material={i % 2 ? red : gold} raycast={noRay}><sphereGeometry args={[0.15, 16, 12]} /></mesh>; })}
        {orbits.map((r, i) => <mesh key={i} rotation={r} material={rib} raycast={noRay}><torusGeometry args={[1.25, 0.02, 8, 72]} /></mesh>)}
        <group ref={es}>{orbits.map((_, i) => <mesh key={i} material={glow} raycast={noRay}><sphereGeometry args={[0.09, 16, 12]} /></mesh>)}</group>
      </group>
    </group>
  );
}
/** Схема убежища на планшете: уровни, лестница, лифт, грузовой подъёмник — подсказывает, куда ведут переходы */
function Plan({ pos, rot = 0, s = 1 }: { pos: V3; rot?: number; s?: number }) {
  const map = tex('plan', () => canvas(768, 512, g => {
    g.fillStyle = '#d7cba4'; g.fillRect(0, 0, 768, 512); g.strokeStyle = 'rgba(60,70,80,.18)'; g.lineWidth = 1; for (let i = 0; i < 768; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(768, i); g.stroke(); }
    const T = (t: string, x: number, y: number, px: number, c = '#1f3346', al: CanvasTextAlign = 'left') => { g.fillStyle = c; g.font = `700 ${px}px ${FONT}`; g.textAlign = al; g.fillText(t, x, y); };
    T('СХЕМА УБЕЖИЩА 67', 384, 48, 34, '#8f2b1d', 'center'); g.lineWidth = 5; g.strokeStyle = '#1f3346';
    for (const [y, n, t, rooms] of [[90, '1', 'АТРИУМ · ПОСТ · ОФИС', 3], [230, '2', 'ЖИЛОЙ · МЕДОТСЕК · КАФЕТЕРИЙ', 5], [370, '3', 'СЕРВЕРНАЯ · РЕАКТОР', 2]] as [number, string, string, number][]) { g.fillStyle = 'rgba(56,89,122,.2)'; g.fillRect(130, y, 500, 84); g.strokeRect(130, y, 500, 84); for (let i = 1; i < rooms; i++) { g.beginPath(); g.moveTo(130 + 500 * i / rooms, y); g.lineTo(130 + 500 * i / rooms, y + 50); g.stroke(); } T(n, 80, y + 62, 60, '#8f2b1d', 'center'); T(t, 146, y + 74, 20); }
    g.lineWidth = 9; g.strokeStyle = '#d08a1a'; g.beginPath(); g.moveTo(590, 174); g.lineTo(590, 230); g.stroke(); T('ЛИФТ', 606, 210, 22, '#a3600c'); g.beginPath(); for (let i = 0; i < 5; i++) { g.lineTo(160 + i * 16, 370 - i * 11); g.lineTo(160 + i * 16, 370 - (i + 1) * 11); } g.stroke(); T('ЛЕСТНИЦА', 248, 350, 22, '#a3600c'); g.strokeStyle = '#9a2a1e'; g.beginPath(); g.moveTo(660, 410); g.lineTo(700, 410); g.lineTo(700, 130); g.lineTo(630, 130); g.stroke(); g.save(); g.translate(728, 290); g.rotate(-Math.PI / 2); T('ГРУЗОВОЙ ПОДЪЁМНИК', 0, 0, 22, '#9a2a1e', 'center'); g.restore(); T('ВЫ ЗДЕСЬ. ВЫ ВСЕГДА ЗДЕСЬ.', 384, 494, 20, '#1f3346', 'center');
    for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(80,55,25,${rnd() * 0.12})`; g.fillRect(rnd() * 768, rnd() * 512, 3 + rnd() * 10, 2); }
  }, false));
  return <group position={pos} rotation-y={rot}><mesh raycast={noRay} material={MP().dark}><boxGeometry args={[2.2 * s, 1.5 * s, 0.05]} /></mesh><mesh position-z={0.03} raycast={noRay}><planeGeometry args={[2.08 * s, 1.38 * s]} /><meshStandardMaterial map={map} roughness={0.8} /></mesh></group>;
}
/** Знамя с эмблемой «Купол-Строй»: купол, лучи, номер */
function Banner({ pos }: { pos: V3 }) {
  const map = tex('banner', () => canvas(256, 512, g => { g.fillStyle = '#23466b'; g.fillRect(0, 0, 256, 512); g.strokeStyle = '#d8a624'; g.lineWidth = 10; g.strokeRect(12, 12, 232, 488); g.fillStyle = '#d8a624'; g.beginPath(); g.arc(128, 230, 78, Math.PI, 0); g.fill(); g.fillRect(40, 238, 176, 12); g.fillStyle = '#23466b'; for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { g.save(); g.translate(128, 232); g.rotate(a); g.fillRect(-3, -80, 6, 80); g.restore(); } g.fillStyle = '#d8a624'; g.textAlign = 'center'; g.font = `700 120px ${FONT}`; g.fillText('67', 128, 385); g.font = `600 27px ${FONT}`; g.fillText('КУПОЛ-СТРОЙ', 128, 440); for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(i * 22, 0, 9, 512); } }, false));
  return <mesh position={pos} raycast={noRay}><planeGeometry args={[1.7, 3.2]} /><meshStandardMaterial map={map} roughness={0.95} side={THREE.DoubleSide} /></mesh>;
}

/** Всё убежище: рисуется только уровень, где стоит игрок */
export function Vault() {
  const [font, setFont] = useState(false); useEffect(() => { void document.fonts.ready.then(() => setFont(true)); }, []);   // плакаты рисуются шрифтом — ждём его загрузки
  if (!font) return null;
  return <><OnLevel n={3}><Tech /></OnLevel><OnLevel n={2}><Home /></OnLevel><OnLevel n={1}><Entry /></OnLevel></>;
}
