// Места пустоши (M6, places.ts): деревня Сухой Ключ, база рейдеров «Колесо», город Гора Мусора, Тихая Гавань, обломки «Буревестника»,
// Застава Хмыря, Хутор. Столкновения и логика — packages/shared/src/places.ts и сервер (Towns.ts); здесь только вид.
// Модели машин-развалин — наши же кузова (carModels.ts) в ржавчине; покрышки, клетки, палатки, дирижабль — собраны кодом;
// текстуры и мелкие модели — Poly Haven (CC0, apps/client/public/assets/CREDITS.md).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FORT, inPost, PLACE_BOXES, HUTS, TOWNS, WHEEL, GORA, VOICE_TAPES, ZOTOV_JOURNALS, placeAt, wantedFlag, levelAt, floorAt, type Box, type CarType, type Town } from '@db/shared';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { carModel } from './carModels';
import { Inst, Sign, type P } from './Surface';
import { IzdelieBomb, IzdelieLandmarks, WagonGate } from './Izdelie';
import { LuckyShow3D } from './LuckyShow';
import { QuestsP46Props3D } from './QuestsP46';
import { Mednogorsk3D } from './MednogorskWorld';
import { Points } from './Points';
import { HomesInteriors3D } from './HomesInteriors';
import { Arsenal } from './Arsenal';
import { UnionElevator3D } from './UnionElevator';
import { Spots } from './Spots';
import { TownLife, builtHut, houseOf } from './TownLife';
import { UnionYard } from './UnionYard';
import { Post3 } from './Post3';
import { ZavtraHorizon3D } from './ZavtraCity';
import { VaultsSurface3D } from './VaultsExtra';

/** Форт Ордена рисует Arsenal.tsx, Пост № 3 — Post3.tsx */
const inFort = (b: Box) => inPost(b.x, b.z, 2) || b.x > FORT.x0 - 6 && b.x < FORT.x1 + 6 && b.z > FORT.z0 - 6 && b.z < FORT.z1 + 6;   // с башнями: их выступ рисует Fort.tsx
const PLACE_SET = new Set<Box>(PLACE_BOXES);
/** Коробки мест рисуются здесь, а не в SurfaceBoxes */
export const isPlaceBox = (b: Box) => PLACE_SET.has(b);

const rng = (seed: number) => { let s = seed % 233280; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const MAT = {
  planks: () => pbr('weathered_planks', 2),
  darkPlanks: () => pbr('weathered_planks', 2, { color: '#8a7a68' }),
  iron: () => pbr('rusty_corrugated_iron', 2, { metal: 0.5 }),
  ironRoof: () => pbr('rusty_corrugated_iron', 2, { color: '#8a6a5a', metal: 0.4 }),
  rust: () => pbr('rusty_metal_02', 2, { metal: 0.6 }),
  plate: () => pbr('metal_plate', 2, { metal: 0.5 }),
  concrete: () => pbr('cracked_concrete_wall', 2),
  shutter: (color: string) => pbr('painted_metal_shutter', 2.5, { color }),
};
const RUBBER = std({ color: '#191715', roughness: 0.96 });
export const HULK = std({ color: '#ffffff', metalness: 0.35, roughness: 0.82 });
// ржавчина пятнами поверх краски: без неё кузова похожи на пластмассовые
HULK.onBeforeCompile = sh => {
  sh.vertexShader = 'varying vec3 vHu;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHu = position * 2.3;\n#ifdef USE_INSTANCING\n vHu += instanceMatrix[3].xyz;\n#endif');
  sh.fragmentShader = `varying vec3 vHu; float hh(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float ha = hn(vHu) * .6 + hn(vHu * 3.1) * .3 + hn(vHu * 11.) * .16; vec3 hr = mix(vec3(.2, .085, .04), vec3(.42, .2, .09), hn(vHu * 5.));
    diffuseColor.rgb = mix(diffuseColor.rgb * (.55 + .4 * hn(vHu * 1.7)), hr, smoothstep(.4, .58, ha)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.4, .31, .21), smoothstep(.5, .9, normalize(vNormal).y) * .35);`);
};
const CANVAS = std({ color: '#b9a888', roughness: 1, side: THREE.DoubleSide });
const ENVELOPE = std({ color: '#c8bea4', roughness: 0.95, side: THREE.DoubleSide });
const DARK = new THREE.MeshBasicMaterial({ color: '#0b0907' });
const GLOW = std({ color: '#fff0c8', emissive: '#ffcf7a', emissiveIntensity: 2.2 });
const BARS = std({ color: '#4a3a2c', metalness: 0.7, roughness: 0.6 });

// ——— покрышки: все стопки мест — один InstancedMesh ———
function Tyres() {
  const mesh = useMemo(() => {
    const list: THREE.Matrix4[] = [], r = rng(31), t = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const b of PLACE_BOXES) {
      if (b.kind !== 'tyres') continue;
      const nx = Math.max(1, Math.round(b.w / 0.78)), nz = Math.max(1, Math.round(b.d / 0.78)), layers = Math.max(1, Math.round(b.h / 0.26));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const top = layers - (r() < 0.35 ? Math.floor(r() * 3) : 0);
        for (let k = 0; k < top; k++) {
          const x = b.x - b.w / 2 + (i + 0.5) * b.w / nx + (r() - 0.5) * 0.08, z = b.z - b.d / 2 + (j + 0.5) * b.d / nz + (r() - 0.5) * 0.08;
          q.setFromEuler(e.set(Math.PI / 2 + (r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12));
          list.push(t.clone().compose(new THREE.Vector3(x, 0.13 + k * 0.26, z), q, new THREE.Vector3(1, 1, 1)));
        }
      }
    }
    const g = new THREE.TorusGeometry(0.3, 0.13, 8, 18);
    const im = new THREE.InstancedMesh(g, RUBBER, list.length); list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); return im;
  }, []);
  return <primitive object={mesh} />;
}

