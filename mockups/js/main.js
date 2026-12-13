// Точка входа макета: загрузка, экраны, цикл.
import * as THREE from 'three';
import { renderer, progress, QUALITY, setQuality } from './core.js';
import { createPost } from './post.js';
import { buildVault } from './world/vault.js';
import { buildWasteland } from './world/wasteland.js';
import menuScreen from './screens/menu.js';
import editorScreen from './screens/editor.js';
import escapeScreen from './screens/escape.js';
import hudScreen from './screens/hud.js';
import pipScreen from './screens/pip.js';
import buildScreen from './screens/build.js';
import hubScreen from './screens/hub.js';
import { audio } from './audio.js';

document.getElementById('app').appendChild(renderer.domElement);
const post = createPost();
const ctx = { renderer, post, screens: {}, current: null };
const loading = document.getElementById('loading'), bar = document.getElementById('loadBar');
progress.onChange = () => { bar.style.width = `${Math.round(100 * progress.done / Math.max(1, progress.total))}%`; };
const TIPS = [
  'Совет: вдвоём поднимать друга быстрее, чем ждать, пока он сам встанет. Он не встанет.',
  'Совет: проверка навыка в диалоге берётся у лучшего из вас двоих — договоритесь о ролях.',
  'Совет: если ответили по-разному — решает «Монетка судьбы». Проигравший получает утешительный бонус.',
  'Совет: тандем копится, пока вы рядом. Двойной Прицел-Пульс — лучший способ встретить гулей.',
];
document.getElementById('loadTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];

const ready = {}, done = {};
async function initScreen(id) {
  if (!ready[id]) ready[id] = ctx.screens[id].init().then(() => { done[id] = true; });
  return ready[id];
}

let switching = 0;
async function show(id) {
  const token = ++switching;
  const s = ctx.screens[id];
  document.querySelectorAll('#mocknav button').forEach(b => b.classList.toggle('on', b.dataset.s === id));
  const needsWaste = id === 'hud' || id === 'pip' || id === 'build';
  if (!done[id] || (id === 'pip' && !done.hud)) loading.classList.remove('hide');
  if (needsWaste) { await wasteReady; if (id === 'pip') await initScreen('hud'); }
  await initScreen(id);
  if (token !== switching) return;
  ctx.current?.leave?.();
  document.querySelectorAll('.screen').forEach(el => el.classList.toggle('on', el.id === 's-' + id));
  ctx.current = s;
  if (s.background) { ctx.screens[s.background].enter(); }
  s.enter();
  const view = s.background ? ctx.screens[s.background] : s;
  post.set(view.scene, view.camera, { ...view.look, ...(s.background ? s.look : {}) });
  loading.classList.add('hide');
  history.replaceState(null, '', '#' + id);
  audio.setScene(id);
}

// ---------- запуск ----------
ctx.vault = await buildVault();
for (const [id, make] of [['menu', menuScreen], ['editor', editorScreen], ['escape', escapeScreen], ['hud', hudScreen], ['pip', pipScreen], ['build', buildScreen], ['hub', hubScreen]]) ctx.screens[id] = make(ctx);
const wasteReady = (async () => { ctx.wasteland = await buildWasteland(); })();
const start = location.hash.slice(1);
await show(ctx.screens[start] ? start : 'menu');
// фоном догружаем остальное
(async () => { for (const id of ['editor', 'escape']) await initScreen(id); await wasteReady; await initScreen('hud'); await initScreen('pip'); await initScreen('build'); await initScreen('hub'); window.__allReady = true; })();

document.querySelectorAll('#mocknav button').forEach(b => b.onclick = () => show(b.dataset.s));
// звук: браузер разрешает его только после первого действия пользователя
addEventListener('pointerdown', () => audio.start()); addEventListener('keydown', () => audio.start());
document.addEventListener('click', e => { if (e.target.closest('button, .bitem, .mainmenu li, .choices li, .ptabs span, .psub span, .chips button, .swatches i')) audio.click(); });
const sb = document.getElementById('soundBtn'); const sbText = () => sb.textContent = audio.on ? '♪ Звук: вкл' : '♪ Звук: выкл';
sbText(); sb.onclick = e => { e.stopPropagation(); audio.toggle(); sbText(); };
const qs = document.getElementById('qualitySel');
qs.innerHTML = Object.entries(QUALITY.presets).map(([k, p]) => `<option value="${k}" ${k === QUALITY.key ? 'selected' : ''}>Графика: ${p.name}</option>`).join('');
qs.onchange = () => setQuality(qs.value);
document.getElementById('bNeonInput').addEventListener('input', e => ctx.screens.build.setText(e.target.value.toUpperCase()));
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const map = { 1: 'menu', 2: 'editor', 3: 'escape', 4: 'hud', 5: 'pip', 6: 'build', 7: 'hub' };
  if (map[e.key] && ctx.current?.id !== 'escape') return show(map[e.key]);
  if (e.key === 'Tab' && ctx.current?.id === 'hud') { e.preventDefault(); return show('pip'); }
  if (e.key === 'Tab' && ctx.current?.id === 'pip') { e.preventDefault(); return show('hud'); }
  if ((e.key === 'b' || e.key === 'и') && ctx.current?.id === 'hud') return show('build');
  if ((e.key === 'b' || e.key === 'и') && ctx.current?.id === 'build') return show('hud');
  ctx.current?.keydown?.(e);
});

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); post.resize();
  Object.values(ctx.screens).forEach(s => { if (s.camera) { s.camera.aspect = innerWidth / innerHeight; s.camera.updateProjectionMatrix(); } });
});

const clock = new THREE.Clock();
let loopErr = false;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  const s = ctx.current; if (!s) return;
  try { s.update(t, dt); if (!s.background) ctx.vault.update(t); audio.update(); }
  catch (err) { if (!loopErr) console.error(err); loopErr = true; }
  post.render(t);
});
window.__ready = true;
window.__ctx = ctx;   // для отладки и тестов (tools/shoot.mjs --eval)
