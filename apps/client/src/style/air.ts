// Свет в пыльном воздухе (STYLE.md §4): лучи солнца между домами и мягкий ореол у ламп. Только на «Высокой».
// Солнце: вдоль взгляда идём шагами и у каждого спрашиваем карту теней, освещена ли пыль в этой точке. Дальше края карты теней не считаем —
// там работает обычный туман (style/fog.ts). Лампы: у точечного света сумма вдоль взгляда берётся формулой, шаги не нужны;
// обе суммы кончаются на первой стене, поэтому свет не просвечивает через предметы.
// Шагов хватает без экранного шума: крапинки, привязанные к экрану, читались бы рябью при каждом повороте камеры.
import * as THREE from 'three';
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { FOG_H } from './fog';

/** Как далеко видны лучи: чуть меньше половины карты теней (±46 м) */
export const AIR_FAR = 44;
const LAMPS = 16, STEPS = 44;

const MARCH = /* glsl */`
precision highp float; precision highp sampler2DShadow;
in vec2 vUv; out vec4 outColor;
uniform sampler2D tDepth; uniform sampler2DShadow tSun; uniform mat4 invPV, sunM; uniform vec3 eye, sunDir, sunCol; uniform vec2 haze; uniform float sunOn, lampK;
uniform int lampN; uniform vec4 lampAt[${LAMPS}]; uniform vec3 lampCol[${LAMPS}];
void main() {
  float z = texture(tDepth, vUv).r; vec4 h = invPV * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 ray = h.xyz / h.w - eye; float len = length(ray); vec3 d = ray / len, sum = vec3(0.);
  if (sunOn > 0.) {
    float far = min(len, ${AIR_FAR}.), dt = ${AIR_FAR}. / ${STEPS}., lit = 0.;   // шаг постоянный в метрах: край луча не ползёт, когда меняется расстояние до стены
    for (int i = 0; i < ${STEPS}; i++) { float t = (float(i) + .5) * dt; if (t - .5 * dt > far) break; vec3 p = eye + d * t; vec4 s = sunM * vec4(p, 1.); s.xyz /= s.w;
      float on = any(greaterThan(abs(s.xy - .5), vec2(.48))) ? 1. : texture(tSun, vec3(s.xy, s.z - .0006));
      float part = clamp((far - (t - .5 * dt)) / dt, 0., 1.), thick = exp(-max(p.y - haze.x, 0.) / haze.y), fade = 1. - smoothstep(${AIR_FAR}. * .55, ${AIR_FAR}., t); lit += on * part * thick * fade * dt; }
    float c = dot(d, sunDir), g = .62, ph = .07 + (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .16; sum += sunCol * lit * ph;   // против солнца пыль горит, со спины едва видна
  }
  for (int i = 0; i < lampN; i++) { vec3 q = eye - lampAt[i].xyz; float b = dot(d, q), r = sqrt(max(dot(q, q) - b * b, .12)), far = min(len, 60.); float k = (atan((b + far) / r) - atan(b / r)) / r, cut = smoothstep(lampAt[i].w, lampAt[i].w * .3, r); sum += lampCol[i] * k * cut * lampK; }
  outColor = vec4(min(sum, vec3(4.)), 1.);
}`;
/** Полуразмерный кадр растягивается с оглядкой на глубину: у края дома берём соседа с той же стороны, и светлая пыль не лезет на тёмную стену */
const MIX = /* glsl */`
uniform sampler2D tAir; uniform vec2 airPx; uniform sampler2D tFull;
float eyeZ(float z) { return perspectiveDepthToViewZ(z, cameraNear, cameraFar); }
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float z0 = eyeZ(depth), W = 0.; vec3 sum = vec3(0.); vec2 g = uv / airPx - .5, b = floor(g), f = g - b;
  for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) { vec2 o = vec2(float(i), float(j)), a = max(1. - abs(o - f) / 2., 0.), p = (b + o + .5) * airPx; float w = a.x * a.y / (1. + abs(eyeZ(texture2D(tFull, p).r) - z0) * 6. / (1. + abs(z0) * .1)) + 1e-5; sum += texture2D(tAir, p).rgb * w; W += w; }
  outputColor = vec4(inputColor.rgb + sum / W, inputColor.a);
}`;