// ——— развалины машин: наши кузова, ржавые, без колёс, по одному InstancedMesh на модель ———
const WRECK_TYPES: CarType[] = ['farmer', 'sand'];
const WRECK_PAINT = ['#6a3c24', '#7a4a2c', '#5a5040', '#4f6a64', '#8a4a34', '#6a5a3a'];
const WRECK_PARTS = new Set(['paint', 'rust', 'wood', 'dark']);   // без хрома, стёкол, фар и сидений: ободрано, и вершин втрое меньше
/** Ободранный кузов: геометрия и длина, м */
export function wreckGeo(type: CarType) {
  const keep: THREE.BufferGeometry[] = []; for (const [k, g] of carModel(type).parts) if (WRECK_PARTS.has(k)) keep.push(g);
  return mergeGeometries(keep, false);
}
function Wrecks() {
  const meshes = useMemo(() => {
    const boxes = PLACE_BOXES.filter(b => b.kind === 'wreck'), r = rng(7), out: THREE.InstancedMesh[] = [];
    WRECK_TYPES.forEach((type, ti) => {
      const keep: THREE.BufferGeometry[] = [];
      for (const [k, g] of carModel(type).parts) if (WRECK_PARTS.has(k)) keep.push(g);
      const geo = mergeGeometries(keep, false); if (!geo) return;
      geo.computeBoundingBox(); const len = geo.boundingBox!.max.z - geo.boundingBox!.min.z;
      // по скоплению на каждый край карты — чтобы камера отсекала дальнее целиком
      for (const west of [true, false]) {
        const mine = boxes.filter((b, i) => i % WRECK_TYPES.length === ti && (b.x < 500) === west); if (!mine.length) continue;
        const im = new THREE.InstancedMesh(geo, HULK, mine.length), t = new THREE.Matrix4(), col = new THREE.Color();
        mine.forEach((b, i) => {
          const s = Math.min(1.15, Math.max(0.7, Math.max(b.w, b.d) / len));
          const ry = (b.w > b.d ? Math.PI / 2 : 0) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.12;
          t.compose(new THREE.Vector3(b.x, -0.12 - r() * 0.08, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, ry, (r() - 0.5) * 0.1)), new THREE.Vector3(s, s, s));
          im.setMatrixAt(i, t); im.setColorAt(i, col.set(WRECK_PAINT[Math.floor(r() * WRECK_PAINT.length)]));
        });
        im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); out.push(im);
      }
    });
    return out;
  }, []);
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
}

// ——— Гора: куча хлама из листов, ящиков, бочек и покрышек ———
function Pile({ b }: { b: Box }) {
  const { junk, rubber } = useMemo(() => {
    const r = rng(Math.round(b.x * 7 + b.z)), j: THREE.Matrix4[] = [], c: THREE.Color[] = [], ty: THREE.Matrix4[] = [];
    const PAL = ['#6a4a34', '#8a7a62', '#5a6a6a', '#a8432e', '#c9a227', '#7a6a5a', '#4a5a3a'];
    for (let i = 0; i < 170; i++) {
      const u = r() * 2 - 1, v = r() * 2 - 1, rad = Math.hypot(u, v); if (rad > 1) continue;
      const h = b.h * Math.pow(1 - rad, 0.8) * (0.7 + r() * 0.3), y = r() * h;
      const sx = 0.6 + r() * 2.2, sy = 0.2 + r() * 1.0, sz = 0.6 + r() * 2.2;
      j.push(new THREE.Matrix4().compose(new THREE.Vector3(b.x + u * b.w / 2, y, b.z + v * b.d / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.2, r() * 6.3, (r() - 0.5) * 1.2)), new THREE.Vector3(sx, sy, sz)));
      c.push(new THREE.Color(PAL[Math.floor(r() * PAL.length)]));
    }
    for (let i = 0; i < 26; i++) {
      const u = r() * 2 - 1, v = r() * 2 - 1; if (Math.hypot(u, v) > 1) continue;
      ty.push(new THREE.Matrix4().compose(new THREE.Vector3(b.x + u * b.w / 2, r() * b.h * (1 - Math.hypot(u, v)) * 0.8, b.z + v * b.d / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 6.3, r() * 3)), new THREE.Vector3(1, 1, 1)));
    }
    const junk = new THREE.InstancedMesh(meterBox(1, 1, 1), MAT.rust(), j.length); j.forEach((m, i) => { junk.setMatrixAt(i, m); junk.setColorAt(i, c[i]); });
    const rubber = new THREE.InstancedMesh(new THREE.TorusGeometry(0.3, 0.13, 8, 16), RUBBER, ty.length); ty.forEach((m, i) => rubber.setMatrixAt(i, m));
    for (const m of [junk, rubber]) { m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); }
    return { junk, rubber };
  }, [b]);
  return (
    <>
      <primitive object={junk} /><primitive object={rubber} />
      {/* кран-стрела на вершине и вывеска города */}
      <group position={[b.x + 1, 0, b.z]}>
        <mesh position={[0, b.h + 2.5, 0]} material={MAT.rust()} castShadow><boxGeometry args={[0.3, 5, 0.3]} /></mesh>
        <mesh position={[2.2, b.h + 4.8, 0]} rotation-z={-0.25} material={MAT.rust()} castShadow><boxGeometry args={[5, 0.25, 0.25]} /></mesh>
        <mesh position={[4.3, b.h + 3.2, 0]} material={BARS}><cylinderGeometry args={[0.02, 0.02, 2.6]} /></mesh>
        <mesh position={[4.3, b.h + 1.8, 0]} material={MAT.rust()} castShadow><boxGeometry args={[0.8, 0.5, 0.8]} /></mesh>
        <Sign text="ГОРА МУСОРА" sub="торг · ночлег · ремонт" pos={[0, b.h + 1.4, 3.2]} w={5} />
      </group>
    </>
  );
}

