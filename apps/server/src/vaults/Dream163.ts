// Убежище 163 «Сладкий Сон» на сервере (В3): сон и явь. Точки E обоих слоёв, капсулы, 12 бед отдыхающих, костёр закрытия смены,
// поручения «Дежурного» (профессор Кречет), сбой питания, изолятор и пять концовок. Где что стоит — packages/shared/src/vaults/v163.ts.
// Инвентарь во сне не подменяется: вещи лежат при вас, но стрелять нельзя. Так их нельзя потерять, если сервер сохранился, пока вы спите.
import {
  DREAM, DWELLERS, ENEMIES, ES, GUEST163, KUBIK, PS, V163, V163_INTERACT, V163_LINKS, dreamTime, dwellerPosAt, in163, inDream, pod163, setV163, skillValue,
} from '@db/shared';
import type { Player } from '../WorldRoom.ts';
import type { V163Outcome, Vault163DreamView } from '../../../../packages/shared/src/vaults/framework.ts';
import { VAULT_163 } from '../../../../packages/shared/src/vaults/vaultsData.ts';
import type { VaultsController } from './VaultsController.ts';

type Staff = 'palych' | 'klava' | 'stepan' | 'ada';
const STAFF: Staff[] = ['palych', 'klava', 'stepan', 'ada'];
const STAFF_RU: Record<Staff, string> = { palych: 'Пал Палыч', klava: 'тётя Клава', stepan: 'Степан', ada: 'медсестра Ада' };
const FIRE = ['banner', 'bugle', 'wood', 'matches', 'song'] as const;
const FIRE_RU: Record<string, string> = { banner: 'знамя смены', bugle: 'горн', wood: 'дрова', matches: 'спички', song: 'песня Дудкина' };
/** Поручение считается сделанным — так или иначе */
const PASSED = ['done', 'cruel', 'gentle', 'saved', 'forgiven'];
const BUCKETS = 8, FIRE_SEC = 90, GUESTS_NEED = 8;
/** Чем помочь отдыхающему: подсказка в «Путёвку» */
const GUEST_TODO: Record<number, string> = {
  1: 'Лидия: проснуться и осмотреть капсулу №41', 2: 'Мишка: зайти в воду рядом с ним, у пирса', 3: 'Вера и Надя: заколка в гнезде на вышке спасателя', 4: 'Дед Ефрем: проснуться и прочитать табличку капсулы №27',
  5: 'Тося: передать записку Дудкину в клубе', 6: 'Генка: найти кружку под койкой в корпусе 3', 7: 'Инна Павловна: журнал заезда со стойки в приёмной убежища', 8: 'Арсений: проявить плёнку на столе в углу клуба',
  9: 'Рома: найти Кубика у края леса за клубом и довести до мальчика', 10: 'Галина: красная, синяя и жёлтая ягоды с кустов, у которых есть тень', 11: 'Савва Петрович: листок нот под баяном Дудкина', 12: 'Лена: письмо доктора Сыча из Убежища 174',
};

export class Dream163 {
  /** Спящие: id игрока → номер капсулы */
  private dreamers = new Map<string, number>();
  private names = new Map<string, string>();
  duty: Staff = 'stepan';
  private dutyT = 75;
  /** Отказали «Дежурному»: до смены повязки он дуется */
  private sulk = false;
  helped = new Set<number>();
  fire = new Set<string>();
  away = new Set<Staff>();
  private buckets = 0;
  private burnT = 0;
  private mic: { who: string; text: string; at: number }[] = [];
  private paper: { who: string; text: string; at: number }[] = [];
  private heartAsked = new Set<string>();
  private heartVotes = new Set<string>();
  private p5Votes = new Set<string>();
  private mirrorT = 0;
  private day = -1;

  constructor(private v: VaultsController) {}
  private get room() { return this.v.room; }
  private get f(): Record<string, unknown> { return this.v.flags as Record<string, unknown>; }
  private set(k: string, val: unknown) { (this.v.setFlag as (k: string, v: unknown) => void).call(this.v, k, val); }
  private tell(_p: Player, who: string, text: string) { this.v.say(who, text); }
  private players() { return [...this.room.players.values()]; }
  private anyHas(item: string) { return this.players().some(p => (p.inv[item] ?? 0) > 0); }
  private get outcome(): V163Outcome { return (this.f.v163_outcome as V163Outcome) ?? 'none'; }
  private get krechet() { return this.f.v163_professor === 'active'; }
  private get glitch() { return !!this.f.v163_glitch; }
  private passed(n: number) { return PASSED.includes(String(this.f[`v163_p${n}`] ?? '')); }
  asleep(id: string) { return this.dreamers.has(id); }

  /** Задание: взять и передвинуть шаг (назад не двигаем) */
  private quest(id: string, stage: number) {
    const q = this.v.quests[id]; if (q?.status === 'done') return;
    this.v.quests[id] = { id, vault: '163', stage: Math.max(stage, q?.stage ?? 0), status: 'active' };
  }
  private done() { this.mirror(); this.v.sync(); this.room.saveAll(); }

