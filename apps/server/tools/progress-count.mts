// Счёт наполнения мест для docs/progress.md: сколько там людей, тем разговора, точек E и тайников.
// Запуск: npx tsx apps/server/tools/progress-count.mts — печатает числа и места, которых нет в таблице.
import { readFileSync } from 'node:fs';
import { CONTAINERS, DIALOGS, DWELLERS, INTERACT, NPCS, PLACES } from '@db/shared';
import { VAULT_CONTAINERS } from '../../../packages/shared/src/vaults/vaultsData.ts';

type At = { id: string; name?: string; npc?: string; x: number; z: number };
const uniq = (l: readonly At[]) => [...new Map(l.map(o => [o.id, o])).values()];
const people = uniq([...NPCS, ...DWELLERS] as At[]), points = uniq(INTERACT as At[]), loot = uniq([...CONTAINERS, ...VAULT_CONTAINERS] as At[]);
const talks = (p: At) => Object.keys((DIALOGS as Record<string, object>)[p.npc ?? p.id] ?? {}).length;
const strip = (x0: number, x1: number) => (o: At) => o.x >= x0 && o.x <= x1;
// места без круга на карте: мост и полосы мира по X (см. levelAt)
const EXTRA: [string, (o: At) => boolean][] = [
  ['Убежище 67', strip(-25, 190)], ['Ржавый Брод', o => o.x > 470 && o.x < 535 && o.z < -256 && o.z > -350],
  ['Убежище 156', strip(1508, 1757)], ['Убежище 189', strip(1760, 1910)], ['Убежище 163', strip(2800, 2900)], ['Сон Убежища 163', strip(3000, 3100)], ['Убежище 174', strip(3500, 3620)],
  ['«Прогресс»: улицы', strip(2400, 2790)], ['«Прогресс»: залы', strip(3190, 3450)],
];
const rows: [string, (o: At) => boolean][] = [...EXTRA, ...PLACES.map(p => [p.name, (o: At) => Math.hypot(o.x - p.x, o.z - p.z) < p.r] as [string, (o: At) => boolean])];
for (const [name, at] of rows) {
  const who = people.filter(at);
  console.log(`${name}: люди ${who.length}, реплик в разговорах ${who.reduce((t, p) => t + talks(p), 0)}, точек E ${points.filter(at).length}, тайников ${loot.filter(at).length}`);
}
const doc = readFileSync(new URL('../../../docs/progress.md', import.meta.url), 'utf8'), lost = rows.map(r => r[0]).filter(n => !doc.includes(n));
console.log(lost.length ? `\nНет в docs/progress.md: ${lost.join(', ')}` : '\nВсе места есть в docs/progress.md');
