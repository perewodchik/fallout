// 1. Главное меню + лобби дуэта на фоне гермодвери.
import * as THREE from 'three';
import { hero, P1, P2 } from '../cast.js';

export default function menuScreen(ctx) {
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 200);
  const group = new THREE.Group();
  let a, b, t0 = 0;

  // псевдо-QR (макет): детерминированный узор с угловыми маркерами
  function drawQR() {
    const c = document.getElementById('qr').getContext('2d'), n = 21, s = 4;
    c.fillStyle = '#eee'; c.fillRect(0, 0, 84, 84); c.fillStyle = '#111';
    let seed = 4821; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (r() < 0.45) c.fillRect(x * s, y * s, s, s);
    for (const [x, y] of [[0, 0], [14, 0], [0, 14]]) { c.fillStyle = '#111'; c.fillRect(x * s, y * s, 7 * s, 7 * s); c.fillStyle = '#eee'; c.fillRect((x + 1) * s, (y + 1) * s, 5 * s, 5 * s); c.fillStyle = '#111'; c.fillRect((x + 2) * s, (y + 2) * s, 3 * s, 3 * s); }
  }

  const items = [...document.querySelectorAll('.mainmenu li')];
  items.forEach(li => li.addEventListener('mouseenter', () => { items.forEach(i => i.classList.remove('on')); li.classList.add('on'); }));

  return {
    id: 'menu', camera, look: { bloom: 0.35, exposure: 1.0, vignette: 0.45 },
    async init() {
      a = await hero(P1, { anim: 'sitTalk' });
      b = await hero(P2, { anim: 'talk' });
      a.root.position.set(5.6, 0, 2.75); a.root.rotation.y = Math.PI;
      b.root.position.set(4.2, 0, 1.9); b.root.rotation.y = -0.6;
      group.add(a.root, b.root);
      drawQR();
    },
    enter() {
      ctx.vault.setMode('calm'); ctx.vault.scene.add(group);
      this.scene = ctx.vault.scene; t0 = null;
    },
    leave() { group.removeFromParent(); },
    keydown(e) {
      const i = items.findIndex(li => li.classList.contains('on'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { items[i].classList.remove('on'); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].classList.add('on'); }
    },
    update(t, dt) {
      a.update(dt); b.update(dt);
      if (t0 === null) t0 = t; const k = t - t0;
      camera.position.set(-1.2 + Math.sin(k * 0.08) * 0.25, 2.3 + Math.sin(k * 0.11) * 0.04, 9.8);
      camera.lookAt(6.6, 1.0, 1.6);
      const W = innerWidth, H = innerHeight; camera.setViewOffset(W, H, W / 2 - (480 + (W - 400)) / 2, 0, W, H);
    },
  };
}
