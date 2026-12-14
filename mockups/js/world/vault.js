// Убежище 67: атриум с гермодверью. Режимы света: calm (меню), alarm (побег), medbay (редактор).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer, pbr, prop, canvasTexture, rng } from '../core.js';

const W = 18, D = 22, H = 7;           // ширина, глубина, высота зала
const DOOR_Z = -D / 2 + 0.05;

let envTex;
function roomEnv() {
  if (!envTex) envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  return envTex;
}

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

const hazardTex = canvasTexture(256, 64, (g, w, h) => {
  g.fillStyle = '#d9a72a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a';
  for (let x = -h; x < w + h; x += 48) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 24, h); g.lineTo(x + 24 + h, 0); g.lineTo(x + h, 0); g.fill(); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(40,30,20,${Math.random() * 0.35})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1 + Math.random() * 3); }
});
hazardTex.wrapS = THREE.RepeatWrapping;

export function posterTex(kind = 0) {
  return canvasTexture(512, 720, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    if (kind === 0) { grd.addColorStop(0, '#2c5aa8'); grd.addColorStop(1, '#1b3870'); } else { grd.addColorStop(0, '#c9452c'); grd.addColorStop(1, '#7d2414'); }
    g.fillStyle = '#e9dfc4'; g.fillRect(0, 0, w, h); g.fillStyle = grd; g.fillRect(18, 18, w - 36, h - 36);
    // атом-маскот «Атомчик»
    g.save(); g.translate(w / 2, 330); g.strokeStyle = '#f2c14e'; g.lineWidth = 12;
    for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.ellipse(0, 0, 165, 58, 0, 0, 7); g.stroke(); g.restore(); }
    g.fillStyle = '#f2c14e'; g.beginPath(); g.arc(0, 0, 78, 0, 7); g.fill();
    g.fillStyle = '#1b2f57'; g.beginPath(); g.arc(-26, -16, 10, 0, 7); g.arc(26, -16, 10, 0, 7); g.fill();
    g.strokeStyle = '#1b2f57'; g.lineWidth = 8; g.beginPath(); g.arc(0, 4, 38, 0.25, Math.PI - 0.25); g.stroke();
    g.restore();
    g.fillStyle = '#f4ead0'; g.textAlign = 'center';
    g.font = '700 64px Oswald, Impact, sans-serif';
    g.fillText(kind === 0 ? 'КУПОЛ —' : 'ДВЕРЬ', w / 2, 100); g.fillText(kind === 0 ? 'ЭТО СЕМЬЯ!' : 'ЗАКРЫТА —', w / 2, 170);
    if (kind === 1) g.fillText('ВЫ В БЕЗОПАСНОСТИ', w / 2, 590);
    g.font = '400 30px Oswald, sans-serif'; g.fillText('КУПОЛ-СТРОЙ · УБЕЖИЩЕ 67', w / 2, h - 60);
    // износ
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '60,40,20' : '255,250,230'},${Math.random() * 0.12})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1 + Math.random() * 4); }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) { g.beginPath(); const x = Math.random() < .5 ? 0 : w; g.arc(x, Math.random() * h, 20 + Math.random() * 30, 0, 7); g.fill(); }
  });
}

function terminalTex(lines) {
  return canvasTexture(512, 384, (g, w, h) => {
    g.fillStyle = '#03140a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4cff86'; g.font = '24px "Share Tech Mono", monospace';
    lines.forEach((l, i) => g.fillText(l, 24, 46 + i * 32));
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, w, 1); }
  });
}

