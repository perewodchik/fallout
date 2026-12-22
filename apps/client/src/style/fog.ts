// Туман той же кривой, что и небо. Небо (Sky.tsx) проходит через тонмаппинг ACES, а стандартный туман three
// подмешивается уже после него, сырым цветом: ночью дали выходили светлее неба (светлые силуэты гор на тёмном),
// днём — серее и тусклее горизонта, а на средней дистанции между ними ложились «затемнения» (#051).
// Здесь цвет тумана прогоняется через тот же тонмаппинг, что и небо, — далёкое растворяется в горизонте без шва.
//
// Двухслойный туман (STYLE.md §4):
// - дистанционный — как был (fogNear…fogFar, цвет горизонта); со стороны солнца к нему добавляется то же зарево,
//   что рисует купол неба у горизонта: иначе на закате дома растворялись в сером, а небо за ними горело;
// - высотный — пыльная дымка, гуще у земли и тает вверх (экспонента). Считается по лучу от камеры до точки:
//   низина под плато тонет в дымке, а шпиль и горы над ней — нет.
// Числа задаёт небо (Sky.tsx) каждый кадр через FOG_SUN / FOG_GLOW / FOG_H; под землёй плотность 0 — работает только
// обычный туман убежищ. Это простые объекты {x,y,z}: three копирует в материал только свои векторы, а простой объект
// передаёт по ссылке — один объект на все материалы, без обхода сцены. У ShaderMaterial с fog: true этих юниформ нет —
// там они нули, и формула сводится к старой.
import * as THREE from 'three';
import './shadow';

/** куда смотрит солнце (единичный вектор) */
export const FOG_SUN = { x: 0.6, y: 0.6, z: 0.5 };
/** цвет зарева у горизонта со стороны солнца (уже умножен на «день» и «не буря»); 0 — без зарева */
export const FOG_GLOW = { x: 0, y: 0, z: 0 };
/** высотная дымка: x — высота основания (м, мир), y — плотность у основания (1/м), z — на сколько метров вверх плотность падает в e раз */
export const FOG_H = { x: 0, y: 0, z: 14 };

for (const sh of Object.values(THREE.ShaderLib)) {
  const u = sh.uniforms as Record<string, THREE.IUniform>;
  if (!u.fogColor) continue;
  u.fogSun = { value: FOG_SUN }; u.fogGlow = { value: FOG_GLOW }; u.fogH = { value: FOG_H };
}

THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vFogWorld;
#endif`;
// мировая точка из видовой: поворот камеры обратный (транспонированный) плюс позиция камеры — годится и для копий, и для скелетов
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogWorld = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz + cameraPosition;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
	uniform vec3 fogColor;
	uniform vec3 fogSun;
	uniform vec3 fogGlow;
	uniform vec3 fogH;
	varying float vFogDepth;
	varying vec3 vFogWorld;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * dot( vFogWorld - cameraPosition, vFogWorld - cameraPosition ) );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, length( vFogWorld - cameraPosition ) );   // по расстоянию, а не по глубине кадра: иначе дом у края экрана чище, чем в центре, и «меняет цвет» при повороте камеры
	#endif
	vec3 fogRay = vFogWorld - cameraPosition; float fogLen = length( fogRay ); vec3 fogDir = fogRay / max( fogLen, 1e-3 );
	// высотная дымка: средняя плотность экспоненты между высотой глаза и точки, умноженная на длину луча
	if ( fogH.y > 0.0 ) {
		float hc = clamp( ( cameraPosition.y - fogH.x ) / fogH.z, -1.5, 40.0 ), hp = clamp( ( vFogWorld.y - fogH.x ) / fogH.z, -1.5, 40.0 ), dh = hp - hc;
		float fogAvg = abs( dh ) < 1e-3 ? exp( - hc ) : ( exp( - hc ) - exp( - hp ) ) / dh;
		fogFactor = 1.0 - ( 1.0 - fogFactor ) * exp( - fogH.y * fogAvg * fogLen );
	}
	// зарево со стороны солнца — как у купола неба у горизонта (Sky.tsx: pow(s, 6) * 0.2, здесь чуть ярче — дымка гуще неба)
	vec3 fogCol = fogColor + fogGlow * ( pow( max( dot( fogDir, fogSun ), 0.0 ), 6.0 ) * 0.32 );
	vec3 fogTone = fogCol;
	#ifdef TONE_MAPPING
		fogTone = linearToOutputTexel( vec4( toneMapping( sRGBTransferEOTF( vec4( fogCol, 1.0 ) ).rgb ), 1.0 ) ).rgb;
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTone, fogFactor );
#endif`;
