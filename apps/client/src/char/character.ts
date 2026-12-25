// Персонаж игры: CC0 тело Quaternius + процедурный комбинезон в шейдере (по позициям вершин в позе привязки),
// причёски на общем скелете, анимации из Universal Animation Library. Перенесено из макета mockups/js/character.js.
import { bodyOf } from '../cull';
import { bodyLods } from './farBody';
import * as THREE from 'three';
import { rimLight } from '../style/thin';
import { addBlob } from './blob';
import { CUP, armRig, FOREND } from './arms';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Look, SuitKind } from '@db/shared';
import { beardMaterial, browMaterial, createFace, eyeMaterial, faceUniforms, faceVertex, MARK, MOUTH, setShape, type FaceUniforms } from './face';
import { CLOTH_BUMP, CLOTH_VERTEX, shellMaterial, suitShell } from './suit';
import { PAL } from '../style/palette';
import { wearPower, type PowerShell } from './power';
import { createRagdoll, type Impulse, type Ragdoll } from './ragdoll';

// Лучи (камера не проходит сквозь стены, свои трассеры) не должны перебирать вершины тел: на пустоши это съедало почти весь кадр.
// Попадания по людям и роботам считаются по простым капсулам (combat.tsx)
THREE.SkinnedMesh.prototype.raycast = () => {};

const ASSETS = `${import.meta.env.BASE_URL}assets/`;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<GLTF>>();
let loading = 0;
/** Сколько файлов ещё грузится: проверка мира ждёт, пока модели людей и предметов не встанут в сцену (иначе коробка у вербовщика — то стена, то нет) */
export const gltfLoading = () => loading;
export const loadGLTF = (path: string) => { if (!cache.has(path)) { loading++; cache.set(path, loader.loadAsync(ASSETS + path).then(plainGlass).finally(() => { loading--; })); } return cache.get(path)!; };
/** Стекло с преломлением заставляет three рисовать всю сцену лишний раз (и собирать вдвое больше шейдеров) — обычное полупрозрачное не хуже */
function plainGlass(g: GLTF) {
  g.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined; if (m && !Array.isArray(m) && m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = 0.28; m.depthWrite = false; m.roughness = Math.min(m.roughness, 0.15); } });
  return g;
}

export const ANIM: Record<string, string> = {
  idle: 'Idle_Loop', talk: 'Idle_Talking_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', jump: 'Jump_Start', land: 'Jump_Land',
  pistolIdle: 'Pistol_Idle_Loop', aim: 'Pistol_Aim_Neutral', shoot: 'Pistol_Shoot', reload: 'Pistol_Reload', death: 'Death01', punch: 'Punch_Cross', jab: 'Punch_Jab', baton: 'Sword_Attack', guard: 'Sword_Idle', kick: 'Idle_Loop', hit: 'Hit_Chest', dance: 'Dance_Loop', crouch: 'Crouch_Idle_Loop', crouchWalk: 'Crouch_Fwd_Loop', interact: 'Interact', climb: 'Push_Loop', formal: 'Walk_Formal_Loop', drive: 'Driving_Loop', sit: 'Sitting_Idle_Loop', fix: 'Fixing_Kneeling', pickup: 'PickUp_Table', sitTalk: 'Sitting_Talking_Loop', hold: 'Spell_Simple_Idle_Loop', torch: 'Idle_Torch_Loop', push: 'Push_Loop',
};
const BODY = { m: 'Superhero_Male_FullBody', f: 'Superhero_Female_FullBody' };
// нормализация пропорций к мужскому телу (рост и размах рук в T-позе) — маски шейдера считаются в «мужских» координатах
const NORM = { m: new THREE.Vector2(1, 1), f: new THREE.Vector2(0.834 / 0.929, 1.767 / 1.81) };

type Clips = Record<string, THREE.AnimationClip>;
/** Бег из набора — мультяшные выпады. Сводим размах к спокойному: доля, на которую кость подтягивается к своей средней позе за цикл */
const TAME: Record<string, [RegExp, number][]> = {
  Sprint_Loop: [[/^thigh/, 0.3], [/^calf/, 0.16], [/^foot|^ball/, 0.3], [/^spine|^pelvis/, 0.5], [/^clavicle/, 0.6], [/^upperarm/, 0.3], [/^neck|^Head/, 0.6]],
  Walk_Loop: [[/^thigh/, -0.22], [/^calf/, -0.08], [/^upperarm/, 0.15]],   // шаг чуть шире: ходьба быстрее, чем у автора клипа
  Jog_Fwd_Loop: [[/^thigh/, 0.28], [/^calf/, 0.14], [/^foot|^ball/, 0.3], [/^spine|^pelvis/, 0.5], [/^clavicle/, 0.6], [/^upperarm/, 0.35], [/^neck|^Head/, 0.6]],
};
function tame(c: THREE.AnimationClip) {
  const rule = TAME[c.name]; if (!rule) return;
  for (const t of c.tracks) {
    const r = rule.find(r => r[0].test(t.name)); if (!r) continue; const v = t.values, n = t.getValueSize(), m = new Array(n).fill(0);
    for (let i = 0; i < v.length; i += n) { let d = 0; if (n === 4) for (let j = 0; j < 4; j++) d += v[i + j] * v[j]; for (let j = 0; j < n; j++) m[j] += (d < 0 ? -1 : 1) * v[i + j]; }
    const len = n === 4 ? Math.hypot(...m) : v.length / n; for (let j = 0; j < n; j++) m[j] /= len;
    for (let i = 0; i < v.length; i += n) { let d = 0, l = 0; if (n === 4) for (let j = 0; j < 4; j++) d += v[i + j] * m[j]; for (let j = 0; j < n; j++) { v[i + j] += ((d < 0 ? -1 : 1) * m[j] - v[i + j]) * r[1]; l += v[i + j] ** 2; } if (n === 4) for (let j = 0; j < 4; j++) v[i + j] /= Math.sqrt(l); }
  }
}
/** Выпрямить корпус и голову на бегу, рад: поясница, грудь, шея */
const UPRIGHT: Record<string, [number, number, number]> = { sprint: [-0.2, -0.12, 0.08], jog: [-0.1, -0.08, 0.04] };
let base: Promise<{ m: GLTF; f: GLTF; clips: { m: Clips; f: Clips } }> | null = null;
export function loadCharacterBase() {
  return base ??= (async () => {
    const [m, f, anims] = await Promise.all([loadGLTF(`chars/${BODY.m}.glb`), loadGLTF(`chars/${BODY.f}.glb`), loadGLTF('chars/anims.glb')]);
    // ретаргет на тот же скелет: только вращения + позиция таза, масштабированная под тело
    const animPelvis = anims.scene.getObjectByName('pelvis')!.position.clone();
    const clipsFor = (g: GLTF) => {
      const k = g.scene.getObjectByName('pelvis')!.position.length() / animPelvis.length();
      const out: Clips = {};
      for (const clip of anims.animations) {
        const c = clip.clone();
        c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position');
        c.tracks.forEach(t => { if (t.name === 'pelvis.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= k; });
        tame(c); out[clip.name] = c;
      }
      return out;
    };
    return { m, f, clips: { m: clipsFor(m), f: clipsFor(f) } };
  })();
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function numberTexture(num: string) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // цифры растянуты вширь на всю ширину нашивки: узкая «7» на изгибе спины издали читалась как «1»
    g.font = `900 ${num.length > 2 ? 120 : 170}px "Oswald", "Arial Black", Impact, sans-serif`;
    const k = Math.min(1.45, (w - 16) / Math.max(1, g.measureText(num).width)); g.save(); g.translate(w / 2, h / 2 + 10); g.scale(k, 1); g.fillText(num, 0, 0); g.restore();
  });
}
/** Экран браслета: человечек и полоски */
const pulseTex = canvasTexture(160, 224, (g) => {
  g.fillStyle = '#06140c'; g.fillRect(0, 0, 160, 224); g.strokeStyle = g.fillStyle = '#3dff8f'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(80, 62, 19, 0, 7); g.fill();
  g.beginPath(); g.moveTo(80, 88); g.lineTo(80, 136); g.lineTo(58, 182); g.moveTo(80, 136); g.lineTo(102, 182); g.moveTo(80, 98); g.lineTo(44, 124); g.moveTo(80, 98); g.lineTo(116, 124); g.stroke();
  g.fillRect(16, 14, 128, 6); g.fillRect(16, 202, 90, 8); g.globalAlpha = 0.35; g.fillRect(106, 202, 38, 8); g.fillStyle = '#000'; for (let y = 0; y < 224; y += 5) g.fillRect(0, y, 160, 2);
});
const emblemTex = canvasTexture(128, 128, (g) => {
  g.clearRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 7;
  g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); g.lineWidth = 5;
  for (let i = 0; i < 3; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 3); g.beginPath(); g.ellipse(0, 0, 40, 14, 0, 0, 7); g.stroke(); g.restore(); }
  g.beginPath(); g.arc(64, 64, 9, 0, 7); g.fill();
});