  // ——— капсулы ———
  private enter(p: Player, n: number) {
    const id = `vault_163_pod${n}`;
    if (this.outcome === 'collapsed') return this.v.deny(p, id, 'Сердце сна разбито. Капсулы пусты.');
    if (this.glitch) return this.v.deny(p, id, 'Питания нет: сначала почините три узла в генераторной, она с южной стороны зала.');
    const by = [...this.dreamers].find(([, c]) => c === n);
    if (by && by[0] !== p.id) return this.v.deny(p, id, `Капсула занята: спит ${this.names.get(by[0]) ?? 'напарник'}.`);
    this.dreamers.set(p.id, n); this.names.set(p.id, p.name); p.holstered = true; this.f.v163_dreamed = true;
    this.room.mission?.teleport(p, DREAM.wake[V163.free.indexOf(n)] ?? DREAM.wake[0]);
    this.quest('q163_arrival', 2);
    this.tell(p, 'Лагерь «Утро»', this.f.v163_empty ? 'Лагерь пуст. Смена закрыта, только солнце стоит на том же месте.' : 'Десять… девять… восемь… Горн! Вы просыпаетесь в корпусе 2. Сегодня 15 июня.');
    this.done();
  }
  /** Уложить в свободную капсулу без проверок (админка). Возвращает причину отказа или '' */
  sleep(p: Player): string {
    const taken = [...this.dreamers.values()], n = this.dreamers.get(p.id) ?? V163.free.find(c => !taken.includes(c)); if (n === undefined) return 'Все капсулы заняты';
    this.dreamers.set(p.id, n); this.names.set(p.id, p.name); p.holstered = true; this.f.v163_dreamed = true; this.room.mission?.teleport(p, DREAM.wake[V163.free.indexOf(n)] ?? DREAM.wake[0]); this.v.sync(); return '';
  }
  /** Проснуться: назад к своей капсуле */
  wake(p: Player, why: 'edge' | 'bed' | 'glitch' | 'end') {
    const n = this.dreamers.get(p.id); if (n === undefined) return;
    if (this.glitch && why !== 'glitch' && why !== 'end') { this.back(p); return this.v.deny(p, 'vault_163_d_bed', 'Сбой питания: сон не выпускает. Проснувшиеся должны починить три узла в генераторной.'); }
    this.dreamers.delete(p.id);
    const c = pod163(n); this.room.mission?.teleport(p, [c.x, c.z - 1.9]);
    const badges = this.helped.size; if (badges) { p.inv.v163_shift_badge = badges; this.room.sendInv(p); }
    this.v.note(p, { edge: 'Вы вышли за край сна и проснулись.', bed: 'Вы закрыли глаза в лагере и открыли в капсуле.', glitch: 'Сбой питания: капсула открылась сама!', end: 'Капсула открылась. Вы снова в убежище.' }[why]);
    this.v.panels.delete(p.id); this.v.sync();
  }
  /** Сон не выпускает: отойти от ряби */
  private back(p: Player) { const s = p.s, e = DREAM.edge; if (s.x < e.x0 || s.x > e.x1 || s.z < e.z0 || s.z > e.z1) this.room.mission?.teleport(p, [Math.max(e.x0 + 2, Math.min(e.x1 - 2, s.x)), Math.max(e.z0 + 2, Math.min(e.z1 - 2, s.z))]); }

