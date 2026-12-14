import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOST, gostScores, gostResult, gostVerdict, SKILLS, TAGS, DEFAULT_PROFILE } from './index.ts';

test('Г.О.С.Т.: 6 вопросов по 4 ответа, все навыки встречаются, имена навыков настоящие', () => {
  assert.equal(GOST.length, 6);
  const names = new Set(SKILLS.map(s => s[0])), seen = new Set<string>();
  for (const q of GOST) { assert.equal(q.a.length, 4); for (const a of q.a) for (const n of a.skills) { assert.ok(names.has(n), n); seen.add(n); } }
  assert.equal(seen.size, names.size, 'каждый навык можно получить');
});
test('Г.О.С.Т.: рекомендация — 3 разных навыка, ведущий навык получает больше всего очков', () => {
  const ans = [1, 1, 1, 0, 0, 1];   // медицина, ремонт, наука, взрывчатка, ремонт, энергооружие
  const s = gostScores(ans); const r = gostResult(ans, DEFAULT_PROFILE);
  assert.equal(r.length, TAGS); assert.equal(new Set(r).size, TAGS);
  assert.ok(r.includes('Ремонт') && r.includes('Наука'), r.join(', '));
  assert.ok(s[r[0]] >= s[r[1]] && s[r[1]] >= s[r[2]]);
  assert.ok(gostVerdict(r[0]).length > 5);
});
test('Г.О.С.Т.: без ответов — всё равно 3 навыка (по ПРОФИЛЮ)', () => {
  assert.equal(gostResult([], DEFAULT_PROFILE).length, TAGS);
});
