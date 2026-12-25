// Вид пустоши: земля с рельефом и дорогами, валуны, трава, сухостой, столбы, мизансцены, пыль.
// Высоты, камни и столкновения — packages/shared/src/terrain.ts; разбор и правила — docs/systems/wasteland.md
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { thin } from './style/thin';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bankY } from './River';
import { PLACES, ASPHALT, DECK, GROUND, HOLES, PATHS, PAVED, POLES, RIVER, ROCKS, SCENES, SURF, TREES, asphaltDist, contentDist, levelAt, noise2, rayTerrain, roughAt, scenePoint, indoors, terrainAt, wildRng, type WildScene } from '@db/shared';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { PAL } from './style/palette';
import { textTexture } from './Level';
import { LOW } from './Game';
import { Inst, type P } from './Surface';
import { HULK, wreckGeo } from './Places';
import { SKY } from './Sky';

const sst = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fbm = (x: number, y: number, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise2(x + i * 17, y - i * 9); x *= 2.03; y *= 2.03; a *= 0.5; } return s; };

// ——— земля ———
const PAD = 24, RIVER_BED = -2.6;
/** Холмы за границей карты: столовые горы слоями, русло реки — каньон */
function outer(x: number, z: number, out: number) {
  const mesa = fbm(x * 0.0065 + 5, z * 0.0065, 4), step = sst(mesa, 0.46, 0.52) * 34 + sst(mesa, 0.56, 0.6) * 30;
  let h = sst(out, 0, 80) * (4 + fbm(x * 0.013, z * 0.013) * 34) + sst(out, 60, 210) * step + (fbm(x * 0.07, z * 0.07) - 0.5) * 5 * sst(out, 10, 60);
  const r = Math.min(z - RIVER.z0, RIVER.z1 - z); if (r > -6) h += (RIVER_BED - h) * sst(r, -6, 2);
  return h;
}
function landAt(x: number, z: number) {
  const cx = Math.max(SURF.x0, Math.min(SURF.x1 - 0.01, x)), cz = Math.max(SURF.z0, Math.min(SURF.z1 - 0.01, z)), out = Math.hypot(x - cx, z - cz);
  return out <= 0.02 ? terrainAt(cx, cz) : terrainAt(cx, cz) * (1 - sst(out, 0, 34)) + outer(x, z, out);
}
/** Карта дорог: R — асфальт, G — колея грунтовки, B — разметка; 3 точки на метр */
const MAP = { x0: SURF.x0 - PAD, z0: RIVER.z1 - 4, w: SURF.x1 - SURF.x0 + PAD * 2, d: SURF.z1 - RIVER.z1 + PAD + 4, k: LOW ? 2 : 3 };
function roadMap() {
  const W = MAP.w * MAP.k, H = MAP.d * MAP.k, rnd = wildRng(5);
  const layer = (f: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true })!; g.scale(MAP.k, MAP.k); g.translate(-MAP.x0, -MAP.z0); g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#fff'; f(g); return g.getImageData(0, 0, W, H).data; };
  const path = (g: CanvasRenderingContext2D, l: readonly (readonly [number, number])[]) => { g.beginPath(); l.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); };
  const blob = (g: CanvasRenderingContext2D, x: number, z: number, r: number) => { g.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, q = r * (0.72 + rnd() * 0.5); g.lineTo(x + Math.cos(a) * q, z + Math.sin(a) * q); } g.fill(); };
  const road = layer(g => {
    for (const a of ASPHALT) { g.lineWidth = a.w; path(g, a.line); g.stroke(); }
    g.globalCompositeOperation = 'destination-out'; for (const [x, z, r] of HOLES) blob(g, x, z, r * 0.95);
    // обкусанные края и выкрошенные куски
    for (const a of ASPHALT) for (let i = 1; i < a.line.length; i++) { const [ax, az] = a.line[i - 1], [bx, bz] = a.line[i], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (let t = 0; t < l; t += 0.8 + rnd() * 2.2) { const s = rnd() < 0.5 ? -1 : 1, o = s * (a.w / 2 - rnd() * rnd() * 1.1 + 0.15); blob(g, ax + (bx - ax) * t / l + nx * o, az + (bz - az) * t / l + nz * o, 0.25 + rnd() * 0.75); } }
  });
  const track = layer(g => { const dirt = PATHS.filter(p => !PAVED.includes(p)); for (const p of dirt) { g.lineWidth = 4.6; g.globalAlpha = 0.45; path(g, p); g.stroke(); } g.globalAlpha = 1; for (const p of dirt) for (const s of [-0.95, 0.95]) { g.save(); g.lineWidth = 0.75; g.globalAlpha = 0.8; g.beginPath(); p.forEach(([x, z], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); const X = x - (b[1] - a[1]) / l * s, Z = z + (b[0] - a[0]) / l * s; i ? g.lineTo(X, Z) : g.moveTo(X, Z); }); g.stroke(); g.restore(); } });
  const paint = layer(g => { g.lineWidth = 0.2; g.setLineDash([3, 5]); path(g, ASPHALT[0].line); g.stroke(); g.setLineDash([]); g.lineWidth = 0.14; for (const s of [-4, 4]) { g.beginPath(); ASPHALT[0].line.forEach(([x, z], i) => i ? g.lineTo(x + s, z) : g.moveTo(x + s, z)); g.stroke(); } });
  const px = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { px[i * 4] = road[i * 4 + 3]; px[i * 4 + 1] = track[i * 4 + 3]; px[i * 4 + 2] = paint[i * 4 + 3]; px[i * 4 + 3] = road[i * 4 + 3]; }
  // A — асфальт, размытый на ~1,5 м: обочина и край. По резкому R край дороги шёл ступенькой в треть метра — ровной кромкой по склону
  blur(px, W, H, 3, Math.round(1.6 * MAP.k), 2);
  const t = new THREE.DataTexture(px, W, H); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** Размыть канал c картинки RGBA бегущей суммой: k проходов окна ±r по строкам и столбцам (≈ гаусс) */
