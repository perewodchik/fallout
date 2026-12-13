// Клод — ИИ-напарник (клиент): разговор, снимок мира, голос, исполнение инструментов, запасной режим.
// Сервер (mockups/klod/brain.mjs) держит ключ и вызывает Claude; без ключа работает офлайн-мозг на правилах.

const PRICE = { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 }; // $ за 1 млн токенов, claude-opus-5-5
const esc = s => String(s).replace(/[<>&]/g, c => ({ '<': '‹', '>': '›', '&': '＆' }[c]));

/** Интерфейс Клода из набора элементов страницы (карточка, чат, ввод). ids: { log, state, lamp, mode, cost, interim, card } */
export function klodUI(ids) {
  const $ = k => document.getElementById(ids[k]);
  let live = null;
  return {
    state: s => { $('state').textContent = s; $('lamp').className = 'lamp ' + ({ 'слушает': 'l', 'думает': 't', 'говорит': 's' }[s] || ''); },
    mode: (on, why) => { $('mode').textContent = on ? `онлайн · ${why}` : `запасной режим · ${why}`; $('card').classList.toggle('off', !on); },
    cost: usd => { if ($('cost')) $('cost').textContent = `$${usd.toFixed(3)} за сессию`; },
    line: (who, text, cls) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = `<b>${who}:</b> ${String(text).replace(/</g, '&lt;')}`; $('log').appendChild(d); while ($('log').children.length > 7) $('log').firstChild.remove(); },
    stream: delta => { if (!live) { live = document.createElement('div'); live.className = 'k'; live.innerHTML = '<b>Клод:</b> '; $('log').appendChild(live); } live.append(delta); },
    streamEnd: () => { live = null; },
    interim: t => { if ($('interim')) $('interim').textContent = t; },
  };
}

/** Ввод: Enter — текст, удержание Y — голос. active() — активен ли экран. */
export function bindKlodInput(klod, inputEl, cardEl, active, speaker = 'Вася') {
  inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') { const t = inputEl.value; inputEl.value = ''; inputEl.blur(); klod.hear(t, speaker); } if (e.key === 'Escape') inputEl.blur(); e.stopPropagation(); });
  let ptt = false;
  addEventListener('keydown', e => { if (!active() || e.target === inputEl) return;
    if (e.key === 'Enter') { e.preventDefault(); inputEl.focus(); }
    if ((e.key === 'y' || e.key === 'н') && !ptt) { ptt = true; klod.interrupt(); klod.ui.state('слушает'); cardEl.classList.add('ptt');
      if (!klod.voice.listen(t => klod.hear(t, speaker))) klod.ui.line('Система', 'Распознавание речи недоступно в этом браузере — пишите через Enter (лучше всего Chrome или Edge).', 'sys'); } });
  addEventListener('keyup', e => { if ((e.key === 'y' || e.key === 'н') && ptt) { ptt = false; cardEl.classList.remove('ptt'); klod.voice.stopListening(); } });
}

export class Klod {
  /**
   * world: { snapshot(): string, describe(id): string, lookingAt(): string|null, nearest(kind): entity|null, capture(): base64 jpeg }
   * body:  { exec(name, input): { ok, text } } — исполнение намерений, события через onEvent
   * ui:    { state(s), line(who, text, cls), cost(usd), mode(online, reason) }
   */
  constructor({ world, body, ui, context = 'wasteland', effort = 'low' }) {
    Object.assign(this, { world, body, ui, context, effort });
    this.messages = []; this.memory = []; this.online = false; this.busy = null; this.usd = 0; this.lastEventTurn = 0;
    this.settings = { chatty: 1, limitUsd: 2, decidesDisputes: false, model: '' };   // 0 молчун · 1 обычный · 2 трещотка
    this.lastTalk = performance.now(); this.log = [];
    this.voice = new Voice(ui);
    this.ready = fetch('api/klod/status').then(r => r.json()).then(s => { this.online = !!s.online; this.settings.model = s.model || ''; this.status = s; ui.mode(this.online, s.reason || s.model); })
      .catch(() => ui.mode(false, 'нет сервера Клода — запустите node mockups/serve.mjs'));
  }

