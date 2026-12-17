// Единый живой синтез речи на сервере хоста для Клода и всех NPC игры.
// Silero TTS v5_ru (живые русские интонации, 5 спикеров + возраст/пол + контексты плёнки/радио/роботов/брони)
// или запасной Piper VITS. Все игроки получают одинаковый WAV по /voice/say и /voice/klod;
// одна реплика синтезируется один раз на весь отряд.
import { spawn, type ChildProcess } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveVoiceProfile, type VoiceProfile } from './VoiceProfile.ts';

const MODEL_DIR = process.env.KLOD_TTS_DIR || fileURLToPath(new URL('../models/klod-tts', import.meta.url));
const SILERO_PT = join(MODEL_DIR, 'v5_ru.pt');
const PIPER_ONNX = join(MODEL_DIR, 'ru_RU-dmitri-medium.onnx');
const CACHE_MAX = 128;
const TIMEOUT_MS = 20_000;

interface Backend {
  send(id: number, text: string, profile: VoiceProfile): void;
  stop(): void;
}

let backend: Backend | null = null;
let ready = false;
let sileroFailed = false;
let piperFailed = false;
let seq = 1;
const pending = new Map<number, { ok: (b: Buffer | null) => void; timer: NodeJS.Timeout }>();
const inflight = new Map<string, Promise<Buffer | null>>();
const cache = new Map<string, Buffer>();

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

function startSilero(): Backend | null {
  const py = process.env.KLOD_PYTHON || 'python';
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
      proc.stdin?.write(JSON.stringify({ id, text, speaker: profile.speaker, fx: profile.fx, rate: profile.rate, tone: profile.tone }) + '\n');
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
        const msg = JSON.parse(line) as { ready?: boolean; speaker?: string; id?: number; b64?: string | null; error?: string };
        if (msg.ready) {
          ready = true;
          console.log('  Живая озвучка: Silero v5_ru готов (Клод + все NPC, плёнки, радио, роботы)');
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
  if (hasSilero()) backend = startSilero();
  if (!backend && hasPiper()) backend = startPiper();
  return backend;
}

/** Предзагрузка модели при старте сервера хоста (в фоне, не задерживает запуск) */
export function initKlodVoice() {
  if (hasSilero() || hasPiper()) ensureBackend();
}

export function stopKlodVoice() {
  const b = backend;
  if (!b) return;
  backend = null;
  ready = false;
  failAllPending();
  b.stop();
}

export const klodVoiceEnabled = () => hasSilero() || hasPiper();
export const klodVoiceReady = () => ready;

/** Озвучить реплику любого персонажа в WAV с учётом его профиля и контекста (плёнка/радио/робот/броня/возраст/пол) */
export function synthesizeVoice(who: string, raw: string): Promise<Buffer | null> {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, 600);
  if (!text) return Promise.resolve(null);
  const profile = resolveVoiceProfile(who, text);
  const key = `${profile.speaker}|${profile.fx}|${profile.rate}|${profile.tone}|${text}`;
  const hit = cache.get(key);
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
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
    }
    return buf;
  });

  inflight.set(key, job);
  return job;
}

/** Озвучить реплику Клода в WAV */
export const synthesizeKlod = (raw: string) => synthesizeVoice('Клод', raw);
