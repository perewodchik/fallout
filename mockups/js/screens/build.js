// 6. Строительство: лагерь банды у заправки «Атом-Ойл». Сетка, призрак, опора, бюджет, мебель, точки возрождения.
import * as THREE from 'three';
import { hero, P1, P2, KLOD } from '../cast.js';
import { Klod, klodUI, bindKlodInput } from '../klod/klod.js';
import { BaseWorld } from '../klod/base.js';
import { audio } from '../audio.js';
import { BuildZone, CATALOG, ITEM, RES, MATERIALS, CELL, LEVEL } from '../building.js';
import { BUILD_ZONE, height } from '../world/wasteland.js';

// заготовка: дом наполовину достроен — видно, как работает стройка
const PRESET = [
  ...[[2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [2, 4], [3, 4], [4, 4], [5, 3], [5, 4]].map(([gx, gz]) => ['foundation', { gx, gz, lv: 0 }, 'concrete']),
  ['wall', { gx: 2, gz: 2, dir: 0, lv: 0 }], ['wall_window', { gx: 3, gz: 2, dir: 0, lv: 0 }], ['wall', { gx: 4, gz: 2, dir: 0, lv: 0 }],
  ['wall', { gx: 2, gz: 2, dir: 1, lv: 0 }], ['wall_window', { gx: 2, gz: 3, dir: 1, lv: 0 }], ['wall', { gx: 2, gz: 4, dir: 1, lv: 0 }],
  ['wall', { gx: 5, gz: 2, dir: 1, lv: 0 }], ['wall_door', { gx: 5, gz: 3, dir: 1, lv: 0 }, 'wood'], ['wall_window', { gx: 5, gz: 4, dir: 1, lv: 0 }, 'wood'],
  ['wall_window', { gx: 2, gz: 5, dir: 0, lv: 0 }], ['wall', { gx: 3, gz: 5, dir: 0, lv: 0 }], ['half_wall', { gx: 4, gz: 5, dir: 0, lv: 0 }],
  ['floor', { gx: 2, gz: 2, lv: 1 }], ['floor', { gx: 3, gz: 2, lv: 1 }], ['floor', { gx: 4, gz: 2, lv: 1 }], ['floor', { gx: 2, gz: 3, lv: 1 }],
  ['barricade', { gx: 0, gz: 0, dir: 0, lv: 0 }], ['barricade', { gx: 1, gz: 0, dir: 0, lv: 0 }], ['fence', { gx: 2, gz: 0, dir: 0, lv: 0 }], ['fence', { gx: 3, gz: 0, dir: 0, lv: 0 }],
  ['fence', { gx: 0, gz: 0, dir: 1, lv: 0 }], ['fence', { gx: 0, gz: 1, dir: 1, lv: 0 }], ['barricade', { gx: 0, gz: 2, dir: 1, lv: 0 }],
];
// мебель в локальных координатах зоны (центр зоны = 0,0)
const FURN = [
  ['bed', -4.3, 0, -1.6, Math.PI / 2], ['bed', -4.3, 0, 0.6, Math.PI / 2], ['chest', -1.3, 0, -2.6, 0], ['workbench', 0.3, 0, -2.55, 0],
  ['radio', -0.2, 0, 1.4, Math.PI], ['sofa', -2.2, 0, 1.4, Math.PI], ['lamp', -2, 0, -1.0, 0], ['shelf', -5.2, 0, -2.5, 0],
  ['beacon', 3.6, 0, -1.6, 0], ['generator', 3.7, 0, 3.3, -0.6], ['turret', -7, 0, -7, 0.8], ['neon', 2.1, 2.62, 0, Math.PI / 2],
  ['chair', 1.2, 0, -1.6, 2.4],
];

export default function buildScreen(ctx) {
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 1500);
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(2, 2);
  let zone, ghost, ghostKey = '', sel = { cat: 'structure', item: 'wall', material: 'metal', rot: 0, text: 'ПИЖАМЫ' };
  let hoverDel = null, status = { status: 'bad', reason: '' }, placement = null, planner = false;
  let yaw = 0.8, pitch = 0.5, dist = 17, a, b, mashaGhost, feedT = 0, kc, kWorld, klod;
  const target = new THREE.Vector3();
  const $ = id => document.getElementById(id);

  // ---------- интерфейс ----------
  function renderPalette() {
    $('bTabs').innerHTML = Object.entries(CATALOG).map(([k, c]) => `<button data-c="${k}" class="${k === sel.cat ? 'on' : ''}"><i>${c.icon}</i>${c.name}</button>`).join('');
    $('bTabs').querySelectorAll('button').forEach(b => b.onclick = () => { sel.cat = b.dataset.c; sel.item = CATALOG[sel.cat].items[0].id; renderPalette(); refreshGhost(); });
    $('bItems').innerHTML = CATALOG[sel.cat].items.map(it => `<div class="bitem ${it.id === sel.item ? 'on' : ''}" data-i="${it.id}"><b>${it.name}</b><span>${Object.entries(it.cost).map(([r, n]) => `${RES[r]} ${n}`).join(' · ')}</span>${it.note ? `<em>${it.note}</em>` : ''}</div>`).join('');
    $('bItems').querySelectorAll('.bitem').forEach(d => d.onclick = () => { sel.item = d.dataset.i; renderPalette(); refreshGhost(); });
    const it = ITEM[sel.item];
    $('bMat').style.display = it.mat ? '' : 'none';
    $('bMat').innerHTML = Object.entries(MATERIALS).map(([k, m]) => `<button data-m="${k}" class="${k === sel.material ? 'on' : ''}">${m.name}</button>`).join('');
    $('bMat').querySelectorAll('button').forEach(b => b.onclick = () => { sel.material = b.dataset.m; renderPalette(); refreshGhost(); });
    $('bNeon').style.display = sel.item === 'neon' ? '' : 'none';
  }
  function renderStats() {
    $('bBudget').style.width = `${Math.round(100 * zone.used / zone.budget)}%`;
    $('bBudgetT').textContent = `${zone.used} / ${zone.budget}`;
    const pw = zone.powerBalance(); $('bPower').innerHTML = `<b class="${pw < 0 ? 'neg' : ''}">${pw >= 0 ? '+' : ''}${pw}</b>`;
    const beds = [...zone.pieces.values()].filter(p => p.type === 'bed').length, beacon = [...zone.pieces.values()].some(p => p.type === 'beacon');
    $('bSpawn').innerHTML = `кровати ${beds} · маяк ${beacon ? '✔' : '—'}`;
    $('bStash').innerHTML = Object.entries(zone.stash).map(([r, n]) => `<div><span>${RES[r]}</span><b>${n}</b></div>`).join('');
  }
  function renderSel() {
    const it = ITEM[sel.item], cls = status.status === 'ok' ? 'ok' : status.status === 'weak' ? 'warn' : 'bad';
    $('bSel').innerHTML = `<div class="name">${it.name}${it.mat ? ` <span class="muted">· ${MATERIALS[sel.material].name}</span>` : ''}</div>
      <div class="cost">${Object.entries(it.cost).map(([r, n]) => `<span class="${(zone.stash[r] ?? 0) < n ? 'lack' : ''}">${RES[r]} ${n}<small>/${zone.stash[r] ?? 0}</small></span>`).join('')}<span>нагрузка ${it.load}</span></div>
      <div class="st ${cls}">${hoverDel ? `Разобрать: ${ITEM[hoverDel.type].name} — вернётся 75% материалов` : status.reason}</div>`;
  }
  function note(html) { const f = $('bFeed'), d = document.createElement('div'); d.innerHTML = html; f.prepend(d); while (f.children.length > 4) f.lastChild.remove(); }

  // ---------- призрак и размещение ----------
  async function refreshGhost() {
    const key = `${sel.item}:${sel.material}:${sel.text}`;
    if (key === ghostKey) return; ghostKey = key;
    const g = await zone.makeGhost(sel.item, sel.material, { text: sel.text });
    if (ghostKey !== key) return;
    ghost?.removeFromParent(); ghost = g; zone.group.add(ghost); renderSel();
  }
  function computePlacement() {
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObjects([zone.group, ctx.wasteland.groundMesh], true).filter(h => !h.object.userData.isGhost && h.object.visible);
    hoverDel = null;
    if (!hits.length) return null;
    const h = hits[0], local = zone.group.worldToLocal(h.point.clone());
    if (delMode && h.object.userData.pieceId) { hoverDel = zone.pieces.get(h.object.userData.pieceId); return null; }
    const it = ITEM[sel.item], half = zone.size / 2;
    const fx = local.x / CELL + half, fz = local.z / CELL + half, gx = Math.floor(fx), gz = Math.floor(fz);
    const y = Math.max(0, local.y);
    if (it.kind === 'cell') {
      let lv = it.id === 'foundation' ? 0 : Math.max(it.id === 'stairs' ? 0 : 1, Math.round(y / LEVEL + (it.id === 'floor' ? 0.4 : 0)));
      if (it.id === 'roof') lv = Math.max(0, Math.round(y / LEVEL) - 0) || 1;
      return { gx, gz, lv, rot: sel.rot };
    }
    if (it.kind === 'edge') {
      const ux = fx - gx, uz = fz - gz, d = [uz, 1 - uz, ux, 1 - ux], m = d.indexOf(Math.min(...d));
      const lv = Math.max(0, Math.floor(y / LEVEL + 0.08));
      return m === 0 ? { gx, gz, dir: 0, lv } : m === 1 ? { gx, gz: gz + 1, dir: 0, lv } : m === 2 ? { gx, gz, dir: 1, lv } : { gx: gx + 1, gz, dir: 1, lv };
    }
    const sx = Math.round(local.x * 4) / 4, sz = Math.round(local.z * 4) / 4;
    return { x: sx, y: sel.item === 'neon' ? Math.max(y, 2.3) : y, z: sz, rot: sel.rot * Math.PI / 12 };
  }
  let delMode = false;
  function placeGhost() {
    if (!ghost) return;
    placement = computePlacement();
    ghost.visible = !!placement && !delMode;
    zone.pieces.forEach(p => zone.tint(p, p === hoverDel ? '#ff3a2a' : p.support <= 1 && p.kind !== 'free' ? (p.support === 0 ? '#ff4a3a' : '#ffcf5c') : null));
    if (!placement) { renderSel(); return; }
    const it = ITEM[sel.item], probe = { ...placement, type: sel.item, kind: it.kind };
    zone.transformFor(probe, ghost);
    status = zone.validate(probe);
    BuildZone.setGhostStatus(ghost, status.status);
    renderSel();
  }
  async function tryPlace() {
    if (delMode) { if (hoverDel) { note(`Разобрано: <b>${ITEM[hoverDel.type].name}</b>`); zone.remove(hoverDel.id); hoverDel = null; renderStats(); } return; }
    if (!placement || !status.ok) return;
    const p = await zone.build(sel.item, { ...placement, text: sel.text }, sel.material);
    zone.recomputeSupport(); renderStats(); audio.place(); note(`Вы поставили: <b>${ITEM[p.type].name}</b>`);
    if (p.type === 'bed') note('Точка возрождения обновлена: <b>кровать в лагере</b>');
  }

  // ---------- управление ----------
  let rmb = null;
  const canvas = () => ctx.renderer.domElement;
  const active = () => ctx.current?.id === 'build';
  function onMove(e) { if (!active()) return; mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    if (rmb) { yaw -= (e.clientX - rmb.x) * 0.006; pitch = THREE.MathUtils.clamp(pitch + (e.clientY - rmb.y) * 0.004, 0.2, 1.45); rmb = { x: e.clientX, y: e.clientY }; } }
  function onDown(e) { if (!active() || e.target !== canvas()) return; if (e.button === 2) rmb = { x: e.clientX, y: e.clientY }; if (e.button === 0) tryPlace(); }
  function onUp(e) { if (e.button === 2) rmb = null; }
  function onWheel(e) { if (active() && e.target === canvas()) dist = THREE.MathUtils.clamp(dist + e.deltaY * 0.02, 8, 48); }

  return {
    id: 'build', camera, look: { bloom: 0.35, exposure: 1.0, vignette: 0.3, contrast: 1.06, tint: [1.04, 1.0, 0.94] },
    async init() {
      const w = ctx.wasteland, base = height(BUILD_ZONE.x, BUILD_ZONE.z) + 0.15;
      zone = new BuildZone({ name: 'Лагерь у «Атом-Ойл»', origin: new THREE.Vector3(BUILD_ZONE.x, base, BUILD_ZONE.z), size: 8, budget: 1200, groundAt: height });
      w.scene.add(zone.group);
      zone.stash = { steel: 400, wood: 200, concrete: 160, screws: 200, copper: 60, cloth: 60, electronics: 30, glue: 40 };
      for (const [type, p, m] of PRESET) await zone.build(type, p, m || 'metal');
      for (const [type, x, y, z, r] of FURN) await zone.build(type, { x, y: y || 0, z, rot: r, text: 'ПИЖАМЫ' });
      zone.stash = { steel: 142, wood: 61, concrete: 48, screws: 53, copper: 18, cloth: 22, electronics: 9, glue: 12 };
      zone.recomputeSupport();
      target.copy(zone.origin).add(new THREE.Vector3(0.5, 1.2, 0));
      // герои: Вася чинит недостроенную стену, Маша ставит свою деталь (её призрак — голубой)
      [a, b] = await Promise.all([hero(P1, { anim: 'fix', dirt: 0.5 }), hero(P2, { anim: 'interact', dirt: 0.5 })]);
      a.root.position.copy(zone.origin).add(new THREE.Vector3(1.9, 0, 3.4)); a.root.rotation.y = Math.PI;
      b.root.position.copy(zone.origin).add(new THREE.Vector3(5.2, 0, -3.0)); b.root.rotation.y = -0.6;
      zone.group.parent.add(a.root, b.root);
      mashaGhost = await zone.makeGhost('wall', 'wood'); BuildZone.setGhostStatus(mashaGhost, 'ok', '#58d4ff');
      zone.transformFor({ kind: 'edge', gx: 6, gz: 3, dir: 1, lv: 0 }, mashaGhost); zone.group.add(mashaGhost);
      const tag = document.createElement('div'); tag.className = 'ghosttag'; tag.textContent = 'Маша ставит: Стена (дерево)'; $('s-build').appendChild(tag); this._tag = tag;
      // Клод на площадке: строит по просьбе (план → «Так нормально?» → стройка)
      kc = await hero(KLOD, { anim: 'idle' });
      kc.root.position.copy(zone.origin).add(new THREE.Vector3(4.2, 0, 4.6)); kc.root.rotation.y = -2.4; zone.group.parent.add(kc.root);
      kWorld = new BaseWorld({ zone, klod: kc, camera, renderer: ctx.renderer, players: [{ id: 'p1', name: 'Вася', status: 'строит' }, { id: 'p2', name: 'Маша', status: 'ставит стену' }],
        feed: note, onBuilt: q => { renderStats(); if (q) audio.place(); } });
      klod = new Klod({ world: kWorld, body: kWorld, ui: klodUI({ log: 'bKLog', state: 'bKState', lamp: 'bKLamp', mode: 'bKMode', card: 'bKCard' }), context: 'base', effort: 'medium' });
      bindKlodInput(klod, $('bKInput'), $('bKCard'), active);
      klod.ui.state('слушает');
      klod.ui.line('Клод', 'Склад проверил. Скажите, что построить — сначала покажу план.', 'k');
      this.klod = klod;
      renderPalette(); renderStats(); await refreshGhost();
      addEventListener('pointermove', onMove); addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('wheel', onWheel, { passive: true });
      addEventListener('contextmenu', e => { if (active()) e.preventDefault(); });
      note('Маша положила в сундук: <b>Сталь ×20</b>'); note('Налёт рейдеров ожидается через <b>1 игровой день</b>');
    },
    enter() {
      this.scene = ctx.wasteland.scene; zone.outline.visible = true; mouse.set(0.15, -0.1);
      const s = ctx.wasteland.sun; s.target.position.copy(zone.origin); s.position.copy(zone.origin).add(new THREE.Vector3(0.80, 0.30, 0.58).normalize().multiplyScalar(80));
    },
    leave() { zone.outline.visible = false; },
    keydown(e) {
      const k = e.key.toLowerCase();
      if (k === 'r' || k === 'к') { sel.rot = (sel.rot + 1) % (ITEM[sel.item].kind === 'free' ? 24 : 4); }
      if (k === 'x' || k === 'ч') { delMode = !delMode; note(delMode ? 'Режим разборки: наведите на деталь и нажмите ЛКМ' : 'Режим строительства'); }
      if (k === 'v' || k === 'м') planner = !planner;
      if (k === 'q' || k === 'й' || k === 'e' || k === 'у') { const cats = Object.keys(CATALOG); sel.cat = cats[(cats.indexOf(sel.cat) + (k === 'q' || k === 'й' ? cats.length - 1 : 1)) % cats.length]; sel.item = CATALOG[sel.cat].items[0].id; renderPalette(); refreshGhost(); }
    },
    setText(t) { sel.text = t || 'ПИЖАМЫ'; refreshGhost(); },
    update(t, dt) {
      ctx.wasteland.update(t, dt); zone.update(t); a.update(dt); b.update(dt); kc?.update(dt); kWorld?.update(t, dt);
      const p = planner ? 1.5 : pitch, d = planner ? 30 : dist;
      camera.position.set(target.x + Math.sin(yaw) * Math.cos(p) * d, target.y + Math.sin(p) * d, target.z + Math.cos(yaw) * Math.cos(p) * d);
      camera.lookAt(target);
      placeGhost();
      if (mashaGhost) { mashaGhost.userData.gm.opacity = 0.3 + Math.sin(t * 3) * 0.12; const v = mashaGhost.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 2.9, 0)).project(camera);
        this._tag.style.left = `${(v.x + 1) / 2 * innerWidth}px`; this._tag.style.top = `${(1 - v.y) / 2 * innerHeight}px`; this._tag.style.display = v.z < 1 ? '' : 'none'; }
      if ((feedT += dt) > 7) { feedT = 0; note(['Маша поставила: <b>Стена (дерево)</b>', 'Генератор: <b>+10</b> энергии', 'Маша: «Кровать Пети — на крышу?»'][Math.floor(t) % 3]); }
      $('bMode').textContent = delMode ? 'РАЗБОРКА' : planner ? 'ПЛАНИРОВЩИК' : 'СТРОИТЕЛЬСТВО';
    },
  };
}
