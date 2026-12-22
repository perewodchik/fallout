// npm run check:drive — проверка езды без картинки: каждая машина проходит шоссе и все тропы той же физикой, что в игре.
// Ловит то, что портит поездку: удары о преграды на дороге (и что это за преграда), застревания, жёсткие приземления,
// тряску кузова (резкие скачки высоты — камера дёргается) и места, где машину сносит с дороги.
// Отчёт — reports/drive-check.md: сводка по машинам и места, где беда повторяется у нескольких машин.
import { writeFileSync, mkdirSync } from 'node:fs';
import { CARS, PATHS, PLACES, ROAD, WORLD, carSpeed, carState, carStep, carLocal, groundAt, type CarHit, type CarType } from '../packages/shared/src/index.ts';

const DT = 1 / 60;   // шаг игры
type P = [number, number];
const place = (x: number, z: number) => { let best = '', d = Infinity; for (const pl of PLACES as { name: string; x: number; z: number }[]) { const k = Math.hypot(pl.x - x, pl.z - z); if (k < d) { d = k; best = pl.name; } } return `${best} (${Math.round(d)} м)`; };
/** Что стоит в точке удара: ближайший коробок мира */
const what = (x: number, z: number) => { let best = '', d = Infinity; for (const b of WORLD.boxes) { const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2), dz = Math.max(0, Math.abs(z - b.z) - b.d / 2), k = Math.hypot(dx, dz); if (k < d) { d = k; best = `${b.kind} ${b.w.toFixed(1)}×${b.d.toFixed(1)}×${b.h.toFixed(1)} у ${b.x.toFixed(1)} ${b.z.toFixed(1)}`; } } return d < 3 ? best : 'рельеф'; };
/** Линию дороги — в точки через 2 м */
const dense = (l: P[]) => { const out: P[] = []; for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2)); for (let k = 0; k < n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } out.push(l[l.length - 1]); return out; };

interface Event { car: CarType; kind: string; x: number; z: number; v: number; info: string }
const events: Event[] = [];
const sum: Record<string, { km: number; s: number; hits: number; stuck: number; jolts: number; shake: number; off: number; done: number; lines: number }> = {};
const lines: [string, P[]][] = [['шоссе', ROAD], ...PATHS.map((l, i) => [`тропа ${i + 1}`, l] as [string, P[]])];

