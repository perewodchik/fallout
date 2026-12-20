// Земля плато снаружи стены «Прогресса»: утоптанный песок трущоб, грунтовка улицы Сто первого и подход к Арке — одним материалом.
// Раньше это были два прямоугольника (песок sand_01 и грязь dry_ground_rocks) с прямой кромкой: перед Аркой на кадрах стенда
// лежали ровные жёлтая и красно-бурая полосы. Теперь тип земли выбирается в шейдере по месту: кромка дороги рваная, песок и грунт
// перетекают пятнами, на дороге колеи, по большому шагу — пятна выгоревшего и тёмного. Три выборки текстур, как у двух прямоугольников.
import * as THREE from 'three';
import { PLATEAU, PLATEAU_X0 } from '@db/shared';
import { pbr } from './pbr';

let made: THREE.MeshStandardMaterial | null = null;
export function wasteGround() {
  if (made) return made;
  const sand = pbr('gravelly_sand', 3), dirt = pbr('dry_ground_rocks', 5);
  const R = PLATEAU.road, Wl = PLATEAU.wall, X0 = PLATEAU_X0;
  // копия библиотечного песка (pbr), а не свой материал: карты, повтор и цвет те же; шейдер ниже дописывает грунт и дорогу
  const m = sand.clone(); m.onBeforeCompile = () => {}; Object.assign(m, { roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  const u = {
    uDirt: { value: dirt.map }, uDirtN: { value: dirt.normalMap },
    // улица: z оси, полуширина; подход к Арке: x0, x1, z0, z1 (мировые)
    uRoad: { value: new THREE.Vector2(R.z, R.w / 2) }, uAp: { value: new THREE.Vector4(X0 - 34, X0 + 50, Wl.z1 + 2, R.z - R.w / 2) },
  };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vWg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWg = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = `varying vec3 vWg; uniform sampler2D uDirt, uDirtN; uniform vec2 uRoad; uniform vec4 uAp; float gDirt = 0.;
float wh(vec2 p){ p = fract(p * vec2(.1031, .103)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 P = vWg.xz; float n1 = wn(P * .045), n2 = wn(P * .19 + 7.), n3 = wn(P * .9 + 3.), N = n1 * .55 + n2 * .3 + n3 * .15;
        vec3 sandC = texture2D(map, vMapUv).rgb * vec3(1.22, 1.5, 1.55);
        vec3 dirtC = texture2D(uDirt, mat2(.8, -.6, .6, .8) * P / 5. + .29).rgb * vec3(.7, .74, .76);
        // улица и подход к Арке: рваная кромка, по краю — сползший песок; только наверху плато (внизу, в низине, той же формулой рисовалась бы полоса)
        float top = step(-5., vWg.y), rz = abs(P.y - uRoad.x) - uRoad.y + (N - .5) * 3.2;
        vec2 apC = vec2((uAp.x + uAp.y) * .5, (uAp.z + uAp.w) * .5), apH = vec2((uAp.y - uAp.x) * .5, (uAp.w - uAp.z) * .5);
        vec2 q = abs(P - apC) - apH; float ap = length(max(q, 0.)) + min(max(q.x, q.y), 0.) + (N - .5) * 5.;
        float road = top * max(1. - smoothstep(-1.2, 1.4, rz), (1. - smoothstep(-2., 2.5, ap)) * .85);
        // грунт и пятнами вне дороги: где тропы, где сдуло песок
        float m = clamp(road + smoothstep(.6, .78, N) * .55 * top, 0., 1.);
        vec3 col = mix(sandC, dirtC, m);
        // колеи вдоль улицы и сбитая в пыль середина
        float lane = abs(abs(P.y - uRoad.x) - 1.3 + (n2 - .5) * .6); col *= 1. - .16 * road * (1. - smoothstep(.15, .55, lane)) * step(rz, -1.);
        // большие пятна: выгоревшее и тёмное — песок плато не одного цвета на сотни метров
        col *= mix(vec3(1.06, 1.02, .95), vec3(.84, .8, .76), smoothstep(.35, .7, wn(P * .012 + 5.))) * (.9 + .2 * n3);
        diffuseColor.rgb *= col; gDirt = m;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(uDirtN, mat2(.8, -.6, .6, .8) * vWg.xz / 5. + .29).xyz, gDirt) * 2. - 1.; mapN.xy *= normalScale; normal = normalize(tbn * mapN);`);
  };
  m.customProgramCacheKey = () => 'plateau-waste-ground';
  return made = m;
}
