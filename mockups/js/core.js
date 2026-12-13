// Ядро макета: рендерер, загрузчики, кэш ассетов, PBR-материалы.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const ASSETS = new URL('../assets/', import.meta.url).href;

// Пресеты качества: ?q=low|medium|high или выбор в навигаторе макета (сохраняется в localStorage)
const Q_PRESETS = {
  low: { name: 'Низкое', pixelRatio: 1, shadows: false, shadowMap: 1024, foliage: 0.3, bloom: false, dust: 300 },
  medium: { name: 'Среднее', pixelRatio: 1.25, shadows: true, shadowMap: 2048, foliage: 0.6, bloom: true, dust: 800 },
  high: { name: 'Высокое', pixelRatio: 1.75, shadows: true, shadowMap: 4096, foliage: 1, bloom: true, dust: 1400 },
};
const qKey = new URLSearchParams(location.search).get('q') || localStorage.getItem('db-quality') || 'high';
export const QUALITY = { key: Q_PRESETS[qKey] ? qKey : 'high', ...(Q_PRESETS[qKey] || Q_PRESETS.high), presets: Q_PRESETS };
export function setQuality(k) { localStorage.setItem('db-quality', k); const u = new URL(location.href); u.searchParams.delete('q'); location.href = u.href; }

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY.pixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = QUALITY.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const cache = new Map();

export const progress = { total: 0, done: 0, onChange: () => {} };
function track(p) {
  progress.total++; progress.onChange();
  return p.finally(() => { progress.done++; progress.onChange(); });
}

export function loadGLTF(path) {
  if (!cache.has(path)) cache.set(path, track(gltfLoader.loadAsync(ASSETS + path)));
  return cache.get(path);
}

/** Модель-пропс: тени включены, возвращает клон сцены. */
export async function prop(name) {
  const g = await loadGLTF(`props/${name}.glb`);
  const o = g.scene.clone(true);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return o;
}

/** PBR-набор текстур Poly Haven (diffuse / normal / arm). */
export function pbr(name, repeat = 1, opts = {}) {
  const [rx, ry] = Array.isArray(repeat) ? repeat : [repeat, repeat];
  const key = `pbr:${name}:${rx}x${ry}:${JSON.stringify(opts)}`;
  if (cache.has(key)) return cache.get(key);
  const load = (suffix, srgb) => {
    const t = texLoader.load(`${ASSETS}tex/${name}_${suffix}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const arm = load('arm');
  const mat = new THREE.MeshStandardMaterial({
    map: load('Diffuse', true), normalMap: load('nor_gl'), roughnessMap: arm, metalnessMap: arm, aoMap: arm,
    metalness: opts.metalness ?? 1, roughness: 1, color: opts.color ?? 0xffffff, ...opts.extra,
  });
  cache.set(key, mat);
  return mat;
}

export function loadHDR(path) {
  if (!cache.has(path)) cache.set(path, track(new RGBELoader().loadAsync(ASSETS + path)));
  return cache.get(path);
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Детерминированный ГПСЧ — сцены одинаковые при каждой загрузке. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Взять из набора-«кита» отдельные узлы по именам; результат отцентрован по X/Z и стоит на y=0. */
export async function propPick(name, names, { center = true } = {}) {
  const g = await loadGLTF(`props/${name}.glb`);
  const out = new THREE.Group();
  for (const n of names) {
    const src = g.scene.getObjectByName(n);
    if (!src) { console.warn('нет узла', name, n); continue; }
    const c = src.clone(true);
    src.updateWorldMatrix(true, false);
    c.applyMatrix4(src.parent.matrixWorld);
    out.add(c);
  }
  out.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  if (center) {
    const b = new THREE.Box3().setFromObject(out), c = b.getCenter(new THREE.Vector3());
    out.children.forEach(ch => ch.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)));
  }
  const wrap = new THREE.Group(); wrap.add(out); return wrap;
}