  /** Игрок сказал или написал что-то Клоду. */
  async hear(text, speaker = 'Вася') {
    if (!text.trim()) return;
    this.ui.line(speaker, text, 'p'); this.remember_(speaker, text); this.lastTalk = performance.now();
    if (/помолчи|заткнись|тише,? клод|не болтай/i.test(text)) this.settings.chatty = 0;
    if (/можешь болтать|поговори со мной|не молчи/i.test(text)) this.settings.chatty = 1;
    this.body.ack?.(speaker);                    // мгновенный кивок и «пип» — без модели
    this.voice.blip();
    await this.turn(`<speech speaker="${esc(speaker)}">${esc(text)}</speech>`);
  }

  /** Событие тела, о котором стоит сказать (не чаще раза в 15 с). */
  async event(text) {
    if (this.busy || performance.now() - this.lastEventTurn < 15000) return;
    this.lastEventTurn = performance.now();
    await this.turn(`<event>${esc(text)}</event>`, { quiet: true });
  }

  interrupt() { this.busy?.abort(); this.busy = null; this.voice.stop(); }

  async turn(userContent, { quiet = false } = {}) {
    this.interrupt();
    const ac = new AbortController(); this.busy = ac;
    await this.ready;
    if (this.online && this.usd >= this.settings.limitUsd) { this.online = false; this.ui.mode(false, `лимит $${this.settings.limitUsd} на сессию исчерпан`); this.say('Бюджет на мысли кончился — перехожу на автономный режим. Хост может поднять лимит в браслете.'); }
    if (!this.online) { this.offline(userContent); this.busy = null; return; }
    if (this.messages.length > 60) this.resetWithSummary();
    this.messages.push({ role: 'user', content: userContent });
    this.messages.push({ role: 'system', content: this.world.snapshot() });
    this.ui.state('думает');
    try {
      for (let step = 0; step < 4; step++) {
        const msg = await this.callStep(ac.signal);
        if (!msg) return;
        this.messages.push({ role: 'assistant', content: msg.content });
        if (msg.stop_reason === 'refusal') { this.say('Мои схемы такое не обрабатывают. Давай о деле.'); break; }
        const calls = msg.content.filter(b => b.type === 'tool_use');
        if (msg.stop_reason !== 'tool_use' || !calls.length) break;
        const results = calls.map(c => this.runTool(c));
        this.messages.push({ role: 'user', content: results });
        this.messages.push({ role: 'system', content: this.world.snapshot() });
      }
    } catch (e) {
      if (ac.signal.aborted) return;
      console.warn('Клод:', e); this.ui.line('Клод', 'Связь с ядром потеряна — перехожу на автономный режим.', 'sys');
      this.online = false; this.ui.mode(false, String(e.message || e));
    } finally { if (this.busy === ac) { this.busy = null; this.voice.flush(); if (!this.voice.speaking) this.ui.state('слушает'); } }
  }

