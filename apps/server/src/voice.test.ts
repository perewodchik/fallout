// Озвучка: файл с кодом реплики находится сам, в подпапке и с припиской; у каждой реплики разговоров есть код
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DIALOGS, voiceKey } from '@db/shared';
import { codeOf, readLines, scanVoice, voiceIndex } from './Voice.ts';

test('имя файла → код реплики', () => {
  assert.equal(codeOf('shpak-003.mp3'), 'shpak-003'); assert.equal(codeOf('Shpak-003 (2).WAV'), 'shpak-003'); assert.equal(codeOf('kaznachey-emmanuil-shpak-001_дубль.ogg'), 'kaznachey-emmanuil-shpak-001');
  assert.equal(codeOf('запись.mp3'), ''); assert.equal(codeOf('shpak-003.txt'), ''); assert.equal(codeOf('shpak-0031.mp3'), '');
});
test('папка: подпапки, дубли, пустые файлы и чужие имена', () => {
  const d = mkdtempSync(join(tmpdir(), 'voice-'));
  try {
    mkdirSync(join(d, 'Шпак')); writeFileSync(join(d, 'реплики.json'), JSON.stringify({ 'shpak-001': { who: 'Ш', text: 'т', keys: ['k1', 'k1b'] }, 'shpak-002': { who: 'Ш', text: 'т2', keys: ['k2'] } }));
    writeFileSync(join(d, 'shpak-001.mp3'), 'a'); writeFileSync(join(d, 'Шпак', 'shpak-001 (2).mp3'), 'b'); utimesSync(join(d, 'shpak-001.mp3'), 1000, 1000); writeFileSync(join(d, 'shpak-002.mp3'), ''); writeFileSync(join(d, 'черновик.mp3'), 'c');
    const s = scanVoice(d); assert.match(s.files.get('shpak-001')!.file, /\(2\)/, 'играет самый новый дубль'); assert.equal(s.odd.length, 1);
    const i = voiceIndex(d); assert.deepEqual(Object.keys(i).sort(), ['k1', 'k1b'], 'пустой файл не считается'); assert.match(i.k1, /^shpak-001\?v=\d+$/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('сценарий свежий: у каждой реплики разговоров есть код (иначе выполните npm run voice)', () => {
  const have = new Set(Object.values(readLines()).flatMap(l => l.keys));
  const miss = Object.values(DIALOGS as Record<string, Record<string, { who: string; text: string }>>).flatMap(d => Object.values(d)).filter(n => /[а-яё]{2}/i.test(n.text) && n.who !== 'Клод' && !have.has(voiceKey(n.who, n.text)));
  assert.deepEqual(miss.map(m => `${m.who}: ${m.text.slice(0, 40)}`), []);
});
