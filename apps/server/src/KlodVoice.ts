// Единый живой синтез речи на сервере хоста для Клода и всех NPC игры.
// Silero TTS v5_ru (живые русские интонации, 5 спикеров + возраст/пол + контексты плёнки/радио/роботов/брони)
// или запасной Piper VITS. Все игроки получают одинаковый WAV по /voice/say и /voice/klod;
// одна реплика синтезируется один раз на весь отряд.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveVoiceProfile, type VoiceProfile } from './VoiceProfile.ts';

const MODEL_DIR = process.env.KLOD_TTS_DIR || fileURLToPath(new URL('../models/klod-tts', import.meta.url));
const DISK_CACHE_DIR = fileURLToPath(new URL('../saves/voice-cache', import.meta.url));
const diskCachePath = (key: string) => join(DISK_CACHE_DIR, createHash('sha1').update(key).digest('hex') + '.wav');
function readDiskCache(key: string): Buffer | null {
  try { const p = diskCachePath(key); return existsSync(p) ? readFileSync(p) : null; } catch { return null; }
}
function writeDiskCache(key: string, wav: Buffer) {
  try { mkdirSync(DISK_CACHE_DIR, { recursive: true }); writeFileSync(diskCachePath(key), wav); } catch {}
}
const XTTS_PY_CANDIDATES = [
  process.env.KLOD_XTTS_PYTHON,
  'C:\\Users\\Kirill\\Downloads\\StabilityMatrix-win-x64\\Data\\Packages\\forge-neo\\venv\\Scripts\\python.exe',
  join(MODEL_DIR, 'xtts-venv', 'Scripts', 'python.exe'),
  'C:\\Users\\Kirill\\Downloads\\StabilityMatrix-win-x64\\Data\\Packages\\Fooocus\\venv\\Scripts\\python.exe',
].filter((p): p is string => !!p);
const XTTS_PY = XTTS_PY_CANDIDATES.find(p => existsSync(p)) ?? '';
const XTTS_REFS = join(MODEL_DIR, 'xtts-refs');
const SILERO_PT = join(MODEL_DIR, 'v5_ru.pt');
const PIPER_ONNX = join(MODEL_DIR, 'ru_RU-dmitri-medium.onnx');
const CACHE_MAX = 128;
const TIMEOUT_MS = 30_000;

interface Backend {
  send(id: number, text: string, profile: VoiceProfile, stream?: boolean): void;
  canStream?: boolean;
  stop(): void;
}

let backend: Backend | null = null;
let ready = false;
let xttsFailed = false;
let sileroFailed = false;
let piperFailed = false;
let seq = 1;
const pending = new Map<number, { ok: (b: Buffer | null) => void; onChunk?: (c: Buffer) => void; chunks?: Buffer[]; timer: NodeJS.Timeout }>();
const inflight = new Map<string, Promise<Buffer | null>>();
const cache = new Map<string, Buffer>();

function pcm16ToWav(pcm: Buffer, sampleRate = 24000): Buffer {
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0);
  hdr.writeUInt32LE(36 + pcm.length, 4);
  hdr.write('WAVE', 8);
  hdr.write('fmt ', 12);
  hdr.writeUInt32LE(16, 16);
  hdr.writeUInt16LE(1, 20);
  hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(sampleRate, 24);
  hdr.writeUInt32LE(sampleRate * 2, 28);
  hdr.writeUInt16LE(2, 32);
  hdr.writeUInt16LE(16, 34);
  hdr.write('data', 36);
  hdr.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([hdr, pcm]);
}

function hasXtts() {
  // XTTS-v2 включается явно (KLOD_TTS_ENGINE=xtts): под 3D-игрой на ноутбуке RTF > 1.0, поэтому по умолчанию используется быстрый Silero v5_ru на CUDA
  return !process.env.NO_KLOD_TTS && process.env.KLOD_TTS_ENGINE === 'xtts' && !xttsFailed && !!XTTS_PY && existsSync(XTTS_REFS);
}
function hasSilero() {
  return !process.env.NO_KLOD_TTS && process.env.KLOD_TTS_ENGINE !== 'piper' && !sileroFailed && existsSync(SILERO_PT);
}
function hasPiper() {
  return !process.env.NO_KLOD_TTS && !piperFailed && existsSync(PIPER_ONNX);
}

function resolvePending(id: number, wav: Buffer | null, error?: string) {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  clearTimeout(p.timer);
  if (error) console.warn('[живая озвучка] ошибка синтеза:', error);
  p.ok(wav);
}

function failAllPending() {
  for (const [, p] of pending) { clearTimeout(p.timer); p.ok(null); }
  pending.clear();
}

