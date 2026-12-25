// Места пустоши (M6, places.ts): деревня Сухой Ключ, база рейдеров «Колесо», город Гора Мусора, Тихая Гавань, обломки «Буревестника»,
// Застава Хмыря, Хутор. Столкновения и логика — packages/shared/src/places.ts и сервер (Towns.ts); здесь только вид.
// Модели машин-развалин — наши же кузова (carModels.ts) в ржавчине; покрышки, клетки, палатки, дирижабль — собраны кодом;
// текстуры и мелкие модели — Poly Haven (CC0, apps/client/public/assets/CREDITS.md).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Fire, type Hearth } from './Fire';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DerbyPit } from './DerbyPit';
import { VAULT_BOXES, FORT, inPost, PLACE_BOXES, PLACE_PROPS, HUTS, TOWNS, WHEEL, GORA, VOICE_TAPES, ZOTOV_JOURNALS, placeAt, wantedFlag, levelAt, floorAt, type Box, type CarType, type Town } from '@db/shared';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { carModel } from './carModels';
import { clusterSimplify, LodInstances } from './geoDetail';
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
import { SpotTales } from './SpotTales';
import { GearBar } from './GearBar';
import { TownLife, builtHut, houseOf } from './TownLife';
import { UnionYard } from './UnionYard';
import { Post3 } from './Post3';
import { ZavtraHorizon3D } from './ZavtraCity';
import { VaultsSurface3D } from './VaultsExtra';
import { Build, MP, Static } from './Vault';
import { PAL } from './style/palette';
import { wear } from './style/wear';

/** Форт Ордена рисует Arsenal.tsx, Пост № 3 — Post3.tsx */
const inFort = (b: Box) => inPost(b.x, b.z, 2) || b.x > FORT.x0 - 6 && b.x < FORT.x1 + 6 && b.z > FORT.z0 - 6 && b.z < FORT.z1 + 6;   // с башнями: их выступ рисует Fort.tsx
const PLACE_SET = new Set<Box>(PLACE_BOXES);
/** Коробки мест рисуются здесь, а не в SurfaceBoxes */
export const isPlaceBox = (b: Box) => PLACE_SET.has(b);

