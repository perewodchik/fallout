import * as THREE from 'three';
import { wear, WEAR_OF, type WearKind } from './style/wear';

const ASSETS = `${import.meta.env.BASE_URL}assets/`;
const texLoader = new THREE.TextureLoader();

// ——— материалы: PBR-наборы Poly Haven; UV у наших коробок — в метрах, tile — метров на повтор ———
// Картинка грузится в видеокарту один раз: цвета и размеры плитки — это материалы и копии с общим источником. Раньше каждый вариант
// вёз свою копию 1024×1024 — две тысячи загрузок и лишние десятки секунд на входе.
const bases = new Map<string, { t: THREE.Texture; ready: boolean; wait: THREE.Texture[] }>(), tiles = new Map<string, THREE.Texture>();
function tiled(file: string, tile: number, srgb: boolean) {
  const key = `${file}:${tile}:${srgb}`, hit = tiles.get(key); if (hit) return hit;
  let b = bases.get(file); if (!b) { const n = { t: null as unknown as THREE.Texture, ready: false, wait: [] as THREE.Texture[] }; n.t = texLoader.load(`${ASSETS}tex/${file}.webp`, () => { n.ready = true; n.wait.forEach(t => t.version++); n.wait = []; }); bases.set(file, b = n); }
  const t = b.t.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / tile, 1 / tile); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (b.ready) t.version = 1; else { t.version = 0; b.wait.push(t); }   // version копии, а не needsUpdate: тот перезалил бы общий источник
  tiles.set(key, t); return t;
}
const pbrCache = new Map<string, THREE.MeshStandardMaterial>();
export function pbr(name: string, tile = 2, o: { color?: string; metal?: number; rough?: number; /** UV в метрах из координат самой модели — см. projectMeters */ proj?: boolean; /** 0..1: доля узора текстуры; меньше — пятна мягче, остаётся средний тон (см. softenMap) */ soft?: number;
  /** слой износа (style/wear.ts): по умолчанию — по имени набора; false — без износа */ wear?: WearKind | false } = {}) {
  const key = `${name}:${tile}:${JSON.stringify(o)}`;
  if (pbrCache.has(key)) return pbrCache.get(key)!;
  const load = (s: string, srgb = false) => tiled(`${name}_${s}`, tile, srgb);
  const arm = load('arm');
  const m = new THREE.MeshStandardMaterial({ map: load('Diffuse', true), normalMap: load('nor_gl'), roughnessMap: arm, metalnessMap: o.metal ? arm : null, aoMap: arm,
    color: o.color ?? '#ffffff', metalness: o.metal ?? 0, roughness: o.rough ?? 1 });
  if (o.soft !== undefined) { m.normalScale.setScalar(0.4 + 0.6 * o.soft); softenMap(m, o.soft); }
  if (o.proj) projectMeters(m);
  const w = o.wear === undefined ? WEAR_OF[name] : o.wear; if (w) wear(m, w);
  pbrCache.set(key, m); return m;
}

/** Плитка pbr() задана в метрах, а у обычных <boxGeometry>/<cylinderGeometry> UV идут 0..1 на всю деталь:
 *  на башне в 25 м одна текстура растягивалась в пятна по 9 м, на дощечке сжималась в кашу (#068). Здесь UV
 *  считаются в шейдере из координат модели по главной оси нормали — как у meterBox, так что meterBox не меняется.
 *  Для любой формы, без правки сотни мест. Статика из Build (Vault.tsx) это не включает: у неё UV уже в метрах. */
export function projectMeters(m: THREE.Material) {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  const uvRe = /\b(MAP_UV|NORMALMAP_UV|AOMAP_UV|ROUGHNESSMAP_UV|METALNESSMAP_UV|EMISSIVEMAP_UV)\b/g;
  m.onBeforeCompile = (sh, r) => {
    before(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>',
      'vec3 mAbsN = abs( normal ); vec2 meterUv = mAbsN.y > max( mAbsN.x, mAbsN.z ) ? position.xz : ( mAbsN.x > mAbsN.z ? position.zy : position.xy );\n'
      + THREE.ShaderChunk.uv_vertex.replace(uvRe, 'meterUv'));
  };
  m.customProgramCacheKey = () => key() + ':meters';
}

/** Мягкая текстура: облупленная штукатурка cracked_concrete_wall контрастна, и на больших плоскостях (остановка, стены)
 *  тёмные пятна читались камуфляжем (#060). Цвет текселя сводится к среднему тону всей картинки (верхний мип-уровень),
 *  от узора остаётся доля k: стена выглядит крашеной и выгоревшей, а не пятнистой. */
export function softenMap(m: THREE.Material, k: number) {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    before(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  vec3 softMean = textureLod( map, vMapUv, 12.0 ).rgb;
  sampledDiffuseColor.rgb = mix( softMean, sampledDiffuseColor.rgb, ${k.toFixed(2)} );
  diffuseColor *= sampledDiffuseColor;
#endif`);
  };
  m.customProgramCacheKey = () => key() + ':soft' + k.toFixed(2);
}

/** Коробка с UV в метрах: текстура не растягивается на длинных стенах */
export function meterBox(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // +x −x +y −y +z −z
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]); }
  g.setAttribute('uv1', uv.clone());
  return g;
}
