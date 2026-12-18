// Звуки игры: записанные сэмплы (CC0, список — public/assets/CREDITS.md), проигрываются через WebAudio.
// Громкость и яркость падают с расстоянием, звук смещается в сторону источника; у каждого места свой отзвук.
import type { WeaponClass } from '@db/shared';

/** Имя звука → сколько записей-вариантов в public/assets/sfx (имя_1.ogg … или имя.ogg) */
const BANK = {
  shot_pistol: 2, shot_revolver: 1, shot_smg: 2, shot_rifle: 2, shot_shotgun: 2, shot_sniper: 2, shot_turret: 1, shot_robot: 1, shot_far: 3, boom: 1,
  mag: 1, shell: 2, bolt: 1, dry: 1, holster: 1, whoosh: 4, whooshBig: 2, punch: 5, baton: 3, kickHit: 2, flesh: 3, metalHit: 4, fall: 2,
  hurt: 3, down: 1, manHit: 4, manDie: 3, growl: 4, ghoulHit: 3, ghoulDie: 2, bark: 2, yelp: 2, beast: 3,
  step: 6, stepMetal: 6, stepSand: 6, jump: 2, land: 2, pickup: 3, stim: 1, tick: 2, ui: 2, open: 1, close: 1, deny: 1, key: 4, granted: 1, quest: 1, level: 1, pulse: 1, heart: 1, siren: 1,
  door: 1, clank: 1, hatch: 1, doorOpen: 1, doorSlam: 1, ladder: 3, lift: 1, grate: 1, steam: 1, spark: 2, creak: 3, drip: 2,
  car_farmer: 1, car_kometa: 1, car_sand: 1, car_hum: 1, car_gravel: 1, car_skid: 1, horn_farmer: 1, horn_kometa: 1, horn_sand: 1,
  amb_vault: 1, amb_tech: 1, amb_cave: 1, amb_waste: 1, amb_reactor: 1,
};
export type Sfx = keyof typeof BANK;
const BASE = `${import.meta.env.BASE_URL}assets/sfx/`;
const files = (n: Sfx) => BANK[n] > 1 ? Array.from({ length: BANK[n] }, (_, i) => `${n}_${i + 1}`) : [n];

let ctx: AudioContext | null = null, master: GainNode | null = null, wet: GainNode | null = null, room: ConvolverNode | null = null;
const raw = new Map<string, Promise<ArrayBuffer>>(), ready = new Map<string, AudioBuffer>(), last = new Map<string, number>();
for (const n of Object.keys(BANK) as Sfx[]) for (const f of files(n)) { const p = fetch(`${BASE}${f}.ogg`).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }); p.catch(e => console.error('звук не загрузился', f, e)); raw.set(f, p); }

function audio() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
    // громкий залп не должен «рвать» динамики — общий ограничитель
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 6; limit.attack.value = 0.002; limit.release.value = 0.18;
    master = ctx.createGain(); master.gain.value = volume(); master.connect(limit).connect(ctx.destination);
    room = ctx.createConvolver(); wet = ctx.createGain(); wet.gain.value = 0; room.connect(wet).connect(master); space('vault');
    for (const [f, p] of raw) p.then(b => ctx!.decodeAudioData(b)).then(b => ready.set(f, b)).catch(() => { /* об ошибке загрузки уже сказано */ });
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
// браузер разрешает звук только после действия игрока — будим контекст первым кликом
for (const ev of ['mousedown', 'keydown'] as const) addEventListener(ev, () => audio());

/** Отзвук места: длина хвоста (с), глухота (Гц) и доля отражённого звука */
const SPACE = { vault: [1.5, 3600, 0.3], tech: [0.7, 4200, 0.22], cave: [2.1, 2200, 0.38], waste: [0.5, 1800, 0.05] } as const;
function space(kind: keyof typeof SPACE) {
  if (!ctx || !room || !wet) return;
  const [len, cut, mix] = SPACE[kind], sr = ctx.sampleRate, b = ctx.createBuffer(2, sr * len, sr), k = Math.exp(-2 * Math.PI * cut / sr);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < d.length; i++) { y = y * k + (Math.random() * 2 - 1) * (1 - k); d[i] = y * Math.exp(-5.5 * i / d.length); } }
  room.buffer = b; wet.gain.setTargetAtTime(mix, ctx.currentTime, 0.3);
}

