import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS, ACH_GROUPS, ACH_BY_ID, ALL_ACH_TITLES,
  COLLECTION_SETS, COLLECTION_ITEMS, WORLD_COLLECTIBLES, ATOMCHIK_BOOKS,
  BASE_TROPHY_WALL, BASE_SHAME_BOARD,
  achRewardText, unlockedTitlesOf, emptyAchProgress, emptyWorldAch,
  sanitizeAchProgress, sanitizeWorldAch, isCollectionSetComplete,
  WORLD, INTERACT, levelAt, floorAt, inPlateau, in156, in189,
} from './index.ts';

test('заслуги: ровно 45 заслуги с уникальными номерами 1..45, id и 6 группами', () => {
  assert.equal(ACHIEVEMENTS.length, 45);
  assert.equal(ACH_GROUPS.length, 6);
  const nums = new Set(ACHIEVEMENTS.map(a => a.num));
  const ids = new Set(ACHIEVEMENTS.map(a => a.id));
  assert.equal(nums.size, 45);
  assert.equal(ids.size, 45);
  for (let i = 1; i <= 45; i++) assert.ok(nums.has(i), `нет заслуги №${i}`);
  const groupIds = new Set(ACH_GROUPS.map(g => g.id));
  for (const a of ACHIEVEMENTS) {
    assert.ok(groupIds.has(a.group), `неизвестная группа у ${a.id}`);
    assert.ok(a.name.length >= 3 && a.desc.length >= 10, `пустое описание у ${a.id}`);
    assert.ok(achRewardText(a).length > 0, `пустая награда у ${a.id}`);
  }
  // №1–10 — дуэт (бандовые)
  for (let n = 1; n <= 10; n++) {
    const a = ACHIEVEMENTS.find(x => x.num === n)!;
    assert.equal(a.group, 'duo');
    assert.equal(a.duo, true);
  }
  // №11–18 — Доска позора (скрытые, шуточные, награда только титул)
  for (let n = 11; n <= 18; n++) {
    const a = ACHIEVEMENTS.find(x => x.num === n)!;
    assert.equal(a.group, 'shame');
    assert.equal(a.shame, true);
    assert.equal(a.hidden, true);
    assert.ok(a.reward.title);
  }
  // №24 — 3 исхода совета, №36 — 6 финалов Z14
  assert.equal(ACH_BY_ID.v156_council_outcomes.variants?.length, 3);
  assert.equal(ACH_BY_ID.grand_opening.variants?.length, 6);
});

test('находки: ровно 8 новых наборов с ожидаемым числом предметов + 7 Атомчиков', () => {
  assert.equal(COLLECTION_SETS.length, 8);
  const expected: Record<string, number> = {
    postcards: 8,
    badges: 15,
    chips: 9,
    tapes_dir: 10,
    pyataki: 12,
    ark_seeds: 10,
    plates: 16,
    great_deck: 12,
  };
  for (const s of COLLECTION_SETS) {
    assert.equal(s.items.length, expected[s.id], `набор ${s.id}: ожидалось ${expected[s.id]}, получено ${s.items.length}`);
    assert.ok(s.trophy.id && s.trophy.name);
  }
  const itemIds = new Set(COLLECTION_ITEMS.map(it => it.id));
  assert.equal(itemIds.size, COLLECTION_ITEMS.length, 'дубликат id среди находок');
  assert.equal(COLLECTION_ITEMS.length, 92);
  assert.equal(WORLD_COLLECTIBLES.length, 83, '92 всего - 9 фишек казино = 83 мировых находки');
  assert.equal(ATOMCHIK_BOOKS.length, 7);
});

