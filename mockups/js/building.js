// Система строительства (ядро): каталог, зона, сетка 2×2×2.5 м, проверка размещения, опора (BFS), рендер деталей.
// Описание механики — docs/systems/building.md
import * as THREE from 'three';
import { pbr, prop, canvasTexture } from './core.js';

export const CELL = 2, LEVEL = 2.5, FOUND_H = 0.35, WALL_T = 0.14;

export const RES = { steel: 'Сталь', wood: 'Дерево', concrete: 'Бетон', screws: 'Винты', copper: 'Медь', cloth: 'Ткань', electronics: 'Электроника', glue: 'Клей' };
export const MATERIALS = {
  metal: { name: 'Ржавый металл', tex: 'rusty_corrugated_iron', color: '#ffffff', metal: 0.6, res: 'steel' },
  wood: { name: 'Дерево и брезент', tex: 'weathered_planks', color: '#e6d6c0', metal: 0, res: 'wood' },
  concrete: { name: 'Бетон «Купол-Строй»', tex: 'cracked_concrete_wall', color: '#e9e2d6', metal: 0, res: 'concrete' },
};

// kind: cell — клетка, edge — ребро клетки (стены), free — свободная расстановка (мебель/декор)
export const CATALOG = {
  structure: { name: 'Конструктив', icon: '▦', items: [
    { id: 'foundation', name: 'Фундамент', kind: 'cell', cost: { concrete: 3, steel: 1 }, load: 4, mat: true },
    { id: 'floor', name: 'Перекрытие', kind: 'cell', cost: { steel: 2, screws: 2 }, load: 3, mat: true },
    { id: 'wall', name: 'Стена', kind: 'edge', cost: { steel: 3, screws: 2 }, load: 3, mat: true },
    { id: 'wall_window', name: 'Стена с окном', kind: 'edge', cost: { steel: 3, screws: 2, glue: 1 }, load: 3, mat: true },
    { id: 'wall_door', name: 'Дверной проём', kind: 'edge', cost: { steel: 2, screws: 2 }, load: 3, mat: true },
    { id: 'half_wall', name: 'Полустена', kind: 'edge', cost: { steel: 2, screws: 1 }, load: 2, mat: true },
    { id: 'roof', name: 'Крыша скатная', kind: 'cell', cost: { steel: 3, screws: 3 }, load: 3, mat: true },
    { id: 'stairs', name: 'Лестница', kind: 'cell', cost: { wood: 4, screws: 2 }, load: 3, mat: false },
  ] },
  defense: { name: 'Ограждения', icon: '⛨', items: [
    { id: 'barricade', name: 'Баррикада из листов', kind: 'edge', cost: { steel: 2 }, load: 2, mat: false },
    { id: 'fence', name: 'Сетка-рабица', kind: 'edge', cost: { steel: 1, screws: 1 }, load: 1, mat: false },
    { id: 'turret', name: 'Пулемётная турель', kind: 'free', cost: { steel: 6, electronics: 3, copper: 2 }, load: 6, power: -2 },
  ] },
  furniture: { name: 'Мебель', icon: '⌂', items: [
    { id: 'bed', name: 'Кровать', kind: 'free', cost: { steel: 2, cloth: 3 }, load: 2, note: 'Личная точка возрождения' },
    { id: 'beacon', name: 'Маяк банды', kind: 'free', cost: { steel: 4, electronics: 2, copper: 2 }, load: 3, note: 'Общая точка возрождения, одна на зону', unique: true },
    { id: 'chest', name: 'Сундук банды', kind: 'free', cost: { steel: 3, screws: 2 }, load: 2, note: 'Общий склад, 500 кг' },
    { id: 'workbench', name: 'Оружейный верстак', kind: 'free', cost: { wood: 4, steel: 2, screws: 3 }, load: 3, note: 'Моды и ремонт оружия' },
    { id: 'sofa', name: 'Диван', kind: 'free', cost: { cloth: 4, wood: 2 }, load: 2 },
    { id: 'chair', name: 'Стул', kind: 'free', cost: { wood: 2 }, load: 1 },
    { id: 'shelf', name: 'Стеллаж', kind: 'free', cost: { steel: 2, screws: 1 }, load: 1 },
    { id: 'bookshelf', name: 'Книжный шкаф', kind: 'free', cost: { wood: 3 }, load: 1 },
  ] },
  power: { name: 'Свет и энергия', icon: '⚡', items: [
    { id: 'generator', name: 'Генератор', kind: 'free', cost: { steel: 5, copper: 3, electronics: 1 }, load: 3, power: 10 },
    { id: 'lamp', name: 'Подвесная лампа', kind: 'free', cost: { copper: 1, glue: 1 }, load: 1, power: -1 },
    { id: 'neon', name: 'Неоновая вывеска', kind: 'free', cost: { copper: 2, glue: 2, electronics: 1 }, load: 1, power: -1, note: 'Свой текст до 12 символов' },
    { id: 'radio', name: 'Радиола', kind: 'free', cost: { electronics: 2, wood: 1 }, load: 1, power: -1, note: 'Играет найденные пластинки' },
  ] },
};
export const ITEM = Object.fromEntries(Object.values(CATALOG).flatMap(c => c.items.map(i => [i.id, i])));

