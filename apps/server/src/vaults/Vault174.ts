// Убежище 174 «Долгий Счёт» на сервере (В2): вход через кабины, ходок Ефим, ремонт «фильтр-сердца» вдвоём, День Счёта, склад НЗ, ярус «Д», почта.
// Где что стоит и кто что говорит — packages/shared/src/vaults/v174.ts. Кабины шлюза и счёт дней — VaultsController.
import { V174, V174_LINKS, in174, setV174, skillValue } from '@db/shared';
import type { Player } from '../WorldRoom.ts';
import type { VaultsController } from './VaultsController.ts';

const ANTHEM = ['Жители хором: «Минус день, минус ночь, мы умеем ждать…»', 'Барабан щёлкнул. Все выдохнули и пошли работать.', 'Сонечка громче всех: «…и выйдем гулять!» Злата Арсеньевна делает вид, что не слышит.'];
const READ: Record<string, [string, string]> = {
  periscope: ['Перископ', 'Серая скала, дорога, остановка. В журнале рядом тридцать лет одной рукой: «10:40. Мираж с тележкой. Машет».'],
  ustav: ['Устав чистоты', 'Пункт 1: дверь закрыта. Пункт 2: руки чисты. Пункт 9: не жалеть. Пункт 12, карандашом: «а птицы?»'],
  chronicle: ['Летопись, том 100', 'Год 2117. Двенадцать страниц вырезаны бритвой. На корешке ноготь выцарапал: «спросите Перо».'],
  board: ['Рисунки «Наружа»', 'Огонь, зубы, огонь, зубы. На последнем рисунке кто-то нарисовал траву и сразу стёр.'],
  rabbits: ['Клетка', 'Табличка: «Поколение 611. Имён не давать». Ниже детской рукой: «Пушок. Пушок-2. Пушок-3».'],
  efim_map: ['Карта Ефима', '«Как выглядит мир по Уставу»: круг, в круге скала, вокруг надпись «ОЙ».'],
  questions: ['Тетрадь вопросов', '«Почему солнце не падает?» «А если выйти на минутку?» «Птицы правда есть?» Ответов нет. Последняя строка подчёркнута.'],
  chalk: ['Надписи мелом', '«Нам бы 104 дня осталось… 103… 102…» Потом почерк меняется на детский. Потом цифр нет.'],
  counter: ['Счётчик', ''], checkers: ['Шашки', 'Чистые выигрывают у чистых. Позовите Мишу, он вечно ищет, с кем сыграть.'], basket: ['Корзина', 'Внутри пыльный плащ и записка: «Сжечь в День Счёта». Сжигать жалко, носить страшно.'],
};

export class Vault174 {
  private mirrorT = 0;
  private sungDay = -1;
  private played = new Set<string>();
  private healDay = new Map<string, number>();
  constructor(private v: VaultsController) {}
  private get room() { return this.v.room; }
  private get f(): Record<string, unknown> { return this.v.flags as Record<string, unknown>; }
  private set(k: string, val: unknown) { (this.v.setFlag as (k: string, v: unknown) => void).call(this.v, k, val); }
  private players() { return [...this.room.players.values()]; }
  private holder(item: string) { return this.players().find(p => (p.inv[item] ?? 0) > 0); }
  private near(p: Player) { return in174(p.s.x); }
  private quest(id: string, stage: number) { const q = this.v.quests[id]; if (q?.status === 'done') return; this.v.quests[id] = { id, vault: '174', stage: Math.max(stage, q?.stage ?? 0), status: 'active' }; }
  private done() { this.mirror(); this.v.sync(); this.room.saveAll(); }
  private get hodok() { return String(this.f.v174_hodok ?? 'missing'); }
  /** Пустят ли к кабинам: ходок принёс «сердце», Счёт вышел или дверь открыта */
  allowed() { return this.hodok !== 'missing' || !!this.f.v174_open || !!this.f.v174_airlock_enabled || Number(this.f.v174_days_left ?? 1) <= 0; }

  step(dt: number) {
    this.mirrorT -= dt; if (this.mirrorT > 0) return; this.mirrorT = 0.5;
    const inside = this.players().filter(p => this.near(p)), t = this.room.worldTime;
    if (inside.length && t >= 420 && t < 440 && this.sungDay !== this.room.worldDay) {   // утренний Счёт
      this.sungDay = this.room.worldDay; this.v.say('Зал Счёта', this.f.v174_open ? 'Семь утра. Барабан стоит на нуле, но все пришли: привыкли. Сегодня просто пьют чай.' : ANTHEM[this.room.worldDay % ANTHEM.length]);
      if (inside.some(p => p.s.x > V174.hall.x0 && p.s.x < V174.hall.x1 && Math.abs(p.s.z) < 12)) this.room.giveXp(10, 'Утренний Счёт');
    }
    // фильтр починен, отряд ушёл — смотрительница выставляет Ефима за дверь
    if (this.hodok === 'escorted' && this.f.v174_filter_fixed && !inside.length) { this.set('v174_hodok', 'exiled'); this.quest('q174_exile', 1); this.v.say('Скала Тишь (174)', 'Гермодверь приоткрылась и закрылась. Ефим Лунёв снова сидит на остановке, теперь один.'); this.done(); return; }
    this.mirror();
  }

