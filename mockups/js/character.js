// Персонаж: CC0 базовое тело Quaternius (Universal Base Characters) + процедурный комбинезон убежища в шейдере,
// причёски на общем скелете, анимации из Universal Animation Library (тот же скелет, привязка по именам костей).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, propPick, canvasTexture } from './core.js';

export const SKIN_TONES = ['#ffe9dc', '#f3d0b6', '#e0b08c', '#c58c64', '#9a6644', '#6e4630', '#4a2e20'];
export const HAIR_COLORS = ['#1c1410', '#3b2416', '#6a3f22', '#a86a34', '#d8b46e', '#e9e3d6', '#8e2c1f', '#2f4f8a'];
export const TRIM_COLORS = ['#e8b83a', '#e8662b', '#58d4ff', '#7cdb4a', '#e85fc2', '#f2f2f2'];
export const HAIRSTYLES = {
  m: [['Hair_SimpleParted', 'Пробор'], ['Hair_Buzzed', 'Ёжик'], ['Hair_Long', 'Длинные'], ['', 'Лысый']],
  f: [['Hair_Buns', 'Пучки'], ['Hair_Long', 'Длинные'], ['Hair_BuzzedFemale', 'Короткая'], ['Hair_SimpleParted', 'Пробор']],
};

export const ANIM = {
  idle: 'Idle_Loop', talk: 'Idle_Talking_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop',
  pistolIdle: 'Pistol_Idle_Loop', aim: 'Pistol_Aim_Neutral', shoot: 'Pistol_Shoot', reload: 'Pistol_Reload',
  dance: 'Dance_Loop', fix: 'Fixing_Kneeling', drive: 'Driving_Loop', sit: 'Sitting_Idle_Loop', sitTalk: 'Sitting_Talking_Loop',
  crouch: 'Crouch_Idle_Loop', crouchWalk: 'Crouch_Fwd_Loop', push: 'Push_Loop', death: 'Death01', torch: 'Idle_Torch_Loop',
  punch: 'Punch_Cross', interact: 'Interact', roll: 'Roll', pickup: 'PickUp_Table',
};

const BODY = { m: 'Superhero_Male_FullBody', f: 'Superhero_Female_FullBody' };
// нормализация пропорций к мужскому телу (рост и размах рук в T-позе)
const NORM = { m: new THREE.Vector2(1, 1), f: new THREE.Vector2(0.834 / 0.929, 1.767 / 1.81) };

let base = null;
export async function loadCharacterBase() {
  if (base) return base;
  const [m, f, anims] = await Promise.all([loadGLTF(`chars/${BODY.m}.glb`), loadGLTF(`chars/${BODY.f}.glb`), loadGLTF('chars/anims.glb')]);
  // Ретаргет на тот же скелет: оставляем только вращения (+ позицию таза, масштабированную под тело)
  const animPelvis = anims.scene.getObjectByName('pelvis').position.clone();
  const clipsFor = gltf => {
    const pelvis = gltf.scene.getObjectByName('pelvis').position;
    const k = pelvis.length() / animPelvis.length();
    const out = {};
    for (const clip of anims.animations) {
      const c = clip.clone();
      c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position');
      c.tracks.forEach(t => { if (t.name === 'pelvis.position') for (let i = 0; i < t.values.length; i++) t.values[i] *= k; });
      out[clip.name] = c;
    }
    return out;
  };
  base = { m, f, clips: { m: clipsFor(m), f: clipsFor(f) } };
  return base;
}

// ---------- шейдер комбинезона ----------
function numberTexture(num) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 170px "Oswald", "Arial Black", Impact, sans-serif';
    g.fillText(num, w / 2, h / 2 + 10);
  });
}
const emblemTex = canvasTexture(128, 128, (g) => {
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 7;
  g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke();
  g.lineWidth = 5;
  for (let i = 0; i < 3; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 3); g.beginPath(); g.ellipse(0, 0, 40, 14, 0, 0, 7); g.stroke(); g.restore(); }
  g.beginPath(); g.arc(64, 64, 9, 0, 7); g.fill();
});