// ---------- геометрия деталей ----------
const matCache = {};
function mat(m, rx = 1, ry = 1) {
  const k = `${m}:${rx}:${ry}`;
  if (!matCache[k]) { const M = MATERIALS[m]; const p = pbr(M.tex, [rx, ry], { metalness: M.metal, color: M.color }); if (!M.metal) { p.metalnessMap = null; p.metalness = 0; } matCache[k] = p; }
  return matCache[k];
}
const B = (w, h, d, m, x, y, z, g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };

function wallGeo(type, m, g) {
  const L = CELL, H = LEVEL, T = WALL_T, M = mat(m, 1, 1.25);
  if (type === 'wall') B(L, H, T, M, 0, H / 2, 0, g);
  else if (type === 'half_wall') B(L, H * 0.45, T, mat(m, 1, 0.6), 0, H * 0.225, 0, g);
  else if (type === 'wall_window') { B(L, 0.9, T, M, 0, 0.45, 0, g); B(L, 0.55, T, M, 0, H - 0.275, 0, g); B(0.45, 1.05, T, M, -L / 2 + 0.225, 1.425, 0, g); B(0.45, 1.05, T, M, L / 2 - 0.225, 1.425, 0, g);
    const frame = new THREE.MeshStandardMaterial({ color: '#3a2c20', roughness: 0.7 }); B(1.1, 0.06, 0.2, frame, 0, 0.93, 0, g); B(0.05, 1.05, 0.05, frame, 0, 1.425, 0, g); }
  else if (type === 'wall_door') { B(0.5, H, T, M, -L / 2 + 0.25, H / 2, 0, g); B(0.5, H, T, M, L / 2 - 0.25, H / 2, 0, g); B(1.0, 0.4, T, M, 0, H - 0.2, 0, g); }
  else if (type === 'barricade') { const r = mat('metal', 0.5, 0.5); for (let i = 0; i < 3; i++) { const p = B(0.9, 1.25, 0.05, r, -0.6 + i * 0.6, 0.62, (i % 2) * 0.06, g); p.rotation.z = (i - 1) * 0.08; } B(L, 0.1, 0.1, pbr('rusty_metal_02', [2, 0.2]), 0, 1.05, -0.08, g); }
  else if (type === 'fence') { const post = pbr('rusty_metal_02', [0.2, 2]); B(0.06, 1.9, 0.06, post, -L / 2, 0.95, 0, g); B(0.06, 1.9, 0.06, post, L / 2, 0.95, 0, g);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.75), new THREE.MeshStandardMaterial({ map: chainTex, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.7, roughness: 0.5, color: '#a8a8a0' })); net.position.y = 1.0; net.castShadow = true; g.add(net); }
}
const chainTex = canvasTexture(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#ddd'; g.lineWidth = 3; for (let i = -w; i < w * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); } });
chainTex.wrapS = chainTex.wrapT = THREE.RepeatWrapping; chainTex.repeat.set(4, 3.5);

function cellGeo(type, m, g, ctx) {
  if (type === 'foundation') {
    B(CELL, FOUND_H, CELL, mat(m === 'wood' ? 'concrete' : m, 1, 0.2), 0, -FOUND_H / 2, 0, g);
    // сваи до земли
    const pileM = pbr('rusty_metal_02', [0.3, 2]);
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
      const depth = Math.max(0.2, ctx.groundDrop?.(x, z) ?? 0.4) + 0.2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, depth, 8), pileM); p.position.set(x, -FOUND_H - depth / 2 + 0.05, z); p.castShadow = true; g.add(p);
    }
  } else if (type === 'floor') B(CELL, 0.14, CELL, mat(m, 1, 1), 0, -0.07, 0, g);
  else if (type === 'roof') { const r = B(CELL * 1.04, 0.08, CELL * 1.12, mat(m, 1, 1.1), 0, 0.42, 0, g); r.rotation.x = 0.42; }
  else if (type === 'stairs') { const w = pbr('weathered_planks', [0.4, 0.2], { metalness: 0 }); w.metalnessMap = null; for (let i = 0; i < 8; i++) B(0.9, 0.08, 0.26, w, 0, (i + 1) * (LEVEL / 8) - 0.04, 0.9 - i * 0.25, g);
    const rail = pbr('rusty_metal_02', [2, 0.2]); const s = B(0.06, 0.06, 2.9, rail, 0.48, 1.6, 0, g); s.rotation.x = Math.atan2(LEVEL, CELL); }
}