function blur(px: Uint8Array, W: number, H: number, c: number, r: number, k: number) {
  const n = Math.max(W, H), line = new Float32Array(n), d = 2 * r + 1;
  const pass = (count: number, len: number, at: (a: number, i: number) => number) => { for (let a = 0; a < count; a++) {
    for (let i = 0; i < len; i++) line[i] = px[at(a, i) * 4 + c];
    let sum = 0; for (let i = -r; i <= r; i++) sum += line[Math.max(0, Math.min(len - 1, i))];
    for (let i = 0; i < len; i++) { px[at(a, i) * 4 + c] = sum / d; sum += line[Math.min(len - 1, i + r + 1)] - line[Math.max(0, i - r)]; } } };
  for (let q = 0; q < k; q++) { pass(H, W, (y, x) => y * W + x); pass(W, H, (x, y) => y * W + x); }
}
/** Шум картинкой: в шейдере земли его два десятка выборок, считать каждую по формуле — лишние миллисекунды */
function noiseTex() { const r = wildRng(99), px = new Uint8Array(256 * 256 * 4); for (let i = 0; i < px.length; i++) px[i] = r() * 256; const t = new THREE.DataTexture(px, 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }   // мип-уровни: без них мелкий шум вдали рябил при повороте камеры
/** Брусчатка — только где её правда клали: улица и пятачок у колодца Сухого Ключа, круг камней у костра Холмов (собрали со старой
 *  мостовой), улица Горы Мусора. [ax, az, bx, bz, ширина]; отрезок нулевой длины — круг с этим поперечником. Раньше площади Холмов
 *  и Ключа были сплошь в плитке на 17–22 м — двор читался полом. «Прогресс» мостит своя задача */
const COBBLE: [number, number, number, number, number][] = [[392, 548, 375, 550, 4.2], [375, 550, 296, 552, 4.2], [330, 554, 330, 554, 11], [460, 104.4, 460, 104.4, 6.5], [1276, 60, 1382, 60, 5.5]];
/** Утоптанные дворы посёлков: [x, z, радиус]. Там ходят и ездят каждый день — травы и гари нет, грунт сбит в пыль с камешками */
const YARDS: [number, number, number][] = [[446, 96, 27], [488, 95, 26], [330, 554, 34], [352, 550, 22], [1330, 60, 40], [1010, 250, 22], [1060, 46, 14], [1290, 600, 16], [330, 0, 26], [750, -18, 42]];
function groundMaterial() {
  // ВАЖНО (баг #173): суммарно в шейдере земли не более 14 sampler2D (12 здесь + envMap + directionalShadowMap ≤ 16,
  // лимит WebGL2 MAX_TEXTURE_IMAGE_UNITS на ANGLE D3D11 / Metal). При >16 программа не линкуется и земля исчезает!
  const g = pbr('dry_ground_rocks', 1), sand = pbr('gravelly_sand', 1), tar = pbr('asphalt_02', 1), mud = pbr('cracked_mud', 1), cob = pbr('cobblestone_floor_13', 1), trod = pbr('wasteland_loam', 1), rock = pbr('rock_boulder_dry', 1);
  const mat = new THREE.MeshStandardMaterial({ map: g.map, normalMap: g.normalMap, roughness: 1, metalness: 0, envMapIntensity: 0.52 });
  const u = { uSand: { value: sand.map }, uSandN: { value: sand.normalMap }, uTar: { value: tar.map }, uTarN: { value: tar.normalMap }, uRoad: { value: roadMap() }, uNoise: { value: noiseTex() }, uMud: { value: mud.map }, uCob: { value: cob.map },
    uTrod: { value: trod.map }, uRock: { value: rock.map }, uYard: { value: YARDS.map(([x, z, r]) => new THREE.Vector3(x, z, r)) },
    uStreet: { value: COBBLE.map(([ax, az, bx, bz]) => new THREE.Vector4(ax, az, bx, bz)) }, uStreetW: { value: COBBLE.map(c => c[4]) }, uBox: { value: new THREE.Vector4(MAP.x0, MAP.z0, MAP.w, MAP.d) } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute float cav; varying float vCav; varying vec3 vW, vGN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.)).xyz; vGN = normal; vCav = cav;');
    sh.fragmentShader = `varying vec3 vW, vGN; varying float vCav; uniform sampler2D uSand, uSandN, uTar, uTarN, uRoad, uMud, uCob, uTrod, uRock; uniform vec4 uBox; float gRoad = 0., gSand = 0., gWet = 0., gCob = 0., gBump = 0., gBumpK = 0.; vec2 gDx, gDy;
// выборка внутри ветки: производные берём снаружи, иначе на краю пятна мип-уровень скачет
#define TG(t, s) textureGrad(t, vW.xz / (s), gDx / (s), gDy / (s))
uniform vec4 uStreet[${COBBLE.length}]; uniform float uStreetW[${COBBLE.length}]; uniform vec3 uYard[${YARDS.length}];
uniform sampler2D uNoise; float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return texture2D(uNoise, (i + f + .5) / 256.).r; }
// трещины: границы ячеек — плиты с углами, а не петли; возвращает расстояние до ближайшей трещины и ширину пикселя поперёк неё.
// Трещина тоньше пикселя без этой ширины рвалась в пунктир: в один пиксель попадала, в соседний нет, и сглаживание экрана тут не помогает —
// оно видит только края предметов, а не рисунок внутри шейдера
vec2 crack(vec2 p, float k){ vec2 px = gDx * k, py = gDy * k, va = vec2(0.), vb = vec2(0.); p += vec2(gn(p * 1.9), gn(p * 1.9 + 31.)) * .55; vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = textureLod(uNoise, (i + g + .5) / 256., 0.).rg; vec2 v = g + o - f; float d = length(v); if (d < a) { b = a; vb = va; a = d; va = v; } else if (d < b) { b = d; vb = v; } }
  vec2 gr = va / max(a, 1e-4) - vb / max(b, 1e-4); return vec2(b - a, (abs(dot(px, gr)) + abs(dot(py, gr))) * 1.3); }
// линия шириной от hi (начало) до lo (дно), размытая на пиксель px и во столько же раз бледнее
float seam(float d, float hi, float lo, float px){ return (1. - smoothstep(max(lo - px * .5, 0.), hi + px, d)) * min(1., (hi + lo) / (hi + lo + px)); }
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 P = vW.xz; gDx = dFdx(P); gDy = dFdy(P); vec3 wDx = dFdx(vW), wDy = dFdy(vW); float n1 = gn(P * .05), n2 = gn(P * .31), n3 = gn(P * 1.7), nf = gn(P * 6.1);
        // земля без повтора: та же картинка второй раз — повёрнутой на 37° и в другом шаге, доли по шуму
        float camD = distance(vW, cameraPosition);
        vec3 gA = texture2D(map, P / 4.).rgb, gB = texture2D(map, mat2(.8, -.6, .6, .8) * P / 5.3 + .37).rgb;
        vec3 ground = mix(gA, gB, smoothstep(.32, .68, n1 * .65 + n2 * .35));
        // вблизи — мелкое зерно и камешки (третий шаг); дальше 34 м его не видно, и выборки нет
        if (camD < 34.) { vec3 gd = textureGrad(map, P / 1.15 + .61, gDx / 1.15, gDy / 1.15).rgb; float gl = dot(ground, vec3(.333));
          ground *= mix(1., clamp(dot(gd, vec3(.333)) / max(gl, .02), .52, 1.65), (1. - smoothstep(14., 34., camD)) * .55); }
        vec3 sandC = texture2D(uSand, P / 2.6).rgb * vec3(1.22, 1.62, 1.66);   // песок с камешками (Gravelly Sand), подтянут к песку палитры
        float sandM = smoothstep(.54, .78, gn(P * .018) * .75 + n2 * .3);
        vec3 col = mix(ground * vec3(.84, .78, .7), sandC * vec3(.84, .8, .74), sandM * .7);
        gSand = sandM * .7; gBump = dot(col, vec3(.333)); gBumpK = 0.25;
        // большие пятна: выгоревшее, рыжее, с жухлой травой — чтобы степь не была одного цвета
        col *= mix(vec3(.98, .86, .74), vec3(.82, .84, .76), smoothstep(.3, .7, gn(P * .011 + 4.)));
        // дворы посёлков: утоптанный каменистый суглинок с рваным краем; гари и жухлой травы там нет
        float yard = 0.; for (int i = 0; i < ${YARDS.length}; i++) { vec3 Y = uYard[i]; yard = max(yard, 1. - smoothstep(Y.z * .5, Y.z, length(P - Y.xy) + (n2 - .5) * Y.z * .45 + (n3 - .5) * 2.5)); }
        float dry = smoothstep(.45, .75, gn(P * .035 + 9.) + (n2 - .5) * .5) * smoothstep(.75, .95, vGN.y) * (1. - yard); col = mix(col, col * vec3(.84, .84, .58), dry * .7);
        float burnt = smoothstep(.6, .78, gn(P * .027 + 31.) + (n2 - .5) * .4 + (n3 - .5) * .12) * (1. - yard); col = mix(col, col * vec3(.4, .38, .37), burnt * .75);   // гарь: степь горела полосами
        if (yard > .001) { vec3 tr = TG(uTrod, 2.2).rgb * vec3(1.06, 1.04, 1.0);   // каменистый суглинок с щебнем
          tr *= mix(vec3(.9, .88, .85), vec3(1.06, 1.04, 1.), smoothstep(.3, .7, n2)) * (.9 + .2 * n3);
          float trodM = yard * .9; col = mix(col, tr, trodM); gSand *= 1. - trodM; gBump = mix(gBump, dot(tr, vec3(.333)), trodM); gBumpK = mix(gBumpK, 1.2, trodM); }
        // склоны: глина слоями и камень выходами — с рисунком текстуры и боковой проекцией на крутых уступах
        float steep = smoothstep(.985, .84, vGN.y);
        if (steep > .005) {
          float top = smoothstep(.62, .78, vGN.y); vec3 rk = textureGrad(uRock, P / 3.4, gDx / 3.4, gDy / 3.4).rgb;
          if (top < .99) { bool ax = abs(vGN.x) > abs(vGN.z); vec2 sp = ax ? vW.zy : vW.xy;
            rk = mix(textureGrad(uRock, sp / 3.4, (ax ? wDx.zy : wDx.xy) / 3.4, (ax ? wDy.zy : wDy.xy) / 3.4).rgb, rk, top); }
          // вдали рисунок камня каждые 3,4 м складывался в ровную сетку: переходит на крупный шаг
          float rfar = smoothstep(50., 150., camD); if (rfar > 0.) { vec2 sq = top > .5 ? P : abs(vGN.x) > abs(vGN.z) ? vW.zy : vW.xy; rk = mix(rk, textureGrad(uRock, sq / 37., (top > .5 ? gDx : abs(vGN.x) > abs(vGN.z) ? wDx.zy : wDx.xy) / 37., (top > .5 ? gDy : abs(vGN.x) > abs(vGN.z) ? wDy.zy : wDy.xy) / 37.).rgb, rfar); }
          float rl = clamp(dot(rk, vec3(.333)) / .34, .5, 1.6), lay = gn(vec2(vW.y * 2.6 + n2 * 1.2, P.x * .03));
          vec3 clay = mix(vec3(.27, .18, .125), vec3(.5, .39, .28), lay) * (.78 + .44 * n3) * rl;
          float stony = smoothstep(.45, .7, gn(P * .045 + 51.) + (n3 - .5) * .3 + (n1 - .5) * .3);
          vec3 sl = mix(clay, rk * vec3(.78, .66, .52), stony * .65);
          vec2 dn = normalize(vGN.xz + 1e-5); float rill = gn(vec2(dot(P, vec2(-dn.y, dn.x)) * 1.4, dot(P, dn) * .12) + 13.);
          sl *= 1. - .32 * smoothstep(.55, .8, rill) * smoothstep(.96, .86, vGN.y);
          float sm = steep * .8; col = mix(col, sl, sm); gSand *= 1. - sm; gBump = mix(gBump, dot(sl, vec3(.333)), sm); gBumpK = mix(gBumpK, 1.4, sm); }
        col *= clamp(1. - vCav * .55, .55, 1.1);
        gWet = smoothstep(-.3, -1.6, vW.y) * step(vW.z, -258.);
        col = mix(col, vec3(.2, .17, .12), gWet);   // мокрый ил у реки
        float bed = smoothstep(-.9, -2., vW.y + (n2 - .5) * .9) * step(-258., vW.z);
        // такыры: в ровных низинах стояла вода — теперь там глина коркой с глубокими трещинами
        float tak = smoothstep(.66, .8, gn(P * .019 + 17.) + (n2 - .5) * .32 + (n3 - .5) * .1) * smoothstep(.95, .99, vGN.y) * clamp(.45 + vCav * 2.5, 0., 1.) * (1. - steep) * (1. - yard);
        if (bed + tak > .001) { vec3 mudC = TG(uMud, 2.4).rgb * vec3(1.06, .98, .9);
          float mm = max(bed * .85, tak * (.46 + .28 * n3));
          col = mix(col, mudC * (.8 + .3 * n3), bed * .85); col = mix(col, mudC * mix(vec3(.9, .86, .8), vec3(1.), n2) * (.86 + .2 * n1), tak * (.46 + .28 * n3));
          gSand *= 1. - mm; gBump = mix(gBump, dot(mudC, vec3(.333)), mm); gBumpK = mix(gBumpK, 1.65, mm); }
        vec2 ruv = (P - uBox.xy) / uBox.zw; vec4 R = (ruv.x > 0. && ruv.y > 0. && ruv.x < 1. && ruv.y < 1.) ? texture2D(uRoad, ruv) : vec4(0.);
        col = mix(col, sandC * vec3(.66, .57, .46) * (.8 + .3 * n3), clamp(R.g * (.8 + .5 * n2), 0., .92));   // накатанная колея
        // асфальт: выгоревший серый, в трещинах и заплатах; по краю — щебень и песок
        float e = R.r + (n3 - .5) * .36 + (nf - .5) * .34 + (gn(P * 17.) - .5) * .2, ew = min(fwidth(e), .5) * .6, as = smoothstep(.47 - ew, .53 + ew, e);   // кромка не резче пикселя
        if (R.a < .004) col = mix(col, ground * .55 + vec3(.1, .09, .075), smoothstep(.12, .46, e) * .7);
        else {
        float sh = smoothstep(.02, .42, R.a + (n3 - .5) * .22 + (nf - .5) * .16) * (1. - as);
        vec3 grav = mix(ground * .6 + vec3(.075, .07, .06), sandC * .86, smoothstep(.3, .7, gn(P * 2.1 + 5.))) * (.8 + .4 * gn(P * 9.3));
        col = mix(col, grav, sh * .8);
        col = mix(col, vec3(.1, .095, .085) * (.8 + .4 * nf), smoothstep(.7, .78, gn(P * 3.7 + 17.)) * smoothstep(.25, .5, R.a) * (1. - as) * .75);
        float patchM = smoothstep(.62, .66, gn(P * .16 + 20.)), relay = max(smoothstep(.46, .54, gn(P * .013 + 40.)), patchM);
        vec3 tt = TG(uTar, 3.2).rgb;
        if (relay > .001 && e > .4) { vec2 rp = mat2(.8, -.6, .6, .8) * P; tt = mix(tt, textureGrad(uTar, rp / 2.6 + .41, (mat2(.8, -.6, .6, .8) * gDx) / 2.6, (mat2(.8, -.6, .6, .8) * gDy) / 2.6).rgb * vec3(.82, .81, .79), relay); }
        float lum = dot(tt, vec3(.33));
        vec3 tar = mix(vec3(lum), tt, .4) * vec3(1.2, 1.14, 1.04) * (.82 + .36 * gn(P * .23)) + .012;
        tar *= mix(1., .62, patchM * .8);
        float crBump = 0.;
        if (as > .01) { float net = smoothstep(.4, .62, gn(P * .2 + 2.)), wd = .5 + n2; vec2 big = crack(P * .42, .42) * wd, small = crack(P * 1.9 + 3., 1.9);
          float bigM = smoothstep(.42, .72, gn(P * .06 + 5.)), brk = smoothstep(.25, .55, gn(P * .8 + 7.));
          tar *= 1. - .3 * net * gn(P * 2.3); tar = mix(tar, sandC * .62, seam(big.x, .07, .02, big.y) * .45 * bigM);
          crBump = clamp(seam(big.x, .026, .008, big.y) * bigM * brk + seam(small.x, .11, .03, small.y) * net * .8, 0., 1.);
          tar = mix(tar, vec3(.035, .03, .025), crBump * .85); }
        tar = mix(tar, vec3(.62, .58, .48), smoothstep(.3, .5, R.b) * smoothstep(.42, .62, n3 * .45 + gn(P * .7) * .35 + nf * .25) * .75);
        tar *= mix(.78, 1., smoothstep(.53, .62, e));
        float edgeA = 1. - smoothstep(.5, .82, R.a), drift = smoothstep(.2, .62, edgeA * 1.15 - .3 + (gn(P * vec2(.5, .7) + 11.) - .5) * .9 + (n3 - .5) * .35 + (nf - .5) * .25);
        tar = mix(tar, sandC * .9 * (.85 + .3 * nf), drift * .85);
        col = mix(col, tar, as); gRoad = as * (1. - drift * .8); gSand = mix(gSand, drift * .85, as); gBump = mix(gBump, 0.5 - crBump * 0.45, gRoad); gBumpK = mix(gBumpK, 1.35, gRoad); }
        // брусчатка поверх асфальта: камни в земле, песок в швах
        float cd = 1e4; for (int i = 0; i < ${COBBLE.length}; i++) { vec4 S = uStreet[i]; vec2 ab = S.zw - S.xy; float t = clamp(dot(P - S.xy, ab) / max(dot(ab, ab), 1e-4), 0., 1.); cd = min(cd, length(P - S.xy - ab * t) - uStreetW[i] * .5); }
        if (cd < 2.5) { float cm = smoothstep(1.2, -1.6, cd + (n3 - .5) * 1.8 + (nf - .5) * .6);
          float lost = smoothstep(.6, .7, gn(P * 2.3 + 23.) + (1. - cm) * .4 + (n2 - .5) * .25); cm *= 1. - lost * .92;
          vec3 cobC = TG(uCob, 1.7).rgb * vec3(.92, .88, .82) * (.84 + .3 * gn(P * .08 + 3.));
          cobC = mix(cobC, sandC * .85, .12 + smoothstep(.42, .75, gn(P * .21 + 29.) + (n2 - .5) * .3) * .4);
          col = mix(col, cobC, cm); gCob = cm; gRoad *= 1. - cm; gSand *= 1. - cm; gBump = mix(gBump, dot(cobC, vec3(.333)), cm); gBumpK = mix(gBumpK, 1.7, cm); }
        diffuseColor.rgb *= col * (.86 + .28 * gn(P * .004));`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vW.xz / 4.).xyz;
        if (gSand > .01) mapN = mix(mapN, TG(uSandN, 2.6).xyz, gSand);
        if (gRoad > .001) mapN = mix(mapN, TG(uTarN, 3.2).xyz, gRoad);
        mapN = mapN * 2. - 1.;
        // вблизи добавляем высокочастотный рельеф камешков и трещин
        float nearN = 1. - smoothstep(14., 36., distance(vW, cameraPosition));
        if (nearN > .01 && gRoad < .5) {
          vec3 dN = textureGrad(normalMap, vW.xz / 1.2 + .61, gDx / 1.2, gDy / 1.2).xyz * 2. - 1.;
          mapN.xy += dN.xy * (.42 * nearN * (1. - gRoad));
        }
        // микро-бамп по высоте/трещинам для суглинка, такыров, брусчатки, склонов и швов асфальта. Производные экранные, поэтому наклон
        // переводим в оси земли (x, z): раньше экранные оси складывались с мировой нормалью, и при повороте камеры бугорки освещались с другой стороны
        if (gBumpK > .05) {
          vec2 bGrad = vec2(dFdx(gBump), dFdy(gBump));
          float bDet = gDx.x * gDy.y - gDx.y * gDy.x, bFoot = length(gDx) + length(gDy);
          vec2 bW = vec2(bGrad.x * gDy.y - bGrad.y * gDx.y, bGrad.y * gDx.x - bGrad.x * gDy.x) * sign(bDet) / max(abs(bDet), 1e-7);
          mapN.xy -= clamp(bW * .35 * (1. - smoothstep(.04, .25, bFoot)) * gBumpK * .22, vec2(-.55), vec2(.55));
        }
        mapN.xy *= normalScale * 1.38; normal = normalize(tbn * mapN);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.95, .8, gRoad); roughnessFactor = mix(roughnessFactor, .72, gCob * .6); roughnessFactor = mix(roughnessFactor, .45, gWet);');
    // Горы за краем карты: туман заливал их одним цветом, и гряда читалась вырезкой из бумаги. Оставляем часть светотени — чем дальше
    // гряда, тем меньше, — а сам туман берёт цвет неба на той же высоте взгляда, поэтому верхний край тает. В бурю и сне (близкий туман) не действует
    sh.uniforms.uZen = { value: SKY.zenith };
    sh.fragmentShader = 'uniform vec3 uZen;\n' + sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment
      .replace('vec3 fogTone = fogCol;', `float hill = smoothstep( 9., 24., vW.y ) * smoothstep( 260., 420., fogFar ) * smoothstep( 260., 520., fogLen );
        fogCol = mix( fogCol, uZen + ( fogCol - uZen ) * exp( - max( fogDir.y, 0. ) * 5.2 ), hill );
        fogFactor = min( fogFactor, 1. - hill * mix( .3, .1, smoothstep( 420., 1050., fogLen ) ) );
        vec3 fogTone = fogCol;`));
  };
  mat.customProgramCacheKey = () => 'wasteland-ground';
  return mat;
}
/** Сетка земли: диагонали клеток — как в shared/ground.ts, поэтому при шаге 1 м ноги и колёса стоят точно на ней. skirt — юбка по краю, прячет щели между шагами */
function landGeo(x0: number, z0: number, nx: number, nz: number, st: number, h: (x: number, z: number) => number, skirt = 0) {
  const s = skirt ? 1 : 0, W = nx + 1 + s * 2, H = nz + 1 + s * 2, pos = new Float32Array(W * H * 3), nor = new Float32Array(W * H * 3), uv = new Float32Array(W * H * 2), cav = new Float32Array(W * H), idx = new Uint32Array((W - 1) * (H - 1) * 6);
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
    const a = Math.max(0, Math.min(nx, i - s)), b = Math.max(0, Math.min(nz, j - s)), x = x0 + a * st, z = z0 + b * st, y = h(x, z), edge = s && (i === 0 || j === 0 || i === W - 1 || j === H - 1), q = Math.max(1, st * 0.5);
    pos[k * 3] = x; pos[k * 3 + 1] = y - (edge ? skirt : 0); pos[k * 3 + 2] = z; uv[k * 2] = x; uv[k * 2 + 1] = z;
    const gx = (h(x + q, z) - h(x - q, z)) / (2 * q), gz = (h(x, z + q) - h(x, z - q)) / (2 * q), l = Math.hypot(gx, 1, gz); nor[k * 3] = -gx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -gz / l;
    cav[k] = Math.max(-0.6, Math.min(0.9, (h(x + 5, z) + h(x - 5, z) + h(x, z + 5) + h(x, z - 5)) / 4 - y));
  }
  for (let j = 0, k = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('cav', new THREE.BufferAttribute(cav, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
}
const CHUNK = 36;
function Land() {
  const { group, chunks, supers, megas } = useMemo(() => {
    const mat = groundMaterial(), group = Object.assign(new THREE.Group(), { name: 'land' }), chunks: { x: number; z: number; fine: THREE.Mesh | null; rough: THREE.Mesh; x0: number; z0: number; nx: number; nz: number }[] = [];
    const none = () => null, add = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.raycast = none; group.add(m); return m; };
    for (let z = RIVER.z1; z < SURF.z1 + PAD; z += CHUNK) for (let x = SURF.x0 - PAD; x < SURF.x1 + PAD; x += CHUNK) {
      const nx = Math.min(CHUNK, SURF.x1 + PAD - x), nz = Math.min(CHUNK, SURF.z1 + PAD - z);
      chunks.push({ x: x + nx / 2, z: z + nz / 2, x0: x, z0: z, nx, nz, fine: null, rough: add(landGeo(x, z, Math.ceil(nx / 4), Math.ceil(nz / 4), 4, landAt, 1.2)) });
    }
    // Дальше ближнего круга куски по 36 м сшиты в листы по 4×4: один вызов отрисовки вместо шестнадцати (было ~400 на кадр).
    // Лист, к которому игрок подошёл, раскрывается обратно в куски — им нужна подмена на мелкую сетку.
    const supers: { x0: number; z0: number; x1: number; z1: number; mesh: THREE.Mesh; kids: typeof chunks; open: boolean }[] = [], SUP = CHUNK * 4, bySup = new Map<string, typeof chunks>();
    for (const c of chunks) { const k = `${Math.floor((c.x0 - SURF.x0 + PAD) / SUP)},${Math.floor((c.z0 - RIVER.z1) / SUP)}`; (bySup.get(k) ?? bySup.set(k, []).get(k)!).push(c); }
    for (const kids of bySup.values()) {
      const geo = mergeGeometries(kids.map(c => c.rough.geometry), false); if (!geo) continue;
      for (const c of kids) c.rough.visible = false;
      supers.push({ x0: Math.min(...kids.map(c => c.x0)), z0: Math.min(...kids.map(c => c.z0)), x1: Math.max(...kids.map(c => c.x0 + c.nx)), z1: Math.max(...kids.map(c => c.z0 + c.nz)), mesh: add(geo), kids, open: false });
    }
    // и ещё ступень: листы по 2×2 сшиты в большие (288 м). Это та же сетка, поэтому подмена не видна; большой лист раскрывается,
    // когда раскрыт любой из его листов. В кругу тумана у Холмов было ~45 листов — по вызову отрисовки на каждый
    const megas: { mesh: THREE.Mesh; kids: typeof supers }[] = [], byMega = new Map<string, typeof supers>();
    for (const s of supers) { const k = `${Math.floor((s.x0 - SURF.x0 + PAD) / (SUP * 2))},${Math.floor((s.z0 - RIVER.z1) / (SUP * 2))}`; (byMega.get(k) ?? byMega.set(k, []).get(k)!).push(s); }
    for (const kids of byMega.values()) { const geo = kids.length > 1 ? mergeGeometries(kids.map(s => s.mesh.geometry), false) : null; if (geo) { for (const s of kids) s.mesh.visible = false; megas.push({ mesh: add(geo), kids }); } }
    // дальние холмы: под ближней сеткой опущены, чтобы не просвечивали в ложбинах
    const far = (x: number, z: number) => { const out = Math.hypot(Math.max(0, SURF.x0 - x, x - SURF.x1), Math.max(0, SURF.z0 - z, z - SURF.z1)), y = out > 0 ? landAt(x, z) : outer(x, z, 0); return y - (z > RIVER.z1 + 4 && out < PAD - 4 ? 5 : 0); };
    add(landGeo(SURF.cx - 1100, SURF.cz - 1100, 220, 220, 10, far));
    // берега: мелкая сетка с неровной кромкой, уходит под воду
    const bank = (x: number, z: number, north: boolean) => { const out = Math.max(0, SURF.x0 - x, x - SURF.x1), y = bankY(x, north ? z - RIVER.z0 : RIVER.z1 - z, north); if (x > DECK.x0 + 0.5 && x < DECK.x1 - 0.5 && z < -262.5 && z > RIVER.z0 - 2.5) return Math.min(y, 0) - 0.3;   // под настилом моста земля ниже досок: иначе асфальт проступал сквозь них
      return out > 0 ? y + (landAt(x, z) - y) * sst(out, 0, 18) : y; };
    // по 48 м строим, по четыре куска сшиваем: 54 отдельных вызова отрисовки на берега было больше, чем на всю степь
    const south: THREE.BufferGeometry[] = [], north: THREE.BufferGeometry[] = [];
    for (let x = SURF.x0 - PAD; x < SURF.x1 + PAD; x += 48) { const n = Math.min(48, SURF.x1 + PAD - x); south.push(landGeo(x, RIVER.z1 - 26, n, 26, 1, (a, b) => bank(a, b, false))); north.push(landGeo(x, SURF.z0 - 2, n, 36, 1, (a, b) => bank(a, b, true))); }
    for (const l of [south, north]) for (let i = 0; i < l.length; i += 4) { const part = l.slice(i, i + 4), g = mergeGeometries(part, false); if (g) { add(g); part.forEach(q => q.dispose()); } else part.forEach(add); }
    // пули, камера и прицел: луч считаем по самой карте высот, без перебора треугольников
    const ray = new THREE.Mesh(); ray.raycast = (rc, hits) => { const o = rc.ray.origin, d = rc.ray.direction; if (levelAt(o.x) !== 4) return; const t = rayTerrain(o, d, Math.min(rc.far, 900)); if (t >= rc.near && t <= rc.far) hits.push({ distance: t, point: o.clone().addScaledVector(d, t), object: ray }); }; group.add(ray);
    return { group, chunks, supers, megas };
  }, []);
  const turn = useRef(0);
  useFrame(() => {
    if (levelAt(net.me.x) !== 4) return;
    // рядом — шаг 1 м; сетка строится при подходе, не больше двух кусков за кадр
    let made = 0; for (const c of chunks) {
      const dx = Math.max(0, Math.abs(net.me.x - c.x) - c.nx / 2), dz = Math.max(0, Math.abs(net.me.z - c.z) - c.nz / 2), d = Math.hypot(dx, dz), near = d < (LOW ? 42 : 80);
      if (near && !c.fine && (made < 2 || d < 10)) { made++; const m = new THREE.Mesh(landGeo(c.x0, c.z0, c.nx, c.nz, 1, landAt, 0.6), c.rough.material); m.receiveShadow = true; m.castShadow = !LOW; m.raycast = () => null; c.fine = m; group.add(m); }
      if (c.fine) { c.fine.visible = near; if (d > 160) { group.remove(c.fine); c.fine.geometry.dispose(); c.fine = null; } }
    }
    // лист открыт, пока хоть один его кусок ближе порога мелкой сетки (расстояние до листа = до ближайшего куска): тогда рисуются куски, грубые — там, где мелкой нет
    const open = LOW ? 42 : 80;
    for (const s of supers) {
      const dx = Math.max(0, s.x0 - net.me.x, net.me.x - s.x1), dz = Math.max(0, s.z0 - net.me.z, net.me.z - s.z1); s.open = Math.hypot(dx, dz) < open;
      s.mesh.visible = !s.open; for (const c of s.kids) c.rough.visible = s.open && !(c.fine && c.fine.visible);
    }
    for (const m of megas) { const open = m.kids.some(s => s.open); m.mesh.visible = !open; if (!open) for (const s of m.kids) s.mesh.visible = false; }
    turn.current++;
  });
  return <primitive object={group} />;
}

// ——— валуны: шар, обтёсанный случайными плоскостями, — угловатые, как выветренный песчаник ———
export function rockGeo(seed: number, detail: number) {
  const r = wildRng(seed), g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, v = new THREE.Vector3();
  const cuts = Array.from({ length: 13 }, () => ({ n: new THREE.Vector3(r() * 2 - 1, r() * 1.6 - 0.5, r() * 2 - 1).normalize(), d: 0.6 + r() * 0.26 }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); for (let n = 0; n < 2; n++) for (const c of cuts) { const o = v.dot(c.n) - c.d; if (o > 0) v.addScaledVector(c.n, -o * 0.93); }
    const s = (fbm(v.x * 3 + seed, v.y * 5 + v.z * 3, 3) - 0.45) * 0.16 + Math.sin(v.y * 17 + v.x * 2) * 0.012; v.multiplyScalar(1 + s); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeBoundingBox(); const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()); g.translate(-c.x, -b.min.y, -c.z); g.scale(1 / z.x, 1 / z.y, 1 / z.z); g.computeVertexNormals(); return g;
}
export const rockMat = (() => { let m: THREE.MeshStandardMaterial | null = null; return () => {
  if (m) return m; const t = pbr('rock_boulder_dry', 1); /* выветренный камень Poly Haven; облупленная штукатурка cracked_concrete_wall читалась на валунах крашеной стеной */ m = new THREE.MeshStandardMaterial({ color: '#8f7d68', roughness: 0.95, envMapIntensity: 0.7 });
  m.onBeforeCompile = sh => { sh.uniforms.uTex = { value: t.map };
    sh.vertexShader = 'varying vec3 vP, vR;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 rm = modelMatrix;
      #ifdef USE_INSTANCING
        rm = modelMatrix * instanceMatrix;
      #endif
      vP = (rm * vec4(position, 1.)).xyz; vR = normalize(mat3(rm) * normal);`);
    sh.fragmentShader = 'varying vec3 vP, vR; uniform sampler2D uTex;\nfloat rh(vec2 p){ p = fract(p * vec2(.1031,.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }\nfloat rn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x),f.y); }\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec3 w = pow(abs(normalize(vR)), vec3(4.)); w /= w.x + w.y + w.z; vec3 tx = texture2D(uTex, vP.zy / 2.2).rgb * w.x + texture2D(uTex, vP.xz / 2.2).rgb * w.y + texture2D(uTex, vP.xy / 2.2).rgb * w.z;
      float ly = rn(vec2(vP.y * 5. + rn(vP.xz * .8) * 1.5, 3.)); diffuseColor.rgb *= (.5 + tx * 1.2) * mix(vec3(.8, .68, .58), vec3(1.12, 1.05, .95), ly);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .3, .22), smoothstep(.75, 1., vR.y) * .45);   // песок сверху`); };
  m.customProgramCacheKey = () => 'wasteland-rock'; return m; }; })();