  // ——— точки E ———
  interact(p: Player, id: string): boolean {
    if (!id.startsWith('vault_163_')) return false;
    const link = V163_LINKS[id], k = id.slice(10), f = this.f, m = this.room.mission;
    if (link?.container) { this.v.tryLootContainer(p, link.container); return true; }
    if (link?.terminal) { this.v.openPanel(p, 'terminal', '163', link.terminal); return true; }
    if (link?.safe) { this.v.openPanel(p, 'safe', '163', link.safe); return true; }
    const num = Number(/\d+$/.exec(k)?.[0] ?? -1);
    if (k.startsWith('pod')) { this.enter(p, num); return true; }
    if (k.startsWith('node')) { this.fixNode(num); return true; }
    if (k.startsWith('d_tree')) { this.set(`v163_tree${num}`, true); const n = [0, 1, 2, 3, 4].filter(i => f[`v163_tree${i}`]).length; this.v.note(p, `Настоящие дрова: ${n} из 5.`); if (n >= 5) this.gotFire('wood'); this.done(); return true; }
    if (k.startsWith('d_fake')) { this.v.deny(p, id, 'Топор прошёл насквозь. У этого дерева нет тени, оно не настоящее.'); return true; }
    if (k.startsWith('d_leaf')) { this.leaf(p, num); return true; }
    if (k.startsWith('d_berry')) { this.set(`v163_berry${num}`, true); const n = [0, 1, 2].filter(i => f[`v163_berry${i}`]).length; this.v.note(p, n < 3 ? `Ягоды для красок: ${n} из 3.` : 'Все три цвета есть. Несите Галине в клуб.'); if (n === 3) this.set('v163_found_10', true); this.done(); return true; }
    switch (k) {
      case 'dome':
        m?.teleport(p, V163.inside); this.quest('q163_arrival', 1);
        this.tell(p, 'Убежище 163', 'Лестница из подвала клуба. Снизу тянет теплом и играет тихая музыка.'); this.done(); return true;
      case 'exit': m?.teleport(p, V163.surfaceOut); return true;
      case 'cap12': this.tell(p, 'Капсула №12', 'Клавдия Репина, повар. Спит и улыбается. Пульс ровный. Рядом с капсулой стоят стоптанные тапочки.'); this.v.sync(p.id); return true;
      case 'cap27': this.set('v163_found_4', true); this.tell(p, 'Капсула №27', 'На табличке: «Ефрем Смородин. Главный инженер лагеря «Утро». Проектировал капсулы. Ложится добровольно, первым».'); this.done(); return true;
      case 'cap41': this.set('v163_found_1', true); this.tell(p, 'Капсула №41', 'Капсула тёмная. Николай Нестеров. В шкафчике записка: «Лида, если проснёшься первой, не жди меня на берегу. Иди вперёд, я догоню».'); this.done(); return true;
      case 'cap12_off': return this.p5(p);
      case 'mic': this.v.openPanel(p, 'dream163', '163'); return true;
      case 'grate':
        if (!(p.inv.key_163_grate > 0) && skillValue(p.profile, 'Взлом') < 80) { this.v.deny(p, id, 'Заперто. Ключ лежит в сейфе пультовой, код связан с датой, которая во сне не меняется. Или Взлом 80.'); return true; }
        this.set('v163_grate', true); this.v.say('Убежище 163', 'Решётка отъехала. В капсуле спит худой человек в белом халате. На рукаве красная повязка.'); this.done(); return true;
      case 'krechet': this.end_(p, 'executed'); return true;
      case 'heart': return this.heart(p, id);
      // сон
      case 'd_bed': this.wake(p, 'bed'); return true;
      case 'd_hook': this.set('v163_p1_on', false); this.set('v163_p1', 'done'); this.calm(); this.v.say('«Дежурный»', 'Вот умницы. Теперь подъём проспят все. Правда, смешно?'); this.gotFire('bugle'); this.quest('q163_duty', 2); this.done(); return true;
      case 'd_pot': this.set('v163_p2_on', false); this.set('v163_p2', 'done'); this.calm(); this.v.say('Тётя Клава', 'Кто посолил компот?! Полный котёл! За что?..'); this.quest('q163_duty', 3); this.done(); return true;
      case 'd_flowers': this.set('v163_has_flowers', true); this.v.note(p, 'Ромашки и колокольчики. Отнесите тёте Клаве и извинитесь.'); this.done(); return true;
      case 'd_boat': this.set('v163_lida_water', false); this.set('v163_p3', 'saved'); this.v.say('Лидия Нестерова', 'Холодно… Вы меня вытащили. Не слушайте его больше.'); this.help(1); if (!f.v163_glitch_done) this.breakPower(); this.done(); return true;
      case 'd_bolt': this.bolt(p); return true;
      case 'd_bucket':
        this.buckets++; this.v.note(p, `Вёдра: ${this.buckets} из ${BUCKETS}.`);
        if (this.buckets >= BUCKETS) { this.set('v163_iso_fire', false); this.set('v163_iso_shut', false); this.set('v163_p4_ada', false); this.set('v163_p4', 'saved'); this.bump(1); this.v.say('Медсестра Ада', 'Вы меня вытащили. Вы могли просто смотреть. Спасибо.'); this.quest('q163_duty', 5); }
        this.done(); return true;
      case 'd_swim': this.v.say('Мишка Гладков', 'Я плыву! Плыву-у! До буйка! Сам!'); this.help(2); this.done(); return true;
      case 'd_tower': this.set('v163_found_3', true); this.v.note(p, 'В гнезде лежит заколка и чей-то свисток. Отнесите заколку Вере.'); this.done(); return true;
      case 'd_mug': this.set('v163_found_6', true); this.v.note(p, 'Под койкой семь кружек из-под компота. На одной выцарапано «Генка».'); this.done(); return true;
      case 'd_lab': this.set('v163_found_8', true); this.v.note(p, 'На снимке не лагерь, а ряды стеклянных капсул. В каждой человек. Покажите Арсению.'); this.done(); return true;
      case 'd_dog': {
        const n = [1, 2, 3].filter(i => f[`v163_dog${i}`]).length;
        if (n + 1 >= KUBIK.length) { this.set('v163_found_9', true); this.v.note(p, 'Кубик узнал голос Ромы. Поговорите с мальчиком.'); }
        else { this.set(`v163_dog${n + 1}`, true); this.v.note(p, ['Пёс мигнул и отбежал к клубу. Идите за ним.', 'Кубик оглядывается и бежит к линейке.', 'Он уже почти рядом с Ромой, у корпуса 1.'][n]); }
        this.done(); return true;
      }
      case 'd_fire': this.campfire(p, id); return true;
      case 'd_paper': this.v.openPanel(p, 'dream163', '163'); return true;
      case 'd_calendar': this.tell(p, 'Календарь', '15 июня. Вы отрываете листок, а под ним снова 15 июня. Пятнадцать, шесть. Ноль шесть, пятнадцать.'); this.v.sync(p.id); return true;
    }
    return false;
  }