const rng = (seed: number) => { let s = seed % 233280; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
// proj: UV в метрах из координат модели — у деталей на <boxGeometry> узор не растягивается на всю грань (проверка мира «растянуто»)
const MAT = {
  planks: () => pbr('weathered_planks', 2, { proj: true }),
  darkPlanks: () => pbr('weathered_planks', 2, { color: '#8a7a68', proj: true }),
  iron: () => pbr('rusty_corrugated_iron', 2, { metal: 0.5, proj: true }),
  ironRoof: () => pbr('rusty_corrugated_iron', 2, { color: '#8a6a5a', metal: 0.4, proj: true }),
  rust: () => pbr('rusty_metal_02', 2, { metal: 0.6, proj: true }),
  /** оцинковка: свежий лист среди ржавых — стены из хлама собраны из чего попало */
  zinc: () => pbr('galvanized_sheet', 2, { metal: 0.7, proj: true }),
  plate: () => pbr('metal_plate', 2, { metal: 0.5, proj: true }),
  /** кафель на полу баров и медпункта: старая плитка из разобранных домов, в сколах и грязных швах */
  kafel: () => pbr('tile_ceramic', 1.8, { proj: true }),
  heap: () => pbr('rusty_metal_02', 2.4, { color: PAL.sandDark, metal: 0.2, proj: true }),
  silicate: () => pbr('silicate_brick', 1.2, { proj: true }),
  concrete: () => pbr('cracked_concrete_wall', 2, { proj: true }),
  shutter: (color: string) => pbr('painted_metal_shutter', 2.5, { color, proj: true }),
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
wear(CANVAS, 'cloth');   // брезент навесов: выгорел сверху, грязный снизу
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
/** Остовы стоят по всей карте, а близко видно два-три: вблизи полная модель, дальше — стянутые копии (geoDetail.clusterSimplify),
 *  за туманом — ничего. Раскладка по уровням пересчитывается четыре раза в секунду: остовов полсотни, это даром. */
function Wrecks() {
  const lods = useMemo(() => {
    const boxes = PLACE_BOXES.filter(b => b.kind === 'wreck'), r = rng(7), out: LodInstances[] = [];
    WRECK_TYPES.forEach((type, ti) => {
      const full = wreckGeo(type); if (!full) return;
      full.computeBoundingBox(); const len = full.boundingBox!.max.z - full.boundingBox!.min.z, levels = [[full], [clusterSimplify(full, 0.1, false)], [clusterSimplify(full, 0.22, false)]];   // у ржавчины нет текстуры — швы развёртки не держим
      // по скоплению на каждый край карты — чтобы камера отсекала дальнее целиком
      for (const west of [true, false]) {
        const mine = boxes.filter((b, i) => i % WRECK_TYPES.length === ti && (b.x < 500) === west); if (!mine.length) continue;
        const m: THREE.Matrix4[] = [], c: THREE.Color[] = [];
        mine.forEach(b => {
          const s = Math.min(1.15, Math.max(0.7, Math.max(b.w, b.d) / len));
          const ry = (b.w > b.d ? Math.PI / 2 : 0) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.12;
          m.push(new THREE.Matrix4().compose(new THREE.Vector3(b.x, -0.12 - r() * 0.08, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, ry, (r() - 0.5) * 0.1)), new THREE.Vector3(s, s, s)));
          c.push(new THREE.Color(WRECK_PAINT[Math.floor(r() * WRECK_PAINT.length)]));
        });
        out.push(new LodInstances(levels, [HULK], m, [50, 150, 526], c));   // 526 — туман днём и полкорпуса
      }
    });
    return out;
  }, []);
  const t = useRef(0);
  // userData.lods — как у моделей в Surface.tsx: проверка мира (tools/world-check) ставит все копии на ближнюю ступень; без этого остовы в неё не попадали вовсе
  const grp = useMemo(() => { const g = new THREE.Group(); for (const l of lods) g.add(l.group); g.userData.lods = lods; return g; }, [lods]);
  useFrame((_, dt) => { if ((t.current -= dt) > 0) return; t.current = 0.25; for (const l of lods) l.update(net.me.x, net.me.z); });   // как куски земли в Wasteland: от игрока
  return <primitive object={grp} />;
}

// ——— Гора: хлам до неба. Бугор, на нём листы и ящики, по склону остовы машин, наверху радиомачта с вывеской ———
/** Высота вершины, м. Столкновение ниже (b.h): на склон не забраться, а сердцевина выше человека никому не мешает */
const PEAK = 13;
function Pile({ b }: { b: Box }) {
  const parts = useMemo(() => {
    const r = rng(Math.round(b.x * 7 + b.z)), PAL_J = [PAL.rust, PAL.wood, PAL.steel, PAL.coral, PAL.mustard, PAL.concreteDark, PAL.grass, PAL.teal, PAL.cream].map(c => new THREE.Color(c));
    const top = (rad: number) => PEAK * Math.pow(Math.max(0, 1 - rad), 0.85), E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    type Bag = { m: THREE.Matrix4[]; c: THREE.Color[] }; const bag = (): Bag => ({ m: [], c: [] }), box = bag(), tyre = bag(), drum = bag(), car = bag();
    const put = (to: Bag, rad: number, a: number, half: number, lift: number, q: THREE.Quaternion, s: THREE.Vector3) => {
      const y = top(rad) + lift, ext = y + s.y > 0.7 ? half : 0;   // выше колена ничто не торчит за коробку столкновений: иначе край листа проходили насквозь (check:world)
      const kx = Math.max(0, b.w / 2 - ext), kz = Math.max(0, b.d / 2 - ext), x = Math.cos(a) * rad * b.w / 2, z = Math.sin(a) * rad * b.d / 2;
      to.m.push(new THREE.Matrix4().compose(new THREE.Vector3(b.x + THREE.MathUtils.clamp(x, -kx, kx), y, b.z + THREE.MathUtils.clamp(z, -kz, kz)), q, s)); to.c.push(PAL_J[Math.floor(r() * PAL_J.length)]);
    };
    for (let i = 0; i < 520; i++) {
      const rad = Math.sqrt(r()) * 0.98, a = r() * 6.283, kind = r();
      const s = kind < 0.45 ? new THREE.Vector3(0.7 + r() * 1.3, 0.05 + r() * 0.08, 0.6 + r()) : kind < 0.6 ? new THREE.Vector3(0.12, 0.12, 1.6 + r() * 1.8) : kind < 0.72 ? new THREE.Vector3(0.7, 1.5, 0.65) : new THREE.Vector3(0.4 + r() * 0.8, 0.3 + r() * 0.6, 0.4 + r() * 0.8);
      put(box, rad, a, Math.hypot(s.x, s.y, s.z) / 2, r() * 0.3 - 0.1, E((r() - 0.5) * 1.5, r() * 6.3, (r() - 0.5) * 1.5), s);
    }
    for (let i = 0; i < 60; i++) put(tyre, Math.sqrt(r()) * 0.98, r() * 6.283, 0.45, 0.1, E(Math.PI / 2 + (r() - 0.5) * 1.6, r() * 6.3, 0), new THREE.Vector3(1, 1, 1));
    for (let i = 0; i < 40; i++) put(drum, Math.sqrt(r()) * 0.95, r() * 6.283, 0.55, 0.15, E(r() * 3, r() * 6.3, r() * 3), new THREE.Vector3(1, 1, 1));
    // остовы лежат поперёк склона: борт в гору, нос по кругу
    for (let i = 0; i < 11; i++) { const rad = 0.28 + (i % 4) * 0.13, a = i * 2.4 + r() * 0.4, tan = Math.atan2(-Math.sin(a) * b.d, Math.cos(a) * b.w); put(car, rad, a, 2.2, -0.35, E((r() - 0.5) * 0.4, tan + (r() - 0.5) * 0.5, (r() - 0.5) * 1.1), new THREE.Vector3(0.85, 0.85, 0.85)); car.c[i] = new THREE.Color(WRECK_PAINT[i % WRECK_PAINT.length]); }
    // сердцевина: рыхлый бугор под хламом, чтобы между вещами не светилось небо
    const core = new THREE.LatheGeometry([[1, 0], [0.86, 0.16], [0.66, 0.38], [0.44, 0.6], [0.22, 0.8], [0.08, 0.93], [0, 0.96]].map(([x, y]) => new THREE.Vector2(x, y * PEAK)), 22), cp = core.attributes.position;
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), n = 0.9 + 0.09 * Math.sin(Math.atan2(z, x) * 5 + y * 1.3); cp.setXYZ(i, x * n * b.w / 2, y, z * n * b.d / 2); } core.computeVertexNormals();
    const heart = new THREE.Mesh(core, MAT.heap()); heart.position.set(b.x, -0.05, b.z);
    const inst = (g: THREE.BufferGeometry, mat: THREE.Material, l: Bag, paint = true) => { const m = new THREE.InstancedMesh(g, mat, l.m.length); l.m.forEach((q, i) => { m.setMatrixAt(i, q); if (paint) m.setColorAt(i, l.c[i]); }); m.computeBoundingSphere(); return m; };
    const hull = wreckGeo('farmer'), out: THREE.Mesh[] = [heart, inst(meterBox(1, 1, 1), MAT.rust(), box), inst(new THREE.TorusGeometry(0.3, 0.13, 7, 14), RUBBER, tyre, false), inst(new THREE.CylinderGeometry(0.29, 0.29, 0.86, 12), HULK, drum)];
    if (hull) out.push(inst(clusterSimplify(hull, 0.18, false), HULK, car));
    for (const m of out) m.castShadow = m.receiveShadow = true;
    return out;
  }, [b]);
  return (
    <>
      {parts.map((m, i) => <primitive key={i} object={m} />)}
      {/* радиомачта с прожектором на вершине Горы и вывеска города (башенный кран Шурупа стоит рядом) */}
      <group position={[b.x, 0, b.z]}>
        <mesh position={[0, (PEAK + 4.4) / 2, 0]} material={MAT.rust()} castShadow><cylinderGeometry args={[0.12, 0.3, PEAK + 4.4, 8]} /></mesh>
        <mesh position={[0, PEAK + 4.2, 0]} material={BARS}><boxGeometry args={[2.2, 0.08, 0.08]} /></mesh>
        {[-0.9, 0.9].map(dx => <mesh key={dx} position={[dx, PEAK + 4.35, 0]} material={GLOW}><sphereGeometry args={[0.14, 8, 6]} /></mesh>)}
        <Sign text="ГОРА МУСОРА" sub="торг · ночлег · ремонт" pos={[0, PEAK + 1.6, 0.32]} w={5} />
      </group>
    </>
  );
}

