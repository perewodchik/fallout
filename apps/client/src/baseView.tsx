// Вид базы «Атом-Ойл»: старая заправка, постройки (одинаковые детали — одним InstancedMesh), призрак, меню стройки, склад.
// Правила — packages/shared/src/building.ts, управление — build.ts. Ламп-источников нет: число огней в сцене постоянное (lights.tsx).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { STATION, BASE, BASE_CX, BASE_CZ, BASE_TROPHY_WALL, BASE_SHAME_BOARD, BLUEPRINTS, BUILDER, BUILD_CATS, CELL, ITEMS, LEVEL, MATS, PAINTS, PIECES, PILES, SLAB, cellCenter, lacking, levelY, pieceCost, pieceHp, planCost, powerOf, usedLoad, inZone,
  type Inv, type Mat, type NewPiece, type Piece } from '@db/shared';
import { net } from './net';
import { SKY } from './Sky';
import { meterBox, pbr } from './pbr';
import { PAL } from './style/palette';
import { stdMat } from './style/materials';
import { loadGLTF } from './char/character';
import { build, canBuild, entries, nextPaint, updateBuild } from './build';
import { kb } from './input';

// ——— материалы ———
const WALL: Record<Mat, () => THREE.Material> = { metal: () => pbr('rusty_corrugated_iron', 2, { proj: true, metal: 0.5 }), wood: () => pbr('weathered_planks', 2, { proj: true }), concrete: () => pbr('cracked_concrete_wall', 3, { proj: true }) };
const FLOOR: Record<Mat, () => THREE.Material> = { metal: () => pbr('metal_plate', 2, { proj: true, metal: 0.5 }), wood: () => pbr('weathered_planks', 1.6, { proj: true, color: '#d8c7ae' }), concrete: () => pbr('cracked_concrete_wall', 3, { proj: true, color: '#d5d0c6' }) };
const rust = () => pbr('rusty_metal_02', 2, { proj: true, metal: 0.6 }), planks = () => pbr('weathered_planks', 1.2, { proj: true });
const S = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const cloth = S({ color: '#5f7482', roughness: 0.95 }), pillow = S({ color: '#d8cfbd', roughness: 1 }), amber = S({ color: '#ffd890', emissive: '#ffb23a', emissiveIntensity: 2.6 }), shade = S({ color: '#e9c98a', emissive: '#ffb45a', emissiveIntensity: 0.7, side: THREE.DoubleSide }), brass = S({ color: '#b98f3e', metalness: 0.85, roughness: 0.35 }), dark = S({ color: '#24221f', roughness: 0.6, metalness: 0.4 });
let netMat: THREE.Material | null = null;
function chain() {
  if (netMat) return netMat; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.strokeStyle = '#c8c6bd'; g.lineWidth = 5;
  for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 4.5); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return netMat = S({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 });
}