const HEADER = /* glsl */`
uniform vec3 uSuit; uniform vec3 uTrim; uniform vec3 uSkin; uniform vec3 uBoot; uniform vec3 uGlove;
uniform vec2 uNorm; uniform float uGhoul; uniform float uAndroid; uniform float uDirt; uniform float uDebug;
uniform sampler2D uNumTex; uniform sampler2D uEmblem;
varying vec3 vBind;
float h3(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float band(float v, float a, float b, float s){ return smoothstep(a-s,a+s,v)*(1.-smoothstep(b-s,b+s,v)); }
`;

const MASKS = /* glsl */`
  vec3 P = vec3(vBind.x / uNorm.x, vBind.y / uNorm.y, vBind.z);
  float ax = abs(P.x);
  float isArm = smoothstep(0.17, 0.22, ax);
  // голова/шея (кожа выше воротника, вне рук)
  float neckY = 1.548 - 0.022 * smoothstep(0.02, 0.07, P.z) * (1.0 - smoothstep(0.0, 0.05, ax));
  float neckW = 0.078 + 0.12 * smoothstep(1.575, 1.64, P.y);
  float head = smoothstep(neckY - 0.004, neckY + 0.004, P.y) * (1.0 - smoothstep(neckW - 0.006, neckW, ax)) * (1.0 - isArm);
  float glove = smoothstep(0.700, 0.708, ax) * isArm;
  float boot = 1.0 - smoothstep(0.285, 0.292, P.y);
  float suit = (1.0 - head) * (1.0 - glove) * (1.0 - boot);
  // отделка
  float collar = band(P.y, neckY - 0.03, neckY + 0.01, 0.003) * (1.0 - isArm) * (1.0 - head);
  float cuff = band(ax, 0.665, 0.700, 0.003) * isArm;
  float zip = (1.0 - smoothstep(0.009, 0.012, ax)) * step(0.0, P.z) * band(P.y, 0.93, neckY, 0.003);
  float bootTop = band(P.y, 0.262, 0.292, 0.003);
  float sole = 1.0 - smoothstep(0.022, 0.03, P.y);
  float belt = band(P.y, 1.0, 1.05, 0.003) * (1.0 - isArm);
  float buckle = belt * (1.0 - smoothstep(0.028, 0.032, ax)) * step(0.0, P.z);
  // номер на спине и эмблема на груди
  vec2 nuv = vec2(0.5 - P.x / 0.30, (P.y - 1.17) / 0.30);
  float num = (P.z < -0.02 && nuv.x > 0. && nuv.x < 1. && nuv.y > 0. && nuv.y < 1.) ? texture2D(uNumTex, nuv).a : 0.0;
  vec2 euv = vec2((P.x - 0.095) / 0.06 + 0.5, (P.y - 1.37) / 0.06 + 0.5);
  float emb = (P.z > 0.02 && euv.x > 0. && euv.x < 1. && euv.y > 0. && euv.y < 1.) ? texture2D(uEmblem, euv).a : 0.0;
  float trim = max(max(collar, cuff), max(zip, max(num, emb))) * suit;
  float n = n3(P * 38.0), nBig = n3(P * 6.0);
`;

