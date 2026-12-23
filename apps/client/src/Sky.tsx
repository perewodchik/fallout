// Небо пустоши по часам долины: солнце и луна, облака, дымка. Цвет горизонта = цвет тумана, поэтому дали растворяются в небе без шва.
// Часы — packages/shared/src/clock.ts (сутки — 24 реальных минуты). См. docs/systems/wasteland.md
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { levelAt, terrainAt } from '@db/shared';
import { net } from './net';
import { outdoors } from './lights';
import { setFarGlow } from './style/materials';
import { FOG_GLOW, FOG_H, FOG_SUN } from './style/fog';

const ASSETS = `${import.meta.env.BASE_URL}assets/`;
// час: зенит, горизонт (и туман), свет, сила света, окружение, полусфера, даль тумана
type Key = [number, string, string, string, number, number, number, number];
const KEYS: Key[] = [
  [0, '#0b1226', '#222c40', '#9db4e0', 0.75, 0.2, 0.32, 330], [4.6, '#141d36', '#33384a', '#9db4e0', 0.65, 0.22, 0.32, 330], [5.8, '#3a4a6c', '#a8776a', '#ff9a66', 1.15, 0.34, 0.35, 360],
  [7, '#566c88', '#c79a7c', '#ffb27a', 2.65, 0.42, 0.36, 440], [9.5, '#5c7c98', '#c2b196', '#ffdcb0', 3.35, 0.46, 0.37, 540], [13, '#5b7f9c', '#bdb39c', '#fff0d6', 3.55, 0.5, 0.39, 620],
  [17, '#567594', '#c8a683', '#ffd09a', 3.3, 0.46, 0.37, 560], [19.3, '#46547c', '#d8784a', '#ff8d4e', 2.75, 0.38, 0.36, 470], [20.6, '#252c50', '#7a4650', '#e0705a', 0.85, 0.27, 0.34, 360], [22, '#0e1530', '#2a3048', '#9db4e0', 0.7, 0.2, 0.32, 330], [24, '#0b1226', '#222c40', '#9db4e0', 0.75, 0.2, 0.32, 330],
];
const COL = KEYS.map(k => [k[1], k[2], k[3]].map(c => new THREE.Color(c)));
export const SKY = { zenith: new THREE.Color(), horizon: new THREE.Color(), light: new THREE.Color(), power: 3, env: 0.5, hemi: 0.42, far: 520, /** куда светит: к солнцу или луне */ dir: new THREE.Vector3(0.6, 0.6, 0.5), sun: new THREE.Vector3(0.6, 0.6, 0.5), night: 0, /** ветер, м/с: порывы двигают пыль, траву, перекати-поле и звук */ gust: 2, /** 0–1: пыльная буря */ storm: 0 };
const DUST = new THREE.Color('#8a5a34');
/** Небо сна 163: всегда десять утра. Кречет злится — темнеет среди дня */
const DREAM_SKY = ['#4f93d8', '#d6ebee', '#fff1cf'].map(c => new THREE.Color(c)), NIGHTMARE = ['#1c2140', '#6a4658', '#c88a90'].map(c => new THREE.Color(c)); let mood = 0;
function dreamTick(dt: number) {
  const S = SKY, f = net.quest.flags; mood += ((f.v163_dark ? 1 : f.v163_rain ? 0.45 : 0) - mood) * (1 - Math.exp(-dt * 0.6));
  S.zenith.lerpColors(DREAM_SKY[0], NIGHTMARE[0], mood); S.horizon.lerpColors(DREAM_SKY[1], NIGHTMARE[1], mood); S.light.lerpColors(DREAM_SKY[2], NIGHTMARE[2], mood);
  S.power = 2.3 - mood * 1.5; S.env = 0.42 - mood * 0.2; S.hemi = 0.5 - mood * 0.2; S.far = 190 - mood * 80; S.night = mood * 0.7; S.storm = 0; S.sun.set(0.55, 0.72, 0.42).normalize(); S.dir.copy(S.sun);
}
function tick(dt: number) {
  const h = net.worldTimeNow() / 60; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = THREE.MathUtils.clamp((h - a[0]) / (b[0] - a[0]), 0, 1), m = (n: 4 | 5 | 6 | 7) => a[n] + (b[n] - a[n]) * k, S = SKY;
  S.zenith.lerpColors(COL[i][0], COL[i + 1][0], k); S.horizon.lerpColors(COL[i][1], COL[i + 1][1], k); S.light.lerpColors(COL[i][2], COL[i + 1][2], k);
  S.power = m(4); S.env = m(5); S.hemi = m(6); S.far = m(7) * (1 + 0.9 * lift);
  const day = (h - 5.6) / 15, up = day >= 0 && day <= 1; S.sun.set(Math.cos(day * Math.PI), Math.sin(day * Math.PI) * 0.95, 0.62).normalize();
  if (up) S.dir.copy(S.sun); else { const n = ((h + 24 - 20.6) % 24) / 9; S.dir.set(Math.cos(n * Math.PI) * 0.8, 0.45 + Math.sin(n * Math.PI) * 0.5, 0.5).normalize(); }
  S.dir.y = Math.max(0.2, S.dir.y); S.dir.normalize();
  S.night = 1 - THREE.MathUtils.smoothstep(h, 4.8, 6.4) * (1 - THREE.MathUtils.smoothstep(h, 20, 21.6));
  S.storm += ((net.quest.ev?.kind === 'storm' ? 1 : 0) - S.storm) * (1 - Math.exp(-dt * 0.5));
  if (S.storm > 0.002) { const s = S.storm; S.zenith.lerp(DUST, s * 0.85); S.horizon.lerp(DUST, s * 0.95); S.power *= 1 - 0.75 * s; S.far += (48 - S.far) * s; }
}

