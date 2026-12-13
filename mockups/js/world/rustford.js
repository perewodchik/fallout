// Ржавый Брод — хаб на разрушенном мосту через реку Медянку: рынок на настиле, баржи с лачугами, салун, гирлянды.
// Описание локации — docs/locations/rustford.md
import * as THREE from 'three';
import { pbr, prop, propPick, loadHDR, canvasTexture, rng, QUALITY } from '../core.js';

const DECK_Y = 6, DECK_W = 14;

function sign(text, { bg = '#2a1b10', fg = '#f2c14e', w = 768, h = 192, font = 110, glow = false } = {}) {
  return canvasTexture(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.font = `700 ${font}px Oswald, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (glow) { g.shadowColor = fg; g.shadowBlur = 22; }
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 6);
    const r = rng(text.length * 7); g.shadowBlur = 0;
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(30,18,8,${r() * 0.3})`; g.fillRect(r() * w, r() * h, 2 + r() * 9, 1 + r() * 3); }
  });
}
function awningTex(c1, c2) {
  return canvasTexture(256, 256, g => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * 32, 0, 32, 256); }
    const r = rng(c1.length); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(60,40,20,${r() * 0.25})`; g.fillRect(r() * 256, r() * 256, 3 + r() * 10, 2 + r() * 6); } });
}
const box = (w, h, d, m, x, y, z, parent) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };

function shackAt(parent, x, y, z, ry, w = 4, d = 3.2, h = 2.6, roofColor) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const iron = pbr('rusty_corrugated_iron', [w / 2, h / 2], { metalness: 0.6 }), ironD = pbr('rusty_corrugated_iron', [d / 2, h / 2], { metalness: 0.6 });
  box(w, h, 0.06, iron, 0, h / 2, -d / 2, g); box(0.06, h, d, ironD, -w / 2, h / 2, 0, g); box(0.06, h, d, ironD, w / 2, h / 2, 0, g);
  box(w * 0.35, h, 0.06, iron, -w * 0.325, h / 2, d / 2, g); box(w * 0.35, h, 0.06, iron, w * 0.325, h / 2, d / 2, g); box(w * 0.3, 0.5, 0.06, iron, 0, h - 0.25, d / 2, g);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.3, h - 0.5), new THREE.MeshBasicMaterial({ color: '#120d08' })); dark.position.set(0, (h - 0.5) / 2, d / 2 - 0.3); g.add(dark);
  const roof = box(w + 0.6, 0.06, d + 0.9, pbr('rusty_corrugated_iron', [w / 2, d / 2], { metalness: 0.6, color: roofColor || '#ffffff' }), 0, h + 0.25, 0.1, g); roof.rotation.x = 0.16;
  // тёплый свет в окне-двери
  const l = new THREE.PointLight('#ffb36b', 3, 5, 2); l.position.set(0, 1.4, d / 2 - 0.6); g.add(l);
  return g;
}

function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#2b3a33', roughness: 0.12, metalness: 0.35 });
  const u = { uTime: { value: 0 } };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = u.uTime;
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position,1.)).xyz;');
    sh.fragmentShader = 'varying vec3 vW; uniform float uTime;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec2 p = vW.xz;
      float dx = 0.06 * cos(p.x * 0.35 + uTime * 0.9) + 0.04 * cos(p.x * 0.9 + p.y * 0.4 + uTime * 1.7) + 0.02 * cos(p.y * 2.1 - uTime * 2.3);
      float dz = 0.05 * cos(p.y * 0.3 + uTime * 0.7) + 0.04 * cos(p.y * 1.1 - p.x * 0.3 + uTime * 1.3) + 0.02 * cos(p.x * 2.4 + uTime * 2.0);
      normal = normalize((viewMatrix * vec4(normalize(vec3(-dx, 1.0, -dz)), 0.0)).xyz);`);
  };
  m.userData.u = u; return m;
}

