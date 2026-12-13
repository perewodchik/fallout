// Процедурный звук на WebAudio: эмбиенты, счётчик Гейгера, выстрелы, карты, интерфейс и радио «Волна Пустоши» (свой свинг).
// Никаких файлов — значит, никаких лицензий. Список звуков для игры — docs/sound-list.md
class Audio {
  constructor() { this.ctx = null; this.on = localStorage.getItem('db-sound') !== 'off'; this.scene = null; this.nodes = []; this.geigerRate = 0; this.nextClick = 0; }
  start() {
    if (this.ctx || !this.on) return;
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.7; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = 0.5; this.amb.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.0; this.musicBus.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.radio(); if (this.scene) this.setScene(this.scene, true);
  }
  toggle() { this.on = !this.on; localStorage.setItem('db-sound', this.on ? 'on' : 'off'); if (!this.on && this.ctx) { this.ctx.close(); this.ctx = null; } else this.start(); return this.on; }
  noise(dest, { type = 'lowpass', freq = 800, q = 0.7, gain = 0.2 } = {}) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(dest); s.start(); this.nodes.push(s); return { s, f, g };
  }
  lfo(param, rate, depth, base) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); param.value = base; o.start(); this.nodes.push(o); }
  setScene(id, force = false) {
    if (this.scene === id && !force) return; this.scene = id; if (!this.ctx) return;
    this.nodes.forEach(n => { try { n.stop(); } catch {} }); this.nodes = [];
    const c = this.ctx; this.geigerRate = 0;
    if (id === 'hud' || id === 'pip' || id === 'build') {          // пустошь: ветер с порывами + далёкий гул
      const w = this.noise(this.amb, { freq: 500, gain: 0.25 }); this.lfo(w.f.frequency, 0.07, 350, 600); this.lfo(w.g.gain, 0.11, 0.12, 0.22);
      const h = this.noise(this.amb, { type: 'bandpass', freq: 2400, q: 3, gain: 0.02 }); this.lfo(h.g.gain, 0.23, 0.015, 0.02);
      this.music(id === 'hud' ? 0.10 : id === 'pip' ? 0.16 : 0.05);
    } else if (id === 'hub') {                                     // рынок: гомон толпы + музыкальный автомат
      for (const f of [350, 600, 900]) { const v = this.noise(this.amb, { type: 'bandpass', freq: f, q: 4, gain: 0.06 }); this.lfo(v.g.gain, 0.6 + Math.random(), 0.05, 0.06); }
      this.noise(this.amb, { freq: 200, gain: 0.08 });
      this.music(0.18);
    } else {                                                        // убежище: гул вентиляции и трансформаторов
      this.noise(this.amb, { freq: 180, gain: 0.25 });
      for (const f of [50, 100, 150]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = 0.02 / (f / 50); o.connect(g).connect(this.amb); o.start(); this.nodes.push(o); }
      if (id === 'escape') {                                        // сирена тревоги
        const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
        this.lfo(o.frequency, 0.5, 220, 640); g.gain.value = 0.035; o.connect(f).connect(g).connect(this.amb); o.start(); this.nodes.push(o);
      }
      this.music(id === 'menu' ? 0.12 : 0);
    }
  }
  // ---------- эффекты ----------
  env(g, a, d, peak) { const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  burst({ freq = 1200, type = 'bandpass', q = 1, dur = 0.08, peak = 0.3, dest = this.sfx } = {}) {
    if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain();
    s.connect(f).connect(g).connect(dest); this.env(g, 0.002, dur, peak); s.start(c.currentTime, Math.random()); s.stop(c.currentTime + dur + 0.05);
  }
  thump(freq = 90, dur = 0.18, peak = 0.4) { if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(freq, c.currentTime); o.frequency.exponentialRampToValueAtTime(35, c.currentTime + dur); o.connect(g).connect(this.sfx); this.env(g, 0.003, dur, peak); o.start(); o.stop(c.currentTime + dur + 0.05); }
  shot(dist = 4) { const k = Math.max(0.15, 1 - dist / 40); this.burst({ freq: 1800, type: 'lowpass', dur: 0.12, peak: 0.5 * k }); this.thump(110, 0.16, 0.45 * k); setTimeout(() => this.burst({ freq: 700, type: 'lowpass', dur: 0.35, peak: 0.08 * k }), 60); }
  click() { this.burst({ freq: 3200, q: 4, dur: 0.025, peak: 0.12 }); }
  hover() { this.burst({ freq: 5000, q: 6, dur: 0.012, peak: 0.04 }); }
  card() { this.burst({ freq: 2600, type: 'highpass', dur: 0.06, peak: 0.15 }); }
  place() { this.thump(160, 0.12, 0.35); this.burst({ freq: 900, dur: 0.1, peak: 0.12 }); }
  /** Счётчик Гейгера: rate — щелчков в секунду (0 — молчит). */
  geiger(rate) { this.geigerRate = rate; }
  update() {
    if (!this.ctx || !this.geigerRate) return;
    const t = this.ctx.currentTime;
    if (t >= this.nextClick) { this.burst({ freq: 4200, q: 2, dur: 0.008, peak: 0.25 }); this.nextClick = t - Math.log(Math.random()) / this.geigerRate; }
  }
  // ---------- радио «Волна Пустоши»: процедурный свинг (оригинальная мелодия) ----------
  music(vol) { if (this.musicBus) this.musicBus.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.5); }
  radio() {
    const c = this.ctx, bus = c.createGain(); bus.gain.value = 0.5;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.5;     // «узкий» звук приёмника
    bus.connect(bp).connect(this.musicBus);
    const crackle = c.createBufferSource(); crackle.buffer = this.noiseBuf; crackle.loop = true; const cg = c.createGain(); cg.gain.value = 0.012; crackle.connect(cg).connect(this.musicBus); crackle.start();
    const bpm = 132, beat = 60 / bpm, swing = 0.62;
    // C6 – A7 – Dm7 – G7 (по 2 такта), бас «шагает», мелодия — из пентатоники с повторяющимся мотивом
    const prog = [[48, [60, 64, 67, 69]], [45, [61, 64, 67, 69]], [50, [62, 65, 69, 72]], [43, [59, 62, 65, 67]]];
    const motif = [0, 2, 4, 2, 7, 4, 2, 0, 4, 7, 9, 7, 4, 2, 0, -1];
    const pent = [60, 62, 64, 67, 69, 72, 74, 76];
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const note = (t, m, dur, type, vol, dest = bus) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = hz(m); o.connect(g).connect(dest); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05); };
    let bar = 0, next = c.currentTime + 0.3;
    const sched = () => {
      if (!this.ctx || this.ctx !== c) return;
      while (next < c.currentTime + 1.5) {
        const [root, chord] = prog[Math.floor(bar / 2) % 4];
        for (let b = 0; b < 4; b++) {
          const t = next + b * beat;
          note(t, root + [0, 7, 9, 7][b] - 12 + 12, beat * 0.9, 'triangle', 0.22);                            // бас
          if (b % 2 === 1) chord.forEach(m => note(t, m, beat * 0.5, 'square', 0.018));                     // «чёс» на слабые доли
          for (const half of [0, 1]) {                                                                      // мелодия свингом
            const step = (bar * 8 + b * 2 + half) % motif.length, deg = motif[step];
            if (deg < 0 || (bar % 4 === 3 && b > 1)) continue;
            const tt = t + (half ? beat * swing : 0);
            note(tt, pent[(deg + (Math.floor(bar / 2) % 4)) % pent.length] + 12, beat * 0.45, 'sine', 0.06);
          }
        }
        next += beat * 4; bar++;
      }
      setTimeout(sched, 400);
    };
    sched();
  }
}
export const audio = new Audio();