/** Сыграть звук. dist — метров до слушателя, pan −1…1, rate — высота. До первого действия игрока браузер звук не даёт — молчим */
export function sfx(name: Sfx, dist = 0, pan = 0, vol = 1, rate = 1) {
  if (dist > 60) return;
  const c = ctx ?? audio(); if (!c || !master || !room || c.state !== 'running') return;
  // вариант — случайный, но не тот же, что в прошлый раз: иначе серия звучит как пулемёт из одного сэмпла
  const n = BANK[name], prev = last.get(name) ?? -1; let i = Math.floor(Math.random() * n); if (n > 1 && i === prev) i = (i + 1) % n; last.set(name, i);
  const buf = ready.get(files(name)[i]); if (!buf) return;
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner();
  s.buffer = buf; s.playbackRate.value = rate * (name === 'siren' || name === 'door' ? 1 : 0.95 + Math.random() * 0.1);
  g.gain.value = vol / (1 + dist / 8); p.pan.value = Math.max(-0.85, Math.min(0.85, pan)); f.type = 'lowpass'; f.frequency.value = Math.max(900, 20000 - dist * 450);
  s.connect(f).connect(g).connect(p); p.connect(master); p.connect(room); s.start(); s.onended = () => p.disconnect();
}

/** Звон стеклянной бутылки на частоте hz: три обертона, быстрый удар и долгий хвост */
export function chime(hz: number, dist = 0, pan = 0, vol = 1) {
  if (dist > 50) return; const c = ctx ?? audio(); if (!c || !master || !room || c.state !== 'running') return; const t = c.currentTime, out = c.createGain(), p = c.createStereoPanner(); out.gain.value = vol * 0.32 / (1 + dist / 7); p.pan.value = Math.max(-0.85, Math.min(0.85, pan)); out.connect(p); p.connect(master); p.connect(room);
  for (const [k, a, len] of [[1, 1, 2.4], [2.76, 0.35, 1], [5.4, 0.14, 0.35]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05); if (k === 1) o.onended = () => p.disconnect(); }
}

/** Выстрел: вблизи — запись ствола, издалека — отдельная запись с дальней точки */
export function gunshot(cls: WeaponClass | 'turret' | 'robot', dist = 0, pan = 0) {
  const far = Math.min(1, Math.max(0, (dist - 12) / 25));
  if (far < 1) sfx(`shot_${cls}` as Sfx, dist * 0.6, pan, 0.8 * (1 - far * 0.7));
  if (far > 0) sfx('shot_far', dist * 0.35, pan, 0.8 * far);
}
/** Сухой щелчок (магазин пуст) и звуки перезарядки */
export function click(kind: 'dry' | 'mag' | 'shell' | 'bolt' = 'dry') { sfx(kind); }

