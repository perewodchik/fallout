// Передача «Помнящие» с вышки «Волна» (L10): четыре голоса — четыре сцены, потом последнее слово. Прочности у вышки нет, сорвать эфир нельзя:
// помеха ставит голос на паузу на том же предложении. Сцены и тексты — packages/shared/src/legends/efir.ts, вид — apps/client/src/Efir.tsx
import {
  CARS, EFIR_ANT, EFIR_COLT, EFIR_CULT, EFIR_FROM, EFIR_NEED, EFIR_PEN, EFIR_REPLIES, EFIR_SCENES, EFIR_SEATS, EFIR_SILENCE, EFIR_VAN, EFIR_WILD, ENEMIES, ES, L10_ENDINGS, L10_TAPE_SLOTS, PS, S,
  VOLNA, efirFlag, efirStep, efirVoice, efirVoices, floorAt, levelAt, sentences, volnaCrowd, type EfirScene, type EfirView, type Interactable, type L10Ending, type L10FinaleChoice,
} from '@db/shared';
import type { Enemy, Player, Target, WorldRoom } from '../WorldRoom.ts';
import type { Legends } from './Legends.ts';
import type { Step } from './Volna.ts';

const DT = 1 / 30, NEAR = 75, LENYA = 'Кривой Лёня', TAG = 'efir_';
const secs = (s: string) => Math.min(13, 1.4 + s.length / 13);
const ZOTOV = 'Говорит Зотов. Мы почти зажгли солнце. Не хватило сорока одного дня. Если вы это слышите, значит, долина не замолчала. Включите свет, посадите семена. Достройте утро за нас.';
export interface EfirSave { slots: (string | null)[]; live?: boolean; scene?: number; speech?: string; customSpeech?: string; ending: L10Ending | null }

export class Efir {
  slots: (string | null)[] = Array(L10_TAPE_SLOTS).fill(null); live = false; scene = 0; speech = ''; ending: L10Ending | null = null;
  private on = false;                                   // сцена разыгрывается: после загрузки ждёт, пока кто-нибудь подойдёт
  private queue: [string, string][] = []; private talk = 0; private lines: string[] = []; private li = 0; private who = '';
  private t = 0; private idle = 0; private slow = 0; private last = '';
  private ant = 0; private antTo = 0; private knob = 0; private knobTo = 0;
  private van: EfirView['van'] = ''; private leg = 0; private wait = 0; private helpT = 0; private shotT = 0;
  private wild: '' | 'out' | 'done' = ''; private scared = false; private mother: '' | 'ask' | 'war' | 'ok' = '';
  private ended: L10FinaleChoice | null = null; private steps = new Map<number, Step>();
  constructor(private r: WorldRoom, private legends: Legends, private changed: () => void, private finished: (e: L10Ending) => void) {}

  private get m() { return this.r.mission!; }
  private get id(): EfirScene { return EFIR_SCENES[this.scene]; }
  private has(v: string) { return this.slots.includes(v); }
  private say(who: string, text: string) { this.queue.push([who, text]); }
  private flag(k: string, v: boolean) { const f = this.m.flags; if (!!f[k] === v) return; if (v) f[k] = true; else delete f[k]; this.m.sync(); }
  private mine(tag: string) { return this.r.enemies.filter(e => e.tag === TAG + tag && e.state !== ES.Dead); }
  private near() { return [...this.r.players.values()].filter(p => p.state === PS.Ok && levelAt(p.s.x) === 4 && Math.hypot(p.s.x - VOLNA.studio[0], p.s.z - VOLNA.studio[1]) < NEAR); }
  voices() { return efirVoices(this.legends.tapes.found, this.r.mission?.flags ?? {}); }
  ready() { return !!this.r.mission?.flags.volna_tape && this.voices().length >= EFIR_NEED; }