const COLOR = /* glsl */`
  vec3 texCol = diffuseColor.rgb;
  float lum = dot(texCol, vec3(0.299, 0.587, 0.114));
  float shade = clamp(0.88 + (lum - 0.42) * 0.45, 0.7, 1.08);
  vec3 skinCol = texCol * uSkin;
  vec3 suitCol = uSuit * shade * (0.94 + 0.08 * n);
  suitCol = mix(suitCol, suitCol * vec3(0.78, 0.70, 0.58), uDirt * smoothstep(0.45, 0.8, nBig + (0.5 - P.y) * 0.4));
  vec3 col = mix(skinCol, suitCol, suit);
  col = mix(col, uTrim * shade, trim);
  col = mix(col, vec3(0.06, 0.035, 0.02) * (0.8 + 0.3 * n), belt * suit);
  col = mix(col, vec3(0.75, 0.62, 0.3), buckle * suit);
  col = mix(col, uGlove * (0.9 + 0.15 * n), glove);
  col = mix(col, uBoot * (0.8 + 0.3 * n), boot);
  col = mix(col, uBoot * 0.55, bootTop);
  col = mix(col, vec3(0.02), sole);
  if (uGhoul > 0.5) {
    float rot = smoothstep(0.4, 0.8, n3(P * 9.0) * 0.7 + n * 0.3);
    vec3 gskin = mix(vec3(0.11, 0.12, 0.06), vec3(0.20, 0.05, 0.035), rot) * (0.5 + lum * 0.7);
    gskin = mix(gskin, vec3(0.30, 0.28, 0.18), smoothstep(0.8, 0.95, n));
    vec3 rags = mix(vec3(0.05, 0.035, 0.02), vec3(0.11, 0.09, 0.055), nBig) * (0.8 + 0.3 * n);
    float torn = smoothstep(0.58, 0.62, n3(P * 6.0 + 3.1));
    float clothes = (1.0 - head) * (1.0 - glove) * step(0.3, P.y) * (1.0 - torn) * (1.0 - smoothstep(0.45, 0.5, ax));
    col = mix(gskin, rags, clothes);
    col = mix(col, vec3(0.05, 0.04, 0.03), boot * 0.8);
  }
  if (uAndroid > 0.5) {
    vec3 chrome = vec3(0.58, 0.62, 0.68) * (0.55 + lum * 0.75);
    float seam = (1.0 - smoothstep(0.002, 0.004, abs(P.x))) + band(P.y, 1.585, 1.59, 0.001);
    col = mix(col, chrome * (1.0 - seam * 0.6), (1.0 - suit) * (1.0 - glove) * (1.0 - boot));
  }
  if (uDebug > 0.5) col = vec3(head, suit, trim + glove * 0.5);
  diffuseColor.rgb = col;
`;

function makeBodyMaterial(src, o) {
  const mat = src.clone();
  const u = {
    uSuit: { value: new THREE.Color(o.suit) }, uTrim: { value: new THREE.Color(o.trim) }, uSkin: { value: skinTint(o.skin) },
    uBoot: { value: new THREE.Color('#2a1d14') }, uGlove: { value: new THREE.Color('#2b2a2a') },
    uNorm: { value: NORM[o.sex] }, uGhoul: { value: o.ghoul ? 1 : 0 }, uAndroid: { value: o.android ? 1 : 0 }, uDirt: { value: o.dirt ?? 0.35 }, uDebug: { value: 0 },
    uNumTex: { value: numberTexture(o.num) }, uEmblem: { value: emblemTex },
  };
  mat.userData.u = u;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vBind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind = position;');
    sh.fragmentShader = HEADER + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + MASKS + COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.82 - trim * 0.25, suit); roughnessFactor = mix(roughnessFactor, 0.45, boot + belt * 0.5); roughnessFactor = mix(roughnessFactor, 0.95, uGhoul); roughnessFactor = mix(roughnessFactor, 0.22, (1.0 - suit) * uAndroid);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.92, (1.0 - suit) * (1.0 - glove) * (1.0 - boot) * uAndroid);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, suit * (1.0 - uGhoul) * 0.82));');
  };
  mat.customProgramCacheKey = () => 'vaultsuit';
  return mat;
}

// оттенок кожи: множитель к базовой текстуре (она светлая)
function skinTint(hex) {
  const c = new THREE.Color(hex), ref = new THREE.Color('#f3d0b6');
  return new THREE.Vector3(c.r / ref.r, c.g / ref.g, c.b / ref.b);
}

/** Привязать отдельную skinned-модель (волосы) к скелету персонажа по именам костей. */
function attachSkinned(gltf, char, color) {
  const bones = {}; char.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const armature = char.getObjectByName('Armature') || char;
  const out = [];
  gltf.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const m = new THREE.SkinnedMesh(o.geometry, o.material.clone());
    m.material.color.set(color);
    m.castShadow = true;
    m.bind(new THREE.Skeleton(o.skeleton.bones.map(b => bones[b.name]), o.skeleton.boneInverses), o.bindMatrix);
    armature.add(m); out.push(m);
  });
  return out;
}