  private leaf(p: Player, i: number) {
    this.set(`v163_leaf${i}`, true); const n = [0, 1, 2, 3, 4].filter(j => this.f[`v163_leaf${j}`]).length;
    if (i === 0) this.set('v163_found_11', true);
    if (n === 4) this.set('v163_leaf_last', true);
    this.v.note(p, i === 0 ? `Листки песни: ${n} из 5. На обороте запись партии: «Конь f6, потом ладья. Палыч сдался».` : n === 4 ? 'Листки песни: 4 из 5. На последнем нарисовано дупло у столовой.' : `Листки песни: ${n} из 5.`);
    if (n === 5) this.gotFire('song');
    this.done();
  }
  /** Шкатулку открыли кодом или взломом */
  banner() { this.gotFire('banner'); }
  private gotFire(id: typeof FIRE[number]) {
    if (this.fire.has(id)) return;
    this.fire.add(id); this.set(`v163_fire_${id}`, true);
    this.v.say('Лагерь «Утро»', `Для прощального костра есть ${FIRE_RU[id]}. Собрано ${this.fire.size} из 5.`);
    this.quest('q163_closing', 2);
    if (this.fire.size === 3 && !this.f.v163_glitch_done && this.krechet) this.breakPower();
  }
  private help(n: number) {
    if (this.helped.has(n)) return;
    this.helped.add(n); this.set(`v163_imp_${n}`, true); this.set('v163_badges', this.helped.size); this.set('v163_perk_xp_pct', Math.min(15, Math.floor(this.helped.size / 4) * 5));
    this.bump(1); this.room.giveXp(25, `Лагерь «Утро»: ${GUEST163[n]}`);
    this.v.say('Значок смены', `${GUEST163[n]}: дело сделано. Значков ${this.helped.size} из 12${this.helped.size === GUESTS_NEED ? '. Теперь к костру придут' : ''}.`);
  }
  private bump(d: number) { if (this.krechet) this.set('v163_stress', Math.max(0, Math.min(3, Number(this.f.v163_stress ?? 0) + d))); }
  private calm() { this.bump(-1); }

  // ——— сбой питания ———
  breakPower() {
    if (this.glitch) return;
    this.set('v163_glitch', true); this.set('v163_stress', 2); for (const i of [0, 1, 2]) this.set(`v163_node${i}`, true);
    this.quest('q163_glitch', 1);
    const list = [...this.dreamers.keys()];
    for (const id of list.slice(0, Math.ceil(list.length / 2))) { const p = this.room.players.get(id); if (p) this.wake(p, 'glitch'); }
    const [, k] = this.room.scale();
    V163.ghouls.slice(0, Math.max(2, Math.min(5, Math.round(3 * k)))).forEach(([x, z]) => { const e = this.room.spawnAt(ENEMIES.ghoul, x, z); e.tag = 'v163_g'; });
    this.v.say('Убежище 163', 'Сбой питания! Несколько тёмных капсул открылись, и то, что в них было, проснулось. Почините три узла в генераторной.');
  }
  private fixNode(i: number) {
    this.set(`v163_node${i}`, false); const left = [0, 1, 2].filter(n => this.f[`v163_node${n}`]).length;
    if (left) this.v.say('Генераторная', `Узел держит ток. Осталось починить: ${left}.`);
    else { this.set('v163_glitch', false); this.set('v163_glitch_done', true); this.v.completeQuest('q163_glitch', 'fixed'); this.v.say('Убежище 163', 'Свет загорелся. Капсулы снова работают, во сне выглянуло солнце.'); }
    this.done();
  }