/** Экземпляры кусками по 220 м: камера отсекает дальние целиком. По 110 м валуны, сухостой и столбы давали ~130 вызовов отрисовки
 *  у Холмов (и столько же в тени) при паре тысяч треугольников на вызов — упор был в число вызовов, а не в треугольники */
function batches(geo: THREE.BufferGeometry, mat: THREE.Material, list: { x: number; z: number; m: THREE.Matrix4 }[], shadow = true) {
  const by = new Map<string, THREE.Matrix4[]>(); for (const o of list) { const k = `${Math.floor(o.x / 220)}:${Math.floor(o.z / 220)}`; (by.get(k) ?? by.set(k, []).get(k)!).push(o.m); }
  return [...by.values()].map(ms => { const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); return im; });
}
const mtx = (x: number, y: number, z: number, e: [number, number, number], s: [number, number, number]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)), new THREE.Vector3(...s));
function Rocks() {
  const g = useMemo(() => { const g = new THREE.Group(); for (let v = 0; v < 3; v++) for (const m of batches(rockGeo(11 + v * 7, LOW ? 4 : 8), rockMat(), ROCKS.filter(r => r.v === v).map(r => ({ x: r.x, z: r.z, m: mtx(r.x, r.y - r.h * 0.22, r.z, [0, r.ry, 0], [r.w * 1.06, r.h * 1.2, r.d * 1.06]) })))) g.add(m); return g; }, []);
  return <primitive object={g} />;
}

