// Карта браслета: три уровня убежища и пустошь. Рисуется из тех же столкновений, что и мир (WORLD.boxes), — не разойдётся с уровнем.
// Тянуть — мышью или пальцем, масштаб — колесо, щипок или кнопки. Стрелка — вы, цветные — напарники, ромб — цель.
import { useEffect, useRef, useState } from 'react';
import { GATE67, PATROL, ROOMS2, ROOMS3, ROOMS189_1, ROOMS189_2, ROOMS163, ROOMS174, ROOMS12, HOUSES163, WORLD, SURF, ROAD, PATHS, RIVER, DECK, HOUSES, PLACES, PS, ES, levelAt, type Box, EVSEY_RUMORS, HALL_LIST, containerById } from '@db/shared';
import { VOICE_TAPES, ZOTOV_JOURNALS } from '../../../packages/shared/src/legends/tapes.ts';
import { net } from './net';
import { phosphor } from './settings';
import { goals } from './Compass';
import { drawMark, markColor } from './Marks';
import { PAL } from './style/palette';

type Lv = 1 | 2 | 3 | 4 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;
interface View { name: string; x0: number; x1: number; z0: number; z1: number; labels: [string, number, number][] }
const VIEWS: Record<Lv, View> = {
  1: { name: 'Уровень 1 · вход', x0: -20, x1: 20, z0: -30, z1: 24, labels: [['АТРИУМ', 0, 1], ['ПОСТ ОХРАНЫ', -11, 17], ['ОФИС', 11, 14.4], ['ЛИФТ', 0, 21], ['ГЕРМОДВЕРЬ', 0, -9.4], ['ПЕЩЕРА', 0, -17], ['ПОДЪЁМНИК', -13.5, 21.2]] },
  2: { name: 'Уровень 2 · жилой', x0: 133, x1: 187, z0: -14, z1: 12, labels: [['А1', 143, 5.6], ['А2', 149, 5.6], ['Б1', 155, 5.6], ['Б2', 161, 5.6], ['МЕДОТСЕК', 169, 5.4], ['КАФЕТЕРИЙ', 160, -7.7], ['ЛЕСТНИЦА', 137.4, 0], ['ЛИФТ', 183.4, 0]] },
  3: { name: 'Уровень 3 · технический', x0: 64, x1: 112, z0: -11, z1: 47, labels: [['ТИР', 94, -2], ['СЕРВЕРНАЯ', 76, 8.6], ['ТОННЕЛЬ', 91, 8.9], ['ЛЕСТНИЦА', 105.6, 10], ['САНПРОПУСКНИК', 94, 14.6], ['РЕАКТОР', 94, 24.2], ['ПОДЪЁМНИК', 104, 43]] },
  6: { name: 'Убежище 156', x0: 1508, x1: 1757, z0: -14, z1: 17, labels: [['ТРУБА', 1525, 0], ['АРХИВ', 1546.5, 0], ['КАБИНЕТ', 1558, 0], ['РУБКА', 1558, 8], ['АТРИУМ', 1578, 0], ['ПОСТ', 1598, 0], ['ШЛЮЗ', 1609, 0],
    ...[...ROOMS2, ...ROOMS3].map((r): [string, number, number] => [r.name.split(' · ')[0].toUpperCase(), (r.x0 + r.x1) / 2, r.side === 'n' ? r.z / 2 - 1 : r.z / 2 + 1]), ['ЖИЛОЙ ЯРУС', 1662, 0], ['ТЕХЯРУС', 1735, 0]] },
  7: { name: 'Убежище 189', x0: 1760, x1: 1890, z0: -64, z1: 62, labels: [['ВЕСТИБЮЛЬ', 1795, -48], ['ЛЕСТНИЦА', 1787, -58], ['ЗАЛ ЖРЕБИЯ', 1788, -4], ['АВТОМАТ', 1788, -11], ['БЕТОН', 1810, 45], ['РЕАКТОР', 1862, 56],
    ...[...ROOMS189_1, ...ROOMS189_2].map((r): [string, number, number] => [r.name.split(' · ')[0].toUpperCase(), (r.x0 + r.x1) / 2, (r.z + r.cz) / 2])] },
  8: { name: 'Убежище 163', x0: 2800, x1: 2889, z0: -27, z1: 28, labels: [['ЛЕСТНИЦА', 2806, 0], ['ПРИЁМНАЯ', 2818, 0], ['ЗАЛ КАПСУЛ', 2846, 0], ['ПУЛЬТОВАЯ', 2873, 2], ['КРЕЧЕТ', 2884, 2.6], ...ROOMS163.map((r): [string, number, number] => [r.name.toUpperCase(), r.door, (r.z0 + r.z1) / 2])] },
  9: { name: 'Лагерь «Утро»', x0: 3002, x1: 3098, z0: -49, z1: 46, labels: [['ОЗЕРО', 3030, -38], ['ПИРС', 3050, -33], ['ВЫШКА', 3064, -29], ['ЛИНЕЙКА', 3050, 13], ['ВОРОТА', 3050, 35], ['КОСТЁР', 3064, 24], ...HOUSES163.map((h): [string, number, number] => [h.name, h.x, h.z])] },
  11: { name: 'Убежище 174', x0: 3498, x1: 3622, z0: -24, z1: 24, labels: ROOMS174.filter(r => r.id !== 'deck').map((r): [string, number, number] => [r.name.replace('Ячейка ', '').toUpperCase(), (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]) },
  12: { name: 'Убежище 12', x0: 3998, x1: 4218, z0: -30, z1: 30, labels: ROOMS12.filter(r => !['lift2', 'lab', 'hall3'].includes(r.id)).map((r): [string, number, number] => [r.name.toUpperCase(), (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]) },
  15: { name: 'Башня «Купол-Строй»', x0: 4518, x1: 4578, z0: -14, z1: 14, labels: [['ЭТАЖ 10', 4527, 0], ['ПРОВАЛ', 4535.3, -3], ['АРХИВ, ЭТАЖ 22', 4564, 0]] },
  16: { name: 'Крыша «Купол-Строя»', x0: 4596, x1: 4688, z0: -16, z1: 16, labels: [['ЛЕСА', 4604, 0], ['СТРЕЛА КРАНА', 4634, 0], ['«СТРЕКОЗА»', 4673, 8]] },
  14: { name: 'Отель «Зенит»', x0: 4398, x1: 4494, z0: -14, z1: 14, labels: [['ВЕСТИБЮЛЬ', 4410, 0], ['«ОРБИТА»', 4432, 0], ['НОМЕР 404', 4456, 7], ['ПОДВАЛ', 4480, 0], ['КОЛЛЕКТОР', 4489, -3]] },
  13: { name: 'Машинный зал «Ясного»', x0: 4298, x1: 4342, z0: -14, z1: 14, labels: [['ВОРОТА', 4303, -2], ['ТУРБИНЫ', 4317, -5], ['ВОДОВОДЫ', 4317, 9], ['ЖИВИЦА', 4334, -4], ['ПУЛЬТ', 4334, 7.4], ['ГАЛЕРЕЯ', 4304, 10]] },
  10: { name: 'Залы «Прогресса»', x0: 3196, x1: 3846, z0: -26, z1: 22, labels: [['СЦЕНА', 3220, -14.3], ['РУЛЕТКА', 3209.5, -0.5], ['ОЧКО', 3228.6, -0.5], ['СЕКАЧ', 3234.6, 11], ['БАР', 3237, -5], ['КАССА', 3205.5, -15.4], ['БЕГА', 3274, -10], ['АВТОМАТЫ', 3274, 1], ['КОСТИ', 3285, -7.6], ['СТОЙКА', 3308, -5.4], ['ДИРЕКТОР', 3344, -12.8], ['ЛИФТ', 3332.6, -14], ['ЛИФТ', 3355.4, -14], ['СЦЕНА', 3395, -19], ['ЗРИТЕЛЬНЫЙ ЗАЛ', 3395, -3.8], ['ФОЙЕ', 3395, 13], ['«СОЛНЦЕ-1»', 3432, -8], ...HALL_LIST.map((h): [string, number, number] => [h.name.toUpperCase(), h.cx, h.z1 + 2])] },
  4: { name: 'Пустошь', ...SURF, labels: [['р. МЕДЯНКА', 390, -306], ['р. МЕДЯНКА', 660, -306], ['р. МЕДЯНКА', 1000, -306], ['р. МЕДЯНКА', 1320, -306], ['СОЛНЕЧНЫЕ ХОЛМЫ', 455, 95], ['РЖАВЫЙ БРОД', 500, -306], ['УБЕЖИЩЕ 67', GATE67.x, GATE67.z + 16], ['ШОССЕ №7', 552, 255], ['ШОССЕ №7', 672, 760], ['ВОСТОЧНОЕ ШОССЕ', 920, 36], ['ЮЖНАЯ ДОРОГА', 1000, 636], ['ЗАПАДНАЯ ДОРОГА', 452, 312]] },
};
const HIDDEN = [...VOICE_TAPES, ...ZOTOV_JOURNALS].filter(t => t.x !== undefined && levelAt(t.x) === 4).map(t => ({ id: t.id, x: t.x, z: t.z, title: 'title' in t ? t.title : 'Дневник Зотова' }));
const SKIP = new Set(['bound', 'water']), THICK = new Set(['wall', 'ruin', 'hut', 'rock', 'tyres', 'container', 'hull', 'frame']);

/** Подписи пустоши: без повторов с названиями мест; река — последней, она уступает место городам */
const BIG = new Set(PLACES.filter(p => !p.id.startsWith('s_')).map(p => p.name.toUpperCase()).concat('РЖАВЫЙ БРОД')), river = (l: [string, number, number]) => +l[0].startsWith('р. ');
const LABELS = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, k === '4' ? v.labels.filter(l => !BIG.has(l[0])).sort((a, b) => river(a) - river(b)) : v.labels])) as Record<Lv, View['labels']>;
export function PipMap() {
  const ref = useRef<HTMLCanvasElement>(null!), box = useRef<HTMLDivElement>(null!);
  const mine = levelAt(net.me.x) as Lv, [lv, setLv] = useState<Lv>(mine), follow = useRef(true);
  const cam = useRef({ x: net.me.x, z: net.me.z, k: 0 }), last = useRef(mine);
  const open = net.quest.stage >= 7;   // пустошь на карте появляется, когда дверь открыта
  const fit = (l: Lv) => { const v = VIEWS[l], r = box.current?.getBoundingClientRect(); const w = r?.width || 600, hh = r?.height || 400; return Math.min(w / (v.x1 - v.x0), hh / (v.z1 - v.z0)) * 0.96; };
  const show = (l: Lv, near = false) => { const v = VIEWS[l]; setLv(l); follow.current = near; cam.current = near ? { x: net.me.x, z: net.me.z, k: l === 4 ? 2.2 : Math.max(fit(l), 14) } : { x: (v.x0 + v.x1) / 2, z: (v.z0 + v.z1) / 2, k: fit(l) }; };
  const zoom = (m: number) => { const f = fit(lv); cam.current.k = Math.max(f * 0.8, Math.min(f * 14, cam.current.k * m)); };
  useEffect(() => { show(mine); if (mine === 4 || mine >= 6) show(mine, true); }, []);
  useEffect(() => {
    const c = ref.current, g = c.getContext('2d')!; let raf = 0, prev = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw); if (now - prev < 60) return; prev = now;
      const at = levelAt(net.me.x) as Lv; if (at !== last.current) { last.current = at; show(at, at === 4 || at >= 6); }   // сменили уровень — карта за вами
      const R = box.current.getBoundingClientRect(), q = Math.min(2, devicePixelRatio || 1), W = R.width, H = R.height; if (c.width !== Math.round(W * q) || c.height !== Math.round(H * q)) { c.width = W * q; c.height = H * q; }
      const col = phosphor(), o = cam.current, v = VIEWS[lv]; if (!o.k) o.k = fit(lv); if (follow.current && at === lv) { o.x += (net.me.x - o.x) * 0.25; o.z += (net.me.z - o.z) * 0.25; }
      const X = (x: number) => W / 2 + (x - o.x) * o.k, Z = (z: number) => H / 2 + (z - o.z) * o.k;
      g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H); g.strokeStyle = g.fillStyle = col; g.lineJoin = g.lineCap = 'round';
      // сетка: клетка 5 м под землёй, 50 м на поверхности
      const step = lv === 4 ? 50 : 5; g.globalAlpha = 0.1; g.lineWidth = 1; g.beginPath();
      for (let x = Math.ceil(v.x0 / step) * step; x <= v.x1; x += step) { g.moveTo(X(x), Z(v.z0)); g.lineTo(X(x), Z(v.z1)); } for (let z = Math.ceil(v.z0 / step) * step; z <= v.z1; z += step) { g.moveTo(X(v.x0), Z(z)); g.lineTo(X(v.x1), Z(z)); } g.stroke();
      const line = (p: [number, number][], w: number) => { g.lineWidth = w; g.beginPath(); p.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke(); };
      if (lv === 4) {
        g.globalAlpha = 0.16; g.fillRect(X(SURF.x0), Z(RIVER.z0), (SURF.x1 - SURF.x0) * o.k, (RIVER.z1 - RIVER.z0) * o.k); g.globalAlpha = 0.35; for (let i = 0; i < 52; i++) { const x = SURF.x0 + 14 + i * 23, z = RIVER.z0 + 12 + (i * 37 % 60); line([[x, z], [x + 4, z - 1.5], [x + 8, z], [x + 12, z - 1.5]], 1); }
        g.globalAlpha = 1; g.fillStyle = '#03100a'; g.fillRect(X(DECK.x0), Z(RIVER.z0), (DECK.x1 - DECK.x0) * o.k, (RIVER.z1 - RIVER.z0) * o.k); g.fillStyle = col; g.globalAlpha = 0.6; g.lineWidth = 1.5; g.strokeRect(X(DECK.x0), Z(RIVER.z0), (DECK.x1 - DECK.x0) * o.k, (RIVER.z1 - RIVER.z0) * o.k);
        g.globalAlpha = 0.4; line(ROAD, Math.max(3, 8 * o.k)); g.globalAlpha = 0.28; for (const p of PATHS) line(p, Math.max(1.5, 4 * o.k)); g.globalAlpha = 0.5; g.lineWidth = 1.5; g.strokeRect(X(v.x0), Z(v.z0), (v.x1 - v.x0) * o.k, (v.z1 - v.z0) * o.k);
        for (const p of PLACES) { g.globalAlpha = 0.5; g.setLineDash([4, 5]); g.beginPath(); g.arc(X(p.x), Z(p.z), p.r * o.k, 0, 7); g.stroke(); g.setLineDash([]); }
        if (o.k < 1.6) { g.globalAlpha = 0.8; for (const h of HOUSES) g.strokeRect(X(h.x - 5), Z(h.z - 5), 10 * o.k, 10 * o.k); }
      }
      // стены и обстановка
      const on = (b: Box) => levelAt(b.x) === lv && b.x > v.x0 - 12 && b.x < v.x1 + 12 && b.z > v.z0 - 12 && b.z < v.z1 + 12 && !SKIP.has(b.kind) && b.pid === undefined && X(b.x + b.w) > 0 && X(b.x - b.w) < W && Z(b.z + b.d) > 0 && Z(b.z - b.d) < H;
      for (const b of WORLD.boxes) { if (!on(b)) continue; const thick = THICK.has(b.kind); if (lv === 4 && !thick && o.k < 1.6) continue; g.globalAlpha = thick ? 0.9 : 0.3; g.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), Math.max(1.2, b.w * o.k), Math.max(1.2, b.d * o.k)); }
      if (lv === 4) { g.globalAlpha = 0.7; for (const p of net.base.pieces.values()) g.fillRect(X(p.x) - 1.5, Z(p.z) - 1.5, 3, 3); }
      const text = (s: string, x: number, z: number, px = 12, a = 0.95) => { g.globalAlpha = a; g.font = `700 ${px}px Iosevka, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = '#020a06'; g.strokeText(s, X(x), Z(z)); g.fillText(s, X(x), Z(z)); g.strokeStyle = col; };
      // названия не налезают друг на друга: занято — строкой выше или ниже, негде — вместо слова точка; при приближении появятся все
      const taken: [number, number, number][] = [], dot = (x: number, z: number) => { g.globalAlpha = 0.8; g.fillRect(X(x) - 2.5, Z(z) - 2.5, 5, 5); };
      const label = (s: string, x: number, z: number, px: number, a = 0.95) => {
        g.font = `700 ${px}px Iosevka, monospace`; const w = g.measureText(s).width / 2 + 4, y = [0, -14, 14].find(d => !taken.some(([tx, ty, tw]) => Math.abs(tx - X(x)) < tw + w && Math.abs(ty - Z(z) - d) < 14));
        if (y === undefined) return false; taken.push([X(x), Z(z) + y, w]); text(s, x, z + y / o.k, px, a); return true;
      };
      const brod = lv === 4 && v.labels.find(l => l[0] === 'РЖАВЫЙ БРОД'); if (brod) label(brod[0], brod[1], brod[2], 12);
      if (lv === 4) for (const p of PLACES) if (!p.id.startsWith('s_') && !label(p.name.toUpperCase(), p.x, p.z, 12)) dot(p.x, p.z);
      for (const [s, x, z] of LABELS[lv]) if (lv === 4) label(s, x, z, 11, 0.7); else text(s, x, z, Math.max(10, Math.min(14, o.k * 0.8)));
      // малые места подписаны мельче и тусклее; где подписи тесно, остаётся точка. Раньше издали были только точки,
      // и юг долины выглядел пустым, хотя мест там не меньше, чем на севере
      if (lv === 4) for (const p of PLACES) if (p.id.startsWith('s_') && !label(p.name, p.x, p.z, o.k > 0.75 ? 11 : 10, o.k > 0.75 ? 0.75 : 0.6)) dot(p.x, p.z);
      // Алтын-бунтарь с Евсеем отметили ненайденные плёнки и дневники
      if (lv === 4 && net.legends.flags.altyn_persona === 'rebel') for (const t of HIDDEN) { if (net.legends.tapes.found.includes(t.id) || net.legends.tapes.journals.includes(t.id)) continue; g.globalAlpha = 0.9; g.lineWidth = 1.5; g.strokeRect(X(t.x!) - 4, Z(t.z!) - 3, 8, 6); if (o.k > 1.6) text(t.title, t.x!, t.z! + 11 / o.k, 10, 0.8); }
      // тайники, о которых рассказал картограф
      if (lv === 4) for (const r of EVSEY_RUMORS) { const c = net.homes?.boughtRumors?.includes(r.id) && !net.homes.lootedStashes.includes(r.revealsStashId) && containerById(r.revealsStashId ?? ''); if (c && levelAt(c.x) === 4) { g.globalAlpha = 0.95; g.lineWidth = 2; g.beginPath(); g.moveTo(X(c.x) - 4, Z(c.z) - 4); g.lineTo(X(c.x) + 4, Z(c.z) + 4); g.moveTo(X(c.x) + 4, Z(c.z) - 4); g.lineTo(X(c.x) - 4, Z(c.z) + 4); g.stroke(); text('тайник', c.x, c.z + 12 / o.k, 10, 0.85); } }
      // сумки, машины, враги рядом, событие
      g.globalAlpha = 0.8; for (const [, x, z] of net.drops) if (levelAt(x) === lv) g.fillRect(X(x) - 2, Z(z) - 2, 4, 4);
      for (const k of net.cars.values()) if (lv === 4) { g.save(); g.translate(X(k.view.x), Z(k.view.z)); g.rotate(-k.view.yaw); g.strokeRect(-3, -5, 6, 10); g.restore(); }
      g.fillStyle = '#ff5a3a'; for (const e of net.enemies.values()) { const w = e.view; if (w.state === ES.Dead || w.aim || levelAt(w.x) !== lv || Math.hypot(w.x - net.me.x, w.z - net.me.z) > 25) continue; g.beginPath(); g.arc(X(w.x), Z(w.z), 3.5, 0, 7); g.fill(); } g.fillStyle = col;
      const ev = net.quest.ev; if (ev && lv === 4) { text('!', ev.x, ev.z, 18); if (o.k > 0.75) text(ev.name.toUpperCase(), ev.x, ev.z + 14 / o.k, 10); }
      // цели: ромб; за краем экрана — прижат к рамке
      const pulse = 1 + Math.sin(now / 260) * 0.18; g.globalAlpha = 1;
      for (const t of goals(lv)) { const x = Math.max(10, Math.min(W - 10, X(t.x))), z = Math.max(10, Math.min(H - 10, Z(t.z))), s = 7 * pulse; g.beginPath(); g.moveTo(x, z - s); g.lineTo(x + s, z); g.lineTo(x, z + s); g.lineTo(x - s, z); g.closePath(); g.fillStyle = '#020a06'; g.fill(); g.fillStyle = col; g.lineWidth = 2.5; g.stroke(); g.fillRect(x - 1.5, z - 1.5, 3, 3); }
      // метки отряда: значок и чья
      for (const m of net.marks) if (levelAt(m.x) === lv) { g.globalAlpha = 1; const x = Math.max(12, Math.min(W - 12, X(m.x))), z = Math.max(12, Math.min(H - 12, Z(m.z))); g.beginPath(); g.arc(x, z, 12, 0, 7); g.fillStyle = PAL.leafDark; g.fill(); drawMark(g, m, x, z, 8); g.fillStyle = markColor(m); g.font = '700 10px Iosevka, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.danger ? 'ОПАСНО' : net.roster.get(m.by)?.name ?? '', x, z + 19); g.fillStyle = g.strokeStyle = col; }
      if (lv === 4 && net.quest.flags.order_trial && !net.quest.flags.order_core) text('РАЗБИТЫЙ ДОЗОР', PATROL.x, PATROL.z + 16 / o.k, 11);
      // люди: стрелка по взгляду
      const man = (x: number, z: number, yaw: number, cl: string, big: boolean, down: boolean, name = '') => { if (levelAt(x) !== lv) return; const s = big ? 9 : 7; g.globalAlpha = 1; g.save(); g.translate(X(x), Z(z)); g.rotate(-yaw); g.fillStyle = cl; g.strokeStyle = '#020a06'; g.lineWidth = 2; g.beginPath(); if (down) { g.rect(-s * 0.6, -s * 0.6, s * 1.2, s * 1.2); } else { g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.8); g.lineTo(0, s * 0.35); g.lineTo(-s * 0.72, s * 0.8); } g.closePath(); g.stroke(); g.fill(); g.restore(); g.strokeStyle = g.fillStyle = col; if (name) text(name, x, z + 15 / o.k, 10); };
      for (const r of net.remotes.values()) { const p = net.roster.get(r.id); man(r.view.x, r.view.z, r.view.yaw, p?.color ?? col, false, r.view.state !== PS.Ok, p?.name); }
      if (net.klod) man(net.klod.view.x, net.klod.view.z, net.klod.view.yaw, '#58d0ff', false, net.klod.view.state !== 0, 'Клод'); if (net.lisa) man(net.lisa.view.x, net.lisa.view.z, net.lisa.view.yaw, col, false, net.lisa.view.state !== 0, 'Лиза');
      man(net.me.x, net.me.z, net.me.yaw, '#ffffff', true, net.vitals.state !== PS.Ok);
      g.globalAlpha = 0.8; g.font = '700 12px Iosevka, monospace'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = lv === 4 ? 50 : 5; g.lineWidth = 2; g.beginPath(); g.moveTo(12, H - 12); g.lineTo(12 + m * o.k, H - 12); g.stroke(); g.fillText(`${m} м`, 12, H - 18); g.textAlign = 'right'; g.fillText('С ↑', W - 10, 18);
    };
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf);
  }, [lv]);
  // перетаскивание и щипок
  const ptr = useRef(new Map<number, [number, number]>());
  const down = (e: React.PointerEvent) => { ptr.current.set(e.pointerId, [e.clientX, e.clientY]); (e.target as Element).setPointerCapture?.(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const p = ptr.current.get(e.pointerId); if (!p) return; const all = [...ptr.current], o = cam.current;
    if (all.length === 2) { const other = all.find(([id]) => id !== e.pointerId)![1]; zoom(Math.hypot(e.clientX - other[0], e.clientY - other[1]) / Math.max(20, Math.hypot(p[0] - other[0], p[1] - other[1]))); }
    else { follow.current = false; o.x -= (e.clientX - p[0]) / o.k; o.z -= (e.clientY - p[1]) / o.k; const v = VIEWS[lv]; o.x = Math.max(v.x0, Math.min(v.x1, o.x)); o.z = Math.max(v.z0, Math.min(v.z1, o.z)); }
    ptr.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const up = (e: React.PointerEvent) => ptr.current.delete(e.pointerId);
  return (
    <div className="pmap">
      <div className="psub">{([1, 2, 3, 4, 6, 7, 8, 9, 10, 11] as Lv[]).filter(l => (l !== 4 || open || mine === 4) && (l < 6 || mine === l)).map(l => <span key={l} className={l === lv ? 'on' : ''} onClick={() => show(l)}>{VIEWS[l].name}{levelAt(net.me.x) === l ? ' ◂' : ''}</span>)}</div>
      <div className="pmapbox" ref={box}><canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={e => zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18)} />
        <div className="pmapbtn"><button onClick={() => zoom(1.4)} aria-label="Крупнее">+</button><button onClick={() => zoom(1 / 1.4)} aria-label="Мельче">−</button><button onClick={() => show(levelAt(net.me.x) as Lv, true)} aria-label="Где я">◎</button></div></div>
    </div>
  );
}
