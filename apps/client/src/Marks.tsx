// Метка для напарника: клавиша (или колёсико мыши) — точка там, куда смотришь; второе нажатие подряд — «опасно».
// Здесь — на что указали, значки поверх мира со стрелкой у края и звук. Проверяет и ведёт метки сервер (apps/server/src/Marks.ts).
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CONTAINERS, ENEMIES, ES, INTERACT, MARK, MARK_CONE, NPCS, CARS, WORLD, bodySize, bodyBase, dwellerFoot, dwellerPosAt, floorAt, ceilAt, levelAt, rayBox, rayTerrain, terrainAt, type TeamMark, type MarkKind } from '@db/shared';
import { net, flagOn } from './net';
import { interactHidden } from './MissionHud';
import { chime, sfx } from './sfx';
import { uiScale } from './settings';
import { PAL } from './style/palette';

/** Где метка сейчас: враг и машина — по снимкам (плавно), остальное — где сказал сервер */
export function markAt(m: TeamMark): [number, number, number] {
  if (m.kind === 'car') { const c = net.cars.get(m.eid!)?.view; return c ? [c.x, c.y + CARS[net.cars.get(m.eid!)!.type].h + 0.3, c.z] : [m.x, m.y + 2, m.z]; }
  if (m.eid && m.kind !== 'item') {
    const e = net.enemies.get(m.eid), d = e && ENEMIES[e.type]; if (e && m.seen !== false) { const v = e.view; return [v.x, floorAt(v.x, v.z) + (d ? bodyBase(d) + bodySize(d)[0] : 1.8) + 0.45, v.z]; }
    return [m.x, m.y + 2, m.z];
  }
  return [m.x, m.y + (m.kind === 'man' ? 2.25 : m.kind === 'item' ? 1.35 : 0.9), m.z];
}
/** Цвет метки: «опасно» — красный, иначе цвет поставившего */
export const markColor = (m: TeamMark) => m.danger ? PAL.danger : net.roster.get(m.by)?.color ?? PAL.amber;
/** Значок вида в холсте 20×20 с центром в 0,0 — один и тот же на экране, компасе и карте */
export function drawMark(g: CanvasRenderingContext2D, m: TeamMark, x: number, y: number, r: number) {
  g.save(); g.translate(x, y); g.scale(r / 10, r / 10); g.fillStyle = g.strokeStyle = markColor(m); g.lineWidth = 2.6; g.lineJoin = g.lineCap = 'round'; g.beginPath();
  if (m.danger) { g.moveTo(0, -9); g.lineTo(9, 7); g.lineTo(-9, 7); g.closePath(); g.stroke(); g.fillRect(-1.3, -3.5, 2.6, 5.5); g.fillRect(-1.3, 3.4, 2.6, 2.2); }
  else if (m.kind === 'foe') { g.arc(0, 0, 6, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(a * 4, b * 4); g.lineTo(a * 9, b * 9); } g.stroke(); }
  else if (m.kind === 'item') { g.rect(-7, -5, 14, 11); g.moveTo(-7, -1); g.lineTo(7, -1); g.stroke(); g.fillRect(-1.5, -2.5, 3, 4); }
  else if (m.kind === 'man') { g.arc(0, -4, 3.6, 0, 7); g.moveTo(-7, 8); g.quadraticCurveTo(0, -3, 7, 8); g.stroke(); }
  else if (m.kind === 'car') { g.rect(-8, -2, 16, 6); g.moveTo(-4.5, -2); g.lineTo(-3, -7); g.lineTo(4, -7); g.lineTo(5.5, -2); g.stroke(); g.beginPath(); g.arc(-4, 6, 2.2, 0, 7); g.arc(4, 6, 2.2, 0, 7); g.fill(); }
  else { g.moveTo(0, 9); g.lineTo(-6, -1); g.arc(0, -3, 6.3, Math.PI * 0.9, Math.PI * 0.1); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, -3, 2, 0, 7); g.fill(); }
  g.restore();
}