async function scatterProps(root) {
  const place = async (name, x, y, z, ry = 0, s = 1) => { const o = await prop(name); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); root.add(o); return o; };
  await Promise.all([
    place('wooden_military_crate', -6.6, 0, -6.2, 0.2), place('wooden_military_crate', -6.6, 0.55, -6.2, -0.1),
    place('old_military_crate', -5.4, 0, -6.9, 0.5), place('old_gas_mask', -6.5, 1.12, -6.1, 0.8),
    place('ammo_box', -5.3, 0.48, -6.8, 1.2),
    place('Barrel_01', 6.8, 0, -7.6, 0.4), place('barrel_03', 7.6, 0, -6.6, 1.2), place('Barrel_01', 7.4, 0, -8.3, 2.1),
    place('tool_cart', 6.2, 0, -1.5, -1.3), place('portable_generator', 7.3, 0, 1.5, -1.9),
    place('propane_tank', -7.8, 0, 2.6, 0), place('metal_trash_can', -7.6, 0, 5.2, 0.3),
  ]);
  await furnish(root, place);
}

// жилые уголки атриума: зона отдыха справа, спальный уголок слева (модульная мебель «Купол-Строй»)
const rugTex = canvasTexture(512, 320, (g, w, h) => {
  g.fillStyle = '#7a2e26'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9a72a'; g.lineWidth = 10; g.strokeRect(16, 16, w - 32, h - 32);
  g.lineWidth = 4; g.strokeRect(36, 36, w - 72, h - 72); g.fillStyle = '#d9a72a';
  for (let i = 0; i < 3; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate(i * Math.PI / 3); g.strokeStyle = '#e8c45a'; g.beginPath(); g.ellipse(0, 0, 70, 24, 0, 0, 7); g.stroke(); g.restore(); }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(30,10,5,${Math.random() * 0.18})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
});
async function furnish(root, place) {
  // зона отдыха: ковёр, диван, стол с телевизором и радиолой, книжный шкаф, кресло, лампа
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 })); rug.rotation.x = -Math.PI / 2; rug.position.set(5.6, 0.01, 1.6); rug.receiveShadow = true; root.add(rug);
  const bed = (x, z, r) => place('old_bed_frame', x, 0, z, r).then(o => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 1.9), new THREE.MeshStandardMaterial({ color: '#4f6478', roughness: 0.95 })); m.position.set(0, 0.5, 0); m.castShadow = m.receiveShadow = true; o.add(m);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.35), new THREE.MeshStandardMaterial({ color: '#d8cfbf', roughness: 1 })); p.position.set(0, 0.64, -0.72); o.add(p); });
  await Promise.all([
    place('Sofa_01', 5.6, 0, 3.0, Math.PI), place('WoodenTable_03', 5.6, 0, 0.9, 0), place('GreenChair_01', 7.4, 0, 1.4, -Math.PI / 2 + 0.3),
    place('Television_01', 5.3, 0.78, 0.85, 0.15), place('boombox', 6.1, 0.78, 0.95, -0.3), place('wooden_bookshelf_worn', 8.55, 0, 3.4, -Math.PI / 2),
    place('caged_hanging_light', 5.6, 4.2, 1.6, 0),
    // спальный уголок у левой стены: две койки, тумба, стеллаж с вещами
    bed(-7.9, -1.2, Math.PI / 2), bed(-7.9, 1.0, Math.PI / 2), place('Shelf_01', -8.55, 0, 3.2, Math.PI / 2), place('worn_metal_rack', -8.4, 0, -3.3, Math.PI / 2),
    place('WoodenChair_01', -6.3, 0, 0, -Math.PI / 2 + 0.4), place('vintage_radio_transceiver', -8.5, 1.0, 3.2, Math.PI / 2),
  ]);
  const lamp = new THREE.PointLight('#ffd9a0', 10, 7, 1.8); lamp.position.set(5.6, 3.4, 1.6); root.add(lamp);
}

/**
 * Построить убежище. Возвращает { scene, update(t), setMode(mode), anchors }
 */