  // ——— «Дежурный» ———
  private rotate() {
    const c = STAFF.filter(s => !this.away.has(s) && !(s === 'klava' && this.f.v163_klava_gone) && !(s === 'ada' && this.f.v163_p4_ada)); this.sulk = false;
    if (c.length <= 1) { if (c[0]) this.duty = c[0]; return; }
    const o = c.filter(s => s !== this.duty); this.duty = o[Math.floor(Math.random() * o.length)];
  }
  private nextTask(): number { for (const n of [1, 2, 3, 4, 5]) if (!this.passed(n)) return n; return 0; }
  private task(n: number) {
    this.set(`v163_p${n}_on`, true); this.quest('q163_duty', n);
    if (n === 4) { this.set('v163_p4_ada', true); this.set('v163_bolt_on', true); }
  }
  private refuse() {
    const n = this.nextTask(); this.sulk = true;
    if (n) { this.set(`v163_p${n}`, 'refused'); this.set(`v163_p${n}_on`, false); if (n === 4) { this.set('v163_p4_ada', false); this.set('v163_bolt_on', false); } }
    this.bump(1);
  }
  private bolt(p: Player) {
    this.set('v163_bolt_on', false);
    if (this.f.v163_in_iso) { this.set('v163_iso_shut', true); this.set('v163_iso_last', false); this.end_(p, 'jailed'); return; }
    this.set('v163_iso_shut', true); this.set('v163_iso_fire', true); this.set('v163_p4_on', false); this.buckets = 0; this.burnT = FIRE_SEC;
    this.v.say('Медсестра Ада', 'Откройте! Здесь пахнет дымом! Кто опустил засов?!');
    this.v.say('«Дежурный»', 'А теперь смотрите. Можно, конечно, и тушить. Бочка с водой у двери, восемь вёдер. Но зачем?'); this.done();
  }
  private p5(p: Player) {
    this.p5Votes.add(p.id); const all = this.players();
    if (all.some(o => !this.p5Votes.has(o.id))) { this.v.deny(p, 'vault_163_cap12_off', `Рычаг опустится, только если это сделает каждый: ${this.p5Votes.size} из ${all.length}.`); return true; }
    this.set('v163_p5_on', false); this.set('v163_p5', 'done'); this.set('v163_klava_gone', true); this.end_(p, 'tortured'); return true;
  }
  private heart(p: Player, id: string) {
    if (!this.heartAsked.has(p.id)) { this.heartAsked.add(p.id); this.v.deny(p, id, 'Если разбить сердце сна, никто из спящих не проснётся. Если вы решили, нажмите ещё раз.'); return true; }
    this.heartVotes.add(p.id); const all = this.players();
    if (all.some(o => !this.heartVotes.has(o.id))) { this.v.deny(p, id, `Решают все: ${this.heartVotes.size} из ${all.length}.`); return true; }
    this.end_(p, 'collapsed'); return true;
  }
  private campfire(p: Player, id: string) {
    const no = FIRE.filter(x => !this.fire.has(x));
    if (no.length || this.helped.size < GUESTS_NEED) return this.v.deny(p, id, [no.length ? `Не хватает: ${no.map(x => FIRE_RU[x]).join(', ')}` : '', this.helped.size < GUESTS_NEED ? `К костру придут, когда вы поможете восьми отдыхающим. Сейчас ${this.helped.size}` : ''].filter(Boolean).join('. ') + '.');
    this.end_(p, 'freed');
  }

  // ——— концовки ———
  private end_(p: Player, e: Exclude<V163Outcome, 'none'>) {
    if (this.outcome === 'freed' || this.outcome === 'collapsed') return;
    this.set('v163_outcome', e); const out = () => { for (const o of this.players()) this.wake(o, 'end'); };
    if (this.glitch && (e === 'freed' || e === 'collapsed')) { this.set('v163_glitch', false); for (const i of [0, 1, 2]) this.set(`v163_node${i}`, false); }
    if (e === 'jailed') { this.set('v163_professor', 'jailed'); this.set('v163_stress', 0); this.v.completeQuest('q163_isolator', 'jailed'); this.v.say('Профессор Кречет', 'Откройте… Откройте! Я не могу перейти! Здесь только один человек! Здесь только я!'); }
    if (e === 'executed') { this.set('v163_professor', 'dead'); this.set('v163_krechet_off', true); this.set('v163_stress', 0); this.room.giveXp(80, 'Капсула Кречета отключена'); this.v.say('Убежище 163', 'Капсула Кречета потухла. На всех мониторах красная повязка упала на траву. Отдыхающие спят спокойно.'); }
    if (e === 'tortured') { this.set('v163_professor', 'triumphant'); this.v.completeQuest('q163_duty', 'tortured'); for (const o of this.players()) this.v.giveVaultItems(o, { v163_bugle_wakeup: 1 }, 'Профессор Кречет'); this.v.say('Профессор Кречет', 'Чудесно! Вы лучшие отдыхающие за тридцать одну тысячу смен. Горн ваш. А за Клаву не переживайте, её уже никто не помнит.'); }
    if (e === 'freed') {
      this.set('v163_empty', true); this.set('v163_klava_gone', true); this.set('v163_freed', true); this.v.completeQuest('q163_closing', 'freed'); out();
      this.v.say('Ваня Дудкин', 'Последний куплет. Ну, все вместе! Раз, два…'); this.v.say('Убежище 163', 'Костёр догорел. Капсулы открываются одна за другой, люди щурятся на лампы. Сорок человек уходят в Изделие: там есть дома.');
    }
    if (e === 'collapsed') { this.set('v163_professor', 'dead'); this.set('v163_collapsed', true); this.set('v163_empty', true); this.set('v163_klava_gone', true); out(); this.v.say('Ваня Дудкин', 'Спасибо… что хоть так…'); }
    void p; this.done();
  }