export interface AirLight { sun: THREE.DirectionalLight | null; /** цвет солнца, уже с силой; чёрный — солнца нет */ color: THREE.Color; lamps: Iterable<THREE.PointLight> }
/** Солнце сцены: ставит Game.tsx */
export const SUN: { light: THREE.DirectionalLight | null } = { light: null };
/** Плотность пыли для лучей: дымка неба, но не гуще бури — иначе в бурю кадр белел бы целиком */
export const airDensity = (fog: number, under: boolean) => under ? 0 : Math.min(0.012, 0.0035 + fog * 0.9);

export class AirEffect extends Effect {
  private rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); private quad: THREE.Mesh; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private stage = new THREE.Scene(); private m: THREE.RawShaderMaterial; private at = new THREE.Vector3();
  constructor(private view: () => THREE.Camera, private light: () => AirLight) {
    super('AirEffect', MIX, { blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH, uniforms: new Map<string, THREE.Uniform>([['tAir', new THREE.Uniform(null)], ['tFull', new THREE.Uniform(null)], ['airPx', new THREE.Uniform(new THREE.Vector2(1, 1))]]) });
    this.m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: MARCH,
      uniforms: { tDepth: { value: null }, tSun: { value: null }, invPV: { value: new THREE.Matrix4() }, sunM: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, haze: { value: new THREE.Vector2(0, 14) }, sunOn: { value: 0 }, lampK: { value: 0.0011 }, lampN: { value: 0 }, lampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, lampCol: { value: Array.from({ length: LAMPS }, () => new THREE.Color()) } } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.quad.frustumCulled = false; this.stage.add(this.quad); this.uniforms.get('tAir')!.value = this.rt.texture;
  }
  override setDepthTexture(t: THREE.Texture) { this.m.uniforms.tDepth.value = t; this.uniforms.get('tFull')!.value = t; }
  override setSize(w: number, h: number) { this.rt.setSize(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2))); this.uniforms.get('airPx')!.value.set(1 / this.rt.width, 1 / this.rt.height); }
  override update(gl: THREE.WebGLRenderer) {
    const u = this.m.uniforms, cam = this.view(), { sun, color, lamps } = this.light(), map = sun?.castShadow ? sun.shadow.map?.depthTexture : null;
    u.invPV.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.eye.value.setFromMatrixPosition(cam.matrixWorld); u.haze.value.set(FOG_H.x, FOG_H.z);
    u.sunOn.value = map && sun ? 1 : 0; if (map && sun) { u.tSun.value = map; u.sunM.value.copy(sun.shadow.matrix); u.sunDir.value.subVectors(sun.position, sun.target.position).normalize(); u.sunCol.value.copy(color); }
    let n = 0; for (const l of lamps) { if (n >= LAMPS || !l.visible || l.intensity <= 0.01) continue; l.getWorldPosition(this.at); u.lampAt.value[n].set(this.at.x, this.at.y, this.at.z, Math.min(6, (l.distance || 12) * 0.5)); u.lampCol.value[n].copy(l.color).multiplyScalar(l.intensity); n++; } u.lampN.value = n;
    if (!map) u.tSun.value = blank(); const prev = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate, need = gl.shadowMap.needsUpdate; gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = false; gl.setRenderTarget(this.rt); gl.render(this.stage, this.cam); gl.setRenderTarget(prev); gl.shadowMap.autoUpdate = auto; gl.shadowMap.needsUpdate = need;
  }
  override dispose() { super.dispose(); this.rt.dispose(); this.m.dispose(); this.quad.geometry.dispose(); }
}
let none: THREE.DepthTexture | null = null;
/** Пустая карта теней: под землёй солнца нет, а sampler2DShadow без текстуры — ошибка */
const blank = () => { if (!none) { none = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); none.compareFunction = THREE.LessEqualCompare; } return none; };
