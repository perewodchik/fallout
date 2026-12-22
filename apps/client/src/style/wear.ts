// Общий слой износа (STYLE.md §3): поверх любой текстуры pbr() — то, что делает время и погода, а не художник.
// Считается в шейдере по мировым координатам, поэтому одинаково работает на коробках Build, meterBox, цилиндрах и копиях:
// - грязь снизу: полоса до ~1 м над землёй с рваным верхним краем — брызги из-под дождя и пыль, прибитая к стене;
// - потёки: вертикальные полосы по стенам; на железе — ржавые, на камне и дереве — тёмные водяные;
// - сколы: мелкие пятна, где краска отлетела до ржавчины (только крашеное железо);
// - выгоревший верх: под открытым небом краска бледнеет, а на гранях, смотрящих вверх, лежит песок.
// Земля под точкой — из сетки высот GROUND (та же, что у сервера) картинкой 2 м: на склоне грязь идёт по земле, а не по y = 0.
// Под землёй (в убежищах) выгорания и песка нет: WEAR_OUT ставит SunFollow (Game.tsx) каждый кадр.
import * as THREE from 'three';
import { GROUND } from '@db/shared';

export type WearKind = 'rust' | 'paint' | 'stone' | 'wood' | 'cloth';
/** Насколько сильна каждая часть износа у вида материала, 0..1 */
const KIND: Record<WearKind, { dirt: number; rust: number; dark: number; chip: number; sun: number; dust: number }> = {
  rust:  { dirt: 0.8, rust: 0.7, dark: 0,    chip: 0,   sun: 0.3, dust: 0.6 },
  paint: { dirt: 1,   rust: 0.45, dark: 0.15, chip: 0.9, sun: 0.8, dust: 0.7 },
  stone: { dirt: 1,   rust: 0,   dark: 0.4,  chip: 0,   sun: 0.4, dust: 0.8 },
  wood:  { dirt: 0.9, rust: 0,   dark: 0.35, chip: 0,   sun: 0.6, dust: 0.6 },
  cloth: { dirt: 0.7, rust: 0,   dark: 0.15, chip: 0,   sun: 1,   dust: 0.5 },
};
/** Вид износа по имени набора текстур; земля, асфальт, щебень и полы убежищ — без износа */
export const WEAR_OF: Record<string, WearKind> = {
  rusty_metal_02: 'rust', rusty_corrugated_iron: 'rust', metal_plate: 'rust', galvanized_sheet: 'rust',
  painted_metal_shutter: 'paint', corrugated_painted: 'paint', paint_chipped_metal: 'paint',
  cracked_concrete_wall: 'stone', concrete_panel: 'stone', large_red_bricks: 'stone', silicate_brick: 'stone', plaster_peeling: 'stone',
  yellow_plaster: 'stone', white_stucco_02: 'stone', sandstone_blocks_08: 'stone', slate_corrugated: 'stone', clay_roof_tiles_02: 'stone', roofing_felt: 'stone',
  weathered_planks: 'wood', wood_painted_peeling: 'wood', plywood: 'wood',
  tarp_canvas: 'cloth',
};

/** 1 — под открытым небом, 0 — под землёй; один объект на все материалы (three берёт юниформу по ссылке) */
export const WEAR_OUT = { value: 1 };
let shared: { uWearNoise: THREE.IUniform; uWearGround: THREE.IUniform; uWearBox: THREE.IUniform; uWearOut: THREE.IUniform } | null = null;
function uniforms() {
  if (shared) return shared;
  // шум: 256×256 случайных байт, сглаживает сама видеокарта (линейная выборка) — дешевле формулы
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const px = new Uint8Array(256 * 256 * 4); for (let i = 0; i < px.length; i++) px[i] = rnd() * 256;
  const noise = new THREE.DataTexture(px, 256, 256); noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true;
  // высоты земли через 2 м (половинные float — их видеокарта сглаживает без расширений)
  const G = GROUND, nx = Math.max(1, Math.ceil(G.nx / 2)), nz = Math.max(1, Math.ceil(G.nz / 2)), h = new Uint16Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = THREE.DataUtils.toHalfFloat(G.nx ? G.h[Math.min(G.nz - 1, j * 2) * G.nx + Math.min(G.nx - 1, i * 2)] : 0);
  const ground = new THREE.DataTexture(h, nx, nz, THREE.RedFormat, THREE.HalfFloatType); ground.magFilter = ground.minFilter = THREE.LinearFilter; ground.needsUpdate = true;
  shared = { uWearNoise: { value: noise }, uWearGround: { value: ground }, uWearBox: { value: new THREE.Vector4(G.x0 - 1, G.z0 - 1, nx * 2, nz * 2) }, uWearOut: WEAR_OUT };
  return shared;
}

const f = (v: number) => v.toFixed(2);
/** Добавляет к материалу слой износа. Цепляется к уже заданному onBeforeCompile (projectMeters, softenMap).
 *  local — для того, что ездит и ходит (роботы, машины): узор в координатах самой модели, иначе он «плывёт» по корпусу;
 *  грязи от земли у таких нет — до земли им дела нет, остальное (потёки, сколы, выгорание) остаётся */
