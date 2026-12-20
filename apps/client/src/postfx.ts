// Постобработка кадра (STYLE.md §4): затенение в углах и щелях (N8AO), свечение только у ярких огней (bloom по HDR до тонмаппинга),
// тонмаппинг ACES один раз на весь кадр, цветокоррекция пустоши (style/grade.ts), виньетка, сглаживание SMAA, зерно 3 %.
//
// Как это встроено:
// - Кадр рисует Warmup (lights.tsx) через drawFrame. Сцена рисуется в буфер с половинной точностью (HDR), без тонмаппинга:
//   three сам выключает тонмаппинг и перевод в sRGB, когда рисует не в экран. Небо (Sky.tsx) и туман (style/fog.ts) в буфере
//   тоже идут без тонмаппинга, поэтому далёкое по-прежнему растворяется в горизонте без шва — их тонмапит общий проход.
// - Шейдеры собираются под буфер, а не под экран (другие тонмаппинг и цветовое пространство), поэтому прогрев (Warmup) зовёт
//   compileAsync внутри withPostTarget, а снимки (фото для Клода, отчёт о баге, отладка) рисуют тоже через drawFrame — иначе
//   первый снимок пересобрал бы все шейдеры под экран и заморозил игру на секунды.
// - ?q=low (и db.quality = low) — без постобработки, как раньше. ?fx=off (или localStorage db.fx = off) — выключить для сравнения.
// - window.__postfx — true, пока композер включён: стенд по ней ловит последний проход в экран, а не проход сцены.
import * as THREE from 'three';
import { BlendFunction, BloomEffect, EdgeDetectionMode, Effect, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { net } from './net';
import { outdoors } from './lights';
import { SKY } from './Sky';
import { gradeNow } from './style/grade';
import { Q, QUALITY } from './quality';

const q = new URLSearchParams(location.search), w = window as any;
const LOWQ = QUALITY === 'low';
// По умолчанию — по пресету качества (quality.ts): на «Обычной» выключено (на M2 FPS падал вдвое), на «Высокой» включено.
// ?fx=on|off или db.fx перекрывают пресет — для сравнения
const FXQ = q.get('fx') ?? localStorage.getItem('db.fx'), ON = FXQ ? ['on', '1', 'yes'].includes(FXQ) : Q.postfx;
/** Постобработка включена (холст тогда без своего сглаживания: его делает SMAA) */
export const POSTFX = !LOWQ && ON;
w.__postfx = false;

const GRADE = /* glsl */`
uniform vec3 hiTint; uniform vec3 loTint; uniform float sat; uniform float contrast; uniform float vignette;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = max(inputColor.rgb, 0.0);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, sat);
  c *= mix(loTint, hiTint, smoothstep(0.02, 0.5, l));          // раздельный тон: тени — loTint, света — hiTint
  vec3 g = pow(c, vec3(1.0 / 2.2)); g = mix(g, g * g * (3.0 - 2.0 * g), contrast); c = pow(max(g, 0.0), vec3(2.2));   // S-кривая в гамме
  vec2 d = (uv - 0.5) * vec2(1.15, 1.0); c *= 1.0 - vignette * smoothstep(0.32, 0.9, length(d));
  outputColor = vec4(c, inputColor.a);
}`;
const GRAIN = /* glsl */`
uniform float amount; uniform float seed;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float n = h21(uv * vec2(1931.7, 1137.3) + seed) - 0.5;
  outputColor = vec4(inputColor.rgb * (1.0 + n * amount * 2.0), inputColor.a);
}`;
class GradeEffect extends Effect {
  constructor() { super('GradeEffect', GRADE, { uniforms: new Map<string, THREE.Uniform>([['hiTint', new THREE.Uniform(new THREE.Color(1, 1, 1))], ['loTint', new THREE.Uniform(new THREE.Color(1, 1, 1))], ['sat', new THREE.Uniform(1)], ['contrast', new THREE.Uniform(0)], ['vignette', new THREE.Uniform(0.25)]]) }); }
}
class GrainEffect extends Effect {
  constructor(amount: number) { super('GrainEffect', GRAIN, { uniforms: new Map<string, THREE.Uniform>([['amount', new THREE.Uniform(amount)], ['seed', new THREE.Uniform(0)]]) }); }
  update() { this.uniforms.get('seed')!.value = Math.random() * 100; }
}

/** Что включено. Пульт отладки (команда fx) меняет это на ходу — так стенд меряет цену каждой части на настоящей видеокарте */
const LIFT = 1.12;
export const fxOpts = { on: POSTFX, ao: true, bloom: true, smaa: true, hdr: true, aoq: (QUALITY === 'high' ? 'Medium' : 'Low') as 'Performance' | 'Low' | 'Medium' };   // «Высокая» — для сильной видеокарты: затенение подробнее
interface Fx { composer: EffectComposer; scene: THREE.Scene; camera: THREE.Camera; ao: N8AOPostPass | null; bloom: BloomEffect; grade: GradeEffect; size: THREE.Vector2 }
let fx: Fx | null = null, failed = !POSTFX;
const sz = new THREE.Vector2();

function make(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Fx {
  const composer = new EffectComposer(gl, { frameBufferType: fxOpts.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, multisampling: 0 });
  gl.getDrawingBufferSize(sz);
  composer.addPass(new RenderPass(scene, camera));
  // затенение: радиус в метрах — щель у стены, угол комнаты, земля под ящиком; полразрешения, дёшево
  let ao: N8AOPostPass | null = null;
  if (fxOpts.ao) {
    ao = new N8AOPostPass(scene, camera, sz.x, sz.y);
    // Главная цена была здесь: N8AO сам ищет прозрачные материалы — обходит всю сцену каждый кадр, а найдя стекло,
    // перерисовывает её ещё дважды (в коридоре убежища 2740 вызовов вместо 466). Прозрачное в затенении нам не нужно — выключаем
    ao.autoDetectTransparency = false;
    ao.configuration.transparencyAware = false;
    Object.assign(ao.configuration, { aoRadius: 2.0, distanceFalloff: 1, intensity: 3.2, halfRes: true, gammaCorrection: false, color: new THREE.Color(0, 0, 0) });
    ao.setQualityMode(fxOpts.aoq);
    composer.addPass(ao);
  }
  // свечение — только то, что ярче освещённой стены: порог обновляется по силе солнца (frame)
  const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 2.2, luminanceSmoothing: 0.25, intensity: 0.22, radius: 0.55, levels: 5 });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  const grade = new GradeEffect();
  composer.addPass(new EffectPass(camera, ...(fxOpts.bloom ? [bloom] : []), tone, grade));
  composer.addPass(new EffectPass(camera, ...(fxOpts.smaa ? [new SMAAEffect({ preset: SMAAPreset.LOW, edgeDetectionMode: EdgeDetectionMode.COLOR })] : []), new GrainEffect(0.03)));
  return { composer, scene, camera, ao, bloom, grade, size: sz.clone() };
}

