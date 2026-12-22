// Одно имя — одна вещь: если два модуля общего кода экспортируют одно и то же имя, index.ts молча отдаёт одно из них,
// и клиент рисует вещь не там, где её коробка (так ворота Серпантина на плато уехали на 224 м: SERP_GATE_Z был в двух местах).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const files = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') && !p.endsWith('.test.ts') && f !== 'index.ts' ? [p] : []; });
/** Уже было до этой проверки: оба FORT_PROPS не уходят в index.ts под одним именем */
const KNOWN = new Set(['FORT_PROPS']);

test('общий код: одно экспортируемое имя объявлено в одном модуле', () => {
  const seen = new Map<string, string>(), dup: string[] = [];
  for (const f of files(root)) for (const m of readFileSync(f, 'utf8').matchAll(/^export (?:const|function|let|class|enum) (\w+)/gm)) {
    const prev = seen.get(m[1]); if (prev && !KNOWN.has(m[1])) dup.push(`${m[1]}: ${prev} и ${f.slice(root.length)}`); else seen.set(m[1], f.slice(root.length));
  }
  assert.deepEqual(dup, []);
});