// ——— дирижабль «Буревестник»: сдувшаяся оболочка на боку, рёбра каркаса, название ———
function Envelope({ b }: { b: Box }) {
  const name = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const g = c.getContext('2d')!;
    g.fillStyle = '#8a2a1e'; g.font = '700 180px Oswald, Bahnschrift, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('БУРЕВЕСТНИК', 1024, 132);
    g.globalCompositeOperation = 'destination-out'; const r = rng(5); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`; g.fillRect(r() * 2048, r() * 256, 4 + r() * 30, 3 + r() * 14); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const ribs = useMemo(() => Array.from({ length: 9 }, (_, i) => -b.w / 2 + 2 + i * (b.w - 4) / 8), [b]);
  return (
    <group position={[b.x, 0, b.z]}>
      {/* оболочка: вытянутый эллипсоид, просевший к земле, рваный край у хвоста */}
      <mesh position-y={b.h * 0.42} scale={[b.w / 2, b.h * 0.55, b.d / 2]} material={ENVELOPE} castShadow receiveShadow><sphereGeometry args={[1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.62]} /></mesh>
      {ribs.map((x, i) => { const k = Math.sqrt(Math.max(0, 1 - (x / (b.w / 2)) ** 2)); return k > 0.15 && (
        <mesh key={i} position={[x, b.h * 0.42, 0]} rotation-y={Math.PI / 2} scale={[b.d / 2 * k, b.h * 0.55 * k, 1]} material={MAT.rust()} castShadow><torusGeometry args={[1, 0.035, 6, 32, Math.PI * 1.25]} /></mesh>); })}
      <mesh position={[0, b.h * 0.62, b.d / 2 - 0.15]} rotation-x={-0.35}><planeGeometry args={[b.w * 0.62, b.w * 0.62 / 8]} /><meshStandardMaterial map={name} transparent roughness={0.95} /></mesh>
      {/* хвостовое оперение торчит из песка */}
      <mesh position={[-b.w / 2 - 1.2, 2.6, 0.8]} rotation={[0.4, 0, 0.5]} material={CANVAS} castShadow><boxGeometry args={[4, 3.4, 0.12]} /></mesh>
      <mesh position={[-b.w / 2 - 0.6, 1.2, -2]} rotation={[-0.2, 0.3, -0.3]} material={CANVAS} castShadow><boxGeometry args={[3.4, 0.12, 2.6]} /></mesh>
      {/* мачта с обрывком троса */}
      <mesh position={[b.w / 2 + 3, 4, 6]} material={MAT.rust()} castShadow><cylinderGeometry args={[0.12, 0.18, 8, 8]} /></mesh>
      <mesh position={[b.w / 2 + 1.5, 6.2, 3]} rotation-x={0.7} material={BARS}><cylinderGeometry args={[0.03, 0.03, 7]} /></mesh>
    </group>
  );
}

// ——— постройки и мелочь по видам коробок ———
const CONTAINER_PAINT = ['#4f6a3a', '#a8432e', '#3f6a8a', '#c9a227', '#6a6a6a'];
const TRAILER = () => pbr('painted_metal_shutter', 2.5, { color: '#cfcabd', metal: 0.4 });
function PBox({ b, i }: { b: Box; i: number }) {
  const geo = useMemo(() => meterBox(b.w, b.h, b.d), [b]);
  const at: [number, number, number] = [b.x, 0, b.z];
  switch (b.kind) {
    case 'tyres': case 'wreck': case 'bomb': return null;                                   // Tyres, Wrecks и «Изделие № 7» рисуются отдельно
    case 'wagon': return <WagonGate b={b} />;
    case 'pile': return <Pile b={b} />;
    case 'hull': return b.w > 20 ? <Envelope b={b} /> : <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.plate()} castShadow receiveShadow />;
    case 'hut': return <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.planks()} castShadow receiveShadow />;
    case 'scrap': return <group position={at}>
      <mesh position-y={b.h / 2} rotation-z={b.w > b.d ? 0 : (i % 3 - 1) * 0.03} rotation-x={b.w > b.d ? (i % 3 - 1) * 0.03 : 0} geometry={geo} material={i % 4 === 2 ? MAT.rust() : MAT.iron()} castShadow receiveShadow />
      {b.w > b.d ? [-1, 1].map(s => <mesh key={s} position={[s * (b.w / 2 - 0.2), b.h / 2 + 0.15, 0]} material={MAT.rust()}><boxGeometry args={[0.12, b.h + 0.3, b.d + 0.1]} /></mesh>)
        : [-1, 1].map(s => <mesh key={s} position={[0, b.h / 2 + 0.15, s * (b.d / 2 - 0.2)]} material={MAT.rust()}><boxGeometry args={[b.w + 0.1, b.h + 0.3, 0.12]} /></mesh>)}
    </group>;
    case 'container': return <group position={at}>
      <mesh position-y={b.h / 2} geometry={geo} material={MAT.shutter(CONTAINER_PAINT[i % CONTAINER_PAINT.length])} castShadow receiveShadow />
      <mesh position-y={b.h + 0.02} material={MAT.rust()}><boxGeometry args={[b.w + 0.04, 0.06, b.d + 0.04]} /></mesh>
    </group>;
    case 'trailer': { const long = b.d > b.w; return <group position={at} rotation-y={long ? 0 : Math.PI / 2}>
      <mesh position-y={Math.min(b.w, b.d) / 2 + 0.15} rotation-x={Math.PI / 2} castShadow receiveShadow material={TRAILER()}><capsuleGeometry args={[Math.min(b.w, b.d) / 2, Math.max(b.w, b.d) - Math.min(b.w, b.d), 6, 16]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[s * (Math.min(b.w, b.d) / 2 + 0.01), 1.7, -0.8]} rotation-y={s * Math.PI / 2} material={DARK}><planeGeometry args={[2.4, 0.6]} /></mesh>)}
      <mesh position={[Math.min(b.w, b.d) / 2 + 0.01, 1.1, 1.6]} rotation-y={Math.PI / 2} material={DARK}><planeGeometry args={[0.8, 1.9]} /></mesh>
      {[-1, 1].map(s => <mesh key={`w${s}`} position={[s * Math.min(b.w, b.d) / 2, 0.35, 0.6]} rotation-z={Math.PI / 2} material={RUBBER}><cylinderGeometry args={[0.36, 0.36, 0.25, 14]} /></mesh>)}
    </group>; }
    case 'tent': return <group position={at}>
      <mesh position-y={b.h / 3} rotation-z={Math.PI / 2} material={CANVAS} castShadow receiveShadow><cylinderGeometry args={[b.h / 1.5, b.h / 1.5, b.w, 3, 1, false, Math.PI / 2]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[s * (b.w / 2 + 0.1), b.h / 2, 0]} material={BARS}><boxGeometry args={[0.06, b.h, 0.06]} /></mesh>)}
    </group>;
    case 'cage': return <Cage b={b} />;
    case 'tower': return <Tower b={b} />;
    case 'well': return <group position={at}>
      <mesh position-y={0.5} material={MAT.concrete()} castShadow receiveShadow><cylinderGeometry args={[0.8, 0.85, 1.0, 18, 1, true]} /></mesh>
      <mesh position-y={0.85} rotation-x={-Math.PI / 2} material={DARK}><circleGeometry args={[0.7, 18]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[s * 0.75, 1.3, 0]} material={MAT.planks()} castShadow><boxGeometry args={[0.12, 2.6, 0.12]} /></mesh>)}
      <mesh position-y={2.2} rotation-z={Math.PI / 2} material={MAT.planks()}><cylinderGeometry args={[0.08, 0.08, 1.7]} /></mesh>
      <mesh position={[0, 2.7, 0]} rotation-x={0} material={MAT.ironRoof()} castShadow><cylinderGeometry args={[0.02, 1.2, 0.7, 4, 1]} /></mesh>
      <mesh position={[0.2, 1.5, 0]} material={MAT.rust()}><cylinderGeometry args={[0.16, 0.13, 0.3, 10]} /></mesh>
    </group>;
    case 'kiosk': return <group position={at}>
      <mesh position-y={b.h / 2} geometry={geo} material={MAT.planks()} castShadow receiveShadow />
      {[-1, 1].map(s => <mesh key={s} position={b.w > b.d ? [s * (b.w / 2 - 0.1), 1.2, -b.d / 2 - 0.8] : [b.w / 2 + 0.8, 1.2, s * (b.d / 2 - 0.1)]} material={MAT.rust()}><boxGeometry args={[0.08, 2.4, 0.08]} /></mesh>)}
      <mesh position={b.w > b.d ? [0, 2.35, -0.5] : [0.5, 2.35, 0]} rotation={b.w > b.d ? [0.25, 0, 0] : [0, 0, 0.25]} material={MAT.ironRoof()} castShadow><boxGeometry args={b.w > b.d ? [b.w + 0.6, 0.05, 2.4] : [2.4, 0.05, b.d + 0.6]} /></mesh>
    </group>;
    case 'hive': return <group position={at}>
      <mesh position-y={b.h / 2 - 0.1} material={MAT.shutter('#e8dfc4')} castShadow receiveShadow><boxGeometry args={[b.w, b.h - 0.2, b.d]} /></mesh>
      <mesh position-y={b.h - 0.05} material={MAT.ironRoof()} castShadow><boxGeometry args={[b.w + 0.15, 0.1, b.d + 0.15]} /></mesh>
      <mesh position={[0, 0.25, b.d / 2 + 0.01]} material={DARK}><planeGeometry args={[0.3, 0.05]} /></mesh>
    </group>;
    case 'safe': return <group position={at}>
      <mesh position-y={b.h / 2} geometry={geo} material={std({ color: '#3a4a46', metalness: 0.7, roughness: 0.45 })} castShadow receiveShadow />
      <mesh position={[0, b.h * 0.55, b.d / 2 + 0.01]} material={MAT.plate()}><cylinderGeometry args={[0.12, 0.12, 0.04, 16]} /></mesh>
    </group>;
    case 'locker': return <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.rust()} castShadow receiveShadow />;
    case 'desk': return <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.darkPlanks()} castShadow receiveShadow />;
    case 'fence': return <group position={at}>
      <mesh position-y={b.h * 0.75} material={MAT.planks()} castShadow><boxGeometry args={[b.w, 0.12, b.d]} /></mesh>
      <mesh position-y={b.h * 0.35} material={MAT.planks()} castShadow><boxGeometry args={[b.w, 0.12, b.d]} /></mesh>
      {Array.from({ length: Math.max(2, Math.round(Math.max(b.w, b.d) / 2.5) + 1) }, (_, k) => { const f = k / Math.max(1, Math.round(Math.max(b.w, b.d) / 2.5)) - 0.5; return <mesh key={k} position={b.w > b.d ? [f * b.w, b.h / 2, 0] : [0, b.h / 2, f * b.d]} material={MAT.darkPlanks()} castShadow><boxGeometry args={[0.14, b.h, 0.14]} /></mesh>; })}
    </group>;
    default: return <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.planks()} castShadow receiveShadow />;
  }
}

function Cage({ b }: { b: Box }) {
  const bars = useMemo(() => {
    const out: [number, number][] = [], n = 7;
    for (let k = 0; k <= n; k++) { const f = k / n - 0.5; out.push([f * b.w, -b.d / 2], [f * b.w, b.d / 2], [-b.w / 2, f * b.d], [b.w / 2, f * b.d]); }
    return out;
  }, [b]);
  return (
    <group position={[b.x, 0, b.z]}>
      {bars.map(([x, z], i) => <mesh key={i} position={[x, b.h / 2, z]} material={BARS} castShadow><cylinderGeometry args={[0.025, 0.025, b.h, 5]} /></mesh>)}
      <mesh position-y={b.h} material={MAT.rust()} castShadow><boxGeometry args={[b.w + 0.1, 0.08, b.d + 0.1]} /></mesh>
      <mesh position-y={0.04} material={MAT.rust()}><boxGeometry args={[b.w + 0.1, 0.08, b.d + 0.1]} /></mesh>
      <mesh position={[b.w / 2 + 0.06, 1.1, 0]} material={MAT.plate()}><boxGeometry args={[0.08, 0.22, 0.16]} /></mesh>
    </group>
  );
}

function Tower({ b }: { b: Box }) {
  const y = b.h;
  return (
    <group position={[b.x, 0, b.z]}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => <mesh key={i} position={[sx * 0.42, y / 2, sz * 0.42]} rotation={[sz * 0.06, 0, -sx * 0.06]} material={MAT.planks()} castShadow><boxGeometry args={[0.16, y, 0.16]} /></mesh>)}
      <mesh position-y={y - 0.06} material={MAT.planks()} castShadow receiveShadow><boxGeometry args={[2.2, 0.12, 2.2]} /></mesh>
      {[[0, -1.05, 2.2, 0.08], [0, 1.05, 2.2, 0.08], [-1.05, 0, 0.08, 2.2], [1.05, 0, 0.08, 2.2]].map(([x, z, w, d], i) => <mesh key={i} position={[x, y + 0.5, z]} material={MAT.iron()} castShadow><boxGeometry args={[w, 1.0, d]} /></mesh>)}
      <mesh position={[0, y + 1.9, 0]} material={MAT.ironRoof()} castShadow><boxGeometry args={[2.4, 0.06, 2.4]} /></mesh>
      {[[-1, -1], [1, 1]].map(([sx, sz], i) => <mesh key={`p${i}`} position={[sx * 1.0, y + 0.95, sz * 1.0]} material={MAT.planks()}><boxGeometry args={[0.1, 1.9, 0.1]} /></mesh>)}
      {/* лестница */}
      {Array.from({ length: 9 }, (_, k) => <mesh key={`l${k}`} position={[0, 0.3 + k * 0.34, 0.55]} material={MAT.planks()}><boxGeometry args={[0.6, 0.05, 0.05]} /></mesh>)}
    </group>
  );
}

// ——— крыши и полы построек: крыша на две трети, как у домов пригорода (камера видит, что внутри) ———
function Roofs() {
  return <>{HUTS.filter(h => h.town !== 'arsenal' && h.town !== 'elevator' && h.kind !== 'prop' && !houseOf(h)).map(h => {
    const scrap = h.kind === 'scrap', hull = h.kind === 'hull';
    const along = h.door === 'n' || h.door === 's', cut = 0.34, off = (h.door === 'n' ? 1 : h.door === 's' ? -1 : h.door === 'w' ? 1 : -1) * cut / 2;
    const rw = along ? h.w + 0.6 : (h.w + 0.6) * (1 - cut), rd = along ? (h.d + 0.6) * (1 - cut) : h.d + 0.6;
    return (
      <group key={h.id}>
        <mesh rotation-x={-Math.PI / 2} position={[h.x, 0.03, h.z]} receiveShadow material={scrap || hull ? MAT.plate() : MAT.planks()}><planeGeometry args={[h.w, h.d]} /></mesh>
        {h.id !== 'iz_bar' && <mesh position={[h.x + (along ? 0 : off * h.w), h.h + 0.08, h.z + (along ? off * h.d : 0)]} rotation={along ? [off > 0 ? 0.08 : -0.08, 0, 0] : [0, 0, off > 0 ? -0.08 : 0.08]}
          material={hull ? MAT.plate() : MAT.ironRoof()} castShadow><boxGeometry args={[rw, 0.1, rd]} /></mesh>}
        {h.kind === 'hut' && <mesh position={[h.x, h.h + 0.02, h.z]} material={MAT.darkPlanks()}><boxGeometry args={[h.w + 0.1, 0.12, h.d + 0.1]} /></mesh>}
      </group>
    );
  })}</>;
}

// ——— вывески и ворота ———
function Gates() {
  const W0 = WHEEL.x1, [g0, g1] = WHEEL.gate;
  return (
    <>
      {/* Сухой Ключ: указатель у въезда с востока */}
      <group position={[366, 0, 547.5]}>
        {[-1, 1].map(s => <mesh key={s} position={[0, 1.4, s * 1.6]} material={MAT.planks()} castShadow><boxGeometry args={[0.14, 2.8, 0.14]} /></mesh>)}
        <Sign text="СУХОЙ КЛЮЧ" sub="живём тихо · не воруй" pos={[0.08, 2.4, 0]} rot={Math.PI / 2} w={3.6} color="#2a1a0a" bg="#d8c9a0" />
      </group>
      {/* Колесо: арка над воротами с подвешенной покрышкой */}
      <group position={[W0 + 0.6, 0, (g0 + g1) / 2]}>
        {[g0 - 0.3, g1 + 0.3].map(z => <mesh key={z} position={[0, 2.6, z]} material={MAT.rust()} castShadow><boxGeometry args={[0.3, 5.2, 0.3]} /></mesh>)}
        <mesh position={[0, 5.1, 0]} material={MAT.rust()} castShadow><boxGeometry args={[0.3, 0.3, g1 - g0 + 1]} /></mesh>
        <Sign text="КОЛЕСО" sub="чужим — разворот" pos={[0.2, 4.35, 0]} rot={Math.PI / 2} w={3.4} color="#e85a2a" bg="rgba(20,10,6,.95)" />
        <mesh position={[0, 3.3, 0]} rotation-z={Math.PI / 2} material={RUBBER} castShadow><torusGeometry args={[0.36, 0.14, 8, 16]} /></mesh>
      </group>
      {/* Гора Мусора: ворота с запада и востока */}
      {[GORA.x0 - 0.5, GORA.x1 + 0.5].map((x, i) => <group key={x} position={[x, 0, 60]}>
        {[GORA.gate[0] - 60 - 0.3, GORA.gate[1] - 60 + 0.3].map(z => <mesh key={z} position={[0, 2.4, z]} material={MAT.rust()} castShadow><boxGeometry args={[0.4, 4.8, 0.4]} /></mesh>)}
        <mesh position={[0, 4.7, 0]} material={MAT.iron()} castShadow><boxGeometry args={[0.3, 0.6, GORA.gate[1] - GORA.gate[0] + 1.2]} /></mesh>
        <Sign text="ГОРА МУСОРА" sub={i ? 'дирижабль — на север' : 'добро пожаловать · без стрельбы'} pos={[i ? 0.2 : -0.2, 3.6, 0]} rot={i ? Math.PI / 2 : -Math.PI / 2} w={3.8} />
        {[-1, 1].map(s => <mesh key={`l${s}`} position={[i ? 0.3 : -0.3, 4.2, s * 3.6]} material={GLOW}><sphereGeometry args={[0.12, 8, 6]} /></mesh>)}
      </group>)}
      {/* вывески построек и прилавков */}
      <Sign text="ШЕСТЕРЁНКА" sub="бар · ночлег" pos={[1337, 2.9, 71.3]} rot={Math.PI} w={3.6} color="#e8b83a" />
      <Sign text="МЕДПУНКТ" pos={[1302, 2.5, 71.8]} rot={Math.PI} w={2.4} color="#b8322a" bg="#e8e0d0" />
      <Sign text="ГОЛОВА" sub="приём по делу" pos={[1364, 2.6, 75.8]} rot={Math.PI} w={2.2} color="#1b3a73" bg="#e8dcc0" />
      <Sign text="РЕМОНТ" pos={[1297, 2.2, 52.9]} w={1.8} />
      <Sign text="СТАРЬЁ" pos={[1312, 2.2, 52.9]} w={1.8} />
      <Sign text="ПРИПАСЫ" pos={[1327, 2.2, 52.9]} w={1.8} />
      <Sign text="ОВОЩИ · ВОДА" pos={[352, 2.2, 547.2]} w={2.2} color="#2a1a0a" bg="#d8c9a0" />
      <Sign text="ИЗБА СТАРОСТЫ" pos={[335, 2.7, 559.8]} rot={Math.PI} w={2.4} color="#2a1a0a" bg="#d8c9a0" />
      <Sign text="МЁД" sub="Хутор Ефима" pos={[1284.4, 1.9, 598]} rot={-Math.PI / 2} w={1.8} color="#2a1a0a" bg="#e8c860" />
      <Sign text="ТИХАЯ ГАВАНЬ" sub="стучи, не входи" pos={[1010, 2.2, 237]} rot={Math.PI} w={3} color="#4a8a8a" bg="rgba(14,20,20,.92)" />
      <Sign text="ПРОЕЗД — 20 КРЫШЕК" sub="Застава Хмыря" pos={[1050.6, 2.4, 48]} rot={-Math.PI / 2} w={3.4} color="#e85a2a" bg="rgba(20,10,6,.95)" />
    </>
  );
}

// ——— мелкие модели: бочки, ящики, генераторы, мебель по местам ———
function Props() {
  const L = useMemo(() => {
    const r = rng(19), around = (x: number, z: number, n: number, rad: number): P[] => Array.from({ length: n }, () => [x + (r() - 0.5) * rad, z + (r() - 0.5) * rad, r() * 6.3, 0.9 + r() * 0.2]);
    return {
      barrels: [[330, 535.5, 0, 1], [286, 543.5, 0, 1], [1293, 49, 0, 1], [1330, 49.5, 0.6, 1], [1352, 46, 0, 1], [1376, 55, 0, 1], [348, -24, 0, 1], [330, 23, 0, 1], [1058, 46, 0, 1], [1245, 319, 0, 1], [1023, 238, 0, 1]] as P[],
      fireBarrels: [[330, 0, 0, 1], [1322, 66, 0, 1], [1005, 254, 0, 1]] as P[],
      crates: [...around(342, 12, 3, 4), ...around(1342, 44, 3, 3), [282, 542, 0.3, 1], [1246, 312, 0.2, 1], [1272, 292, 1, 1]] as P[],
      milCrates: [[346, -11, 0.4, 1], [320, 6, 1.1, 1], [1067, 40, 0.3, 1], [1249, 310, 0.2, 1]] as P[],
      jerry: [[343.6, 10, 0, 1], [1293.6, 53.6, 0, 1], [1059, 50, 0.4, 1], [1019, 251, 0, 1]] as P[],
      generators: [[1343, 67, Math.PI / 2, 1], [356, 26, 0, 1], [1258, 320, 0, 1]] as P[],
      propane: [[1300, 54, 0, 1], [1366, 86, 0, 1]] as P[],
      tables: [[1333, 81, 0, 1], [1341, 81, 0, 1], [327, 556, 0.3, 1]] as P[],
      picnic: [[1004, 255, 0.5, 1]] as P[],
      stools: [[1335, 75.8, 0, 1], [1338, 75.8, 0, 1], [1340.5, 75.8, 0, 1]] as P[],
      shelves: [[1343, 80.4, Math.PI, 1], [1299, 79.6, Math.PI, 1], [1310, 79.6, Math.PI, 1]] as P[],
      medical: [[1304, 79.6, 0, 1], [1300, 74, 0, 1]] as P[],
      radio: [[1366, 83.6, Math.PI, 1], [303, 4, 0, 1]] as P[],
      lamps: [[331, 551, 0, 1], [1308, 56.6, 0, 1], [1348, 63.4, Math.PI, 1], [1296, 66, 0, 1]] as P[],
      sofa: [[308.5, 4.5, -Math.PI / 2, 1], [1008, 257, 0.4, 1]] as P[],
      armchair: [[1362, 83, Math.PI, 1], [306, -4, -Math.PI / 2 + 0.3, 1]] as P[],
      cabinets: [[1360, 76.8, 0, 1], [339, 567.2, Math.PI, 1]] as P[],
      rims: [...around(316, -2, 4, 8), ...around(1360, 40, 4, 8)] as P[],
      deadTrees: [[290, 560, 0.4, 1.2], [362, 580, 1.4, 1], [1029, 230, 2.2, 1.1], [1308, 578, 0.2, 1.1], [1280, 618, 3, 1]] as P[],
      boulders: [[851, 30, 0.4, 1.4], [866, 68, 1, 1.1], [1450, 360, 2.1, 1.5], [1230, 280, 1.4, 1.6]] as P[],
      carts: [[1324, 66, 0.6, 1], [1067, 50, 1.2, 1]] as P[],
      boxes: [...around(1314, 55, 4, 3), ...around(1013, 252, 3, 5)] as P[],
    };
  }, []);
  return (
    <>
      <Inst name="barrel_03" list={L.barrels} />
      <Inst name="barrel_03" list={L.fireBarrels} />
      <Inst name="wooden_military_crate" list={L.crates} />
      <Inst name="old_military_crate" list={L.milCrates} />
      <Inst name="metal_jerrycan" list={L.jerry} />
      <Inst name="portable_generator" list={L.generators} />
      <Inst name="propane_tank" list={L.propane} />
      <Inst name="WoodenTable_03" list={L.tables} />
      <Inst name="wooden_picnic_table" list={L.picnic} />
      <Inst name="metal_stool_01" list={L.stools} />
      <Inst name="steel_frame_shelves_03" list={L.shelves} />
      <Inst name="medical_box" list={L.medical} />
      <Inst name="vintage_radio_transceiver" list={L.radio} />
      <Inst name="street_lamp_01" list={L.lamps} />
      <Inst name="sofa_02" list={L.sofa} />
      <Inst name="ArmChair_01" list={L.armchair} />
      <Inst name="drawer_cabinet" list={L.cabinets} />
      <Inst name="rusted_wheel_rim_01" list={L.rims} />
      <Inst name="dead_tree_trunk_02" list={L.deadTrees} />
      <Inst name="namaqualand_boulder_05" list={L.boulders} />
      <Inst name="industrial_storage_cart" list={L.carts} />
      <Inst name="cardboard_box_01" list={L.boxes} />
      <FireGlow list={L.fireBarrels} />
      <Fields />
    </>
  );
}

/** Огонь в бочках: мерцающий свет и язык пламени */
function FireGlow({ list }: { list: P[] }) {
  const g = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    if (!g.current) return; g.current.visible = levelAt(net.me.x) === 4;
    g.current.children.forEach((c, i) => { const f = 0.85 + Math.sin(clock.elapsedTime * 11 + i * 3) * 0.1 + Math.sin(clock.elapsedTime * 23 + i) * 0.05; c.scale.set(1, f, 1); });
  });
  return <group ref={g}>{list.map(([x, z], i) => <mesh key={i} position={[x, 1.1, z]} material={GLOW}><coneGeometry args={[0.22, 0.5, 8]} /></mesh>)}</group>;
}

/** Грядки Сухого Ключа: ряды тёмной земли и чахлой зелени */
function Fields() {
  const { soil, sprouts } = useMemo(() => {
    const rows: THREE.Matrix4[] = [], sp: THREE.Matrix4[] = [], r = rng(3);
    for (let z = 577; z < 590; z += 2.2) {
      rows.push(new THREE.Matrix4().compose(new THREE.Vector3(330, 0.08, z), new THREE.Quaternion(), new THREE.Vector3(54, 0.16, 1.1)));
      for (let x = 305; x < 356; x += 1.3 + r()) sp.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.3, z + (r() - 0.5) * 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(1, 0.6 + r() * 0.8, 1)));
    }
    const soil = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: '#4a3424', roughness: 1 }), rows.length); rows.forEach((m, i) => soil.setMatrixAt(i, m));
    const sprouts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.5, 5), std({ color: '#6a7a3a', roughness: 0.9 }), sp.length); sp.forEach((m, i) => sprouts.setMatrixAt(i, m));
    soil.receiveShadow = true; sprouts.castShadow = true; soil.computeBoundingSphere(); sprouts.computeBoundingSphere();
    return { soil, sprouts };
  }, []);
  return <><primitive object={soil} /><primitive object={sprouts} /></>;
}

/** Всё, что видно в местах пустоши */
export function Places() {
  return (
    <group name="places">
      <Tyres />
      <Wrecks />
      {PLACE_BOXES.map((b, i) => inFort(b) || b.kind === 'prop' || builtHut(b) ? null : <PBox key={i} b={b} i={i} />)}
      <Arsenal />
      <Spots />
      <TownLife />
      <Points />
      <Roofs />
      <Gates />
      <Props />
      <IzdelieBomb />
      <IzdelieLandmarks />
      <LuckyShow3D />
      <QuestsP46Props3D />
      <Mednogorsk3D />
      <HomesInteriors3D />
      <UnionElevator3D />
      <UnionYard />
      <Post3 />
      <ZavtraHorizon3D />
      <VaultsSurface3D />
      <VoicePickups />
    </group>
  );
}

/** Лицо магнитофона: панель, намотка плёнки на катушках, счётчик, клавиши, подпись на пластыре */
const tapeFace = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 352; const g = c.getContext('2d')!;
  g.fillStyle = '#b9b4a4'; g.fillRect(0, 0, 512, 352); g.fillStyle = '#2c2f30'; g.fillRect(14, 14, 484, 240); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,210'},${Math.random() * 0.08})`; g.fillRect(Math.random() * 512, Math.random() * 352, 1 + Math.random() * 14, 1.5); }
  g.strokeStyle = '#5b3a22'; g.lineWidth = 4; g.beginPath(); g.moveTo(60, 190); g.lineTo(180, 238); g.lineTo(332, 238); g.lineTo(452, 190); g.stroke(); g.fillStyle = '#8e8f8a'; g.fillRect(214, 216, 84, 32); g.fillStyle = '#111'; g.fillRect(226, 34, 60, 26); g.fillStyle = '#e9dfc2'; g.font = '700 20px monospace'; g.fillText('0417', 232, 54);
  ['#8c2d20', '#e4ddc8', '#e4ddc8', '#e4ddc8', '#e4ddc8'].forEach((k, i) => { g.fillStyle = '#4a4a44'; g.fillRect(30 + i * 60, 276, 50, 50); g.fillStyle = k; g.fillRect(33 + i * 60, 276, 44, 42); }); g.fillStyle = '#e8dcb4'; g.save(); g.translate(350, 284); g.rotate(-0.03); g.fillRect(0, 0, 140, 38); g.fillStyle = '#2a2420'; g.font = 'italic 22px Georgia'; g.fillText('не стирать', 16, 26); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const reelFace = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#3a2416'; g.fillRect(0, 0, 256, 256); for (let r = 124; r > 40; r -= 1.6) { g.strokeStyle = `rgba(${90 + Math.random() * 40},${52 + Math.random() * 20},28,.5)`; g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); } g.strokeStyle = '#c9ccc6'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 121, 0, 7); g.stroke(); g.lineWidth = 26; for (let i = 0; i < 3; i++) { const a = i * 2.094; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); g.stroke(); } g.fillStyle = '#c9ccc6'; g.beginPath(); g.arc(128, 128, 40, 0, 7); g.fill(); g.fillStyle = '#1d1f20'; g.beginPath(); g.arc(128, 128, 12, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