const NOISE = /* glsl */`float h3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
const HEADER = /* glsl */`
uniform vec3 uSuit; uniform vec3 uTrim; uniform vec3 uSkin; uniform vec3 uBoot; uniform vec3 uGlove;
uniform vec2 uNorm; uniform float uGhoul; uniform float uAndroid; uniform float uDirt; uniform float uDebug; uniform float uRad; uniform float uOutfit;
uniform sampler2D uNumTex; uniform sampler2D uEmblem;
varying vec3 vBind; varying vec3 vRaw; uniform vec4 uFace; uniform vec4 uFaceAt; uniform float uMark;
${NOISE}float bell2(float v, float s) { return exp(-v * v / (s * s)); }
float band(float v, float a, float b, float s){ return smoothstep(a-s,a+s,v)*(1.-smoothstep(b-s,b+s,v)); }
${CLOTH_BUMP}`;

const MASKS = /* glsl */`
  vec3 P = vec3(vBind.x / uNorm.x, vBind.y / uNorm.y, vBind.z);
  float ax = abs(P.x);
  float isArm = smoothstep(0.17, 0.22, ax);
  // голова/шея (кожа выше воротника, вне рук)
  float neckY = 1.548 - 0.022 * smoothstep(0.02, 0.07, P.z) * (1.0 - smoothstep(0.0, 0.05, ax));
  float neckW = 0.078 + 0.12 * smoothstep(1.575, 1.64, P.y);
  float head = smoothstep(neckY - 0.004, neckY + 0.004, P.y) * (1.0 - smoothstep(neckW - 0.006, neckW, ax)) * (1.0 - isArm);
  float glove = smoothstep(0.700, 0.708, ax) * isArm;
  float city = step(1.5, uOutfit), shoe = mix(0.285, 0.085, city);   // горожанин: туфли вместо сапог, руки без перчаток
  head = max(head, glove * city); glove *= 1.0 - city;
  float boot = 1.0 - smoothstep(shoe, shoe + 0.007, P.y);
  float suit = (1.0 - head) * (1.0 - glove) * (1.0 - boot);
  // отделка
  float collar = band(P.y, neckY - 0.03 + 0.33 * ax, neckY + 0.012, 0.003) * (1.0 - isArm) * (1.0 - head);
  float cuff = band(ax, 0.665, 0.700, 0.003) * isArm;
  float zip = (1.0 - smoothstep(0.009, 0.012, ax)) * step(0.0, P.z) * band(P.y, 0.93, neckY, 0.003);
  float bootTop = band(P.y, shoe - 0.023, shoe + 0.007, 0.003);
  float sole = 1.0 - smoothstep(0.022, 0.03, P.y);
  float belt = band(P.y, 1.0, 1.05, 0.003) * (1.0 - isArm);
  float buckle = belt * (1.0 - smoothstep(0.028, 0.032, ax)) * step(0.0, P.z);
  // номер на спине и эмблема на груди
  vec2 nuv = vec2(0.5 - P.x / 0.30, (P.y - 1.17) / 0.30);
  float num = (P.z < -0.02 && nuv.x > 0. && nuv.x < 1. && nuv.y > 0. && nuv.y < 1.) ? texture2D(uNumTex, nuv).a : 0.0;
  vec2 euv = vec2((P.x - 0.095) / 0.06 + 0.5, (P.y - 1.37) / 0.06 + 0.5);
  float emb = (P.z > 0.02 && euv.x > 0. && euv.x < 1. && euv.y > 0. && euv.y < 1.) ? texture2D(uEmblem, euv).a : 0.0;
  float trim = max(max(collar, cuff), max(zip, max(num, emb))) * suit * (1.0 - min(uOutfit, 1.0));   // рабочая одежда: без номера, эмблемы и цветного канта
  float n = n3(P * 38.0), nBig = n3(P * 6.0);
`;

const COLOR = /* glsl */`
  vec3 texCol = diffuseColor.rgb;
  float lum = dot(texCol, vec3(0.299, 0.587, 0.114));
  float shade = clamp(0.88 + (lum - 0.42) * 0.45, 0.7, 1.08);
  vec3 skinCol = texCol * uSkin;
  { vec3 col = skinCol; ${MARK} skinCol = col; }
  vec3 suitCol = uSuit * shade * (0.94 + 0.08 * n);
  suitCol = mix(suitCol, suitCol * vec3(0.78, 0.70, 0.58), uDirt * smoothstep(0.45, 0.8, nBig + (0.5 - P.y) * 0.4));
  if (uOutfit > 0.5) {
    // рабочая одежда пустоши вместо комбинезона: куртка цвета uSuit, тёмные штаны из холстины, светлая рубаха в вырезе,
    // нагрудные карманы и подол куртки строчкой. Раньше все жители носили облегающий комбинезон убежища (кадры стенда)
    float legs = 1.0 - smoothstep(0.995, 1.005, P.y), front = step(0.0, P.z) * (1.0 - isArm);
    vec3 pants = mix(uSuit * 0.45, vec3(0.17, 0.15, 0.12), 0.55) * shade * (0.9 + 0.15 * n);
    pants = mix(pants, mix(vec3(0.075, 0.072, 0.075), uTrim * 0.3, 0.45) * shade, city);   // костюм: брюки темнее пиджака — в тон светлому пиджаку человек со спины казался голым
    // вырез — клином от груди к вороту, ниже куртка застёгнута: планка и три пуговицы. Рубаха — выцветшая, не белая
    float vw = 0.006 + 0.08 * smoothstep(1.30, 1.52, P.y);
    float open = front * band(P.y, 1.30, neckY, 0.004) * (1.0 - smoothstep(vw, vw + 0.004, ax));
    vec3 shirt = mix(vec3(0.6, 0.56, 0.46), uTrim, 0.12) * shade * (0.92 + 0.1 * n);
    float tie = city * front * (1.0 - smoothstep(0.012 + 0.012 * (1.52 - P.y) * 4.0, 0.016 + 0.012 * (1.52 - P.y) * 4.0, ax)) * band(P.y, 1.28, neckY - 0.012, 0.004);
    shirt = mix(mix(shirt, vec3(0.72, 0.66, 0.53) * shade, city), uTrim * 0.75 * shade, tie);
    float pocket = front * band(ax, 0.06, 0.13, 0.002) * band(P.y, 1.24, 1.36, 0.002) * (1.0 - city);
    float flap = front * band(ax, 0.055, 0.135, 0.002) * band(P.y, 1.33, 1.37, 0.002) * (1.0 - city * step(P.x, 0.0));   // у пиджака один нагрудный клапан
    float placket = front * (1.0 - smoothstep(0.004, 0.007, ax)) * band(P.y, 1.07, 1.31, 0.002);
    float btn = front * (1.0 - smoothstep(0.009, 0.013, length(vec2(ax, mod(P.y - 1.0625, 0.075) - 0.0375)))) * band(P.y, 1.08, 1.29, 0.002);
    float stitch = max(max(pocket * (1.0 - band(ax, 0.066, 0.124, 0.002) * band(P.y, 1.246, 1.354, 0.002)), band(P.y, 1.05, 1.065, 0.002) * (1.0 - isArm)), placket);
    // пиджак со спины: шов посередине, шлица, воротник и рукавный шов — иначе гладкая спина читается кожей
    float seam = city * max(max((1.0 - step(0.0, P.z)) * (1.0 - smoothstep(0.003, 0.006, ax)) * (1.0 - isArm), band(ax, 0.185, 0.193, 0.002) * step(1.2, P.y)), band(P.y, 1.0, 1.02, 0.003) * (1.0 - isArm));
    float lapel = city * (1.0 - open) * max(band(P.y, neckY - 0.045, neckY + 0.01, 0.003) * (1.0 - isArm), front * band(P.y, 1.30, neckY, 0.004) * (1.0 - smoothstep(vw + 0.022, vw + 0.026, ax)));
    suitCol *= 1.0 - 0.45 * seam - 0.28 * lapel;
    suitCol = mix(suitCol, pants, legs);
    suitCol = mix(suitCol, shirt, open) * (1.0 - 0.32 * stitch * (1.0 - open)) * (1.0 - 0.22 * flap * (1.0 - open));
    suitCol = mix(suitCol, vec3(0.1, 0.09, 0.08) * shade, 0.85 * btn);
  }
  vec3 col = mix(skinCol, suitCol, suit);
  col = mix(col, uTrim * shade, trim);
  col = mix(col, vec3(0.06, 0.035, 0.02) * (0.8 + 0.3 * n), belt * suit * (1.0 - city));
  col = mix(col, vec3(0.75, 0.62, 0.3), buckle * suit * (1.0 - city));
  col = mix(col, uGlove * (0.9 + 0.15 * n), glove);
  col = mix(col, uBoot * (0.8 + 0.3 * n), boot);
  col = mix(col, uBoot * 0.55, bootTop);
  col = mix(col, vec3(0.02), sole);