// ——— дирижабль «Буревестник»: сдувшаяся оболочка на боку, рёбра каркаса, название ———
/** Гондола «Буревестника» (постройка z_gondola в places.ts): стены рисуются как у построек, здесь — то, что делает её гондолой:
 *  скруглённый нос с остеклением, полоса окон по бортам, поручни на крыше, оборванные тросы подвески */
function GondolaShell() {
  const g = HUTS.find(h => h.id === 'z_gondola'); if (!g) return null;
  const x1 = g.x + g.w / 2, x0 = g.x - g.w / 2, R = g.d / 2;
  return (
    <group position={[0, 0, g.z]}>
      <mesh position={[x1, g.h / 2, 0]} material={MAT.plate()} castShadow receiveShadow><cylinderGeometry args={[R + 0.15, R + 0.15, g.h, 20, 1, false, 0, Math.PI]} /></mesh>
      <mesh position={[x1, g.h + 0.05, 0]} material={MAT.plate()} castShadow><cylinderGeometry args={[R + 0.15, R + 0.15, 0.1, 20, 1, false, 0, Math.PI]} /></mesh>
      <mesh position={[x1, 1.95, 0]} material={GLASS_DARK}><cylinderGeometry args={[R + 0.17, R + 0.17, 0.75, 20, 1, true, 0.12, Math.PI - 0.24]} /></mesh>
      {Array.from({ length: 6 }, (_, k) => { const a = 0.12 + (k + 0.5) * (Math.PI - 0.24) / 6 - Math.PI / 2; return <mesh key={k} position={[x1 + Math.cos(a) * (R + 0.19), 1.95, Math.sin(a) * (R + 0.19)]} material={BARS}><boxGeometry args={[0.06, 0.8, 0.06]} /></mesh>; })}
      <mesh position={[x0 - 0.7, g.h * 0.45, 0]} rotation-z={Math.PI / 2} material={MAT.plate()} castShadow><cylinderGeometry args={[R * 0.5, R * 0.9, 1.4, 14]} /></mesh>
      {[-1, 1].map(s => <group key={s}>
        {/* полоса окон по борту; со стороны двери — два куска по бокам проёма */}
        {((g.door === 's') === (s > 0) ? [[x0 + 1, g.x - 1.2], [g.x + 1.2, x1 - 0.6]] : [[x0 + 1, x1 - 0.6]]).map(([a, c], k) => <group key={k}>
          <mesh position={[(a + c) / 2, 1.95, s * (R + 0.17)]} material={GLASS_DARK}><boxGeometry args={[c - a, 0.6, 0.04]} /></mesh>
          {Array.from({ length: Math.max(2, Math.round((c - a) / 1.3) + 1) }, (_, q, n = Math.max(2, Math.round((c - a) / 1.3) + 1)) => <mesh key={q} position={[a + q * (c - a) / (n - 1), 1.95, s * (R + 0.2)]} material={BARS}><boxGeometry args={[0.07, 0.7, 0.05]} /></mesh>)}
        </group>)}
        <mesh position={[g.x, g.h + 0.55, s * (R - 0.15)]} material={BARS}><boxGeometry args={[g.w - 1, 0.05, 0.05]} /></mesh>
        {[-0.4, 0, 0.4].map(k => <mesh key={`r${k}`} position={[g.x + k * g.w, g.h + 0.3, s * (R - 0.15)]} material={BARS}><boxGeometry args={[0.05, 0.5, 0.05]} /></mesh>)}
      </group>)}
      {[-3, 0.5, 3.5].map((dx, k) => <Strut key={k} a={new THREE.Vector3(g.x + dx, g.h + 0.1, (k - 1) * 0.8)} b={new THREE.Vector3(g.x + dx - 1.2 + k * 0.5, g.h + 1.6 + k * 0.4, -1.4 - k * 0.6)} r={0.025} m={BARS} />)}
    </group>
  );
}
const GLASS_DARK = std({ color: '#1d2a2e', metalness: 0.6, roughness: 0.25 });
/** Брус между двумя точками (для каркаса) */
function Strut({ a, b, r, m }: { a: THREE.Vector3; b: THREE.Vector3; r: number; m: THREE.Material }) {
  const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return <mesh position={mid} quaternion={q} material={m} castShadow><cylinderGeometry args={[r, r, len, 6]} /></mesh>;
}
/** Обшивка дирижабля: полотнища вдоль корпуса, кольцевые швы, потёки и заплаты; имя идёт вдоль борта */
function envelopeSkin() {
  const W = 2048, Hh = 1024, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d')!, r = rng(11);
  g.fillStyle = '#c4bba3'; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(${90 + r() * 40},${80 + r() * 30},${60 + r() * 20},${0.05 + r() * 0.06})`; g.fillRect(i * W / 16, 0, W / 16, Hh); }   // полотнища чуть разного тона
  g.strokeStyle = 'rgba(70,60,45,0.55)'; g.lineWidth = 3; for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * W / 16, 0); g.lineTo(i * W / 16, Hh); g.stroke(); }
  g.strokeStyle = 'rgba(70,60,45,0.35)'; g.lineWidth = 2; for (let j = 1; j < 12; j++) { g.beginPath(); g.moveTo(0, j * Hh / 12); g.lineTo(W, j * Hh / 12); g.stroke(); }
  for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * Hh, l = 30 + r() * 160; const gr = g.createLinearGradient(x, y, x + l * 0.4, y); gr.addColorStop(0, 'rgba(80,58,36,0.28)'); gr.addColorStop(1, 'rgba(80,58,36,0)'); g.fillStyle = gr; g.fillRect(x, y, l * 0.4, 6 + r() * 10); }   // потёки ржавчины от тросов
  for (let i = 0; i < 14; i++) { g.fillStyle = r() > 0.5 ? '#a99f86' : '#d2c9b2'; const x = r() * W, y = r() * Hh, w = 40 + r() * 80, h = 30 + r() * 60; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(60,50,40,0.6)'; g.setLineDash([6, 6]); g.strokeRect(x, y, w, h); g.setLineDash([]); }   // заплаты на суровой нитке
  for (const [u, a] of [[0.25, -1], [0.75, 1]]) { g.save(); g.translate(W * u, Hh * 0.46); g.rotate(a * Math.PI / 2); g.fillStyle = '#8a2a1e'; g.font = '700 150px Oswald, Bahnschrift, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(1, 0.62); g.fillText('БУРЕВЕСТНИК', 0, 0); g.restore(); }   // имя на обоих бортах
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.2})`; g.fillRect(r() * W, r() * Hh, 3 + r() * 22, 2 + r() * 10); }
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#b8ae95'; g.fillRect(0, 0, W, Hh);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Упавший дирижабль «Буревестник»: корпус лёг брюхом и ушёл в песок, хвост порван до каркаса,
 *  мотор с винтом отлетел; гондола оторвалась и лежит рядом (GondolaShell). Коробки столкновений — places.ts (hull) */
