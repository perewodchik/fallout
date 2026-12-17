import { test } from 'node:test';
import assert from 'node:assert/strict';
import { klodVoiceEnabled, synthesizeKlod, synthesizeVoice, stopKlodVoice } from './KlodVoice.ts';
import { resolveVoiceProfile } from './VoiceProfile.ts';

test('resolveVoiceProfile учитывает пол, возраст, броню, роботов, плёнки и радио', () => {
  assert.equal(resolveVoiceProfile('Клод').fx, 'klod');

  const agafya = resolveVoiceProfile('Староста Агафья');
  assert.ok(['xenia', 'baya', 'kseniya'].includes(agafya.speaker), 'Агафья — женский голос');
  assert.ok(agafya.rate < 0.96, `Агафья — пожилая, ожидался rate < 0.96, получено ${agafya.rate}`);
  assert.equal(agafya.fx, 'clean');

  const osya = resolveVoiceProfile('Мальчишка Ося');
  assert.ok(osya.rate > 1.05, `Ося — мальчишка, ожидался rate > 1.05, получено ${osya.rate}`);

  const rubezh = resolveVoiceProfile('Паладин Рубеж');
  assert.equal(rubezh.fx, 'armor');

  const vacuum = resolveVoiceProfile('РУ-3 «Пылесос»');
  assert.equal(vacuum.fx, 'robot');

  const tape = resolveVoiceProfile('Нина Семёнова, учительница (2077)', 'Второй «Б», не толкайтесь!');
  assert.ok(['xenia', 'baya', 'kseniya'].includes(tape.speaker), 'Нина Семёнова — женский голос');
  assert.equal(tape.fx, 'tape');

  const damaged = resolveVoiceProfile('Академик Громов, директор Института Солнца (2077)', 'Коллеги… [треск] …сорок один день… [провал ленты]');
  assert.equal(damaged.fx, 'tape_damaged');
  assert.ok(damaged.rate < 0.96, 'Академик — в возрасте');

  const radio = resolveVoiceProfile('Радио Убежища 67');
  assert.equal(radio.fx, 'radio');

  const zhgut = resolveVoiceProfile('Жгут');
  assert.equal(zhgut.fx, 'ghoul');
});

test('KlodVoice синтезирует WAV для Клода и NPC, дедуплицирует и кэширует', async (t) => {
  if (!klodVoiceEnabled()) { t.skip('локальная модель не установлена'); return; }
  try {
    const t0 = performance.now();
    const [a, b] = await Promise.all([
      synthesizeKlod('Принял. Иду к вышке, осмотрю периметр.'),
      synthesizeKlod('Принял. Иду к вышке, осмотрю периметр.'),
    ]);
    const coldMs = performance.now() - t0;
    assert.ok(a && a.length > 44, 'ожидался непустой WAV');
    assert.equal(a.toString('ascii', 0, 4), 'RIFF');
    assert.equal(a.toString('ascii', 8, 12), 'WAVE');
    assert.equal(a, b, 'одновременные запросы от напарников должны делить один синтез');

    const t1 = performance.now();
    const c = await synthesizeVoice('Староста Агафья', 'Путники? Воду пейте, кур не трогайте!');
    const agafyaMs = performance.now() - t1;
    assert.ok(c && c.length > 44);

    const t2 = performance.now();
    const tape = await synthesizeVoice('Академик Громов, директор Института Солнца (2077)', 'Коллеги… [треск] …сорок один день до пуска… [провал ленты]');
    const tapeMs = performance.now() - t2;
    assert.ok(tape && tape.length > 44);

    const t3 = performance.now();
    const d = await synthesizeVoice('Староста Агафья', 'Путники? Воду пейте, кур не трогайте!');
    const cacheMs = performance.now() - t3;
    assert.equal(c, d, 'повторная фраза должна браться из кэша');
    assert.ok(cacheMs < 5, `кэш слишком медленный: ${cacheMs.toFixed(2)} мс`);

    console.log(`  [klodvoice.test] cold+dedup=${coldMs.toFixed(0)} мс | Агафья=${agafyaMs.toFixed(0)} мс | плёнка=${tapeMs.toFixed(0)} мс | cache=${cacheMs.toFixed(2)} мс`);
  } finally {
    stopKlodVoice();
  }
});
