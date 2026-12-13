// «Девятка» — карточная игра на крышки в салуне «Ржавый Якорь». Правила — docs/systems/coop-fun.md#девятка
const SUITS = [['♠', 0], ['♥', 1], ['♦', 1], ['♣', 0]];
const RANKS = [['6', 6], ['7', 7], ['8', 8], ['9', 9], ['10', 0], ['В', 0], ['Д', 0], ['К', 0], ['Т', 1]];
export const score = cards => cards.reduce((s, c) => s + c.v, 0) % 10;

export class Devyatka {
  constructor({ caps = 1245, luck = 7, onChange }) {
    Object.assign(this, { caps, luck, onChange });
    this.mashaCaps = 860; this.bet = 25; this.rerollLeft = luck >= 7 ? 1 : 0; this.log = []; this.phase = 'bet'; this.kicked = 0;
  }
  deck() { const d = []; for (const [s, red] of SUITS) for (const [r, v] of RANKS) d.push({ r, s, v, red }); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
  deal() {
    if (this.phase !== 'bet' && this.phase !== 'done') return;
    if (this.kicked > 0) { this.kicked--; this.say('Жора: «Посиди, умник. Этот кон без тебя»'); this.phase = 'done'; return this.changed(); }
    if (this.caps < this.bet) return this.say('Не хватает крышек на ставку');
    this.d = this.deck(); this.signal = false;
    this.you = [this.d.pop(), this.d.pop()]; this.masha = [this.d.pop(), this.d.pop()]; this.dealer = [this.d.pop(), this.d.pop()];
    this.mashaBet = 25; this.phase = 'play'; this.result = '';
    if (score(this.you) >= 8 || score(this.dealer) >= 8) return this.finish();
    this.changed();
  }
  hit() { if (this.phase !== 'play' || this.you.length > 2 || score(this.you) > 5) return; this.you.push(this.d.pop()); this.stand(); }
  reroll() { if (this.phase !== 'play' || !this.rerollLeft) return; this.rerollLeft--; const i = score([this.you[0]]) <= score([this.you[1]]) ? 0 : 1; this.you[i] = this.d.pop(); this.say(`Удача: пересдал карту → ${this.you[i].r}${this.you[i].s}`); this.changed(); }
  /** «Сговор»: знак Маше — она играет точнее, но Жора может заметить (проверка его ВОС 6 против вашей ЛОВ). */
  doSignal() {
    if (this.phase !== 'play' || this.signal) return; this.signal = true;
    if (Math.random() < 0.3) { this.kicked = 1; this.say('Жора заметил ваш знак Маше! «Ещё раз — и вылетите с моста». Следующий кон без вас.'); }
    else this.say('Маша поняла знак и подмигнула.');
    this.changed();
  }
  stand() { if (this.phase !== 'play') return; this.finish(); }
  finish() {
    // Маша: берёт карту при ≤5; со «сговором» — оптимально (берёт при ≤4, стоит на 5, если у Жоры 6+)
    const ms = score(this.masha), dv = score(this.dealer);
    if (ms <= (this.signal ? (dv >= 6 ? 5 : 4) : 5) && ms < 8 && dv < 8) this.masha.push(this.d.pop());
    if (score(this.dealer) <= 5 && score(this.you) < 8) this.dealer.push(this.d.pop());
    const d = score(this.dealer), pay = (hand, bet) => { const s = score(hand); if (s > d) return hand.length === 2 && s === 9 ? Math.round(bet * 1.5) : bet; if (s < d) return -bet; return 0; };
    const y = pay(this.you, this.bet), m = pay(this.masha, this.mashaBet);
    this.caps += y; this.mashaCaps += m; this.phase = 'done';
    this.result = y > 0 ? `Вы выиграли ${y} крышек` : y < 0 ? `Вы проиграли ${-y} крышек` : 'Ничья — ставка возвращается';
    this.say(`${this.result}. Маша: ${m > 0 ? '+' + m : m}. У Жоры ${d}.`);
    this.changed();
  }
  say(t) { this.log.unshift(t); this.log.length = Math.min(this.log.length, 4); this.changed(); }
  changed() { this.onChange?.(this); }
}
