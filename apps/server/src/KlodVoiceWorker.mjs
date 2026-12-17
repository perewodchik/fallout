// Воркер синтеза речи Клода (Piper VITS через sherpa-onnx-node + DSP «Fallout-синт»).
// Работает в отдельном потоке, чтобы не блокировать игровой тик 30 Гц на сервере хоста.
import { parentPort, workerData } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const sherpa = require('sherpa-onnx-node');

const modelDir = workerData.modelDir;
const tts = new sherpa.OfflineTts({
  model: {
    vits: {
      model: join(modelDir, 'ru_RU-dmitri-medium.onnx'),
      tokens: join(modelDir, 'tokens.txt'),
      dataDir: join(modelDir, 'espeak-ng-data'),
      noiseScale: 0.667,
      noiseScaleW: 0.8,
      lengthScale: 0.9,
    },
    numThreads: 1,
    debug: 0,
    provider: 'cpu',
  },
  maxNumSenetences: 1,
});

// Прогрев графа ONNX при старте, чтобы первая фраза в игре не имела холодной задержки
tts.generate({ text: 'Проверка.', sid: 0, speed: 1.0 });

/** IIR comb-фильтр (feedback delay) — металлический корпусной резонанс */
function comb(input, sr, delayMs, feedback, wet) {
  const d = Math.max(1, Math.round((delayMs / 1000) * sr));
  const buf = new Float32Array(d);
  const out = new Float32Array(input.length);
  let idx = 0;
  for (let i = 0; i < input.length; i++) {
    const y = input[i] + buf[idx] * feedback;
    buf[idx] = y;
    idx = (idx + 1) % d;
    out[i] = input[i] * (1 - wet) + y * wet;
  }
  return out;
}

/** Кольцевой модулятор (ring-mod) — синтетический призвук андроида */
function ringMod(input, sr, freqHz, wet) {
  const out = new Float32Array(input.length);
  const w = (2 * Math.PI * freqHz) / sr;
  for (let i = 0; i < input.length; i++) {
    out[i] = input[i] * (1 - wet) + input[i] * Math.sin(w * i) * wet;
  }
  return out;
}

/** Полосовой фильтр динамика (highpass + lowpass) */
function bandpass(input, sr, hpHz, lpHz) {
  const out = new Float32Array(input.length);
  const rcHp = 1 / (2 * Math.PI * hpHz), aHp = rcHp / (rcHp + 1 / sr);
  const rcLp = 1 / (2 * Math.PI * lpHz), aLp = (1 / sr) / (rcLp + 1 / sr);
  let yHp = 0, xPrev = 0, yLp = 0;
  for (let i = 0; i < input.length; i++) {
    yHp = aHp * (yHp + input[i] - xPrev);
    xPrev = input[i];
    yLp = yLp + aLp * (yHp - yLp);
    out[i] = yLp;
  }
  return out;
}

/** Мягкая сатурация + выравнивание пика */
function saturate(input, drive) {
  const out = new Float32Array(input.length);
  let peak = 0;
  for (let i = 0; i < input.length; i++) {
    const v = Math.tanh(input[i] * drive);
    out[i] = v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  const g = peak > 0 ? 0.88 / peak : 1;
  for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

/** Пресет «Fallout-синт» (metal_3_fallout): comb 4.6 мс + ring-mod 42 Гц + динамик 340–3300 Гц + сатурация */
function synthFallout(samples, sr) {
  let s = comb(samples, sr, 4.6, 0.60, 0.50);
  s = ringMod(s, sr, 42, 0.24);
  s = bandpass(s, sr, 340, 3300);
  return saturate(s, 2.0);
}

/** Упаковка Float32Array в 16-bit mono PCM WAV (играет нативно в любом браузере, включая iOS Safari) */
function encodeWav(samples, sr) {
  const ab = new ArrayBuffer(44 + samples.length * 2);
  const buf = Buffer.from(ab);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return new Uint8Array(ab);
}

parentPort.postMessage({ ready: true });

parentPort.on('message', ({ id, text }) => {
  try {
    const audio = tts.generate({ text, sid: 0, speed: 1.0 });
    if (!audio?.samples?.length) {
      parentPort.postMessage({ id, wav: null });
      return;
    }
    const fx = synthFallout(audio.samples, audio.sampleRate);
    const wav = encodeWav(fx, audio.sampleRate);
    parentPort.postMessage({ id, wav }, [wav.buffer]);
  } catch (e) {
    parentPort.postMessage({ id, wav: null, error: String(e) });
  }
});
