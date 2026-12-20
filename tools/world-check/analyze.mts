// Разбор сцены: что висит в воздухе, сквозь что проходишь, где невидимые стены, где мерцают грани.
import type { Part, Slice } from './scene.mts';

export interface Box { x: number; z: number; w: number; d: number; h: number; kind: string; y?: number; slab?: boolean }
export interface Finding { check: string; x: number; z: number; y: number; size: string; what: string; score: number; pts?: number[][] }

const CELL = 4;
const key = (i: number, j: number) => i * 100003 + j;
function grid<T>(items: T[], rect: (t: T) => [number, number, number, number]) {
  const g = new Map<number, number[]>();
  items.forEach((t, n) => {
    const [x0, z0, x1, z1] = rect(t);
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = key(i, j); (g.get(k) ?? g.set(k, []).get(k)!).push(n); }
  });
  return (x0: number, z0: number, x1: number, z1: number) => {
    const out = new Set<number>();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) for (const n of g.get(key(i, j)) ?? []) out.add(n);
    return [...out];
  };
}

const f1 = (v: number) => v.toFixed(1);
const dims = (p: Part) => [p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]];
/** имя модели (inst:… у расставленных копий) подписываем всегда: строка Inst одна на все модели */
const label = (p: Part) => `${p.geo.replace('Geometry', '')} ${p.color}${p.src ? ' из ' + p.src : p.path ? ' в ' + p.path : ''}${p.src && /inst:/.test(p.path) ? ' (' + p.path.match(/inst:[^/]+/)![0] + ')' : ''}`;
/** Слишком большое (земля, небо, дороги одной сеткой) — в сверке не участвует. */
const huge = (p: Part) => Math.max(...dims(p)) > 60;
/** Большие, но тонкие (полы, крыши одной сеткой) — годятся как опора для висящего. */
const slab = (p: Part) => huge(p) && dims(p)[1] < 1.5;