/**
 * Создать персонажа.
 * o: { sex:'m'|'f', skin, hair, hairColor, beard, trim, suit, num, height, build, ghoul, dirt, weapon, bracelet, anim }
 */
export async function createCharacter(o = {}) {
  o = { sex: 'm', skin: SKIN_TONES[1], hair: 'Hair_SimpleParted', hairColor: HAIR_COLORS[1], beard: false, trim: TRIM_COLORS[0],
    suit: '#2d5fb0', num: '77', height: 1, build: 0.5, ghoul: false, weapon: false, bracelet: true, anim: 'idle', ...o };
  const B = await loadCharacterBase();
  const src = B[o.sex];
  const root = SkeletonUtils.clone(src.scene);
  root.name = 'character';
  let body;
  root.traverse(m => {
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    if (/Superhero/i.test(m.material.name)) { m.material = makeBodyMaterial(m.material, o); body = m; }
    else if (/Hair/i.test(m.material.name)) { m.material = m.material.clone(); m.material.color.set(o.ghoul ? '#3a3a30' : o.hairColor); if (o.android) m.visible = false; }
    else if (/Eye/i.test(m.material.name) && o.android) { m.material = m.material.clone(); m.material.emissive = new THREE.Color('#58e1ff'); m.material.emissiveIntensity = 2.5; }
  });
  const hairs = [];
  if (o.hair && !o.ghoul && !o.android) hairs.push(...attachSkinned(await loadGLTF(`chars/${o.hair}.glb`), root, o.hairColor));
  if (o.beard && o.sex === 'm') hairs.push(...attachSkinned(await loadGLTF('chars/Hair_Beard.glb'), root, o.hairColor));
  if (o.ghoul && Math.random() < 0.5) hairs.push(...attachSkinned(await loadGLTF('chars/Hair_Long.glb'), root, '#4a463a'));

  // телосложение: ширина плеч/грудной клетки и рост
  const scaleBone = (n, x, y = 1, z = x) => { const b = root.getObjectByName(n); if (b) b.scale.set(x, y, z); };
  function applyBuild(bd) {
    const kx = 0.93 + bd * 0.13, kz = 0.96 + bd * 0.09;   // пределы подобраны: на краях плечи не раздуваются
    scaleBone('spine_03', kx, 1, kz);
    scaleBone('neck_01', 1 / kx, 1, 1 / kz);   // голова не раздувается вместе с грудью
    for (const n of ['upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r']) scaleBone(n, 0.95 + bd * 0.1, 1, 0.95 + bd * 0.1);
  }
  applyBuild(o.build);
  root.scale.setScalar(o.height);

  // ботинки: геометрия строится по вершинам стопы в позе привязки и скиннится на тот же скелет (идёт за стопой и носком)
  {
    const P = body.geometry.attributes.position, bones = body.skeleton.bones;
    const bi = n => bones.findIndex(b => b.name === n);
    const bootMat = new THREE.MeshStandardMaterial({ color: o.ghoul ? '#1c1712' : '#2c1e14', roughness: 0.5, metalness: 0.05 });
    for (const side of ['l', 'r']) {
      const sgn = side === 'l' ? 1 : -1;
      const b = new THREE.Box3();
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), x = P.getX(i); if (y < 0.1 && x * sgn > 0) b.expandByPoint(new THREE.Vector3(x, y, P.getZ(i))); }
      if (b.isEmpty()) continue;
      const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      const g = new THREE.SphereGeometry(1, 28, 16);
      const gp = g.attributes.position;
      const fi = bi('foot_' + side), ti = bi('ball_' + side);
      const idx = [], wts = [];
      for (let i = 0; i < gp.count; i++) {
        let x = gp.getX(i) * sz.x * 0.55 + c.x, y = gp.getY(i) * 0.088 + 0.03, z = gp.getZ(i) * sz.z * 0.57 + c.z + 0.012;
        y = Math.max(y, 0.004);
        gp.setXYZ(i, x, y, z);
        const front = THREE.MathUtils.smoothstep(z, c.z + sz.z * 0.05, c.z + sz.z * 0.3);
        idx.push(fi, ti < 0 ? fi : ti, 0, 0); wts.push(1 - front, front, 0, 0);
      }
      g.computeVertexNormals();
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
      const m = new THREE.SkinnedMesh(g, bootMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      body.parent.add(m); m.bind(body.skeleton, body.bindMatrix);
    }
  }

  // браслет «Пульс-3» на левом предплечье
  if (o.bracelet && !o.ghoul) {
    const arm = root.getObjectByName('lowerarm_l');
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: '#4b4d45', metalness: 0.8, roughness: 0.38 });
    const body3 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.08), metal); body3.castShadow = true; g.add(body3);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.07), new THREE.MeshStandardMaterial({ color: '#ffb000', emissive: '#ffb000', emissiveIntensity: 2.2 }));
    screen.position.set(0, 0, 0.041); g.add(screen);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 12), metal); knob.rotation.z = Math.PI / 2; knob.position.set(0.045, 0.03, 0); g.add(knob);
    // кость предплечья направлена вдоль своей оси Y
    g.position.set(0, 0.17, 0); g.rotation.set(0, 0, 0);
    arm.add(g); root.userData.bracelet = g;
  }
  // оружие в правой руке
  if (o.weapon) {
    const gun = await propPick('service_pistol', ['service_pistol_pistol_a', 'service_pistol_slide_a', 'service_pistol_hammer_a', 'service_pistol_trigger_a', 'service_pistol_magazine_loaded'], { center: false });
    gun.children[0].position.set(-0.06, -0.01, 0);
    gun.scale.setScalar(1.0);
    const hand = root.getObjectByName('hand_r');
    gun.position.set(-0.02, 0.10, 0.03);
    gun.rotation.set(0, Math.PI, -Math.PI / 2);
    hand.add(gun); root.userData.gun = gun;
  }

  const mixer = new THREE.AnimationMixer(root);
  const clips = B.clips[o.sex];
  let current = null;
  const ch = {
    root, mixer, body, hairs, opts: o, spineBend: o.ghoul ? 0.35 : 0,
    play(name, { fade = 0.3, speed = 1, once = false, offset = 0 } = {}) {
      const clip = clips[ANIM[name] || name];
      if (!clip) { console.warn('нет анимации', name); return; }
      const a = mixer.clipAction(clip);
      a.reset(); a.timeScale = speed; a.time = offset * clip.duration;
      a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
      if (current && current !== a) current.crossFadeTo(a, fade, false);
      a.play(); current = a; return a;
    },
    update(dt) {
      mixer.update(dt);
      if (this.spineBend) { const s = root.getObjectByName('spine_02'); if (s) s.rotation.x += this.spineBend; }
    },
    setDebug(v) { body.material.userData.u.uDebug.value = v ? 1 : 0; },
    /** Живое изменение без пересборки модели (редактор). */
    set(p) {
      const u = body.material.userData.u;
      if (p.suit) u.uSuit.value.set(p.suit);
      if (p.trim) u.uTrim.value.set(p.trim);
      if (p.skin) u.uSkin.value.copy(skinTint(p.skin));
      if (p.dirt !== undefined) u.uDirt.value = p.dirt;
      if (p.num !== undefined) { u.uNumTex.value.dispose(); u.uNumTex.value = numberTexture(p.num || ' '); }
      if (p.hairColor) { hairs.forEach(h => h.material.color.set(p.hairColor)); root.traverse(m => { if (m.isMesh && /Hair/i.test(m.material.name)) m.material.color.set(p.hairColor); }); }
      if (p.height !== undefined) root.scale.setScalar(p.height);
      if (p.build !== undefined) applyBuild(p.build);
      Object.assign(o, p);
    },
    dispose() { root.removeFromParent(); root.traverse(m => { if (m.isMesh && m.material.userData.u) m.material.dispose(); }); },
  };
  ch.play(o.anim, { fade: 0, offset: Math.random(), speed: o.animSpeed ?? 1 });
  return ch;
}