function Envelope({ b }: { b: Box }) {
  const A = 20, Ry = 3.5, Rz = 4.5, cy = 2.8, TH = 0.8 * Math.PI, cut = Math.cos(TH) * A;
  const skin = useMemo(() => std({ map: envelopeSkin(), roughness: 0.95, side: THREE.DoubleSide }), []);
  const geo = useMemo(() => new THREE.SphereGeometry(1, 56, 28, 0, Math.PI * 2, 0, TH).rotateZ(-Math.PI / 2), []);
  const sec = (x: number) => Math.sqrt(Math.max(0, 1 - (x / A) ** 2));
  const ribs = useMemo(() => Array.from({ length: 10 }, (_, i) => cut + 1.6 + i * (A - 2.5 - cut - 1.6) / 9), [A, cut]);
  // каркас хвоста: кольца и стрингеры сходятся к острию
  const tail = useMemo(() => {
    const rings = [cut, (cut - A) / 2], out: [THREE.Vector3, THREE.Vector3][] = [], tip = new THREE.Vector3(-A + 0.4, cy - 0.6, 0.3);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; if (Math.sin(a) < -0.55) continue; const p = new THREE.Vector3(cut, cy + Math.cos(a) * Ry * sec(cut), Math.sin(a) * Rz * sec(cut)); if (k % 3 !== 1) out.push([p, tip.clone().add(new THREE.Vector3(0, 0, Math.sin(a) * 0.4))]); }
    return { rings, struts: out };
  }, [A, cut, cy, Ry, Rz]);
  const strips = useMemo(() => { const r = rng(7); return Array.from({ length: 7 }, () => { const a = (r() - 0.2) * 2.4; return [cut - 0.2, cy + Math.cos(a) * Ry * sec(cut) * 0.98, Math.sin(a) * Rz * sec(cut) * 0.98, a, 1.4 + r() * 2.4, 0.6 + r() * 0.8] as const; }); }, [cut, cy, Ry, Rz]);
  return (
    <>
    <GondolaShell />
    <group position={[b.x, 0, b.z]}>
      {/* оболочка: вытянутый эллипсоид, нижняя треть в песке */}
      <mesh position-y={cy} scale={[A, Ry, Rz]} geometry={geo} material={skin} castShadow receiveShadow />
      {ribs.map((x, i) => { const k = sec(x); return k > 0.2 && (
        <mesh key={i} position={[x, cy, 0]} rotation-y={Math.PI / 2} scale={[Rz * k * 1.012, Ry * k * 1.012, 1]} material={MAT.rust()} castShadow><torusGeometry args={[1, 0.05, 6, 40, Math.PI * 1.3]} /></mesh>); })}
      {/* рваный край и каркас хвоста */}
      {tail.rings.map((x, i) => <mesh key={`r${i}`} position={[x, cy, 0]} rotation={[0, Math.PI / 2, 0]} scale={[Rz * sec(x), Ry * sec(x), 1]} material={BARS} castShadow><torusGeometry args={[1, 0.06, 6, 40, Math.PI * 1.35]} /></mesh>)}
      {tail.struts.map(([a, c], i) => <Strut key={`s${i}`} a={a} b={c} r={0.07} m={BARS} />)}
      {strips.map(([x, y, z, a, l, w], i) => <mesh key={`t${i}`} position={[x - l / 2 + 0.2, y - 0.3, z]} rotation={[a, 0, 0.35 + (i % 3) * 0.2]} material={CANVAS} castShadow><planeGeometry args={[l, w]} /></mesh>)}
      {/* хвостовое оперение: верхний киль ещё на каркасе, нижний сломан и воткнулся в песок */}
      <mesh position={[-A + 1.6, cy + 1.9, 0.6]} rotation={[0.25, 0, 0.12]} material={CANVAS} castShadow><boxGeometry args={[3.6, 2.8, 0.1]} /></mesh>
      <Strut a={new THREE.Vector3(-A + 0.2, cy + 0.6, 0.5)} b={new THREE.Vector3(-A + 3.2, cy + 3.2, 0.9)} r={0.06} m={BARS} />
      <mesh position={[-A - 0.8, 0.7, -2.4]} rotation={[-0.15, 0.5, -0.55]} material={CANVAS} castShadow><boxGeometry args={[3.2, 0.1, 2.2]} /></mesh>
      {/* мотор с винтом отлетел и лежит в песке */}
      <group position={[A * 0.55, 0.55, Rz + 4.2]} rotation={[0.2, 0.9, 0.3]}>
        <mesh material={MAT.rust()} castShadow><cylinderGeometry args={[0.45, 0.55, 1.6, 10]} /></mesh>
        <mesh position-y={0.95} material={BARS}><cylinderGeometry args={[0.1, 0.1, 0.3, 8]} /></mesh>
        {[0, 1].map(k => <mesh key={k} position-y={1.05} rotation={[0, k * Math.PI, 0.15]} material={MAT.planks()} castShadow><boxGeometry args={[0.18, 0.06, 2.4]} /></mesh>)}
      </group>
      {/* мачта с обрывком троса */}
      <mesh position={[A + 3, 4, 6]} material={MAT.rust()} castShadow><cylinderGeometry args={[0.12, 0.18, 8, 8]} /></mesh>
      <Strut a={new THREE.Vector3(A + 3, 7.6, 6)} b={new THREE.Vector3(A - 1.5, cy + Ry * 0.8, 1.5)} r={0.03} m={BARS} />
    </group>
    </>
  );
}

