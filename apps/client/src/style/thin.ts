// Свет сквозь тонкое (STYLE.md §4): солнце за флагом, навесом или кустом просвечивает ткань и листву, а не оставляет чёрный силуэт.
// Считается от тени самого солнца: за домом ткань не светится. Своя тень ткани не мешает — точку проверяем на полтора метра ближе к солнцу.
import * as THREE from 'three';

/** Добавка к материалу: k — сколько света проходит (ткань 0,5–0,7, лист 0,4); leaf — у листвы нормаль смотрит вверх, поэтому светится по взгляду на солнце */
export function thin<T extends THREE.MeshStandardMaterial>(m: T, k: number, leaf = false): T {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m), id = `|thin${k}${leaf ? 'l' : ''}`;
  m.onBeforeCompile = (sh, r) => {
    before(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
	{ vec3 tL = directionalLights[ 0 ].direction; float tk = pow( saturate( dot( normalize( vViewPosition ), - tL ) ), 3. ) * ${leaf ? '1.' : '.45'}${leaf ? '' : ' + saturate( dot( - normal, tL ) )'};
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
		DirectionalLightShadow tS = directionalLightShadows[ 0 ]; if ( receiveShadow ) tk *= getShadow( directionalShadowMap[ 0 ], tS.shadowMapSize, tS.shadowIntensity, tS.shadowBias - .0094, tS.shadowRadius, vDirectionalShadowCoord[ 0 ] );
	#endif
	reflectedLight.directDiffuse += directionalLights[ 0 ].color * tk * ${k.toFixed(2)} * RECIPROCAL_PI * diffuseColor.rgb * ( diffuseColor.rgb * .5 + .75 ); }
#endif`);
  };
  m.customProgramCacheKey = () => key() + id; return m;
}

/** Слабый светлый контур от неба на персонажах: силуэт отделяется от тёмного фона. Цвет и сила — от полусферы неба, ночью почти не виден */
export const rimLight = (fragment: string) => fragment.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_HEMI_LIGHTS > 0
	reflectedLight.indirectDiffuse += hemisphereLights[ 0 ].skyColor * pow( 1. - saturate( dot( normal, normalize( vViewPosition ) ) ), 3. ) * .12 * ( diffuseColor.rgb + .15 );
#endif`);