  async callStep(signal) {
    const res = await fetch('api/klod', { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: this.messages, effort: this.effort, context: this.context }) });
    const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '', final = null;
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 2);
        if (!line.startsWith('data: ')) continue;
        const ev = JSON.parse(line.slice(6));
        if (ev.type === 'text') { this.voice.feed(ev.delta); this.ui.state('говорит'); this.ui.stream(ev.delta); }
        else if (ev.type === 'message') { final = ev; this.track(ev.usage); }
        else if (ev.type === 'error') throw new Error(`API ${ev.status}: ${ev.message}`);
      }
    }
    this.voice.flush(); this.ui.streamEnd();
    return final;
  }

  runTool(call) {
    let content;
    if (call.name === 'look') {
      const img = this.world.capture();
      content = [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img } }, { type: 'text', text: 'Кадр текущего вида банды.' }];
    } else if (call.name === 'remember') {
      this.memory.push(String(call.input?.note || '').slice(0, 200)); content = 'запомнил';
    } else {
      const bad = validate(call);
      const r = bad ? { ok: false, text: bad } : this.body.exec(call.name, call.input || {});
      content = r.text;
      if (!r.ok) return { type: 'tool_result', tool_use_id: call.id, is_error: true, content };
    }
    return { type: 'tool_result', tool_use_id: call.id, content };
  }

  say(text) { this.ui.line('Клод', text, 'k'); this.remember_('Клод', text); this.voice.feed(text + ' '); this.voice.flush(); this.lastTalk = performance.now(); }
  remember_(who, text) { this.log.push({ who, text }); if (this.log.length > 40) this.log.shift(); }

  /** Рефлекс без модели: мгновенная реплика (угроза, ранение). */
  reflex(text) { if (this.busy) return; this.say(text); }

  /** Вызывать каждый кадр: байки в тишине по болтливости (вне боя). */
  tick(inCombat) {
    const gap = [Infinity, 240000, 140000][this.settings.chatty];
    if (inCombat || this.busy || this.voice.speaking || performance.now() - this.lastTalk < gap) return;
    this.lastTalk = performance.now();
    if (this.online) this.turn('<event>Тишина уже несколько минут, боя нет. Скажи одну короткую фразу по обстановке: наблюдение, шутку или подсказку по квесту. Инструменты не нужны.</event>', { quiet: true });
    else this.say(BANTER[Math.floor(Math.random() * BANTER.length)]);
  }

  track(u) {
    if (!u) return;
    const usd = ((u.input_tokens || 0) * PRICE.in + (u.output_tokens || 0) * PRICE.out + (u.cache_read_input_tokens || 0) * PRICE.cacheRead + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite) / 1e6;
    this.usd += usd; this.ui.cost(this.usd);
  }

  resetWithSummary() {
    // новый разговор вместо правки истории: история только дописывается, поэтому начинаем заново со сводкой памяти
    this.messages = [{ role: 'user', content: `<event>Новая сессия разговора. Что ты помнишь о банде: ${esc(this.memory.join('; ') || 'пока ничего')}</event>` }, { role: 'assistant', content: [{ type: 'text', text: 'Понял.' }] }];
  }

  // ---------- запасной режим: правила вместо модели ----------
  offline(userContent) {
    const speech = /<speech speaker="([^"]*)">([\s\S]*)<\/speech>/.exec(userContent);
    if (!speech) return;
    const who = speech[1], t = speech[2].toLowerCase();
    if (this.world.offline) return this.world.offline(who, t, line => this.say(line));
    const look = this.world.lookingAt(), threat = this.world.nearest('threat'), box = this.world.nearest('container');
    const act = (name, input, line) => { const r = this.body.exec(name, input); this.say(r.ok ? line : `Не выходит: ${r.text}.`); };
    if (/за мной|следуй|иди за|догоняй/.test(t)) act('follow', { target: who === 'Маша' ? 'p2' : 'p1', distance: 3 }, 'Иду следом.');
    else if (/стой|жди|держи|охраняй|стоп/.test(t)) act('hold_position', {}, 'Держу позицию.');
    else if (/укро|укрыт|пряч|ложись/.test(t)) act('take_cover', { near: '' }, 'Ухожу в укрытие.');
    else if (/стреля|атаку|убей|мочи|огонь|вали/.test(t)) { const id = look?.startsWith('e:ghoul') ? look : threat?.id; id ? act('attack', { target: id, mode: 'aimed' }, 'Цель вижу. Работаю.') : this.say('Не вижу целей.'); }
    else if (/обыщ|лут|ящик|собери/.test(t)) { const id = look && !look.startsWith('e:ghoul') && !look.startsWith('p') ? look : box?.id; id ? act('loot', { target: id, filter: 'всё полезное' }, 'Сейчас посмотрю, что там.') : this.say('Тут нечего обыскивать.'); }
    else if (/подними|помоги маш|вылечи/.test(t)) act('revive', { target: 'p2' }, 'Бегу к Маше.');
    else if (/танц|станцуй/.test(t)) act('emote', { name: 'dance' }, 'Протокол «Атомный твист» запущен.');
    else if (/привет|помаши|здаров/.test(t)) act('emote', { name: 'wave' }, `Привет, ${who}.`);
    else if (/подойди|ко мне|сюда/.test(t)) act('move_to', { target: who === 'Маша' ? 'p2' : 'p1' }, 'Иду к тебе.');
    else if (/что видишь|осмотр|что там/.test(t)) this.say(this.world.brief());
    else this.say('Я в автономном режиме и понимаю простые команды: за мной, стой, в укрытие, стреляй, обыщи ящик, подойди, станцуй.');
  }
}