// ——— сухие деревья ———
function treeGeo(seed: number) {
  const r = wildRng(seed), parts: THREE.BufferGeometry[] = [];
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, lv: number) => {
    const q = p.clone().addScaledVector(d, len), g = new THREE.CylinderGeometry(rad * 0.66, rad, len, lv ? 5 : 8, 1, true); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); g.translate(p.x, p.y, p.z); parts.push(g); if (lv > 3 || rad < 0.012) return;
    const n = lv === 0 ? 3 : 2 + (r() < 0.35 ? 1 : 0); for (let i = 0; i < n; i++) grow(i ? p.clone().lerp(q, 0.55 + r() * 0.45) : q, d.clone().add(new THREE.Vector3(r() * 2 - 1, r() * 0.9 - 0.15, r() * 2 - 1).multiplyScalar(0.75)).normalize(), len * (0.58 + r() * 0.25), rad * 0.62, lv + 1);
  };
  grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(r() * 0.3 - 0.15, 1, r() * 0.3 - 0.15).normalize(), 1.6, 0.15, 0); return mergeGeometries(parts)!;
}
function Trees() {
  const g = useMemo(() => { const g = new THREE.Group(), m = pbr('weathered_planks', 1, { color: '#cbbba6' }); for (let v = 0; v < 3; v++) for (const b of batches(treeGeo(31 + v * 5), m, TREES.filter(t => t.v === v).map(t => ({ x: t.x, z: t.z, m: mtx(t.x, t.y, t.z, [0, t.ry, 0], [t.s * 1.15, t.s * 1.25, t.s * 1.15]) })))) g.add(b); return g; }, []);
  return <primitive object={g} />;
}