  // ——— сведение ———
  setSlot(slot: number, id: string | null): string {
    if (this.live || this.ending || !Number.isInteger(slot) || slot < 0 || slot >= L10_TAPE_SLOTS) return '';
    if (id && !this.voices().some(v => v.id === id)) return 'Этого голоса у вас ещё нет';
    if (id && this.slots.includes(id) && this.slots[slot] !== id) return 'Этот голос уже стоит в другом гнезде';
    this.slots[slot] = id; this.changed(); return '';
  }
  start(): string {
    if (this.live || this.ending) return '';
    if (!this.ready()) return `Для передачи нужно голосов: ${EFIR_NEED}. Сейчас ${this.voices().length}`;
    const have = this.voices().map(v => v.id), set = this.slots.filter((v): v is string => !!v && have.includes(v));
    if (new Set(set).size < EFIR_NEED) return 'Заполните все четыре гнезда';
    this.live = true; this.scene = 0; this.r.giveXp(50, 'Мы в эфире'); this.say(LENYA, 'Рубильник вверх! Говорит вся долина! Первый голос пошёл.'); this.enter(); this.r.saveAll(); return '';
  }
  /** Последнее слово выбирают уже в эфире */
  finish(p: Player, kind: L10FinaleChoice, speech: string): string {
    if (!this.live || this.id !== 'final' || this.ended || !this.m.flags.efir_final) return '';
    if (kind === 'zotov' && !this.legends.tapes.found.includes('zotov_tape')) return 'Для этого нужна плёнка Зотова. Она осталась у воронки в Изделии';
    const own = speech.trim().slice(0, 220); if (kind === 'own_word' && !own) return 'Напишите, что сказать долине';
    this.speech = own; this.ended = kind; this.flag('efir_final', false); this.t = 0;
    if (kind === 'zotov') { this.say(LENYA, 'Последним говорит Гордей Зотов. Он этого ждал двести лет.'); for (const s of sentences(ZOTOV)) this.say('Радиовышка «Волна» · Гордей Зотов', s); }
    if (kind === 'own_word') { this.say(LENYA, `${p.name} просит передать.`); for (const s of sentences(own)) this.say(LENYA, s); }
    if (kind === 'silence') this.say(LENYA, 'А теперь помолчим. За всех, кого вы сейчас слышали.');
    this.changed(); return '';
  }