// ——— из чего состоит деталь: коробки и модели в её осях (низ этажа — y 0) ———
interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4 }
type Model = [string, number, number, number, number, number];   // модель, x, y, z, поворот, масштаб
const geoCache = new Map<string, THREE.BufferGeometry>();
const box = (w: number, h: number, d: number) => { const k = `${w}:${h}:${d}`; if (!geoCache.has(k)) geoCache.set(k, meterBox(w, h, d)); return geoCache.get(k)!; };
const cyl = (a: number, b: number, h: number, n = 12, open = false) => { const k = `c${a}:${b}:${h}:${n}:${open}`; if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(a, b, h, n, 1, open)); return geoCache.get(k)!; };
const M4 = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const partCache = new Map<string, Part[]>();
function parts(t: string, m: Mat): Part[] {
  const key = `${t}:${m}`; const had = partCache.get(key); if (had) return had;
  const out: Part[] = [], B = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => out.push({ geo: box(w, h, d), mat, at: M4(x, y, z, rx, ry, rz) });
  const C = (a: number, b: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0, n = 12) => out.push({ geo: cyl(a, b, h, n), mat, at: M4(x, y, z, rx, 0, rz) });
  const W = WALL[m](), F = FLOOR[m](), H = LEVEL, post = m === 'wood' ? planks() : rust(), T = 0.12;
  // каркас по углам: стена из профлиста или досок собрана на брусе, а не «коробка с текстурой»
  const frame = (h: number) => { for (const s of [-1, 1]) B(0.1, h, 0.16, post, s * 0.95, h / 2, 0); B(2, 0.1, 0.16, post, 0, h - 0.05, 0); };
  if (t === 'foundation') { B(2, 0.22, 2, pbr('cracked_concrete_wall', 2.4, { proj: true }), 0, -0.11, 0); }
  else if (t === 'floor') { B(2, 0.06, 2, F, 0, -0.03, 0); for (const x of [-0.7, 0, 0.7]) B(0.1, 0.1, 2, post, x, -0.1, 0); }
  else if (t === 'roof') { B(2.06, 0.04, 2.06, pbr('rusty_corrugated_iron', 2, { proj: true, metal: 0.5 }), 0, 0.12, 0, 0.08); for (const z of [-0.8, 0.8]) B(2, 0.12, 0.1, planks(), 0, 0, z); }
  else if (t === 'stairs') { for (let i = 0; i < 10; i++) B(1.4, 0.05, 0.26, planks(), 0, (i + 1) * 0.25 - 0.03, 0.87 - i * 0.19); for (const s of [-1, 1]) { B(0.07, 0.22, 3.12, rust(), s * 0.72, 1.2, 0, 0.92); B(0.04, 0.04, 3.1, rust(), s * 0.74, 2.1, 0, 0.92); for (const k of [-0.7, 0.1, 0.8]) B(0.04, 0.9, 0.04, rust(), s * 0.74, 1.25 - k * 1.28 + 0.4, k); } }
  else if (t === 'wall') { B(1.96, H - 0.16, T, W, 0, (H - 0.16) / 2, 0); frame(H - 0.14); if (m === 'metal') B(1.9, 0.07, 0.15, rust(), 0, 1.15, 0); if (m === 'wood') B(0.09, 2.5, 0.15, planks(), 0, 1.17, 0, 0, 0, 0.75); }
  else if (t === 'half') { B(1.96, 1.04, T, W, 0, 0.52, 0); for (const s of [-1, 1]) B(0.1, 1.08, 0.16, post, s * 0.95, 0.54, 0); B(2, 0.07, 0.22, post, 0, 1.07, 0); }
  else if (t === 'window') { B(1.96, 0.95, T, W, 0, 0.475, 0); B(1.96, 0.36, T, W, 0, 2.18, 0); for (const s of [-1, 1]) B(0.4, 1.05, T, W, s * 0.78, 1.475, 0); frame(H - 0.14); B(1.28, 0.07, 0.24, planks(), 0, 0.96, 0); B(1.28, 0.07, 0.18, planks(), 0, 2.0, 0); for (const s of [-1, 1]) B(0.07, 1.05, 0.18, planks(), s * 0.61, 1.47, 0); B(0.05, 1.05, 0.05, dark, 0, 1.47, 0); B(1.2, 0.05, 0.05, dark, 0, 1.47, 0); }
  else if (t === 'door') { for (const s of [-1, 1]) B(0.5, 2.34, T, W, s * 0.75, 1.17, 0); B(1, 0.26, T, W, 0, 2.22, 0); frame(H - 0.14); for (const s of [-1, 1]) B(0.08, 2.1, 0.2, planks(), s * 0.5, 1.05, 0); B(1.08, 0.08, 0.2, planks(), 0, 2.1, 0); }
  else if (t === 'barricade') { const w = pbr('rusty_corrugated_iron', 1.4, { proj: true, metal: 0.5 }); B(0.8, 1.15, 0.04, w, -0.62, 0.56, 0.02, 0.06, 0, -0.06); B(0.78, 1.0, 0.04, w, 0.02, 0.5, -0.05, -0.04, 0, 0.07); B(0.8, 1.2, 0.04, w, 0.64, 0.58, 0.03, 0.05, 0, -0.04); B(2, 0.12, 0.06, planks(), 0, 0.86, 0.09, 0, 0, 0.03); B(2, 0.12, 0.06, planks(), 0, 0.3, 0.09, 0, 0, -0.04); for (const s of [-0.75, 0.75]) B(0.09, 1.3, 0.09, planks(), s, 0.5, -0.3, 0.5); }
  else if (t === 'fence') { for (const s of [-1, 1]) C(0.035, 0.035, 1.9, rust(), s * 0.98, 0.95, 0); C(0.025, 0.025, 1.96, rust(), 0, 1.8, 0, 0, Math.PI / 2); out.push({ geo: box(1.94, 1.72, 0.001), mat: chain(), at: M4(0, 0.93, 0) }); }
  else if (t === 'bed') { const r = rust(); for (const z of [-0.97, 0.97]) { for (const s of [-1, 1]) C(0.025, 0.025, z < 0 ? 1.05 : 0.75, r, s * 0.45, z < 0 ? 0.52 : 0.37, z); for (const y of z < 0 ? [0.62, 0.82, 1.02] : [0.55, 0.73]) C(0.018, 0.018, 0.9, r, 0, y, z, 0, Math.PI / 2); } B(0.92, 0.06, 1.92, r, 0, 0.32, 0); B(0.9, 0.17, 1.88, pillow, 0, 0.44, 0); B(0.94, 0.12, 1.25, cloth, 0, 0.5, 0.32); B(0.94, 0.04, 0.22, pillow, 0, 0.56, -0.2); B(0.62, 0.13, 0.34, pillow, 0, 0.58, -0.72, 0.12); }
  else if (t === 'beacon') { const r = rust(); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B(0.05, 2.5, 0.05, r, x * 0.17, 1.22, z * 0.17, -z * 0.09, 0, x * 0.09); for (const y of [0.5, 1.1, 1.7]) { const k = 0.56 - y * 0.18; B(k, 0.04, 0.04, r, 0, y, k / 2); B(k, 0.04, 0.04, r, 0, y, -k / 2); B(0.04, 0.04, k, r, k / 2, y, 0); B(0.04, 0.04, k, r, -k / 2, y, 0); } C(0.18, 0.2, 0.08, r, 0, 2.5, 0); C(0.12, 0.14, 0.26, amber, 0, 2.67, 0); C(0.02, 0.15, 0.1, r, 0, 2.85, 0); B(0.5, 0.42, 0.3, dark, 0, 0.21, 0.02); C(0.008, 0.008, 0.9, r, 0.12, 3, 0); }
  else if (t === 'bell') { const w = planks(); for (const s of [-1, 1]) B(0.1, 2.15, 0.1, w, s * 0.42, 1.07, 0); B(1.05, 0.12, 0.12, w, 0, 2.1, 0); for (const s of [-1, 1]) B(0.07, 0.5, 0.07, w, s * 0.28, 1.9, 0, 0, 0, s * 0.8); C(0.07, 0.2, 0.26, brass, 0, 1.78, 0, 0, 0, 20); C(0.2, 0.24, 0.06, brass, 0, 1.62, 0, 0, 0, 20); C(0.035, 0.035, 0.1, dark, 0, 1.56, 0); C(0.006, 0.006, 0.5, dark, 0, 1.3, 0); }
  else if (t === 'lamp') { C(0.17, 0.19, 0.04, dark, 0, 0.02, 0); C(0.015, 0.015, 1.4, brass, 0, 0.72, 0); C(0.13, 0.22, 0.28, shade, 0, 1.52, 0, 0, 0, 18); C(0.05, 0.05, 0.1, amber, 0, 1.5, 0); }
  else if (t === 'bench') { B(0.5, 0.02, 0.35, rust(), 0.1, 0.86, 0.02); B(0.1, 0.14, 0.14, dark, 0.68, 0.92, 0.12); B(1.5, 0.5, 0.04, planks(), 0, 1.15, -0.28); for (const [x, l] of [[-0.5, 0.3], [-0.32, 0.22], [-0.15, 0.34], [0.35, 0.26]]) B(0.03, l, 0.02, dark, x, 1.16, -0.25); }
  else if (t === 'tv') B(0.65, 0.48, 0.5, planks(), 0, 0.24, 0);
  else if (t === 'neon') B(1.7, 0.5, 0.05, dark, 0, 1.75, 0);
  partCache.set(key, out); return out;
}
const MODELS: Record<string, Model[]> = {
  block: [['concrete_road_barrier', 0, 0, 0, 0, 1]], chest: [['metal_tool_chest', 0, 0, 0, 0, 1]], bench: [['WoodenTable_03', 0, 0, 0, 0, 1.02], ['metal_toolbox', -0.45, 0.85, 0.02, 0.3, 1]], table: [['WoodenTable_03', 0, 0, 0, 0, 1], ['metal_jerrycan', 0.4, 0.83, 0, 0.4, 0.4]],
  sofa: [['sofa_02', 0, 0, 0.06, 0, 1]], armchair: [['ArmChair_01', 0, 0, 0, 0, 1]], chair: [['SchoolChair_01', 0, 0, 0, 0, 1]], shelf: [['worn_metal_rack', 0, 0, 0, 0, 1], ['cardboard_box_01', -0.1, 1.02, 0, 1.5, 0.75], ['metal_toolbox', 0.2, 0.42, 0, 0.2, 0.9]], tv: [['Television_01', 0, 0.48, 0, 0, 1]],
  plant: [['potted_plant_02', 0.05, 0, 0.09, 0, 1]], generator: [['portable_generator', 0, 0, 0, 0, 1]], radio: [['WoodenTable_03', 0, 0, 0, 0, 0.6], ['vintage_radio_transceiver', 0.04, 0.5, -0.05, 0, 1]],
};
function placeOf(p: NewPiece, m = new THREE.Matrix4()) {
  const k = PIECES[p.t].kind, [cx, cz] = cellCenter(p.gx, p.gz), y = k === 'free' || k === 'sign' ? p.lv ? levelY(p.lv) : net.base && slabUnder(p) : levelY(p.lv);
  if (k === 'edge') return p.dir === 0 ? m.makeTranslation(cx, p.lv ? y : groundY(p), cz - 1) : m.makeRotationY(Math.PI / 2).setPosition(cx - 1, p.lv ? y : groundY(p), cz);
  return m.makeRotationY(p.rot).setPosition(k === 'cell' ? cx : p.x, y, k === 'cell' ? cz : p.z);
}
const at = (gx: number, gz: number) => { for (const q of net.base.pieces.values()) if (q.t === 'foundation' && q.gx === gx && q.gz === gz) return SLAB; return 0; };
const slabUnder = (p: NewPiece) => Math.max(at(Math.floor((p.x - BASE.x0) / CELL), Math.floor((p.z - BASE.z0) / CELL)), (build.ghost.includes(p) && build.entry.plan) || net.klodState?.plan?.includes(p) ? SLAB : 0);
const groundY = (p: NewPiece) => PIECES[p.t].cat === 'fence' ? Math.max(at(p.gx, p.gz), p.dir === 0 ? at(p.gx, p.gz - 1) : at(p.gx - 1, p.gz)) : SLAB;

