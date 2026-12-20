// Сто первый километр, второй заход (#110–#126): люди у Арки стоят на земле и говорят, в лавки и открытые клетушки можно войти,
// закрытые лачуги глухие, касса — стенами с кассиршей внутри, заборы не перекрывают переулки
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, DIALOGS, INTERACT, PLATEAU, PLATEAU_X0, CROWD_LOOPS, SLUM_FOLK, SLUM_FRONT, ALL_SHACKS, SLUM_INFILL, SLUM_SHACKS, SLUM_KEEP, ARCH_KASSY, shackCells, shackCellAt, shopWalk, houseDoorDx, houseRoom, shove, type Box } from '@db/shared';

const X0 = PLATEAU_X0, solid = WORLD.boxes.filter(b => b.kind !== 'bound' && b.x > 1900 && b.x < 2780);
const blocked = (x: number, z: number, pad = 0.3) => solid.find(b => (b.y ?? 0) < 1.7 && Math.abs(b.x - x) < b.w / 2 + pad && Math.abs(b.z - z) < b.d / 2 + pad);
/** Дойти по прямой, скользя вдоль стен: null — дошли */
function reach(from: [number, number], to: [number, number]): string | null {
  let [x, z] = from; for (let i = 0; i < 400 && Math.hypot(x - to[0], z - to[1]) > 0.5; i++) { const d = Math.hypot(to[0] - x, to[1] - z), k = Math.min(1, 0.25 / d), n = { x, z }; shove(n, (to[0] - x) * k, (to[1] - z) * k, WORLD.boxes, 0.35); x = n.x; z = n.z; }
  return Math.hypot(x - to[0], z - to[1]) > 0.6 ? `${(x - X0).toFixed(1)},${z.toFixed(1)}` : null;
}

test('Сто первый: кассирша, барахольщики и бедняки стоят на земле или сидят на своём ящике, не на пути толпы, у всех свой разговор', () => {
  const segDist = (x: number, z: number, a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
  assert.ok(SLUM_FOLK.length >= 8);
  for (const f of SLUM_FOLK) {
    const seat = f.sit ? solid.find(b => b.kind === 'bench' && Math.abs(b.x - f.x) < b.w / 2 && Math.abs(b.z - f.z) < b.d / 2 && b.h > f.sit! - 0.1 && b.h < f.sit! + 0.5) : undefined;
    if (f.sit) assert.ok(seat, `${f.name}: сидит, а ящика под ним нет`);
    const h = solid.find(b => b !== seat && (b.y ?? 0) < 1.7 && Math.abs(b.x - f.x) < b.w / 2 + 0.25 && Math.abs(b.z - f.z) < b.d / 2 + 0.25);
    assert.ok(!h, `${f.name} стоит в ${h?.kind} (${h && (h.x - X0).toFixed(1)}, ${h?.z.toFixed(1)})`);
    for (const l of CROWD_LOOPS) l.pts.forEach((a, i) => assert.ok(segDist(f.x - X0, f.z, a, l.pts[(i + 1) % l.pts.length]) > 1.8, `${f.name}: на пути толпы`));
    const tree = DIALOGS[f.id]; assert.ok(tree?.start, `${f.name}: нет разговора`);
    assert.ok(Object.values(tree).every(n => !n.who || n.who === f.name), `${f.name}: в разговоре чужое имя`);
  }
  // кассирша — внутри левой кассы, к окошку подойти можно
  const zi = SLUM_FOLK.find(f => f.id === 'zs_cashier')!, [kx, kz] = ARCH_KASSY[0];
  assert.ok(Math.abs(zi.x - X0 - kx) < 3.5 && Math.abs(zi.z - kz) < 2, 'кассирша в будке');
  const kassa = INTERACT.find(i => i.id === 'zp_kassa')!; assert.ok(!blocked(kassa.x, kassa.z), 'к окошку кассы не подойти');
  assert.ok(INTERACT.some(i => i.id === 'shop_fedor'), 'у барахольщика лавка');
});

test('Сто первый: в каждую лавку первого этажа входят через дверь, внутри есть где стоять; жильё глухое (#113)', () => {
  SLUM_FRONT.forEach(([x, z, w, d, , shop], i) => {
    const front = z + d / 2, door = X0 + x + houseDoorDx(i, w, x);
    if (!shopWalk(shop)) { assert.ok(blocked(X0 + x, front - 1), `жилой дом или казино ${x}: внутри пусто`); return; }   // «Подкова» — зал за дверью (halls.ts)
    assert.ok(!blocked(door, front + 1.2), `лавка ${x}: дверь загорожена снаружи`);
    const r = reach([door, front + 1.5], [door, front - Math.min(2.2, houseRoom(d) - 2.6)]);
    assert.equal(r, null, `лавка ${x}: внутрь не войти, застряли у ${r}`);
  });
});

test('Сто первый: открытые клетушки лачуг проходимы через проём, их треть; ряды-новостройки не лезут в переулки и на места', () => {
  let open = 0, all = 0;
  for (const { s, i } of ALL_SHACKS) for (const c of shackCells(s, i)) {
    all++; if (!c.open) continue; open++;
    const fs = c.north ? -1 : 1, door = X0 + c.cx + c.dx, out = c.z + fs * (c.d / 2 + 1.2), [, inz] = shackCellAt(c, c.dx, 1.4);
    if (blocked(door, out, 0.25)) continue;   // проём к стене соседа — вход с другой стороны проулка не обязателен
    const r = reach([door, out], [door, inz]); assert.equal(r, null, `клетушка ${c.cx.toFixed(0)},${c.z.toFixed(0)}: не войти, застряли у ${r}`);
  }
  assert.ok(open / all > 0.2 && open / all < 0.45, `открыта ${open} из ${all}`);
  assert.ok(SLUM_INFILL.length >= 10, 'на пустырях появились лачуги');
  for (const [x, z, w, d] of SLUM_INFILL) {
    assert.ok(!SLUM_KEEP.some(([x0, x1, z0, z1]) => x + w / 2 > x0 && x - w / 2 < x1 && z + d / 2 > z0 && z - d / 2 < z1), `новая лачуга ${x},${z} в переулке`);
    assert.ok(SLUM_SHACKS.every(([ox, oz, ow, od]) => Math.abs(ox - x) > (ow + w) / 2 + 2 || Math.abs(oz - z) > (od + d) / 2 + 2), `новая лачуга ${x},${z} вплотную к старой`);
  }
  // точки E Сто первого остаются достижимыми: к каждой можно встать
  for (const it of INTERACT.filter(i => i.x > X0 + PLATEAU.edge.x0 && i.x < X0 + PLATEAU.edge.x1 && i.z > PLATEAU.wall.z1 + 2 && i.z < PLATEAU.edge.z1)) {
    const free = [0, 0.6, 1.2].some(rad => [0, 1, 2, 3, 4, 5, 6, 7].some(a => !blocked(it.x + Math.cos(a * 0.785) * rad, it.z + Math.sin(a * 0.785) * rad, 0.3)));
    assert.ok(free, `к точке ${it.id} негде встать`);
  }
});
void (null as unknown as Box);