let tapeKit: Record<'body' | 'face' | 'reel' | 'rim' | 'lamp' | 'wood' | 'tin', THREE.Material> | null = null;
const kit = () => tapeKit ??= { body: std({ color: '#4d5a4a', metalness: 0.35, roughness: 0.55 }), face: std({ map: tapeFace(), roughness: 0.55, metalness: 0.15 }), reel: std({ map: reelFace(), roughness: 0.4, metalness: 0.25 }), rim: std({ color: '#b9bdb8', metalness: 0.8, roughness: 0.35 }), lamp: std({ color: '#ff5a3a', emissive: '#ff3a1a', emissiveIntensity: 2.2 }), wood: std({ color: '#6b4d30', roughness: 0.85 }), tin: std({ color: '#7d8178', metalness: 0.5, roughness: 0.6 }) };
/** Переносной катушечный магнитофон, 36 × 25 см; начало координат — на столешнице */
function Recorder() {
  const k = kit(), reels = useRef<THREE.Group>(null!); useFrame((_, dt) => { if (reels.current) for (const r of reels.current.children) r.rotation.y += dt * 0.6; });
  return <>
    <mesh position-y={0.055} material={k.body} castShadow><boxGeometry args={[0.36, 0.11, 0.25]} /></mesh>
    <mesh position-y={0.1105} rotation-x={-Math.PI / 2} material={k.face}><planeGeometry args={[0.345, 0.237]} /></mesh>
    <group ref={reels}>{[-0.082, 0.082].map(x => <group key={x} position={[x, 0.122, -0.035]}><mesh material={k.rim}><cylinderGeometry args={[0.072, 0.072, 0.014, 28]} /></mesh><mesh position-y={0.0075} rotation-x={-Math.PI / 2} material={k.reel}><circleGeometry args={[0.07, 28]} /></mesh></group>)}</group>
    <mesh position={[0, 0.1, 0.145]} material={k.rim}><boxGeometry args={[0.2, 0.018, 0.02]} /></mesh>{[-0.1, 0.1].map(x => <mesh key={x} position={[x, 0.1, 0.135]} material={k.rim}><boxGeometry args={[0.015, 0.018, 0.03]} /></mesh>)}
    <mesh position={[0.155, 0.117, 0.095]} material={k.lamp}><sphereGeometry args={[0.008, 10, 8]} /></mesh>
  </>;
}
/** Тумба с козырьком: полка, под ней ящик, сверху жесть от дождя */
function TapeStand() {
  const k = kit(); return <>
    <mesh position-y={0.755} material={k.wood} castShadow receiveShadow><boxGeometry args={[0.72, 0.05, 0.48]} /></mesh><mesh position-y={0.3} material={k.wood} castShadow><boxGeometry args={[0.6, 0.06, 0.4]} /></mesh>
    {[-0.31, 0.31].map(x => [-0.2, 0.2].map(z => <mesh key={`${x}${z}`} position={[x, z < 0 ? 0.72 : 0.37, z]} material={k.wood} castShadow><boxGeometry args={[0.055, z < 0 ? 1.44 : 0.74, 0.055]} /></mesh>))}
    <mesh position={[0, 1.42, 0.02]} rotation-x={0.22} material={k.tin} castShadow><boxGeometry args={[0.86, 0.025, 0.62]} /></mesh><mesh position={[0, 1.1, -0.2]} material={k.wood}><boxGeometry args={[0.62, 0.6, 0.02]} /></mesh>
  </>;
}
/** Видимые в пустоши катушки «Голосов Медногорска» и тетради журнала Зотова (пропадают после подбора) */
function VoicePickups() {
  const [, force] = useState(0);
  const ver = useRef(-1);
  useFrame(() => {
    if (net.legendsVersion !== ver.current) { ver.current = net.legendsVersion; force(n => n + 1); }
  });
  const foundT = net.legends.tapes.found, foundJ = net.legends.tapes.journals;
  const bookMat = useMemo(() => std({ color: '#3b6486', emissive: '#3574a8', emissiveIntensity: 0.35, roughness: 0.7 }), []);
  return (
    <group name="voice-pickups">
      {VOICE_TAPES.filter(t => t.x !== undefined && t.z !== undefined && !foundT.includes(t.id)).map(t => (
        <group key={t.id} position={t.on ?? [t.x!, floorAt(t.x!, t.z!), t.z!]} rotation-y={t.x! * 1.7}>
          {/* на столе или лавке, где такого места рядом нет — на своей тумбе под навесом от дождя */}
          {!t.on && <TapeStand />}
          <group position-y={t.on ? 0 : 0.78}><Recorder /></group>
        </group>
      ))}
      {ZOTOV_JOURNALS.filter(j => !foundJ.includes(j.id)).map(j => (
        <mesh key={j.id} position={j.on ? [j.on[0], j.on[1] + 0.045, j.on[2]] : [j.x, floorAt(j.x, j.z) + 0.08, j.z]} rotation={[0, j.num * 0.7, 0]} material={bookMat} castShadow>
          <boxGeometry args={[0.34, 0.09, 0.46]} />
        </mesh>
      ))}
    </group>
  );
}