  /** Флаги для клиента, дверей, людей и реплик */
  mirror() {
    const m = this.room.mission, f = this.f; if (!m) return; const h = this.hodok, d = String(f.v174_deck_d ?? 'hidden'), fixed = !!f.v174_filter_fixed, open = !!f.v174_open, day = fixed && !open, n = this.v.filterBlocks;
    const want: Record<string, boolean> = {};
    for (const [k, x] of Object.entries(f)) if (k.startsWith('v174_') && typeof x === 'boolean') want[k] = x;
    Object.assign(want, {
      v174_h_exiled: h === 'exiled', v174_h_returned: h === 'returned', v174_efim_out: h === 'missing' || h === 'exiled', v174_efim_in: h === 'escorted' || h === 'returned', v174_ford: h === 'ford_with_varya', v174_base: h === 'base',
      v174_h_search: h === 'missing' && !!f.v174_h_search, v174_varya_out: h === 'ford_with_varya', v174_has_heart: h === 'missing' && !!this.holder('v174_filter_heart'),
      v174_fixing: h !== 'missing' && !fixed, v174_next0: !fixed && V174.order[n] === 0, v174_next1: !fixed && V174.order[n] === 1, v174_next2: !fixed && V174.order[n] === 2,
      ...Object.fromEntries([0, 1, 2].map(i => [`v174_block${i}`, fixed || V174.order.indexOf(i) < n])),
      v174_can_day: day, v174_day_zero: !open && Number(f.v174_days_left ?? 1) <= 0, v174_day_letter: day && this.v.unlockedSafes.has('safe_174_overseer'), v174_can_return: h === 'exiled' && !!f.v174_clue_sych,
      v174_can_d: !!f.v174_know_d && d === 'hidden', v174_d_truth: d === 'truth', v174_d_black: d === 'blackmail', v174_nz_open: open || !!f.v174_nz_open, v174_letters: !!f.v174_letters_taken && !f.v174_mail,
    });
    setV174(want);
    if (Object.entries(want).every(([k, x]) => !!m.flags[k] === x)) return;
    for (const [k, x] of Object.entries(want)) { if (x) m.flags[k] = true; else delete m.flags[k]; }
    m.sync();
  }