const o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), ray = new THREE.Raycaster();
/** Что под прицелом: сначала живое и вещи рядом с лучом (не за стеной), иначе — точка, куда упёрся взгляд */
function aimed(cam: THREE.Camera, scene: THREE.Scene): { k: MarkKind; id?: string | number; x: number; y: number; z: number } {
  cam.getWorldPosition(o); cam.getWorldDirection(d); const me = net.me, lv = levelAt(me.x), mine = net.seatOf(net.id)?.[0].id;
  // начало луча — у головы игрока, а не у камеры: иначе за своей машиной метка вставала бы на её крышу
  const near = Math.max(0.3, q.set(me.x, me.y + 1.6, me.z).sub(o).dot(d)) + (mine !== undefined ? 2.6 : 0.2), s = o.clone().addScaledVector(d, near);
  let t: number = lv === 4 ? Math.min(MARK.range - 10, rayTerrain(s, d, MARK.range - 10)) : 70;
  for (const b of WORLD.boxes) { if (b.kind === 'bound') continue; const k = rayBox(s, d, b); if (k > 0.05 && k < t) t = k; }
  if (lv !== 4) for (let k = 0.2; k < t; k += 0.1) { const x = s.x + d.x * k, y = s.y + d.y * k, z = s.z + d.z * k; if (y <= floorAt(x, z) || y >= ceilAt(x, z)) { t = k; break; } }
  const level = scene.getObjectByName('level');   // видимая сетка точнее коробок: мост, уступ, крыша
  if (level) { ray.set(s, d); ray.near = 0; ray.far = t; ray.camera = cam; const hit = ray.intersectObject(level, true).find(h => h.object.visible && !((h.object as THREE.Mesh).material as THREE.Material)?.transparent); if (hit) t = hit.distance; }
  type Hit = { k: MarkKind; id: string | number; x: number; y: number; z: number }; let best: Hit | null = null, bs = 1, touch: Hit | null = null, ts = 0.95; const hx = s.x + d.x * t, hy = s.y + d.y * t, hz = s.z + d.z * t;
  const cand = (k: Exclude<MarkKind, 'spot'>, id: string | number, x: number, y: number, z: number, r: number, h: number) => {
    if (levelAt(x) !== lv) return;
    // взгляд упёрся в саму вещь: у широкой тумбы или сундука край дальше от середины, чем пускает конус; у холодильника и шкафа верх — на уровне глаз
    if (k === 'item' && hy - y > -1 && hy - y < 1.45) { const g = Math.hypot(hx - x, hz - z); if (g < ts) { ts = g; touch = { k, id, x, y, z }; } }
    q.set(x, y, z).sub(s); const along = q.dot(d); if (along < 0.4 || along > MARK.range || along > t + r + 1.1) return;   // за стеной не цепляем
    const dy = Math.max(0, Math.abs(q.y - d.y * along) - h / 2), side = Math.hypot(q.x - d.x * along, q.z - d.z * along, dy), a = Math.max(0, side - r) / along, w = a / MARK_CONE[k] + along * 0.0006;
    if (w < bs) { bs = w; best = { k, id, x, y, z }; }
  };
  for (const e of net.enemies.values()) { const v = e.view, def = ENEMIES[e.type]; if (v.state === ES.Dead || !def || def.id === 'target') continue; const [h, r] = bodySize(def); cand('foe', e.id, v.x, floorAt(v.x, v.z) + bodyBase(def) + h / 2, v.z, r, h); }
  for (const c of net.cars.values()) if (c.id !== mine) cand('car', c.id, c.view.x, c.view.y + 0.8, c.view.z, 1.1, 1.4);
  for (const n of NPCS) { if (Math.abs(n.x - me.x) > 160 || n.stages && !n.stages.includes(net.quest.stage) || n.show && !flagOn(n.show) || n.gone && flagOn(n.gone)) continue; const w = dwellerPosAt(n, net.worldTimeNow()); cand('man', n.id, w.x, dwellerFoot(n, w.x, w.z) + 1, w.z, 0.35, 1.7); }
  for (const [id, x, z] of net.drops) cand('item', `drop:${id}`, x, floorAt(x, z) + 0.15, z, 0.3, 0.3);
  for (const c of CONTAINERS) if (Math.hypot(c.x - me.x, c.z - me.z) < 60 && !(c.needs && !flagOn(c.needs))) cand('item', c.id, c.x, floorAt(c.x, c.z) + (c.y ?? 0) + 0.6, c.z, 0.35, 1);
  for (const i of INTERACT) if (!i.npc && Math.hypot(i.x - me.x, i.z - me.z) < 60 && i.stages.includes(net.quest.stage) && !interactHidden(i)) cand('item', i.id, i.x, floorAt(i.x, i.z) + (i.y ?? 0) + 1, i.z, 0.3, 1.2);
  if (best ?? touch) return (best ?? touch)!;
  const p = s.addScaledVector(d, Math.max(0, t - 0.05)); return { k: 'spot', x: p.x, y: Math.max(p.y, lv === 4 ? terrainAt(p.x, p.z) : floorAt(p.x, p.z)), z: p.z };
}
let lastPress = -1e9;
/** Нажатие: первое ставит, второе подряд делает «опасно» */
export function pressMark() {
  const w = window as any, cam = w.__cam as THREE.Camera | undefined, scene = w.__scene as THREE.Scene | undefined; if (!cam || !scene) return;
  const now = performance.now(); if (now - lastPress < MARK.double) { lastPress = -1e9; net.mark({ k: 'spot', x: 0, y: 0, z: 0, danger: true }); return; }
  lastPress = now; const a = aimed(cam, scene); net.mark({ ...a, x: r2(a.x), y: r2(a.y), z: r2(a.z) });
}
const r2 = (v: number) => Math.round(v * 100) / 100;