/** Двухслойный туман (style/fog.ts): зарево у горизонта со стороны солнца и пыльная дымка у земли.
 *  Основание дымки — под ногами игрока (плавно): в долине и на плато одинаково, на холме низина под ним тонет в дымке.
 *  Утром дымка гуще (роса и пыль не осели), днём — пыль, ночью — слабее, в бурю — стена песка, во сне 163 — почти чисто */
let hazeBase = NaN;
/** 0…1: насколько высоко игрок над землёй долины. С мачты «Волны» (30 м) дымка отступает: видны Холмы, дорога и горы, а не пустой песок */
let lift = 0;
function liftTick(dt: number) { const { x, y, z } = net.me, want = levelAt(x) === 4 ? THREE.MathUtils.smoothstep(y - terrainAt(x, z), 12, 26) : 0; lift += (want - lift) * (1 - Math.exp(-dt * 0.9)); }
function hazeTick(dt: number) {
  const S = SKY, h = net.worldTimeNow() / 60, day = (1 - S.night) * (1 - S.storm);
  FOG_SUN.x = S.sun.x; FOG_SUN.y = S.sun.y; FOG_SUN.z = S.sun.z;
  FOG_GLOW.x = S.light.r * day; FOG_GLOW.y = S.light.g * day; FOG_GLOW.z = S.light.b * day;
  const y = net.me.y; hazeBase = Number.isFinite(hazeBase) && Math.abs(y - hazeBase) < 40 ? hazeBase + (y - hazeBase) * (1 - Math.exp(-dt * 0.8)) : y;
  const morning = Math.exp(-(((h - 6.8) / 1.4) ** 2)), evening = Math.exp(-(((h - 19.6) / 1.2) ** 2));
  FOG_H.x = hazeBase - 1; FOG_H.z = 14;
  FOG_H.y = levelAt(net.me.x) === 9 ? 0.0006 : (0.0022 + 0.0018 * morning + 0.001 * evening) * (1 - 0.35 * S.night) * (1 - 0.75 * lift) + 0.03 * S.storm;
}

const domeMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  uniforms: { uZ: { value: SKY.zenith }, uH: { value: SKY.horizon }, uL: { value: SKY.light }, uSun: { value: SKY.sun }, uMoon: { value: SKY.dir }, uT: { value: 0 }, uN: { value: 0 }, uS: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }',
  fragmentShader: `varying vec3 vD; uniform vec3 uZ, uH, uL, uSun, uMoon; uniform float uT, uN, uS;
    float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
    float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.07 + 3.1; a *= .5; } return s; }
    void main(){
      vec3 d = normalize(vD); float y = max(d.y, 0.); float s = max(dot(d, uSun), 0.), day = 1. - uN;
      vec3 c = mix(uZ, uH, exp(-y * 5.2));
      // зарево вокруг солнца, сильнее у горизонта
      c += uL * (pow(s, 6.) * .20 * exp(-y * 2.2) + pow(s, 40.) * .22) * day * (1. - uS);
      // звёзды и луна
      vec2 g = d.xz / (d.y + .35) * 90.; float st = h2(floor(g)); vec2 q = fract(g) - .5;
      c += vec3(.8, .88, 1.) * step(.985, st) * smoothstep(.22, .0, length(q)) * uN * smoothstep(.08, .4, d.y) * (.5 + .5 * sin(uT * 2. + st * 900.));
      float mo = dot(d, uMoon); c += vec3(.85, .9, 1.) * (smoothstep(.9994, .9997, mo) * .9 + pow(max(mo, 0.), 300.) * .18) * uN * (1. - uS);
      // облака: рваные перистые полосы, подсвечены снизу на закате
      vec2 p = d.xz / (y + .16); float w = fb(p * vec2(.55, 1.1) + vec2(uT * .006, 0.)), cl = smoothstep(.5, .78, w + .16 * fb(p * 3.2 + uT * .01)) * smoothstep(.015, .22, d.y);
      vec3 lit = mix(uH * 1.05, uL * .95 + .04, .55) * mix(1., .12, uN); lit += uL * pow(s, 5.) * .5 * day; c = mix(c, lit, cl * .62 * (1. - uS));
      c += uL * smoothstep(.99965, .9998, s) * 6. * (1. - cl * .7) * day * (1. - uS);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

let hdr: Promise<THREE.DataTexture> | null = null;
export function SurfaceSky() {
  const { scene, gl, camera } = useThree(), dome = useRef<THREE.Mesh>(null!), mat = useMemo(domeMat, []);
  const saved = useRef<{ bg: typeof scene.background; env: THREE.Texture | null; fog: typeof scene.fog; envI: number } | null>(null), env = useRef<THREE.Texture | null>(null);
  const [out, setOut] = useState(false);
  useFrame(({ clock }, dt) => {
    const o = outdoors(net.me.x); if (o !== out) setOut(o); if (dome.current) dome.current.visible = o; if (!o) { FOG_H.y = 0; FOG_GLOW.x = FOG_GLOW.y = FOG_GLOW.z = 0; return; }
    if (levelAt(net.me.x) === 9) dreamTick(dt); else tick(dt); dome.current.position.copy(camera.position); mat.uniforms.uT.value = clock.elapsedTime; mat.uniforms.uN.value = SKY.night; mat.uniforms.uS.value = SKY.storm; setFarGlow(SKY.night * (1 - SKY.storm * 0.7));
    liftTick(dt); hazeTick(dt);
    const f = scene.fog as THREE.Fog | null; if (f && out) { f.color.copy(SKY.horizon); f.near = THREE.MathUtils.lerp(8, 1, SKY.storm); f.far = SKY.far; scene.environmentIntensity = SKY.env; }
  });
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (!out) {
      if (saved.current) { scene.background = saved.current.bg; scene.environment = saved.current.env; scene.fog = saved.current.fog; scene.environmentIntensity = saved.current.envI; }
      cam.far = 120; cam.updateProjectionMatrix(); return;
    }
    saved.current = { bg: scene.background, env: scene.environment, fog: scene.fog, envI: scene.environmentIntensity };
    scene.fog = new THREE.Fog(SKY.horizon.getHex(), 8, SKY.far); scene.background = null; cam.far = 1800; cam.updateProjectionMatrix();
    let off = false; hdr ??= new HDRLoader().loadAsync(`${ASSETS}hdri/wasteland_clouds_puresky_2k.hdr`);
    hdr.then(t => { if (off) return; if (!env.current) { t.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(gl); env.current = pm.fromEquirectangular(t).texture; pm.dispose(); } scene.environment = env.current; }).catch(() => {});
    return () => { off = true; };
  }, [out, scene, gl, camera]);
  return <mesh ref={dome} material={mat} frustumCulled={false} renderOrder={-10} visible={false} raycast={() => null}><sphereGeometry args={[400, 32, 20]} /></mesh>;
}