// ——— постройки и мелочь по видам коробок ———
const CONTAINER_PAINT = ['#4f6a3a', '#a8432e', '#3f6a8a', '#c9a227', '#6a6a6a'];
const TRAILER = () => pbr('paint_chipped_metal', 2.5, { color: '#cfcabd', metal: 0.4, proj: true });
/** Колхозный коровник сложен из белого силикатного кирпича, а не из досок, как избы */
const BRICK_HUTS = HUTS.filter(h => h.id === 's_barn');
const inBrickHut = (b: Box) => BRICK_HUTS.some(h => Math.abs(b.x - h.x) <= h.w / 2 + 0.4 && Math.abs(b.z - h.z) <= h.d / 2 + 0.4);
/** Слияние однотипных коробок (заборы, листы стен, контейнеры) в один меш на материал — экономит ~150+ вызовов отрисовки */
function BatchedPlaceBoxes() {
  const meshes = useMemo(() => {
    const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
    const push = (key: string, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const ck = `${key}_${Math.floor(x / 64)}_${Math.floor(z / 64)}`;
      let g = groups.get(ck);
      if (!g) { g = { mat, geos: [] }; groups.set(ck, g); }
      const box = meterBox(w, h, d).translate(x, y, z);
      g.geos.push(box.index ? box.toNonIndexed() : box);
    };
    const mRust = MAT.rust(), mZinc = MAT.zinc(), mIron = MAT.iron(), mPlanks = MAT.planks(), mDark = MAT.darkPlanks();
    const contMats = CONTAINER_PAINT.map(c => MAT.shutter(c));
    PLACE_BOXES.forEach((b, i) => {
      if (inFort(b) || builtHut(b)) return;
      if (b.kind === 'scrap') {
        const k = i % 4 === 2 ? 'rust' : i % 5 === 0 ? 'zinc' : 'iron';
        push(k, k === 'rust' ? mRust : k === 'zinc' ? mZinc : mIron, b.w, b.h, b.d, b.x, b.h / 2, b.z);
        if (b.w > b.d) for (const s of [-1, 1]) push('rust', mRust, 0.14, b.h + 0.3, b.d + 0.16, b.x + s * (b.w / 2 - 0.16), b.h / 2 + 0.15, b.z);
        else for (const s of [-1, 1]) push('rust', mRust, b.w + 0.16, b.h + 0.3, 0.14, b.x, b.h / 2 + 0.15, b.z + s * (b.d / 2 - 0.16));
      } else if (b.kind === 'container') {
        const ci = i % CONTAINER_PAINT.length;
        push(`cont${ci}`, contMats[ci], b.w, b.h, b.d, b.x, b.h / 2, b.z);
        push('rust', mRust, b.w + 0.04, 0.06, b.d + 0.04, b.x, b.h + 0.02, b.z);
      } else if (b.kind === 'fence') {
        push('planks', mPlanks, b.w, 0.12, b.d, b.x, b.h * 0.75, b.z);
        push('planks', mPlanks, b.w, 0.12, b.d, b.x, b.h * 0.35, b.z);
        const cnt = Math.max(2, Math.round(Math.max(b.w, b.d) / 2.5) + 1);
        const div = Math.max(1, Math.round(Math.max(b.w, b.d) / 2.5));
        for (let k = 0; k < cnt; k++) {
          const f = k / div - 0.5;
          push('darkPlanks', mDark, 0.14, b.h, 0.14, b.x + (b.w > b.d ? f * b.w : 0), b.h / 2, b.z + (b.w > b.d ? 0 : f * b.d));
        }
      }
    });
    return [...groups.values()].map(({ mat, geos }) => {
      const m = new THREE.Mesh(mergeGeometries(geos, false)!, mat);
      m.castShadow = m.receiveShadow = true;
      return m;
    });
  }, []);
  return <group name="batched-place-boxes">{meshes.map((m, i) => <primitive key={i} object={m} />)}</group>;
}