const oval = (x: number, y: number) => Math.pow(x * x * x * x + y * y * y * y, 0.25);
const KIND_NAME: Record<MarkKind, string> = { foe: 'враг', item: 'вещь', man: 'человек', car: 'машина', spot: 'сюда' };
const SLOTS = 8, proj = new THREE.Vector3(), view = new THREE.Vector3();
const slots: { el: HTMLDivElement; cv: HTMLCanvasElement; arrow: HTMLElement; text: HTMLElement; key: string }[] = [];
/** Слой значков в интерфейсе; двигает его MarkProjector из кадра игры — без перерисовки React */
export function MarkLayer() {
  const ref = useRef<HTMLDivElement>(null!);
  useEffect(() => {
    for (let i = 0; i < SLOTS; i++) {
      const el = document.createElement('div'), cv = document.createElement('canvas'), arrow = document.createElement('i'), text = document.createElement('span'); el.className = 'mark'; el.style.display = 'none'; cv.width = cv.height = 60;
      el.append(arrow, cv, text); ref.current.append(el); slots.push({ el, cv, arrow, text, key: '' });
    }
    return () => { for (const s of slots.splice(0)) s.el.remove(); };
  }, []);
  return <div ref={ref} className="marks" />;
}
/** Значки за камерой и за краем кадра прижимаются к овалу у края, стрелка смотрит на цель */
export function MarkProjector() {
  const camera = useThree(s => s.camera), known = useRef(new Map<number, boolean>());
  useEffect(() => net.onMarks(list => {   // звук — один раз на новую метку и на «опасно»
    const was = known.current, now = new Map(list.map(m => [m.id, m.danger]));
    for (const m of list) {
      if (was.get(m.id) === m.danger) continue; const dx = m.x - net.me.x, dz = m.z - net.me.z, l = Math.hypot(dx, dz) || 1, yaw = net.me.yaw, pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / l * 0.6;
      if (m.danger) { chime(415, 0, pan, 1.1); setTimeout(() => chime(311, 0, pan, 1.1), 130); } else { sfx('tick', 0, pan, 0.8); chime(m.by === net.id ? 1318 : 988, 0, pan, 0.8); }
    }
    known.current = now;
  }), []);
  useFrame(() => {
    const ui = uiScale(), W = innerWidth / ui, H = innerHeight / ui, list = net.marks;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i], m = list[i]; if (!m || levelAt(m.x) !== levelAt(net.me.x)) { if (s.key) { s.key = ''; s.el.style.display = 'none'; } continue; }
      const [x, y, z] = markAt(m), dist = Math.round(Math.hypot(x - net.me.x, z - net.me.z));
      view.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); proj.copy(view).applyMatrix4(camera.projectionMatrix);
      let sx = proj.x, sy = proj.y; const back = view.z > -0.05, rx = 1 - 130 / W, ry = 1 - 190 / H, off = back || oval(sx / rx, sy / ry) > 1;   // углы скруглены: там полоски здоровья и оружие
      let ang = 0; if (off) { let ax = back ? view.x : sx * W, ay = back ? Math.min(view.y, -0.35 * Math.abs(view.z)) : sy * H; const n = Math.hypot(ax, ay) || 1; ax /= n; ay /= n; const k = 1 / oval(ax / (rx * W), ay / (ry * H)); sx = ax * k / W; sy = ay * k / H; ang = Math.atan2(ax, ay); }
      const key = `${m.id}|${m.danger}|${m.kind}|${dist}|${m.seen}|${off}`;
      if (key !== s.key) {
        s.key = key; s.el.style.display = ''; s.el.className = `mark${m.danger ? ' danger' : ''}${off ? ' off' : ''}${m.seen === false ? ' lost' : ''}`; s.el.style.setProperty('--mc', markColor(m)); s.el.dataset.kind = m.kind;
        const g = s.cv.getContext('2d')!; g.clearRect(0, 0, 60, 60); g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 5; drawMark(g, m, 30, 30, 22);
        const who = m.by === net.id ? 'вы' : net.roster.get(m.by)?.name ?? ''; s.text.innerHTML = ''; const b = document.createElement('b'); b.textContent = m.danger ? 'ОПАСНО' : (m.name || KIND_NAME[m.kind]); const em = document.createElement('em'); em.textContent = `${dist} м · ${who}`; s.text.append(b, em);
      }
      s.el.style.transform = `translate(${((sx + 1) / 2 * W).toFixed(1)}px, ${((1 - sy) / 2 * H).toFixed(1)}px)`; if (off) s.arrow.style.transform = `rotate(${ang.toFixed(3)}rad)`;
    }
  });
  return null;
}