/** Непрерывный звук (мотор, колёса): громкость, высота, сторона и глухота меняются на ходу */
export interface Loop { set(vol: number, rate: number, pan?: number, cut?: number): void; stop(): void }
export function loopSound(name: Sfx): Loop | null {
  const c = ctx, buf = ready.get(name); if (!c || !master || !buf || c.state !== 'running') return null;
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner();
  s.buffer = buf; s.loop = true; g.gain.value = 0; f.type = 'lowpass'; s.connect(f).connect(g).connect(p).connect(master); s.start(0, Math.random() * buf.duration);
  return {
    set(vol, rate, pan = 0, cut = 20000) { const t = c.currentTime; g.gain.setTargetAtTime(vol, t, 0.05); s.playbackRate.setTargetAtTime(rate, t, 0.04); p.pan.setTargetAtTime(pan, t, 0.05); f.frequency.setTargetAtTime(cut, t, 0.08); },
    stop() { g.gain.setTargetAtTime(0, c.currentTime, 0.08); setTimeout(() => { try { s.stop(); } catch { /* уже */ } p.disconnect(); }, 500); },
  };
}
const decoded = new Map<string, AudioBuffer>();
const klodKeys: string[] = [];
/** Речь: запись целиком, с измерителем громкости (по нему двигаются губы). radio — «через динамик» */
/** Выравнивание громкости записей: тихий микрофон и громкий звучат одинаково (по средней громкости речи, без перегруза) */
const gains = new WeakMap<AudioBuffer, number>();
function evenGain(b: AudioBuffer) {
  let k = gains.get(b); if (k !== undefined) return k; const d = b.getChannelData(0); let peak = 0, sum = 0, n = 0;
  for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 0.01) { sum += a * a; n++; } }
  k = n ? Math.min(6, 0.24 / Math.sqrt(sum / n), 1.15 / peak) : 1; gains.set(b, k); return k;
}
export async function playBuffer(key: string, data: ArrayBuffer, radio = false) {
  const c = ctx ?? audio(); if (!c || !master || !room || c.state !== 'running') return null;
  if (!decoded.has(key)) {
    decoded.set(key, await c.decodeAudioData(data.slice(0)));
    if (key.startsWith('live:') || key.startsWith('klod:')) { klodKeys.push(key); if (klodKeys.length > 64) decoded.delete(klodKeys.shift()!); }
  }
  const s = c.createBufferSource(), g = c.createGain(), an = c.createAnalyser(); s.buffer = decoded.get(key)!; an.fftSize = 512; g.gain.value = (radio ? 1.65 : 1.55) * evenGain(s.buffer);
  if (radio) { const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300; lp.type = 'lowpass'; lp.frequency.value = 3500; s.connect(hp).connect(lp).connect(g); } else s.connect(g);
  g.connect(an); g.connect(master); const w = c.createGain(); w.gain.value = 0.16; g.connect(w).connect(room);
  const buf = new Uint8Array(an.fftSize); s.start(); s.onended = () => { g.disconnect(); w.disconnect(); };
  return { sec: s.buffer.duration, stop: () => { try { s.stop(); } catch { /* уже кончилось */ } },
    level: () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m += (v - 128) ** 2; return Math.min(1, Math.sqrt(m / buf.length) / 26); } };
}

/** Потоковое воспроизведение PCM16 24kHz по мере прихода чанков (XTTS-v2: ~390 мс до первого звука) */
export function playPcmStream(
  body: ReadableStream<Uint8Array>,
  sampleRate = 24000,
  onUntil?: (untilMs: number) => void,
) {
  const c = ctx ?? audio();
  if (!c || !master || !room) { void body.cancel().catch(() => {}); return null; }
  if (c.state === 'suspended') void c.resume().catch(() => {});
  const g = c.createGain(), an = c.createAnalyser(), w = c.createGain();
  an.fftSize = 512; g.gain.value = 1.55; w.gain.value = 0.16;
  g.connect(an); g.connect(master); g.connect(w).connect(room);
  const buf = new Uint8Array(an.fftSize);
  const sources = new Set<AudioBufferSourceNode>();
  const reader = body.getReader();
  let stopped = false, started = false, nextTime = 0, carry: Uint8Array | null = null;
  const queued: AudioBuffer[] = [];
  let queuedSec = 0;
  // Копим ~1.2 с аудио в буфере перед стартом (или до конца короткой фразы), чтобы 3D-нагрузка на GPU не вызывала запинок посреди слов
  const PREBUFFER_SEC = 1.2;

  const cleanup = () => { try { g.disconnect(); w.disconnect(); } catch {} };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    void reader.cancel().catch(() => {});
    for (const s of sources) { try { s.stop(); } catch {} }
    sources.clear();
    queued.length = 0;
    cleanup();
  };

  const schedule = (ab: AudioBuffer) => {
    const src = c.createBufferSource();
    src.buffer = ab;
    src.connect(g);
    const startAt = nextTime === 0 ? c.currentTime + 0.03 : Math.max(c.currentTime + 0.01, nextTime);
    nextTime = startAt + ab.duration;
    sources.add(src);
    src.onended = () => {
      sources.delete(src);
      if (stopped && sources.size === 0) cleanup();
    };
    src.start(startAt);
    onUntil?.(performance.now() + Math.max(0.1, nextTime - c.currentTime) * 1000);
  };

  const flushQueue = () => {
    if (started || stopped) return;
    started = true;
    for (const ab of queued) schedule(ab);
    queued.length = 0;
    queuedSec = 0;
  };

  void (async () => {
    try {
      while (!stopped) {
        const { value, done } = await reader.read();
        if (done || stopped) break;
        if (!value || !value.byteLength) continue;
        let bytes = value;
        if (carry) {
          const merged = new Uint8Array(carry.byteLength + value.byteLength);
          merged.set(carry, 0); merged.set(value, carry.byteLength);
          bytes = merged; carry = null;
        }
        const evenLen = bytes.byteLength & ~1;
        if (evenLen < bytes.byteLength) carry = bytes.slice(evenLen);
        if (evenLen === 0) continue;

        const samples = evenLen >> 1;
        const ab = c.createBuffer(1, samples, sampleRate);
        const ch = ab.getChannelData(0);
        const dv = new DataView(bytes.buffer, bytes.byteOffset, evenLen);
        for (let i = 0; i < samples; i++) ch[i] = dv.getInt16(i * 2, true) / 32768;

        if (!started) {
          queued.push(ab);
          queuedSec += ab.duration;
          if (queuedSec >= PREBUFFER_SEC) flushQueue();
        } else {
          schedule(ab);
        }
      }
      if (!stopped) {
        flushQueue();
        const leftMs = Math.max(0, (nextTime - c.currentTime) * 1000);
        onUntil?.(performance.now() + leftMs);
        setTimeout(() => { if (!stopped && sources.size === 0) cleanup(); }, leftMs + 250);
      }
    } catch {
      if (!stopped) stop();
    }
  })();

  return {
    stop,
    level: () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m += (v - 128) ** 2; return Math.min(1, Math.sqrt(m / buf.length) / 26); },
  };
}
export const volume = () => Number(localStorage.getItem('db.volume') ?? 0.6);
export function setVolume(v: number) { localStorage.setItem('db.volume', String(v)); if (master) master.gain.value = v; }
/** Доступ к общему контексту и громкости для процедурных звуков (Гейгер, сирена, костёр) */
export function audioGraph() { return ctx && master ? { ctx, master } : null; }

