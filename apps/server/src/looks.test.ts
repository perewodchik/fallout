// Внешность: у каждой причёски из кода есть модель. Нет файла — персонаж не рисуется совсем
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : []; });
test('у каждой причёски есть модель', () => {
  const miss: string[] = [];
  for (const f of ['packages/shared/src', 'apps/client/src', 'apps/server/src'].flatMap(d => walk(join(ROOT, d)))) for (const m of readFileSync(f, 'utf8').matchAll(/'(Hair_\w+)'/g)) if (!existsSync(join(ROOT, 'apps/client/public/assets/chars', `${m[1]}.glb`))) miss.push(`${m[1]} — ${f.slice(ROOT.length)}`);
  assert.deepEqual(miss, []);
});
