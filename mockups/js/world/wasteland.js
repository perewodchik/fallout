// Пустошь: участок шоссе №7 у Солнечных Холмов на закате.
import * as THREE from 'three';
import { renderer, pbr, prop, propPick, loadGLTF, loadHDR, canvasTexture, rng, QUALITY } from '../core.js';

// ---------- рельеф ----------
const R = rng(77);
const perm = Array.from({ length: 512 }, () => R());
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const h = (a, b) => perm[(((a * 374761393) ^ (b * 668265263)) >>> 0) % 512];
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; };
export const roadX = z => 9 * Math.sin(z * 0.011) + 3 * Math.sin(z * 0.031);
// площадка строительства банды (лагерь у заправки): ровная земля, без кустов и камней
export const BUILD_ZONE = { x: roadX(-50) - 24, z: -50, half: 8 };
function zoneMask(x, z, margin = 4) {
  const dx = Math.max(0, Math.abs(x - BUILD_ZONE.x) - BUILD_ZONE.half), dz = Math.max(0, Math.abs(z - BUILD_ZONE.z) - BUILD_ZONE.half);
  return 1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dz), 0, margin);
}
let zoneBase = null;
export function height(x, z) {
  if (zoneBase === null) { zoneBase = 0; zoneBase = rawHeight(BUILD_ZONE.x, BUILD_ZONE.z); }
  return THREE.MathUtils.lerp(rawHeight(x, z), zoneBase - 0.15, zoneMask(x, z));
}
function rawHeight(x, z) {
  const dr = Math.abs(x - roadX(z));
  const flat = THREE.MathUtils.smoothstep(dr, 7, 26);
  const dist = Math.hypot(x, z);
  let h = (fbm(x * 0.012, z * 0.012) - 0.45) * 14 + (fbm(x * 0.05, z * 0.05) - 0.5) * 2.5;
  h += THREE.MathUtils.smoothstep(dist, 160, 420) * Math.pow(fbm(x * 0.006 + 5, z * 0.006), 2) * 120 * (1.0 - THREE.MathUtils.smoothstep(Math.abs(x + 60), 80, 200) * THREE.MathUtils.smoothstep(-z, 400, 520));   // столовые горы вдали, город в просвете
  return h * flat + (fbm(x * 0.2, z * 0.2) - 0.5) * 0.25 * THREE.MathUtils.smoothstep(dr, 6.5, 10);
}

const GROUND_GLSL = /* glsl */`
float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }
`;

function groundMaterial() {
  const mat = pbr('dry_ground_rocks', 1, { metalness: 0 }).clone();
  const sand = pbr('sand_01', 1, { metalness: 0 });
  mat.metalness = 0; mat.metalnessMap = null;
  const u = { uSand: { value: sand.map }, uSandN: { value: sand.normalMap } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vW; uniform sampler2D uSand; uniform sampler2D uSandN;\n' + GROUND_GLSL + sh.fragmentShader
      // текстуры в мировых координатах + анти-тайлинг (две шкалы) + песчаные пятна
      .replace('#include <map_fragment>', `
        vec2 wuv = vW.xz / 4.0;
        vec4 g1 = texture2D(map, wuv), g2 = texture2D(map, wuv * 0.23 + 0.37);
        float mixN = gn(vW.xz * 0.05);
        vec3 ground = mix(g1.rgb, g2.rgb, smoothstep(0.3, 0.7, mixN));
        vec3 sandC = texture2D(uSand, vW.xz / 3.0).rgb * vec3(1.05, 0.98, 0.9);
        float sandM = smoothstep(0.45, 0.7, gn(vW.xz * 0.018) * 0.8 + gn(vW.xz * 0.11) * 0.25);
        vec3 col = mix(ground, sandC, sandM);
        col *= 0.82 + 0.32 * gn(vW.xz * 0.004);
        diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.95;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vW.xz / 4.0).xyz * 2.0 - 1.0;
        mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);`)
      .replace('#include <aomap_fragment>', '');
  };
  mat.customProgramCacheKey = () => 'ground';
  return mat;
}

