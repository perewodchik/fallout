// Лицо: мимика без готовых морфов. Шейдер сдвигает вершины головы по их месту в позе привязки (челюсть, углы рта, брови),
// веки рисуются прямо на глазном яблоке. Моргает и говорит само; настроение — из внешности жителя, вспышки (боль, злость) — из игры.
import * as THREE from 'three';
import { MARKS, type FaceShape, type Mark, type Mood, type Sex } from '@db/shared';

/** Где что на лице (в координатах модели, м): рот, глаза, расстояние от центра до глаза, брови */
const AT: Record<Sex, [number, number, number, number]> = { m: [1.6235, 1.699, 0.0335, 1.711], f: [1.5825, 1.6565, 0.0345, 1.669] };
/** Рот открыт, улыбка (−1…1), брови вверх, нахмуренность; веко */
type Pose = [mouth: number, smile: number, brow: number, anger: number, lid: number];
const MOOD: Record<Mood, Pose> = { calm: [0, 0, 0, 0, 0.16], smile: [0.04, 0.95, 0.25, 0, 0.2], stern: [0, -0.45, -0.25, 1, 0.26], worried: [0.07, -0.55, 0.9, -0.7, 0.04] };
export type Flash = 'pain' | 'effort' | 'joy' | 'anger' | 'fear';
const FLASH: Record<Flash, Pose> = { pain: [0.55, -0.7, -0.2, 1.1, 0.75], effort: [0.22, -0.3, -0.3, 1.2, 0.35], joy: [0.3, 1.25, 0.7, 0, 0.25], anger: [0.3, -0.8, -0.4, 1.4, 0.2], fear: [0.4, -0.5, 1.2, -0.9, 0] };

