import * as THREE from 'three';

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
export function pbr(name: string, tile = 2, o: { color?: string; metal?: number; rough?: number } = {}) {
  const key = `${name}:${tile}:${JSON.stringify(o)}`;
  if (pbrCache.has(key)) return pbrCache.get(key)!;
  const load = (s: string, srgb = false) => tiled(`${name}_${s}`, tile, srgb);
  const arm = load('arm');
  const m = new THREE.MeshStandardMaterial({ map: load('Diffuse', true), normalMap: load('nor_gl'), roughnessMap: arm, metalnessMap: o.metal ? arm : null, aoMap: arm,
    color: o.color ?? '#ffffff', metalness: o.metal ?? 0, roughness: o.rough ?? 1 });
  pbrCache.set(key, m); return m;
}

/** Коробка с UV в метрах: текстура не растягивается на длинных стенах */
export function meterBox(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // +x −x +y −y +z −z
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]); }
  g.setAttribute('uv1', uv.clone());
  return g;
}