const paintCol = new THREE.Color();
/** Вся база одной группой; пересобирается, когда что-то изменилось */
export function BaseView() {
  const root = useRef<THREE.Group>(null!), seen = useRef(-1), models = useRef(new Map<string, THREE.Group>()), neons = useRef<THREE.MeshStandardMaterial[]>([]), [, redo] = useState(0), { camera } = useThree(), shake = useRef(new Map<number, number>());
  useEffect(() => net.onFx(f => { if (f.k === 'build' && (f.what === 'hit' || f.what === 'break')) shake.current.set(Math.round(f.x * 10) * 1e4 + Math.round(f.z * 10), performance.now()); }), []);
  const rebuild = () => {
    const g = root.current; for (const c of [...g.children]) { c.removeFromParent(); (c as THREE.InstancedMesh).dispose?.(); if (c.userData.own) { const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } } neons.current = [];
    const groups = new Map<string, Piece[]>(); for (const p of net.base.pieces.values()) { const k = `${p.t}:${p.m}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(p); }
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], local: THREE.Matrix4, list: Piece[]) => { const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(); list.forEach((p, i) => im.setMatrixAt(i, placeOf(p, m).multiply(local))); if (list.some(p => p.c)) list.forEach((p, i) => im.setColorAt(i, paintCol.set(PAINTS[p.c ?? 0]?.[1] ?? '#ffffff'))); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); };
    for (const list of groups.values()) { const { t, m } = list[0];
      if (t === 'turret') continue;                                                         // турель с током рисует combat.tsx, без тока — тумба ниже
      for (const q of parts(t, m)) put(q.geo, q.mat, q.at, list);
      for (const [name, x, y, z, ry, s] of MODELS[t] ?? []) { const src = models.current.get(name); if (!src) { if (!models.current.has(name)) { models.current.set(name, null!); loadGLTF(`props/${name}.glb`).then(gl => { gl.scene.updateMatrixWorld(true); models.current.set(name, gl.scene); seen.current = -1; redo(n => n + 1); }).catch(() => {}); } continue; }
        const local = M4(x, y, z, 0, ry).scale(new THREE.Vector3(s, s, s)); src.traverse(o => { const q = o as THREE.Mesh; if (!q.isMesh) return; q.geometry.morphAttributes = {}; put(q.geometry, q.material, local.clone().multiply(q.matrixWorld), list); }); }
    }
    const { make, need } = powerOf(net.base.pieces.values()), on = make >= need && make > 0; amber.emissiveIntensity = on ? 2.6 : 0.5; shade.emissiveIntensity = on ? 0.7 : 0;
    for (const p of net.base.pieces.values()) { if (p.t === 'turret' && !on) { const b = new THREE.Mesh(box(0.5, 0.7, 0.5), rust()); b.position.set(p.x, slabUnder(p) + 0.35, p.z); b.castShadow = true; g.add(b); }
      if (p.t === 'neon') { const mat = neonMat(p.text || ' ', on), s = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.41), mat); s.userData.own = true; s.applyMatrix4(placeOf(p).multiply(M4(0, 1.75, 0.032))); g.add(s); if (on) neons.current.push(mat); } }
  };
  useFrame(({ clock }) => {
    if (seen.current !== net.base.version) { const k = net.base.version; seen.current = k; rebuild(); }
    if (neons.current.length) { const t = clock.elapsedTime; neons.current.forEach((m, i) => { m.emissiveIntensity = Math.sin(t * 1.7 + i * 5) > 0.985 ? 0.4 : 2.1; }); }
    updateBuild(camera);
  });
  return <><group ref={root} name="base" /><Ghost /><Outline /></>;
}
function neonMat(text: string, on: boolean) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 192; const g = c.getContext('2d')!; let px = 130; g.font = `700 ${px}px Oswald, Bahnschrift, Impact, sans-serif`; const w = g.measureText(text).width; if (w > 710) { px = Math.floor(px * 710 / w); g.font = g.font.replace(/\d+px/, `${px}px`); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff7a2a'; g.shadowBlur = on ? 34 : 0; g.strokeStyle = on ? '#ffb070' : '#6a5a4c'; g.lineWidth = 6; g.strokeText(text, 384, 102); if (on) { g.fillStyle = '#fff0dc'; g.fillText(text, 384, 102); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return S({ map: t, emissiveMap: t, emissive: '#ff9a50', emissiveIntensity: on ? 2.1 : 0, transparent: true, depthWrite: false });
}

/** Призрак: зелёный — можно, жёлтый — на пределе опоры, красный — нельзя */
const ghostMat = new THREE.MeshBasicMaterial({ color: '#35ff8a', transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }), ghostLine = new THREE.LineBasicMaterial({ color: '#35ff8a', transparent: true, opacity: 0.9 });
const edges = new Map<string, THREE.BufferGeometry>();
function fill(g: THREE.Group, list: NewPiece[], mat: THREE.Material, lineMat: THREE.LineBasicMaterial) {
    for (const p of list) { const base = placeOf(p), d = PIECES[p.t], add = (geo: THREE.BufferGeometry, at: THREE.Matrix4, line = true) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.matrix.copy(base).multiply(at); m.raycast = () => {}; m.renderOrder = 6; g.add(m);
        if (line) { if (!edges.has(geo.uuid)) edges.set(geo.uuid, new THREE.EdgesGeometry(geo, 30)); const l = new THREE.LineSegments(edges.get(geo.uuid)!, lineMat); l.matrixAutoUpdate = false; l.matrix.copy(m.matrix); l.raycast = () => {}; g.add(l); } };
      if (d.size && !parts(p.t, p.m).length || p.t === 'bench') add(box(...[d.size![0], d.size![2], d.size![1]] as [number, number, number]), M4(0, d.size![2] / 2, 0)); else for (const q of parts(p.t, p.m)) add(q.geo, q.at, list.length < 9); }
}
const planMat = new THREE.MeshBasicMaterial({ color: '#3fc4ff', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }), planLine = new THREE.LineBasicMaterial({ color: '#8be4ff', transparent: true, opacity: 0.9 });
/** Призрак своей стройки (зелёный) и план Клода (голубой, виден всем) */
function Ghost() { return <><OwnGhost /><PlanGhost /></>; }
function PlanGhost() {
  const root = useRef<THREE.Group>(null!), seen = useRef<unknown>(null);
  useFrame(() => { const plan = net.klodState?.plan ?? null; if (seen.current === plan) return; seen.current = plan; root.current.clear(); if (plan) fill(root.current, plan, planMat, planLine); });
  return <group ref={root} name="klodplan" />;
}
function OwnGhost() {
  const root = useRef<THREE.Group>(null!), seen = useRef(-1);
  useFrame(() => {
    const g = root.current; g.visible = build.on; if (!build.on) { seen.current = -1; return; } if (seen.current === build.rev) return; seen.current = build.rev; g.clear();
    const col = !build.place.ok ? '#ff4a30' : build.place.weak ? '#ffc23a' : '#35ff8a'; ghostMat.color.set(col); ghostLine.color.set(col);
    fill(g, build.ghost, ghostMat, ghostLine);
  });
  return <group ref={root} name="ghost" />;
}
/** Граница и сетка зоны — только в режиме стройки; снос и ремонт — рамка на детали под прицелом */
function Outline() {
  const g = useRef<THREE.Group>(null!), hl = useRef<THREE.Mesh>(null!), w = BASE.size * CELL;
  const [grid, mat] = useMemo(() => { const h = new THREE.GridHelper(w, BASE.size, '#35ff8a', '#35ff8a'); const m = h.material as THREE.LineBasicMaterial; m.transparent = true; m.opacity = 0.28; m.depthWrite = false; h.raycast = () => {}; return [h, new THREE.MeshBasicMaterial({ color: '#35ff8a', transparent: true, opacity: 0.6, depthWrite: false })]; }, [w]);
  useFrame(() => { g.current.visible = build.on; const a = build.on ? build.aim : null, m = hl.current; m.visible = !!a; if (!a) return; const d = PIECES[a.t], [cx, cz] = cellCenter(a.gx, a.gz), y = a.lv ? levelY(a.lv) : 0;
    if (d.kind === 'edge') { m.scale.set(a.dir ? 0.24 : 2.04, a.t === 'half' || a.t === 'barricade' ? 1.15 : LEVEL, a.dir ? 2.04 : 0.24); m.position.set(a.dir ? cx - 1 : cx, y + m.scale.y / 2, a.dir ? cz : cz - 1); m.rotation.y = 0; }
    else if (d.kind === 'cell') { m.scale.set(2.04, a.t === 'stairs' ? LEVEL : 0.26, 2.04); m.position.set(cx, a.t === 'stairs' ? y + LEVEL / 2 : levelY(a.lv) - 0.08, cz); m.rotation.y = 0; } else { m.scale.set(d.size![0] + 0.08, d.size![2] + 0.06, d.size![1] + 0.08); m.position.set(a.x, y + d.size![2] / 2, a.z); m.rotation.y = a.rot; } });
  return (
    <>
      <group ref={g} visible={false}><primitive object={grid} position={[BASE_CX, 0.04, BASE_CZ]} />
        {[[0, -1], [0, 1], [-1, 0], [1, 0]].map(([x, z]) => <mesh key={`${x}${z}`} position={[BASE_CX + x * w / 2, 0.1, BASE_CZ + z * w / 2]} material={mat} raycast={() => null}><boxGeometry args={[x ? 0.06 : w, 0.2, x ? w : 0.06]} /></mesh>)}</group>
      <mesh ref={hl} visible={false} raycast={() => null} renderOrder={5}><boxGeometry /><meshBasicMaterial color="#ffffff" transparent opacity={0.13} depthWrite={false} /></mesh>
    </>
  );
}

// ——— старая заправка «Атом-Ойл»: навес-тарелка, колонки, вывеска с атомом, верстак строителя, кучи завала ———
export function Station() {
  const paint = useMemo(() => pbr('painted_metal_shutter', 2.5, { proj: true, color: '#c8452f' }), []), cream = useMemo(() => pbr('painted_metal_shutter', 3, { proj: true, color: '#e6dcc2' }), []);
  const sign = useMemo(() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d')!; g.fillStyle = '#1d5560'; g.fillRect(0, 0, 1024, 384); g.strokeStyle = '#f3e3b4'; g.lineWidth = 14; g.strokeRect(16, 16, 992, 352); g.fillStyle = '#f3e3b4'; g.font = '700 190px Oswald, Bahnschrift, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('АТОМ-ОЙЛ', 512, 170); g.font = '500 58px Roboto Condensed, sans-serif'; g.fillText('топливо · вода · надежда кончилась', 512, 310);
    g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${90 + Math.random() * 50},${45 + Math.random() * 20},20,${Math.random() * 0.35})`; const x = Math.random() * 1024, r = Math.random() * 18; g.fillRect(x, Math.random() < 0.5 ? Math.random() * 60 : 320 + Math.random() * 64, r, r * 2.5); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return S({ map: t, emissiveMap: t, emissive: PAL.lampWarm, emissiveIntensity: 0, roughness: 0.6, metalness: 0.2 }); }, []);
  // ночью вывеска еле тлеет и мигает: издалека видно, куда идти
  useFrame(({ clock }) => { const t = clock.elapsedTime, blink = Math.sin(t * 1.7) > 0.93 || Math.sin(t * 23) * Math.sin(t * 3.1) > 0.8; (sign as THREE.MeshStandardMaterial).emissiveIntensity = SKY.night * (blink ? 0.12 : 0.6); });
  const r = rust(), gauge = useMemo(() => S({ color: '#f2ecd8', roughness: 0.4 }), []);
  return (
    <group name="station">
      {/* нарисовано в старых осях (навес на 519, 62) и одним куском стоит на STATION */}
      <group position={[STATION.x - 519, 0, STATION.z - 62]}>
      <mesh position={[519.5, 0.03, 62]} rotation-x={-Math.PI / 2} receiveShadow material={pbr('cracked_concrete_wall', 4, { proj: true, color: '#b9b2a4' })}><planeGeometry args={[11, 17, 1, 1]} /></mesh>
      {[58.5, 65.5].map(z => <mesh key={z} position={[519, 2, z]} material={r} castShadow><cylinderGeometry args={[0.16, 0.24, 4, 14]} /></mesh>)}
      {/* навес: перевёрнутая тарелка с красным ободом */}
      <mesh position={[519, 4.15, 62]} scale={[0.72, 1, 1.15]} material={cream} castShadow receiveShadow><cylinderGeometry args={[6, 4.6, 0.5, 40]} /></mesh>
      <mesh position={[519, 4.42, 62]} scale={[0.72, 1, 1.15]} material={paint} castShadow><cylinderGeometry args={[6.12, 6.12, 0.26, 40]} /></mesh>
      {[60.6, 63.4].map((z, i) => (
        <group key={z} position={[519, 0, z]} rotation-y={i ? 0.12 : -0.04}>
          <mesh position-y={0.1} material={pbr('cracked_concrete_wall', 2, { proj: true })} receiveShadow><boxGeometry args={[1.5, 0.2, 1.2]} /></mesh>
          <mesh position-y={0.85} material={paint} castShadow><boxGeometry args={[0.8, 1.35, 0.5]} /></mesh><mesh position-y={1.62} material={cream} castShadow><boxGeometry args={[0.86, 0.24, 0.56]} /></mesh>
          <mesh position={[0, 1.95, 0]} rotation-x={Math.PI / 2} material={gauge} castShadow><cylinderGeometry args={[0.27, 0.27, 0.12, 24]} /></mesh>
          {[-1, 1].map(s => <mesh key={s} position={[0, 1.2, s * 0.255]} material={gauge}><boxGeometry args={[0.5, 0.3, 0.02]} /></mesh>)}
          {[-1, 1].map(s => <mesh key={s} position={[s * 0.43, 0.75, 0.05]} material={dark}><boxGeometry args={[0.06, 0.7, 0.1]} /></mesh>)}
        </group>))}
      {/* столб с вывеской у дороги */}
      <group position={[517.5, 0, 70.5]} rotation-y={-0.12}>
        <mesh position-y={2.7} material={r} castShadow><cylinderGeometry args={[0.13, 0.18, 5.4, 12]} /></mesh>
        <mesh position={[0, 6.2, 0]} material={r} castShadow><boxGeometry args={[4.5, 1.75, 0.16]} /></mesh>
        {[0, 1].map(k => <mesh key={k} position={[0, 6.2, k ? -0.09 : 0.09]} rotation-y={k ? Math.PI : 0} material={sign}><planeGeometry args={[4.4, 1.65]} /></mesh>)}
        {[0, 1, 2].map(k => <mesh key={k} position-y={8} rotation={[0.35, k * 1.05, Math.PI / 2 * (k === 1 ? 1 : 0.4)]} material={brass}><torusGeometry args={[0.75, 0.035, 8, 40]} /></mesh>)}<mesh position-y={8} material={paint}><sphereGeometry args={[0.2, 18, 14]} /></mesh>
      </group>
      </group>
      <mesh position={[STATION.x, 3.45, STATION.z]} raycast={() => null}><sphereGeometry args={[0.1, 12, 8]} /><meshStandardMaterial color={PAL.cream} emissive={PAL.lampWarm} emissiveIntensity={1.6} /></mesh><mesh position={[STATION.x, 3.72, STATION.z]} material={r} raycast={() => null}><cylinderGeometry args={[0.012, 0.012, 0.5, 5]} /></mesh>
      <Builder /><Piles /><TrophyWall /><ShameBoard />
    </group>
  );
}
function Glb({ name, at: [x, y, z], ry = 0, s = 1 }: { name: string; at: [number, number, number]; ry?: number; s?: number }) {
  const [o, set] = useState<THREE.Object3D | null>(null);
  useEffect(() => { let off = false; loadGLTF(`props/${name}.glb`).then(g => { if (off) return; const c = g.scene.clone(true); c.traverse(m => { if ((m as THREE.Mesh).isMesh) m.castShadow = m.receiveShadow = true; }); set(c); }).catch(() => {}); return () => { off = true; }; }, [name]);
  return o ? <primitive object={o} position={[x, y, z]} rotation-y={ry} scale={s} /> : null;
}
/** Верстак строителя: доска с чертежом базы, инструменты, запас досок и листов */
function Builder() {
  const plan = useMemo(() => { const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d')!; g.fillStyle = '#1f4f86'; g.fillRect(0, 0, 512, 320); g.strokeStyle = 'rgba(220,235,255,.25)'; for (let i = 0; i < 512; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 320); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } g.strokeStyle = '#e8f1ff'; g.lineWidth = 4; g.strokeRect(80, 90, 190, 140); g.strokeRect(270, 130, 130, 100); g.beginPath(); g.moveTo(60, 90); g.lineTo(175, 30); g.lineTo(290, 90); g.stroke(); g.fillStyle = '#e8f1ff'; g.font = '600 26px Roboto Condensed, sans-serif'; g.fillText('НАША БАЗА. НЕ ТРОГАТЬ.', 110, 285); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return S({ map: t, roughness: 0.9 }); }, []);
  const w = planks(), x = BUILDER[0], z = STATION.z + 5.4;
  return (
    <group>
      <group position={[x, 0, z]}>
        <mesh position-y={0.88} material={w} castShadow receiveShadow><boxGeometry args={[2, 0.08, 0.9]} /></mesh>{[[-0.9, -0.35], [0.9, -0.35], [-0.9, 0.35], [0.9, 0.35]].map(([a, b]) => <mesh key={`${a}${b}`} position={[a, 0.42, b]} material={w} castShadow><boxGeometry args={[0.1, 0.84, 0.1]} /></mesh>)}
        <mesh position={[0, 1.6, 0.42]} material={w} castShadow><boxGeometry args={[1.9, 1.1, 0.05]} /></mesh><mesh position={[0, 1.6, 0.39]} rotation-y={Math.PI} material={plan}><planeGeometry args={[1.35, 0.85]} /></mesh><mesh position={[0, 0.3, 0]} material={w}><boxGeometry args={[1.8, 0.05, 0.7]} /></mesh>
      </group>
      <Glb name="metal_toolbox" at={[x - 0.65, 0.92, z - 0.1]} ry={0.4} /><Glb name="metal_jerrycan" at={[x + 0.7, 0.92, z]} ry={1} s={0.7} /><Glb name="metal_toolbox" at={[x + 0.2, 0.33, z]} ry={-0.2} />
      {Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[x + 1.9 + (i % 2) * 0.28, 0.06 + Math.floor(i / 2) * 0.09, z + 0.1]} rotation-y={0.04 * (i % 3 - 1)} material={w} castShadow><boxGeometry args={[0.24, 0.07, 2.4]} /></mesh>)}
    </group>
  );
}