/** Входы убежищ рисует VaultGate; здесь это только преграда — иначе гермодверь закрывает дощатый ящик */
const GATE_BOXES = new Set<Box>(VAULT_BOXES);
function PBox({ b, i }: { b: Box; i: number }) {
  const geo = useMemo(() => meterBox(b.w, b.h, b.d), [b]);
  const at: [number, number, number] = [b.x, 0, b.z];
  switch (b.kind) {
    case 'tyres': case 'wreck': case 'bomb': case 'scrap': case 'container': case 'fence': return null;   // рисуются батчем / отдельно
    case 'wagon': return <WagonGate b={b} />;
    case 'pile': return <Pile b={b} />;
    case 'hull': return b.w > 20 ? <Envelope b={b} /> : <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.plate()} castShadow receiveShadow />;
    case 'hut': return <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={inBrickHut(b) ? MAT.silicate() : MAT.planks()} castShadow receiveShadow />;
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
      {/* четыре стойки доходят до самого ската: навес держится, а не парит */}
      {[-1, 1].flatMap(s => [-1, 1].map(e => { const along = b.w > b.d, a = s * ((along ? b.w : b.d) / 2 - 0.1), c = -0.5 + e * 1.05, h = 2.35 - (c + 0.5) * Math.tan(0.25); return <mesh key={`${s}${e}`} position={along ? [a, h / 2, c] : [-c, h / 2, a]} material={MAT.rust()}><boxGeometry args={[0.08, h, 0.08]} /></mesh>; }))}
      <mesh position={b.w > b.d ? [0, 2.35, -0.5] : [0.5, 2.35, 0]} rotation={b.w > b.d ? [0.25, 0, 0] : [0, 0, 0.25]} material={MAT.ironRoof()} castShadow><boxGeometry args={b.w > b.d ? [b.w + 0.6, 0.05, 2.4] : [2.4, 0.05, b.d + 0.6]} /></mesh>
    </group>;
    case 'safe': return <group position={at}>
      <mesh position-y={b.h / 2} geometry={geo} material={MP().teal} castShadow receiveShadow />
      <mesh position={[0, b.h * 0.55, b.d / 2 + 0.01]} rotation-x={Math.PI / 2} material={MAT.plate()}><cylinderGeometry args={[0.12, 0.12, 0.04, 14]} /></mesh>
    </group>;
    case 'locker': return <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.rust()} castShadow receiveShadow />;
    case 'desk': return <mesh position={[b.x, b.h / 2, b.z]} geometry={geo} material={MAT.darkPlanks()} castShadow receiveShadow />;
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
const KAFEL = new Set(['iz_bar']);   // медпункт и бар Горы Мусора строит TownLife — кафель им кладёт он
/** Пламя над краем бочки — то же, что в кострах и печах (Fire.tsx); свет от него — в lights.tsx */
const BARREL_FIRE = PLACE_PROPS.fireBarrels.map(([x, z]): Hearth => [x, floorAt(x, z) + 0.84, z, 0.5, 0.62]);
function Roofs() {
  return <>{HUTS.filter(h => h.town !== 'arsenal' && h.town !== 'elevator' && h.kind !== 'prop' && !houseOf(h)).map(h => {
    const scrap = h.kind === 'scrap', hull = h.kind === 'hull';
    // крыша целая, со свесом: на две трети короче стен дом читался недостроенным
    const rw = h.w + 0.6, rd = h.d + 0.6;
    return (
      <group key={h.id}>
        <mesh rotation-x={-Math.PI / 2} position={[h.x, 0.03, h.z]} receiveShadow material={KAFEL.has(h.id) ? MAT.kafel() : scrap || hull ? MAT.plate() : MAT.planks()}><planeGeometry args={[h.w, h.d]} /></mesh>
        {h.id !== 'iz_bar' && <mesh position={[h.x, h.h + 0.08, h.z]}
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
      {/* Колесо: арка над воротами с подвешенной на цепи покрышкой */}
      <group position={[W0 + 0.6, 0, (g0 + g1) / 2]}>
        {[g0 - 0.3, g1 + 0.3].map(z => <mesh key={z} position={[0, 2.6, z]} material={MAT.rust()} castShadow><boxGeometry args={[0.3, 5.2, 0.3]} /></mesh>)}
        <mesh position={[0, 5.1, 0]} material={MAT.rust()} castShadow><boxGeometry args={[0.3, 0.3, g1 - g0 + 1]} /></mesh>
        {[-1.2, 1.2].map(z => <mesh key={`h${z}`} position={[0.12, 4.72, z]} material={BARS}><cylinderGeometry args={[0.02, 0.02, 0.72, 6]} /></mesh>)}
        <Sign text="КОЛЕСО" sub="чужим — разворот" pos={[0.2, 4.35, 0]} rot={Math.PI / 2} w={3.4} color="#e85a2a" bg="rgba(20,10,6,.95)" />
        {/* цепь от верхней балки до покрышки */}
        <mesh position={[0, 4.42, 0]} material={BARS} castShadow><cylinderGeometry args={[0.025, 0.025, 1.45, 6]} /></mesh>
        {[4.85, 4.55, 4.25, 3.95].map((y, idx) => <mesh key={y} position={[0, y, 0]} rotation-y={idx % 2 ? Math.PI / 2 : 0} material={BARS}><torusGeometry args={[0.055, 0.016, 6, 10]} /></mesh>)}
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
      <GearBar />
      <Sign text="ШЕСТЕРЁНКА" sub="бар · ночлег" pos={[1337, 2.9, 71.3]} rot={Math.PI} w={3.6} color="#e8b83a" />
      <Sign text="МЕДПУНКТ" pos={[1302, 2.5, 71.8]} rot={Math.PI} w={2.4} color="#b8322a" bg="#e8e0d0" />
      <Sign text="ГОЛОВА" sub="приём по делу" pos={[1364, 2.6, 75.8]} rot={Math.PI} w={2.2} color="#1b3a73" bg="#e8dcc0" />
      <Sign text="РЕМОНТ" pos={[1297, 2.2, 52.9]} w={1.8} />
      <Sign text="СТАРЬЁ" pos={[1312, 2.2, 52.9]} w={1.8} />
      <Sign text="ПРИПАСЫ" pos={[1327, 2.2, 52.9]} w={1.8} />
      <Sign text="ОВОЩИ · ВОДА" pos={[352, 2.2, 547.2]} w={2.2} color="#2a1a0a" bg="#d8c9a0" />
      <Sign text="ИЗБА СТАРОСТЫ" pos={[335, 2.7, 559.8]} rot={Math.PI} w={2.4} color="#2a1a0a" bg="#d8c9a0" />
      <Sign text="МЁД" sub="Хутор Ефима" pos={[1284.4, 1.9, 598]} rot={-Math.PI / 2} w={1.8} color="#2a1a0a" bg="#e8c860" />
      <Sign text="ТИХАЯ ГАВАНЬ" sub="стучи, не входи" pos={[1010, 2.2, 237]} rot={Math.PI} w={3} color={PAL.teal} bg="rgba(14,20,20,.92)" />
    </>
  );
}

/** Обустроенный пост Заставы Хмыря: будка-навес с мешками, заземлённая вывеска и поднимающийся шлагбаум */
function HmyrGate() {
  const arm = useRef<THREE.Group>(null!);
  const makePost = useMemo(() => (b: Build) => {
    const x = 1050.6, z = 43.6;
    // пол, 4 стойки, бруствер из мешков с песком и жестяная крыша-навес (вписывается в коробку 1.4×1.4)
    b.box('concrete', x, 0.06, z, 1.4, 0.12, 1.4);
    for (const sx of [-0.62, 0.62]) for (const sz of [-0.62, 0.62]) b.box('rib', x + sx, 1.2, z + sz, 0.1, 2.35, 0.1);
    b.box('rust', x, 2.42, z, 1.72, 0.09, 1.72, [0, 0, -0.1]);
    b.box('wood', x - 0.62, 0.54, z, 0.12, 0.96, 1.24);
    b.box('wood', x, 0.54, z - 0.62, 1.24, 0.96, 0.12);
    for (let i = 0; i < 3; i++) b.box('burlap', x - 0.72, 0.16 + i * 0.28, z + (i % 2 ? 0.1 : -0.1), 0.36, 0.26, 0.92);
    // стойка шлагбаума у южного края проезда и упорная вилка на северном крае
    b.box('concrete', 1051.8, 0.14, 44.2, 0.62, 0.28, 0.62);
    b.box('hazard', 1051.8, 0.78, 44.2, 0.32, 1.05, 0.32);
    b.box('rib', 1051.8, 0.56, 52.2, 0.14, 1.12, 0.14);
    b.box('steel', 1051.8, 1.12, 52.2, 0.24, 0.08, 0.2);
  }, []);
  const makeArm = useMemo(() => (b: Build) => {
    // полосатая стрела шлагбаума (от z = 0 до z = +8.1 м) и противовес сзади (-0.9 м)
    b.box('dark', 0, 0, -0.75, 0.28, 0.3, 0.65);
    for (let i = 0; i < 10; i++) b.box(i % 2 ? 'red' : 'cream', 0, 0, 0.4 + i * 0.8, 0.09, 0.1, 0.8);
  }, []);
  useFrame((_, dt) => {
    if (!arm.current) return;
    const want = net.quest.flags.hmyr_pass ? -1.32 : 0;
    arm.current.rotation.x += (want - arm.current.rotation.x) * Math.min(1, dt * 4);
  });
  return <group name="hmyrGate">
    <Static make={makePost} />
    <group ref={arm} position={[1051.8, 1.16, 44.2]}><Static make={makeArm} /></group>
    <Sign text="ПРОЕЗД — 20 КРЫШЕК" sub="Застава Хмыря" pos={[1049.75, 2.15, 43.6]} rot={-Math.PI / 2} w={2.6} color={PAL.neonRed} bg="rgba(20,10,6,.95)" />
  </group>;
}

/** Четыре страницы дневника смотрителя в Тихой Гавани: лежат строго на столах, ящике и тележке (не на земле!) */
const HARBOR_NOTE_AT: [id: string, x: number, y: number, z: number, ry: number][] = [
  ['harbor_note_1', 1004.0, 0.77, 255.0, 0.4],
  ['harbor_note_2', 1016.2, 0.82, 248.4, -0.35],
  ['harbor_note_3', 1010.0, 0.80, 259.8, 0.18],
  ['harbor_note_4', 996.0, 0.82, 258.6, 0.7],
];
function HarborNotes() {
  const glowRefs = useRef<THREE.Mesh[]>([]);
  const mp = MP();
  useFrame(({ clock }) => {
    const f = net.quest.flags, t = clock.elapsedTime;
    HARBOR_NOTE_AT.forEach(([id], i) => {
      const m = glowRefs.current[i];
      if (!m) return;
      m.visible = !f[id];
      m.position.y = 0.08 + Math.sin(t * 3 + i) * 0.02;
    });
  });
  return <group name="harborNotes">
    {HARBOR_NOTE_AT.map(([id, x, y, z, ry], i) => (
      <group key={id} position={[x, y, z]} rotation-y={ry}>
        <mesh position={[0, 0.012, 0]} material={mp.leather}><boxGeometry args={[0.3, 0.024, 0.4]} /></mesh>
        <mesh position={[0, 0.026, 0]} material={mp.cream}><boxGeometry args={[0.25, 0.008, 0.34]} /></mesh>
        <mesh position={[0.06, 0.034, -0.05]} rotation={[Math.PI / 2, 0, 0.4]} material={mp.wood}><cylinderGeometry args={[0.009, 0.009, 0.18, 6]} /></mesh>
        <mesh ref={el => { if (el) glowRefs.current[i] = el; }} position={[0, 0.08, 0]} material={mp.amber}><sphereGeometry args={[0.032, 6, 6]} /></mesh>
      </group>
    ))}
  </group>;
}

// ——— мелкие модели: бочки, ящики, генераторы, мебель по местам ———
function Props() {
  const L = PLACE_PROPS;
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
      <Fire at={BARREL_FIRE} level={() => levelAt(net.me.x) === 4 ? 1 : 0} smoke={false} />
      <Fields />
    </>
  );
}


/** Грядки Сухого Ключа: ряды тёмной земли и чахлой зелени */
/** Росток на грядке: восемь узких листьев веером, с изгибом наружу, а не зелёная пирамидка */
function sproutGeo() {
  const v: number[] = [], n: number[] = [];
  for (let k = 0; k < 8; k++) {
    const a = k * 2.4, s = Math.sin(a), c = Math.cos(a), h = 0.34 + (k * 37 % 5) * 0.05, w = 0.035, r = 0.1 + (k % 3) * 0.05;
    const p = (out: number, y: number, side: number) => [s * out + c * side, y - 0.25, c * out - s * side];
    const A = p(0.01, 0, -w * 0.5), B = p(0.01, 0, w * 0.5), C = p(r * 0.6, h * 0.65, w), D = p(r * 0.6, h * 0.65, -w), E = p(r * 1.7, h, 0);
    v.push(...A, ...B, ...C, ...A, ...C, ...D, ...D, ...C, ...E); for (let i = 0; i < 9; i++) n.push(s * 0.5, 0.8, c * 0.5);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
}
function Fields() {
  const { soil, sprouts } = useMemo(() => {
    const rows: THREE.Matrix4[] = [], sp: THREE.Matrix4[] = [], r = rng(3);
    for (let z = 577; z < 590; z += 2.2) {
      rows.push(new THREE.Matrix4().compose(new THREE.Vector3(330, 0.08, z), new THREE.Quaternion(), new THREE.Vector3(54, 0.16, 1.1)));
      for (let x = 305; x < 356; x += 1.3 + r()) sp.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.3, z + (r() - 0.5) * 0.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(1, 0.6 + r() * 0.8, 1)));
    }
    const soil = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), std({ color: '#4a3424', roughness: 1 }), rows.length); rows.forEach((m, i) => soil.setMatrixAt(i, m));
    const sprouts = new THREE.InstancedMesh(sproutGeo(), std({ color: PAL.lawn, roughness: 0.9, side: THREE.DoubleSide }), sp.length); sp.forEach((m, i) => sprouts.setMatrixAt(i, m));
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
      <BatchedPlaceBoxes />
      {PLACE_BOXES.map((b, i) => inFort(b) || b.kind === 'prop' || b.kind === 'bound' || GATE_BOXES.has(b) || builtHut(b) ? null : <PBox key={i} b={b} i={i} />)}
      <Arsenal />
      <Spots /><SpotTales />
      <TownLife /><DerbyPit />
      <Points />
      <Roofs />
      <Gates />
      <HmyrGate />
      <HarborNotes />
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
    <mesh position-y={0.113} rotation-x={-Math.PI / 2} material={k.face}><planeGeometry args={[0.345, 0.237]} /></mesh>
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
