// 4. Пустошь + HUD: Вася целится в гулей, Маша бежит к заправке, DJ комментирует.
import * as THREE from 'three';
import { hero, P1, P2, MiniView } from '../cast.js';
import { roadX, height } from '../world/wasteland.js';

const FEED = [
  ['Маша', 'p', 'подобрала: <b>Стимулятор ×2</b>'],
  ['Вы', '', '+25 крышек · <b>Ящик с хламом</b>'],
  ['Маша', 'p', 'пинг: <b>Враг</b> — 3 гуля на дороге'],
  ['Тандем', '', 'шкала заполнена на <b>70%</b>'],
  ['Вы', '', 'навык <b>Взлом</b> +1'],
];

export default function hudScreen(ctx) {
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 1500);
  const group = new THREE.Group();
  let a, b, ghouls = [], face, faceView, t0 = 0, feedI = 0, feedT = 0;
  const px = roadX(0) - 1.0;

  function compass() {
    const marks = ['С', '', '', 'СВ', '', '', 'В', '', '', 'ЮВ', '', '', 'Ю', '', '', 'ЮЗ', '', '', 'З', '', '', 'СЗ', '', ''];
    const extra = { 2: '<b class="e">✕✕✕</b>', 4: '<b class="q">◆</b>', 21: '<b class="p">▲</b>' };
    const one = marks.map((m, i) => extra[i] ?? (m ? `<b>${m}</b>` : '<i>·</i>')).join('');
    document.getElementById('compassStrip').innerHTML = one + one + one;
  }
  function segs(id, n, on) { const el = document.getElementById(id); el.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < on ? '' : 'off'}"></i>`).join(''); }
  function radar(t) {
    const c = document.getElementById('radar').getContext('2d'), W = 200, R = 100;
    c.clearRect(0, 0, W, W); c.save(); c.translate(R, R);
    c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1; for (const r of [33, 66, 99]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
    // дорога и постройки
    c.strokeStyle = 'rgba(232,220,190,.45)'; c.lineWidth = 9; c.beginPath(); c.moveTo(-6, 100); c.quadraticCurveTo(4, 0, 14, -100); c.stroke();
    c.fillStyle = 'rgba(232,220,190,.25)'; c.fillRect(30, -48, 26, 18); c.fillRect(-60, -26, 14, 10); c.fillRect(-72, -12, 12, 10);
    c.fillStyle = '#ffcf5c'; c.beginPath(); c.moveTo(40, -42); c.lineTo(46, -36); c.lineTo(40, -30); c.lineTo(34, -36); c.fill();    // цель квеста
    c.fillStyle = '#58d4ff'; c.beginPath(); c.arc(18 + Math.sin(t * 0.5) * 2, -26, 5, 0, 7); c.fill();                               // напарник
    c.fillStyle = '#e0503a'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-10 + i * 8, -78 + ((t * 2 + i * 3) % 20), 4, 0, 7); c.fill(); }
    c.strokeStyle = `rgba(141,255,90,${0.5 + Math.sin(t * 3) * 0.3})`; c.lineWidth = 2; c.beginPath(); c.arc(-26, -18, 10, 0, 7); c.stroke();   // радиация
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.fill();
    c.restore();
  }
  function pushFeed() {
    const [who, cls, txt] = FEED[feedI++ % FEED.length];
    const el = document.getElementById('feed'); const d = document.createElement('div'); d.innerHTML = `<span class="${cls}">${who}</span> ${txt}`;
    el.prepend(d); while (el.children.length > 4) el.lastChild.remove();
  }

  // маршрут Маши к заправке
  const path = new THREE.CatmullRomCurve3([new THREE.Vector3(roadX(-3) + 1.8, 0, -3), new THREE.Vector3(roadX(-12) + 3.5, 0, -12), new THREE.Vector3(roadX(-24) + 6.5, 0, -24), new THREE.Vector3(roadX(-34) + 9.5, 0, -34)]);

  return {
    id: 'hud', camera, look: { bloom: 0.3, exposure: 1.0, vignette: 0.32, contrast: 1.08, sat: 1.05, tint: [1.05, 1.0, 0.93] },
    async init() {
      const w = ctx.wasteland;
      [a, b] = await Promise.all([hero(P1, { anim: 'aim', weapon: true, dirt: 0.55 }), hero(P2, { anim: 'jog', dirt: 0.55 })]);
      a.root.position.set(px, height(px, 0), 0); a.root.rotation.y = Math.PI + 0.12;
      group.add(a.root, b.root);
      for (let i = 0; i < 4; i++) {
        const g = await hero({ sex: i === 1 ? 'f' : 'm', ghoul: true, hair: '', build: 0.2 + i * 0.15 }, { anim: 'walk', animSpeed: 0.55 + i * 0.06 });
        g.start = new THREE.Vector3(roadX(-30) - 4 + i * 2.6, 0, -30 - (i % 2) * 3 - i);
        g.root.position.copy(g.start); g.speed = 0.45 + i * 0.05; group.add(g.root); ghouls.push(g);
      }
      w.scene.add(group);
      compass(); segs('hpSegs', 24, 20); segs('apSegs', 24, 17);
      // портрет напарника — отдельная мини-сцена
      faceView = new MiniView(document.getElementById('pFace'), { fov: 22 });
      face = await hero(P2, { anim: 'talk', dirt: 0.55 });
      faceView.scene.add(face.root);
      const k = new THREE.DirectionalLight('#ffe0bd', 2.5); k.position.set(1.5, 2, 2); faceView.scene.add(k);
      const rim = new THREE.DirectionalLight('#58d4ff', 2); rim.position.set(-2, 1.5, -1.5); faceView.scene.add(rim);
      for (let i = 0; i < 3; i++) pushFeed();
    },
    enter() {
      this.scene = ctx.wasteland.scene; group.parent || ctx.wasteland.scene.add(group); t0 = null;
      const s = ctx.wasteland.sun; s.target.position.set(px, 0, -15); s.position.copy(s.target.position).add(new THREE.Vector3(0.80, 0.30, 0.58).normalize().multiplyScalar(80));
    },
    leave() {},
    update(t, dt) {
      if (t0 === null) t0 = t; const k = t - t0;
      ctx.wasteland.update(t, dt);
      a.update(dt); b.update(dt); face?.update(dt);
      // Маша бежит по кругу маршрута
      const u = (k * 0.035) % 1, p = path.getPointAt(u), p2 = path.getPointAt(Math.min(u + 0.01, 1));
      b.root.position.set(p.x, height(p.x, p.z), p.z); b.root.rotation.y = Math.atan2(p2.x - p.x, p2.z - p.z);
      ghouls.forEach(g => { g.update(dt); g.root.position.z += g.speed * dt; g.root.position.x += Math.sin(k * 0.6 + g.speed * 10) * 0.1 * dt;
        if (g.root.position.z > -9) g.root.position.copy(g.start); g.root.position.y = height(g.root.position.x, g.root.position.z); g.root.rotation.y = 0.05; });
      // камера через плечо
      camera.position.set(px + 0.95 + Math.sin(k * 0.9) * 0.01, height(px, 0) + 1.74 + Math.sin(k * 1.4) * 0.008, 2.35);
      camera.lookAt(roadX(-30) + 2.6, 1.05, -30);
      if (faceView) { const hb = face.root.getObjectByName('Head'); const hp = new THREE.Vector3(); hb.getWorldPosition(hp);
        faceView.camera.position.set(hp.x + 0.12, hp.y + 0.02, hp.z + 0.62); faceView.camera.lookAt(hp.x, hp.y - 0.01, hp.z); faceView.render(); }
      radar(k);
      document.getElementById('compassStrip').style.transform = `translateX(${-520 - Math.sin(k * 0.25) * 14}px)`;
      if ((feedT += dt) > 3.2) { feedT = 0; pushFeed(); }
    },
  };
}