async function freeGeo(type, g, piece) {
  const add = async (n, s = 1, y = 0, ry = 0) => { const o = await prop(n); o.scale.setScalar(s); o.position.y = y; o.rotation.y = ry; g.add(o); return o; };
  if (type === 'bed') { await add('old_bed_frame', 1.0); const mt = B(0.92, 0.16, 1.9, new THREE.MeshStandardMaterial({ color: '#6c7f8e', roughness: 0.95 }), 0, 0.5, 0, g); B(0.6, 0.12, 0.35, new THREE.MeshStandardMaterial({ color: '#d8cfbf', roughness: 1 }), 0, 0.64, -0.72, g); }
  else if (type === 'chest') await add('metal_tool_chest', 1.0);
  else if (type === 'workbench') { await add('WoodenTable_03', 1.0); const t = await add('ammo_box', 1, 0.78, 0.4); t.position.x = 0.3; const w = await add('metal_jerrycan', 0.6, 0.78, 1.2); w.position.x = -0.35; }
  else if (type === 'sofa') await add('Sofa_01');
  else if (type === 'chair') await add('WoodenChair_01');
  else if (type === 'shelf') await add('worn_metal_rack');
  else if (type === 'bookshelf') await add('wooden_bookshelf_worn');
  else if (type === 'generator') await add('portable_generator');
  else if (type === 'radio') { await add('WoodenTable_03', 0.6); await add('boombox', 1, 0.48); }
  else if (type === 'lamp') { const l = await add('caged_hanging_light', 1, 2.2); const pl = new THREE.PointLight('#ffcf8a', 6, 7, 1.8); pl.position.y = 1.8; g.add(pl); }
  else if (type === 'turret') {
    const r = pbr('rusty_metal_02', 1); B(0.6, 0.6, 0.6, r, 0, 0.3, 0, g);
    const head = new THREE.Group(); head.position.y = 0.75; g.add(head); B(0.5, 0.32, 0.6, r, 0, 0, 0, head);
    for (const x of [-0.1, 0.1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 10), new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.9, roughness: 0.3 })); b.rotation.x = Math.PI / 2; b.position.set(x, 0, 0.6); head.add(b); }
    g.userData.spin = head;
  } else if (type === 'beacon') {
    const r = pbr('rusty_metal_02', [0.3, 3]); B(0.12, 3.2, 0.12, r, 0, 1.6, 0, g); B(0.7, 0.2, 0.7, r, 0, 0.1, 0, g);
    const lampM = new THREE.MeshStandardMaterial({ color: '#ffcf5c', emissive: '#ffb000', emissiveIntensity: 3 }); const lamp = B(0.22, 0.22, 0.22, lampM, 0, 3.3, 0, g);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 })); flag.position.set(0.5, 2.85, 0); g.add(flag);
    const pl = new THREE.PointLight('#ffb000', 8, 10, 1.8); pl.position.y = 3.3; g.add(pl); g.userData.blink = { lampM, pl };
  } else if (type === 'neon') {
    const text = piece.text || 'ПИЖАМЫ';
    const tex = canvasTexture(512, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.font = '700 92px Oswald, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff4fd8'; c.shadowBlur = 18; c.fillStyle = '#ffd6f6'; c.fillText(text, w / 2, h / 2 + 4); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ff6ae0', emissiveIntensity: 2.2, transparent: true, side: THREE.DoubleSide }));
    sign.position.y = 0.3; g.add(sign); const pl = new THREE.PointLight('#ff5fd8', 5, 6, 2); pl.position.set(0, 0.3, 0.5); g.add(pl); g.userData.neon = sign;
  }
}
const flagTex = canvasTexture(256, 160, (g, w, h) => { g.fillStyle = '#1b3a73'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8b83a'; g.lineWidth = 8; g.beginPath(); g.arc(w / 2, h / 2, 46, 0, 7); g.stroke();
  g.fillStyle = '#e8b83a'; g.font = '700 30px Oswald, sans-serif'; g.textAlign = 'center'; g.fillText('СИНИЕ ПИЖАМЫ', w / 2, h - 14); g.beginPath(); g.arc(w / 2, h / 2 - 6, 14, 0, 7); g.fill(); });

