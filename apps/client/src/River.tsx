// Река Медянка: вода с рябью и отражением неба, илистые берега с неровной кромкой, камыш, старые опоры моста.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DECK, RIVER, SURF, noise2, wildRng } from '@db/shared';
import { meterBox, pbr } from './pbr';
import { SKY } from './Sky';
import { net } from './net';
import { PAL } from './style/palette';
import { MIR, addPond } from './style/mirror';
import { Q } from './quality';

export const WATER_Y = -0.55;
/** На сколько метров от берега отступает вода: кромка неровная, с мысами и заводями */
export const shore = (x: number, north: boolean) => 2.6 + noise2(x / 11 + (north ? 70 : 0), 3.5) * 5 + noise2(x / 3.1, north ? 9 : 2) * 1.3;
/** Высота берега; into — метры от границы реки внутрь русла */
export const bankY = (x: number, into: number, north: boolean) => {
  if (into <= 0) return 0; const s = shore(x, north), k = into / s;
  return (k < 1 ? WATER_Y * k * k * (1.6 - 0.6 * k) : WATER_Y - (1 - Math.exp(-(into - s) / 5)) * 2.4) + (noise2(x / 1.9, into / 1.9) - 0.5) * 0.14 * Math.min(1, into / 1.5);
};

/** Вода реки; area — другая вода теми же волнами (водохранилище над плотиной): x0, x1, z0, z1, высота */
export function Water({ area }: { area?: [number, number, number, number, number] }) {
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: PAL.leafDark, roughness: 0.16, metalness: 0, transparent: true, envMapIntensity: 0.9, depthWrite: false }), u = { uT: { value: 0 }, uClean: { value: net.quest.flags.m14_done ? 1 : 0 }, uZ: { value: area ? new THREE.Vector2(area[2], area[3]) : new THREE.Vector2(RIVER.z0, RIVER.z1) } }; const all = Object.assign(u, { uMir: { value: 0 }, uDay: { value: 1 }, uHor: { value: SKY.horizon }, uZen: { value: SKY.zenith } }, MIR); m.userData.u = all;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
      sh.fragmentShader = `varying vec3 vW; uniform float uT, uClean, uMir; uniform vec2 uZ; uniform sampler2D tMir; uniform vec3 uHor, uZen; uniform float uDay; uniform mat4 mMir;
float wh(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(wh(i), wh(i+vec2(1,0)), f.x), mix(wh(i+vec2(0,1)), wh(i+vec2(1,1)), f.x), f.y); }
mat2 wr(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float waves(vec2 p){ p += .55 * vec2(wn(p * .21 + uT * .05), wn(p * .23 + 9. - uT * .04)); return .9 * wn(p * vec2(.32, .55) + vec2(uT * .32, 0.)) + .5 * wn(wr(.5) * p * 1.05 + vec2(uT * .6, uT * .1)) + .26 * wn(wr(-.7) * p * 2.6 + vec2(uT * .9, -uT * .25)) + .11 * wn(wr(1.2) * p * 6.3 + vec2(uT * 1.3, uT * .5)); }
// расстояние до бортов барж и свай моста — там пена и тень
// солнечная сетка на дне: волны собирают свет в тонкие ползущие линии
float caust(vec2 p, float t){ vec2 q = p; float c = 0.; for (int i = 0; i < 4; i++) { float k = t * (1. - 3.5 / float(i + 1)); q = p + vec2(cos(k - q.x) + sin(k + q.y), sin(k - q.y) + cos(k + q.x)); c += 1. / length(vec2(p.x / (sin(q.x + k) / .005), p.y / (cos(q.y + k) / .005))); } c = 1.17 - pow(c / 4., 1.4); return min(pow(abs(c), 8.), 1.5); }
float box2(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float nose(vec2 p, float cx){ float t = clamp((-338. - p.y) / 9., 0., 1.); return p.y < -338. ? abs(p.x - cx) - 11. * (1. - t * t) : 1e3; }
float shoreD(vec2 p){ float d = min(box2(p, vec2(477., -314.), vec2(11., 24.)), box2(p, vec2(523., -314.), vec2(11., 24.))); if (p.y > -347.6) d = min(d, min(nose(p, 477.), nose(p, 523.))); vec2 q = vec2(abs(abs(p.x - 500.) - 7.), mod(p.y, 8.) - 4.); if (p.y > -347. && p.y < -262.) d = min(d, length(q) - .35); return d; }
` + sh.fragmentShader
        .replace('#include <normal_fragment_maps>', `float wd = length(vW - cameraPosition), wk = .34 / (1. + wd * .03); vec2 wp = vW.xz; float w0 = waves(wp);
        vec3 wN = normalize(vec3(-(waves(wp + vec2(.12, 0.)) - w0) * wk / .12, 1., -(waves(wp + vec2(0., .12)) - w0) * wk / .12)); normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);`)
        .replace('#include <map_fragment>', `float rim = min(vW.z - uZ.x, uZ.y - vW.z), deep = smoothstep(2., 15., rim); float silt = wn(vW.xz * vec2(.05, .16) + vec2(uT * .04, 0.));
        diffuseColor.rgb = mix(vec3(.17, .145, .085), vec3(.045, .066, .05), deep) * (.8 + .45 * silt); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.12, .2, .17), vec3(.03, .115, .125), deep) * (.92 + .16 * silt), uClean); diffuseColor.a = mix(.72, .95, deep);
        #ifdef CAUST
        { float cd = length(vW - cameraPosition), ck = (1. - smoothstep(4., 11., rim)) * (1. - smoothstep(14., 34., cd)); if (ck > .01) { vec3 cv = normalize(vW - cameraPosition); vec2 bed = vW.xz + cv.xz / max(-cv.y, .25) * .5 * clamp(rim * .25, .1, 1.); diffuseColor.rgb += vec3(.34, .33, .2) * mix(.55, 1., uClean) * caust(mod(bed * 1.5, 6.28318) - 250., uT * .55) * ck * uDay; } }
        #endif
        float gd = shoreD(vW.xz), fo = wn(vW.xz * 2.3 + vec2(uT * .5, uT * .2)) * .6 + wn(vW.xz * 6.1 - vec2(uT * .3, 0.)) * .4;
        diffuseColor.rgb *= mix(.5, 1., smoothstep(0., 2.6, gd)); float foam = smoothstep(.95, .1, gd + fo * .9) * .55;                        // у бортов
        float tr = wn(vW.xz * vec2(.07, .5) + vec2(uT * .22, 0.)); foam += smoothstep(.74, .92, tr) * smoothstep(.45, .7, fo) * .16;             // редкие дорожки пены по течению
        float oil = smoothstep(.6, .85, wn(vW.xz * vec2(.12, .2) + 40.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .085, .06), oil * .5 * (1. - uClean));
        float edge = smoothstep(3.2, 1.4, rim) * smoothstep(.35, .6, fo); foam += edge * .22; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .6, .52), foam);`)
        .replace('#include <opaque_fragment>', `{ vec4 mp = mMir * vec4(vW, 1.); vec2 muv = mp.xy / mp.w + wN.xz * vec2(.22, .3) / (1. + wd * .02); vec3 vd = normalize(cameraPosition - vW);
        float fr = .03 + .82 * pow(1. - max(dot(normalize(mix(vec3(0., 1., 0.), wN, .55)), vd), 0.), 4.); fr *= 1. - min(foam, 1.) * .8; vec3 rd = reflect(-vd, normalize(mix(vec3(0., 1., 0.), wN, .4)));
        vec3 mr = uMir > .5 ? min(texture2D(tMir, clamp(muv, .002, .998)).rgb, vec3(6.)) : mix(uHor, uZen, smoothstep(.02, .55, rd.y));   // без второго кадра — цвет неба по высоте луча
        outgoingLight = (outgoingLight - reflectedLight.indirectSpecular) * (1. - fr) + mr * fr; diffuseColor.a = max(diffuseColor.a, fr); }
        #include <opaque_fragment>`);
    }; if (Q.shadows) m.defines = { ...m.defines, CAUST: '' }; return m;
  }, []);
  const mesh = useRef<THREE.Mesh>(null!);
  useEffect(() => addPond({ mesh: mesh.current, u: mat.userData.u, ...(area ? { x0: area[0], x1: area[1], z0: area[2], z1: area[3], y: area[4] } : { x0: SURF.cx - 1300, x1: SURF.cx + 1300, z0: RIVER.z0, z1: RIVER.z1, y: WATER_Y }) }), []);
  useFrame(({ clock }, dt) => { const c = mat.userData.u.uClean; c.value = Math.max(0, Math.min(1, c.value + (net.quest.flags.m14_water ? dt / 60 : -dt)));   // «Живая вода»: после пуска плотины река светлеет за минуту
    mat.userData.u.uT.value = clock.elapsedTime; mat.userData.u.uDay.value = 1 - 0.85 * SKY.night; mat.envMapIntensity = 0.35 + 0.5 * Math.min(1, SKY.light.r); });
  if (area) return <mesh ref={mesh} rotation-x={-Math.PI / 2} position={[(area[0] + area[1]) / 2, area[4], (area[2] + area[3]) / 2]} material={mat} raycast={() => null} receiveShadow><planeGeometry args={[area[1] - area[0], area[3] - area[2]]} /></mesh>;
  return <mesh ref={mesh} rotation-x={-Math.PI / 2} position={[SURF.cx, WATER_Y, (RIVER.z0 + RIVER.z1) / 2]} material={mat} raycast={() => null} receiveShadow><planeGeometry args={[2600, RIVER.z1 - RIVER.z0 + 4]} /></mesh>;
}