const BANTER = [
  'Знаете, что странно? Билборд обещает места в убежище. Я из убежища. Мест там действительно нет.',
  'Пыль сегодня с привкусом меди. Это не жалоба, просто наблюдение.',
  'Если что, бензин на заправке — по квесту. Я не тороплю. Почти.',
  'Маша, ты опять бежишь первой. Я начинаю думать, что это стратегия.',
  'Вася, твой глушитель сделан из банки Ядер-Колы. Я восхищён и встревожен.',
];

function validate(call) {
  const i = call.input;
  if (!i || typeof i !== 'object') return 'неверные аргументы';
  const need = { follow: ['target'], move_to: ['target'], attack: ['target'], loot: ['target'], revive: ['target'], give_item: ['target', 'item'], emote: ['name'], ping: ['target'], set_stance: ['stance'] }[call.name] || [];
  for (const k of need) if (i[k] === undefined || i[k] === '') return `не указан параметр ${k}`;
  return null;
}

// ---------- голос: распознавание речи и озвучка с «рацией» ----------
class Voice {
  constructor(ui) {
    this.ui = ui; this.buf = ''; this.queue = 0; this.speaking = false; this.ctx = null;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.sttSupported = !!SR;
    if (SR) { this.rec = new SR(); this.rec.lang = 'ru-RU'; this.rec.interimResults = true; this.rec.continuous = false; }
    this.ruVoice = null;
    const pick = () => { const v = speechSynthesis.getVoices(); this.ruVoice = v.find(x => /ru/i.test(x.lang) && /male|Pavel|Dmitri|Yuri/i.test(x.name)) || v.find(x => /ru/i.test(x.lang)) || null; };
    if ('speechSynthesis' in window) { pick(); speechSynthesis.onvoiceschanged = pick; }
  }
  listen(onFinal) {
    if (!this.rec) return false;
    let text = '';
    this.rec.onresult = e => { text = [...e.results].map(r => r[0].transcript).join(' '); this.ui.interim(text); };
    this.rec.onend = () => { this.ui.interim(''); if (text) onFinal(text); };
    try { this.rec.start(); } catch {}
    return true;
  }
  stopListening() { try { this.rec?.stop(); } catch {} }
  audio() { if (!this.ctx) try { this.ctx = new AudioContext(); } catch {} return this.ctx; }
  blip(freq = 1250) {
    const c = this.audio(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = freq; g.gain.setValueAtTime(0.05, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.12);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.13);
  }
  static_(on) {
    const c = this.audio(); if (!c) return;
    if (on && !this.noise) {
      const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
      const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
      const g = c.createGain(); g.gain.value = 0.012; s.connect(f).connect(g).connect(c.destination); s.start(); this.noise = s;
    } else if (!on && this.noise) { this.noise.stop(); this.noise = null; }
  }
  feed(delta) { this.buf += delta; let m; while ((m = /^([\s\S]*?[.!?…]+)(\s|$)/.exec(this.buf))) { this.speak(m[1]); this.buf = this.buf.slice(m[0].length); } }
  flush() { if (this.buf.trim()) this.speak(this.buf.trim()); this.buf = ''; }
  speak(text) {
    text = text.trim(); if (!text || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; if (this.ruVoice) u.voice = this.ruVoice; u.rate = 1.07; u.pitch = 0.72;
    u.onstart = () => { this.speaking = true; this.ui.state('говорит'); this.static_(true); };
    u.onend = u.onerror = () => { if (--this.queue <= 0) { this.queue = 0; this.speaking = false; this.static_(false); this.blip(900); this.ui.state('слушает'); } };
    this.queue++; speechSynthesis.speak(u);
  }
  stop() { this.buf = ''; this.queue = 0; this.speaking = false; try { speechSynthesis.cancel(); } catch {} this.static_(false); }
}
