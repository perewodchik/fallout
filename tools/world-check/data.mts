// Часть А проверки мира: только данные из @db/shared, без картинки. Точки E, люди и метки заданий:
// не внутри ли стены, есть ли рядом где встать, и можно ли оттуда выйти на простор (а не замурованы в кармане).
import type { Finding, Box } from './analyze.mts';

const R = 0.35;
const solid = (b: Box) => b.kind !== 'door' && !b.slab && (b.y ?? 0) < 1.7 && b.h > 0.3;
const hits = (x: number, z: number, b: Box, pad: number) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;

export function checkData(shared: any): Finding[] {
  const out: Finding[] = [];
  const boxes: Box[] = shared.WORLD.boxes.filter(solid);
  // сетка коробок по 8 м для быстрых запросов
  const G = new Map<string, Box[]>(), C = 8;
  for (const b of boxes) for (let i = Math.floor((b.x - b.w / 2) / C); i <= Math.floor((b.x + b.w / 2) / C); i++) for (let j = Math.floor((b.z - b.d / 2) / C); j <= Math.floor((b.z + b.d / 2) / C); j++) { const k = i + ',' + j; (G.get(k) ?? G.set(k, []).get(k)!).push(b); }
  const near = (x: number, z: number) => G.get(Math.floor(x / C) + ',' + Math.floor(z / C)) ?? [];
  // высокий настил (гребень плотины): стоят на нём, поэтому всё, что ниже его верха, не мешает
  const decks: Box[] = shared.WORLD.boxes.filter((b: Box) => b.slab && b.h > 4), topAt = (x: number, z: number) => decks.reduce((h, b) => hits(x, z, b, 0) ? Math.max(h, b.h) : h, 0);
  const solidAt = (x: number, z: number, b: Box, pad: number) => hits(x, z, b, pad) && b.h > topAt(x, z) + 0.05;
  const blocked = (x: number, z: number, pad = R) => near(x, z).some(b => solidAt(x, z, b, pad));
  /** Где встать в радиусе r от точки (16 направлений, три кольца) */
  const standAt = (x: number, z: number, r: number): [number, number] | null => {
    if (!blocked(x, z)) return [x, z];
    for (const k of [0.5, 0.75, 1]) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, px = x + Math.cos(a) * r * k, pz = z + Math.sin(a) * r * k; if (!blocked(px, pz)) return [px, pz]; }
    return null;
  };
  /** Выход на простор: обход в ширину по сетке 0.5 м до 25 м от точки или 400 м² площади. Двери считаем открытыми. */
  const escapes = (x: number, z: number) => {
    const S = 0.5, N = 50, seen = new Set<number>(), q: number[] = [0, 0]; seen.add(0);
    while (q.length) {
      const j = q.pop()!, i = q.pop()!;
      if (Math.abs(i) >= N || Math.abs(j) >= N) return true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, c = j + dj, k = a * 1000 + c; if (seen.has(k)) continue; seen.add(k);
        if (!blocked(x + a * S, z + c * S, R - 0.05)) q.push(a, c);
      }
      if (seen.size > 1600) return true;   // 400 м² — уже не карман, а целый уровень (убежище пролога замкнуто, в него приводит сюжет)
    }
    return false;
  };
  const check = (kind: string, id: string, name: string, x: number, z: number, r: number) => {
    const s = standAt(x, z, Math.max(r * 0.9, 0.6));
    if (!s) { out.push({ check: 'не подойти', x, z, y: 0, size: '', what: `${kind} «${name}» (${id}): в радиусе ${r.toFixed(1)} м негде встать`, score: 10 }); return; }
    // встать можно с любой стороны: за прилавком карман, а перед ним зал. Замуровано, только если ни с одной точки круга не выйти
    const ring = [s]; for (const k of [0.5, 0.75, 1]) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, px = x + Math.cos(a) * Math.max(r * 0.9, 0.6) * k, pz = z + Math.sin(a) * Math.max(r * 0.9, 0.6) * k; if (!blocked(px, pz)) ring.push([px, pz]); }
    if (x < 1600 && !ring.some(([a, c]) => escapes(a, c))) out.push({ check: 'замуровано', x, z, y: 0, size: '', what: `${kind} «${name}» (${id}): до него не дойти, вокруг стены без проходов`, score: 8 });
  };
  for (const it of shared.INTERACT) check('точка E', it.id, it.name, it.x, it.z, it.r);
  for (const n of [...shared.NPCS, ...(shared.NPCS2 ?? [])]) {
    if (near(n.x, n.z).some((b: Box) => b.kind !== 'cage' && solidAt(n.x, n.z, b, 0.1)) && !(n.sit)) out.push({ check: 'в стене', x: n.x, z: n.z, y: 0, size: '', what: `житель «${n.name}» (${n.id}) стоит внутри коробки столкновений`, score: 9 });
  }
  // метки заданий: собираем со всеми флагами выключенными и включёнными — сколько удастся
  const pts = new Map<string, [number, number, string]>();
  for (const all of [false, true]) {
    const flags = new Proxy({}, { get: () => all });
    try { for (const sq of shared.sideQuests({ flags })) for (const [x, z] of sq.at) pts.set(`${x},${z}`, [x, z, `${sq.title}: ${sq.goal}`]); } catch { /* задание требует данных, которых нет без сервера */ }
  }
  // наложение: костёр со скамьями (круг 2.4 м) и грядки (2 × 1.2 м) рисуются поверх мира без своей коробки,
  // поэтому сами их не замечают — проверяем, не легли ли они на стену, другой предмет или друг на друга
  const spots: [string, number, number, number][] = [
    ...(shared.CAMPFIRES ?? []).map((f: any) => [`костёр «${f.name}»`, f.x, f.z, 2.4]),
    ...(shared.GARDEN_SPOTS ?? []).map((g: any) => [`грядка «${g.name}»`, g.x, g.z, 1.2]),
  ];
  for (const [what, x, z, r] of spots) {
    const wall = near(x, z).find(b => hits(x, z, b, r * 0.8));
    const other = spots.find(([w2, x2, z2, r2]) => w2 !== what && Math.hypot(x - x2, z - z2) < r + r2 - 0.4);
    if (wall || other) out.push({ check: 'наложение', x, z, y: 0, size: '', what: `${what} лежит на ${wall ? `${wall.kind} (${wall.x}, ${wall.z})` : other![0]}`, score: 6 });
  }
  for (const [x, z, what] of pts.values()) if (!standAt(x, z, 3)) out.push({ check: 'метка в стене', x, z, y: 0, size: '', what: `метка задания «${what}»: в 3 м негде встать`, score: 9 });
  return out;
}