// ——— интерфейс: название места при входе и розыск ———
/** Плашка с названием места, когда отряд входит в него; строка розыска, пока в поселении ищут вора */
export function PlaceBanner() {
  const [shown, setShown] = useState<{ name: string; sub: string; at: number } | null>(null), [wanted, setWanted] = useState<string[]>([]);
  const last = useRef<string>('');
  useEffect(() => {
    const t = setInterval(() => {
      const p = levelAt(net.me.x) === 4 ? placeAt(net.me.x, net.me.z) : undefined, id = p?.id ?? '';
      if (id !== last.current) { last.current = id; if (p) setShown({ name: p.name, sub: p.sub, at: performance.now() }); }
      const w = (Object.keys(TOWNS) as Town[]).filter(t => net.quest.flags[wantedFlag(t)]).map(t => TOWNS[t].name);
      setWanted(old => old.join() === w.join() ? old : w);
      setShown(s => s && performance.now() - s.at > 4200 ? null : s);
    }, 250);
    return () => clearInterval(t);
  }, []);
  return (
    <>
      {shown && <div className="placebanner"><b>{shown.name}</b><span>{shown.sub}</span></div>}
      {wanted.length > 0 && <div className="wanted">РОЗЫСК: {wanted.join(', ')} · штраф — у старосты</div>}
    </>
  );
}