// ---------- инстансинг пропсов ----------
async function instanced(name, transforms, { pick, shadow = true } = {}) {
  const src = pick ? await propPick(name, pick) : await prop(name);
  src.updateMatrixWorld(true);
  const group = new THREE.Group();
  src.traverse(m => {
    if (!m.isMesh) return;
    const im = new THREE.InstancedMesh(m.geometry, m.material, transforms.length);
    const local = m.matrixWorld.clone();
    transforms.forEach((t, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(t, local)));
    im.castShadow = shadow; im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  });
  return group;
}
const T = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
const Ts = (x, y, z, ry, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

function scatter(n, seed, fn) { const r = rng(seed); const out = []; let guard = 0; while (out.length < n && guard++ < n * 20) { const m = fn(r); if (m) out.push(m); } return out; }
const offRoad = (x, z, min = 8) => Math.abs(x - roadX(z)) > min && zoneMask(x, z, 3) < 0.01;

// ---------- процедурные текстуры ----------
const grassTex = canvasTexture(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const r = rng(5);
  for (let i = 0; i < 70; i++) {
    const x = 20 + r() * (w - 40), lean = (r() - 0.5) * 60, hh = h * (0.45 + r() * 0.5);
    const c = ['#b89a5a', '#a88a4a', '#c9ae6e', '#8f7a46', '#7d7a4a'][Math.floor(r() * 5)];
    g.strokeStyle = c; g.lineWidth = 1.5 + r() * 2.5; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + lean * 0.3, h - hh * 0.6, x + lean, h - hh); g.stroke();
  }
});
const smokeTex = canvasTexture(128, 128, (g, w, h) => {
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64); grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
});