for (const type of Object.keys(CARS) as CarType[]) {
  const d = CARS[type], st = sum[type] = { km: 0, s: 0, hits: 0, stuck: 0, jolts: 0, shake: 0, off: 0, done: 0, lines: 0 };
  for (const [name, line] of lines) for (const dir of [1, -1]) {
    const path = dense(dir > 0 ? line : [...line].reverse()); if (path.length < 6) continue; st.lines++;
    const [x0, z0] = path[0], [x1, z1] = path[3]; let s = carState(x0, z0, Math.atan2(-(x1 - x0), -(z1 - z0))); s.y = groundAt(x0, z0);
    let i = 0, still = 0, lastHit = -9, t = 0, prevVy = 0, dist = 0, offT = 0;
    for (; t < path.length * 0.8 + 30 && i < path.length - 2; t += DT) {
      // простой водитель: точка впереди, сбавляет ход перед поворотом
      for (let k = i; k < Math.min(path.length, i + 10); k++) if (Math.hypot(path[k][0] - s.x, path[k][1] - s.z) < Math.hypot(path[i][0] - s.x, path[i][1] - s.z)) i = k;
      const v = carSpeed(s), look = path[Math.min(path.length - 1, i + 3 + Math.round(v * 0.3))], far = path[Math.min(path.length - 1, i + 6 + Math.round(v * 0.9))];
      const [r, f] = carLocal(s, look[0], look[1]), [r2, f2] = carLocal(s, far[0], far[1]), turn = Math.abs(Math.atan2(r2, f2)), want = Math.min(d.vmax * 0.85, 22 / (1 + turn * 3));
      const out: CarHit = { hit: 0, land: 0, blob: 0 }, px = s.x, pz = s.z;
      s = carStep(s, { mx: Math.max(-1, Math.min(1, Math.atan2(r, f) * 2.2)), mz: v < want - 0.5 ? -1 : v > want + 1.5 ? 1 : 0, jump: false, sprint: false }, DT, d, [], out);
      dist += Math.hypot(s.x - px, s.z - pz);
      if (out.hit > 3 && t - lastHit > 1) { lastHit = t; st.hits++; events.push({ car: type, kind: 'удар', x: s.x, z: s.z, v: out.hit, info: what(s.x, s.z) }); }
      if (out.land > 5) { st.jolts++; events.push({ car: type, kind: 'приземление', x: s.x, z: s.z, v: out.land, info: '' }); }
      const jerk = Math.abs(s.vy - prevVy) / DT; prevVy = s.vy; if (s.ground && jerk > 120) st.shake++;
      if (Math.abs(carSpeed(s)) < 1) still += DT; else still = 0;
      if (still > 2.5) { st.stuck++; events.push({ car: type, kind: 'застряла', x: s.x, z: s.z, v: 0, info: `${name}: ${what(s.x, s.z)}` }); break; }
      const near = Math.min(...path.slice(Math.max(0, i - 4), i + 5).map(([a, b]) => Math.hypot(a - s.x, b - s.z)));
      if (near > 6) { offT += DT; if (offT > 1.5) { st.off++; events.push({ car: type, kind: 'снесло с дороги', x: s.x, z: s.z, v: carSpeed(s), info: name }); break; } } else offT = 0;
    }
    if (i >= path.length - 3) st.done++;
    st.km += dist / 1000; st.s += t;
  }
}

// места беды: события ближе 6 м друг к другу — одно место; важны те, где спотыкаются разные машины
const spots: { x: number; z: number; kind: string; cars: Set<CarType>; n: number; v: number; info: string }[] = [];
for (const e of events) { const s = spots.find(s => s.kind === e.kind && Math.hypot(s.x - e.x, s.z - e.z) < 6); if (s) { s.cars.add(e.car); s.n++; s.v = Math.max(s.v, e.v); } else spots.push({ x: e.x, z: e.z, kind: e.kind, cars: new Set([e.car]), n: 1, v: e.v, info: e.info }); }
spots.sort((a, b) => b.cars.size - a.cars.size || b.n - a.n);
const md = ['# Проверка езды', '', 'Каждая машина проходит шоссе и все тропы в обе стороны простым водителем. Тряска — резкие скачки высоты кузова на земле.', '',
  '| машина | путей пройдено | км | удары | застряла | снесло | жёсткие приземления | тряска, кадров |', '|---|---|---|---|---|---|---|---|',
  ...Object.entries(sum).map(([k, s]) => `| ${CARS[k as CarType].name} | ${s.done} из ${s.lines} | ${s.km.toFixed(1)} | ${s.hits} | ${s.stuck} | ${s.off} | ${s.jolts} | ${s.shake} |`),
  '', '## Места, где спотыкаются', '', '| что | где | ближайшее место | машин | раз | сила, м/с | преграда |', '|---|---|---|---|---|---|---|',
  ...spots.slice(0, 60).map(s => `| ${s.kind} | \`${s.x.toFixed(0)} ${s.z.toFixed(0)}\` | ${place(s.x, s.z)} | ${s.cars.size} | ${s.n} | ${s.v.toFixed(1)} | ${s.info} |`)].join('\n');
mkdirSync('reports', { recursive: true }); writeFileSync('reports/drive-check.md', md + '\n');
console.log(`reports/drive-check.md: ${Object.entries(sum).map(([k, s]) => `${k} ${s.done}/${s.lines}, удары ${s.hits}, застряла ${s.stuck}, снесло ${s.off}`).join('; ')}`);