${MOUTH}  float gRag = 0.0;   // лохмотья гуля: ими же гасим рельеф мышц из карты нормалей тела
  if (uGhoul > 0.5) {
    // кожа: выдубленная, бледно-жёлтая с тёмными впадинами; мясо — мелкими пятнами, а не сплошной краской
    float rot = smoothstep(0.55, 0.8, n3(P * 9.0) * 0.7 + n * 0.3);
    vec3 gskin = mix(vec3(0.27, 0.26, 0.17), vec3(0.13, 0.12, 0.07), smoothstep(0.3, 0.75, nBig)) * (0.6 + lum * 0.55);
    gskin = mix(gskin, vec3(0.30, 0.07, 0.05) * (0.7 + 0.4 * n), rot * 0.85);
    gskin = mix(gskin, vec3(0.42, 0.40, 0.30), smoothstep(0.85, 0.97, n) * 0.6);
    // лохмотья комбинезона: выцветшая серо-синяя ткань, тёмная кромка у дыр — с кожей не путается
    float tear = n3(P * 6.0 + 3.1), torn = smoothstep(0.58, 0.62, tear);
    // тёмнее кожи по яркости: при ярком солнце светлая ткань и бледная кожа сливались в одну «кремовую» фигуру (кадр стенда 22-44)
    vec3 rags = mix(vec3(0.045, 0.05, 0.058), vec3(0.075, 0.058, 0.036), smoothstep(0.35, 0.7, nBig)) * (0.7 + 0.45 * n);   // стенд 23-27: на солнце прежние лохмотья светлели до тона кожи
    rags = mix(rags, vec3(0.06, 0.05, 0.035), smoothstep(0.5, 0.58, tear) * 0.8);
    float clothes = (1.0 - head) * (1.0 - glove) * step(0.3, P.y) * (1.0 - torn) * (1.0 - smoothstep(0.45, 0.5, ax));
    col = mix(gskin, rags, clothes); gRag = clothes;
    col = mix(col, vec3(0.05, 0.04, 0.03), boot * 0.8);
  }
  if (uAndroid > 0.5) {
    vec3 chrome = vec3(0.58, 0.62, 0.68) * (0.55 + lum * 0.75);
    float seam = (1.0 - smoothstep(0.002, 0.004, abs(P.x))) + band(P.y, 1.585, 1.59, 0.001);
    col = mix(col, chrome * (1.0 - seam * 0.6), (1.0 - suit) * (1.0 - glove) * (1.0 - boot));
  }
  if (uDebug > 0.5) col = vec3(head, suit, trim + glove * 0.5);
  diffuseColor.rgb = col;