export function billboardTex() {
  return canvasTexture(1024, 448, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#f2d27c'); grd.addColorStop(1, '#e0874a');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b3a73'; g.font = '700 84px Oswald, Impact, sans-serif'; g.fillText('ВАШ ДОМ', 390, 150); g.fillText('ПОД КУПОЛОМ!', 390, 245);
    g.font = '400 34px Oswald, sans-serif'; g.fillText('Убежища «Купол-Строй» — места ещё есть*', 390, 325);
    g.font = '400 24px Oswald, sans-serif'; g.fillText('*мест нет с 2077 года', 390, 400);
    g.save(); g.translate(205, 225); g.strokeStyle = '#1b3a73'; g.lineWidth = 14;
    for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.ellipse(0, 0, 165, 58, 0, 0, 7); g.stroke(); g.restore(); }
    g.fillStyle = '#1b3a73'; g.beginPath(); g.arc(0, 0, 72, 0, 7); g.fill(); g.fillStyle = '#f2d27c';
    g.beginPath(); g.arc(-24, -14, 10, 0, 7); g.arc(24, -14, 10, 0, 7); g.fill(); g.strokeStyle = '#f2d27c'; g.lineWidth = 8; g.beginPath(); g.arc(0, 4, 34, 0.25, Math.PI - 0.25); g.stroke(); g.restore();
    // выгорание, грязь, дыры
    const r = rng(9);
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(70,45,20,${r() * 0.12})`; g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 4); }
    const dirt = g.createLinearGradient(0, h, 0, 0); dirt.addColorStop(0, 'rgba(80,50,20,0.55)'); dirt.addColorStop(0.5, 'rgba(80,50,20,0)'); g.fillStyle = dirt; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 25; i++) { g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 6, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(w, 0); g.lineTo(w - 160, 0); g.lineTo(w - 60, 120); g.lineTo(w, 190); g.fill();
  });
}

function signTex(text, bg, fg, w = 512, h = 128, font = 72) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `700 ${font}px Oswald, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
    const r = rng(text.length); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(60,35,15,${r() * 0.25})`; g.fillRect(r() * w, r() * h, 2 + r() * 8, 1 + r() * 3); }
  });
}

// ---------- постройки ----------
function shack(parent, x, z, ry, w = 4, d = 3.2, h = 2.6, seed = 1) {
  const g = new THREE.Group(); g.position.set(x, height(x, z) - 0.1, z); g.rotation.y = ry; parent.add(g);
  const iron = pbr('rusty_corrugated_iron', [w / 2, h / 2], { metalness: 0.6 });
  const ironD = pbr('rusty_corrugated_iron', [d / 2, h / 2], { metalness: 0.6 });
  const wall = (W, H, mat, px, pz, r) => { const m = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.06), mat); m.position.set(px, H / 2, pz); m.rotation.y = r; m.castShadow = m.receiveShadow = true; g.add(m); };
  wall(w, h, iron, 0, -d / 2, 0); wall(d, h, ironD, -w / 2, 0, Math.PI / 2); wall(d, h, ironD, w / 2, 0, Math.PI / 2);
  // фасад с дверным проёмом
  wall(w * 0.35, h, iron, -w * 0.325, d / 2, 0); wall(w * 0.35, h, iron, w * 0.325, d / 2, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 0.5, 0.06), iron); lintel.position.set(0, h - 0.25, d / 2); g.add(lintel);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.3, h - 0.5), new THREE.MeshBasicMaterial({ color: '#0b0907' })); dark.position.set(0, (h - 0.5) / 2, d / 2 - 0.4); g.add(dark);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.06, d + 0.9), pbr('rusty_corrugated_iron', [w / 2, d / 2], { metalness: 0.6 }));
  roof.position.set(0, h + 0.25, 0.1); roof.rotation.x = 0.16; roof.castShadow = roof.receiveShadow = true; g.add(roof);
  return g;
}

function ruin(parent, x, z, ry, w, h, d, seed) {
  const r = rng(seed);
  const g = new THREE.Group(); g.position.set(x, height(x, z) - 0.3, z); g.rotation.y = ry; parent.add(g);
  const conc = pbr('cracked_concrete_wall', [w / 4, h / 4], { metalness: 0 });
  const concD = pbr('cracked_concrete_wall', [d / 4, h / 4], { metalness: 0 });
  const piece = (W, H, D, px, py, pz, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // стены с «обгрызенным» верхом и оконными проёмами
  const floors = Math.max(1, Math.round(h / 3.2));
  for (const side of [0, 1, 2]) {
    const len = side === 0 ? w : d;
    const cols = Math.max(2, Math.round(len / 2.4));
    for (let c = 0; c < cols; c++) {
      const top = h * (0.35 + r() * 0.65);
      const cx = -len / 2 + (c + 0.5) * len / cols, cw = len / cols;
      for (let f = 0; f < floors; f++) {
        const y0 = f * 3.2; if (y0 > top) break;
        const segH = Math.min(3.2, top - y0);
        const win = r() < 0.7 && segH > 2.2;
        const mats = side === 0 ? conc : concD;
        if (win) { piece(cw, 1.0, 0.3, 0, y0 + 0.5, 0, mats); piece(cw, Math.max(0.1, segH - 2.3), 0.3, 0, y0 + 2.3 + (segH - 2.3) / 2, 0, mats); piece(0.5, 1.3, 0.3, -cw / 2 + 0.25, y0 + 1.65, 0, mats); piece(0.5, 1.3, 0.3, cw / 2 - 0.25, y0 + 1.65, 0, mats); }
        else piece(cw, segH, 0.3, 0, y0 + segH / 2, 0, mats);
        const added = g.children.slice(-(win ? 4 : 1));
        added.forEach(m => { if (side === 0) m.position.add(new THREE.Vector3(cx, 0, -d / 2)); else { const s = side === 1 ? -1 : 1; m.rotation.y = Math.PI / 2; const px = m.position.x; m.position.x = s * w / 2; m.position.z += px + cx; } });
      }
    }
  }
  // перекрытие и обломки
  piece(w * 0.7, 0.25, d * 0.6, -w * 0.12, 3.2, -d * 0.15, conc).rotation.z = 0.12;
  for (let i = 0; i < 8; i++) piece(0.4 + r() * 1.2, 0.3 + r() * 0.6, 0.4 + r() * 1.2, (r() - 0.5) * w, 0.2, (r() - 0.3) * d, conc).rotation.set(r(), r() * 3, r());
  return g;
}

async function gasStation(parent, x, z, ry) {
  const g = new THREE.Group(); g.position.set(x, height(x, z), z); g.rotation.y = ry; parent.add(g);
  const paint = pbr('painted_metal_shutter', [3, 1], { color: '#d8d2c0' });
  const rust = pbr('rusty_metal_02', [2, 2]);
  // навес-«тарелка»
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(7, 6.2, 0.7, 48), paint); canopy.position.y = 5.2; canopy.castShadow = canopy.receiveShadow = true; g.add(canopy);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(6.9, 0.12, 8, 64), new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.6 })); rim.rotation.x = Math.PI / 2; rim.position.y = 5.2; g.add(rim);
  for (const px of [-3, 3]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 5, 16), rust); c.position.set(px, 2.5, 0); c.castShadow = true; g.add(c); }
  // колонки
  const pumpTex = signTex('АТОМ', '#c0392b', '#f4ead0', 256, 128, 64);
  for (const px of [-1.6, 1.6]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.7, 0.5), [paint, paint, paint, paint, new THREE.MeshStandardMaterial({ map: pumpTex, roughness: 0.6 }), paint]);
    p.position.set(px, 0.85, 0.8); p.castShadow = true; g.add(p);
  }
  // бетонная площадка
  const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, 14), pbr('cracked_concrete_wall', [4, 3], { metalness: 0 })); pad.position.set(0, -0.1, 1); pad.receiveShadow = true; g.add(pad);
  // здание магазина
  const shop = new THREE.Mesh(new THREE.BoxGeometry(8, 3.4, 5), pbr('cracked_concrete_wall', [2, 1], { metalness: 0, color: '#d9cfbd' })); shop.position.set(0, 1.7, -7); shop.castShadow = shop.receiveShadow = true; g.add(shop);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.8), new THREE.MeshStandardMaterial({ color: '#202a2c', roughness: 0.1, metalness: 0.8 })); glass.position.set(0, 1.5, -4.49); g.add(glass);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), new THREE.MeshStandardMaterial({ map: signTex('АТОМ-ОЙЛ', '#1b3a73', '#f2c14e', 768, 160, 110), roughness: 0.6 })); sign.position.set(0, 3.0, -4.48); g.add(sign);
  // стела с атомом
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 10, 12), rust); pole.position.set(8, 5, 4); pole.castShadow = true; g.add(pole);
  const atom = new THREE.Group(); atom.position.set(8, 10.5, 4); g.add(atom);
  const neon = new THREE.MeshStandardMaterial({ color: '#7fe0ff', emissive: '#59d7ff', emissiveIntensity: 1.6, roughness: 0.4 });
  for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.06, 8, 48), neon); t.scale.set(1, 0.35, 1); t.rotation.set(Math.PI / 2, 0, i * Math.PI / 3); atom.add(t); }
  atom.add(new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 14), new THREE.MeshStandardMaterial({ color: '#ff5533', emissive: '#ff4422', emissiveIntensity: 2 })));
  return { group: g, atom };
}

// ---------- провода ЛЭП ----------
function wire(a, b, sag, mat, parent) {
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; pts.push(p); }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.018, 4), mat); parent.add(m);
}

/** Построить пустошь. Возвращает { scene, update(t, dt), sun, spots } */
export async function buildWasteland() {
  const scene = new THREE.Scene();
  const hdr = await loadHDR('hdri/wasteland_clouds_puresky_2k.hdr');
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = hdr; scene.environment = hdr;
  scene.backgroundIntensity = 0.9; scene.environmentIntensity = 0.55;
  scene.backgroundRotation.y = 0; scene.environmentRotation.y = 0;
  scene.fog = new THREE.FogExp2('#b9a58c', 0.0048);

  // солнце: азимут совпадает с HDRI, высота чуть поднята ради читаемых теней
  const sunDir = new THREE.Vector3(0.80, 0.30, 0.58).normalize();
  const sun = new THREE.DirectionalLight('#ffd2a0', 3.4);
  sun.position.copy(sunDir).multiplyScalar(80); sun.castShadow = true;
  sun.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#b8c4d8', '#6b5238', 0.35));

  // земля
  const SIZE = 1300, SEG = 340;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, groundMaterial()); ground.receiveShadow = true; scene.add(ground);

  // дорога-лента
  const roadMat = pbr('road_damaged', 1, { metalness: 0 }); roadMat.metalness = 0; roadMat.metalnessMap = null;
  const shoulderMat = pbr('sand_01', 1, { metalness: 0, color: '#a89478' }); shoulderMat.metalnessMap = null; shoulderMat.metalness = 0;
  const ribbon = (width, y, mat, uScale) => {
    const zs = []; for (let z = 120; z >= -420; z -= 2) zs.push(z);
    const verts = [], uvs = [], idx = [];
    zs.forEach((z, i) => {
      const cx = roadX(z);
      for (const s of [-1, 1]) { verts.push(cx + s * width / 2, y, z); uvs.push((s + 1) / 2 * uScale, -z / width * uScale); }
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
  };
  ribbon(13, 0.02, shoulderMat, 2);
  ribbon(8.5, 0.05, roadMat, 1);
  // разметка: выцветшая жёлтая прерывистая
  const lineMat = new THREE.MeshStandardMaterial({ color: '#c9a64a', roughness: 0.9, transparent: true, opacity: 0.55 });
  for (let z = 100; z > -400; z -= 9) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 4), lineMat); m.rotation.x = -Math.PI / 2; m.position.set(roadX(z), 0.06, z); scene.add(m); }

  const world = new THREE.Group(); scene.add(world);
  const at = (x, z) => height(x, z);

  // ЛЭП вдоль дороги + провисающие провода
  const poleTs = [];
  for (let z = 60; z > -380; z -= 32) { const x = roadX(z) - 10; poleTs.push({ x, z, y: at(x, z) - 0.2, r: (z % 3) * 0.02 }); }
  world.add(await instanced('modular_electricity_poles', poleTs.map(p => T(p.x, p.y, p.z, Math.PI / 2, 1.15, 0, p.r)), { pick: ['preset_01_pole'] }));
  const wireMat = new THREE.MeshStandardMaterial({ color: '#1a1714', roughness: 0.8 });
  const poleBox = new THREE.Box3().setFromObject(await propPick('modular_electricity_poles', ['preset_01_pole']));
  const topY = poleBox.max.y * 1.15 - 0.35;
  for (let i = 1; i < poleTs.length; i++) for (const off of [-0.9, 0, 0.9]) {
    const a = poleTs[i - 1], b = poleTs[i];
    wire(new THREE.Vector3(a.x, a.y + topY, a.z + off), new THREE.Vector3(b.x, b.y + topY, b.z + off), 1.2, wireMat, world);
  }

  // валуны, деревья, кусты, ветки (инстансы)
  const rocks = scatter(90, 11, r => { const x = (r() - 0.5) * 420, z = 60 - r() * 420; if (!offRoad(x, z, 12)) return null; const s = 0.4 + Math.pow(r(), 3) * 3.2; return T(x, at(x, z) - s * 0.25, z, r() * 6.3, s); });
  world.add(await instanced('namaqualand_boulder_02', rocks.slice(0, 45)));
  world.add(await instanced('namaqualand_boulder_05', rocks.slice(45)));
  const trees = scatter(40, 12, r => { const x = (r() - 0.5) * 300, z = 40 - r() * 320; if (!offRoad(x, z, 9)) return null; const s = 1.6 + r() * 1.6; return T(x, at(x, z) - 0.1, z, r() * 6.3, s, (r() - 0.5) * 0.25, (r() - 0.5) * 0.25); });
  world.add(await instanced('dead_quiver_trunk', trees));
  const logs = scatter(16, 13, r => { const x = (r() - 0.5) * 200, z = 30 - r() * 200; if (!offRoad(x, z, 8)) return null; return T(x, at(x, z) - 0.05, z, r() * 6.3, 0.8 + r() * 0.5); });
  world.add(await instanced('dead_tree_trunk_02', logs));
  const shrubT = scatter(Math.round(900 * QUALITY.foliage), 14, r => { const x = (r() - 0.5) * 260, z = 50 - r() * 280; if (!offRoad(x, z, 6)) return null; return T(x, at(x, z) - 0.05, z, r() * 6.3, 1.5 + r() * 2.5); });
  world.add(await instanced('shrub_04', shrubT, { shadow: false }));
  const bushT = scatter(160, 15, r => { const x = (r() - 0.5) * 220, z = 40 - r() * 220; if (!offRoad(x, z, 7)) return null; return T(x, at(x, z) - 0.1, z, r() * 6.3, 0.9 + r() * 0.8); });
  world.add(await instanced('wild_rooibos_bush', bushT, { pick: ['wild_rooibos_bush_a'] }));
  const branchT = scatter(120, 16, r => { const x = (r() - 0.5) * 120, z = 30 - r() * 140; if (!offRoad(x, z, 5)) return null; return T(x, at(x, z) + 0.02, z, r() * 6.3, 1 + r()); });
  world.add(await instanced('dry_branches_medium_01', branchT, { shadow: false }));

  // сухая трава — инстансы перекрещенных карточек
  {
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    const g2 = g.clone().rotateY(Math.PI / 2);
    const merged = new THREE.BufferGeometry();
    const p1 = g.attributes.position.array, p2 = g2.attributes.position.array;
    merged.setAttribute('position', new THREE.Float32BufferAttribute([...p1, ...p2], 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute([...g.attributes.uv.array, ...g2.attributes.uv.array], 2));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(16 * 3).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    merged.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);
    const mat = new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: '#f0dcae' });
    const pts = scatter(Math.round(6000 * QUALITY.foliage), 17, r => { const x = (r() - 0.5) * 170, z = 40 - r() * 170; if (!offRoad(x, z, 6.5)) return null; if (r() > 0.25 + 0.75 * Math.pow(vnoise(x * 0.06, z * 0.06), 2)) return null; const s = 0.28 + r() * 0.3; return Ts(x, at(x, z) - 0.03, z, r() * 6.3, s * 1.6, s, s * 1.6); });
    const im = new THREE.InstancedMesh(merged, mat, pts.length); pts.forEach((m, i) => im.setMatrixAt(i, m)); im.receiveShadow = true; world.add(im);
  }

  // постройки
  const rx = z => roadX(z);
  shack(world, rx(-14) - 17, -14, 0.5, 4.5, 3.5, 2.7, 1);
  shack(world, rx(-22) - 23, -22, 1.2, 3.6, 3, 2.4, 2);
  shack(world, rx(-60) + 22, -60, -0.9, 5, 4, 2.8, 3);
  ruin(world, rx(-75) - 26, -75, 0.2, 12, 9, 8, 4);
  ruin(world, rx(-120) + 30, -120, -0.3, 16, 13, 10, 5);
  ruin(world, rx(-160) - 34, -160, 0.4, 10, 7, 9, 6);
  const station = await gasStation(world, rx(-42) + 17, -42, -Math.PI / 2 + 0.1);
  // далёкий город-силуэт
  {
    const r = rng(21); const conc = pbr('cracked_concrete_wall', [2, 5], { metalness: 0, color: '#bfb3a0' });
    for (let i = 0; i < 38; i++) {
      const x = -200 + r() * 330, z = -540 - r() * 70, w = 12 + r() * 20, h = 14 + Math.pow(r(), 2) * 55, d = 10 + r() * 20;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), conc); m.position.set(x, h / 2 - 4, z); world.add(m);
      if (r() < 0.6) { const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 4 + r() * 10, d * 0.6), conc); top.position.set(x + (r() - 0.5) * w * 0.4, m.position.y + h / 2 + 2, z); top.rotation.z = (r() - 0.5) * 0.3; world.add(top); }
    }
  }
  // билборд
  {
    const bx = rx(-30) + 9, bz = -30;
    const g = new THREE.Group(); g.position.set(bx, at(bx, bz), bz); g.rotation.y = -0.35; world.add(g);
    const postMat = pbr('rusty_metal_02', [1, 4]);
    for (const px of [-3.4, 3.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.2, 0.28), postMat); p.position.set(px, 3.6, 0); p.castShadow = true; g.add(p); }
    const back = new THREE.Mesh(new THREE.BoxGeometry(9.4, 4.3, 0.12), pbr('rusty_metal_02', [3, 1.5])); back.position.set(0, 6, -0.08); back.castShadow = true; g.add(back);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 4.1), new THREE.MeshStandardMaterial({ map: billboardTex(), transparent: true, roughness: 0.85 })); face.position.set(0, 6, 0.0); g.add(face);
  }
  // пропсы у дороги
  const place = async (name, x, z, ry = 0, s = 1, dy = 0) => { const o = await prop(name); o.position.set(x, at(x, z) + dy, z); o.rotation.y = ry; o.scale.setScalar(s); world.add(o); return o; };
  const pickPlace = async (name, nodes, x, z, ry = 0, s = 1, dy = 0) => { const o = await propPick(name, nodes); o.position.set(x, at(x, z) + dy, z); o.rotation.y = ry; o.scale.setScalar(s); world.add(o); return o; };
  const cars = [];
  await Promise.all([
    place('covered_car', rx(-8) + 6.6, -8, 0.25).then(o => cars.push(o)),
    place('covered_car', rx(-26) - 5.5, -26, 2.7).then(o => cars.push(o)),
    place('covered_car', rx(-50) + 5.8, -50, -0.4).then(o => { o.rotation.z = 0.12; cars.push(o); }),
    place('covered_car', rx(-95) - 6, -95, 1.6),
    place('concrete_road_barrier', rx(-36) - 2.5, -36, 0.1), place('concrete_road_barrier', rx(-36) - 0.8, -36.3, -0.1), place('concrete_road_barrier', rx(-36) + 1.2, -35.6, 0.3),
    place('Barrel_01', rx(-6) - 5.5, -6, 0.3), place('Barrel_01', rx(-6) - 6.2, -5.2, 1.5), place('barrel_03', rx(-6) - 5.1, -4.6, 2.2),
    place('Barrel_01', rx(-6) - 6.9, -6.3, 0, 1, 0.3).then(o => { o.rotation.set(Math.PI / 2, 0.4, 0); o.position.y += 0.05; }),
    place('old_tyre', rx(-10) + 4.6, -10, 0, 1, 0.05).then(o => o.rotation.x = Math.PI / 2),
    place('old_tyre', rx(-10) + 4.9, -10.6, 0, 1, 0.2).then(o => o.rotation.set(Math.PI / 2, 0, 0.4)),
    place('rusted_wheel_rim_01', rx(-12) + 3.8, -12, 0, 1, 0.03).then(o => o.rotation.x = Math.PI / 2 - 0.1),
    pickPlace('old_military_crate', ['old_military_crate_a', 'old_military_crate_lid_a', 'old_military_crate_latch_a', 'old_military_crate_loop_a'], rx(-3) - 4.5, -3, 0.6),
    place('wooden_military_crate', rx(-17) - 13, -17, 0.8), place('metal_jerrycan', rx(-4) - 4, -4.6, 1.2),
    pickPlace('metal_trash_can', ['metal_trash_can_rust', 'metal_trash_can_rust_handle_left', 'metal_trash_can_rust_handle_right'], rx(-15) - 14.2, -12.6, 0.4),
    pickPlace('fire_hydrant', ['fire_hydrant_aged', 'fire_hydrant_cap_01_aged', 'fire_hydrant_cap_02_aged', 'fire_hydrant_cap_03_aged', 'fire_hydrant_chain_aged'], rx(-20) + 5, -20, 0.3),
    place('utility_box_01', rx(-24) - 8.6, -24, 0.5), place('street_lamp_01', rx(-44) + 6, -44, 0), place('portable_generator', rx(-18) - 15.4, -16.2, 2.1),
    place('wooden_picnic_table', rx(-20) - 18.5, -19, 0.9), place('propane_tank', rx(-14) - 14.4, -15.6, 0),
  ]);
  // забор
  for (let i = 0; i < 6; i++) { const z = -8 - i * 2.5, x = rx(z) - 21; await pickPlace('modular_chainlink_fence', ['modular_chainlink_fence'], x, z, Math.PI / 2 + 0.05, 1.0, -0.05); }

  // радиоактивная лужа и свечение
  const rad = new THREE.Group(); rad.position.set(rx(-6) - 6.0, at(rx(-6) - 6, -6) + 0.03, -7.2); world.add(rad);
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshStandardMaterial({ color: '#3dbb2a', emissive: '#7cff4f', emissiveIntensity: 1.4, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 }));
  puddle.rotation.x = -Math.PI / 2; puddle.scale.set(1, 0.7, 1); rad.add(puddle);
  const radLight = new THREE.PointLight('#7cff4f', 8, 9, 2); radLight.position.y = 0.8; rad.add(radLight);

  // костёр у лачуг
  const fire = new THREE.Group(); const fx = rx(-18) - 15.6, fz = -18.8; fire.position.set(fx, at(fx, fz), fz); world.add(fire);
  const logMat = pbr('rusty_metal_02', 1, { color: '#3a2a1c', metalness: 0 });
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 8), logMat); l.rotation.set(Math.PI / 2 - 0.4, i * 1.26, 0); l.position.y = 0.15; fire.add(l); }
  const flameMat = new THREE.MeshBasicMaterial({ map: smokeTex, color: '#ff9a3c', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = []; for (let i = 0; i < 6; i++) { const f = new THREE.Sprite(flameMat.clone()); f.scale.set(0.6, 0.9, 1); fire.add(f); flames.push(f); }
  const fireLight = new THREE.PointLight('#ff8a3c', 14, 12, 2); fireLight.position.y = 0.8; fire.add(fireLight);
  const smokeMat = new THREE.SpriteMaterial({ map: smokeTex, color: '#6b625a', transparent: true, opacity: 0.25, depthWrite: false });
  const smoke = []; for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(smokeMat.clone()); fire.add(s); smoke.push(s); }

  // пыль в воздухе
  const dustN = QUALITY.dust, dustPos = new Float32Array(dustN * 3), dr = rng(31);
  for (let i = 0; i < dustN; i++) { dustPos[i * 3] = (dr() - 0.5) * 80; dustPos[i * 3 + 1] = dr() * 8; dustPos[i * 3 + 2] = 10 - dr() * 70; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: smokeTex, size: 0.09, color: '#f3dcb5', transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(dust);

  return {
    scene, sun, station, cars, groundMesh: ground,
    spots: { crate: new THREE.Vector3(rx(-3) - 4.5, 0, -3), rad: rad.position.clone(), fire: fire.position.clone() },
    update(t, dt) {
      flames.forEach((f, i) => { const k = (t * 1.6 + i / flames.length) % 1; f.position.set(Math.sin(i * 2.1 + t * 3) * 0.12, 0.2 + k * 0.9, Math.cos(i * 1.7 + t * 2.6) * 0.12); f.scale.set(0.55 * (1 - k * 0.6), 0.8 * (1 - k * 0.5), 1); f.material.opacity = 0.9 * (1 - k); });
      fireLight.intensity = 12 + Math.sin(t * 13) * 2 + Math.sin(t * 7.3) * 2;
      smoke.forEach((s, i) => { const k = (t * 0.12 + i / smoke.length) % 1; s.position.set(Math.sin(i) * 0.3 + k * 2.2, 1 + k * 7, Math.cos(i) * 0.3 + k * 0.8); s.scale.setScalar(0.6 + k * 3.5); s.material.opacity = 0.32 * (1 - k); });
      radLight.intensity = 7 + Math.sin(t * 2.2) * 2;
      station.atom.rotation.y = t * 0.6;
      const p = dust.geometry.attributes.position;
      for (let i = 0; i < dustN; i++) { let x = p.getX(i) + dt * 1.1, y = p.getY(i) + Math.sin(t + i) * dt * 0.08; if (x > 40) x -= 80; p.setXY(i, x, y); }
      p.needsUpdate = true;
    },
  };
}
