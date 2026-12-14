// Экономика: покупка всегда дороже продажи, Торговля и ХАР помогают, моды меняют пистолет, разбор и рецепты ссылаются на настоящие предметы.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, SHOPS, buyPrice, sellPrice, SALVAGE, RECIPES, MODS, JOBS, EVENTS, gunWith, shotNoise, WEAPONS, ENEMIES, DEFAULT_PROFILE, type Profile } from './index.ts';

const P = (ХАР: number, tag = false): Profile => ({ ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats, ХАР }, tags: tag ? ['Торговля', 'Ремонт', 'Наука'] : DEFAULT_PROFILE.tags });

test('цены: покупка дороже продажи при любом навыке, харизма и Торговля дают скидку', () => {
  for (const id of Object.keys(ITEMS)) if (ITEMS[id].price > 0) for (const p of [P(1), P(5), P(10, true)]) assert.ok(buyPrice(id, p) >= sellPrice(id, p), id);
  assert.ok(buyPrice('stim', P(10, true)) < buyPrice('stim', P(2)));
  assert.ok(sellPrice('stim', P(10, true)) > sellPrice('stim', P(2)));
});
test('всё, что продают, разбирают и варят, — настоящие предметы', () => {
  for (const s of Object.values(SHOPS)) for (const id of Object.keys(s.stock)) assert.ok(ITEMS[id], `${s.id}: ${id}`);
  for (const [k, out] of Object.entries(SALVAGE)) { assert.ok(ITEMS[k], k); for (const id of Object.keys(out)) assert.ok(ITEMS[id], `${k} → ${id}`); }
  for (const r of [...RECIPES, ...Object.values(MODS)]) for (const id of Object.keys(r.cost)) assert.ok(ITEMS[id], `${r.id}: ${id}`);
  for (const r of RECIPES) for (const id of Object.keys(r.out)) assert.ok(ITEMS[id], r.id);
  for (const j of JOBS) for (const [kind] of j.spawn ?? []) assert.ok(ENEMIES[kind], `${j.id}: ${kind}`);
  assert.ok(Object.keys(EVENTS).length >= 8);
});
test('моды пистолета: магазин, разброс, глушитель', () => {
  assert.deepEqual(gunWith({}), WEAPONS.pistol10);
  assert.equal(gunWith({ mag: 'mag_big' }).mag, 18);
  assert.ok(gunWith({ barrel: 'barrel_long', grip: 'grip' }).spread < WEAPONS.pistol10.spread * 0.7);
  assert.ok(gunWith({ mag: 'mag_fast' }).reload < WEAPONS.pistol10.reload);
  assert.equal(shotNoise({ barrel: 'silencer' }), 6); assert.equal(shotNoise({}), 30);
});