// ——— столбы и провода ———
function Poles() {
  const g = useMemo(() => {
    const g = new THREE.Group(), wood = pbr('weathered_planks', 1.5, { color: '#d2c2ac' }), cyl = new THREE.CylinderGeometry(0.11, 0.16, 8, 8).translate(0, 3.4, 0), bar = new THREE.BoxGeometry(2.1, 0.13, 0.13).translate(0, 6.7, 0), bar2 = new THREE.BoxGeometry(1.5, 0.12, 0.12).translate(0, 6.0, 0);
    const pins = [-0.95, -0.5, 0.5, 0.95].map(x => new THREE.CylinderGeometry(0.05, 0.06, 0.2, 6).translate(x, 6.86, 0)), geo = mergeGeometries([cyl, bar, bar2, ...pins].map(q => q.toNonIndexed()))!;
    // упавший столб ложится по склону: ось от комля к верхушке идёт по земле, а не горизонтально (на гребне холма висел в воздухе)
    const fallen = (p: (typeof POLES)[number]) => { const a = p.dir + 0.7, ex = p.x + Math.sin(a) * 7.4, ez = p.z + Math.cos(a) * 7.4, v = new THREE.Vector3(ex - p.x, terrainAt(ex, ez) - p.y, ez - p.z).normalize();
      // траверса ложится плашмя: её ось — по земле поперёк столба. Кратчайший поворот (setFromUnitVectors) ставил её торчком у столбов,
      // упавших вдоль x: метр перекладины с изоляторами торчал из земли и в воздух, и сквозь него проходили
      const x = new THREE.Vector3().crossVectors(v, new THREE.Vector3(0, 1, 0)).normalize(), z = new THREE.Vector3().crossVectors(x, v);
      return new THREE.Matrix4().makeBasis(x, v, z).setPosition(p.x, p.y + 0.16, p.z); };
    const M = POLES.map(p => p.fallen ? fallen(p) : mtx(p.x, p.y, p.z, [p.lean * 0.5, p.dir, p.lean], [1, 1, 1]));
    for (const b of batches(geo, wood, POLES.map((p, i) => ({ x: p.x, z: p.z, m: M[i] })))) g.add(b);
    const pos: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), o = new THREE.Vector3(), q = new THREE.Vector3(), r = wildRng(3);
    POLES.forEach((p, i) => { const n = POLES[i + 1]; if (!n || n.line !== p.line || p.fallen || Math.hypot(n.x - p.x, n.z - p.z) > 34) return;
      for (const x of [-0.95, -0.5, 0.5, 0.95]) { if (r() < 0.22) continue; a.set(x, 6.95, 0).applyMatrix4(M[i]); const cut = n.fallen || r() < 0.12; if (cut) { b.copy(a).lerp(q.set(n.x, 0, n.z), 0.35); b.y = terrainAt(b.x, b.z) + 0.05; } else b.set(x, 6.95, 0).applyMatrix4(M[i + 1]);
        o.copy(a); for (let k = 1; k <= 10; k++) { const t = k / 10; q.lerpVectors(a, b, t); q.y -= Math.sin(t * Math.PI) * (cut ? 1.6 : 0.9 + x * 0.15); if (cut) q.y = Math.max(q.y, terrainAt(q.x, q.z) + 0.04); pos.push(o.x, o.y, o.z, q.x, q.y, q.z); o.copy(q); } } });
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const w = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1c1814' })); w.raycast = () => {}; g.add(w); return g;
  }, []);
  return <primitive object={g} />;
}