/** Построить Ржавый Брод. Возвращает { scene, update(t, dt), spots } */
export async function buildRustford() {
  const scene = new THREE.Scene();
  const hdr = await loadHDR('hdri/wasteland_clouds_puresky_2k.hdr');
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = hdr; scene.environment = hdr; scene.backgroundIntensity = 0.35; scene.environmentIntensity = 0.22;
  scene.backgroundRotation.y = 2.2; scene.environmentRotation.y = 2.2;
  scene.fog = new THREE.FogExp2('#3d3129', 0.0045);
  const sunDir = new THREE.Vector3(0.75, 0.28, -0.35).normalize();
  const sun = new THREE.DirectionalLight('#ff9a5a', 1.6); sun.position.copy(sunDir).multiplyScalar(80); sun.castShadow = QUALITY.shadows;
  sun.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap); Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 200 }); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target); sun.target.position.set(0, DECK_Y, -10);
  scene.add(new THREE.HemisphereLight('#7a88a8', '#3a2a1c', 0.22));

  // река и берега
  const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), waterMaterial()); water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);
  const bank = pbr('dry_ground_rocks', [30, 10], { metalness: 0 }); bank.metalnessMap = null; bank.metalness = 0;
  for (const s of [-1, 1]) { const b = box(400, 10, 120, bank, 0, 1, s * 140, scene); b.rotation.x = s * 0.04; }
  for (const s of [-1, 1]) for (let i = 0; i < 14; i++) { const r = rng(i * 3 + (s > 0 ? 1 : 0)); const hgt = 6 + r() * 26; box(12 + r() * 20, hgt, 10 + r() * 14, pbr('cracked_concrete_wall', [2, 4], { metalness: 0, color: '#a89a88' }), -180 + i * 28 + r() * 8, hgt / 2 + 3, s * (110 + r() * 40), scene); }

  const root = new THREE.Group(); scene.add(root);
  // настил моста, опоры, перила
  const concrete = pbr('cracked_concrete_wall', [2, 14], { metalness: 0, color: '#c9bfae' });
  box(DECK_W, 0.8, 70, concrete, 0, DECK_Y - 0.4, 0, root);
  box(DECK_W, 0.8, 40, concrete, 0, DECK_Y - 0.4, -62, root);
  const planks = pbr('weathered_planks', [1, 3], { metalness: 0 }); planks.metalnessMap = null;
  for (let i = 0; i < 9; i++) { const p = box(DECK_W * 0.55, 0.12, 0.6, planks, (i % 2) * 0.4 - 0.2, DECK_Y - 0.05, -37.5 - i * 0.68, root); p.rotation.y = (i % 3 - 1) * 0.04; }   // пролом, заложенный досками
  for (const z of [-60, -30, 0, 28]) for (const x of [-5, 5]) box(2.2, DECK_Y, 2.2, concrete, x, DECK_Y / 2 - 0.4, z, root);
  const rust = pbr('rusty_metal_02', [0.3, 1.5]), railM = pbr('rusty_metal_02', [10, 0.2]);
  const posts = [];
  for (const s of [-1, 1]) { for (let z = 33; z > -80; z -= 3.5) { if (z < -34 && z > -42) continue; box(0.12, 1.1, 0.12, rust, s * (DECK_W / 2 - 0.1), DECK_Y + 0.55, z, root); posts.push([s, z]); }
    box(0.08, 0.08, 68, railM, s * (DECK_W / 2 - 0.1), DECK_Y + 1.05, -1, root); }

  // ворота из двух автобусов
  const busM = pbr('rusty_metal_02', [3, 1], { color: '#e8c45a' }), glass = new THREE.MeshStandardMaterial({ color: '#141a1c', roughness: 0.2, metalness: 0.6 });
  for (const s of [-1, 1]) { const b = new THREE.Group(); b.position.set(s * 4.3, DECK_Y, 30); b.rotation.y = s * 0.12; root.add(b);
    box(2.5, 2.8, 9, busM, 0, 1.6, 0, b); box(2.52, 0.8, 8.2, glass, 0, 2.3, 0, b); for (const z of [-3, 3]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.6, 16), new THREE.MeshStandardMaterial({ color: '#1a1a1a' })); w.rotation.z = Math.PI / 2; w.position.set(0, 0.5, z); b.add(w); } }
  const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshStandardMaterial({ map: sign('РЖАВЫЙ БРОД', { bg: '#1b2f57' }), roughness: 0.7 })); gateSign.position.set(0, DECK_Y + 4.4, 30.6); gateSign.rotation.y = Math.PI; root.add(gateSign);
  box(0.2, 4.6, 0.2, rust, -3, DECK_Y + 2.3, 30.6, root); box(0.2, 4.6, 0.2, rust, 3, DECK_Y + 2.3, 30.6, root);

  // баржи с лачугами по обе стороны моста
  const bargeM = pbr('rusty_metal_02', [6, 1], { color: '#8a7a6a' });
  for (const [x, z, len] of [[-17, -8, 30], [17, -14, 26], [-18, -46, 22], [16, -50, 24]]) {
    box(11, 2.4, len, bargeM, x, 0.9, z, root);
    const n = Math.floor(len / 6);
    for (let i = 0; i < n; i++) shackAt(root, x + (i % 2 ? 1.5 : -1.5), 2.1, z - len / 2 + 3 + i * 6, x < 0 ? Math.PI / 2 : -Math.PI / 2, 4, 3.4, 2.6, i % 3 === 0 ? '#c9b48a' : undefined);
    box(0.4, 7, 0.4, rust, x + (x < 0 ? 5 : -5), DECK_Y / 2, z, root);    // трап
  }

  // рынок: прилавки с навесами и товаром
  const wood = pbr('weathered_planks', [1, 0.5], { metalness: 0 }); wood.metalnessMap = null;
  const stalls = [[-4.4, 4, '#b8452e', '#e8d7b0', 'ОРУЖИЕ · ГРИША'], [4.4, 1, '#2f5f8a', '#e2d4b4', 'ХИМИЯ · БАБКА ФАЯ'], [-4.4, -6, '#6d7a3a', '#dcd0a8', 'БАКАЛЕЯ'], [4.4, -9, '#8a5a2a', '#e8d7b0', 'ХЛАМ · КОЛЛЕКЦИОНЕР'], [-4.4, -16, '#4a3a6a', '#d8ccb0', 'ОДЕЖДА']];
  const goods = { 'ОРУЖИЕ · ГРИША': ['ammo_box', 'wooden_military_crate'], 'ХИМИЯ · БАБКА ФАЯ': ['propane_tank', 'old_gas_mask'], 'БАКАЛЕЯ': ['barrel_03', 'metal_jerrycan'], 'ХЛАМ · КОЛЛЕКЦИОНЕР': ['Television_01', 'boombox', 'vintage_radio_transceiver'], 'ОДЕЖДА': ['old_gas_mask', 'metal_trash_can'] };
  const stallSpots = [];
  for (const [x, z, c1, c2, title] of stalls) {
    const g = new THREE.Group(); g.position.set(x, DECK_Y, z); g.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; root.add(g);
    box(2.8, 0.9, 1.0, wood, 0, 0.45, 0, g);
    for (const px of [-1.4, 1.4]) for (const pz of [-0.5, 1.6]) box(0.08, 2.4, 0.08, rust, px, 1.2, pz, g);
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshStandardMaterial({ map: awningTex(c1, c2), side: THREE.DoubleSide, roughness: 0.95 })); aw.rotation.x = -Math.PI / 2 + 0.25; aw.position.set(0, 2.45, 0.55); aw.castShadow = true; g.add(aw);
    const st = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshStandardMaterial({ map: sign(title, { font: 70, h: 140 }), roughness: 0.8 })); st.position.set(0, 2.05, 1.62); g.add(st);
    let ox = -0.9;
    for (const n of goods[title] || []) { try { const o = await prop(n); o.position.set(ox, 0.9, 0.1); o.rotation.y = rng(ox * 10 + 50)() * 1.5; g.add(o); ox += 0.9; } catch {} }
    stallSpots.push({ title, pos: g.localToWorld(new THREE.Vector3(0, 0, -0.9)), ry: g.rotation.y });
  }

  // салун «Ржавый Якорь» в конце рынка
  const saloon = shackAt(root, 0, DECK_Y, -26, 0, 9, 6, 3.6, '#8a5a3a');
  const sal = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.2), new THREE.MeshStandardMaterial({ map: sign('РЖАВЫЙ ЯКОРЬ', { bg: '#140c06', fg: '#ff9a4a', glow: true }), emissive: '#ff8a3a', emissiveIntensity: 0.6, emissiveMap: sign('РЖАВЫЙ ЯКОРЬ', { bg: '#000', fg: '#ff9a4a', glow: true }), roughness: 0.6 }));
  sal.position.set(0, DECK_Y + 4.3, -22.9); root.add(sal);

  // кран-мэрия
  const crane = new THREE.Group(); crane.position.set(-6.2, DECK_Y, -30); root.add(crane);
  const craneM = pbr('rusty_metal_02', [0.5, 6], { color: '#d8a84a' });
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) box(0.18, 22, 0.18, craneM, x, 11, z, crane);
  for (let y = 2; y < 22; y += 2.5) { box(1.4, 0.1, 0.1, craneM, 0, y, -0.6, crane); box(1.4, 0.1, 0.1, craneM, 0, y, 0.6, crane); }
  box(3, 2.2, 2.4, pbr('rusty_corrugated_iron', [1.5, 1], { metalness: 0.6 }), 0.6, 23, 0, crane);
  const jib = box(22, 0.5, 0.6, craneM, 8, 24.3, 0, crane);
  const cabinLight = new THREE.PointLight('#ffd08a', 6, 8, 2); cabinLight.position.set(0.6, 23, 1.4); crane.add(cabinLight);

  // стол для «Девятки» у салуна
  const table = await prop('WoodenTable_03'); table.position.set(2.2, DECK_Y, -2.0); root.add(table);
  for (const [x, z, r] of [[2.2, -3.0, 0], [2.2, -1.0, Math.PI], [3.2, -2.0, -Math.PI / 2]]) { const c = await prop('WoodenChair_01'); c.position.set(x, DECK_Y, z); c.rotation.y = r; root.add(c); }
  const lamp = await prop('caged_hanging_light'); lamp.position.set(2.2, DECK_Y + 2.6, -2); root.add(lamp);
  const tl = new THREE.PointLight('#ffc27a', 10, 8, 1.8); tl.position.set(2.2, DECK_Y + 2.2, -2); root.add(tl);

  // гирлянды ламп вдоль рынка
  const bulbM = new THREE.MeshStandardMaterial({ color: '#fff1c8', emissive: '#ffcf7a', emissiveIntensity: 3 });
  const wireM = new THREE.MeshStandardMaterial({ color: '#1a1714' });
  const bulbs = [];
  for (let z = 24; z > -22; z -= 7) {
    const a = new THREE.Vector3(-DECK_W / 2 + 0.1, DECK_Y + 3.4, z), b = new THREE.Vector3(DECK_W / 2 - 0.1, DECK_Y + 3.4, z - 3.5);
    for (const p of [a, b]) box(0.1, 3.4, 0.1, rust, p.x, DECK_Y + 1.7, p.z, root);
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * 0.9; pts.push(p); }
    root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 4), wireM));
    for (let i = 1; i < 12; i += 1) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbM); s.position.copy(pts[i]).add(new THREE.Vector3(0, -0.08, 0)); root.add(s); bulbs.push(s); }
    if (Math.abs(z) % 14 < 7) { const l = new THREE.PointLight('#ffc07a', 7, 12, 1.8); l.position.copy(pts[6]).add(new THREE.Vector3(0, -0.3, 0)); root.add(l); }
  }

  // мусор и детали на настиле
  for (const [n, x, z, r] of [['Barrel_01', 5.6, 12, 0.3], ['barrel_03', 6.1, 13, 1.1], ['old_tyre', -6, 9, 0], ['metal_trash_can', -6.1, -11, 0.5], ['wooden_military_crate', 5.8, -3.5, 0.2], ['portable_generator', -5.8, 16, 1.2]]) {
    try { const o = await prop(n); o.position.set(x, DECK_Y, z); o.rotation.y = r; if (n === 'old_tyre') o.rotation.x = Math.PI / 2; root.add(o); } catch {}
  }

  const wm = water.material.userData.u;
  return {
    scene, sun, deckY: DECK_Y, stallSpots,
    spots: { table: new THREE.Vector3(2.2, DECK_Y, -2.0) },
    update(t) { wm.uTime.value = t; bulbs.forEach((b, i) => { b.material = bulbM; }); bulbM.emissiveIntensity = 2.8 + Math.sin(t * 9) * 0.15; cabinLight.intensity = 5 + Math.sin(t * 2) * 1; jib.rotation.y = Math.sin(t * 0.05) * 0.3; },
  };
}