/** Камыш у кромки: пучки стеблей, у воды густо, на мысах пусто */
function Reeds() {
  const list = useMemo(() => {
    const r = wildRng(67), blades: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) { const h = 1 + r() * 0.9, g = new THREE.PlaneGeometry(0.045, h, 1, 3).translate(0, h / 2, 0), p = g.attributes.position, b = (r() - 0.5) * 0.7; for (let k = 0; k < p.count; k++) p.setX(k, p.getX(k) + b * (p.getY(k) / h) ** 2 * 0.6); g.rotateY(r() * 6.28).translate((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7); blades.push(g); if (i % 3 === 0) blades.push(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5).toNonIndexed().translate(0, h + 0.02, 0).rotateY(0) as THREE.BufferGeometry); }
    const geo = mergeGeometries(blades.map(g => g.index ? g.toNonIndexed() : g))!, mat = new THREE.MeshStandardMaterial({ color: '#8b7f4c', roughness: 1, side: THREE.DoubleSide }), byCell = new Map<number, THREE.Matrix4[]>(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let x = SURF.x0 - 10; x < SURF.x1 + 10; x += 1.1) for (const north of [false, true]) {
      if (x > DECK.x0 - 4 && x < DECK.x1 + 4 || noise2(x / 14 + (north ? 40 : 0), 6) < 0.46 || r() < 0.3) continue;
      const into = shore(x, north) * (0.85 + r() * 0.45), z = north ? RIVER.z0 + into : RIVER.z1 - into, k = 0.7 + r() * 0.7, c = Math.floor(x / 90);
      (byCell.get(c) ?? byCell.set(c, []).get(c)!).push(new THREE.Matrix4().compose(new THREE.Vector3(x + r(), bankY(x, into, north) - 0.05, z), q.setFromEuler(e.set(0, r() * 6.28, 0)), new THREE.Vector3(k, k, k)));
    }
    return [...byCell.values()].map(ms => { const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.receiveShadow = true; im.raycast = () => {}; im.computeBoundingSphere(); return im; });
  }, []);
  return <>{list.map((m, i) => <primitive key={i} object={m} />)}</>;
}