export async function buildVault() {
  const scene = new THREE.Scene();
  scene.environment = roomEnv();
  scene.environmentIntensity = 0.35;
  scene.background = new THREE.Color('#07090d');
  scene.fog = new THREE.Fog('#0b0f16', 16, 40);
  const root = new THREE.Group(); scene.add(root);

  // пол, стены, потолок
  const floorMat = pbr('metal_plate', [W / 3, D / 3], { metalness: 0.9 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
  const wallMat = pbr('blue_metal_plate', [D / 3.5, H / 3.5]);
  const backMat = pbr('blue_metal_plate', [W / 3.5, H / 3.5]);
  const lowMat = pbr('painted_metal_shutter', [D / 3, 1], { color: '#5d6878' });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat); w.position.set(s * W / 2, H / 2, 0); w.rotation.y = -s * Math.PI / 2; w.receiveShadow = true; root.add(w);
    const low = new THREE.Mesh(new THREE.PlaneGeometry(D, 1.1), lowMat); low.position.set(s * (W / 2 - 0.02), 0.55, 0); low.rotation.y = -s * Math.PI / 2; root.add(low);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(D, 0.14), new THREE.MeshStandardMaterial({ color: '#d9a72a', roughness: 0.6 })); stripe.position.set(s * (W / 2 - 0.03), 1.17, 0); stripe.rotation.y = -s * Math.PI / 2; root.add(stripe);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), backMat); back.position.set(0, H / 2, -D / 2); back.receiveShadow = true; root.add(back);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), pbr('painted_metal_shutter', [W / 3, D / 3], { color: '#3c4350' })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; root.add(ceil);

  // колонны с полосатыми углами
  const pillarMat = pbr('blue_metal_plate', [0.4, 2]);
  const hazMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.7 });
  for (const x of [-5.5, 5.5]) for (const z of [-4, 4]) {
    box(0.9, H, 0.9, pillarMat, x, H / 2, z, root);
    const h = box(0.95, 0.6, 0.95, hazMat, x, 0.3, z, root); hazMat.map.repeat.set(2, 1);
  }
  // балки
  const beamMat = pbr('rusty_metal_02', [6, 0.3], { color: '#8a8f99' });
  for (const z of [-8, -4, 0, 4, 8]) box(W, 0.35, 0.4, beamMat, 0, H - 0.2, z, root);

  // трубы вдоль стен
  const pipeMat = pbr('rusty_metal_02', [8, 1], { color: '#9aa3ad' });
  for (const s of [-1, 1]) for (const [y, r] of [[5.4, 0.16], [5.85, 0.1], [4.9, 0.08]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, D, 14), pipeMat); p.rotation.x = Math.PI / 2; p.position.set(s * (W / 2 - 0.35 - r), y, 0); p.castShadow = true; root.add(p);
    for (let z = -D / 2 + 2; z < D / 2; z += 4) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.35, r * 1.35, 0.12, 14), pipeMat); c.rotation.x = Math.PI / 2; c.position.set(s * (W / 2 - 0.35 - r), y, z); root.add(c); }
  }

  // ---- гермодверь-шестерня ----
  const door = new THREE.Group(); door.position.set(0, 3.25, DOOR_Z); root.add(door);
  const frameMat = pbr('rusty_metal_02', [4, 1], { color: '#b8bcc2' });
  const frame = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.38, 20, 72), frameMat); frame.castShadow = true; door.add(frame);
  const recess = new THREE.Mesh(new THREE.CircleGeometry(3.0, 64), new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.9 })); recess.position.z = 0.01; door.add(recess);
  const gear = new THREE.Group(); gear.position.z = 0.28; door.add(gear);
  const discMat = pbr('metal_plate', [2, 2], { color: '#c2c6cc' });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.5, 72), discMat); disc.rotation.x = Math.PI / 2; disc.castShadow = true; gear.add(disc);
  const toothMat = pbr('rusty_metal_02', [1, 1], { color: '#c9ccd1' });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.52), toothMat); t.position.set(Math.cos(a) * 2.88, Math.sin(a) * 2.88, 0); t.rotation.z = a; t.castShadow = true; gear.add(t);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.09, 12, 64), toothMat); ring.position.z = 0.27; gear.add(ring);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12), toothMat); bolt.rotation.x = Math.PI / 2; bolt.position.set(Math.cos(a) * 2.35, Math.sin(a) * 2.35, 0.28); gear.add(bolt); }
  const numTex = canvasTexture(1024, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#e2ac2c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 620px Oswald, Impact, sans-serif'; g.fillText('67', w / 2, h / 2 + 30);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random()})`; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 14, Math.random() * 5); }
  });
  const num = new THREE.Mesh(new THREE.CircleGeometry(1.75, 64), new THREE.MeshStandardMaterial({ map: numTex, transparent: true, roughness: 0.6, metalness: 0.2 }));
  num.position.z = 0.26; gear.add(num);
  // полосатая рамка вокруг проёма и пульт с рычагом
  const haz2 = new THREE.MeshStandardMaterial({ map: hazardTex.clone(), roughness: 0.7 }); haz2.map.repeat.set(12, 1); haz2.map.needsUpdate = true;
  const plate = new THREE.Mesh(new THREE.RingGeometry(3.7, 4.0, 64), haz2); plate.position.set(0, 3.25, DOOR_Z + 0.02); root.add(plate);
  const console1 = new THREE.Group(); console1.position.set(4.6, 0, DOOR_Z + 1.2); root.add(console1);
  box(1.1, 1.2, 0.7, pbr('painted_metal_shutter', 1, { color: '#c7c0a6' }), 0, 0.6, 0, console1);
  const lever = box(0.08, 0.7, 0.08, new THREE.MeshStandardMaterial({ color: '#b02018', roughness: 0.4 }), 0.2, 1.45, 0.1, console1); lever.rotation.x = -0.5;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: '#f22', emissive: '#ff2a10', emissiveIntensity: 3 })); lamp.position.set(-0.3, 1.25, 0.2); console1.add(lamp);

  // терминалы
  const termMat = pbr('painted_metal_shutter', 1, { color: '#cfc6a8' });
  const mkTerm = (x, z, ry, lines) => {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = ry; root.add(t);
    box(1.0, 1.0, 0.7, termMat, 0, 0.5, 0, t); box(0.9, 0.75, 0.65, termMat, 0, 1.4, -0.05, t);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.5), new THREE.MeshStandardMaterial({ map: terminalTex(lines), emissive: '#ffffff', emissiveMap: terminalTex(lines), emissiveIntensity: 1.3, roughness: 0.2 }));
    sc.position.set(0, 1.42, 0.28); t.add(sc); return t;
  };
  mkTerm(-W / 2 + 0.7, -1.5, Math.PI / 2, ['КУПОЛ-СТРОЙ ТЕРМИНАЛ v2.07', '> ДВЕРЬ 67: ЗАБЛОКИРОВАНА', '> ДОСТУП: СМОТРИТЕЛЬ', '> ЖИТЕЛЕЙ: 412', '> ВНЕШНЯЯ СРЕДА: ???', '> _']);
  mkTerm(W / 2 - 0.7, 3.5, -Math.PI / 2, ['ДИАГНОСТИКА РЕАКТОРА', 'ТЕМП: 341 К   [НОРМА]', 'ВОДООЧИСТКА: 61%', 'ВЕНТИЛЯЦИЯ: ОК', '', 'ВНИМАНИЕ: ФИЛЬТР Б-2']);

  // плакаты
  for (const [x, z, ry, k] of [[-W / 2 + 0.02, 5, Math.PI / 2, 0], [W / 2 - 0.02, -3, -Math.PI / 2, 1], [-5.5, 4.46, 0, 0]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.97), new THREE.MeshStandardMaterial({ map: posterTex(k), transparent: true, roughness: 0.85 }));
    p.position.set(x, 2.9, z); p.rotation.y = ry; root.add(p);
  }

  // лампы дневного света
  const tubeMat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#dfe9ff', emissiveIntensity: 3 });
  const tubes = [];
  for (const x of [-4, 4]) for (const z of [-6, -2, 2, 6]) {
    const t = box(0.25, 0.06, 2.2, tubeMat, x, H - 0.45, z, root); t.castShadow = false; tubes.push(t);
  }
  // свет
  const hemi = new THREE.HemisphereLight('#c9d6ff', '#2a2622', 0.5); scene.add(hemi);
  const key = new THREE.SpotLight('#f4f1ff', 120, 30, 0.9, 0.6, 1.6); key.position.set(1, H - 0.6, 5); key.target.position.set(0, 0, -2);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.03; scene.add(key, key.target);
  const fills = [];
  for (const [x, z] of [[-4, -5], [4, -5], [-4, 4], [4, 4]]) { const l = new THREE.PointLight('#dfe8ff', 18, 14, 1.8); l.position.set(x, H - 0.8, z); scene.add(l); fills.push(l); }
  const doorLight = new THREE.SpotLight('#ffe2b0', 60, 14, 0.6, 0.5, 1.5); doorLight.position.set(0, H - 0.5, -4); doorLight.target.position.set(0, 2.5, DOOR_Z); scene.add(doorLight, doorLight.target);
  // тревожные маячки
  const beacons = [];
  for (const x of [-3.6, 3.6]) {
    const g = new THREE.Group(); g.position.set(x, 6.4, DOOR_Z + 0.4); root.add(g);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 16), new THREE.MeshStandardMaterial({ color: '#ff2b14', emissive: '#ff1a00', emissiveIntensity: 2.5, transparent: true, opacity: 0.9 })));
    const sp = new THREE.SpotLight('#ff2a10', 0, 22, 0.45, 0.4, 1.2); sp.position.set(0, 0, 0); g.add(sp); g.add(sp.target); sp.target.position.set(6, -2, 6);
    beacons.push({ g, sp });
  }
  // медотсек: подиум
  const podium = new THREE.Group(); podium.position.set(0, 0, 1.5); root.add(podium); podium.visible = false;
  const podMat = pbr('metal_plate', 1, { color: '#d8dde3' });
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.08, 0.16, 48), podMat); pod.position.y = 0.08; pod.receiveShadow = true; pod.castShadow = true; podium.add(pod);
  const podRing = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.018, 8, 80), new THREE.MeshStandardMaterial({ color: '#e8b83a', emissive: '#e8b83a', emissiveIntensity: 2 })); podRing.rotation.x = Math.PI / 2; podRing.position.y = 0.165; podium.add(podRing);
  const medSpot = new THREE.SpotLight('#fff4e6', 0, 12, 0.42, 0.55, 1.4); medSpot.position.set(0.8, 5.5, 4.5); medSpot.target.position.set(0, 1, 1.5); medSpot.castShadow = true; medSpot.shadow.mapSize.set(1024, 1024); scene.add(medSpot, medSpot.target);

  await scatterProps(root);

  let mode = 'calm';
  const api = {
    scene, door: gear, podium,
    anchors: { door: new THREE.Vector3(0, 0, DOOR_Z), lever: console1.position.clone(), podium: podium.position },
    setMode(m) {
      mode = m;
      const alarm = m === 'alarm', med = m === 'medbay';
      tubeMat.emissiveIntensity = alarm ? 0.4 : 3;
      fills.forEach(l => l.intensity = alarm ? 2 : med ? 6 : 18);
      key.intensity = alarm ? 20 : med ? 25 : 120;
      hemi.intensity = alarm ? 0.12 : med ? 0.25 : 0.5;
      doorLight.intensity = alarm ? 25 : med ? 10 : 60;
      beacons.forEach(b => b.sp.intensity = alarm ? 260 : 0);
      podium.visible = med; medSpot.intensity = med ? 140 : 0;
      scene.environmentIntensity = alarm ? 0.12 : med ? 0.2 : 0.35;
      scene.fog.color.set(alarm ? '#150608' : '#0b0f16');
    },
    update(t) {
      if (mode === 'alarm') beacons.forEach((b, i) => { const a = t * 3.2 + i * Math.PI; b.sp.target.position.set(Math.cos(a) * 8, -4, Math.sin(a) * 8 + 6); b.g.children[0].material.emissiveIntensity = 2 + Math.sin(t * 6.4) * 1.2; });
      if (mode === 'medbay') podium.rotation.y = 0;
      lamp.material.emissiveIntensity = 2 + Math.sin(t * 5) * 1.5;
    },
  };
  api.setMode('calm');
  return api;
}
