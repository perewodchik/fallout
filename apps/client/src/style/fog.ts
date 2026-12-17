// Туман той же кривой, что и небо. Небо (Sky.tsx) проходит через тонмаппинг ACES, а стандартный туман three
// подмешивается уже после него, сырым цветом: ночью дали выходили светлее неба (светлые силуэты гор на тёмном),
// днём — серее и тусклее горизонта, а на средней дистанции между ними ложились «затемнения» (#051).
// Здесь цвет тумана прогоняется через тот же тонмаппинг, что и небо, — далёкое растворяется в горизонте без шва.
import * as THREE from 'three';

THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	vec3 fogTone = fogColor;
	#ifdef TONE_MAPPING
		fogTone = linearToOutputTexel( vec4( toneMapping( sRGBTransferEOTF( vec4( fogColor, 1.0 ) ).rgb ), 1.0 ) ).rgb;
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTone, fogFactor );
#endif`;