// ——— трава, кусты, щебень: живут кругом около игрока, места постоянны ———
function bladeTex(kind: 'grass' | 'bush') {
  const c = document.createElement('canvas'); c.width = c.height = kind === 'grass' ? 512 : 256; const g = c.getContext('2d')!, r = wildRng(kind === 'grass' ? 8 : 9); g.lineCap = 'round';
  // ковыль: тонкие стебли веером, светлые метёлки ложатся по ветру
  if (kind === 'grass') for (let i = 0; i < 170; i++) { const x = 256 + (r() - 0.5) * (r() < 0.5 ? 130 : 300), h = 120 + r() * r() * 370, b = (x - 256) * (0.25 + r() * 0.5) + (r() - 0.3) * 90; g.strokeStyle = `hsl(${37 + r() * 12} ${26 + r() * 20}% ${30 + r() * 26}%)`; g.lineWidth = 2.2 + r() * 2.6; g.beginPath(); g.moveTo(x, 516); g.quadraticCurveTo(x + b * 0.15, 512 - h * 0.65, x + b, 512 - h); g.stroke(); if (h > 230 && r() < 0.6) { g.lineWidth = 6 + r() * 4; g.strokeStyle = `hsl(43 ${24 + r() * 12}% ${62 + r() * 14}%)`; g.beginPath(); g.moveTo(x + b * 0.8, 512 - h * 0.87); g.quadraticCurveTo(x + b, 512 - h, x + b + 34, 512 - h * 0.97); g.stroke(); } }
  else { const tw = (x: number, y: number, a: number, l: number, w: number) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = `hsl(${28 + r() * 22} ${16 + r() * 18}% ${24 + r() * 22}%)`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (w < 1.2) { g.fillStyle = `hsl(${48 + r() * 22} ${18 + r() * 16}% ${36 + r() * 20}%)`; for (let k = 0; k < 3; k++) g.fillRect(X + r() * 12 - 6, Y + r() * 12 - 6, 4 + r() * 5, 3 + r() * 4); return; } for (let k = 0; k < 3; k++) tw(X, Y, a + (r() - 0.5) * 1.5, l * (0.6 + r() * 0.3), w * 0.62); }; for (let i = 0; i < 7; i++) tw(128 + (r() - 0.5) * 30, 254, -Math.PI / 2 + (i - 3) * 0.32, 50 + r() * 22, 5.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const WIND = { value: 0 };
function tuftMat(kind: 'grass' | 'bush') {
  const m = new THREE.MeshStandardMaterial({ map: bladeTex(kind), color: kind === 'grass' ? '#d8c9a6' : '#ffffff', alphaTest: 0.35, alphaToCoverage: !LOW, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.8 });   // alphaToCoverage: вырезанный по картинке край сглаживает MSAA, иначе метёлки травы шли лесенкой
  m.onBeforeCompile = sh => { sh.uniforms.uWind = WIND; sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec3 ip = instanceMatrix[3].xyz; float sw = sin(uWind * 1.7 + ip.x * .22 + ip.z * .17) * .6 + sin(uWind * 4.3 + ip.x * 1.3) * .25 + .35; transformed.x += sw * position.y * position.y * ${kind === 'grass' ? '.2' : '.05'};
    #endif`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
    // обе стороны листа освещены одинаково — как земля под ними: иначе изнанка чёрная
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb /= max(diffuseColor.a, .2);').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey = () => `tuft-${kind}`; return LOW ? m : thin(m, 0.7, true);   // против солнца трава и кусты горят по краям
}
const CELL = 14;
interface Kind { mesh: THREE.InstancedMesh; per: number; seed: number; far: number; put: (x: number, z: number, r: () => number) => THREE.Matrix4 | null }
function Scatter() {
  const { group, kinds } = useMemo(() => {
    const cross = (w: number, n: number) => mergeGeometries(Array.from({ length: n }, (_, i) => new THREE.PlaneGeometry(w, 1).translate(0, 0.5, 0).rotateY(i * Math.PI / n)))!, K = LOW ? 0.35 : 1, group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const at = (x: number, z: number, y: number, ry: number, sx: number, sy: number, tilt = 0) => m.compose(p.set(x, terrainAt(x, z) + y, z), q.setFromEuler(e.set(tilt, ry, tilt * 0.6)), s.set(sx, sy, sx));
    const wild = (x: number, z: number) => x > SURF.x0 && x < SURF.x1 && z > RIVER.z1 + 2 && z < SURF.z1 && !(Math.abs(x - 500) < (z > 161 ? 17 : 4.6) && z > 159 && z < 192) && !indoors(x, z);   /* не в штольне, не в скале убежища и не сквозь пол */
    const kinds: Kind[] = []; const add = (geo: THREE.BufferGeometry, mat: THREE.Material, per: number, far: number, shadow: boolean, put: Kind['put']) => { const n = Math.ceil(per * K), side = Math.ceil(far / CELL) * 2 + 1, im = new THREE.InstancedMesh(geo, mat, n * side * side); im.count = 0; im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = true; im.raycast = () => {}; group.add(im); kinds.push({ mesh: im, per: n, seed: kinds.length * 977 + 13, far, put }); };
    // ковыль: куртинами, гуще в низинах, редко у жилья, не на дороге
    add(cross(1, 2), tuftMat('grass'), 130, 70, false, (x, z, r) => { if (!wild(x, z)) return null; const c = contentDist(x, z), clump = noise2(x / 9, z / 9) * 0.65 + noise2(x / 33 + 8, z / 33) * 0.6; if (r() > (clump - 0.42) * 2.6 * (c > 3 ? 1 : 0.28) || roughAt(x, z) < 0.3 || (c < 1 && r() < 0.6)) return null; const k = 0.34 + r() * r() * 0.5; return at(x, z, -0.03, r() * 3.1, k * 1.25, k); });
    add(cross(1.3, 3), tuftMat('bush'), 7, 92, !LOW, (x, z, r) => { if (!wild(x, z) || contentDist(x, z) < 2.5 || roughAt(x, z) < 0.75 || noise2(x / 21 + 50, z / 21) < 0.42) return null; const k = 0.6 + r() * 0.75; return at(x, z, -0.05, r() * 3.1, k, k * (0.75 + r() * 0.35)); });
    // щебень: россыпи у обочин, на склонах и у валунов
    add(rockGeo(71, 1), rockMat(), 34, 46, false, (x, z, r) => { if (!wild(x, z)) return null; const road = asphaltDist(x, z), n = noise2(x / 6 + 30, z / 6); if (road > 0 && road < 1.6 ? r() < 0.25 : r() > (n - 0.45) * 2.2 || contentDist(x, z) < 0.8 || roughAt(x, z) < 0.2) return null; const k = 0.06 + r() * r() * 0.36; return at(x, z, -k * 0.2, r() * 6.2, k * (1 + r() * 0.6), k * 0.8, (r() - 0.5) * 0.5); });
    return { group, kinds };
  }, []);
  const cell = useRef('');
  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4) return; WIND.value = clock.elapsedTime * (1 + SKY.storm * 2);
    const cx = Math.floor(net.me.x / CELL), cz = Math.floor(net.me.z / CELL), k = `${cx}:${cz}`; if (k === cell.current) return; cell.current = k;
    for (const K of kinds) {
      let n = 0; const R = Math.ceil(K.far / CELL); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        if (Math.hypot(i, j) * CELL > K.far) continue; const a = cx + i, b = cz + j, r = wildRng(K.seed + a * 7919 + b * 104729);
        // дальше — реже: на глаз не видно, а рисовать меньше
        const keep = Math.hypot(i, j) * CELL < K.far * 0.5 ? 1 : 0.55; for (let t = 0; t < K.per; t++) { const x = (a + r()) * CELL, z = (b + r()) * CELL, rr = wildRng(Math.floor(r() * 4e9)); if (t > K.per * keep) break; const m = K.put(x, z, rr); if (m) K.mesh.setMatrixAt(n++, m); }
      }
      K.mesh.count = n; K.mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return <primitive object={group} />;
}

// ——— мизансцены ———
const conc = () => pbr('cracked_concrete_wall', 2.2, { color: '#cbb89c' }), rust = () => pbr('rusty_metal_02', 1.5, { metal: 0.5 }), plank = () => pbr('weathered_planks', 1.6), iron = () => pbr('rusty_corrugated_iron', 1.6, { metal: 0.4 });
const brick = pbr('large_red_bricks', 1.8), soot = new THREE.MeshStandardMaterial({ color: '#221c18', roughness: 1 }), leather = new THREE.MeshStandardMaterial({ color: '#5e3c26', roughness: 0.8 });
function B({ s, at, rot = [0, 0, 0], m }: { s: [number, number, number]; at: [number, number, number]; rot?: [number, number, number]; m: THREE.Material }) { const g = useMemo(() => meterBox(...s), [s.join()]); return <mesh geometry={g} position={at} rotation={rot} material={m} castShadow receiveShadow />; }
/** Мозаика на остановке: солнце над полем и стая птиц — из неровной смальты */
function mosaicTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d')!, r = wildRng(12), T = 9;
  for (let y = 0; y < 288; y += T) for (let x = 0; x < 512; x += T) {
    if (r() < 0.07 || (x > 380 && y > 190 && r() < 0.6)) { g.fillStyle = '#8f8676'; g.fillRect(x, y, T, T); continue; }
    const d = Math.hypot(x - 170, y - 150), a = Math.atan2(y - 150, x - 170), hill = 205 + Math.sin(x / 60) * 16; let h = 196, s = 32, l = 58;
    if (d < 46) { h = 42; s = 78; l = 60; } else if (d < 150 && Math.floor((a + 7) / 0.26) % 2) { h = 30; s = 62; l = 62; }
    if (y > hill) { h = 44; s = 52; l = 46 + (Math.floor(x / 20) % 2) * 9; } if (y > hill + 42) { h = 14; s = 45; l = 38; }
    for (const [bx, by] of [[330, 60], [372, 84], [414, 58], [300, 370]]) if (Math.abs(Math.abs(x - bx) * 0.55 - (by - y) - 6) < 6 && Math.abs(x - bx) < 26) { s = 8; l = 92; }
    g.fillStyle = `hsl(${h + r() * 10 - 5} ${s}% ${l + r() * 14 - 7}%)`; g.fillRect(x + 1, y + 1, T - 1.6, T - 1.6);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Вывески остановки одним холстом: имя остановки, знак «А» на столбе и расписание — один материал на всё */
function stopSigns(name: string) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!;
  const fit = (t: string, w: number, px: number, face: string) => { let k = px; do { g.font = `${face} ${k}px Oswald, Bahnschrift, Arial Narrow, sans-serif`; k -= 4; } while (g.measureText(t).width > w && k > 20); };
  g.fillStyle = PAL.navy; g.fillRect(0, 0, 1024, 220); g.strokeStyle = PAL.cream; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 200);
  g.fillStyle = PAL.cream; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(name.toUpperCase(), 940, 96, '700'); g.fillText(name.toUpperCase(), 512, 92);
  g.font = '500 42px Roboto Condensed, sans-serif'; g.fillText('автобус № 7 · по требованию', 512, 170);
  // знак «А»: жёлтый квадрат с тёмной рамкой
  g.fillStyle = PAL.mustard; g.fillRect(0, 240, 256, 256); g.strokeStyle = PAL.navy; g.lineWidth = 14; g.strokeRect(10, 250, 236, 236);
  g.fillStyle = PAL.navy; g.font = '700 180px Oswald, Arial Narrow, sans-serif'; g.fillText('А', 128, 380);
  // расписание: напечатанные часы, последний рейс обведён карандашом
  g.fillStyle = PAL.cream; g.fillRect(280, 240, 240, 270); g.fillStyle = PAL.navy; g.font = '700 30px Oswald, sans-serif'; g.fillText('РАСПИСАНИЕ', 400, 272);
  g.font = '500 24px Roboto Condensed, sans-serif'; g.textAlign = 'left';
  ['6.40', '8.15', '11.30', '14.05', '17.20', '19.45'].forEach((t, i) => { g.globalAlpha = 0.55 + (i % 2) * 0.25; g.fillText(t, 300, 312 + i * 30); g.fillText(['будни', 'ежедн.', 'будни', 'ежедн.', 'будни', 'ежедн.'][i], 400, 312 + i * 30); });
  g.globalAlpha = 0.8; g.strokeStyle = PAL.coral; g.lineWidth = 3; g.beginPath(); g.ellipse(330, 462, 44, 17, -0.05, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Плоскость с куском холста: [u0, v0, u1, v1] в пикселях холста 1024×512 */
const signPlane = (w: number, h: number, [x0, y0, x1, y1]: number[]) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) ? x1 : x0) / 1024, 1 - (uv.getY(i) ? y0 : y1) / 512); return g; };
/** Остановка «по требованию» (#060). Была бетонной коробкой под камуфляжной штукатуркой. Теперь как в посёлках у шоссе:
 *  крашеная выгоревшая задняя стена с мозаикой внутри, боковое крыло со щелью-окном, тонкая плита навеса на одной стальной
 *  стойке, лоб навеса с именем ближнего места, лавка из реек на трубах, урна-тюльпан и столб со знаком «А» и расписанием. */