/** Перед кадром: размер буферов за плотностью пикселей (AutoRes меняет её на ходу) и кривая цвета по месту и часу */
function frame(f: Fx, gl: THREE.WebGLRenderer) {
  gl.getDrawingBufferSize(sz);
  if (!sz.equals(f.size)) { f.size.copy(sz); const css = gl.getSize(new THREE.Vector2()); f.composer.setSize(css.x, css.y, false); }
  const out = outdoors(net.me.x), night = out ? SKY.night : 0, g = gradeNow(out, night), u = f.grade.uniforms;
  u.get('hiTint')!.value.copy(g.hi); u.get('loTint')!.value.copy(g.lo); u.get('sat')!.value = g.sat; u.get('contrast')!.value = g.contrast; u.get('vignette')!.value = g.vignette;
  // днём освещённый песок и бетон дают 1,5–2,5: порог выше них, чтобы светились лампы, неон, огонь и солнце, а не стены
  f.bloom.luminanceMaterial.threshold = out ? 2.8 + 0.8 * SKY.power * (1 - night) : 2.4;   // лампы и огонь светятся, освещённая солнцем стена и белый пластик — нет
}

/** Нарисовать кадр игры: с постобработкой, если она включена и завелась, иначе как раньше */
function ensure(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  if (fx || failed || !fxOpts.on) return;
  try { fx = make(gl, scene, camera); w.__postfx = true; } catch (e) { failed = true; w.__postfx = false; console.error('постобработка не завелась, рисую без неё', e); }
}
export function drawFrame(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, dt = 0) {
  ensure(gl, scene, camera);
  if (!fx) { gl.render(scene, camera); return; }
  const f = fx, other = camera !== f.camera || scene !== f.scene;
  if (other) { f.composer.setMainCamera(camera); f.composer.setMainScene(scene); }
  // затенение, виньетка и тени цветокоррекции делают кадр темнее, чем был без постобработки: возвращаем выдержкой перед ACES
  const ex = gl.toneMappingExposure;
  try { frame(f, gl); gl.toneMappingExposure = ex * LIFT; f.composer.render(dt); gl.toneMappingExposure = ex; } catch (e) {
    gl.toneMappingExposure = ex;
    console.error('постобработка упала, дальше без неё', e); failed = true; fx = null; w.__postfx = false; f.composer.dispose(); gl.setRenderTarget(null); gl.render(scene, camera); return;
  } finally { if (other && fx) { f.composer.setMainCamera(f.camera); f.composer.setMainScene(f.scene); } }
}