const PIERS: [number, number, number][] = [[482, -256, 0], [474, -252, 0.04]];
export const isPier = (b: { x: number; z: number; kind?: string }) => b.kind === 'pillar' && PIERS.some(([x, z]) => Math.abs(b.x - x) < 0.1 && Math.abs(b.z - z) < 0.1);
/** Опоры недостроенного моста: бетонные быки на фундаменте, ригель, торчащая арматура и упавшая плита — под ними гульё логово */
export function OldPiers() {
  const conc = pbr('cracked_concrete_wall', 2.2, { proj: true, color: '#b8afa0' }), rust = pbr('rusty_metal_02', 1, { proj: true, metal: 0.6 });
  const rods = useMemo(() => { const r = wildRng(12), out: THREE.BufferGeometry[] = []; for (let i = 0; i < 12; i++) out.push(new THREE.CylinderGeometry(0.018, 0.018, 0.9 + r() * 0.8, 5).rotateZ((r() - 0.5) * 0.9).rotateX((r() - 0.5) * 0.9).translate((i % 4 - 1.5) * 0.45, 0.35, (Math.floor(i / 4) - 1) * 0.45)); return mergeGeometries(out)!; }, []);
  const slab = useMemo(() => meterBox(8.6, 0.42, 3.2), []), cap = useMemo(() => meterBox(3.2, 0.7, 2.7), []), foot = useMemo(() => meterBox(2.9, 0.5, 2.9), []);
  return <>{PIERS.map(([x, z, tilt], i) => (
    <group key={i} position={[x, 0, z]} rotation-z={tilt}>
      <mesh geometry={foot} position-y={0.1} material={conc} castShadow receiveShadow />
      {[-0.62, 0.62].map(dz => <mesh key={dz} position={[0, 2, dz]} material={conc} castShadow receiveShadow><cylinderGeometry args={[0.52, 0.6, 3.9, 18]} /></mesh>)}
      {[0.9, 2.1, 3.3].map(y => <mesh key={y} position={[0, y, 0]} material={conc} castShadow><boxGeometry args={[0.55, 0.28, 1.3]} /></mesh>)}
      <mesh geometry={cap} position={[0, 4.2, 0]} material={conc} castShadow receiveShadow />
      <mesh geometry={rods} position={[0, 4.6, 0]} material={rust} castShadow />
    </group>
  ))}
    {/* пролёт: одним концом лежит на опоре, другим рухнул на землю */}
    <mesh geometry={slab} position={[477.8, 4.82, -254.1]} rotation={[0, 0.46, 0.05]} material={conc} castShadow receiveShadow />
    <mesh geometry={slab} position={[487.6, 2.35, -257.4]} rotation={[0.03, -0.16, -0.52]} material={conc} castShadow receiveShadow />
  </>;
}
export function River() { return <><Water /><Reeds /><OldPiers /></>; }