  // ——— точки E ———
  interact(p: Player, id: string): boolean {
    const link = V174_LINKS[id], k = id.slice(10), f = this.f, m = this.room.mission;
    if (link?.terminal) { this.v.openPanel(p, 'terminal', '174', link.terminal); return true; }
    if (link?.safe) { this.v.openPanel(p, 'safe', '174', link.safe); return true; }
    if (link?.container) { this.v.tryLootContainer(p, link.container); this.looted(link.container); return true; }
    if (READ[k]) { const [who, text] = READ[k]; this.v.say(who, k === 'counter' ? (f.v174_open ? 'Три барабана стоят на нуле. Кто-то повязал на рычаг ленту.' : `Осталось дней: ${f.v174_days_left ?? '?'}. Барабан переворачивают каждое утро, в семь.`) : text); return true; }
    switch (k) {
      case 'door': {
        if (f.v174_quarantine && this.allowed()) { m?.teleport(p, V174.inside); this.v.note(p, 'Шлюз Убежища 174. Дальше Зал Счёта.'); this.v.sync(p.id); }
        else this.v.openPanel(p, 'vault_hub', '174');
        return true;
      }
      case 'cabin_a': case 'cabin_b':
        if (!this.allowed()) { this.v.deny(p, id, 'Из решётки голос доктора Сыча: «Счёт не окончен. Кабины только для своих». Поговорите с ходоком у остановки.'); return true; }
        this.v.enterAirlockCabin(p, k === 'cabin_a' ? 0 : 1); return true;
      case 'exit': m?.teleport(p, V174.surfaceOut); return true;
      case 'hatch':
        if (!f.v174_hatch_open) { if (!this.holder('key_174_deck_d')) { this.v.deny(p, id, 'Люк заперт изнутри. Скважина самодельная, таких ключей не делают на заводе.'); return true; } this.set('v174_hatch_open', true); this.done(); }
        m?.teleport(p, V174.hatchIn); return true;
      case 'hatch_in':
        if (!f.v174_hatch_open) { if (!this.holder('key_174_deck_d')) { this.v.deny(p, id, 'Нужен ключ. Беглецы его выточили, но не успели. Он где-то здесь.'); return true; } this.set('v174_hatch_open', true); this.v.say('Ярус «Д»', 'Замок щёлкнул через сто восемьдесят лет. Наверху солнце.'); this.room.giveXp(30, 'Люк беглецов'); this.done(); }
        m?.teleport(p, V174.hatchOut); return true;
      case 'filter_src':
        if (this.holder('v174_filter_heart')) { this.v.note(p, '«Фильтр-сердце» уже у вас. Несите Ефиму к остановке у скалы Тишь.'); this.v.sync(p.id); return true; }
        this.v.giveVaultItems(p, { v174_filter_heart: 1 }, 'Гора Мусора'); this.quest('q174_hodok', 3); this.v.say('Гора Мусора', `${p.name} вытащил из кучи «фильтр-сердце». Почти новое.`); this.done(); return true;
      case 'norma':
        if ((p.inv.v174_norma_token ?? 0) < 1) { this.v.deny(p, id, 'Порция по норме стоит один жетон «Норма». Жетоны лежат в столе наставницы и на складе НЗ.'); return true; }
        this.room.take(p, 'v174_norma_token', 1); p.hp = Math.min(p.maxHp, p.hp + 25); this.v.say('Раздача', 'Ровно одна порция. Добавка Уставом не предусмотрена.'); return true;
      case 'valve': this.v.note(p, 'Давление выпущено. Можно держать дальше.'); this.v.sync(p.id); return true;
      case 'block0': case 'block1': case 'block2': this.block(p, id, +k.slice(5)); return true;
      case 'nz': {
        const card = this.holder('card_174_reserve'); if (!card && skillValue(p.profile, 'Взлом') < 80) { this.v.deny(p, id, 'Нужна ключ-карта склада НЗ (сейф смотрительницы) или Взлом 80. В День Счёта ворота откроются сами.'); return true; }
        this.set('v174_nz_open', true); this.v.say('Склад НЗ', 'Пломба «Вскрыть в День Счёта» лопнула. Где-то в коридоре ахнули.'); this.done(); return true;
      }
      case 'crack':
        if ((p.profile.stats['ВОС'] ?? 5) < 6 && !f.v174_clue_deck_d) { this.v.deny(p, id, 'Стена как стена. Нужно ВОС 6 или подсказка: терминал смотрительницы, летописец «Перо».'); return true; }
        this.set('v174_crack', true); this.quest('q174_deck_d', 2); this.v.say('Склад НЗ', 'Кладка осыпалась. За ней темно и пахнет старой пылью. Воздуха там не меняли сто восемьдесят лет.'); this.room.giveXp(40, 'Фальш-стена'); this.done(); return true;
      case 'bell': this.v.v174DayOfCount(p, 'calm'); this.set('v174_bell_ok', false); this.v.say('Евдокия Рябова', 'Двести двадцать лет. Откройте дверь. Дети, возьмитесь за руки.'); this.done(); return true;
      case 'mailbox': this.set('v174_letters_taken', true); this.quest('q174_post', 2); this.v.say('Почта 174', 'Пачка писем. На конвертах: «Кому-нибудь», «Птицам», «Тому, кто машет с дороги». Одни в Ржавый Брод, на доску заказов, другие на почту в Изделие.'); this.done(); return true;
      case 'mail_brod': case 'mail_izdelie':
        this.set(`v174_${k}`, true); this.v.say(k === 'mail_brod' ? 'Ржавый Брод' : 'Почта Изделия', k === 'mail_brod' ? 'Письма на доске. Через минуту у неё уже толпа: «Птицам? Кто пишет птицам?»' : 'Нюра раскладывает письма по ячейкам: «Надо же, какой почерк чистый».');
        if (f.v174_mail_brod && f.v174_mail_izdelie) { this.set('v174_mail', true); this.v.completeQuest('q174_post', 'delivered'); this.v.say('Убежище 174', 'Первая почта дошла. Теперь жители Тиши ждут не нуля на счётчике, а почтальона.'); }
        this.done(); return true;
    }
    return false;
  }
  private looted(c: string) {
    if (!this.v.lootedContainers.has(c)) return;
    if (c === 'c174_sych_desk' && !this.f.v174_clue_sych) { this.set('v174_clue_sych', true); this.v.say('Журнал доктора Сыча', 'Двести двадцать лет анализов. В графе «заражений» одно и то же число: ноль.'); this.done(); }
    if (c === 'c174_varya_stash' && !this.f.v174_clue_deck_d) { this.set('v174_clue_deck_d', true); this.quest('q174_deck_d', 1); this.done(); }
    if (c === 'c174_deck_d' && !this.f.v174_know_d) { this.set('v174_know_d', true); this.quest('q174_deck_d', 3); this.v.say('Дневник Ники Озеровой, 14 лет', '«Мама говорит, наверху солнце. Дядя Лёва доделал ключ. Завтра пойдём». Дальше пусто. Что с этим делать, решать вам: поговорите с Рябовой.'); this.done(); }
  }
  /** Блок фильтра: напарник держит вентиль (одному помогает Остап), порядок показывает красная лампа */
  private block(p: Player, id: string, i: number) {
    const n = this.v.filterBlocks; if (n >= 3) return;
    const held = this.players().length <= 1 || this.players().some(q => q !== p && q.use?.id === 'vault_174_valve');
    if (!held) { this.v.deny(p, id, 'Давление бьёт из-под крышки: пусть напарник держит вентиль у стены.'); return; }
    if (V174.order[n] !== i) { this.v.deny(p, id, 'Стрелка дёрнулась. Сейчас другой блок: тот, над которым горит красная лампа.'); return; }
    this.v.replaceBlock(p); this.done();
  }