  // ——— сцены ———
  private enter() {
    this.on = true; this.t = this.idle = this.li = this.leg = this.wait = this.helpT = 0; this.van = ''; this.wild = ''; this.mother = ''; this.scared = false; this.ended = null;
    for (const s of EFIR_SCENES) this.flag(efirFlag(s), s === this.id && s !== 'final'); this.flag('efir_jam', false); this.flag('efir_answer', false); this.flag('efir_anya', this.has('voice_12'));
    this.r.enemies = this.r.enemies.filter(e => e.tag !== 'efir_van' && e.tag !== 'efir_wild'); this.steps.clear();
    if (volnaCrowd(this.legends.flags).music !== 'road') this.legends.set('volna_music', 'road');   // динамики заняты передачей
    const v = efirVoice(this.slots[this.scene] ?? ''); this.who = v ? `Радиовышка «Волна» · ${v.who}` : ''; this.lines = v ? sentences(v.garbled && !this.legends.tapes.repaired.includes(v.id) ? v.garbled : v.text) : [];
    if (this.id === 'tune') {
      const easy = this.has('voice_03'); this.antTo = (this.ant + (easy ? 1 : 3)) % EFIR_ANT.steps; this.knobTo = (this.knob + (easy ? 1 : 2)) % 5;
      if (easy) this.say('Изделие · Мастер Ёлка', 'Слышу Костю! Это же наша площадь! Лёня, я вам антенну на той неделе смазал, докрутите чуть-чуть.');
      this.say(LENYA, 'Шипит! Антенну сбило, ту, что у восточной стены. Крутите ручку, пока голос не станет чистым.');
    }
    if (this.id === 'van') this.say(LENYA, 'Второй голос, поехали.');
    if (this.id === 'listen') {
      this.say(LENYA, 'Третий голос. Стойте… Не стреляйте! Посмотрите на тропу. Они идут слушать.');
      this.r.enemies = this.r.enemies.filter(e => e.tag !== 'efir_sit'); EFIR_SEATS.forEach((_, i) => { const [x, z] = EFIR_FROM[i % EFIR_FROM.length]; this.put('sit', ENEMIES.ghoul, x + i * 0.8, z - i * 0.6, true); });
    }
    if (this.id === 'mother') {
      this.say(LENYA, 'Четвёртый голос. И у нас гости от Матери Атома. Пока просто стоят.');
      this.r.enemies = this.r.enemies.filter(e => e.tag !== 'efir_cult'); this.cult();
    }
    if (this.id === 'final') { this.say(LENYA, 'Всё. Тихо. Слушайте приёмник.'); for (const [who, text] of EFIR_REPLIES) this.say(who, text); this.say(LENYA, 'Последнее слово ваше. Микрофон на пульте.'); }
    this.changed();
  }
  private put(tag: string, def: Enemy['def'], x: number, z: number, passive = false) { const e = this.r.spawnAt(def, x, z, { passive }); e.tag = TAG + tag; return e; }
  private next() { this.r.giveXp(100, `Эфир: ${this.scene + 1} из ${EFIR_NEED}`); this.scene++; this.enter(); this.r.saveAll(); }
  /** До какого предложения голос может дойти сейчас */
  private limit() {
    const n = this.lines.length;
    if (this.id === 'tune') return this.clean() >= 1 || this.li > 0 ? n : 0;
    if (this.id === 'van') return this.van === 'gone' ? n : Math.min(1, n);
    if (this.id === 'listen') return this.wild === 'done' ? n : n - 1;
    if (this.id === 'mother') return this.mother === 'ok' ? n : Math.min(1, n);
    return 0;
  }
  private soloNow() { return this.near().length <= 1 || this.t > 75; }
  private clean() {
    const a = Math.abs(this.ant - this.antTo), da = Math.min(a, EFIR_ANT.steps - a), k = Math.abs(this.knob - this.knobTo), dk = this.soloNow() ? 0 : Math.min(k, 5 - k);
    return Math.max(0, Math.round((1 - da * 0.2 - dk * 0.2) * 100) / 100);
  }

  update() {
    if (!this.live || !this.r.mission || this.m.stage !== S.hub) return;
    if ((this.slow += DT) >= 0.25) { this.slow = 0; const k = JSON.stringify(this.view()); if (k !== this.last) { this.last = k; this.changed(); } }
    if (!this.near().length) return;                       // никого рядом — передача ждёт
    if (!this.on) { this.say(LENYA, 'Вернулись? Продолжаем с того же голоса.'); this.enter(); return; }
    this.t += DT; this.talk -= DT;
    if (this.talk <= 0) {
      const q = this.queue.shift(), v = !q && this.li < this.limit() ? this.lines[this.li++] : '';
      if (q) { this.m.say(q[0], q[1]); this.talk = secs(q[1]); } else if (v) { this.m.say(this.who, v); this.talk = secs(v); }
    }
    const quiet = this.talk <= 0 && !this.queue.length, spoken = quiet && this.li >= this.lines.length;
    if (quiet && this.pause()) { if ((this.idle += DT) > 45) { this.idle = 0; this.say(LENYA, `${efirStep(this.view()).goal}.`); } } else if (!quiet) this.idle = Math.min(this.idle, 30);
    if (this.id === 'tune') { if (spoken) this.next(); }
    else if (this.id === 'van') { this.driveVan(); if (spoken && this.van === 'gone') this.next(); }
    else if (this.id === 'listen') { this.wilds(); if (spoken && this.wild === 'done') { if (!this.scared) this.r.giveXp(100, 'Публика дослушала'); this.next(); } }
    else if (this.id === 'mother') {
      if (!this.mother && quiet && this.li >= 1) { this.mother = 'ask'; this.say('Мать Атома', 'Замолчите. Она проснётся! Кто сейчас у микрофона? Ответьте мне.'); this.flag('efir_answer', true); }
      if (this.mother === 'war' && !this.mine('cult').length) { this.mother = 'ok'; this.say(LENYA, 'Отбились… Не так я хотел. Ладно. Пусть голос договорит.'); }
      if (spoken && this.mother === 'ok') this.next();
    } else if (!this.ended) { if (quiet) this.flag('efir_final', true); }
    else if (quiet && this.t > (this.ended === 'silence' ? EFIR_SILENCE + 4 : 2)) this.over();
  }
  private over() {
    const e: L10Ending = this.ended === 'zotov' ? 'remembering' : this.ended === 'own_word' ? 'own_voice' : 'silence';
    this.live = this.on = false; this.ending = e; for (const s of EFIR_SCENES) this.flag(efirFlag(s), false); this.flag('efir_anya', false);
    for (const x of this.r.enemies) if (x.tag.startsWith(TAG) && x.state !== ES.Dead) { x.tag = 'efir_off'; x.passive = true; }
    this.legends.set('volna_music', 'pen'); this.finished(e);
  }
  private pause(): EfirView['pause'] {
    if (!this.live) return ''; if (!this.on || !this.near().length) return 'wait';
    if (this.id === 'tune' && this.clean() < 1 && this.li === 0) return 'tune';
    if (this.id === 'van' && this.van === 'jam') return 'jam';
    if (this.id === 'listen' && this.wild === 'out') return 'wild';
    if (this.id === 'mother' && (this.mother === 'ask' || this.mother === 'war')) return 'mother';
    return this.id === 'final' && this.m.flags.efir_final ? 'final' : '';
  }

