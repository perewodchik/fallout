// 4. Пустошь + HUD: Вася целится в гулей, Маша бежит к заправке, DJ комментирует.
import * as THREE from 'three';
import { hero, P1, P2, KLOD, MiniView } from '../cast.js';
import { Klod } from '../klod/klod.js';
import { KlodWorld } from '../klod/body.js';
import { audio } from '../audio.js';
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
  let a, b, ghouls = [], face, faceView, t0 = 0, feedI = 0, feedT = 0, kc, kWorld, klod, kFace, kFaceView;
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
  function pushFeed(item) {
    const [who, cls, txt] = item || FEED[feedI++ % FEED.length];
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
        g.hp = 3; g.alive = true; g.id = `e:ghoul_${17 + i}`;
        g.hit = n => { if (!g.alive) return; g.hp -= n; if (g.hp <= 0) { g.alive = false; g.deadT = 0; g.play('death', { once: true, fade: 0.15 }); } };
      }
      // Клод — андроид из Убежища 12, напарник на модели Claude
      kc = await hero(KLOD, { anim: 'idle', weapon: true });
      kc.root.position.set(px - 2.4, height(px - 2.4, -1.5), -1.5); kc.root.rotation.y = Math.PI; group.add(kc.root);
      const ents = new Map();
      const add = (id, kind, name, obj, extra = {}) => ents.set(id, { id, kind, name, obj, ...extra });
      add('p1', 'party', 'Вася', a.root, { status: () => 'целится' });
      add('p2', 'party', 'Маша', b.root, { status: () => 'бежит к заправке', down: () => false });
      ghouls.forEach(g => add(g.id, 'threat', 'гуль-бродяга ур.4', g.root, { alive: true, hit: n => g.hit(n), state: () => g.alive ? 'бредёт к нам' : 'мёртв' }));
      const crate = w.spots.crate;
      add('e:crate_3', 'container', 'армейский ящик', new THREE.Vector3(crate.x, height(crate.x, crate.z), crate.z), { note: 'закрыт', items: [['Патроны 10мм', 24], ['Стимулятор', 1], ['Бутылка Ядер-Колы', 2]] });
      w.cars.forEach((c, i) => add(`e:car_${i + 1}`, 'cover', 'машина под брезентом', c, { note: 'укрытие' }));
      add('e:barrel_rad', 'landmark', 'радиоактивные бочки и лужа', w.spots.rad, { note: 'радиация, не подходить' });
      add('e:campfire', 'landmark', 'костёр у лачуг', w.spots.fire);
      add('e:station', 'landmark', 'заправка «Атом-Ойл»', w.station.group, { note: 'цель квеста: бензин' });
      this.ents = ents;
      const $ = id => document.getElementById(id);
      let liveLine = null;
      const ui = {
        state: s => { $('kState').textContent = s; $('kLamp').className = 'lamp ' + ({ 'слушает': 'l', 'думает': 't', 'говорит': 's' }[s] || ''); },
        mode: (on, why) => { $('kMode').textContent = on ? `онлайн · ${why}` : `запасной режим · ${why}`; $('klodCard').classList.toggle('off', !on); },
        cost: usd => { $('kCost').textContent = `$${usd.toFixed(3)} за сессию`; },
        line: (who, text, cls) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = `<b>${who}:</b> ${text.replace(/</g, '&lt;')}`; $('kLog').appendChild(d); while ($('kLog').children.length > 7) $('kLog').firstChild.remove(); },
        stream: delta => { if (!liveLine) { liveLine = document.createElement('div'); liveLine.className = 'k'; liveLine.innerHTML = '<b>Клод:</b> '; $('kLog').appendChild(liveLine); } liveLine.append(delta); },
        streamEnd: () => { liveLine = null; },
        interim: t => { $('kInterim').textContent = t; },
      };
      kWorld = new KlodWorld(ents, { klod: kc, camera, height, renderer: ctx.renderer, feed: html => pushFeed(['Клод', 'k', html]), onEvent: text => klod?.event(text), onReflex: text => klod?.reflex(text) });
      klod = new Klod({ world: kWorld, body: kWorld, ui });
      klod.memory.push('Маша коллекционирует бутылки Ядер-Колы — не брать их без спроса', 'Вася дважды переехал меня на пикапе: про это можно шутить');
      this.klod = klod;
      ui.state('слушает');
      klod.ui.line('Клод', 'На связи. Держу дистанцию три метра. Если что — зовите голосом или пишите.', 'k');
      // ввод: Enter — текст, удержание Y — голос
      const input = $('kInput');
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { const t = input.value; input.value = ''; input.blur(); klod.hear(t, 'Вася'); } if (e.key === 'Escape') input.blur(); e.stopPropagation(); });
      let ptt = false;
      addEventListener('keydown', e => { if (ctx.current?.id !== 'hud' || e.target === input) return;
        if (e.key === 'Enter') { e.preventDefault(); input.focus(); }
        if ((e.key === 'y' || e.key === 'н') && !ptt) { ptt = true; klod.interrupt(); ui.state('слушает'); $('klodCard').classList.add('ptt');
          if (!klod.voice.listen(t => klod.hear(t, 'Вася'))) ui.line('Система', 'Распознавание речи недоступно в этом браузере — пишите через Enter (лучше всего Chrome или Edge).', 'sys'); } });
      addEventListener('keyup', e => { if ((e.key === 'y' || e.key === 'н') && ptt) { ptt = false; $('klodCard').classList.remove('ptt'); klod.voice.stopListening(); } });
      // портрет Клода
      kFaceView = new MiniView($('kFace'), { fov: 22 });
      kFace = await hero(KLOD, { anim: 'talk' }); kFaceView.scene.add(kFace.root);
      const kl = new THREE.DirectionalLight('#dfe9ff', 2.4); kl.position.set(1.5, 2, 2); kFaceView.scene.add(kl);
      const kr = new THREE.DirectionalLight('#58e1ff', 2.5); kr.position.set(-2, 1.5, -1.5); kFaceView.scene.add(kr);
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
      a.update(dt); b.update(dt); face?.update(dt); kc?.update(dt); kFace?.update(dt); kWorld?.update(t, dt); klod?.tick(kWorld?.inCombat);
      // Маша бежит по кругу маршрута
      const u = (k * 0.035) % 1, p = path.getPointAt(u), p2 = path.getPointAt(Math.min(u + 0.01, 1));
      b.root.position.set(p.x, height(p.x, p.z), p.z); b.root.rotation.y = Math.atan2(p2.x - p.x, p2.z - p.z);
      ghouls.forEach(g => { g.update(dt); const e = this.ents?.get(g.id); if (e) e.alive = g.alive;
        if (!g.alive) { if ((g.deadT += dt) > 12) { g.alive = true; g.hp = 3; g.root.position.copy(g.start); g.play('walk', { speed: 0.6 }); } return; }
        g.root.position.z += g.speed * dt; g.root.position.x += Math.sin(k * 0.6 + g.speed * 10) * 0.1 * dt;
        if (g.root.position.z > -9) g.root.position.copy(g.start); g.root.position.y = height(g.root.position.x, g.root.position.z); g.root.rotation.y = 0.05; });
      // камера через плечо
      camera.position.set(px + 0.95 + Math.sin(k * 0.9) * 0.01, height(px, 0) + 1.74 + Math.sin(k * 1.4) * 0.008, 2.35);
      camera.lookAt(roadX(-30) + 2.6, 1.05, -30);
      if (faceView) { const hb = face.root.getObjectByName('Head'); const hp = new THREE.Vector3(); hb.getWorldPosition(hp);
        faceView.camera.position.set(hp.x + 0.12, hp.y + 0.02, hp.z + 0.62); faceView.camera.lookAt(hp.x, hp.y - 0.01, hp.z); faceView.render(); }
      if (kFaceView) { const hb = kFace.root.getObjectByName('Head'); const hp = new THREE.Vector3(); hb.getWorldPosition(hp);
        kFaceView.camera.position.set(hp.x + 0.12, hp.y + 0.02, hp.z + 0.62); kFaceView.camera.lookAt(hp.x, hp.y - 0.01, hp.z); kFaceView.render(); }
      radar(k);
      { const r = ctx.wasteland.spots.rad, d = Math.hypot(camera.position.x - r.x, camera.position.z - r.z); audio.geiger(d < 14 ? (14 - d) * 0.9 : 0.15); }
      document.getElementById('compassStrip').style.transform = `translateX(${-520 - Math.sin(k * 0.25) * 14}px)`;
      if ((feedT += dt) > 3.2) { feedT = 0; pushFeed(); }
    },
  };
}
