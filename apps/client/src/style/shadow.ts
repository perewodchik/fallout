// Мягкие тени без экранного шума. three (r182+) размывает край тени пятью выборками, повёрнутыми шумом от gl_FragCoord: узор привязан
// к пикселям экрана, а не к миру. Стоит камере или герою сдвинуться — крапинки и косые полосы на стенах, земле и комбинезоне переползают,
// и кажется, что «освещение меняется». Здесь — обычный шатёр 5×5 текселей за девять аппаратных выборок: край такой же мягкий,
// но зависит только от точки мира. Заодно тень плавно сходит на нет у края карты (последние 8 %), а не обрывается чертой, которая ездит за игроком.
import * as THREE from 'three';

const from = /vec2 texelSize = vec2\( 1\.0 \) \/ shadowMapSize;[\s\S]*?\) \* 0\.2;/;
const TENT = /* glsl */`
				vec2 smUv = shadowCoord.xy * shadowMapSize, smBase = floor( smUv + 0.5 ), smF = smUv + 0.5 - smBase;
				smBase = ( smBase - 0.5 ) / shadowMapSize;
				vec3 smWx = vec3( 4.0 - 3.0 * smF.x, 7.0, 1.0 + 3.0 * smF.x ), smWy = vec3( 4.0 - 3.0 * smF.y, 7.0, 1.0 + 3.0 * smF.y );
				vec3 smOx = vec3( ( 3.0 - 2.0 * smF.x ) / smWx.x - 2.0, ( 3.0 + smF.x ) / 7.0, smF.x / smWx.z + 2.0 ) / shadowMapSize.x;
				vec3 smOy = vec3( ( 3.0 - 2.0 * smF.y ) / smWy.x - 2.0, ( 3.0 + smF.y ) / 7.0, smF.y / smWy.z + 2.0 ) / shadowMapSize.y;
				shadow = 0.0;
				for ( int smJ = 0; smJ < 3; smJ ++ ) for ( int smI = 0; smI < 3; smI ++ )
					shadow += smWx[ smI ] * smWy[ smJ ] * texture( shadowMap, vec3( smBase + vec2( smOx[ smI ], smOy[ smJ ] ), shadowCoord.z ) );
				shadow /= 144.0;
				vec2 smEdge = abs( shadowCoord.xy - 0.5 );
				shadow = mix( shadow, 1.0, smoothstep( 0.46, 0.5, max( smEdge.x, smEdge.y ) ) );`;
const src = THREE.ShaderChunk.shadowmap_pars_fragment;
if (from.test(src)) THREE.ShaderChunk.shadowmap_pars_fragment = src.replace(from, TENT);
else console.error('тени: шейдер three изменился, мягкие тени снова с экранным шумом — обновите style/shadow.ts');