/** Форма лица. a: ширина челюсти, ширина скул, длина подбородка (м), подбородок вперёд (м). b: нос вперёд (м), ширина носа, кончик вверх (м), полнота губ (м). c: надбровье (м), впалые щёки (м), прищур, толщина бровей */
const SHAPE: Record<FaceShape, { a: number[]; b: number[]; c: number[] }> = {
  base: { a: [0, 0, 0, 0], b: [0, 0, 0, 0], c: [0, 0, 0, 0] },
  sharp: { a: [-0.1, 0.07, 0.004, 0.003], b: [0.002, -0.14, 0, -0.0005], c: [0.0015, 0.005, 0.08, -0.3] },
  round: { a: [0.15, 0.09, -0.005, -0.003], b: [-0.003, 0.16, 0.001, 0.001], c: [-0.001, -0.005, 0, -0.15] },
  narrow: { a: [-0.14, -0.08, 0.008, 0], b: [0.004, -0.22, -0.001, -0.001], c: [0, 0.002, -0.04, -0.4] },
  square: { a: [0.24, 0.03, 0.002, 0.004], b: [0, 0.1, 0, -0.001], c: [0.003, 0.001, 0.1, 0.12] },
  hawk: { a: [-0.04, 0.02, 0.003, -0.002], b: [0.011, -0.06, -0.005, -0.001], c: [0.002, 0.003, 0.05, -0.2] },
  snub: { a: [0.03, 0.04, -0.003, 0], b: [-0.003, 0.08, 0.006, 0.001], c: [-0.001, -0.002, -0.06, -0.45] },
  soft: { a: [-0.06, 0.03, -0.004, -0.002], b: [-0.003, -0.1, 0.002, 0.0025], c: [-0.002, -0.003, -0.05, -0.5] },
  rough: { a: [0.17, 0.06, 0.007, 0.006], b: [0.006, 0.34, -0.002, -0.0015], c: [0.005, 0.004, 0.14, 0.3] },
};
/** Форма считается по месту вершины в позе привязки, нормали — заново по сдвинутым соседям, иначе свет остаётся от старого лица. Глаза не трогаем */
const PARS = /* glsl */`
uniform vec4 uFace; uniform vec4 uFaceAt; uniform vec4 uShA; uniform vec4 uShB; uniform vec4 uShC;
float bell(float v, float s) { return exp(-v * v / (s * s)); }
vec3 faceShape(vec3 p) {
  if (p.z < -0.03 || p.y < uFaceAt.x - 0.07) return p;
  float ax = abs(p.x), sx = sign(p.x), m = p.y - uFaceAt.x, e = p.y - uFaceAt.y, front = smoothstep(-0.01, 0.05, p.z), low = smoothstep(-0.062, -0.034, m);
  float eye = 1.0 - bell(length(vec2(ax - uFaceAt.z, e)), 0.02);
  p.x += p.x * eye * (uShA.x * bell(m + 0.008, 0.026) * low * smoothstep(-0.03, 0.02, p.z) + uShA.y * bell(e + 0.034, 0.018) * smoothstep(0.02, 0.05, ax) * smoothstep(-0.03, 0.01, p.z));
  float chin = smoothstep(0.006, 0.03, -m) * low * smoothstep(0.02, 0.06, p.z) * (1.0 - smoothstep(0.03, 0.055, ax));
  p.y -= uShA.z * chin; p.z += uShA.w * chin;
  float up = smoothstep(0.012, 0.028, m), wide = 1.0 - smoothstep(0.012, 0.024, ax), tip = bell(m - 0.034, 0.016) * wide * smoothstep(0.075, 0.095, p.z), bridge = up * (1.0 - smoothstep(-0.02, 0.0, e)) * wide * smoothstep(0.07, 0.09, p.z);
  p.z += uShB.x * max(tip, bridge * 0.75); p.x += p.x * uShB.y * max(tip, bridge * 0.5); p.y += uShB.z * tip;
  float lip = bell(m, 0.0085) * (1.0 - smoothstep(0.014, 0.027, ax)) * smoothstep(0.06, 0.08, p.z); p.z += uShB.w * lip; p.y += sign(m) * uShB.w * 0.5 * lip * smoothstep(0.001, 0.004, abs(m));
  p.z += uShC.x * bell(p.y - uFaceAt.w - 0.001, 0.009) * front * (1.0 - smoothstep(0.045, 0.065, ax));
  float hol = bell(m - 0.012, 0.018) * bell(ax - 0.042, 0.014) * front; p.x -= sx * uShC.y * hol; p.z -= uShC.y * 0.5 * hol;
  return p;
}
vec3 shapedNormal(vec3 p, vec3 n) {
  if (p.z < -0.03 || p.y < uFaceAt.x - 0.07) return n;
  vec3 a = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))), b = cross(n, a), q = faceShape(p);
  return normalize(cross(faceShape(p + a * 0.0015) - q, faceShape(p + b * 0.0015) - q));
}
vec3 faceMorph(vec3 p) {
  if (p.z < 0.02 || p.y < uFaceAt.x - 0.08) return p;
  float ax = abs(p.x), sx = sign(p.x), dm = p.y - uFaceAt.x;
  float below = step(dm, -0.0002), lip = 1.0 - smoothstep(0.005, 0.024, ax);
  float jaw = mix(lip, 1.0, smoothstep(0.003, 0.022, -dm)) * (1.0 - smoothstep(0.045, 0.075, -dm)) * (1.0 - smoothstep(0.035, 0.062, ax)) * smoothstep(0.02, 0.06, p.z);
  p.y -= below * jaw * uFace.x * 0.0165; p.z -= below * jaw * uFace.x * 0.005;
  p.y += (1.0 - below) * lip * (1.0 - smoothstep(0.0, 0.012, dm)) * uFace.x * 0.0035;
  float c = exp(-(pow(ax - 0.024, 2.0) + dm * dm) / 0.00022) * smoothstep(0.04, 0.06, p.z);
  p.y += c * uFace.y * 0.0062; p.x += sx * c * uFace.y * 0.0036; p.z -= c * max(uFace.y, 0.0) * 0.002;
  float b = exp(-pow(p.y - uFaceAt.w, 2.0) / 0.00014) * (1.0 - smoothstep(0.052, 0.068, ax)), inner = 1.0 - smoothstep(0.012, 0.04, ax);
  p.y += b * (uFace.z * 0.0065 - uFace.w * inner * 0.0058); p.x -= sx * b * inner * max(uFace.w, 0.0) * 0.0022;
  return p;
}
`;
export function faceUniforms(sex: Sex) { return { uFace: { value: new THREE.Vector4(0, 0, 0, 0) }, uFaceAt: { value: new THREE.Vector4(...AT[sex]) }, uLid: { value: 0.16 }, /* у Vector4 без чисел w = 1, а не 0: без нулей у тех, кому форму не выбирают (андроиды, гули), лицо тянет на метр */ uShA: { value: new THREE.Vector4(0, 0, 0, 0) }, uShB: { value: new THREE.Vector4(0, 0, 0, 0) }, uShC: { value: new THREE.Vector4(0, 0, 0, 0) }, uMark: { value: 0 } }; }
/** Выбрать форму и приметы; меняется вживую */
export function setShape(u: FaceUniforms, shape: FaceShape = 'base', mark: Mark = 'none') { const s = SHAPE[shape] ?? SHAPE.base; u.uShA.value.fromArray(s.a); u.uShB.value.fromArray(s.b); u.uShC.value.set(s.c[0], s.c[1], s.c[3], s.c[2]); u.uMark.value = Math.max(0, MARKS.findIndex(m => m[0] === mark)); }
export type FaceUniforms = ReturnType<typeof faceUniforms>;
/** Вершинный шейдер с мимикой (тело и брови) */
export const faceVertex = (src: string) => PARS + src.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = faceShape(faceMorph(transformed));').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = shapedNormal(position, objectNormal);');
/** Полость рта — тёмная, а не телесная (кусок шейдера цвета тела; P — место в позе привязки, vRaw — без нормировки) */
export const MOUTH = /* glsl */`
  { float dm = vRaw.y - uFaceAt.x; float mo = (1.0 - smoothstep(0.009, 0.012, abs(dm))) * (1.0 - smoothstep(0.016, 0.021, abs(vRaw.x))) * (1.0 - smoothstep(0.083, 0.086, vRaw.z + vRaw.x * vRaw.x * 22.0)) * smoothstep(0.045, 0.055, vRaw.z);
    col = mix(col, vec3(0.055, 0.012, 0.012), mo * step(0.02, uFace.x)); }
`;
/** Приметы на коже: веснушки, шрам через бровь и щёку, щетина, морщины. Рисуются по месту в позе привязки, skinCol и n3 — из шейдера тела */
export const MARK = /* glsl */`
  if (uMark > 0.5 && vRaw.z > 0.0) { float mm = vRaw.y - uFaceAt.x, ee = vRaw.y - uFaceAt.y, fx = abs(vRaw.x), k = 0.0;
    if (uMark < 1.5) { vec2 g = vRaw.xy * 330.0, id = floor(g); float r = h3(vec3(id, 1.0)); k = step(0.62, r) * (1.0 - smoothstep(0.16, 0.36, length(fract(g) - 0.5 - 0.22 * (vec2(h3(vec3(id, 2.0)), h3(vec3(id, 3.0))) - 0.5)))) * (1.0 - smoothstep(0.012, 0.021, abs(ee + 0.03))) * (1.0 - smoothstep(0.045, 0.062, fx)); col = mix(col, col * vec3(0.62, 0.42, 0.3), k * 0.75); }
    else if (uMark < 2.5) { float y = ee, x = vRaw.x - uFaceAt.z - 0.004 + y * 0.28 + sin(y * 420.0) * 0.0006, on = step(-0.048, y) * step(y, 0.027); k = on * (1.0 - smoothstep(0.0011, 0.0021, abs(x))); float edge = on * (1.0 - smoothstep(0.002, 0.005, abs(x))); col = mix(col, col * vec3(0.8, 0.5, 0.45), edge * 0.7); col = mix(col, col * 1.1 + vec3(0.14, 0.07, 0.06), k * 0.8); }
    else if (uMark < 3.5) { float a = smoothstep(0.012, -0.004, mm) * smoothstep(-0.075, -0.05, mm); a = max(a, smoothstep(0.034, 0.052, fx) * smoothstep(0.034, 0.006, mm) * smoothstep(-0.075, -0.05, mm)); a = max(a, bell2(mm - 0.013, 0.0055) * (1.0 - smoothstep(0.018, 0.03, fx))); a *= 1.0 - bell2(mm, 0.0065) * (1.0 - smoothstep(0.016, 0.024, fx)); col = mix(col, col * vec3(0.42, 0.4, 0.42), a * (0.45 + 0.4 * n3(vRaw * 900.0))); }
    else { float w = sin(fx * 90.0) * 0.0012; k = max(bell2(ee - 0.034 - w, 0.0011), max(bell2(ee - 0.042 - w, 0.0011), bell2(ee - 0.05 - w, 0.001))) * (1.0 - smoothstep(0.03, 0.045, fx));
      k = max(k, bell2(fx - 0.026 - (0.026 - mm) * 0.35, 0.0014) * smoothstep(-0.004, 0.004, mm) * smoothstep(0.03, 0.02, mm)); k = max(k, bell2(ee + 0.0165 + (fx - 0.034) * (fx - 0.034) * -14.0, 0.0012) * (1.0 - smoothstep(0.014, 0.02, abs(fx - 0.034))));
      for (int i = -1; i < 2; i++) k = max(k, bell2(ee - float(i) * 0.5 * (fx - 0.05), 0.001) * smoothstep(0.052, 0.056, fx) * (1.0 - smoothstep(0.064, 0.07, fx))); col = mix(col, col * vec3(0.62, 0.5, 0.46), k * 0.75); }
  }
`;
/** Борода: вершины сжаты в ±1, поэтому форму считаем в метрах и переводим обратно (k — масштаб, o — сдвиг) */
export function beardMaterial(mat: THREE.MeshStandardMaterial, u: FaceUniforms, k: THREE.Vector3, o: THREE.Vector3) {
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, u, { uQk: { value: k }, uQo: { value: o } }); sh.vertexShader = 'uniform vec3 uQk; uniform vec3 uQo;\n' + PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = (faceShape(faceMorph(position * uQk + uQo)) - uQo) / uQk;'); };
  mat.customProgramCacheKey = () => 'beard'; return mat;
}
export function browMaterial(mat: THREE.MeshStandardMaterial, u: FaceUniforms) {
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = faceVertex(sh.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>\n { float c = uFaceAt.w - 0.004 + 0.1 * (abs(transformed.x) - 0.034); transformed.y = c + (transformed.y - c) * (1.0 + uShC.z); }'); };
  mat.customProgramCacheKey = () => 'brow'; return mat;
}
/** Глаза: веко опускается по яблоку, по кромке — тёмная линия ресниц */
export function eyeMaterial(mat: THREE.MeshStandardMaterial, u: FaceUniforms, skin: { value: THREE.Vector3 }) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uSkin: skin });
    sh.vertexShader = 'varying vec3 vRaw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRaw = position;');
    sh.fragmentShader = 'varying vec3 vRaw; uniform vec4 uFaceAt; uniform float uLid; uniform vec3 uSkin;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float lidY = mix(uFaceAt.y + 0.0135, uFaceAt.y - 0.0085, uLid) - pow(abs(abs(vRaw.x) - uFaceAt.z) / 0.016, 2.0) * 0.004;
  float lidK = smoothstep(lidY - 0.0005, lidY + 0.0005, vRaw.y), lash = lidK * (1.0 - smoothstep(lidY + 0.0008, lidY + 0.0019, vRaw.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.72, 0.46, 0.35) * uSkin, vec3(0.03, 0.02, 0.018), lash), lidK);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.75, lidK);');
  };
  mat.customProgramCacheKey = () => 'eyelid'; return mat;
}