// ---------- зона ----------
export class BuildZone {
  constructor({ name, origin, size = 8, budget = 1200, baseY = 0, groundAt }) {
    Object.assign(this, { name, origin, size, budget, baseY, groundAt });
    this.group = new THREE.Group(); this.group.position.copy(origin);
    this.pieces = new Map(); this.nextId = 1; this.used = 0;
    this.stash = { steel: 140, wood: 60, concrete: 48, screws: 52, copper: 18, cloth: 22, electronics: 9, glue: 12 };
    this.outline = this.makeOutline();
    this.group.add(this.outline);
  }
  makeOutline() {
    const s = this.size * CELL, g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#ffcf5c', transparent: true, opacity: 0.85, depthWrite: false });
    for (const [x, z, w, d] of [[0, -s / 2, s, 0.06], [0, s / 2, s, 0.06], [-s / 2, 0, 0.06, s], [s / 2, 0, 0.06, s]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), m); b.position.set(x, 0.04, z); g.add(b); }
    const grid = new THREE.GridHelper(s, this.size, '#ffcf5c', '#ffcf5c'); grid.material.transparent = true; grid.material.opacity = 0.18; grid.position.y = 0.03; g.add(grid);
    g.traverse(o => { o.raycast = () => {}; });
    g.visible = false; return g;
  }
  key(p) { return p.kind === 'edge' ? `e:${p.gx},${p.gz},${p.dir},${p.lv}` : p.kind === 'cell' ? `c:${p.gx},${p.gz},${p.lv}:${p.type === 'foundation' || p.type === 'floor' ? 'slab' : p.type}` : `f:${p.id}`; }
  cellCenter(gx, gz) { const h = this.size / 2; return new THREE.Vector3((gx - h + 0.5) * CELL, 0, (gz - h + 0.5) * CELL); }
  inside(gx, gz) { return gx >= 0 && gz >= 0 && gx < this.size && gz < this.size; }
  levelY(lv) { return lv * LEVEL; }
  has(kind, gx, gz, lv, types) { for (const p of this.pieces.values()) if (p.kind === kind && p.gx === gx && p.gz === gz && p.lv === lv && (!types || types.includes(p.type))) return p; return null; }
  edge(gx, gz, dir, lv) { for (const p of this.pieces.values()) if (p.kind === 'edge' && p.gx === gx && p.gz === gz && p.dir === dir && p.lv === lv) return p; return null; }

  /** Проверка: { ok, status: 'ok'|'weak'|'bad', reason, missing } */
  validate(p) {
    const it = ITEM[p.type];
    if (p.kind !== 'free' && !this.inside(p.gx, p.gz)) return { ok: false, status: 'bad', reason: 'Вне зоны строительства' };
    if (p.kind !== 'free') { const k = this.key(p); for (const q of this.pieces.values()) if (this.key(q) === k) return { ok: false, status: 'bad', reason: 'Место занято' }; }
    if (it.unique && [...this.pieces.values()].some(q => q.type === p.type)) return { ok: false, status: 'bad', reason: 'Маяк уже стоит в этой зоне' };
    if (this.used + it.load > this.budget) return { ok: false, status: 'bad', reason: 'Превышен бюджет зоны' };
    const missing = Object.entries(it.cost).filter(([r, n]) => (this.stash[r] ?? 0) < n).map(([r, n]) => `${RES[r]} ${n - (this.stash[r] ?? 0)}`);
    if (missing.length) return { ok: false, status: 'bad', reason: 'Не хватает: ' + missing.join(', '), missing };
    const s = this.supportFor(p);
    if (s <= 0) return { ok: false, status: 'bad', reason: 'Нет опоры — нужен фундамент, пол или стена рядом' };
    return { ok: true, status: s === 1 ? 'weak' : 'ok', reason: s === 1 ? 'Слабая опора — вынос на пределе' : 'Можно ставить' };
  }

  /** Опора для новой детали (0 — нет, 3 — максимум). */
  supportFor(p) {
    if (p.kind === 'free') return 3;
    if (p.type === 'foundation') return p.lv === 0 ? 3 : 0;
    const sup = q => q?.support ?? 0;
    if (p.kind === 'edge') {
      // стена стоит на плите (фундамент/пол) с любой стороны ребра или на стене ниже
      const [a, b] = this.edgeCells(p);
      return Math.max(sup(this.has('cell', ...a, p.lv, ['foundation', 'floor'])), sup(this.has('cell', ...b, p.lv, ['foundation', 'floor'])), sup(this.edge(p.gx, p.gz, p.dir, p.lv - 1)), p.lv === 0 && (p.type === 'fence' || p.type === 'barricade') ? 3 : 0);
    }
    if (p.type === 'floor' || p.type === 'roof') {
      const lvWalls = p.type === 'roof' ? p.lv : p.lv - 1;
      let best = 0;
      for (const [gx, gz, dir] of this.cellEdges(p.gx, p.gz)) best = Math.max(best, sup(this.edge(gx, gz, dir, lvWalls)));
      if (p.type === 'floor') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) best = Math.max(best, sup(this.has('cell', p.gx + dx, p.gz + dz, p.lv, ['floor'])) - 1);
      return best;
    }
    if (p.type === 'stairs') return sup(this.has('cell', p.gx, p.gz, p.lv, ['foundation', 'floor']));
    return 0;
  }
  edgeCells(p) { return p.dir === 0 ? [[p.gx, p.gz], [p.gx, p.gz - 1]] : [[p.gx, p.gz], [p.gx - 1, p.gz]]; }
  cellEdges(gx, gz) { return [[gx, gz, 0], [gx, gz + 1, 0], [gx, gz, 1], [gx + 1, gz, 1]]; }

  /** Пересчёт опоры всей зоны (BFS «от земли»), подсветка слабых деталей. */
  recomputeSupport() {
    const list = [...this.pieces.values()].filter(p => p.kind !== 'free');
    list.forEach(p => p.support = p.type === 'foundation' ? 3 : 0);
    for (let iter = 0; iter < 12; iter++) { let changed = false; for (const p of list) { if (p.type === 'foundation') continue; const s = Math.min(3, this.supportFor(p)); if (s !== p.support) { p.support = s; changed = true; } } if (!changed) break; }
    list.forEach(p => this.tint(p, p.support <= 1 ? (p.support === 0 ? '#ff4a3a' : '#ffcf5c') : null));
  }
  tint(p, color) { p.obj?.traverse(m => { if (m.isMesh && m.material.emissive) { if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = true; } m.material.emissive.set(color || '#000'); m.material.emissiveIntensity = color ? 0.25 : 0; } }); }

  transformFor(p, obj) {
    const c = this.cellCenter(p.gx ?? 0, p.gz ?? 0);
    if (p.kind === 'free') { obj.position.set(p.x, p.y, p.z); obj.rotation.y = p.rot; return; }
    obj.rotation.set(0, 0, 0);
    if (p.kind === 'edge') {
      if (p.dir === 0) obj.position.set(c.x, this.levelY(p.lv), c.z - CELL / 2);
      else { obj.position.set(c.x - CELL / 2, this.levelY(p.lv), c.z); obj.rotation.y = Math.PI / 2; }
    } else { obj.position.set(c.x, this.levelY(p.lv), c.z); obj.rotation.y = (p.rot || 0) * Math.PI / 2; }
  }

  async build(type, p, material = 'metal') {
    const it = ITEM[type], obj = new THREE.Group();
    const piece = { ...p, type, kind: it.kind, material, id: this.nextId++, obj };
    if (it.kind === 'edge') wallGeo(type, material, obj);
    else if (it.kind === 'cell') cellGeo(type, material, obj, { groundDrop: (x, z) => this.dropAt(piece, x, z) });
    else await freeGeo(type, obj, piece);
    this.transformFor(piece, obj); obj.userData.pieceId = piece.id;
    obj.traverse(m => { m.userData.pieceId = piece.id; });
    this.group.add(obj); this.pieces.set(piece.id, piece);
    this.used += it.load; for (const [r, n] of Object.entries(it.cost)) this.stash[r] -= n;
    return piece;
  }
  dropAt(piece, lx, lz) { if (!this.groundAt) return 0.4; const c = this.cellCenter(piece.gx, piece.gz); return this.origin.y - this.groundAt(this.origin.x + c.x + lx, this.origin.z + c.z + lz); }
  remove(id) {
    const p = this.pieces.get(id); if (!p) return;
    const it = ITEM[p.type]; p.obj.removeFromParent(); this.pieces.delete(id); this.used -= it.load;
    for (const [r, n] of Object.entries(it.cost)) this.stash[r] += Math.floor(n * 0.75 + 0.25);
    this.recomputeSupport();
  }
  powerBalance() { let s = 0; for (const p of this.pieces.values()) s += ITEM[p.type].power || 0; return s; }

  /** Призрак (полупрозрачная копия) для предпросмотра. */
  static ghostMaterial = new THREE.MeshStandardMaterial({ color: '#7cdb4a', emissive: '#7cdb4a', emissiveIntensity: 0.6, transparent: true, opacity: 0.42, depthWrite: false });
  async makeGhost(type, material = 'metal', extra = {}) {
    const it = ITEM[type], g = new THREE.Group();
    if (it.kind === 'edge') wallGeo(type, material, g); else if (it.kind === 'cell') cellGeo(type, material, g, {}); else await freeGeo(type, g, extra);
    const gm = BuildZone.ghostMaterial.clone();
    g.traverse(m => { if (m.isMesh) { m.material = gm; m.castShadow = false; m.receiveShadow = false; m.raycast = () => {}; } if (m.isLight) m.intensity = 0; });
    g.userData.gm = gm; return g;
  }
  static setGhostStatus(g, status, color) {
    const c = color || (status === 'ok' ? '#7cdb4a' : status === 'weak' ? '#ffcf5c' : '#ff4a3a');
    g.userData.gm.color.set(c); g.userData.gm.emissive.set(c);
  }
  update(t) {
    for (const p of this.pieces.values()) {
      const u = p.obj.userData;
      if (u.spin) u.spin.rotation.y = Math.sin(t * 0.7 + p.id) * 0.9;
      if (u.blink) { const on = (t * 1.2) % 1 < 0.5; u.blink.lampM.emissiveIntensity = on ? 3.5 : 0.4; u.blink.pl.intensity = on ? 8 : 1; }
      if (u.neon) u.neon.material.emissiveIntensity = 2.0 + (Math.random() < 0.02 ? -1.6 : 0);
    }
  }
  /** Сериализация зоны (то, что хранит хост в world.json). */
  toJSON() { return [...this.pieces.values()].map(({ obj, support, ...p }) => p); }
}