function startXtts(): Backend | null {
  const script = fileURLToPath(new URL('./KlodVoiceXtts.py', import.meta.url));
  let proc: ChildProcess;
  try {
    proc = spawn(XTTS_PY, [script, XTTS_REFS], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, COQUI_TOS_AGREED: '1', PYTHONUNBUFFERED: '1' },
    });
  } catch (e) {
    xttsFailed = true;
    console.warn('[живая озвучка] не удалось запустить XTTS-v2:', e);
    return null;
  }

  let buf = '', err = '';
  const b: Backend = {
    canStream: true,
    send(id, text, profile, stream = false) {
      proc.stdin?.write(JSON.stringify({ id, text, speaker: profile.speaker, fx: profile.fx, rate: profile.rate, tone: profile.tone, style: profile.style, stream }) + '\n');
    },
    stop() { try { proc.kill(); } catch {} },
  };
  proc.stdout?.setEncoding('utf8');
  proc.stdout?.on('data', (chunk: string) => {
    if (backend !== b) return;
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line) as { ready?: boolean; device?: string; refs?: number; loadMs?: number; id?: number; b64?: string | null; chunk?: string; done?: boolean; ttfb?: number; ms?: number; ref?: string; error?: string };
        if (msg.ready) {
          ready = true;
          console.log(`  Живая озвучка: Coqui XTTS-v2 (${msg.device ?? 'gpu'}, ${msg.refs ?? 0} голосов, стриминг, старт ${msg.loadMs ?? 0} мс)`);
          continue;
        }
        if (msg.id != null) {
          const p = pending.get(msg.id);
          if (msg.chunk && p?.onChunk) {
            const raw = Buffer.from(msg.chunk, 'base64');
            p.chunks?.push(raw);
            p.onChunk(raw);
          } else if (msg.done && p) {
            const pcm = p.chunks?.length ? Buffer.concat(p.chunks) : null;
            resolvePending(msg.id, pcm ? pcm16ToWav(pcm) : null, msg.error);
          } else {
            resolvePending(msg.id, msg.b64 ? Buffer.from(msg.b64, 'base64') : null, msg.error);
          }
        }
      } catch { /* посторонняя строка в stdout */ }
    }
  });
  proc.stderr?.setEncoding('utf8');
  proc.stderr?.on('data', (s: string) => { err = (err + s).slice(-800); });
  proc.stdin?.on('error', () => {});
  proc.on('error', e => {
    if (backend !== b) return;
    xttsFailed = true;
    console.warn('[живая озвучка] XTTS-v2 недоступен:', e.message);
    backend = null; ready = false; failAllPending();
  });
  proc.on('close', code => {
    if (backend !== b) return;
    if (!ready) xttsFailed = true;
    if (code) console.warn(`[живая озвучка] XTTS-v2 закрылся (${code}) ${err.trim()}`);
    backend = null; ready = false; failAllPending();
  });
  proc.unref?.();
  return b;
}

function startSilero(): Backend | null {
  // Используем CUDA-Python (forge-neo), если доступен — Silero v5_ru на RTX 3070 Ti синтезирует фразу за 50–230 мс без запинок
  const py = process.env.KLOD_PYTHON || XTTS_PY || 'python';
  const script = fileURLToPath(new URL('./KlodVoiceSilero.py', import.meta.url));
  let proc: ChildProcess;
  try {
    proc = spawn(py, [script, SILERO_PT], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    sileroFailed = true;
    console.warn('[живая озвучка] не удалось запустить Python для Silero:', e);
    return null;
  }

  let buf = '', err = '';
  const b: Backend = {
    send(id, text, profile) {
      proc.stdin?.write(JSON.stringify({ id, text, speaker: profile.speaker, fx: profile.fx, rate: profile.rate, tone: profile.tone, style: profile.style }) + '\n');
    },
    stop() { try { proc.kill(); } catch {} },
  };
  proc.stdout?.setEncoding('utf8');
  proc.stdout?.on('data', (chunk: string) => {
    if (backend !== b) return;
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line) as { ready?: boolean; speaker?: string; device?: string; id?: number; b64?: string | null; error?: string };
        if (msg.ready) {
          ready = true;
          console.log(`  Живая озвучка: Silero v5_ru готов (${msg.device ?? 'cpu'}, Клод + все NPC, плёнки, радио, роботы)`);
          continue;
        }
        if (msg.id != null) resolvePending(msg.id, msg.b64 ? Buffer.from(msg.b64, 'base64') : null, msg.error);
      } catch { /* посторонняя строка в stdout */ }
    }
  });
  proc.stderr?.setEncoding('utf8');
  proc.stderr?.on('data', (s: string) => { err = (err + s).slice(-500); });
  proc.stdin?.on('error', () => {});
  proc.on('error', e => {
    if (backend !== b) return;
    sileroFailed = true;
    console.warn('[живая озвучка] Silero недоступен:', e.message);
    backend = null; ready = false; failAllPending();
  });
  proc.on('close', code => {
    if (backend !== b) return;
    if (!ready) sileroFailed = true;
    if (code) console.warn(`[живая озвучка] Silero закрылся (${code}) ${err.trim()}`);
    backend = null; ready = false; failAllPending();
  });
  proc.unref?.();
  return b;
}