  // ——— разговоры ———
  startNode(npc: string): string | undefined {
    if (!npc.startsWith('v163_')) return undefined;
    const k = npc.slice(5), f = this.f;
    if (k === 'nanny') return 'start';
    if (k === 'ada' && f.v163_p4_ada) return 'locked';
    const g = /^g(\d+)$/.exec(k);
    if (g) {
      const n = Number(g[1]);
      if (n === 1 && f.v163_lida_water) return 'drown';
      if (n === 1 && f.v163_p3_on && !this.helped.has(1)) return 'bad';
      if (this.helped.has(n)) return 'done';
      if (!f[`v163_ask_${n}`]) return 'start';
      const ok = n === 7 ? this.anyHas('v163_arrival_log') : n === 12 ? this.anyHas('v174_sych_letter') : !!f[`v163_found_${n}`];
      return ok ? 'ready' : 'wait';
    }
    if (k === 'nadya') return this.helped.has(3) ? 'done' : 'start';
    if (STAFF.includes(k as Staff) && k === this.duty && this.krechet && f.v163_pass) {
      if (f.v163_in_iso || this.sulk || this.away.size) return 'dend';
      const n = this.nextTask(); if (!n || n === 4 && (k === 'ada' || f.v163_iso_fire) || n === 3 && this.helped.has(1)) return n === 3 ? (this.skip3(), this.startNode(npc)) : 'dend';
      return f[`v163_p${n}_on`] ? `dwait${n}` : `duty${n}`;
    }
    if (k === 'klava' && f.v163_p2 === 'done') return 'sad';
    if (k === 'ada' && f.v163_p4 === 'saved' && !f.v163_ada_thanked) { this.set('v163_ada_thanked', true); return 'saved'; }
    if (k === 'ada' && f.v163_p4 === 'done') return 'burned';
    const met = k === 'ada' ? 'v163_pass' : k === 'klava' ? 'v163_compot' : `v163_met_${k}`;
    if (f[met]) return 'hub';
    if (k !== 'ada' && k !== 'klava') { this.set(met, true); this.arrival(); }
    return 'start';
  }
  /** Лидии уже помогли по-доброму: «плохая весть» ей не страшна, Кречет идёт дальше */
  private skip3() { this.set('v163_p3', 'gentle'); this.set('v163_p3_on', false); }
  private arrival() { const f = this.f; if (f.v163_pass && f.v163_compot) this.quest('q163_arrival', 3); if (f.v163_pass && f.v163_compot && f.v163_met_dudkin) { this.set('v163_arrival', true); this.v.completeQuest('q163_arrival', 'done'); } }

  dialogEnd(end: string) {
    const n = Number(/\d+$/.exec(end)?.[0] ?? 0);
    if (end.startsWith('v163_ask_')) this.set(end, true);
    else if (end.startsWith('v163_help_')) this.help(n);
    else if (end.startsWith('v163_task_')) this.task(n);
    else if (end.startsWith('v163_away_')) { this.away.add(end.slice(10) as Staff); this.set(end, true); this.quest('q163_isolator', 1); this.rotate(); this.v.say('Лагерь «Утро»', `Ушли с поста: ${this.away.size} из 3. Повязка сейчас на человеке: ${STAFF_RU[this.duty]}.`); if (this.away.size >= 3) { this.set('v163_iso_last', true); this.quest('q163_isolator', 2); this.v.say('Ваня Дудкин', 'Прыгать ему больше некуда. Зовите в изолятор!'); } }
    else switch (end) {
      case 'v163_know_krechet': this.set(end, true); break;
      case 'v163_pass': case 'v163_compot': this.set(end, true); this.arrival(); break;
      case 'v163_closing': this.set(end, true); this.quest('q163_closing', 1); this.v.say('Путёвка', 'Новое дело: закрыть смену. Пять вещей для костра и восемь отдыхающих, которым вы помогли.'); break;
      case 'v163_iso_plan': this.set(end, true); this.quest('q163_isolator', 1); break;
      case 'v163_bugle': this.gotFire('bugle'); break;
      case 'v163_matches': this.gotFire('matches'); break;
      case 'v163_forgive': this.set('v163_p2', 'forgiven'); this.set('v163_has_flowers', false); this.bump(1); break;
      case 'v163_sol_5': this.set('v163_found_5', true); break;
      case 'v163_refuse': this.refuse(); break;
      case 'v163_lure': this.set('v163_in_iso', true); this.set('v163_bolt_on', true); this.v.say('Ваня Дудкин', 'Он внутри. Засов снаружи, у двери. Быстрее!'); break;
      case 'v163_lida_cruel': this.set('v163_p3_on', false); this.set('v163_p3', 'cruel'); this.set('v163_lida_water', true); this.quest('q163_duty', 4); this.v.say('Степан', 'Человек в воде! Лодка у пирса, скорее!'); break;
      case 'v163_lida_gentle': this.set('v163_p3_on', false); this.set('v163_p3', 'gentle'); this.quest('q163_duty', 4); this.bump(1); break;
      case 'v163_lida_silent': this.refuse(); break;
      default: return;
    }
    this.done();
  }