// ---------- чертежи и решатель размещения (для игроков и для Клода) ----------
// c — клетка [dx, dz, тип, уровень], e — ребро [dx, dz, сторона n/s/w/e, тип, уровень], f — свободный объект [x, z, тип, y, поворот] (метры от центра клетки 0,0)
export const BLUEPRINTS = {
  watchtower: { name: 'Сторожевая вышка', c: [[0, 0, 'foundation', 0], [0, 0, 'floor', 1]],
    e: [[0, 0, 'n', 'wall', 0], [0, 0, 'e', 'wall', 0], [0, 0, 'w', 'wall', 0], [0, 0, 's', 'wall_door', 0], [0, 0, 'n', 'half_wall', 1], [0, 0, 'e', 'half_wall', 1], [0, 0, 'w', 'half_wall', 1], [0, 0, 's', 'half_wall', 1]],
    f: [[0, 0, 'turret', LEVEL, 0]] },
  bedroom: { name: 'Спальня на двоих', c: [[0, 0, 'foundation', 0], [1, 0, 'foundation', 0], [0, 0, 'floor', 1], [1, 0, 'floor', 1]],
    e: [[0, 0, 'n', 'wall', 0], [1, 0, 'n', 'wall_window', 0], [0, 0, 's', 'wall_door', 0], [1, 0, 's', 'wall', 0], [0, 0, 'w', 'wall', 0], [1, 0, 'e', 'wall_window', 0]],
    f: [[-0.1, 0, 'bed', 0, 0], [2.1, 0, 'bed', 0, 0], [1, -0.6, 'lamp', 0, 0]] },
  bar: { name: 'Бар «Синие пижамы»', c: [[0, 0, 'foundation', 0], [1, 0, 'foundation', 0], [0, 1, 'foundation', 0], [1, 1, 'foundation', 0], [0, 0, 'floor', 1], [1, 0, 'floor', 1], [0, 1, 'floor', 1], [1, 1, 'floor', 1]],
    e: [[0, 0, 'n', 'wall', 0], [1, 0, 'n', 'wall', 0], [0, 0, 'w', 'wall_window', 0], [0, 1, 'w', 'wall', 0], [1, 0, 'e', 'wall', 0], [1, 1, 'e', 'wall_window', 0]],
    f: [[1, -0.4, 'radio', 0, Math.PI], [0.2, 1.2, 'chair', 0, 0.5], [1.8, 1.2, 'chair', 0, -0.5], [1, 2.95, 'neon', 2.3, 0], [0.2, -0.5, 'lamp', 0, 0]] },
  perimeter: { name: 'Баррикады по краю', c: [], e: [0, 1, 2, 3, 4, 5].map(i => [i, 0, 'n', 'barricade', 0]), f: [] },
  shed: { name: 'Сарай-склад', c: [[0, 0, 'foundation', 0], [0, 0, 'floor', 1]],
    e: [[0, 0, 'n', 'wall', 0], [0, 0, 'e', 'wall', 0], [0, 0, 'w', 'wall', 0], [0, 0, 's', 'wall_door', 0]], f: [[0, -0.4, 'chest', 0, 0], [-0.6, 0.3, 'shelf', 0, Math.PI / 2]] },
};
const ROT_SIDE = { n: 'e', e: 's', s: 'w', w: 'n' };
const rotCell = ([x, z], r) => { for (let i = 0; i < r; i++) [x, z] = [-z, x]; return [x, z]; };
const sideEdge = (gx, gz, s) => s === 'n' ? { gx, gz, dir: 0 } : s === 's' ? { gx, gz: gz + 1, dir: 0 } : s === 'w' ? { gx, gz, dir: 1 } : { gx: gx + 1, gz, dir: 1 };