/** Стена трофеев на базе «Атом-Ойл»: полки, табличка и 3D-трофеи собранных наборов и заслуг */
function TrophyWall() {
  const [count, setCount] = useState(0);
  const seenVer = useRef(-1);
  useFrame(() => {
    if (seenVer.current !== net.achievementsVersion) {
      seenVer.current = net.achievementsVersion;
      setCount(net.achievements?.trophies.length ?? 0);
    }
  });
  const w = useMemo(() => planks(), []);
  const r = useMemo(() => rust(), []);
  const goldMat = useMemo(() => stdMat({ color: PAL.vaultYellow, metalness: 0.75, roughness: 0.32 }), []);
  const tealMat = useMemo(() => stdMat({ color: PAL.teal, roughness: 0.6, metalness: 0.25 }), []);
  const coralMat = useMemo(() => stdMat({ color: PAL.coral, roughness: 0.65, metalness: 0.2 }), []);
  const headerMat = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = PAL.navy; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = PAL.vaultYellow; g.lineWidth = 8; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = PAL.cream; g.font = '700 46px Oswald, Bahnschrift, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('СТЕНА ТРОФЕЕВ', 256, 66);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return stdMat({ map: t, roughness: 0.75 });
  }, []);
  const trophySlots = Math.min(8, count);
  return (
    <group position={[BASE_TROPHY_WALL.x, 0, BASE_TROPHY_WALL.z]} rotation-y={Math.PI / 2} userData={{ passable: true }}>
      {/* Стойки на бетонной плите (зазор 0 — уходят в плиту на 2 см) */}
      {[-0.9, 0.9].map(sx => <mesh key={sx} position={[sx, 1.05, 0]} material={r} castShadow><boxGeometry args={[0.1, 2.14, 0.1]} /></mesh>)}
      {/* Задний щит */}
      <mesh position={[0, 1.28, -0.04]} material={w} castShadow receiveShadow><boxGeometry args={[1.95, 1.48, 0.06]} /></mesh>
      {/* Табличка сверху */}
      <mesh position={[0, 2.18, 0.02]} material={headerMat}><planeGeometry args={[1.7, 0.36]} /></mesh>
      {/* Две полки для трофеев */}
      {[0.88, 1.38].map(sy => <mesh key={sy} position={[0, sy, 0.14]} material={w} castShadow receiveShadow><boxGeometry args={[1.82, 0.06, 0.32]} /></mesh>)}
      {/* 3D-трофеи встают на полки по мере сбора наборов */}
      {Array.from({ length: trophySlots }, (_, i) => {
        const row = Math.floor(i / 4), col = i % 4;
        const tx = -0.62 + col * 0.41, ty = (row === 0 ? 1.41 : 0.91);
        const m = i % 3 === 0 ? goldMat : i % 3 === 1 ? tealMat : coralMat;
        return (
          <group key={i} position={[tx, ty, 0.14]}>
            <mesh position={[0, 0.04, 0]} material={r} castShadow><boxGeometry args={[0.16, 0.08, 0.16]} /></mesh>
            <mesh position={[0, 0.15, 0]} material={m} castShadow><cylinderGeometry args={[0.06, 0.045, 0.14, 12]} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Стенгазета «Доска позора» на базе «Атом-Ойл»: динамически показывает лидеров шуточных титулов */
function ShameBoard() {
  const [sig, setSig] = useState('');
  const seenVer = useRef(-1);
  useFrame(() => {
    if (seenVer.current !== net.achievementsVersion) {
      seenVer.current = net.achievementsVersion;
      const leaders = net.achievements?.shameLeaders ?? [];
      const next = leaders.slice(0, 4).map(l => `${l.name}:${l.count}:${l.titles.join(',')}`).join('|');
      if (next !== sig) setSig(next);
    }
  });
  const w = useMemo(() => planks(), []);
  const r = useMemo(() => rust(), []);
  const sheetMat = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 384;
    const g = c.getContext('2d')!;
    g.fillStyle = PAL.cream; g.fillRect(0, 0, 512, 384);
    g.strokeStyle = PAL.coral; g.lineWidth = 10; g.strokeRect(10, 10, 492, 364);
    g.fillStyle = PAL.danger; g.font = '700 44px Oswald, Bahnschrift, sans-serif';
    g.textAlign = 'center'; g.fillText('ДОСКА ПОЗОРА', 256, 56);
    g.fillStyle = PAL.rustDark; g.font = '500 20px Roboto Condensed, sans-serif';
    g.fillText('СТЕНГАЗЕТА БАЗЫ «АТОМ-ОЙЛ»', 256, 88);
    g.textAlign = 'left';
    const leaders = net.achievements?.shameLeaders ?? [];
    if (!leaders.length) {
      g.textAlign = 'center'; g.font = '600 24px Roboto Condensed, sans-serif';
      g.fillText('ПОКА ВСЕ ВЕДУТ СЕБЯ ПРИЛИЧНО', 256, 200);
      g.font = '400 18px Roboto Condensed, sans-serif';
      g.fillText('[E] Осмотреть стенгазету', 256, 240);
    } else {
      leaders.slice(0, 4).forEach((l, i) => {
        const y = 142 + i * 56;
        g.fillStyle = PAL.rustDark; g.font = '700 24px Oswald, sans-serif';
        g.fillText(`${i + 1}. ${l.name} (${l.count})`, 34, y);
        g.fillStyle = PAL.rust; g.font = '500 17px Roboto Condensed, sans-serif';
        g.fillText(l.titles.slice(0, 3).map(t => `«${t}»`).join(' · '), 34, y + 22, 444);
      });
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return stdMat({ map: t, roughness: 0.88 });
  }, [sig]);

  return (
    <group position={[BASE_SHAME_BOARD.x, 0, BASE_SHAME_BOARD.z]} rotation-y={Math.PI / 2} userData={{ passable: true }}>
      {[-0.82, 0.82].map(sx => <mesh key={sx} position={[sx, 1.0, 0]} material={r} castShadow><boxGeometry args={[0.09, 2.04, 0.09]} /></mesh>)}
      <mesh position={[0, 1.32, -0.03]} material={w} castShadow receiveShadow><boxGeometry args={[1.76, 1.32, 0.06]} /></mesh>
      <mesh position={[0, 1.32, 0.015]} material={sheetMat}><planeGeometry args={[1.6, 1.18]} /></mesh>
    </group>
  );
}
function Piles() {
  const [gone, set] = useState(''); useFrame(() => { const k = net.base.piles.join(); if (k !== gone) set(k); });
  return <>{PILES.map((p, i) => { const r = (k: number) => { const v = Math.sin((i * 17 + k) * 91.7) * 43758.5; return v - Math.floor(v); }, few = gone.includes(p.id), kind = p.give.concrete ? 'concrete' : p.give.wood ? 'wood' : 'junk';
    return (
      <group key={p.id} position={[p.x, 0, p.z]}>
        {Array.from({ length: few ? 3 : 15 }, (_, k) => { const a = r(k) * 6.28, d = r(k + 40) * (few ? 1.1 : 0.9), h = few ? 0.05 : (1 - d) * 0.55 * r(k + 7) + 0.1, long = 0.7 + r(k + 3) * 1.1;
          return <mesh key={k} position={[Math.cos(a) * d, h, Math.sin(a) * d]} rotation={[r(k + 9) * 0.5 - 0.25, a * 2, r(k + 5) * 0.7 - 0.35]} castShadow receiveShadow material={kind === 'concrete' ? k % 4 ? pbr('cracked_concrete_wall', 2, { proj: true }) : rust() : k % 3 ? planks() : pbr('rusty_corrugated_iron', 1.5, { proj: true, metal: 0.5 })}>
            <boxGeometry args={kind === 'concrete' ? k % 4 ? [0.35 + r(k) * 0.5, 0.22 + r(k + 2) * 0.22, 0.4 + r(k + 1) * 0.4] : [0.03, 0.03, long] : k % 3 ? [0.16, 0.05, long] : [0.7, 0.025, 0.7 + r(k) * 0.4]} /></mesh>; })}
        {kind === 'junk' && !few && <><Glb name="old_tyre" at={[0.9, 0, 0.5]} ry={0.5} /><Glb name="cardboard_box_01" at={[-0.8, 0, 0.6]} ry={1.1} /><Glb name="Television_01" at={[0.1, 0.42, -0.5]} ry={2.4} /></>}{/* бочка у кучи — в SURFACE_PROPS (modelProps.ts): вид и коробка из одного списка */}
      </group>); })}</>;
}

// ——— интерфейс: меню стройки ———
const nameOf = (r: string) => (ITEMS[r]?.name ?? r).toLowerCase();
function Cost({ cost }: { cost: Inv }) { const have = (r: string) => (net.base.stock[r] ?? 0) + (net.inv.items[r] ?? 0); return <>{Object.entries(cost).map(([r, n]) => <span key={r} className={have(r) < n ? 'bad' : ''}>{nameOf(r)} {n}<u>/{have(r)}</u></span>)}</>; }
export function BuildHud() {
  const raid = net.base.raid, list = [...net.base.pieces.values()], { make, need } = powerOf(list);
  const top = raid ? <div className="raid">НАЛЁТ · ВРАГОВ: {raid.left}</div> : null;
  if (!build.on) return <>{top}{canBuild() && inZone(net.me.x, net.me.z, 2) && !net.panel && !net.dlg.node && <div className="buildtip"><kbd>{kb('KeyB')}</kbd> строить</div>}</>;
  const e = build.entry, d = e.plan ? null : PIECES[e.id], bp = e.plan ? BLUEPRINTS[e.id] : null, cost = d ? pieceCost(d, build.mat) : planCost(build.ghost), a = build.aim, full = a ? pieceHp(PIECES[a.t], a.m) : 0;
  const items = entries(build.cat), cur = build.idx[build.cat], from = Math.max(0, Math.min(items.length - 7, cur - 3));
  return (
    <>{top}
      <div className="buildhud">
        <nav>{BUILD_CATS.map(([id, n], i) => <span key={id} className={id === build.cat ? 'on' : ''}><kbd>{i + 1}</kbd>{n}</span>)}</nav>
        <div className="cols">
          <ul>{from > 0 && <li className="more">▲</li>}{items.slice(from, from + 7).map((x, i) => <li key={x.id} className={from + i === cur ? 'on' : ''}>{x.name}</li>)}{from + 7 < items.length && <li className="more">▼</li>}</ul>
          <div className="what">
            <b>{e.name}</b>{(d?.mat || bp) && <em>материал: {MATS[build.mat].name}</em>}<p>{d?.note ?? bp?.note ?? ''}</p>
            <div className="cost"><Cost cost={cost} /></div>
            <small className={build.place.ok ? build.place.weak ? 'weak' : '' : 'bad'}>{build.place.ok ? build.place.weak ? 'Держится на пределе: снесут стену — рухнет' : 'Можно ставить' : build.place.why}{!build.place.ok && lacking(cost, [net.base.stock, net.inv.items]).length > 0 && build.place.why.startsWith('Не хватает') ? ': ' + lacking(cost, [net.base.stock, net.inv.items]).map(([r, n]) => `${nameOf(r)} ${n}`).join(', ') : ''}</small>
          </div>
          <div className="stat"><label>НАГРУЗКА</label><i><b style={{ width: `${usedLoad(list) / BASE.budget * 100}%` }} /></i><span>{usedLoad(list)} / {BASE.budget}</span><label>ТОК</label><span className={need > make ? 'bad' : ''}>{need} / {make}{need > make ? ' · не хватает' : ''}</span>
            {a && <><label>ПОД ПРИЦЕЛОМ</label><span>{PIECES[a.t].name} · {Math.ceil(a.hp / full * 100)}%</span></>}</div>
        </div>
        <footer><kbd>ЛКМ</kbd>поставить <kbd>Колесо</kbd>деталь <kbd>{kb('KeyR')}</kbd>повернуть <kbd>{kb('KeyT')}</kbd>материал {a ? <><kbd>{kb('KeyX')}</kbd>разобрать <kbd>{kb('KeyF')}</kbd>покрасить: {PAINTS[nextPaint(a)][0]} </> : null}{a && a.hp < full ? <><kbd>{kb('KeyE')}</kbd>починить </> : null}<kbd>{kb('KeyV')}</kbd>{build.top ? 'обычный вид' : 'вид сверху'} <kbd>{kb('KeyZ')}</kbd>отменить <kbd>{kb('KeyB')}</kbd>закончить</footer>
      </div>
    </>
  );
}
/** Склад базы: компоненты, разборка хлама */
export function StockPanel() {
  const inv = net.inv.items, stock = net.base.stock, ids = Object.keys(ITEMS).filter(i => ITEMS[i].cat === 'part' && ((inv[i] ?? 0) > 0 || (stock[i] ?? 0) > 0)), junk = Object.keys(inv).filter(i => ITEMS[i]?.cat === 'junk' && inv[i] > 0).length;
  const move = (item: string, n: number) => net.build({ do: 'stock', item, n });
  return (
    <div className="panel hub stock">
      <header>СКЛАД БАЗЫ<span className="tag warn">ОБЩИЙ НА ВСЕХ</span></header>
      <div className="hublist">
        {ids.map(i => <div key={i} className="hrow2"><span>{ITEMS[i].name}<br /><em>у вас {inv[i] ?? 0}</em></span><b>{stock[i] ?? 0}</b><span className="two"><button disabled={!inv[i]} onClick={() => move(i, 999)}>СЛОЖИТЬ</button><button disabled={!stock[i]} onClick={() => move(i, -5)}>ВЗЯТЬ 5</button></span></div>)}
        {!ids.length && <p className="muted">Пусто. Разберите завалы вокруг базы или принесите хлам.</p>}
      </div>
      <footer><button onClick={() => net.build({ do: 'stockall' })}>СЛОЖИТЬ ВСЁ{junk ? ' И РАЗОБРАТЬ ХЛАМ' : ''}</button><button onClick={() => net.closePanel()}>ЗАКРЫТЬ</button><span className="muted">Стройка берёт материалы со склада, потом из карманов</span></footer>
    </div>
  );
}
export function NeonPanel({ id }: { id: string }) {
  const [text, set] = useState(net.base.pieces.get(+id)?.text ?? ''), ok = () => { net.build({ do: 'text', id: +id, text }); net.closePanel(); };
  return <div className="panel hub neonbox"><header>ВЫВЕСКА</header><input autoFocus maxLength={12} value={text} onChange={e => set(e.target.value.toUpperCase())} onKeyDown={e => { if (e.key === 'Enter') ok(); }} /><footer><button onClick={ok}>ГОТОВО</button><button onClick={() => net.closePanel()}>ОТМЕНА</button><span className="muted">{12 - text.length} букв осталось</span></footer></div>;
}