function Stop({ s }: { s: WildScene }) {
  const name = useMemo(() => PLACES.reduce((a, p) => Math.hypot(p.x - s.x, p.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z) ? p : a).name, [s]);
  const [mos, sign] = useMemo(() => [new THREE.MeshStandardMaterial({ map: mosaicTex(), roughness: 0.7 }), new THREE.MeshBasicMaterial({ map: stopSigns(name), side: THREE.DoubleSide })], [name]);
  const geo = useMemo(() => ({ name: signPlane(2.6, 0.56, [0, 0, 1024, 220]), a: signPlane(0.5, 0.5, [0, 240, 256, 496]), time: signPlane(0.34, 0.38, [280, 240, 520, 510]) }), []);
  const paint = pbr('cracked_concrete_wall', 3, { color: PAL.cream, soft: 0.35 }), raw = pbr('cracked_concrete_wall', 2.4, { color: PAL.concrete, soft: 0.5 });
  const fascia = pbr('cracked_concrete_wall', 3, { color: PAL.navy, soft: 0.3 }), steel = pbr('rusty_metal_02', 1, { color: PAL.steel, metal: 0.5, rough: 0.6, proj: true });
  const R = Math.PI / 2;
  return <>
    {/* площадка с бордюром у дороги */}
    <B s={[6.2, 0.18, 3.7]} at={[0, 0.04, 0.15]} m={raw} /><B s={[6.2, 0.24, 0.22]} at={[0, 0.07, 2.0]} m={raw} />
    {/* задняя стена с мозаикой в рамке */}
    <B s={[4.9, 2.7, 0.22]} at={[0, 1.48, -1.15]} m={paint} />
    <mesh position={[0, 1.55, -1.035]} material={mos}><planeGeometry args={[4.1, 2.0]} /></mesh>
    {[0.5, 2.6].map(y => <B key={y} s={[4.3, 0.1, 0.08]} at={[0, y, -1.0]} m={raw} />)}{[-2.1, 2.1].map(x => <B key={x} s={[0.1, 2.2, 0.08]} at={[x, 1.55, -1.0]} m={raw} />)}
    {/* боковое крыло: низ, верх и стойка, между ними щель-окно */}
    <B s={[0.22, 1.15, 2.15]} at={[-2.34, 0.7, -0.1]} m={paint} /><B s={[0.22, 0.72, 2.15]} at={[-2.34, 2.47, -0.1]} m={paint} /><B s={[0.22, 0.7, 0.22]} at={[-2.34, 1.62, 0.3]} m={paint} />
    {/* навес: тонкая плита, лоб с именем, одна стальная стойка справа */}
    <B s={[5.8, 0.16, 3.4]} at={[0, 2.9, 0.35]} rot={[-0.03, 0, 0]} m={raw} /><B s={[5.8, 0.66, 0.14]} at={[0, 2.68, 2.08]} m={fascia} />
    <mesh geometry={geo.name} position={[0, 2.68, 2.16]} material={sign} />
    <mesh position={[2.3, 1.42, 1.6]} material={steel} castShadow><cylinderGeometry args={[0.07, 0.08, 2.8, 12]} /></mesh>
    <B s={[0.3, 0.06, 0.3]} at={[2.3, 0.15, 1.6]} m={steel} />
    {/* лавка: рейки на трубах вдоль задней стены */}
    {[-0.82, -0.68, -0.54].map(z => <B key={z} s={[3.4, 0.045, 0.12]} at={[0, 0.5, z]} m={plank()} />)}
    {[-1.4, 0, 1.4].map(x => <group key={x}><B s={[0.05, 0.42, 0.05]} at={[x, 0.29, -0.6]} m={steel} /><B s={[0.05, 0.05, 0.42]} at={[x, 0.47, -0.69]} m={steel} /></group>)}
    {/* урна-тюльпан */}
    <mesh position={[-1.85, 0.48, 1.45]} material={raw} castShadow><cylinderGeometry args={[0.24, 0.13, 0.62, 14]} /></mesh>
    <mesh position={[-1.85, 0.785, 1.45]} rotation-x={-R} material={leather}><circleGeometry args={[0.2, 14]} /></mesh>
    {/* столб со знаком «А» и расписанием */}
    <mesh position={[-2.95, 1.45, 1.78]} material={steel} castShadow><cylinderGeometry args={[0.04, 0.045, 2.9, 10]} /></mesh>
    <mesh geometry={geo.a} position={[-2.95, 2.6, 1.83]} material={sign} /><mesh geometry={geo.time} position={[-2.95, 1.95, 1.83]} material={sign} />
    {/* чемоданы так и ждут автобуса; один раскрыт */}
    <B s={[0.7, 0.5, 0.24]} at={[-0.9, 0.38, 0.1]} rot={[0, 0.25, 0]} m={leather} /><B s={[0.52, 0.38, 0.2]} at={[-0.35, 0.32, 0.2]} rot={[0, -0.3, 0]} m={rust()} /><B s={[0.72, 0.1, 0.5]} at={[0.75, 0.19, 0.45]} rot={[0, 0.5, 0]} m={leather} /><B s={[0.72, 0.5, 0.08]} at={[0.62, 0.39, 0.2]} rot={[-0.25, 0.5, 0]} m={leather} />
  </>;
}
function Jam({ s }: { s: WildScene }) {
  const cars = useMemo(() => { const g = wreckGeo('farmer'), k = wreckGeo('kometa'); return [[-2, 0, 0.06, '#6a3c24', g], [2.2, 6.5, 3.2, '#4f6a64', k], [-1.7, 13, -0.1, '#8a6a3a', k]] as [number, number, number, string, THREE.BufferGeometry][]; }, []);
  return <>{cars.map(([a, b, ry, c, g], i) => { const [x, z] = scenePoint(s, a, b), y = terrainAt(x, z) - s_y(s), slope = Math.atan2(terrainAt(x, z + 1.6) - terrainAt(x, z - 1.6), 3.2); return g && <group key={i} position={[x - s.x, y - 0.16, z - s.z]} rotation={[-slope, 0, 0]}><mesh geometry={g} rotation-y={ry} material={hulk(c)} castShadow receiveShadow /></group>; })}</>;
}
const hulk = (c: string) => { const m = HULK.clone(); m.onBeforeCompile = HULK.onBeforeCompile; m.color.set(c); return m; };
const s_y = (s: WildScene) => terrainAt(s.x, s.z);
function Chimneys() {
  const beams: [number, number, number, number][] = [[-3, 2, 0.3, 4], [-3.4, -2.5, 1.2, 3.2], [2.8, -2.6, 0.8, 3.6], [3.2, 1.8, 2.2, 2.6], [-1.5, 3.2, 1.6, 4.4]];
  const house = (h: number) => <><B s={[1.6, 1.3, 1.2]} at={[0, 0.6, 0]} m={brick} /><B s={[0.7, h, 0.65]} at={[0.2, h / 2, -0.1]} m={brick} /><B s={[0.86, 0.16, 0.8]} at={[0.2, h - 0.3, -0.1]} m={brick} /><B s={[0.55, 0.4, 0.1]} at={[-0.35, 0.55, 0.6]} m={soot} /></>;
  return <>{house(4.8)}<group position={[6, 0, 4]}>{house(3.5)}</group>
    <B s={[7.4, 0.26, 0.4]} at={[0, 0.06, 3.6]} m={conc()} /><B s={[7.4, 0.26, 0.4]} at={[0, 0.06, -3.4]} m={conc()} /><B s={[0.4, 0.26, 7]} at={[-3.6, 0.06, 0.1]} m={conc()} />
    {beams.map(([x, z, a, l], i) => <B key={i} s={[0.18, 0.18, l]} at={[x, 0.22 + i * 0.04, z]} rot={[i % 2 ? 0.16 : 0, a, 0]} m={soot} />)}<B s={[0.16, 2.2, 0.16]} at={[-3.5, 1, -3.3]} rot={[0.1, 0, 0.07]} m={soot} /><B s={[0.16, 1.5, 0.16]} at={[3.5, 0.7, 3.5]} rot={[0, 0, -0.12]} m={soot} />
    {/* от дома остались печь и кровать */}
    <group position={[-2, 0, -1.6]} rotation-y={0.4}>{[-0.95, 0.95].map(z => <group key={z} position-z={z}><B s={[0.9, 0.04, 0.04]} at={[0, 0.85, 0]} m={rust()} />{[-0.43, -0.15, 0.15, 0.43].map(x => <B key={x} s={[0.04, 0.85, 0.04]} at={[x, 0.42, 0]} m={rust()} />)}</group>)}<B s={[0.86, 0.04, 1.9]} at={[0, 0.4, 0]} m={iron()} /></group></>;
}
function Fence() {
  const geo = useMemo(() => { const p: THREE.BufferGeometry[] = [new THREE.BoxGeometry(2.86, 2.4, 0.12)]; for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) for (const s of [1, -1]) p.push(new THREE.ConeGeometry(0.36, 0.11, 4, 1, true).rotateY(Math.PI / 4).rotateX(s * Math.PI / 2).rotateZ(0).translate(-1.12 + i * 0.56, -0.88 + j * 0.56, s * 0.115)); return mergeGeometries(p.map(g => g.toNonIndexed()))!; }, []), m = pbr('cracked_concrete_wall', 1.4, { color: '#c9c2b2' });
  return <>{([[-6, 0], [-3, 0.03], [0, -0.04], [6, 0.06]] as const).map(([x, t]) => <mesh key={x} geometry={geo} position={[x, 1.15, 0]} rotation={[t, 0, t * 0.4]} material={m} castShadow receiveShadow />)}<mesh geometry={geo} position={[3.1, 0.16, 1.5]} rotation={[Math.PI / 2 - 0.08, 0.06, 0.12]} material={m} castShadow receiveShadow />{[-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map(x => <B key={x} s={[0.3, 0.5, 0.7]} at={[x, 0.15, 0]} m={conc()} />)}</>;
}
function Tractor() {
  const paint = useMemo(() => hulk('#9a4a2c'), []), r = rust();
  return <><group rotation={[0.05, 0, 0.07]} position-y={-0.1}>
    {[-0.85, 0.85].map(x => <group key={x} position-x={x}><B s={[0.42, 0.62, 3.3]} at={[0, 0.5, 0]} m={r} />{[-1.65, 1.65].map(z => <mesh key={z} position={[0, 0.5, z]} rotation-z={Math.PI / 2} material={r} castShadow><cylinderGeometry args={[0.36, 0.36, 0.42, 14]} /></mesh>)}{[-0.9, -0.3, 0.3, 0.9].map(z => <mesh key={z} position={[Math.sign(x) * 0.2, 0.34, z]} rotation-z={Math.PI / 2} material={soot}><cylinderGeometry args={[0.2, 0.2, 0.1, 10]} /></mesh>)}</group>)}
    <B s={[1.1, 0.8, 1.9]} at={[0, 1.15, 0.85]} m={paint} /><B s={[1.0, 0.5, 0.06]} at={[0, 1.1, 1.82]} m={soot} /><B s={[1.5, 0.5, 1.5]} at={[0, 0.95, -0.85]} m={paint} />
    {[[-0.7, -0.15], [0.7, -0.15], [-0.7, -1.55], [0.7, -1.55]].map(([x, z], i) => <B key={i} s={[0.09, 1.15, 0.09]} at={[x, 1.75, z]} m={paint} />)}<B s={[1.6, 0.1, 1.7]} at={[0, 2.36, -0.85]} rot={[0.05, 0, 0.03]} m={paint} /><mesh position={[0.35, 1.95, 1.2]} material={r} castShadow><cylinderGeometry args={[0.05, 0.06, 0.9, 8]} /></mesh></group>
    {/* плуг так и остался в борозде */}
    <B s={[2.6, 0.12, 0.12]} at={[0, 0.5, -3.2]} rot={[0, 0.2, 0]} m={r} />{[-1, -0.3, 0.4, 1.1].map(x => <B key={x} s={[0.06, 0.6, 0.5]} at={[x, 0.2, -3.3 - x * 0.2]} rot={[0.4, 0.5, 0]} m={r} />)}</>;
}
function Grave({ s }: { s: WildScene }) {
  const stones = useMemo(() => batches(rockGeo(71, 1), rockMat(), Array.from({ length: 34 }, (_, i) => { const a = i / 34 * 6.283, k = i % 3 ? 1 : 0.5; return { x: 0, z: 0, m: mtx(Math.cos(a) * 0.62 * k, 0.04 + (1 - k) * 0.2, Math.sin(a) * 1.15 * k, [0, i * 2.1, 0], [0.34, 0.24, 0.3]) }; }))[0], []);
  const L = useMemo(() => ({ mask: [[s.x, s.z - 1.18, 0, 1, 1.28]] as P[], chair: [[s.x + 1.7, s.z + 0.3, -1.45, 1]] as P[], radio: [[s.x + 1.35, s.z - 0.75, -1.1, 0.9]] as P[] }), [s]);
  return <><primitive object={stones} /><B s={[0.09, 1.7, 0.09]} at={[0, 0.7, -1.3]} rot={[0.05, 0, 0.04]} m={rust()} /><B s={[0.8, 0.08, 0.08]} at={[0, 1.15, -1.3]} rot={[0, 0, 0.04]} m={rust()} /><Stay s={s}><Inst name="old_gas_mask" list={L.mask} /><Inst name="SchoolChair_01" list={L.chair} /><Inst name="vintage_radio_transceiver" list={L.radio} /></Stay></>;
}
/** Модели Inst стоят в мировых координатах — вынимаем их из осей мизансцены */
function Stay({ s, children }: { s: WildScene; children: React.ReactNode }) { return <group rotation-y={-s.yaw}><group position={[-s.x, -s_y(s), -s.z]}>{children}</group></group>; }
function Pipes() {
  const geo = useMemo(() => { const p = [new THREE.Vector2(0.62, 0), new THREE.Vector2(0.8, 0), new THREE.Vector2(0.8, 1.5), new THREE.Vector2(0.62, 1.5), new THREE.Vector2(0.62, 0)]; return new THREE.LatheGeometry(p, 24).translate(0, -0.75, 0); }, []), m = useMemo(() => { const m = pbr('cracked_concrete_wall', 0.7).clone(); m.side = THREE.DoubleSide; return m; }, []);
  return <>{([[0, 0.78, 0, 0.1], [1.9, 0.78, 0.4, -0.15], [0.95, 2.1, 0.2, 0]] as const).map(([x, y, z, r], i) => <mesh key={i} geometry={geo} position={[x, y, z]} rotation={[Math.PI / 2, 0, r]} material={m} castShadow receiveShadow />)}<mesh geometry={geo} position={[-2.6, 0.6, 2.4]} rotation={[0.12, 0, 0.1]} material={m} castShadow receiveShadow />
    {/* в трубе кто-то жил */}<B s={[0.9, 0.12, 1.3]} at={[0, 0.24, 0]} m={leather} /><B s={[0.4, 0.16, 0.28]} at={[0, 0.36, -0.5]} m={plank()} /></>;
}
function Pylon() {
  const g = useMemo(() => { const p: THREE.BufferGeometry[] = [], bar = (a: THREE.Vector3, b: THREE.Vector3, w = 0.09) => { const l = a.distanceTo(b), q = new THREE.BoxGeometry(w, l, w); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); q.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); p.push(q); };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z); for (const x of [-1.6, 1.6]) { bar(V(x, -0.3, 0), V(x * 0.85, 3, 0.1), 0.16); bar(V(x, 0.2, 0), V(-x * 0.9, 2.6, 0.1)); }
    // ствол лежит: сечение сужается к вершине, поперёк — траверсы
    const at = (t: number) => ({ z: 1 + t * 17, w: 1.5 - t * 1.1, y: 0.1 + Math.sin(t * 3) * 0.12 }); for (let i = 0; i < 9; i++) { const a = at(i / 9), b = at((i + 1) / 9); for (const [sx, sy] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { bar(V(sx * a.w, a.y + sy * a.w * 1.6, a.z), V(sx * b.w, b.y + sy * b.w * 1.6, b.z), 0.12); bar(V(sx * a.w, a.y + sy * a.w * 1.6, a.z), V(-sx * b.w, b.y + sy * b.w * 1.6, b.z), 0.06); } for (const sx of [-1, 1]) bar(V(sx * a.w, a.y, a.z), V(sx * b.w, b.y + b.w * 1.6, b.z), 0.06); }
    for (const t of [0.6, 0.78, 0.95]) { const a = at(t); bar(V(-3, a.y + 0.5, a.z), V(3, a.y + 0.7, a.z), 0.12); } return mergeGeometries(p.map(q => q.toNonIndexed()))!; }, []);
  return <mesh geometry={g} material={rust()} castShadow receiveShadow />;
}
export function Scenes() {
  return <>{SCENES.map((s, i) => <group key={i} position={[s.x, s_y(s), s.z]} rotation-y={s.yaw}>{s.kind === 'stop' ? <Stop s={s} /> : s.kind === 'jam' ? <Jam s={s} /> : s.kind === 'chimneys' ? <Chimneys /> : s.kind === 'fence' ? <Fence /> : s.kind === 'tractor' ? <Tractor /> : s.kind === 'grave' ? <Grave s={s} /> : s.kind === 'pipes' ? <Pipes /> : <Pylon />}</group>)}</>;
}