`;

export interface CharOpts extends Look {
  /** Только руки перед камерой: хват ставит fpArms.ts */ fpOnly?: boolean; /** в силовой броне */ power?: SuitKind; ghoul?: boolean; android?: boolean; /** work — рабочая одежда пустоши вместо комбинезона убежища, city — костюм и туфли гостя Выставки */ outfit?: 'work' | 'city'; bracelet?: boolean; anim?: string; weapon?: boolean | string; mask?: boolean }

function makeBodyMaterial(src: THREE.MeshStandardMaterial, o: CharOpts, face: FaceUniforms) {
  const mat = src.clone();
  const u = {
    uSuit: { value: new THREE.Color(o.suit) }, uTrim: { value: new THREE.Color(o.trim) }, uSkin: { value: skinTint(o.skin) },
    uBoot: { value: new THREE.Color('#2a1d14') }, uGlove: { value: new THREE.Color('#2b2a2a') },
    uNorm: { value: NORM[o.sex] }, uGhoul: { value: o.ghoul ? 1 : 0 }, uAndroid: { value: o.android ? 1 : 0 }, uDirt: { value: o.dirt ?? 0.35 }, uDebug: { value: 0 }, uRad: { value: 0 }, uOutfit: { value: !o.outfit || o.ghoul || o.android ? 0 : o.outfit === 'city' ? 2 : 1 },
    uNumTex: { value: numberTexture(o.num) }, uEmblem: { value: emblemTex }, ...face,
  };
  mat.userData.u = u;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vBind; varying vec3 vRaw; uniform vec2 uNorm; uniform float uGhoul; uniform float uAndroid;\n' + faceVertex(sh.vertexShader).replace('transformed = faceShape(faceMorph(transformed));', `transformed = faceShape(faceMorph(transformed)); vBind = vRaw = position;${CLOTH_VERTEX}`);
    sh.fragmentShader = HEADER + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + MASKS + COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.82 - trim * 0.25, suit); roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.62), (1.0 - suit) * (1.0 - uAndroid)); roughnessFactor = mix(roughnessFactor, 0.6, boot + belt * 0.5); roughnessFactor = mix(roughnessFactor, 0.95, uGhoul); roughnessFactor = mix(roughnessFactor, 0.22, (1.0 - suit) * uAndroid);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.92, (1.0 - suit) * (1.0 - glove) * (1.0 - boot) * uAndroid);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (uRad > 0.01) { vec3 vDir = normalize(vViewPosition); float rim = pow(1.0 - max(0.0, dot(normalize(normal), vDir)), 2.2); totalEmissiveRadiance += vec3(0.24, 1.0, 0.2) * rim * uRad * 1.5; }')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, max(suit * (1.0 - uGhoul), gRag) * 0.82)); { float near = 1.0 - smoothstep(5.0, 11.0, -vViewPosition.z * -1.0); if (near > 0.0) normal = normalize(mix(normal, clothN(-vViewPosition, normal, clothH(P)), max(suit * (1.0 - uGhoul), gRag) * near)); }');
    sh.fragmentShader = rimLight(sh.fragmentShader);
  };
  mat.customProgramCacheKey = () => 'vaultsuit';
  return mat;
}
// оттенок кожи: множитель к базовой (светлой) текстуре
function skinTint(hex: string) { const c = new THREE.Color(hex), ref = new THREE.Color('#f3d0b6'); return new THREE.Vector3(c.r / ref.r, c.g / ref.g, c.b / ref.b); }

/** Привязать отдельную skinned-модель (волосы) к скелету персонажа по именам костей. */
function attachSkinned(gltf: GLTF, char: THREE.Object3D, color: string) {
  const bones: Record<string, THREE.Bone> = {}; char.traverse(o => { if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone; });
  const armature = char.getObjectByName('Armature') || char;
  const out: THREE.SkinnedMesh[] = [];
  gltf.scene.traverse(o => {
    const s = o as THREE.SkinnedMesh; if (!s.isSkinnedMesh) return;
    const m = new THREE.SkinnedMesh(s.geometry, (s.material as THREE.MeshStandardMaterial).clone());
    (m.material as THREE.MeshStandardMaterial).color.set(color); m.castShadow = true; m.frustumCulled = false;
    m.bind(new THREE.Skeleton(s.skeleton.bones.map(b => bones[b.name]), s.skeleton.boneInverses), s.bindMatrix);
    armature.add(m); out.push(m);
  });
  return out;
}

/** Длительность пинка, с */
export const KICK_TIME = 0.6;
/** Удары: с какой секунды клипа начинать, когда в клипе касание и где он кончается. Скорость подбирается так, чтобы касание совпало с уроном (hitAt) */
export const STRIKE = { jab: { clip: 'Punch_Jab', from: 0.08, hit: 0.2, to: 0.84 }, punch: { clip: 'Punch_Cross', from: 0.1, hit: 0.28, to: 0.96 }, baton: { clip: 'Sword_Attack', from: 0.16, hit: 0.42, to: 1.25 } };
export type Strike = keyof typeof STRIKE;
interface Layer { tracks: { bone: THREE.Object3D; pos: boolean; it: THREE.Interpolant; upper: boolean }[]; t: number; to: number; speed: number; after: number; hit: number; w: number; max: number; fadeIn: number; fadeOut: number; hold: number; legs: number }

export type Character = Awaited<ReturnType<typeof createCharacter>>;

/** Пистолет охраны 10мм из частей модели Poly Haven (магазин в модели лежит отдельно — не берём) */
export async function makePistol() {
  const g = await loadGLTF('props/service_pistol.glb');
  const inner = new THREE.Group();
  for (const n of ['service_pistol_pistol_a', 'service_pistol_slide_a', 'service_pistol_hammer_a', 'service_pistol_trigger_a']) {
    const src = g.scene.getObjectByName(n); if (!src) continue;
    const c = src.clone(true); src.updateWorldMatrix(true, false); c.applyMatrix4(src.parent!.matrixWorld); inner.add(c);
  }
  // свои материалы у каждого экземпляра: вид от 1-го лица прячет материалы тела и не должен задеть чужие пистолеты
  inner.traverse(m => { const mm = m as THREE.Mesh; if (mm.isMesh) { mm.castShadow = true; mm.material = (mm.material as THREE.Material).clone(); } });
  return inner;
}

/** Модель ствола в той же системе, что и пистолет: ствол по +x, спуск в (0.053, 0.026). Стволы — Quaternius Ultimate Gun Pack (CC0), подогнаны под реальную длину */
export async function makeWeapon(id: string) {
  if (id === 'pistol10') return makePistol();
  if (id === 'baton') {   // дубинка: рукоять в кулаке, ударная часть — вверх от большого пальца
    const inner = new THREE.Group(), rubber = new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.55 }), ring = new THREE.MeshStandardMaterial({ color: '#b9a050', metalness: 0.8, roughness: 0.4 });
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.46, 4, 12), rubber); bar.position.y = 0.2;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 14), ring); guard.position.y = 0.07;
    for (const m of [bar, guard]) m.castShadow = true;
    inner.add(bar, guard); return inner;
  }
  if (id === 'tesla') return makeTesla();
  const g = await loadGLTF(`weapons/${id}.glb`);
  const inner = g.scene.clone(true);
  inner.traverse(m => { const mm = m as THREE.Mesh; if (mm.isMesh) { mm.castShadow = true; mm.material = (mm.material as THREE.Material).clone(); } });
  return inner;
}
/** Разрядник «Гроза»: приклад и коробка довоенной винтовки (та же CC0-модель), вместо ствола — катушки, стеклянная ячейка и рога разрядника */
async function makeTesla(): Promise<THREE.Object3D> {
  const g = await makeWeapon('rifle'), add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0, r: [number, number, number] = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(...r); o.castShadow = true; g.add(o); }, H = Math.PI / 2;
  const cu = new THREE.MeshStandardMaterial({ color: PAL.rust, metalness: 0.75, roughness: 0.38 }), st = new THREE.MeshStandardMaterial({ color: PAL.steel, metalness: 0.7, roughness: 0.42 }), cell = new THREE.MeshStandardMaterial({ color: PAL.neonTeal, emissive: PAL.neonTeal, emissiveIntensity: 1.6, roughness: 0.3 }), cer = new THREE.MeshStandardMaterial({ color: PAL.cream, roughness: 0.5 });
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 20), cer, 0.4, 0.065, 0, [0, 0, H]); for (let i = 0; i < 7; i++) add(new THREE.TorusGeometry(0.041, 0.0085, 8, 24), cu, 0.28 + i * 0.04, 0.065, 0, [0, H, 0]);
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.006, 0.009, 0.14, 10), st, 0.62, 0.065 + s * 0.03, 0, [0, 0, H + s * 0.16]); add(new THREE.SphereGeometry(0.012, 12, 8), st, 0.69, 0.065 + s * 0.019); } add(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 20), st, 0.56, 0.065, 0, [0, 0, H]);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 18), cell, 0.14, 0.125, 0, [0, 0, H]); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.027, 0.027, 0.018, 18), st, 0.14 + s * 0.07, 0.125, 0, [0, 0, H]);
  return g;
}
/** Сдвиг модели, чтобы рукоять легла в ладонь */
const GRIP: Record<string, [number, number, number]> = { pistol10: [-0.01, 0.0, 0], baton: [0, -0.06, 0] };
/** Ствол в правой руке персонажа (поза из анимаций пистолета) */
async function attachWeapon(root: THREE.Object3D, id: string) {
  const gun = new THREE.Group(), inner = await makeWeapon(id); gun.add(inner);
  // кисть: +y — к пальцам, +z — вверх; ствол модели — по +x, значит, вдоль пальцев (и чуть вниз: в стойке кисть задрана)
  { inner.position.set(...(GRIP[id] ?? [0, 0, 0]) as [number, number, number]); gun.position.set(-0.028, 0.075, 0.035); gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), id === 'baton' ? 0.15 : -0.13)); }
  gun.userData.id = id;
  return gun;
}

export async function createCharacter(o: CharOpts) {
  o = { bracelet: true, anim: 'idle', ...o };
  if (o.mask) o = { ...o, hair: '', beard: false };   // маска — шлемом на всю голову: волосы и борода под ней
  const B = await loadCharacterBase();
  const root = SkeletonUtils.clone(B[o.sex].scene) as THREE.Object3D;
  root.name = 'character';
  let body!: THREE.SkinnedMesh; const faceU = faceUniforms(o.sex), eyes: THREE.Mesh[] = [];
  root.traverse(obj => {
    const m = obj as THREE.Mesh; if (!m.isMesh) return;
    const mat = (m.material as THREE.MeshStandardMaterial).clone();   // свои материалы у каждого персонажа (вид от 1-го лица меняет их)
    m.material = mat;
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    if (/Superhero/i.test(mat.name)) { m.material = makeBodyMaterial(mat, o, faceU); body = m as THREE.SkinnedMesh; }
    else if (/Hair/i.test(mat.name)) { m.material = mat.clone(); (m.material as THREE.MeshStandardMaterial).color.set(o.ghoul ? '#3a3a30' : o.hairColor); browMaterial(m.material as THREE.MeshStandardMaterial, faceU); if (o.android) m.visible = false; }
    else if (/Eye/i.test(mat.name) && o.android) { const e = mat.clone(); e.emissive = new THREE.Color('#58e1ff'); e.emissiveIntensity = 2.5; m.material = e; }
    else if (/Eye/i.test(mat.name) && !o.ghoul) eyes.push(m);
  });
  for (const e of eyes) eyeMaterial(e.material as THREE.MeshStandardMaterial, faceU, (body.material as THREE.Material).userData.u.uSkin);
  const face = createFace(faceU, o.mood); if (!o.ghoul && !o.android) setShape(faceU, o.face, o.mark);
  // ворот, карманы, ремень, наколенники — накладной геометрией поверх тела
  let shell: THREE.SkinnedMesh | null = null;
  if (!o.ghoul && o.outfit !== 'city' && !o.android) {   // костюм — без наколенников и подсумков
    shell = new THREE.SkinnedMesh(suitShell(o.sex, body, NORM[o.sex]), shellMaterial((body.material as THREE.Material).userData.u, NOISE));
    shell.castShadow = shell.receiveShadow = true; shell.frustumCulled = false; body.parent!.add(shell); shell.bind(body.skeleton, body.bindMatrix);
  }
  const hairs: THREE.SkinnedMesh[] = [];
  if (o.hair && !o.ghoul && !o.android) hairs.push(...attachSkinned(await loadGLTF(`chars/${o.hair}.glb`), root, o.hairColor));
  if (o.beard && o.sex === 'm') {
    const list = attachSkinned(await loadGLTF('chars/Hair_Beard.glb'), root, o.hairColor), hi = body.skeleton.bones.findIndex(b => b.name === 'Head');
    for (const h of list) { const j = h.skeleton.bones.findIndex(b => b.name === 'Head'); if (hi < 0 || j < 0) continue; const D = body.skeleton.boneInverses[hi].clone().invert().multiply(h.skeleton.boneInverses[j]); beardMaterial(h.material as THREE.MeshStandardMaterial, faceU, new THREE.Vector3(D.elements[0], D.elements[5], D.elements[10]), new THREE.Vector3().setFromMatrixPosition(D)); }
    hairs.push(...list);
  }

  // телосложение: ширина плеч/грудной клетки; рост — общий масштаб
  const scaleBone = (n: string, x: number, y = 1, z = x) => { const b = root.getObjectByName(n); if (b) b.scale.set(x, y, z); };
  const applyBuild = (bd: number) => {
    const kx = 0.86 + bd * 0.13, kz = 0.92 + bd * 0.09;   // модель набора — «супергерой»: грудь и руки сужены до человеческих
    scaleBone('spine_03', kx, 1, kz); scaleBone('neck_01', 1 / kx, 1, 1 / kz);
    for (const n of ['upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r']) scaleBone(n, (/^upper/.test(n) ? 0.86 : 0.91) + bd * 0.1, 1, (/^upper/.test(n) ? 0.86 : 0.91) + bd * 0.1);
  };
  applyBuild(o.build); root.scale.setScalar(o.height);
  // шея: у модели она длинная и выдвинута вперёд — голова садится ниже и назад, сама голова чуть крупнее
  { const n = root.getObjectByName('neck_01'), h = root.getObjectByName('Head'); if (n && h && !o.ghoul) { const k = o.sex === 'f' ? 0.74 : 0.64; h.position.multiplyScalar(k); h.scale.setScalar(1.05); } }

  // ботинки: геометрия по вершинам стопы в позе привязки, скиннится на тот же скелет (идёт за стопой и носком)
  {
    const P = body.geometry.attributes.position, bones = body.skeleton.bones;
    const bi = (n: string) => bones.findIndex(b => b.name === n);
    const bootMat = new THREE.MeshStandardMaterial({ color: o.ghoul ? '#1c1712' : '#2c1e14', roughness: 0.62, metalness: 0.05 });
    for (const side of ['l', 'r']) {
      const sgn = side === 'l' ? 1 : -1, b = new THREE.Box3();
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), x = P.getX(i); if (y < 0.1 && x * sgn > 0) b.expandByPoint(new THREE.Vector3(x, y, P.getZ(i))); }
      if (b.isEmpty()) continue;
      const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      const g = new THREE.SphereGeometry(1, 28, 16), gp = g.attributes.position;
      const fi = bi('foot_' + side), ti = bi('ball_' + side);
      const idx: number[] = [], wts: number[] = [];
      for (let i = 0; i < gp.count; i++) {
        const x = gp.getX(i) * sz.x * 0.5 + c.x, y = Math.max(gp.getY(i) * 0.08 + 0.028, 0.004), z = gp.getZ(i) * sz.z * 0.515 + c.z + 0.004;
        gp.setXYZ(i, x, y, z);
        const front = THREE.MathUtils.smoothstep(z, c.z + sz.z * 0.05, c.z + sz.z * 0.3);
        idx.push(fi, ti < 0 ? fi : ti, 0, 0); wts.push(1 - front, front, 0, 0);
      }
      g.computeVertexNormals();
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
      const m = new THREE.SkinnedMesh(g, bootMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      body.parent!.add(m); m.bind(body.skeleton, body.bindMatrix);
    }
  }

  // браслет «Пульс-3» на левом предплечье (кость направлена вдоль своей оси Y)
  if (o.bracelet && !o.ghoul) {
    const arm = root.getObjectByName('lowerarm_l')!, g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: '#4b4d45', metalness: 0.8, roughness: 0.38 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.078), metal); box.castShadow = true; g.add(box);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.07), new THREE.MeshStandardMaterial({ map: pulseTex, emissiveMap: pulseTex, emissive: '#ffffff', emissiveIntensity: 1.3, roughness: 0.3 })); g.name = 'bracelet';
    screen.position.set(0, 0, 0.041); g.add(screen);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 12), metal); knob.rotation.z = Math.PI / 2; knob.position.set(0.045, 0.03, 0); g.add(knob);
    g.position.set(0, 0.17, 0); arm.add(g);
  }

  // оружие в правой руке: «Пистолет охраны 10мм» (Poly Haven service_pistol, собран из частей модели)
  // противогаз (Poly Haven Old Gas Mask) — рейдерам: шланг с фильтром у модели свисает на метр, оставляем только маску на лице
  if (o.mask) {
    const g = await loadGLTF('props/old_gas_mask.glb');
    const src = g.scene.getObjectByProperty('isMesh', true) as THREE.Mesh | undefined;
    const head = root.getObjectByName('Head');
    if (src && head) {
      // файл сжат: координаты — целые числа, настоящий размер задаёт матрица узла. Сначала разворачиваем, потом режем
      const geo = new THREE.BufferGeometry(), flat = src.geometry.index ? src.geometry.toNonIndexed() : src.geometry;
      for (const [name, a] of Object.entries(flat.attributes)) { const arr = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) arr[i * a.itemSize + j] = a.getComponent(i, j); geo.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize)); }
      src.updateWorldMatrix(true, false); geo.applyMatrix4(src.matrixWorld);
      const P = geo.attributes.position, keep: number[] = [];
      for (let i = 0; i < P.count; i += 3) if (P.getY(i) > -0.13 && P.getY(i + 1) > -0.13 && P.getY(i + 2) > -0.13) keep.push(i, i + 1, i + 2);
      const out = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(geo.attributes)) { const n = a.itemSize, arr = new Float32Array(keep.length * n); keep.forEach((v, k) => { for (let j = 0; j < n; j++) arr[k * n + j] = a.array[v * n + j]; }); out.setAttribute(name, new THREE.BufferAttribute(arr, n)); }
      const mask = new THREE.Mesh(out, (src.material as THREE.Material).clone()); mask.castShadow = true;
      // по лицу в позе привязки: центр маски — между глазами и ртом, чуть шире головы
      root.updateMatrixWorld(true); const hp = root.worldToLocal(head.getWorldPosition(new THREE.Vector3()));   // в осях персонажа: рост уже в масштабе root, второй раз не умножать
      mask.position.set(hp.x, hp.y + (o.sex === 'f' ? 0.1 : 0.095), hp.z + 0.021); mask.scale.set(1.12, 1.13, 1.16);
      root.add(mask); head.attach(mask);
    }
  }
  if (!o.fpOnly) addBlob(root, root.getObjectByName('pelvis') ?? undefined);   // мягкое пятно под ногами (char/blob.ts)
  const handR = root.getObjectByName('hand_r');
  if (o.weapon) { const gun = await attachWeapon(root, o.weapon === true ? 'pistol10' : o.weapon); handR?.add(gun); root.userData.gun = gun; }
  const lod = o.fpOnly ? null : bodyLods(root);   // до силовой брони: у неё свои сетки
  let weaponReq = 0, power: { kind: SuitKind; shell: PowerShell } | null = null;

  const mixer = new THREE.AnimationMixer(root);
  const spine = o.ghoul ? root.getObjectByName('spine_02') : null;
  const clips = B.clips[o.sex];
  const head = root.getObjectByName('Head');
  // пинок: готового клипа в наборе нет — замах и удар правой ногой поверх стойки (доворот костей в осях персонажа)
  const kb = { thighR: root.getObjectByName('thigh_r'), calfR: root.getObjectByName('calf_r'), footR: root.getObjectByName('foot_r'), spine: root.getObjectByName('spine_01'), armL: root.getObjectByName('upperarm_l'), armR: root.getObjectByName('upperarm_r') };
  let kickT = -1;
  // слои поверх ходьбы: удар, стойка, прицел, вздрагивание, приземление. Ноги остаются от ходьбы, если персонаж движется
  const pelvis = root.getObjectByName('pelvis')!, spine1 = root.getObjectByName('spine_01')!;
  const posed: [THREE.Object3D, THREE.Quaternion][] = []; root.traverse(b => { if ((b as THREE.Bone).isBone) posed.push([b, b.quaternion.clone()]); });
  const pelvisPos = pelvis.position.clone();
  const LEGS = /^(thigh|calf|foot|ball)/;
  const layer = (name: string, p: Partial<Layer> = {}): Layer | null => {
    const clip = clips[name]; if (!clip) return null;
    const tracks = clip.tracks.map(t => { const [bn, prop] = t.name.split('.'), bone = root.getObjectByName(bn)!; return { bone, pos: prop === 'position', it: (t as any).createInterpolant(undefined) as THREE.Interpolant, upper: bone !== pelvis && !LEGS.test(bn) }; }).filter(t => t.bone && t.bone.name !== 'root');
    return { tracks, t: 0, to: clip.duration, speed: 1, after: 1, hit: 0, w: 0, max: 1, fadeIn: 0.07, fadeOut: 0.2, hold: 0, legs: 1, ...p };
  };
  let rag: Ragdoll | null = null;
  let strike: Layer | null = null, react: Layer | null = null, stance: Layer | null = null, stanceName = '', legsFree = 0, moving = false;
  const lq = new THREE.Quaternion(), lv = new THREE.Vector3(), pClip = new THREE.Quaternion();
  let odd = false, owed = 0;
  const applyLayer = (L: Layer, legs: number) => {
    const w = L.w * L.max, lw = w * legs; if (w < 0.001) return;
    const t = Math.min(L.t, L.to); let has = false;
    for (const k of L.tracks) if (k.bone === pelvis) { const v = k.it.evaluate(t) as unknown as number[]; if (k.pos) pelvis.position.lerp(lv.fromArray(v), lw); else { pClip.fromArray(v); has = true; pelvis.quaternion.slerp(pClip, lw); } }
    for (const k of L.tracks) {
      if (k.bone === pelvis || k.pos) continue;
      lq.fromArray(k.it.evaluate(t) as unknown as number[]);
      // корпус — относительно мира, а не таза: в беге таз повёрнут иначе, и без поправки удар уходил бы вбок
      if (k.bone === spine1 && has) lq.premultiply(pClip).premultiply(qP.copy(pelvis.quaternion).invert());
      k.bone.quaternion.slerp(lq, k.upper ? w : lw);
    }
  };
  /** Продвинуть слой; вернёт false, когда он отыграл и погас */
  const tick = (L: Layer, dt: number) => {
    L.t += dt * (L.t < L.hit ? L.speed : L.after);
    if (L.t < L.to) L.w = Math.min(1, L.w + dt / L.fadeIn); else if ((L.hold -= dt) < 0) L.w -= dt / L.fadeOut;
    return L.w > 0;
  };
  // вздрагивание от удара: корпус и голову ведёт по направлению удара, гаснет за ~0,35 с
  const flinchAxis = new THREE.Vector3(); let flinchT = -1, flinchK = 1;
  // ноги по ходу движения, корпус — по взгляду (бег боком и спиной с поднятым стволом)
  let legsYaw = 0, legsWant = 0, pitchWant = 0, pitchNow = 0;
  const turn = (b: THREE.Object3D, ax: THREE.Vector3, a: number) => {
    if (Math.abs(a) < 1e-3) return; qW.setFromAxisAngle(ax, a);
    b.parent!.updateWorldMatrix(true, false); b.parent!.getWorldQuaternion(qP); b.quaternion.premultiply(qP.clone().invert().multiply(qW).multiply(qP)); b.updateMatrixWorld(true);
  };
  const UP = new THREE.Vector3(0, 1, 0);
  const qW = new THREE.Quaternion(), qP = new THREE.Quaternion(), qR = new THREE.Quaternion(), axis = new THREE.Vector3();
  /** Повернуть кость на угол a вокруг оси «вправо» персонажа (тангаж), независимо от ориентации самой кости */
  const pitch = (b: THREE.Object3D | undefined, a: number) => {
    if (!b || !a) return;
    root.getWorldQuaternion(qR); turn(b, axis.set(1, 0, 0).applyQuaternion(qR), a);
  };
  // походка: поверх шага — осанка, раскачка таза и плеч, размах рук (у каждого жителя своя)
  const GAIT = { plain: [0, 0, 0, 0, 0], swagger: [-0.12, 0.2, 0.26, 0.3, 0.12], march: [-0.16, -0.04, -0.06, -0.04, -0.14], tired: [0.42, 0.08, -0.06, 0.06, 0.45], bouncy: [-0.05, 0.08, 0.14, 0.12, -0.14] } as const;   // наклон корпуса, крен таза, разворот плеч, руки в стороны, наклон головы
  let gaitOn = 0; const FWD = new THREE.Vector3(), spine2 = root.getObjectByName('spine_02')!;
  const applyGait = (dt: number) => {
    const [lean, roll, twist, arms, nod] = GAIT[o.gait ?? 'plain'], walk = currentName === 'walk' || currentName === 'jog' || currentName === 'sprint', calm = walk || currentName === 'idle' || currentName === 'pistolIdle' || currentName === 'talk';
    gaitOn += ((calm ? walk ? 1 : 0.6 : 0) - gaitOn) * (1 - Math.exp(-dt * 8)); if (gaitOn < 0.01 || (o.gait ?? 'plain') === 'plain') return;
    const ph = current && walk ? current.time / current.getClip().duration * Math.PI * 2 : 0, w = gaitOn, sw = walk ? Math.sin(ph) : 0;
    root.getWorldQuaternion(qR); FWD.set(0, 0, 1).applyQuaternion(qR);
    turn(pelvis, FWD, roll * sw * w); turn(spine1, FWD, -roll * 1.5 * sw * w); turn(spine2, UP, twist * sw * w); pitch(spine2, lean * w);
    turn(kb.armL!, FWD, arms * w); turn(kb.armR!, FWD, -arms * w); if (head) pitch(head, (nod - lean * 0.5) * w);
    if (o.gait === 'bouncy' && walk) pelvis.position.y += Math.abs(Math.sin(ph)) * 0.07 * w;
    if (o.gait === 'tired') pelvis.position.y -= 0.035 * w;
  };
  // взгляд: голова и немного шея поворачиваются к собеседнику или туда, куда смотрит игрок
  let lookAt: THREE.Vector3 | null = null, hy = 0, hp2 = 0; const lv3 = new THREE.Vector3(), neck = root.getObjectByName('neck_01');
  const applyLook = (dt: number) => {
    let wy = 0, wp = 0;
    if (lookAt && head) {
      head.getWorldPosition(lv3); const dx = lookAt.x - lv3.x, dy = lookAt.y - lv3.y, dz = lookAt.z - lv3.z; root.getWorldQuaternion(qR); FWD.set(0, 0, 1).applyQuaternion(qR);
      const a = Math.atan2(dx, dz) - Math.atan2(FWD.x, FWD.z), y = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(y) < 1.9) { wy = THREE.MathUtils.clamp(y, -1.05, 1.05); wp = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.4, 0.4); }
    }
    const k = 1 - Math.exp(-dt * 6); hy += (wy - hy) * k; hp2 += (wp - hp2) * k;
    if (Math.abs(hy) > 0.01 || Math.abs(hp2) > 0.01) { if (neck) { turn(neck, UP, hy * 0.4); pitch(neck, hp2 * 0.4); } if (head) { turn(head, UP, hy * 0.6); pitch(head, hp2 * 0.6); } }
  };
  // длинный ствол держат двумя руками: в прицеле приклад у плеча, без прицела — стволом вниз-влево поперёк груди
  const rig = armRig(root), HANDS = new Set(['idle', 'pistolIdle', 'aim', 'walk', 'jog', 'sprint', 'crouch', 'crouchWalk']); let longW = 0, aimW = 0; const PISTOL = new Set(['pistol10', 'revolver44']);
  const gl = new THREE.Vector3(), gr = new THREE.Vector3(), gq = new THREE.Quaternion(), ge = new THREE.Euler(), g1 = new THREE.Vector3(1, 1, 1), gm = new THREE.Matrix4(), barrel = new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2);
  let twoW = 0, lowW = 0;
  // отдача от 3-го лица: недодемпфированная пружина (ствол отбрасывает назад и вверх, он возвращается с лёгким перелётом)
  let recX = 0, recV = 0, slideT = 0;
  const stepRecoil = (dt: number) => {
    if (slideT > 0) {
      slideT = Math.max(0, slideT - dt * 15);
      const slide = (root.userData.gun as THREE.Object3D | undefined)?.getObjectByName('service_pistol_slide_a');
      if (slide) { if (slide.userData.baseX === undefined) slide.userData.baseX = slide.position.x; slide.position.x = slide.userData.baseX - slideT * 0.032; }
    }
    if (recX === 0 && recV === 0) return; const K = 360, C = 2 * Math.sqrt(K) * 0.52, h = Math.min(dt, 1 / 30);
    recV += (-K * recX - C * recV) * h; recX = THREE.MathUtils.clamp(recX + recV * h, -0.6, 1.8);
    if (Math.abs(recX) < 1e-3 && Math.abs(recV) < 1e-2) recX = recV = 0;
  };
  /** Пистолет в прицеле: обе руки вытянуты перед лицом, левая обхватывает правую — стоя, на ходу, присев и в прыжке одинаково */
  const pistolAim = (gun: THREE.Object3D, dt: number, up: boolean, down: boolean) => {
    lowW = THREE.MathUtils.damp(lowW, down ? 1 : 0, 12, dt);
    twoW = THREE.MathUtils.clamp(twoW + (up ? dt : -dt) / 0.16, 0, 1); if (twoW <= 0) return; root.updateMatrixWorld(true); root.getWorldQuaternion(qR);
    rig.L.up.getWorldPosition(gl); rig.R.up.getWorldPosition(gr); gl.lerp(gr, 0.5); const c = Math.cos(pitchNow), n = Math.sin(pitchNow);
    gr.set(-0.035, 0.07 * c + 0.44 * n - 0.26 * lowW + recX * 0.025, 0.44 * c - 0.07 * n - 0.1 * lowW - recX * 0.075).multiplyScalar(root.scale.x).applyQuaternion(qR).add(gl);
    gq.copy(qR).multiply(barrel).multiply(new THREE.Quaternion().setFromEuler(ge.set(0, 0, pitchNow - 0.5 * lowW + recX * 0.4, 'YZX'))); rig.hold(gun, gm.compose(gr, gq, g1), CUP, ease(0, 1, twoW));
  };
  /** Руки на бегу: вместо клипа набора, где они болтаются, — согнутые в локтях, навстречу ногам */
  let runW = 0; const kl = new THREE.Vector3(), kr = new THREE.Vector3();
  const applyRun = (dt: number) => {
    const run = currentName === 'sprint' ? 1 : currentName === 'jog' ? 0.7 : 0, gun = root.userData.gun as THREE.Object3D | undefined, on = run > 0 && !strike && !stanceName && !air && !(gun && FOREND[gun.userData.id]);
    runW = THREE.MathUtils.clamp(runW + (on ? dt : -dt) / 0.18, 0, 1); if (runW <= 0 || o.fpOnly || o.ghoul) return; root.updateMatrixWorld(true);
    legL.ca!.getWorldPosition(kl); kb.calfR!.getWorldPosition(kr); root.getWorldQuaternion(qR); FWD.set(0, 0, 1).applyQuaternion(qR); const sw = kl.sub(kr).dot(FWD) / (0.42 * root.scale.x);
    rig.run(sw, ease(0, 1, runW), run || 0.7, !!gun && gun.visible);
  };
  const applyLong = (dt: number) => {
    const gun = root.userData.gun as THREE.Object3D | undefined, fore = gun && FOREND[gun.userData.id]; if (o.fpOnly) return;
    const on = !!fore && HANDS.has(currentName) && !strike, up = currentName === 'aim' || stanceName === 'aim' || stanceName === ANIM.aim; longW = THREE.MathUtils.clamp(longW + (on ? dt : -dt) / 0.16, 0, 1); aimW = THREE.MathUtils.damp(aimW, up ? 1 : 0, 14, dt);
    // без прицела клип набора держит пистолет на вытянутой руке вбок — на кадрах стенда это читалось как стрельба мимо;
    // вместо него «низкая готовность»: обе руки на рукояти, ствол вперёд и вниз, к прицелу поднимается одним движением
    const ready = currentName === 'pistolIdle' || stanceName === 'pistolIdle' || stanceName === ANIM.pistolIdle;
    if (gun && !fore && PISTOL.has(gun.userData.id)) { pistolAim(gun, dt, (up || air || ready) && !strike, (air || ready) && !up); return; }
    if (!fore || longW <= 0) return; root.updateMatrixWorld(true); root.getWorldQuaternion(qR);
    rig.L.up.getWorldPosition(gl); rig.R.up.getWorldPosition(gr); gl.lerp(gr, 0.5); const L = THREE.MathUtils.lerp, run = currentName === 'sprint' ? 1 : 0;   // от середины плеч, в осях персонажа: +x влево, +z вперёд
    gr.set(L(-0.14, -0.13, aimW), L(-0.27, 0.0, aimW) + recX * 0.015, L(0.2, 0.3, aimW) - recX * 0.06).applyQuaternion(qR).multiplyScalar(root.scale.x).add(gl);
    gq.copy(qR).multiply(barrel).multiply(new THREE.Quaternion().setFromEuler(ge.set(0, L(0.75 + run * 0.15, 0, aimW), L(-0.5 + run * 0.75, pitchNow, aimW) + recX * 0.22, 'YZX')));
    rig.hold(gun!, gm.compose(gr, gq, g1), fore, longW);
  };
  // прыжок и приземление — без клипа набора (там поза «сидя в воздухе»): толчок, ноги чуть поджаты, к земле выпрямляются
  let air = false, airT = 0, airW = 0, landT = 9, landK = 0, upW = 0; const upNow = [0, 0, 0];
  const legL = { th: root.getObjectByName('thigh_l'), ca: root.getObjectByName('calf_l'), fo: root.getObjectByName('foot_l') };
  const kbR = { th: kb.thighR, ca: kb.calfR, fo: kb.footR }; let lead = false, airRun = 0;
  const applyAir = (dt: number) => {
    airW += ((air ? 1 : 0) - airW) * (1 - Math.exp(-dt * (air ? 20 : 14))); if (air) airT += dt; airRun += ((moving ? 1 : 0) - airRun) * (1 - Math.exp(-dt * 10));
    if (airW > 0.01) {
      // толчок (тело вытянуто) → группировка в верхней точке → ноги тянутся к земле; с разбега — широкий шаг, ведущая нога каждый раз другая
      const w = airW, push = 1 - ease(0, 0.12, airT), tuck = ease(0.05, 0.24, airT) * (1 - ease(0.36, 0.6, airT)), fall = ease(0.42, 0.75, airT), r = airRun;
      const [a, b] = lead ? [kbR, legL] : [legL, kbR];
      pitch(a.th, -((0.75 + 0.2 * r) * tuck + (0.16 + 0.28 * r) * (1 - push) + 0.12 * fall) * w); pitch(a.ca, (1.15 * tuck + 0.12 + 0.1 * fall) * w); pitch(a.fo, (0.3 + 0.35 * push - 0.2 * fall) * w);
      pitch(b.th, ((0.52 * r - 0.42 * (1 - r)) * tuck + 0.2 * push + 0.12 * r) * w); pitch(b.ca, ((0.85 + 0.15 * r) * tuck + 0.14 + 0.16 * fall) * w); pitch(b.fo, (0.55 - 0.2 * fall) * w);
      pitch(spine1, (0.2 * tuck - 0.1 * push + 0.07 * r) * w); pitch(spine2, 0.1 * tuck * w); if (head) pitch(head, -0.14 * tuck * w);
      const held = (root.userData.gun as THREE.Object3D | undefined)?.userData.id ?? ''; if (!stance && !strike && !FOREND[held] && !PISTOL.has(held)) {   // руки: взмах вверх на толчке, в стороны для равновесия на спуске
        root.getWorldQuaternion(qR); FWD.set(0, 0, 1).applyQuaternion(qR); const up = (0.75 * push + 0.5 * tuck) * w, out = (0.3 + 0.4 * fall) * w, lr = lead ? 1 : -1;
        turn(kb.armL!, FWD, out); turn(kb.armR!, FWD, -out); pitch(kb.armL, -(up + 0.45 * r * lr * tuck * w)); pitch(kb.armR, -(up * 0.7 - 0.45 * r * lr * tuck * w)); pitch(rig.L.lo, -0.5 * w); pitch(rig.R.lo, -0.3 * w);
      }
    }
    landT += dt; if (landT > 0.45) return; const w = Math.sin(Math.min(1, landT / 0.1) * Math.PI / 2) * (1 - ease(0.1, 0.45, landT)) * landK;
    const bend = 0.75 * w; pelvis.position.y -= 0.13 * w; pelvis.updateMatrixWorld(true);
    for (const [th, ca, fo] of [[legL.th, legL.ca, legL.fo], [kb.thighR, kb.calfR, kb.footR]]) { pitch(th, -bend); pitch(ca, bend * 1.75); pitch(fo, -bend * 0.75); }
    pitch(spine1, 0.22 * w);
  };
  const applyUpright = (dt: number) => {
    const u = UPRIGHT[currentName], k = 1 - Math.exp(-dt * 10); upW += ((u ? 1 : 0) - upW) * k; for (let i = 0; i < 3; i++) upNow[i] += ((u?.[i] ?? 0) - upNow[i]) * k; if (upW < 0.01) return;
    pitch(spine1, upNow[0]); pitch(spine2, upNow[1]); pitch(neck, upNow[2]);
  };
  const ease = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
  const applyKick = (dt: number) => {
    if (kickT < 0) return;
    kickT += dt; const t = kickT / KICK_TIME; if (t >= 1) { kickT = -1; return; }
    const lift = ease(0, 0.28, t) * (1 - ease(0.62, 1, t)), snap = ease(0.24, 0.42, t) * (1 - ease(0.55, 0.85, t));
    pitch(kb.spine, -0.35 * lift); pitch(kb.thighR, -1.15 * lift - 0.35 * snap + 0.35 * lift);
    pitch(kb.calfR, 1.5 * lift * (1 - snap)); pitch(kb.footR, -0.35 * snap);
    pitch(kb.armL, -0.5 * lift); pitch(kb.armR, 0.4 * lift);
  };
  let current: THREE.AnimationAction | null = null, currentName = '', fp = false;
  const u = (body.material as THREE.Material).userData.u;
  const ch = {
    root, mixer, body, hairs, opts: o, head, face, rig,
    /** Номер посчитанного кадра позы: добавки поверх клипа делаются один раз на кадр */ frame: 0,
    /** Наклонить кость вперёд-назад (рад) поверх клипа — до следующего кадра */ bend(name: string, a: number) { pitch(root.getObjectByName(name), a); },
    /** Куда смотрит (точка мира); null — прямо перед собой */
    look(p: THREE.Vector3 | null) { lookAt = p; },
    get anim() { return currentName; },
    play(name: string, { fade = 0.25, speed = 1, once = false, offset = 0, restart = false } = {}) {
      const clip = clips[ANIM[name] || name]; if (!clip) { console.warn('нет анимации', name); return null; }
      const a = mixer.clipAction(clip);
      if (a === current) { a.timeScale = speed; if (restart) { a.reset(); a.play(); } return a; }
      a.reset(); a.timeScale = speed; a.time = offset * clip.duration;
      a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
      if (current) current.crossFadeTo(a, fade, false);
      a.play(); current = a; currentName = name; return a;
    },
    /** Скорость текущего цикла без перезапуска (шаг под скорость движения — ноги не «скользят») */
    speed(s: number) { if (current) current.timeScale = s; },
    /** Обмякнуть: дальше телом управляет физика (ragdoll.ts). Обратно — только новый персонаж */
    ragdoll(i: Impulse) { if (!rag) { rag = createRagdoll(root, i); face.flash('pain', 0.5); setTimeout(() => { face.closed = true; }, 450); } return rag; },
    get rag() { return rag; },
    /** Пинок правой ногой (поверх текущей анимации) */
    kick() { kickT = 0; strike = null; },
    /** Выстрел: отдача в руки и плечи, k — сила (пистолет ≈ 0,8, дробовик ≈ 1,5) */
    recoil(k = 1) { recV += 36 * k; slideT = 1; },
    /** Удар: касание ровно через hitAt секунд; ноги — от ходьбы, если персонаж движется. После удара руки ещё держат стойку */
    strike(k: Strike, hitAt: number) {
      const s = STRIKE[k], L = layer(s.clip, { t: s.from, hit: s.hit, to: s.to, speed: (s.hit - s.from) / hitAt, after: 1.35, fadeIn: Math.min(0.08, hitAt * 0.6), fadeOut: 0.3, hold: k === 'baton' ? 0.15 : 0.9 });
      face.flash('effort', 0.45); if (L) { if (strike) L.w = strike.w * 0.6; strike = L; }
    },
    /** Вздрогнуть от попадания: (dx, dz) — куда летел удар в мире, k — сила */
    flinch(dx: number, dz: number, k = 1) {
      const d = Math.hypot(dx, dz) || 1; flinchAxis.set(dz / d, 0, -dx / d); flinchT = 0; flinchK = k; face.flash('pain', 0.35 + k * 0.2);
      react = layer('Hit_Chest', { speed: 0.75, after: 0.75, fadeIn: 0.045, fadeOut: 0.18, max: Math.min(1, 0.55 + k * 0.35) });
      if (k >= 1) strike = null;   // сильный удар сбивает собственный замах
    },
    /** Приземление: приседает тем глубже, чем выше прыгал */
    land(k = 0.5) { landT = 0; landK = Math.min(1, 0.35 + k); },
    /** В воздухе: поза прыжка поверх текущей */
    air(on: boolean) { if (on && !air) { airT = 0; lead = !lead; } air = on; },
    /** Поза рук поверх ходьбы ('' — отпустить): прицел на бегу */
    stance(name: string) { if (name !== stanceName) { stanceName = name; if (name) stance = layer(ANIM[name] || name, { w: stance?.w ?? 0 }); } },
    /** Ноги: идёт ли персонаж и куда относительно взгляда (рад); p — наклон корпуса за прицелом */
    gait(isMoving: boolean, yaw = 0, p = 0) { moving = isMoving; legsWant = yaw; pitchWant = p; },
    update(dt: number) {
      const b = bodyOf(root); if (b.eye !== undefined) { lod?.(b.eye); power?.shell.lod(b.eye); } if (!rag && (b.unseen || (b.distant && (odd = !odd)))) { owed = Math.min(0.5, owed + dt); return; } dt += owed; owed = 0;   // не виден или далеко
      face.update(dt); if (rag) { rag.update(dt); return; }   // микшер не трогает кость, если клип замер, — поэтому добавки снимаем до него, иначе они копятся и тело заваливается
      for (const [b, q] of posed) b.quaternion.copy(q); pelvis.position.copy(pelvisPos);
      mixer.update(dt); for (const [b, q] of posed) q.copy(b.quaternion); pelvisPos.copy(pelvis.position);
      legsFree = THREE.MathUtils.lerp(legsFree, moving ? 0 : 1, 1 - Math.exp(-dt * 14));
      legsYaw = THREE.MathUtils.lerp(legsYaw, legsWant, 1 - Math.exp(-dt * 12)); pitchNow = THREE.MathUtils.lerp(pitchNow, pitchWant, 1 - Math.exp(-dt * 16));
      if (Math.abs(legsYaw) > 0.01) { turn(pelvis, UP, legsYaw); turn(spine1, UP, -legsYaw); }
      applyUpright(dt); applyGait(dt); applyAir(dt);
      if (stance) { stance.w += (stanceName ? dt : -dt) / 0.14; stance.w = Math.min(1, stance.w); if (stance.w <= 0) stance = null; else applyLayer(stance, 0); }
      if (strike) { if (tick(strike, dt)) applyLayer(strike, legsFree); else strike = null; }
      if (react) { if (tick(react, dt)) applyLayer(react, Math.max(0.35, legsFree)); else react = null; }
      stepRecoil(dt); if (Math.abs(pitchNow) > 0.01 || recX !== 0) pitch(root.getObjectByName('spine_02'), -pitchNow - recX * 0.07);   // отдача качает и плечи
      if (flinchT >= 0) {
        flinchT += dt; const f = Math.min(1, flinchT / 0.05) * Math.exp(-Math.max(0, flinchT - 0.05) * 9) * flinchK;
        if (flinchT > 0.5) flinchT = -1; else { turn(spine1, flinchAxis, 0.3 * f); if (head) turn(head, flinchAxis, 0.35 * f); }
      }
      if (!o.ghoul) { pitch(neck, -0.2); pitch(head, 0.17); applyLook(dt); }   // шея модели выдвинута вперёд — ставим её прямее, взгляд остаётся горизонтальным
      applyRun(dt); applyLong(dt); applyKick(dt); if (spine) spine.rotation.x += 0.35; ch.frame++;
    },   // гули сутулятся
    /** Вид от 1-го лица: своё тело не рисуется, но отбрасывает тень (в кадре — отдельные руки с оружием, см. Viewmodel) */
    firstPerson(on: boolean) {
      if (fp === on) return; fp = on;
      root.traverse(m => {
        const mm = m as THREE.Mesh; if (!mm.isMesh) return;
        for (const mat of ([] as THREE.Material[]).concat(mm.material)) { mat.colorWrite = !on; mat.depthWrite = !on; }
      });
      if (root.userData.gun) root.userData.gun.visible = !on;
    },
    /** Сменить ствол в руке ('' — убрать). Загрузка асинхронная: побеждает последний запрос */
    async setWeapon(id: string) {
      const cur = root.userData.gun as THREE.Object3D | undefined;
      if ((cur?.userData.id ?? '') === id) return;
      const req = ++weaponReq;
      const gun = id ? await attachWeapon(root, id) : null;
      if (req !== weaponReq) return;
      cur?.removeFromParent(); root.userData.gun = gun ?? undefined;
      if (gun) { handR?.add(gun); gun.visible = !fp; if (fp) gun.traverse(m => { const mm = m as THREE.Mesh; if (mm.isMesh) { const mat = mm.material as THREE.Material; mat.colorWrite = false; mat.depthWrite = false; } }); }
    },
    /** Надеть или снять силовую броню без пересборки персонажа: рост чуть больше, волосы — под шлем */
    setPower(kind: SuitKind | '', arms = false) {
      if ((power?.kind ?? '') === kind) return; power?.shell.remove(); power = null;
      for (const h of hairs) h.visible = !kind; u.uSuit.value.set(kind ? PAL.navy : o.suit); if (kind) { u.uSuit.value.multiplyScalar(0.25); u.uTrim.value.copy(u.uSuit.value); } else u.uTrim.value.set(o.trim);   // под бронёй — тёмный поддоспешник: яркий комбинезон лез в щели суставов
      if (!arms) root.scale.setScalar((o.height ?? 1) * (kind ? 1.09 : 1));
      if (kind) { const sk = body.skeleton; power = { kind, shell: wearPower(root, kind, n => { const i = sk.bones.findIndex(b => b.name === n); return i < 0 ? null : sk.boneInverses[i]; }, arms) }; if (fp && !arms) { fp = false; this.firstPerson(true); } }
    },
    powerLight(on: boolean, visor?: string) { power?.shell.light(on, visor); },
    setDebug(v: boolean) { u.uDebug.value = v ? 1 : 0; },
    /** Зелёная радиационная кайма (при 600+ рад) */
    setRad(v: number) { u.uRad.value = Math.max(0, Math.min(1, v)); },
    /** Живое изменение без пересборки модели (редактор). Пол, причёска, борода — только через пересоздание. */
    set(p: Partial<Look>) {
      if (p.suit && !power) u.uSuit.value.set(p.suit);
      if (p.trim && !power) u.uTrim.value.set(p.trim);
      if (p.skin) u.uSkin.value.copy(skinTint(p.skin));
      if (p.dirt !== undefined) u.uDirt.value = p.dirt;
      if (p.num !== undefined) { u.uNumTex.value.dispose(); u.uNumTex.value = numberTexture(p.num || ' '); }
      if (p.hairColor) { const hc = p.hairColor; hairs.forEach(h => (h.material as THREE.MeshStandardMaterial).color.set(hc)); root.traverse(m => { const mm = m as THREE.Mesh; if (mm.isMesh && /Hair/i.test((mm.material as THREE.Material).name)) (mm.material as THREE.MeshStandardMaterial).color.set(hc); }); }
      if (p.mood) face.mood = p.mood;
      if ((p.face || p.mark) && !o.ghoul && !o.android) setShape(faceU, p.face ?? o.face, p.mark ?? o.mark);
      if (p.height !== undefined) root.scale.setScalar(p.height * (power ? 1.09 : 1));
      if (p.build !== undefined) applyBuild(p.build);
      Object.assign(o, p);
    },
    dispose() {
      mixer.stopAllAction(); rag?.dispose(); root.removeFromParent();
      root.traverse(m => { const mm = m as THREE.Mesh; if (mm.isMesh && (mm.material as THREE.Material).userData?.u) { (mm.material as THREE.Material).dispose(); u.uNumTex.value.dispose(); } });
    },
  };
  if (o.power) ch.setPower(o.power);
  ch.play(o.anim!, { fade: 0, offset: Math.random() });
  return ch;
}

/** Ключ внешности: при смене этих полей модель пересоздаётся, остальное меняется «вживую» через set() */
export const rebuildKey = (l: Look) => `${l.sex}|${l.hair}|${l.beard}`;