test('геометрия мировых находок и стендов базы: валидные уровни, опоры и не внутри стен/воды/зданий', () => {
  const insideSolidBox = (x: number, z: number, y: number) => {
    for (const b of WORLD.boxes) {
      if (b.slab) continue;
      const by0 = b.y ?? 0;
      const by1 = b.h;
      if (y + 0.02 < by0 || y >= by1 - 0.02) continue;
      if (Math.abs(x - b.x) < b.w / 2 - 0.02 && Math.abs(z - b.z) < b.d / 2 - 0.02) return b;
    }
    return null;
  };
  const hasSupportUnder = (x: number, z: number, y: number) => {
    for (const b of WORLD.boxes) {
      if (Math.abs(x - b.x) <= b.w / 2 + 0.05 && Math.abs(z - b.z) <= b.d / 2 + 0.05 && Math.abs(b.h - y) <= 0.1) return true;
    }
    return false;
  };

  for (const it of WORLD_COLLECTIBLES) {
    const near = INTERACT.find(i => i.npc && levelAt(i.x) === levelAt(it.at!.x) && Math.hypot(i.x - it.at!.x, i.z - it.at!.z) < 1.8);
    assert.equal(near?.id, undefined, `${it.id} лежит у ног ${near?.name}: E подбирает вместо разговора`);
    assert.ok(it.at, `нет координат у ${it.id}`);
    const { x, z, yOff } = it.at!;
    assert.ok(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(yOff), `NaN у ${it.id}`);
    assert.ok(yOff >= 0 && yOff <= 1.2, `подозрительная высота yOff=${yOff} у ${it.id}`);
    const lv = levelAt(x);
    if (it.setId === 'postcards' && it.id !== 'pc_ravine') {
      assert.equal(lv, 6, `${it.id} должен быть в Убежище 156 (level 6)`);
      assert.ok(in156(x), `${it.id} вне X-границ Убежища 156`);
    } else if (it.setId === 'great_deck') {
      assert.equal(lv, 7, `${it.id} должен быть в Убежище 189 (level 7)`);
      assert.ok(in189(x), `${it.id} вне X-границ Убежища 189`);
    } else if (it.setId === 'badges' || it.setId === 'tapes_dir' || it.setId === 'pyataki') {
      assert.equal(lv, 4, `${it.id} должен быть на плато (level 4)`);
      assert.ok(inPlateau(x), `${it.id} вне X-границ плато`);
    } else {
      assert.equal(lv, 4, `${it.id} должен быть на поверхности (level 4)`);
    }
    const y = floorAt(x, z) + yOff;
    assert.ok(Number.isFinite(y), `floorAt вернул NaN для ${it.id}`);
    const hit = insideSolidBox(x, z, y);
    assert.equal(hit, null, `находка ${it.id} (${x}, ${z}, y=${y.toFixed(2)}) внутри объекта: ${JSON.stringify(hit)}`);
    if (yOff > 0.25) {
      assert.ok(hasSupportUnder(x, z, y), `находка ${it.id} (${x}, ${z}, y=${y.toFixed(2)}) висит без опоры под ней`);
    }
  }

  for (const b of [BASE_TROPHY_WALL, BASE_SHAME_BOARD]) {
    assert.equal(levelAt(b.x), 4);
    const hit = insideSolidBox(b.x, b.z, floorAt(b.x, b.z) + 0.5);
    assert.equal(hit, null, `${b.name} попал внутрь объекта: ${JSON.stringify(hit)}`);
  }
});

test('санитизация сохранений и расчёт открытых титулов', () => {
  const p = sanitizeAchProgress({
    unlocked: { medic_of_year: 1000, fake_ach: 123 },
    variants: { v156_council_outcomes: ['open', 'bogus'], grand_opening: ['free'] },
    counters: { medic_of_year: 25, bad: 10 },
    title: 'Санитар',
  });
  assert.ok(p.unlocked.medic_of_year);
  assert.equal(p.unlocked.fake_ach, undefined);
  assert.deepEqual(p.variants.v156_council_outcomes, ['open']);
  assert.equal(p.title, 'Санитар');

  const w = sanitizeWorldAch({
    duoUnlocked: { homing_pigeon: 2000 },
    shameBoard: { h1: { name: 'Иван', titles: ['Косой', 'Несуществующий'], count: 2 } },
  });
  assert.equal(w.shameBoard.h1.count, 1);
  assert.deepEqual(w.shameBoard.h1.titles, ['Косой']);

  const titles = unlockedTitlesOf(p, w);
  assert.ok(titles.includes('Санитар'));
  assert.ok(titles.includes('Сквозняк'));
  assert.ok(titles.includes('Народный билет'));
  assert.ok(titles.includes('Голубятник'));
  assert.ok(ALL_ACH_TITLES.includes('Автостопщик'));
  assert.equal(isCollectionSetComplete('postcards', emptyWorldAch().collections), false);
});