// ——— воздух: пыль по ветру и перекати-поле ———
function Air() {
  const N = LOW ? 90 : 260, box = 44;
  const { pts, balls } = useMemo(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const g = new THREE.BufferGeometry(), p = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) p[i] = Math.random() * box; g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.09, transparent: true, opacity: 0.5, depthWrite: false })); pts.frustumCulled = false; pts.raycast = () => {};
    const tw: THREE.BufferGeometry[] = [], r = wildRng(6); for (let i = 0; i < 26; i++) tw.push(new THREE.TorusGeometry(0.28 + r() * 0.14, 0.007, 3, 14, 2.5 + r() * 3.4).rotateX(r() * 6).rotateY(r() * 6).rotateZ(r() * 6)); const tg = mergeGeometries(tw)!, tm = new THREE.MeshStandardMaterial({ color: '#8a6f4a', roughness: 1 });
    const balls = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(tg, tm); m.castShadow = true; m.raycast = () => {}; m.position.set(0, -99, 0); return m; }); return { pts, balls };
  }, []);
  const gust = useRef(0);
  useFrame(({ camera, clock }, dt) => {
    const on = levelAt(net.me.x) === 4; pts.visible = on; for (const b of balls) b.visible = on; if (!on) return; dt = Math.min(dt, 0.05);
    const t = clock.elapsedTime; gust.current = 1.6 + Math.max(0, Math.sin(t * 0.21) + Math.sin(t * 0.083 + 2)) * 2.2 + SKY.storm * 14; const w = SKY.gust = gust.current;
    const a = pts.geometry.attributes.position as THREE.BufferAttribute, P = a.array as Float32Array, o = [camera.position.x - box / 2, camera.position.y - 6, camera.position.z - box / 2], s = [box, 16, box];
    for (let i = 0; i < N; i++) { const k = i * 3; P[k] += w * dt * (0.7 + (i % 7) * 0.09); P[k + 1] += Math.sin(t * 0.9 + i) * dt * 0.35; P[k + 2] += Math.cos(t * 0.5 + i * 2) * dt * 0.4; for (let c = 0; c < 3; c++) P[k + c] = o[c] + ((P[k + c] - o[c]) % s[c] + s[c]) % s[c]; } a.needsUpdate = true;
    const pm = pts.material as THREE.PointsMaterial; pm.color.copy(SKY.horizon).lerp(SKY.light, 0.4); pm.opacity = 0.28 + SKY.storm * 0.5; pm.size = 0.07 + SKY.storm * 0.14;
    balls.forEach((b, i) => {
      const dx = b.position.x - net.me.x, dz = b.position.z - net.me.z; if (dx > 60 || Math.abs(dz) > 50 || dx < -75) { const z = net.me.z + (Math.random() - 0.5) * 70, x = net.me.x - 40 - Math.random() * 30; b.position.set(x, terrainAt(x, z) + 0.35, z); b.userData.v = 0.5 + Math.random() * 0.6; b.userData.h = 0; b.userData.vy = 0; }
      const v = w * b.userData.v, x = b.position.x + v * dt, z = b.position.z + Math.sin(t * 0.4 + i * 3) * 0.5 * dt, gy = terrainAt(x, z) + 0.36; if (contentDist(x, z) < 0.5) { b.position.x = net.me.x + 99; return; }
      b.userData.vy -= 7 * dt; let y = b.position.y + b.userData.vy * dt; if (y < gy) { y = gy; b.userData.vy = Math.random() < 0.12 ? 1 + v * 0.35 : 0; } b.position.set(x, y, z); b.rotation.z -= v * dt / 0.36; b.rotation.y = i;
    });
  });
  return <><primitive object={pts} />{balls.map((b, i) => <primitive key={i} object={b} />)}</>;
}

export function Wasteland() {
  useEffect(() => { (window as any).__ground = { GROUND, terrainAt, contentDist }; }, []);
  return <><Land /><Rocks /><Trees /><Poles /><Scatter /><Scenes /><Air /></>;
}