function startPiper(): Backend | null {
  try {
    const w = new Worker(new URL('./KlodVoiceWorker.mjs', import.meta.url), { workerData: { modelDir: MODEL_DIR } });
    const b: Backend = {
      send(id, text) { w.postMessage({ id, text }); },
      stop() { void w.terminate(); },
    };
    w.on('message', (msg: { ready?: boolean; id?: number; wav?: Uint8Array | null; error?: string }) => {
      if (backend !== b) return;
      if (msg.ready) { ready = true; console.log('  Живая озвучка: Piper готов'); return; }
      if (msg.id != null) resolvePending(msg.id, msg.wav ? Buffer.from(msg.wav.buffer, msg.wav.byteOffset, msg.wav.byteLength) : null, msg.error);
    });
    w.on('error', e => {
      if (backend !== b) return;
      piperFailed = true;
      console.warn('[живая озвучка] Piper упал:', e.message);
      backend = null; ready = false; failAllPending();
    });
    w.on('exit', code => {
      if (backend !== b) return;
      if (code) console.warn(`[живая озвучка] Piper закрылся (${code})`);
      backend = null; ready = false; failAllPending();
    });
    w.unref?.();
    return b;
  } catch (e) {
    piperFailed = true;
    console.warn('[живая озвучка] не удалось запустить Piper:', e);
    return null;
  }
}

function ensureBackend(): Backend | null {
  if (backend) return backend;
  if (hasXtts()) backend = startXtts();
  if (!backend && hasSilero()) backend = startSilero();
  if (!backend && hasPiper()) backend = startPiper();
  return backend;
}

/** Предзагрузка модели при старте сервера хоста (в фоне, не задерживает запуск) */
export function initKlodVoice() {
  if (hasXtts() || hasSilero() || hasPiper()) ensureBackend();
}

export function stopKlodVoice() {
  const b = backend;
  if (!b) return;
  backend = null;
  ready = false;
  failAllPending();
  b.stop();
}

export const klodVoiceEnabled = () => hasXtts() || hasSilero() || hasPiper();
export const klodVoiceReady = () => ready;

/** Озвучить реплику любого персонажа в WAV с учётом его профиля и контекста (плёнка/радио/робот/броня/возраст/пол) */
export function synthesizeVoice(who: string, raw: string): Promise<Buffer | null> {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, 600);
  if (!text) return Promise.resolve(null);
  const profile = resolveVoiceProfile(who, text);
  const key = `${profile.speaker}|${profile.fx}|${profile.rate}|${profile.tone}|${profile.style}|${text}`;
  const hit = cache.get(key) ?? readDiskCache(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return Promise.resolve(hit); }
  const same = inflight.get(key);
  if (same) return same;
  const b = ensureBackend();
  if (!b) return Promise.resolve(null);

  const job = new Promise<Buffer | null>(ok => {
    const id = seq++;
    const timer = setTimeout(() => { pending.delete(id); ok(null); }, TIMEOUT_MS);
    timer.unref?.();
    pending.set(id, { ok, timer });
    b.send(id, text, profile);
  }).then(buf => {
    inflight.delete(key);
    if (buf) {
      cache.set(key, buf);
      writeDiskCache(key, buf);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
    }
    return buf;
  });

  inflight.set(key, job);
  return job;
}

/** Потоковый синтез речи (XTTS-v2): отдаёт PCM16 24kHz чанками (~390 мс до первого звука), либо сразу готовый WAV из кэша */
export async function streamVoice(who: string, raw: string, onChunk: (pcm: Buffer) => void): Promise<{ cached?: Buffer | null; streamed: boolean }> {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, 600);
  if (!text) return { cached: null, streamed: false };
  const profile = resolveVoiceProfile(who, text);
  const key = `${profile.speaker}|${profile.fx}|${profile.rate}|${profile.tone}|${profile.style}|${text}`;
  const hit = cache.get(key) ?? readDiskCache(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return { cached: hit, streamed: false }; }
  const b = ensureBackend();
  if (!b) return { cached: null, streamed: false };
  if (!b.canStream) {
    const wav = await synthesizeVoice(who, text);
    return { cached: wav, streamed: false };
  }

  let gotChunk = false;
  const wav = await new Promise<Buffer | null>(ok => {
    const id = seq++;
    const timer = setTimeout(() => { pending.delete(id); ok(null); }, TIMEOUT_MS);
    timer.unref?.();
    pending.set(id, {
      ok,
      chunks: [],
      onChunk: (c) => { gotChunk = true; onChunk(c); },
      timer,
    });
    b.send(id, text, profile, true);
  });
  if (wav) {
    cache.set(key, wav);
    writeDiskCache(key, wav);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  }
  return { cached: gotChunk ? undefined : wav, streamed: gotChunk };
}

/** Озвучить реплику Клода в WAV */
export const synthesizeKlod = (raw: string) => synthesizeVoice('Клод', raw);
