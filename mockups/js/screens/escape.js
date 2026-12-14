// 3. Побег из Убежища 67: тревога, Маша держит рычаг, Вася держит на мушке офицера Хвата. Диалог с проверками и «встреванием» напарника.
import * as THREE from 'three';
import { hero, P1, P2, GUARD, KLOD } from '../cast.js';

export default function escapeScreen(ctx) {
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
  const group = new THREE.Group();
  let a, b, g1, g2, g3, kc, t0 = 0;
  const choices = [...document.querySelectorAll('#s-escape .choices li')];
  choices.forEach(li => li.addEventListener('mouseenter', () => { choices.forEach(c => c.classList.remove('sel')); li.classList.add('sel'); }));

  return {
    id: 'escape', camera, look: { bloom: 0.55, exposure: 1.1, vignette: 0.55, tint: [1.06, 0.97, 0.95], contrast: 1.1 },
    async init() {
      [a, b, g1, g2, g3] = await Promise.all([
        hero(P1, { anim: 'aim', weapon: true, dirt: 0.4 }),
        hero(P2, { anim: 'push', dirt: 0.4 }),
        hero(GUARD, { anim: 'aim' }),
        hero({ ...GUARD, sex: 'f', hair: 'Hair_BuzzedFemale', build: 0.5 }, { anim: 'pistolIdle' }),
        hero({ ...GUARD, hair: 'Hair_SimpleParted', skin: '#9a6644' }, { anim: 'pistolIdle' }),
      ]);
      const L = ctx.vault.anchors.lever;
      b.root.position.set(L.x - 0.05, 0, L.z + 0.72); b.root.rotation.y = Math.PI;       // спиной к камере, толкает рычаг
      a.root.position.set(1.2, 0, -3.0); a.root.rotation.y = Math.PI + 0.32;
      g1.root.position.set(-1.3, 0, -7.6); g1.root.rotation.y = 0.45;                       // офицер Хват у двери
      g2.root.position.set(-3.6, 0, -6.8); g2.root.rotation.y = 0.7;
      g3.root.position.set(-2.4, 0, -8.6); g3.root.rotation.y = 0.5;
      kc = await hero(KLOD, { anim: 'talk' }); kc.root.position.set(-0.4, 0, -3.9); kc.root.rotation.y = Math.PI - 0.25;   // Клод встревает в разговор
      group.add(a.root, b.root, g1.root, g2.root, g3.root, kc.root);
    },
    enter() { ctx.vault.setMode('alarm'); ctx.vault.scene.add(group); this.scene = ctx.vault.scene; t0 = null; choices[0].classList.add('sel'); },
    leave() { group.removeFromParent(); },
    keydown(e) { const n = +e.key; if (n >= 1 && n <= 5) { choices.forEach(c => c.classList.remove('sel')); choices[n - 1].classList.add('sel'); } },
    update(t, dt) {
      [a, b, g1, g2, g3, kc].forEach(c => c?.update(dt));
      if (t0 === null) t0 = t; const k = t - t0;
      // через плечо Васи на Хвата, гермодверь в кадре
      camera.position.set(2.05 + Math.sin(k * 0.7) * 0.02, 1.72 + Math.sin(k * 1.1) * 0.015, -1.35);
      camera.lookAt(-1.0, 1.45, -8.5);
      const s = Math.max(0, 14 - Math.floor(k)), v = Math.max(0, 9 - Math.floor(k));
      document.getElementById('leverT').textContent = `0:${String(s).padStart(2, '0')}`;
      document.getElementById('voteT').textContent = `0:${String(v).padStart(2, '0')}`;
    },
  };
}