  // ——— микрофон и стенгазета ———
  say(p: Player, raw: string) {
    const text = raw.trim().slice(0, 180), at = V163_INTERACT.find(i => i.id === 'vault_163_mic')!; if (!text) return;
    if (Math.hypot(p.s.x - at.x, p.s.z - at.z) > 5) { this.v.note(p, 'Микрофон стоит на пульте, в пультовой.'); this.v.sync(p.id); return; }
    this.mic = [...this.mic, { who: p.name, text, at: Date.now() }].slice(-8); this.v.say('Громкоговоритель лагеря', `${p.name}: «${text}»`); this.v.sync();
  }
  write(p: Player, raw: string) {
    const text = raw.trim().slice(0, 140); if (!text || !this.asleep(p.id)) return;
    this.paper = [...this.paper, { who: p.name, text, at: Date.now() }].slice(-6); this.v.say('Стенгазета', `${p.name} пишет мелом: «${text}»`); this.v.sync();
  }

  // ——— тик, зеркало, сохранение ———
  step(dt: number) {
    for (const id of this.dreamers.keys()) { const p = this.room.players.get(id); if (!p || !inDream(p.s.x)) { this.dreamers.delete(id); this.v.sync(); } }
    for (const p of this.players()) {
      if (!inDream(p.s.x)) continue;
      if (!this.dreamers.has(p.id)) { const n = V163.free.find(c => ![...this.dreamers.values()].includes(c)) ?? 61, c = pod163(n); this.room.mission?.teleport(p, [c.x, c.z - 1.9]); continue; }   // загрузились спящим: проснулись у капсулы
      const s = p.s, e = DREAM.edge; if (p.state === PS.Ok && (s.x < e.x0 || s.x > e.x1 || s.z < e.z0 || s.z > e.z1)) this.wake(p, 'edge');
    }
    if (this.burnT > 0 && this.f.v163_iso_fire && (this.burnT -= dt) <= 0) {
      this.set('v163_iso_fire', false); this.set('v163_iso_shut', false); this.set('v163_p4_ada', false); this.set('v163_p4', 'done'); this.calm(); this.quest('q163_duty', 5);
      this.v.say('«Дежурный»', 'Догорело. Завтра она ничего не вспомнит. А вы вспомните.'); this.done();
    }
    if (this.dreamers.size) {
      // повязка не переходит посреди разговора с персоналом: иначе «Дежурный» договаривает чужим голосом, а повязка уже на другом
      const talk = this.room.mission?.dlg?.npc ?? '', withStaff = STAFF.some(s => talk === `v163_${s}`);
      if (this.krechet && !this.f.v163_in_iso && (this.dutyT -= dt) <= 0 && !withStaff) { this.dutyT = 60 + Math.random() * 30; this.rotate(); this.mirror(); this.v.sync(); }
      if (this.day !== this.room.worldDay) { if (this.day >= 0 && !this.f.v163_empty) this.v.say('Лагерь «Утро»', 'Отбой. И сразу горн: снова семь утра, снова 15 июня. Что вы сделали, не пропало.'); this.day = this.room.worldDay; }
    } else this.day = this.room.worldDay;
    if ((this.mirrorT -= dt) <= 0) { this.mirrorT = 0.5; this.mirror(); }
  }
  /** Флаги 163 → флаги миссии: двери, кто где стоит, какие точки и реплики видны */
  mirror() {
    const m = this.room.mission, f = this.f; if (!m) return;
    const want: Record<string, boolean> = {}; for (const [k, v] of Object.entries(f)) if (k.startsWith('v163_') && typeof v === 'boolean') want[k] = v;
    const plan = !!f.v163_iso_plan && this.krechet && !f.v163_p4_ada && !f.v163_lida_water, still = this.away.size < 3;
    for (const s of STAFF) { want[`v163_duty_${s}`] = this.krechet && this.duty === s; want[`v163_can_${s}`] = plan && still && !this.away.has(s) && this.duty !== s; }
    for (let n = 1; n <= 12; n++) want[`v163_do_${n}`] = !!f[`v163_ask_${n}`] && !this.helped.has(n) && !f[`v163_found_${n}`];
    want.v163_do_2 = !!f.v163_ask_2 && !this.helped.has(2);
    want.v163_want_bugle = !!f.v163_closing && !this.fire.has('bugle'); want.v163_want_matches = !!f.v163_closing && !this.fire.has('matches') && f.v163_p2 !== 'done';
    want.v163_need_flowers = f.v163_p2 === 'done' && !f.v163_has_flowers;
    const mad = this.krechet ? Number(f.v163_stress ?? 0) : 0; want.v163_rain = mad === 2; want.v163_dark = mad >= 3;   // небо сна по настроению Кречета
    setV163(want);
    if (Object.entries(want).every(([k, v]) => !!m.flags[k] === v)) return;
    for (const [k, v] of Object.entries(want)) if (v) m.flags[k] = true; else delete m.flags[k];
    m.sync();
  }
  restore(d: { helpedGuests?: unknown; fireItems?: unknown; isolatedStaff?: unknown }) {
    if (Array.isArray(d.helpedGuests)) this.helped = new Set(d.helpedGuests.filter(x => typeof x === 'number' && x >= 1 && x <= 12));
    if (Array.isArray(d.fireItems)) this.fire = new Set(d.fireItems.filter(x => (FIRE as readonly string[]).includes(x)));
    if (Array.isArray(d.isolatedStaff)) this.away = new Set(d.isolatedStaff.filter(x => STAFF.includes(x)));
    const f = this.f;
    // сохранения из времён, когда сон был окном: отмеченное там остаётся сделанным
    for (const n of this.helped) f[`v163_imp_${n}`] = true;
    if (this.away.size === 4) this.away.clear();
    for (const s of this.away) f[`v163_away_${s}`] = true;
    if (f.v163_glitch && ![0, 1, 2].some(i => f[`v163_node${i}`])) for (const i of [0, 1, 2]) f[`v163_node${i}`] = true;
    if (f.v163_iso_fire) { f.v163_iso_fire = f.v163_iso_shut = f.v163_p4_ada = false; }
    if (f.v163_outcome === 'freed' || f.v163_outcome === 'collapsed') { f.v163_empty = f.v163_klava_gone = true; f[`v163_${f.v163_outcome}`] = true; }
    if (f.v163_outcome === 'executed') f.v163_krechet_off = f.v163_grate = true;
    this.dreamers.clear(); this.rotate(); this.mirror();
  }
  /** Что делать дальше: строки для «Путёвки» и окна убежища */
  todo(sleeping: boolean): string[] {
    const f = this.f, out: string[] = [];
    // наяву до первого сна дел лагеря не показываем: иначе список выдаёт, что в капсулах
    if (!sleeping && !f.v163_dreamed && !f.v163_pass && !f.v163_compot && this.outcome === 'none') return [];
    if (this.outcome === 'freed') return ['Смена закрыта. Все проснулись.'];
    if (this.outcome === 'collapsed') return ['Сон разбит. Здесь больше никого нет.'];
    if (this.glitch) return [sleeping ? 'Сбой питания: ждите, пока проснувшиеся починят узлы' : `Починить узлы в генераторной: осталось ${[0, 1, 2].filter(n => f[`v163_node${n}`]).length}`];
    if (f.v163_lida_water) out.push('Лидия в воде: лодка у пирса');
    if (f.v163_iso_fire) out.push(`Изолятор горит: вёдра ${this.buckets} из ${BUCKETS}, осталось ${Math.ceil(this.burnT)} с`);
    if (!f.v163_pass) out.push('Взять путёвку у медсестры Ады в медпункте');
    if (!f.v163_compot) out.push('Выпить компота у тёти Клавы в столовой');
    if (!f.v163_met_dudkin) out.push('Поговорить с баянистом Дудкиным в клубе');
    else if (!f.v163_closing) out.push('Спросить Дудкина, как всё закончить');
    if (f.v163_closing) out.push(`Костёр: вещи ${this.fire.size} из 5, отдыхающие ${this.helped.size} из ${GUESTS_NEED}${this.fire.size >= 5 && this.helped.size >= GUESTS_NEED ? '. Разжигайте у ворот!' : ''}`);
    if (f.v163_iso_plan && this.krechet) out.push(f.v163_in_iso ? 'Опустить засов изолятора' : f.v163_iso_last ? `Позвать в изолятор последнего: ${STAFF_RU[this.duty]}` : `Увести персонал с мест: ${this.away.size} из 3. Говорить с теми, кто без повязки`);
    for (let n = 1; n <= 12; n++) if (f[`v163_ask_${n}`] && !this.helped.has(n)) out.push(f[`v163_found_${n}`] || n === 7 && this.anyHas('v163_arrival_log') || n === 12 && this.anyHas('v174_sych_letter') ? `${GUEST163[n]}: вернуться и рассказать` : GUEST_TODO[n]);
    return out.slice(0, 7);
  }
  view(id: string): Vault163DreamView {
    const n = this.dreamers.get(id), t = dreamTime(this.room.worldTime), h = Math.floor(t / 60), slot = [...VAULT_163.schedule].reverse().find(s => h >= s.hour) ?? VAULT_163.schedule[0], f = this.f;
    return {
      inDream: n !== undefined, capsule: n ?? null, scheduleSlot: slot.title, scheduleWhere: slot.where, shiftNum: VAULT_163.initialShiftNum, stress: Number(f.v163_stress ?? 0) as 0 | 1 | 2 | 3,
      dutyName: this.krechet ? STAFF_RU[this.duty] : '', dreamers: [...this.dreamers].map(([pid, capsule]) => ({ id: pid, name: this.names.get(pid) ?? '', capsule })), helpedGuests: [...this.helped], fireItems: [...this.fire],
      glitchActive: this.glitch, micFeed: this.mic, wallboardFeed: this.paper, todo: this.todo(n !== undefined),
    };
  }
  /** Кто из гулей зала ещё жив (для тестов) */
  ghouls() { return this.room.enemies.filter(e => e.tag === 'v163_g' && e.state !== ES.Dead).length; }
  /** Житель сна рядом с точкой — чтобы проверять, где он стоит */
  static at(id: string, t: number) { return dwellerPosAt(DWELLERS.find(d => d.id === id)!, t); }
  static inside(x: number) { return in163(x); }
}
