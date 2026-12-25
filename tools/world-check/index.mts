// npm run check:world — проверка мира целиком: сцена клиента против столкновений сервера + данные заданий и людей.
// Отчёт: reports/world-check.md (координаты — для консоли отладки: ?debug=1, F8, `tp x z`).
// Флаги: --top N — сколько строк на проверку в отчёте (по умолчанию 40); --json — ещё и reports/world-check.json.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dumpScene } from './scene.mts';
import { analyze, type Finding, type Box } from './analyze.mts';
import { checkData } from './data.mts';
import { reachMap } from './reach.mts';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const TOP = Number(arg('--top') ?? 40);
const t0 = Date.now();
const { parts, slices, shared, zoneOf, groundAt, people } = await dumpScene();
// игрок точно бывает у точек E и у людей: от них заливаем, куда можно дойти
const seeds: [number, number][] = [...shared.INTERACT, ...shared.NPCS, ...(shared.NPCS2 ?? [])].map((p: any) => [p.x, p.z]);
const E = shared.DREAM?.edge, inDream = shared.inDream ?? (() => false);
// двери и завалы по сюжету (каюты Брода, студия «Волны», ворота форта и поста…) открываем: «замуровано» — про карманы, из которых не выйти никогда
const closed = shared.WORLD.boxes; {
  const S: any = shared; S.setDoorOpen?.(true); S.setGateOpen?.(true); S.setV156Doors?.(true, true); S.setV189Doors?.(true); S.setVolna?.(true, true, false); S.setFort?.(true); S.setPost3?.(true); S.setH2?.({ h2_done: true });
  S.setRustDoors?.({ garage17: true, ...Object.fromEntries((S.RUST_ROOMS ?? []).map((r: any) => ['rd_' + r.id, true])) }); S.setV163?.({ v163_grate: true }); S.setV174?.({ v174_nz_open: true, v174_crack: true }); S.setV12?.(Object.fromEntries((S.GATES12 ?? []).map((g: any) => [g.flag, true])));
}
const open = shared.WORLD.boxes; shared.WORLD.boxes = closed;
const reach = reachMap(open, seeds, zoneOf, (x, z) => !E || !inDream(x) || (x > E.x0 && x < E.x1 && z > E.z0 && z < E.z1));
if (process.env.WC_DEBUG) { const [x, z] = process.env.WC_DEBUG.split(',').map(Number); console.log('достижимо', x, z, reach.near(x, z), 'зона', zoneOf(x), 'площадь', reach.area); for (const s of seeds) if (zoneOf(s[0]) === zoneOf(x)) { const r1 = reachMap(open, [s], zoneOf); if (r1.near(x, z)) { console.log('  от', s); break; } } }
// подвижные преграды (трамваи плато) в WORLD.boxes не живут — их ставит carObstacles; в сцене они стоят там же, где tramsAt(0): часов сервера у проверки нет
const movers: Box[] = (shared.tramObstacles?.(0) ?? []).map((o: any) => { const s = Math.abs(Math.sin(o.yaw)), c = Math.abs(Math.cos(o.yaw)); return { x: o.x, z: o.z, w: 2 * (o.def.hl * s + o.def.hw * c), d: 2 * (o.def.hl * c + o.def.hw * s), h: o.y + o.def.h, kind: 'bus' }; });
const found: Finding[] = [...analyze(parts, slices, [...shared.WORLD.boxes.filter((b: Box) => !shared.isRedBarrelBox(b)), ...movers], groundAt, reach.near, zoneOf, people), ...(() => { shared.WORLD.boxes = open; try { return checkData(shared); } finally { shared.WORLD.boxes = closed; } })()];

const placeOf = (x: number, z: number) => {
  const p = shared.placeAt?.(x, z); if (p) return p.name;
  let best = '', d = Infinity; for (const q of shared.PLACES ?? []) { const k = Math.hypot(q.x - x, q.z - z); if (k < d) { d = k; best = q.name; } }
  return x > 1600 && x < 1900 ? 'убежища' : d < 120 ? `у «${best}»` : x > 2900 ? 'сон 163' : '';
};
const ORDER: [string, string][] = [
  ['насквозь', 'Видно, но проходишь насквозь: стенки сеток на высоте пояса, у которых нет коробки столкновений ближе 0.3 м'],
  ['невидимая стена', 'Невидимая стена: коробка столкновений, по краю которой ничего не нарисовано'],
  ['висит', 'Висит в воздухе: связная группа деталей, ни одна из которых не касается земли или опоры'],
  ['мерцание', 'Мерцание: две разные по цвету грани в одной плоскости (z-fighting)'],
  ['не подойти', 'Точка E, к которой негде встать'], ['замуровано', 'Точка E в кармане без выхода'],
  ['растянуто', 'Растянутая текстура: плитка pbr() на детали с UV 0..1 без пересчёта в метры'], ['в стене', 'Житель внутри стены'], ['метка в стене', 'Метка задания, у которой негде встать'], ['наложение', 'Костёр или грядка легли на стену, предмет или друг на друга'],
];
const by = new Map<string, Finding[]>(); for (const f of found) (by.get(f.check) ?? by.set(f.check, []).get(f.check)!).push(f);
const lines = [
  '# Проверка мира', '',
  `Собрано ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC за ${((Date.now() - t0) / 1000).toFixed(0)} с. Деталей сцены: ${parts.length}, срезов стен: ${slices.length}, коробок столкновений: ${shared.WORLD.boxes.length}, доступно ногами: ${(reach.area / 1e6).toFixed(2)} км².`,
  'Координаты `x z` — для консоли отладки (`?debug=1`, F8, `tp x z`). Сортировка — по величине беды.', '',
  '| Проверка | Найдено |', '|---|---|', ...ORDER.map(([k, t]) => `| ${t.split(':')[0]} | ${by.get(k)?.length ?? 0} |`), '',
];
for (const [k, title] of ORDER) {
  const list = (by.get(k) ?? []).sort((a, b) => b.score - a.score); if (!list.length) continue;
  lines.push(`## ${title}`, '', `Всего ${list.length}${list.length > TOP ? `, показаны первые ${TOP}` : ''}.`, '', '| x z | y | размер | где | что |', '|---|---|---|---|---|');
  for (const f of list.slice(0, TOP)) lines.push(`| \`${f.x.toFixed(1)} ${f.z.toFixed(1)}\` | ${f.y.toFixed(1)} | ${f.size} | ${placeOf(f.x, f.z)} | ${f.what.replace(/\|/g, '/')} |`);
  lines.push('');
}
lines.push('## Чего проверка не видит', '', '- Модели персонажей и врагов (GLB) не грузятся без браузера — их позы и оружие здесь не проверяются.',
  '- Красные бочки (RedBarrels.tsx) рисуются кадром только рядом с игроком: их коробки в «невидимой стене» не сверяются.',
  '- То, что двигается кадрами (лифты, монорельс, двери в движении), снято в начальном положении.',
  '- Сцена собрана в начальном состоянии мира: открытые позже двери и ворота считаются закрытыми.', '');
mkdirSync('reports', { recursive: true });
writeFileSync('reports/world-check.md', lines.join('\n'));
if (process.argv.includes('--json')) writeFileSync('reports/world-check.json', JSON.stringify(found, null, 1));
console.log(`reports/world-check.md: ${ORDER.map(([k]) => `${k} ${by.get(k)?.length ?? 0}`).join(', ')}`);
process.exit(0);
