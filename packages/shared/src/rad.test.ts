import test from 'node:test';
import assert from 'node:assert/strict';
import { RAD_SPOTS, radRate, radEffects, radResist, radCurePrice } from './rad.ts';
import { DEFAULT_PROFILE } from './profile.ts';

test('радиация: спад с расстоянием, ядро Буревестника, буря и укрытие', () => {
  const barrel = RAD_SPOTS.find(s => s.kind === 'barrel')!;
  const atCenter = radRate(barrel.x, barrel.z, { storm: false, sheltered: false, level: 4 });
  const atHalf = radRate(barrel.x + barrel.r / 2, barrel.z, { storm: false, sheltered: false, level: 4 });
  const outside = radRate(barrel.x + barrel.r + 0.5, barrel.z, { storm: false, sheltered: false, level: 4 });
  assert.equal(atCenter, 6);
  assert.ok(Math.abs(atHalf - 1.5) < 1e-6);   // 6 * (1 - 0.5)^2 = 1.5
  assert.equal(outside, 0);

  // ядро Буревестника складывается с общей областью (8 + 20 = 28 рад/с в центре)
  const zep = RAD_SPOTS.find(s => s.id === 'rad_zeppelin')!;
  const coreRate = radRate(zep.x, zep.z, { storm: false, sheltered: false, level: 4 });
  assert.ok(coreRate >= 27.9, `ожидали ~28, получили ${coreRate}`);

  // буря даёт 4 рад/с вне укрытия и 0 под крышей / под землёй
  assert.equal(radRate(460, 40, { storm: true, sheltered: false, level: 4 }), 4);
  assert.equal(radRate(460, 40, { storm: true, sheltered: true, level: 4 }), 0);
  assert.equal(radRate(0, 0, { storm: true, sheltered: false, level: 1 }), 0);

  // реактор Убежища 67 фонит только при перегрузке
  assert.equal(radRate(94, 16.2, { storm: false, sheltered: false, level: 3, reactor: false }), 0);
  assert.equal(radRate(94, 16.2, { storm: false, sheltered: false, level: 3, reactor: true }), 5);
});

test('радиация: защита ограничена 85%, пороги эффектов и макс. ХП не ниже 50%', () => {
  const p = { ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats, ВЫН: 5 } };
  assert.equal(radResist(p), 0.1);
  assert.equal(radResist(p, { shield: true }), 0.5);
  assert.equal(radResist(p, { shield: true, ribbon: true, armorRes: 0.5 }), 0.85);

  assert.equal(radEffects(0).maxHpMul, 1);
  assert.equal(radEffects(0).tier, 0);
  assert.equal(radEffects(150).maxHpMul, 0.95);
  assert.equal(radEffects(200).tier, 1);
  assert.equal(radEffects(200).special['ВЫН'], -1);
  assert.equal(radEffects(400).tier, 2);
  assert.equal(radEffects(400).sway, true);
  assert.equal(radEffects(600).tier, 3);
  assert.equal(radEffects(600).sprintCap, 3);
  assert.equal(radEffects(600).glow, true);
  assert.equal(radEffects(1000).maxHpMul, 0.5);
  assert.equal(radEffects(1000).tier, 4);
  assert.equal(radEffects(1500).maxHpMul, 0.5);

  // цена вывода радиации
  assert.equal(radCurePrice(0, p), 0);
  const lowCha = { ...p, stats: { ...p.stats, ХАР: 2 } };
  const highCha = { ...p, stats: { ...p.stats, ХАР: 9 } };
  assert.ok(radCurePrice(300, highCha) < radCurePrice(300, lowCha));
});