export function analyze(parts: Part[], slices: Slice[], boxes: Box[], terrainAt: (x: number, z: number) => number, reach: (x: number, z: number, r?: number) => boolean, zoneOf: (x: number) => number, people: [number, number][] = []): Finding[] {
  const seenIn = (p: Part, x: number) => (p.zones >> zoneOf(x)) & 1;
  const out: Finding[] = [];
  const P = parts.filter(p => p.of === undefined && (!huge(p) || slab(p)));
  const ground = (x0: number, z0: number, x1: number, z1: number) =>
    Math.max(terrainAt((x0 + x1) / 2, (z0 + z1) / 2), terrainAt(x0, z0), terrainAt(x1, z0), terrainAt(x0, z1), terrainAt(x1, z1));
  const groundMin = (x0: number, z0: number, x1: number, z1: number) =>
    Math.min(terrainAt((x0 + x1) / 2, (z0 + z1) / 2), terrainAt(x0, z0), terrainAt(x1, z0), terrainAt(x0, z1), terrainAt(x1, z1));
  const nearP = grid(P, p => [p.min[0], p.min[2], p.max[0], p.max[2]]);
  const nearB = grid(boxes, b => [b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2]);
  const bLow = (b: Box) => b.y ?? -1e9;

  // 1. Висящее: связные группы деталей, ни одна из которых не касается земли.
  // Куски слитых сеток Build (of) годятся в опору (лампа на колонне реактора), но сами по себе висящими не считаются — как и раньше слитая сетка
  const Q = P.concat(parts.filter(p => p.of !== undefined && !huge(p))), piece = (p: Part) => p.of !== undefined;
  const nearQ = grid(Q, p => [p.min[0], p.min[2], p.max[0], p.max[2]]);
  const parent = Q.map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const E = 0.06;
  Q.forEach((a, i) => {
    for (const j of nearQ(a.min[0] - E, a.min[2] - E, a.max[0] + E, a.max[2] + E)) {
      if (j <= i) continue; const b = Q[j];
      if (a.min[0] - E < b.max[0] && b.min[0] - E < a.max[0] && a.min[1] - E < b.max[1] && b.min[1] - E < a.max[1] && a.min[2] - E < b.max[2] && b.min[2] - E < a.max[2]) parent[find(i)] = find(j);
    }
  });
  const groups = new Map<number, number[]>();
  Q.forEach((_, i) => { const r = find(i); (groups.get(r) ?? groups.set(r, []).get(r)!).push(i); });
  for (const ids of groups.values()) {
    if (ids.every(i => piece(Q[i]))) continue;
    let grounded = false, lo = Infinity, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const i of ids) {
      const p = Q[i];
      if (p.hangs) { grounded = true; break; }
      const gap = p.min[1] - ground(p.min[0], p.min[2], p.max[0], p.max[2]);
      if (gap < 0.12) { grounded = true; break; }
      // опора на твёрдую коробку столкновений (полка, плита этажа без своей сетки)
      if (nearB(p.min[0], p.min[2], p.max[0], p.max[2]).some(k => { const b = boxes[k]; return Math.abs(b.h - p.min[1]) < 0.12 && b.x - b.w / 2 < p.max[0] && b.x + b.w / 2 > p.min[0] && b.z - b.d / 2 < p.max[2] && b.z + b.d / 2 > p.min[2]; })) { grounded = true; break; }
      lo = Math.min(lo, gap);
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p.min[k]); mx[k] = Math.max(mx[k], p.max[k]); }
    }
    if (grounded || lo > 40) continue; // выше 40 м — небо, птицы, облака
    const big = ids.map(i => Q[i]).filter(p => !piece(p)).sort((a, b) => dims(b).reduce((s, v) => s * v, 1) - dims(a).reduce((s, v) => s * v, 1))[0];
    const vol = (mx[0] - mn[0]) * (mx[1] - mn[1]) * (mx[2] - mn[2]);
    if (vol < 0.02) continue; // пылинки и мелкие эффекты
    out.push({ check: 'висит', x: (mn[0] + mx[0]) / 2, z: (mn[2] + mx[2]) / 2, y: mn[1], size: `${f1(mx[0] - mn[0])}×${f1(mx[1] - mn[1])}×${f1(mx[2] - mn[2])}`, what: `${ids.length} дет., зазор до земли ${lo.toFixed(2)} м; крупнейшая: ${label(big)}`, score: vol * Math.min(lo, 3) });
  }

  // 2. Видно, но проходишь насквозь: стенки сеток на высоте пояса, рядом с которыми нет коробки столкновений.
  // Игрок — круг радиусом 0.35: если до коробки дальше 0.3 м, он упрётся не в стену, а войдёт в неё.
  const blockedAt = (x: number, z: number, y: number) => nearB(x - 0.3, z - 0.3, x + 0.3, z + 0.3).some(k => {
    const b = boxes[k], feet = y - 0.9;
    if (b.h <= feet + 0.05 || bLow(b) >= feet + 1.7) return false;
    const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2), dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
    return dx * dx + dz * dz <= 0.09;
  });
  // у слитой сетки Build дыры копим по кускам (of): иначе дыры всей локации сходятся в одну точку посередине
  const holes = new Map<number, { len: number; pts: [number, number, number][] }>();
  for (const [x0, z0, x1, z1, idx, y] of slices) {
    const p = parts[idx]; if (p.geo === 'CapsuleGeometry') continue; // люди и существа ходят сами
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.25));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
      if (!seenIn(p, x) || blockedAt(x, z, y) || !reach(x, z)) continue;
      const h = holes.get(idx) ?? holes.set(idx, { len: 0, pts: [] }).get(idx)!;
      h.len += L / (n + 1); h.pts.push([x, z, y]);
    }
  }
  // сводим соседние дыры в одно место
  const spots: { len: number; pts: [number, number, number][]; parts: Set<number> }[] = [];
  for (const [idx, h] of holes) {
    if (h.len < 0.4) continue;
    const c = h.pts[Math.floor(h.pts.length / 2)];
    const s = spots.find(s => s.pts.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 3));
    if (s) { s.len += h.len; s.pts.push(...h.pts); s.parts.add(idx); } else spots.push({ len: h.len, pts: [...h.pts], parts: new Set([idx]) });
  }
  for (const s of spots) {
    const xs = s.pts.map(q => q[0]), zs = s.pts.map(q => q[1]);
    const main = [...s.parts].map(i => parts[i]).sort((a, b) => Math.max(...dims(b)) - Math.max(...dims(a)))[0];
    const c = s.pts[Math.floor(s.pts.length / 2)];
    out.push({ check: 'насквозь', x: c[0], z: c[1], y: c[2] - 0.9, size: `${f1(Math.max(...xs) - Math.min(...xs))}×${f1(Math.max(...zs) - Math.min(...zs))}`, what: `${s.len.toFixed(1)} м стенок без столкновения, ${s.parts.size} дет.; крупнейшая: ${label(main)}`, score: s.len, pts: s.pts.filter((_, i) => i % Math.ceil(s.pts.length / 6) === 0).map(q => q.map(v => +v.toFixed(1))) });
  }

  // 3. Невидимая стена: по краю коробки столкновений нет ни одной видимой поверхности.
  const nearS = grid(slices, q => [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])]);
  const segDist = (x: number, z: number, q: number[]) => {
    const dx = q[2] - q[0], dz = q[3] - q[1], l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / l2)) : 0;
    return Math.hypot(x - q[0] - t * dx, z - q[1] - t * dz);
  };
  for (const b of boxes) {
    if (b.kind === 'bound' || b.kind === 'water') continue; // границы и вода невидимы намеренно
    // коробка тела жителя (вербовщик на плато): человек — модель со скелетом, её срезы на поясе проверка не строит
    if (people.some(([x, z]) => Math.hypot(b.x - x, b.z - z) < 0.3)) continue;
    const g = terrainAt(b.x, b.z), y0 = Math.max(bLow(b), g) + 0.2, y1 = Math.min(b.h, y0 + 1.5);
    if (y1 - y0 < 0.2 || b.w * b.d < 0.04) continue;
    // куски слитых сеток Build (of) тоже вид: срезы стен есть только на высоте пояса над землёй, и мебель второго этажа (дом №17) без них была «невидимой»
    const ps = nearQ(b.x - b.w / 2 - 0.5, b.z - b.d / 2 - 0.5, b.x + b.w / 2 + 0.5, b.z + b.d / 2 + 0.5).map(i => Q[i]).filter(p => p.min[1] < y1 && p.max[1] > y0 && seenIn(p, b.x));
    const ss = nearS(b.x - b.w / 2 - 0.5, b.z - b.d / 2 - 0.5, b.x + b.w / 2 + 0.5, b.z + b.d / 2 + 0.5).map(i => slices[i]).filter(q => seenIn(parts[q[4]], b.x));
    const pts: [number, number][] = [];
    const per = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.4)); for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); };
    const X0 = b.x - b.w / 2, X1 = b.x + b.w / 2, Z0 = b.z - b.d / 2, Z1 = b.z + b.d / 2;
    per(X0, Z0, X1, Z0); per(X1, Z0, X1, Z1); per(X1, Z1, X0, Z1); per(X0, Z1, X0, Z0);
    let hit = 0;
    for (const [x, z] of pts) if (ss.some(q => segDist(x, z, q) < 0.4) || ps.some(p => x >= p.min[0] - 0.1 && x <= p.max[0] + 0.1 && z >= p.min[2] - 0.1 && z <= p.max[2] + 0.1)) hit++;
    if (hit / pts.length > 0.3 || !pts.some(([x, z]) => reach(x, z, 0.6))) continue;
    out.push({ check: 'невидимая стена', x: b.x, z: b.z, y: Math.max(bLow(b), g), size: `${f1(b.w)}×${f1(b.h - Math.max(bLow(b), g))}×${f1(b.d)}`, what: `коробка «${b.kind}»; по краю видно ${Math.round(100 * hit / pts.length)}%`, score: Math.max(b.w, b.d) * (y1 - y0) });
  }

  // 4. Мерцание: две разные по цвету детали с гранью в одной плоскости и общим куском площади.
  const flat = P.filter(p => !p.offset).filter(p => p.geo === 'Box' || p.geo === 'BoxGeometry' || p.geo === 'PlaneGeometry' || p.geo.startsWith('Kit:'));
  const nearF = grid(flat, p => [p.min[0], p.min[2], p.max[0], p.max[2]]);
  const seen = new Set<string>();
  flat.forEach((a, i) => {
    for (const j of nearF(a.min[0], a.min[2], a.max[0], a.max[2])) {
      if (j <= i) continue; const b = flat[j]; if (a.color === b.color) continue;
      for (const ax of [0, 1, 2]) for (const side of ['min', 'max'] as const) {
        const pa = a[side][ax], pb = b[side][ax];
        if (Math.abs(pa - pb) > 0.002) continue;
        const o = [0, 1, 2].filter(k => k !== ax).map(k => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]));
        if (o[0] <= 0.05 || o[1] <= 0.05 || o[0] * o[1] < 0.04) continue;
        // дно коробки на земле: плоская земля смотрит вверх, дно — вниз и отсечено, сверху мерцать нечему
        if (ax === 1 && side === 'min' && Math.min(a.max[1] - a.min[1], b.max[1] - b.min[1]) < 0.01 && Math.max(a.max[1] - a.min[1], b.max[1] - b.min[1]) > 0.05) continue;
        // два дна на земле: обе грани смотрят в землю, их не видно ни сверху, ни сбоку
        if (ax === 1 && side === 'min' && Math.abs(pa - terrainAt((Math.max(a.min[0], b.min[0]) + Math.min(a.max[0], b.max[0])) / 2, (Math.max(a.min[2], b.min[2]) + Math.min(a.max[2], b.max[2])) / 2)) < 0.03 && a.max[1] - a.min[1] > 0.01 && b.max[1] - b.min[1] > 0.01) continue;
        // грань должна быть «наружу» у обеих (обе снизу или обе сверху плоскости)
        const k = `${Math.round(a.min[0] * 2)},${Math.round(a.min[2] * 2)}`; if (seen.has(k)) continue; seen.add(k);
        out.push({ check: 'мерцание', x: (Math.max(a.min[0], b.min[0]) + Math.min(a.max[0], b.max[0])) / 2, z: (Math.max(a.min[2], b.min[2]) + Math.min(a.max[2], b.max[2])) / 2, y: Math.max(a.min[1], b.min[1]), size: `${f1(o[0])}×${f1(o[1])}`, what: `${'XYZ'[ax]}=${pa.toFixed(3)}: ${label(a)} и ${label(b)}`, score: o[0] * o[1] });
      }
    }
  });
  // ——— растянуто: pbr-текстура на сетке с UV 0..1 без projectMeters; по строке кода — одна находка, худшая деталь ———
  const worst = new Map<string, { p: Part; n: number }>();
  for (const p of parts) if ((p.stretch ?? 0) > 3) { const k = p.src || p.path, w = worst.get(k); if (!w) worst.set(k, { p, n: 1 }); else { w.n++; if (p.stretch! > w.p.stretch!) w.p = p; } }
  for (const { p, n } of worst.values()) out.push({ check: 'растянуто', x: (p.min[0] + p.max[0]) / 2, z: (p.min[2] + p.max[2]) / 2, y: p.min[1], size: dims(p).map(f1).join('×'),
    what: `узор крупнее задуманного в ${p.stretch!.toFixed(0)} раз; ${n} дет.: ${label(p)} — нужен pbr(…, { proj: true }) или meterBox`, score: p.stretch! * n });
  return out;
}