  // ——— исходы разговоров ———
  dialogEnd(end: string, sp: Player | undefined) {
    const p = sp ?? this.players()[0]; if (!p) return; const take = (id: string) => { const h = this.holder(id); if (!h) return false; this.room.take(h, id, 1); return true; };
    switch (end) {
      case 'v174_search': if (this.hodok === 'missing') { this.set('v174_h_search', true); this.quest('q174_hodok', 2); } break;
      case 'v174_heart':
        if (this.hodok !== 'missing' || !take('v174_filter_heart')) return;
        this.set('v174_hodok', 'escorted'); this.v.completeQuest('q174_hodok', 'delivered'); this.quest('q174_quarantine', 1); this.v.say('Доктор Мартын Сыч', 'Лунёв? Живой?! Заходи. И эти… пусть встанут в кабины. Пара за парой, как положено.'); break;
      case 'v174_bell_ok': this.set('v174_bell_ok', true); this.quest('q174_day', 2); this.v.note(p, 'Колокол «Минус день» в Зале Счёта, слева от барабанов.'); break;
      case 'v174_scare': if (!this.f.v174_open) this.v.v174DayOfCount(p, 'scare'); break;
      case 'v174_return': if (this.hodok === 'exiled') this.fate('returned', 'Евдокия Рябова', 'Лунёв, заходи. И ноги… не вытирай. Не надо.'); break;
      case 'v174_base': if (this.hodok === 'exiled') this.fate('base', 'Ефим Лунёв', 'Иду к вам на базу «Атом-Ойл». Если по дороге встретится собака, я её обойду.'); break;
      case 'v174_ford': if (this.hodok === 'exiled') this.fate('ford_with_varya', 'Варя Рябова', 'Мама, я ушла смотреть мир. «Летопись» на столе. Вернусь и допишу.'); break;
      case 'v174_varya_yes': this.set('v174_varya_yes', true); break;
      case 'v174_truth': this.v.v174DeckDChoice(p, 'truth'); break; case 'v174_silent': this.v.v174DeckDChoice(p, 'silent'); break; case 'v174_black': this.v.v174DeckDChoice(p, 'blackmail'); break;
      case 'v174_pero': this.set('v174_clue_deck_d', true); this.quest('q174_deck_d', 1); break;
      case 'v174_heal': if (this.healDay.get(p.id) !== this.room.worldDay) { this.healDay.set(p.id, this.room.worldDay); for (const q of this.players()) if (this.near(q)) { q.hp = Math.min(q.maxHp, q.hp + 60); } } else this.v.note(p, 'Доктор Сыч: «Сегодня уже лечил. Организм тоже должен работать».'); break;
      case 'v174_checkers': if (!this.played.has(p.id)) { this.played.add(p.id); this.v.giveVaultItems(p, { v174_norma_token: 3 }, 'Миша проиграл, но не признаёт'); } break;
      default: return;
    }
    if (!this.f.v174_met && this.players().some(q => this.near(q))) this.set('v174_met', true);
    this.done();
  }
  private fate(o: 'returned' | 'base' | 'ford_with_varya', who: string, text: string) { this.set('v174_hodok', o); this.v.completeQuest('q174_exile', o); this.v.say(who, text); }
}