// ——— фон места: запись гула машин в убежище, ветер на поверхности, и редкие звуки вокруг ———
let amb: { kind: string; g: GainNode; stop: () => void } | null = null;
const RARE: Record<string, Sfx[]> = { vault: ['creak', 'steam', 'creak'], tech: ['spark', 'steam', 'creak'], reactor: ['steam', 'creak'], cave: ['drip', 'drip', 'creak'], waste: ['creak'] };
/** Порыв ветра: 1 — обычный фон пустоши */
export function gustSound(k: number) { if (amb && amb.kind === 'waste' && ctx) amb.g.gain.setTargetAtTime(0.5 * k, ctx.currentTime, 0.5); }
export function ambience(kind: 'vault' | 'tech' | 'reactor' | 'cave' | 'waste' | '') {
  if (amb?.kind === kind || !ctx || !master || ctx.state !== 'running') return;
  const c = ctx, t = c.currentTime, buf = kind ? ready.get(`amb_${kind}`) : null; if (kind && !buf) return;   // ещё не загрузился — попробуем позже
  if (amb) { const a = amb; a.g.gain.setTargetAtTime(0, t, 0.6); setTimeout(a.stop, 3000); amb = null; }
  if (!kind || !buf) return;
  space(kind === 'reactor' ? 'vault' : kind);
  const g = c.createGain(), s = c.createBufferSource(); g.gain.value = 0; g.gain.setTargetAtTime(kind === 'waste' ? 0.5 : 0.28, t, 1.2); s.buffer = buf; s.loop = true; s.connect(g).connect(master); s.start();
  const timer = window.setInterval(() => { if (c.state === 'running' && Math.random() < 0.3) { const r = RARE[kind]; sfx(r[Math.floor(Math.random() * r.length)], 10 + Math.random() * 16, Math.random() * 1.6 - 0.8, 0.6); } }, 5000);
  amb = { kind, g, stop: () => { clearInterval(timer); try { s.stop(); } catch { /* уже остановлен */ } g.disconnect(); } };
}
// щелчок тумблера на любую кнопку интерфейса
addEventListener('click', e => { if ((e.target as HTMLElement)?.closest?.('button,.bgcard,.skill,.ptabs span,.plist div,.swatches i,.filebtn')) sfx('ui'); });
(window as any).__sfx = { play: sfx, names: Object.keys(BANK), ready: () => ready.size, total: raw.size, ctx: () => ctx, master: () => master };   // отладка и автотесты