  /** Свита Матери Атома: приходят мирно */
  private cult() { EFIR_CULT.forEach((_, i) => { const [x, z] = EFIR_FROM[i % 2]; this.put('cult', { ...ENEMIES.raider, name: 'Свидетель Воронки' }, x + i, z + i, true); }); }

  // ——— фургон ———
  private driveVan() {
    const road = EFIR_VAN.road, e = this.mine('van')[0];
    if (!this.van) {
      if (this.li < 1 || this.talk > 0) return; this.van = 'come'; this.leg = 1;
      const v = this.put('van', ENEMIES.jamvan, road[0][0], road[0][1], true); v.yaw = -Math.PI / 2; this.say(LENYA, 'Фургон на тропе! С тарелкой! Это Свидетели, сейчас глушить будут.');
      if (this.has('live_shurup')) { v.hp *= 0.5; this.say('Гора · Крановщик Шуруп', 'Вижу его сверху. Держите свет. Тарелка у него ржавая, бейте в неё.'); }
      return;
    }
    if (this.van === 'gone') { if (e) this.backOff(e); return; }
    if (!e) {
      if (this.van === 'come') { this.van = ''; return; }
      // после вайпа отряда Mission.resetStage чистит r.enemies: возвращаем фургон на точку глушения, а не засчитываем сцену
      const [lx, lz] = road[road.length - 1], [px, pz] = road[road.length - 2];
      const v = this.put('van', ENEMIES.jamvan, lx, lz, true); v.yaw = Math.atan2(lx - px, lz - pz);
      return;
    }
    if (this.van === 'come') {
      if (!this.drive(e, road[this.leg], EFIR_VAN.speed) || ++this.leg < road.length) return;
      this.van = 'jam'; this.wait = 0; this.flag('efir_jam', true); this.say(LENYA, 'Глушат! Голос держу на паузе. Разберитесь с тарелкой.');
      if (this.has('voice_08')) { for (const [x, z] of EFIR_COLT) this.put('colt', { ...ENEMIES.guard, name: 'Стрелок Колта' }, x, z, true).ally = true; this.say('Стрелок Колта', 'Шериф услышал Семёна с моста и прислал нас. Тарелку видим, работаем.'); }
      return;
    }
    this.wait += DT;
    if (this.has('live_ulka') && !this.helpT && this.wait > 9) { this.helpT = this.wait; this.say('Водитель фургона', 'Пчёлы! Откуда пчёлы?! Кыш! Да кыш же! Всё, я поехал, глушите сами!'); }
    if (this.helpT && this.wait > this.helpT + 5) { this.gone(''); return; }
    if ((this.shotT -= DT) > 0) return; this.shotT = 1.5;
    for (const c of this.mine('colt')) { c.yaw = Math.atan2(e.x - c.x, e.z - c.z); this.r.fx.push({ k: 'eshot', eid: c.id, o: [c.x, floorAt(c.x, c.z) + 1.4, c.z], e: [e.x, floorAt(e.x, e.z) + 2.6, e.z], hit: true }); e.hp -= e.maxHp * 0.04; }
    if (e.hp <= 0) this.broken(e);
  }
  /** Доехал до точки? */
  private drive(e: Enemy, [x, z]: [number, number], v: number, back = false) {
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < v * DT) { e.x = x; e.z = z; return true; }
    const to = Math.atan2(dx, dz) + (back ? Math.PI : 0); let a = (to - e.yaw) % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2;
    e.yaw += a * Math.min(1, DT * 2.5); e.x += dx / d * v * DT; e.z += dz / d * v * DT; return false;
  }
  /** Сдаёт назад до поворота, там разворачивается и уезжает */
  private backOff(e: Enemy) { const back = this.leg >= 3; if (this.drive(e, EFIR_VAN.road[this.leg], back ? 4 : 8, back) && --this.leg < 0) { e.state = ES.Dead; e.t = 0; } }
  private gone(line: string) {
    this.leg = this.van === 'come' ? this.leg - 1 : EFIR_VAN.road.length - 2; this.van = 'gone'; this.flag('efir_jam', false);
    const e = this.mine('van')[0]; if (e) { e.leaving = true; e.hp = Math.max(1, e.hp); }
    for (const c of this.mine('colt')) { c.tag = 'efir_off'; c.ally = false; }
    if (this.m.dlg?.npc === 'efir_driver') this.m.dropDialog();
    if (line) this.say('Водитель фургона', line); this.say(LENYA, 'Чисто! Продолжаем с того же слова.');
    if (this.has('live_praskovya')) { for (const p of this.near()) this.r.give(p, { water: 2, bandage: 2 }, 'караван из Сухого Ключа'); this.say('Караванщик', 'Мы из Ключа. Прасковья велела передать воду и бинты. Сказала, у вас тут война с тарелкой.'); }
  }
  private broken(e: Enemy) { e.state = ES.Idle; e.hp = 1; e.fl = 4; this.gone('Тарелку-то за что! Всё, всё, уезжаю!'); }

  // ——— слушатели и дикие ———
  private wilds() {
    if (!this.wild && this.t > 9) {
      this.wild = 'out'; this.wait = 0; EFIR_WILD.forEach((_, i) => { const [x, z] = EFIR_FROM[i]; this.put('wild', { ...ENEMIES.ghoul, name: 'Дикий гуль' }, x, z); });
      this.say(LENYA, 'А вот эти двое не слушать пришли. Динамик на танцплощадке свободен, щёлкните, уйдут на музыку.');
    }
    if (this.wild !== 'out') return; this.wait += DT;
    if (this.has('live_shura') && !this.helpT && this.wait > 10) { this.helpT = 1; this.say('Изделие · Шура и дети', 'Раз, два, три, чур не наступать! Это мы поём для Веры! Подпевайте!'); for (const e of this.mine('wild')) { e.tag = 'efir_off'; e.passive = true; } }
    if (this.wait > 150 && volnaCrowd(this.legends.flags).music !== 'pen') { this.legends.set('volna_music', 'pen'); this.say(LENYA, 'Ладно, площадку я сам включу. Длинный провод всё-таки великая вещь.'); }
    if (!this.mine('wild').length) { this.wild = 'done'; this.say(LENYA, 'Хорошо. Теперь слушают все.'); }
  }
  private scare() { if (this.scared) return; this.scared = true; for (const e of this.mine('sit')) { e.tag = 'efir_off'; e.fl = 0; } this.say(LENYA, 'Разбежались… Жалко. Одна шевелила губами вместе с плёнкой.'); }
  private war() {
    if (this.mother === 'ok' || this.mother === 'war') return; this.mother = 'war'; this.flag('efir_answer', false); if (this.m.dlg?.npc === 'efir_mother') this.m.dropDialog();
    for (const e of this.mine('cult')) { e.passive = false; e.alert = 90; } this.changed();
  }

  // ——— связь с миром ———
  onHurt(e: Enemy) {
    if (e.tag === 'efir_sit') this.scare();
    if (e.tag === 'efir_cult' && e.passive) { if (this.live && this.id === 'mother' && this.mother !== 'ok') this.war(); else for (const o of this.mine('cult')) { o.passive = false; o.alert = 30; } }
  }
  /** Враги исчезли не победой (Mission.foesLost): дикие придут снова, Мать Атома снова ждёт ответа вместе со свитой */
  foesLost() {
    if (!this.live) return;
    if (this.wild === 'out') this.wild = '';
    if (this.id === 'mother' && this.mother !== 'ok') { this.cult(); if (this.mother === 'war') { this.mother = 'ask'; this.flag('efir_answer', true); } this.changed(); }
  }
  onKilled(e: Enemy) { this.steps.delete(e.id); if (e.tag === 'efir_van' && (this.van === 'jam' || this.van === 'come')) this.broken(e); }
  use(p: Player, it: Interactable): string {
    if (!this.live || this.id !== 'tune' || this.li > 0) return 'Уже чисто, не трогайте';
    if (it.id === 'efir_knob' && this.soloNow()) return 'Ручку держит Лёня. Антенна снаружи, у восточной стены';
    p.use = { id: it.id, t: 0, hold: it.hold, how: it.name }; return '';
  }
  complete(id: string) {
    if (!this.live || this.id !== 'tune' || this.li > 0 || this.clean() >= 1) return; const was = this.clean();
    if (id === 'efir_ant') this.ant = (this.ant + 1) % EFIR_ANT.steps; if (id === 'efir_knob') this.knob = (this.knob + 1) % 5;
    const c = this.clean(); if (c >= 1) { this.queue = []; this.say(LENYA, 'Стоп! Вот так! Чисто, как до войны.'); } else if (c < was) this.r.fx.push({ k: 'deny', id, text: 'Шипит сильнее. Крутите дальше, ручка ходит по кругу' });
    this.changed();
  }
  motherNode() { return this.legends.flags.izdelie_bomb ? 'start2' : 'start'; }
  dialogEnd(end: string) {
    if (!this.live) return;
    if (end === 'efir_van_go' && this.van === 'jam') { this.r.giveXp(60, 'Договорились с водителем'); this.gone(''); }
    if (end === 'efir_mother_war') this.war();
    if (end === 'efir_mother_ok' && this.mother === 'ask') { this.mother = 'ok'; this.flag('efir_answer', false); this.r.giveXp(150, 'Мать Атома слушает'); this.say(LENYA, 'Я… не знаю, как вы это сделали. Продолжаем.'); }
  }
  /** Ход гостя передачи; false — дерётся как обычный враг */
  step(e: Enemy, targets: Target[]): boolean {
    const kind = e.tag.slice(TAG.length), i = this.r.enemies.filter(o => o.tag === e.tag).indexOf(e);
    if (kind === 'sit' || kind === 'cult' || kind === 'colt') { if (!this.live) { e.tag = 'efir_off'; e.passive = true; return true; } }   // начали заново — гостям тут делать нечего
    if (kind === 'off') {
      const [x, z] = EFIR_FROM[e.id % EFIR_FROM.length]; e.fl = 0; e.passive = true;
      if (this.walk(e, x + 18, z + 14, 1) || !targets.some(t => Math.hypot(t.s.x - e.x, t.s.z - e.z) < 60)) { e.state = ES.Dead; e.t = 0; } return true;
    }
    if (kind === 'sit') { const [x, z] = EFIR_SEATS[i % EFIR_SEATS.length]; if (this.walk(e, x, z, 0.6)) { e.fl = 8; e.state = ES.Idle; e.yaw = Math.atan2(VOLNA.studio[0] - e.x, VOLNA.studio[1] + 4 - e.z); } return true; }
    if (kind === 'cult') { if (!e.passive) return false; const [x, z] = EFIR_CULT[i % EFIR_CULT.length]; if (this.walk(e, x, z, 0.5)) { e.state = ES.Idle; e.yaw = Math.PI; } return true; }
    if (kind === 'wild') {
      if (volnaCrowd(this.legends.flags).music === 'pen') { if (this.walk(e, EFIR_PEN[0], EFIR_PEN[1], 0.9) || Math.hypot(e.x - EFIR_PEN[0], e.z - EFIR_PEN[1]) < 7) { e.tag = 'efir_fan'; e.passive = true; e.alert = 0; e.target = ''; } return true; }
      if (e.alert > 0 || targets.some(t => Math.hypot(t.s.x - e.x, t.s.z - e.z) < 14 && Math.abs(t.s.y - floorAt(t.s.x, t.s.z)) < 1.6)) return false;
      const [x, z] = EFIR_WILD[i % EFIR_WILD.length]; if (this.walk(e, x, z, 0.7)) e.state = ES.Idle; return true;
    }
    if (kind === 'fan' && !this.live) { e.tag = 'efir_off'; return true; }
    if (kind !== 'van') e.state = ES.Idle; return true;                      // фургон едет по своей дороге (driveVan), стрелки и танцор стоят
  }
  /** Идёт к точке; true — пришёл. Совсем застрял — оказывается на месте */
  private walk(e: Enemy, x: number, z: number, k: number): boolean {
    if (Math.hypot(x - e.x, z - e.z) < 0.5) return true;
    let s = this.steps.get(e.id); if (!s) this.steps.set(e.id, s = { x: e.x, z: e.z, still: 0, side: e.id % 2 ? 1 : -1, sideT: 0 });
    if (Math.hypot(e.x - s.x, e.z - s.z) > 0.5) { s.x = e.x; s.z = e.z; s.still = 0; } else s.still += DT;
    if (s.still > 12) { e.x = x; e.z = z; e.hist = []; s.still = 0; return true; }
    this.m.towns.volna.stride(e, s, x, z, k); return false;
  }
  /** Кузов фургона для столкновений: в него упираются и люди, и машины */
  body() { const e = this.live ? this.mine('van')[0] : undefined; return e ? { id: -1, x: e.x, y: floorAt(e.x, e.z), z: e.z, yaw: e.yaw + Math.PI, def: CARS.farmer, v: this.van === 'come' ? EFIR_VAN.speed : 0 } : null; }
  /** Погиб во время передачи — встаёт в студии */
  spawn(slot: number, at: { x: number; z: number }): [number, number] | null { return this.live && Math.hypot(at.x - VOLNA.studio[0], at.z - VOLNA.studio[1]) < NEAR ? [353.6 + (slot % 4) * 0.9, 263.4] : null; }

  view(): EfirView & { ending: L10Ending | null } {
    return { openPanel: false, ready: this.ready(), have: this.voices().length, slots: [...this.slots], live: this.live, scene: this.scene, pause: this.pause(), clean: this.live && this.id === 'tune' && this.on ? this.clean() : 1,
      ant: this.ant, knob: this.knob, solo: this.soloNow(), van: this.van, fight: this.mother === 'war', customSpeech: this.speech, zotov: this.legends.tapes.found.includes('zotov_tape'), ending: this.ending };
  }
  save(): EfirSave { return { slots: [...this.slots], live: this.live, scene: this.scene, speech: this.speech, ending: this.ending }; }
  restore(s: EfirSave) {
    this.slots = Array.isArray(s.slots) && s.slots.length === L10_TAPE_SLOTS ? s.slots.map(v => (v && efirVoice(v) ? v : null)) : Array(L10_TAPE_SLOTS).fill(null);
    this.ending = s.ending && L10_ENDINGS[s.ending] ? s.ending : null; this.speech = String(s.speech ?? s.customSpeech ?? '').slice(0, 220);
    this.live = !!s.live && !this.ending; this.scene = Math.max(0, Math.min(EFIR_SCENES.length - 1, (s.scene ?? 0) | 0)); this.on = false;
  }
}