export function wear(m: THREE.Material, kind: WearKind, o: { local?: boolean } = {}) {
  const k = KIND[kind], before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.userData.wear = kind; if (o.local) m.userData.wearLocal = true;
  m.onBeforeCompile = (sh, r) => {
    before(sh, r);
    Object.assign(sh.uniforms, uniforms());
    sh.vertexShader = 'varying vec3 vWearP, vWearN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
	vec4 wearW = vec4( transformed, 1.0 ); vec3 wearN0 = objectNormal;
	#ifdef USE_INSTANCING
		wearW = instanceMatrix * wearW; wearN0 = mat3( instanceMatrix ) * wearN0;
	#endif
	vWearP = ${o.local ? 'wearW.xyz * 2.3' : '( modelMatrix * wearW ).xyz'}; vWearN = ${o.local ? 'wearN0' : 'mat3( modelMatrix ) * wearN0'};`);
    sh.fragmentShader = `varying vec3 vWearP, vWearN; uniform sampler2D uWearNoise, uWearGround; uniform vec4 uWearBox; uniform float uWearOut;
float wearN( vec2 p ) { return texture2D( uWearNoise, ( p + .5 ) / 256. ).r; }
float wearF( vec2 p ) { return wearN( p ) * .55 + wearN( p * 2.07 + 17. ) * .3 + wearN( p * 4.13 + 41. ) * .15; }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
	vec3 wP = vWearP, wNn = normalize( vWearN );
	float wUp = smoothstep( .55, .9, wNn.y ), wSide = 1. - smoothstep( .45, .8, abs( wNn.y ) );
	vec2 wG = ( wP.xz - uWearBox.xy ) / uWearBox.zw;
	float wAbove = ${o.local ? '9.' : 'wP.y - ( wG.x >= 0. && wG.y >= 0. && wG.x <= 1. && wG.y <= 1. ? texture2D( uWearGround, wG ).r : 0. )'};
	// вдоль стены — по главной оси мира. Раньше брали касательную к нормали: на бочке или трубе она поворачивается, а координаты мира — сотни
	// метров, и узор сжимался в частую вертикальную рябь, которая мерцала при каждом движении камеры. 1.02 — чтобы стена под 45° не дрожала между осями
	float wAlong = abs( wNn.x ) > abs( wNn.z ) * 1.02 ? wP.z : wP.x;
	vec2 wFace = wSide > .5 ? vec2( wAlong, wP.y ) : wP.xz;
	diffuseColor.rgb *= .9 + .2 * wearF( wP.xz * .21 + wP.y * .13 );
	float wDirt = ( 1. - smoothstep( 0., .25 + .75 * wearF( vec2( wAlong * 1.3, 3.7 ) ), wAbove ) ) * wSide * ${f(k.dirt)};
	diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( .6, .52, .43 ) + vec3( .018, .013, .008 ), wDirt );
	float wSt = smoothstep( .56, .8, wearF( vec2( wAlong * 2.6, wP.y * .2 ) ) ) * wSide * ( .55 + .45 * wearN( vec2( wAlong * 9., wP.y * .6 ) ) );
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .15, .045, .015 ) * ( .7 + .6 * wearN( wFace * 7. ) ), wSt * ${f(k.rust)} );
	diffuseColor.rgb *= 1. - wSt * ${f(k.dark)};
	// сколы мелкие (2–5 см) и кучками: поодиночке по всей стене они читались камуфляжем
	float wChip = smoothstep( .7, .74, wearN( wFace * 19. ) * .6 + wearN( wFace * 41. + 5. ) * .4 ) * smoothstep( .5, .72, wearF( wFace * .45 + 9. ) ) * ${f(k.chip)};
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .16, .07, .03 ) * ( .8 + .4 * wearN( wFace * 53. ) ), wChip );
	float wLum = dot( diffuseColor.rgb, vec3( .3, .59, .11 ) );
	diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( wLum ), diffuseColor.rgb, .5 ) * 1.12, uWearOut * ${f(k.sun)} * ( .35 + .65 * wUp ) * .6 );
	// пыль на верхе — ровной плёнкой с лёгкой рябью: крупные пятна на крышах сверху читались камуфляжем
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .34, .27, .18 ), uWearOut * ${f(k.dust)} * wUp * ( .75 + .25 * wearF( wP.xz * 3.1 ) ) * .32 );
	// контакт с землёй: у самого низа стены свет снизу и сбоку не доходит — тёмная полоса 0–40 см, вещь стоит, а не висит
	diffuseColor.rgb *= 1. - ${o.local ? '0.' : '.3 * ( 1. - smoothstep( 0., .42, wAbove ) ) * wSide'};
	float wearRough = max( wDirt, max( wSt * ${f(k.rust)}, wChip ) );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, 1., wearRough * .7 );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor *= 1. - wearRough * .8;');
  };
  m.customProgramCacheKey = () => key() + ':wear-' + kind + (o.local ? '-local' : '');
  return m;
}