/** Собрать шейдеры под буфер постобработки (тот же вариант, что пойдёт в кадр). Без постобработки — как есть */
export function withPostTarget<T>(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, run: () => T): T {
  ensure(gl, scene, camera); if (!fx) return run();
  const prev = gl.getRenderTarget(); gl.setRenderTarget(fx.composer.inputBuffer);
  try { return run(); } finally { gl.setRenderTarget(prev); }
}

/** Команда пульта: fx [on|off|all|bare|-ao|-bloom|-smaa|-hdr|ao=Performance|Low|Medium|+…] — включить, выключить или убрать часть. Композер пересобирается со следующего кадра */
export function fxSet(args: string[]): string {
  for (const a of args) {
    if (a === 'on' || a === 'off') fxOpts.on = a === 'on';
    else if (a === 'all') { fxOpts.on = true; fxOpts.ao = fxOpts.bloom = fxOpts.smaa = fxOpts.hdr = true; fxOpts.aoq = 'Low'; }
    else if (a === 'reset') { fxOpts.on = POSTFX; fxOpts.ao = fxOpts.bloom = fxOpts.smaa = fxOpts.hdr = true; fxOpts.aoq = 'Low'; }   // как при запуске: с ?fx=off — выключено
    else if (a === 'bare') { fxOpts.on = true; fxOpts.ao = fxOpts.bloom = fxOpts.smaa = false; }
    else if (/^[+-](ao|bloom|smaa|hdr)$/.test(a)) fxOpts[a.slice(1) as 'ao' | 'bloom' | 'smaa' | 'hdr'] = a[0] === '+';
    else if (/^ao=(Performance|Low|Medium)$/.test(a)) fxOpts.aoq = a.slice(3) as typeof fxOpts.aoq;
  }
  if (args.length) { if (fx) { fx.composer.dispose(); fx = null; } failed = !fxOpts.on; w.__postfx = false; }
  const g = w.__gl as THREE.WebGLRenderer | undefined, b = g ? g.getDrawingBufferSize(new THREE.Vector2()) : null;
  return `постобработка: ${fxOpts.on ? 'вкл' : 'выкл'}; затенение ${fxOpts.ao ? 'да' : 'нет'}, свечение ${fxOpts.bloom ? 'да' : 'нет'}, SMAA ${fxOpts.smaa ? 'да' : 'нет'}, HDR ${fxOpts.hdr ? 'да' : 'нет'}, качество затенения ${fxOpts.aoq}; плотность ${g?.getPixelRatio().toFixed(2)}, буфер ${b?.x}×${b?.y}`;
}