/** Живое лицо: настроение + вспышка + речь + моргание → значения для шейдера */
export function createFace(u: FaceUniforms, mood: Mood = 'calm') {
  const now: Pose = [...MOOD[mood]]; let base = mood, flash: Pose | null = null, flashT = 0, blinkAt = 1 + Math.random() * 4, t = Math.random() * 10, talkTill = 0, amp: (() => number) | null = null, voice = 0, asleep = false;
  return {
    set mood(m: Mood) { base = m; }, get mood() { return base; },
    flash(f: Flash, sec = 0.5) { flash = FLASH[f]; flashT = sec; },
    /** Говорит sec секунд; level — громкость голоса 0…1 прямо сейчас (если есть запись), иначе рот двигается слогами */
    talk(sec: number, level?: () => number) { talkTill = t + sec; amp = level ?? null; },
    hush() { talkTill = 0; },
    get talking() { return t < talkTill; },
    /** Глаза закрыты (без сознания, мёртв) */
    set closed(v: boolean) { asleep = v; },
    update(dt: number) {
      t += dt; flashT -= dt; const want = flash && flashT > 0 ? flash : MOOD[base];
      const k = 1 - Math.exp(-dt * (flashT > 0 ? 22 : 7)); for (let i = 0; i < 5; i++) now[i] += (want[i] - now[i]) * k;
      let v = 0;
      if (t < talkTill) v = amp ? Math.min(1, amp() * 1.4) : Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 10.3 + 1) * 0.4 + 0.15) * (Math.sin(t * 2.3) > -0.75 ? 0.75 : 0);
      voice += (v - voice) * (1 - Math.exp(-dt * 28));
      let lid = now[4]; if (t > blinkAt) { const b = (t - blinkAt) / 0.16; if (b > 1) blinkAt = t + (Math.random() < 0.15 ? 0.12 : 1.8 + Math.random() * 4); else lid = Math.max(lid, Math.sin(b * Math.PI) * 1.05); }
      if (asleep) lid = 1; else lid = Math.max(0, lid + u.uShC.value.w);
      u.uFace.value.set(Math.min(1.1, Math.max(now[0], 0) + voice * 0.85), now[1], now[2] + voice * 0.15, now[3]); u.uLid.value = lid;
    },
  };
}
export type Face = ReturnType<typeof createFace>;