/** Развернуть чертёж в список деталей для клетки (ox, oz) и поворота r (0–3, по 90°). */
BuildZone.prototype.expandBlueprint = function (id, ox, oz, r, material = 'metal') {
  const bp = BLUEPRINTS[id], out = [];
  for (const [dx, dz, type, lv] of bp.c) { const [x, z] = rotCell([dx, dz], r); out.push({ type, kind: 'cell', material: type === 'foundation' ? 'concrete' : material, p: { gx: ox + x, gz: oz + z, lv } }); }
  for (const [dx, dz, s0, type, lv] of bp.e) { const [x, z] = rotCell([dx, dz], r); let s = s0; for (let i = 0; i < r; i++) s = ROT_SIDE[s]; out.push({ type, kind: 'edge', material, p: { ...sideEdge(ox + x, oz + z, s), lv } }); }
  const c0 = this.cellCenter(ox, oz);
  for (const [fx, fz, type, y, rot] of bp.f) { const [x, z] = rotCell([fx, fz], r); out.push({ type, kind: 'free', material, p: { x: c0.x + x, y, z: c0.z + z, rot: rot - r * Math.PI / 2 } }); }
  return out;
};

/** Решатель: где поставить чертёж ближе к точке anchor (локальные координаты зоны) со стороны dir. */
BuildZone.prototype.planBlueprint = function (id, { anchor = new THREE.Vector3(), dir = null, material = 'metal', keepClear = false } = {}) {
  const bp = BLUEPRINTS[id]; if (!bp) return { error: 'нет такого чертежа' };
  const cost = {}; let load = 0;
  const sample = this.expandBlueprint(id, 0, 0, 0, material);
  for (const q of sample) { const it = ITEM[q.type]; load += it.load; for (const [r, n] of Object.entries(it.cost)) cost[r] = (cost[r] || 0) + n; }
  const missing = Object.entries(cost).filter(([r, n]) => (this.stash[r] ?? 0) < n).map(([r, n]) => `${RES[r]} ${n - (this.stash[r] ?? 0)}`);
  if (missing.length) return { error: 'не хватает материалов: ' + missing.join(', '), cost, load };
  if (this.used + load > this.budget) return { error: `не хватает бюджета зоны: нужно ${load}, свободно ${this.budget - this.used}`, cost, load };
  const taken = new Set([...this.pieces.values()].filter(p => p.kind !== 'free').map(p => this.key(p)));
  const slabs = new Set([...this.pieces.values()].filter(p => p.kind === 'cell').map(p => `${p.gx},${p.gz}`));
  const frees = [...this.pieces.values()].filter(p => p.kind === 'free');
  const target = dir ? anchor.clone().addScaledVector(dir, 4) : anchor;
  let best = null;
  for (let r = 0; r < 4; r++) for (let gx = 0; gx < this.size; gx++) for (let gz = 0; gz < this.size; gz++) {
    const list = this.expandBlueprint(id, gx, gz, r, material);
    let ok = true; const cells = [];
    for (const q of list) {
      if (q.kind === 'free') continue;
      const { gx: x, gz: z } = q.p;
      if (q.kind === 'cell' && !this.inside(x, z)) { ok = false; break; }
      if (q.kind === 'edge' && !(x >= 0 && z >= 0 && x <= this.size && z <= this.size)) { ok = false; break; }
      if (taken.has(this.key({ ...q.p, kind: q.kind, type: q.type }))) { ok = false; break; }
      if (q.kind === 'cell') { if (q.type === 'foundation' && slabs.has(`${x},${z}`)) { ok = false; break; } cells.push(this.cellCenter(x, z)); }
    }
    if (!ok) continue;
    // свободный коридор перед воротами: не перекрывать вход
    if (keepClear && dir && cells.some(c => { const v = c.clone().sub(anchor); const along = v.dot(dir); return along > -0.5 && along < 7 && Math.abs(v.x * dir.z - v.z * dir.x) < 1.6; })) continue;
    // не ставить фундамент на чужую мебель
    if (cells.length && frees.some(f => cells.some(c => Math.abs(f.x - c.x) < CELL / 2 + 0.3 && Math.abs(f.z - c.z) < CELL / 2 + 0.3))) continue;
    const ctr = cells.length ? cells.reduce((a, c) => a.add(c), new THREE.Vector3()).multiplyScalar(1 / cells.length) : (() => { const e = list[0].p; return this.cellCenter(e.gx, e.gz); })();
    let score = ctr.distanceTo(target);
    if (dir) score += Math.max(0, -ctr.clone().sub(anchor).dot(dir)) * 3;   // не с той стороны — штраф
    if (!best || score < best.score) best = { score, gx, gz, r, list, center: ctr };
  }
  if (!best) return { error: 'не нашёл свободного места в зоне', cost, load };
  return { ...best, id, name: bp.name, cost, load, material };
};

/** Построить план по одной детали с паузой (тело Клода «работает»). */
BuildZone.prototype.buildPlan = async function (plan, onPiece) {
  for (const q of plan.list) { await this.build(q.type, q.p, q.material); onPiece?.(q); await new Promise(r => setTimeout(r, 220)); }
  this.recomputeSupport();
};
