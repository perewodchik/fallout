// Финал линии «Прогресс»: Z12 «Миллионный посетитель» и Z14 «Торжественное открытие» — всё делается в мире, на своих местах.
// Z12: люди приходят к Арке, потому что их привели; шкаф датчика крутят за спиной постового; последний, миллионный, — поступок.
// Z14: свет, голос, гости и вентили «Солнца-1», потом церемония на помосте: речь, помеха, песня и ножницы. Чем кончить — делом, не кнопкой.
// Люди, точки, разговоры и тексты — packages/shared/src/legends/opening.ts; вид — apps/client/src/Opening.tsx; журнал — quests.ts (z12, z14)
import { CHIP_ITEM_ID, COUNT_GUARD, HALLS, OPENING_AFTER, OPENING_ENDINGS, OPENING_SONG, OPEN_STAGE, PLATEAU_X0, SUN_GAP, SUN_ROUNDS, Z12_EYE, Z12_GAIN, Z12_SPINS_DAY, ZAVTRA_ENDINGS, openingSpeech, skillValue, type Interactable, type OpeningEnding } from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

type Near = [number, number, number];
const STAGE: Near = [PLATEAU_X0 + OPEN_STAGE.x, OPEN_STAGE.z, 90], ARCH: Near = [PLATEAU_X0, 108, 60], SUN: Near = [HALLS.sun.cx, 0, 40];
const DIR = 'Директор', NONNA = 'Распорядительница Нонна Павловна', EMMA = 'Счётчица Эмма Карловна', GUARD = 'Постовой ПС-4';
/** Сцена: сколько ждём поступка на помехах и у ленточки, с. Окно, когда напарник может решить иначе */
const TROUBLE = 25, DECIDE = 200, WINDOW = { duo: 6, solo: 1.5 };
/** Флаги, которые живут только во время церемонии: мир, загруженный посреди неё, начинает с Нонны заново */
const SCENE = ['z14_run', 'z14_guests', 'z14_guest_101', 'z14_guest_union', 'z14_singer_veta', 'z14_singer_kuz', 'z14_storm', 'z14_flicker', 'z14_dim', 'z14_cut', 'z14_scissors', 'z14_song'];

export class Opening {
  constructor(private m: Mission, private room: WorldRoom) {}
  private queue: [number, string, string, Near][] = [];
  private cue: { at: number; run: () => void }[] = [];
  private trouble: { kind: 'storm' | 'flicker'; until: number; then: () => void } | null = null;
  private pending: { ending: OpeningEnding; at: number; by: string; changes: number } | null = null;
  private holder = ''; private deadline = 0; private asked = 0; private live = false; private ready = false; private clearAt = 0;
  private valve: { id: string; at: number } | null = null; private eye = false;

  private get f() { return this.m.flags; }
  private get leg() { return this.room.legends; }
  private flag(...ids: string[]) { let n = 0; for (const id of ids) if (!this.f[id]) { this.f[id] = true; n++; } if (n) this.m.sync(); return n > 0; }
  private unflag(...ids: string[]) { let n = 0; for (const id of ids) if (this.f[id]) { this.f[id] = false; n++; } if (n) this.m.sync(); }
  private later(dt: number, who: string, text: string, near: Near) { this.queue.push([this.m.t + dt, who, text, near]); }
  private deny(id: string, text: string) { this.room.fx.push({ k: 'deny', id, text }); }
  private get duo() { return this.room.players.size > 1; }

  update() {
    const t = this.m.t;
    if (!this.ready) { this.ready = true; this.adopt(); }
    for (let i = this.queue.length - 1; i >= 0; i--) { const [at, who, text, near] = this.queue[i]; if (t < at) continue; this.queue.splice(i, 1); this.room.fx.push({ k: 'say', who, text, near }); }
    this.outcome(); this.counter(t); if (this.live) this.scene(t);
    if (this.clearAt && t >= this.clearAt) { this.clearAt = 0; this.unflag(...SCENE); }
  }
  /** Мир загружен: сцена посреди церемонии сбрасывается, дела из старого окна города подхватываются */
  private adopt() {
    this.unflag(...SCENE);
    if (this.leg.get('z14_ready') && !this.f.z12_done) this.flag('z12_heard', 'z12_done');
    if (this.leg.get('z14_ready') && !this.leg.get('z12_sun1_warned')) this.leg.set('z12_sun1_warned', true);
    if (this.leg.get('sun1_fixed')) this.flag('z14_scheme', 'z14_sun');
  }
  /** Финал города бывает и без ножниц: авария «Солнца-1» гасит Выставку через неделю. Люди и вид смотрят на z14_<финал> */
  private outcome() {
    const out = String(this.leg.get('opening_outcome') ?? '') as OpeningEnding;
    if (!OPENING_ENDINGS.includes(out) || this.f[`z14_${out}`]) return;
    this.unflag(...OPENING_ENDINGS.map(e => `z14_${e}`)); this.flag('z14_done', `z14_${out}`);
  }

  // ——— Z12: счётчик ———
  private counter(t: number) {
    if (this.f.z12_done || !this.f.z12_heard) return;
    if (!this.f.z12_last && this.leg.zavtra.visitors >= 999999) {
      this.flag('z12_last', 'z12_evl_off'); this.room.giveXp(100, 'Остался один посетитель'); this.room.saveAll();
      this.later(1, EMMA, 'Стойте! Никто не проходит! Девятьсот девяносто девять тысяч девятьсот девяносто девять. Следующий — миллионный.', [ARCH[0], ARCH[1], 400]);
      this.later(8, 'Клод', 'У турникетов снаружи трое, и каждый хочет быть миллионным. Кто пройдёт, решать вам.', [ARCH[0], ARCH[1], 400]);
    }
    const near = [...this.room.players.values()].some(p => Math.hypot(p.s.x - ARCH[0], p.s.z - ARCH[1]) < 40);
    const eye = near && !this.f.z12_last && t % (Z12_EYE.look + Z12_EYE.away) < Z12_EYE.look && !this.distracted();
    if (eye !== this.eye) { this.eye = eye; eye ? this.flag('z12_eye') : this.unflag('z12_eye'); }
    if (eye) for (const p of this.room.players.values()) if (p.use?.id === 'zo_spin') this.caught(p);
  }
  /** Напарник стоит перед постовым и заговаривает его: тот не оборачивается */
  private distracted(but = '') { return [...this.room.players.values()].some(p => p.id !== but && p.use?.id !== 'zo_spin' && this.spinning(p.id) && Math.hypot(p.s.x - PLATEAU_X0 - COUNT_GUARD[0], p.s.z - COUNT_GUARD[1]) < 2.6); }
  private spinning(but: string) { return [...this.room.players.values()].some(p => p.id !== but && Math.hypot(p.s.x - PLATEAU_X0 - COUNT_GUARD[0], p.s.z - COUNT_GUARD[1]) >= 2.6 && Math.hypot(p.s.x - ARCH[0], p.s.z - ARCH[1]) < 25); }
  private caught(p: Player) {
    p.use = null; this.leg.set('z12_shut_day', this.room.worldDay); this.leg.zavtra.addVisitors(-2000);
    const fine = Math.min(50, p.inv.caps ?? 0); if (fine) this.room.take(p, 'caps', fine);
    this.later(0, GUARD, `Гражданин ${p.name}! Датчик не игрушка. ${fine ? `Штраф ${fine} крышек, ` : ''}две тысячи щелчков аннулированы, шкаф опечатан до утра.`, ARCH);
  }
  private bring(n: number, why: string, xp = 60) { this.leg.zavtra.addVisitors(n, why); this.room.giveXp(xp, why); this.room.saveAll(); }
  /** Миллионный прошёл (или не пройдёт никогда): 1500 опыта каждому, последствия — людьми у Арки, в Квартале и у карусели */
  private million(kind: 'z12_evl' | 'z12_nyusya' | 'z12_fort' | 'z12_self') {
    if (!this.f.z12_last || this.f.z12_done) return;
    this.flag('z12_done', kind); if (kind !== 'z12_evl') this.unflag('z12_evl_off'); this.leg.zavtra.million();
    this.room.giveXp(1500, 'Миллионный посетитель');
    if (kind === 'z12_fort') this.room.reward({ [CHIP_ITEM_ID]: 300 }, 'Фортунат Ловчев');
    if (kind === 'z12_self') this.room.reward({ zavtra_vip_pass: 1 }, 'Дирекция Выставки');
    const all: Near = [ARCH[0], ARCH[1], 520];
    this.later(1, EMMA, 'Щёлк. …Миллион. Миллион! Двадцать лет я ждала этого щелчка, а он такой же, как все.', all);
    this.later(6, DIR, kind === 'z12_fort' ? 'Миллион! Товарищ миллионный, ваше имя? «Экскурсии Ловчева, десять жетонов»? Это не имя… Неважно. Открываем Выставку!' :
      kind === 'z12_self' ? 'Миллион! Но я вас знаю, вы уже были. Ладно, правила есть правила: пожизненные пропуска ваши. Открываем Выставку!' : 'Миллион посетителей! Товарищи, я столько лет гладил эту ленточку. Открываем Выставку!', all);
    this.later(13, DIR, 'Распорядительница Нонна Павловна, к помосту! Прошу всех, кто умеет держать молоток, туда же.', all);
    if (kind === 'z12_self') this.later(20, 'Пенсионер Евлампий Петрович', 'Прошли… Ну, поздравляю. А я завтра снова приду. Вдруг второй миллион начнут.', ARCH);
    this.room.saveAll();
  }

  /** Прошли турникет: если счётчик стоит на последнем — вы и есть миллионный */
  passed() { if (this.f.z12_last && !this.f.z12_done) this.million('z12_self'); }

  // ——— точки ———
  /** Начали держать E. true — сказано «нет» */
  start(p: Player, it: Interactable): boolean {
    if (it.id === 'zo_spin') {
      if (this.leg.get('z12_shut_day') === this.room.worldDay) { this.deny(it.id, 'Шкаф опечатан до утра. Постовой теперь смотрит в оба'); return true; }
      if (this.spins() >= Z12_SPINS_DAY) { this.deny(it.id, 'Колёсико нагрелось: на сегодня хватит, иначе счётчица заметит'); return true; }
      if (this.f.z12_eye) { this.caught(p); return true; }
      return false;
    }
    if (it.id.startsWith('zo_valve')) {
      if (this.f.z14_ring || this.leg.get('izdelie_bomb') === 'sun' || (p.inv.reactor_card ?? 0) > 0 || Math.max(skillValue(p.profile, 'Наука'), skillValue(p.profile, 'Ремонт')) >= 65) return false;
      this.deny(it.id, 'Вентиль свистит: нужно кольцо от Ладыги. Или Ремонт либо Наука 65, чтобы обжать старое'); return true;
    }
    if (it.id === 'zo_core') { this.core(p); return true; }
    if (it.id === 'zo_between') { this.calm(p); return true; }
    if (it.id === 'zo_scissors') { this.take(p); return true; }
    if (it.id === 'zo_ribbon') { this.ribbon(p); return true; }
    if (it.id === 'zo_tape') { if (this.leg.get('luchinsky_tape')) this.decide(p, 'free'); else this.deny(it.id, 'Нужна вся плёнка Лучинского. Куски ищут после записи в квартире 58'); return true; }
    if (it.id === 'zo_plug') { if ([...this.room.players.values()].some(q => q.inv.core_947)) this.decide(p, 'blackout'); else this.deny(it.id, 'В щитке пустое гнездо под ядро памяти. У вас такого нет'); return true; }
    return false;
  }
  private spins() { const [d, n] = String(this.leg.get('z12_spins') ?? '').split(':').map(Number); return d === this.room.worldDay ? n || 0 : 0; }
  complete(p: Player, id: string) {
    if (id === 'zo_spin') {
      const n = this.spins() + 1; this.leg.set('z12_spins', `${this.room.worldDay}:${n}`); this.leg.zavtra.addVisitors(Z12_GAIN.spin);
      if (n === 1) this.later(0.5, 'Клод', 'Полторы тысячи человек из воздуха. Постовой оборачивается каждые несколько секунд. Вдвоём проще: один говорит, другой крутит.', ARCH);
      if (n === 3) this.later(0.5, EMMA, 'Странно. Щёлкает, а никто не идёт. Наверное, сквозняк.', ARCH);
    } else if (id === 'zo_wire') {
      if (!this.f.z12_last || this.f.z12_done) return;
      this.flag('z12_done', 'z12_broken'); this.unflag('z12_evl_off'); this.room.saveAll();
      this.later(0.5, EMMA, 'Табло погасло… нет, горит. Просто не щёлкает. Девятьсот девяносто девять тысяч девятьсот девяносто девять. Навсегда?', ARCH);
      this.later(7, 'Пенсионер Евлампий Петрович', 'Сломали? Ну и правильно. Не хочу я быть миллионным, я хочу колонну посмотреть. Пустите без номера.', ARCH);
      this.later(14, 'Клод', 'Директор ждал один щелчок, а его не будет. Поговорите с ним сами: он в холле Шпиля.', ARCH);
    } else if (id === 'zo_gate') {
      if (!this.flag('z12_slum')) return;
      this.leg.zavtra.crowdAnger(-20); this.bring(Z12_GAIN.slum, 'Сто первый прошёл через служебную калитку');
      this.later(1, 'Тётя Глаша', 'Проходим, не толкаемся. Дышите ровно, тут фонтан, а не конец света. …Господи, красиво-то как.', ARCH);
      this.later(8, EMMA, 'Пять тысяч четыреста девяносто девять… Пять тысяч пятьсот. Всех посчитала, даже младенцев.', ARCH);
    } else if (id === 'zo_lamp1' || id === 'zo_lamp2') {
      this.flag(id.replace('zo_', 'z14_'));
      if (this.f.z14_lamp1 && this.f.z14_lamp2) { for (const q of this.room.players.values()) if (q.inv.stage_lamp) this.room.take(q, 'stage_lamp', q.inv.stage_lamp); this.flag('z14_light'); this.room.giveXp(60, 'Свет на помосте'); this.later(1, NONNA, 'Горят! Как в семьдесят седьмом на репетиции!', STAGE); }
      this.prep();
    } else if (id === 'zo_valve1' || id === 'zo_valve2') this.turn(id);
    else if (id === 'zo_breaker' && this.trouble?.kind === 'flicker') { const T = this.trouble; this.trouble = null; this.unflag('z14_flicker'); this.room.giveXp(40, 'Свет удержали'); this.later(0, 'Клод', 'Держит. Рубильник горячий, но держит.', STAGE); T.then(); }
  }
  /** «Солнце-1»: два вентиля подряд, пока первый держит давление; три оборота. В одиночку первый придерживает Клод */
  private turn(id: string) {
    if (this.f.z14_sun) return;
    const t = this.m.t, gap = this.duo ? SUN_GAP.duo : SUN_GAP.solo, v = this.valve;
    if (!v || v.id === id || t - v.at > gap + 2) { this.valve = { id, at: t }; if (!v || v.id !== id) this.later(0, 'Клод', this.duo ? 'Давление держится семь секунд. Второй вентиль, быстро!' : 'Держу этот. Бегите ко второму, моих сил хватит секунд на двадцать пять.', SUN); return; }
    this.valve = null; const n = Number(this.leg.get('z14_rounds') ?? 0) + 1; this.leg.set('z14_rounds', n);
    if (n < SUN_ROUNDS) { this.later(0.3, 'Пульт «Солнца-1»', `Контур ${n} из ${SUN_ROUNDS} закрыт. ${n === 1 ? 'Давление растёт, продолжайте' : 'Остался последний'}.`, SUN); return; }
    this.flag('z14_sun'); this.leg.zavtra.fixSun(); this.room.giveXp(250, '«Солнце-1» починено');
    this.later(0.5, 'Пульт «Солнца-1»', 'Все три контура закрыты. Полная мощность разрешена.', SUN);
    this.later(5, 'Клод', 'Слышите? Правильно, не слышите. Свист пропал.', SUN); this.room.saveAll();
  }
  private core(p: Player) {
    if (!this.leg.zavtra.takeCore(p)) return;
    this.later(1, 'Клод', 'Код тот же: время, когда всё встало. Внутри ядро памяти. Девять сорок семь, крик и тишина. Вставить его обратно значит выключить Директора.', SUN);
    this.room.saveAll();
  }

  // ——— разговоры ———
  dialogEnd(end: string, sp: Player | undefined): boolean {
    switch (end) {
      case 'z12_text_true': this.flag('z12_text'); return true;
      case 'z12_text_lie': this.flag('z12_text', 'z12_lie'); return true;
      case 'z12_ad': if (this.flag('z12_ad')) { if (this.f.z12_lie) { this.flag('z12_fooled'); this.leg.zavtra.crowdAnger(10); } this.bring(this.f.z12_lie ? Z12_GAIN.lie : Z12_GAIN.ad, 'Объявление на всю долину'); } return true;
      case 'z12_gora_job': this.flag(end); return true;
      case 'z12_list': if (this.flag(end) && sp) this.room.give(sp, { group_list: 1 }, 'Сберкасса Выставки'); return true;
      case 'z12_gora': if (this.flag(end)) { for (const q of this.room.players.values()) if (q.inv.group_list) this.room.take(q, 'group_list', 1); this.bring(Z12_GAIN.gora, 'Торговцы с Горы прошли турникет'); } return true;
      case 'z12_s2': case 'z12_s3': this.flag(end); return true;
      case 'z12_south_gift': case 'z12_south': if (this.flag('z12_south')) { if (end === 'z12_south_gift') { this.flag('z12_gift'); this.leg.zavtra.crowdAnger(-15); } this.bring(Z12_GAIN.south, 'Южане прошли турникет', 90); } return true;
      case 'z12_slum_ok': this.flag(end); return true;
      case 'z12_evl': case 'z12_nyusya': case 'z12_fort': this.million(end); return true;
      case 'z14_nomillion': if (!this.leg.get('z14_ready')) { this.leg.set('z14_ready', true); this.room.giveXp(1500, 'Открытие без миллионного'); this.m.sync(); this.room.saveAll(); } return true;
      case 'z14_light_crew': this.flag('z14_lamp1', 'z14_lamp2', 'z14_light', 'z14_crew'); this.prep(); return true;
      case 'z14_lamps': if (this.flag(end) && sp) this.room.give(sp, { stage_lamp: 2 }, 'Ламповщица Ида'); return true;
      case 'z14_voice_veta': case 'z14_voice_kuz': case 'z14_voice_kuz2': this.flag('z14_voice', end); this.prep(); return true;
      case 'z14_g101': case 'z14_truce': this.flag(end); this.room.saveAll(); return true;
      case 'z14_ring': if (this.flag(end) && sp) this.room.give(sp, { sun_ring: 1 }, 'Мастер Ладыга'); return true;
      case 'z14_begin': this.begin(); return true;
    }
    if (end.startsWith('z14_give_')) { if (sp) this.hand(sp, end.slice(9) as OpeningEnding); return true; }
    return false;
  }
  private prep() { if (this.f.z14_light && this.f.z14_voice) this.flag('z14_start_ok'); this.room.saveAll(); }

  // ——— церемония ———
  private begin() {
    if (this.live || this.f.z14_done || !this.f.z14_start_ok) return;
    const t = this.m.t, f = this.f, has = (q: string) => this.m.knows(q), peace = !!(f.z14_g101 || f.z14_truce);
    this.live = true; this.cue = []; this.pending = null; this.holder = ''; this.trouble = null; this.clearAt = 0;
    this.flag('z14_run', 'z14_guests', f.z14_voice_veta ? 'z14_singer_veta' : 'z14_singer_kuz', ...(peace ? ['z14_guest_101'] : []), ...(this.leg.get('con_attache') === 'foiled' ? ['z14_guest_union'] : []));
    this.later(0, NONNA, 'Внимание! Площадь, тишина! Слово Директору!', STAGE);
    const lines = openingSpeech(has), cut = Math.min(3, lines.length - 1); let at = 5;
    for (const l of lines.slice(0, cut)) { this.later(at, DIR, l, STAGE); at += 7; }
    const song = () => {
      const [who, text] = OPENING_SONG[f.z14_voice_veta ? 'veta' : f.z14_voice_kuz2 ? 'kuz2' : 'kuz'];
      this.flag('z14_song'); text.forEach((l, i) => this.later(1 + i * 6, who, l, STAGE));
      this.at(1 + text.length * 6, () => { this.unflag('z14_song'); this.flag('z14_cut'); this.deadline = this.m.t + DECIDE; this.asked = 0; this.later(0, NONNA, 'Ножницы на подушке. Ну же, товарищи. Двадцать лет ждём.', STAGE); });
    };
    const rest = () => {
      let d = 3; for (const l of lines.slice(cut)) { this.later(d, DIR, l, STAGE); d += 7; }
      this.at(d, () => {
        if (f.z14_sun) { song(); return; }
        this.later(0, 'Клод', 'Свет садится! «Солнце-1» не тянет. Щиток на краю помоста: держите рубильник!', STAGE);
        this.wait('flicker', () => song(), () => { this.flag('z14_dim'); this.later(0, NONNA, 'Ничего, ничего! Споём и в темноте. У кого есть фонарь, поднимите!', STAGE); song(); });
      });
    };
    this.at(at, () => {
      if (peace) { rest(); return; }
      this.later(0, 'Лёха «Гвоздь» Пряхин', 'Праздник, значит? А нас позвать забыли? Мы сами пришли! С арматурой!', STAGE);
      this.later(3, 'Старшина постовых', 'Стоять! Посетители без билетов! Постовые, к бою!', STAGE);
      this.wait('storm', () => { this.flag('z14_guest_101'); this.later(0, 'Лёха «Гвоздь» Пряхин', 'Ладно. Железо на землю, ребята. Стоим, слушаем.', STAGE); rest(); },
        () => { this.leg.zavtra.crowdAnger(25); this.flag('z14_pushed'); this.later(0, 'Старшина постовых', 'Площадь очищена. Продолжайте, товарищ Директор.', STAGE); rest(); });
    });
    void t;
  }
  private at(dt: number, run: () => void) { this.cue.push({ at: this.m.t + dt, run }); }
  private wait(kind: 'storm' | 'flicker', good: () => void, bad: () => void) {
    this.flag(`z14_${kind}`); this.trouble = { kind, until: this.m.t + TROUBLE, then: good };
    const T = this.trouble; this.at(TROUBLE, () => { if (this.trouble !== T) return; this.trouble = null; this.unflag(`z14_${kind}`); bad(); });
  }
  private calm(p: Player) {
    if (this.trouble?.kind !== 'storm') return; const T = this.trouble; this.trouble = null; this.unflag('z14_storm');
    this.room.giveXp(60, 'Драки на площади не было'); this.later(0, p.name, 'Никто ни в кого не стреляет. Они пришли на праздник. Мы их приглашаем.', STAGE); this.at(4, T.then);
  }
  private scene(t: number) {
    for (const c of [...this.cue]) if (t >= c.at) { this.cue.splice(this.cue.indexOf(c), 1); c.run(); }
    if (!this.live) return;
    if (this.holder) { const h = this.room.players.get(this.holder); if (!h || Math.hypot(h.s.x - STAGE[0], h.s.z - STAGE[1]) > 45) { this.holder = ''; this.unflag('z14_scissors'); if (h) this.later(0, NONNA, 'Куда же вы с ножницами! Я их верну на подушку.', STAGE); } }
    if (this.pending && t >= this.pending.at) { this.finish(this.pending.ending); return; }
    if (!this.f.z14_cut || this.pending) return;
    const left = this.deadline - t;
    if (this.asked < 3 && left < DECIDE - 50 * (this.asked + 1)) this.later(0, ...([[NONNA, 'Не торопитесь. Хотя люди стоят, и у бабушки Веры ноги.'], ['Голос из толпы', 'Режьте уже! Или отдайте тому, кто не боится!'], [DIR, 'Товарищи, если никто не решится, я попробую сам. Хотя рук у меня нет.']] as [string, string][])[this.asked++], STAGE);
    if (left <= 0) { this.later(0, NONNA, 'Ох, дайте я. Директор, простите, больше не могу смотреть!', STAGE); this.finish('director'); }
  }
  private take(p: Player) {
    if (!this.f.z14_cut || this.f.z14_scissors) return; this.holder = p.id; this.flag('z14_scissors');
    this.later(0, 'Клод', this.f.z14_guest_101 || this.f.z14_guest_union ? 'Тяжёлые. Режьте сами или отдайте тому, кто стоит рядом.' : 'Тяжёлые. Режьте сами. Или Скарлетт, она уже протянула руку.', STAGE);
  }
  private ribbon(p: Player) {
    if (p.id !== this.holder && !(this.pending?.ending === 'director' && this.pending.by !== p.id)) { this.deny('zo_ribbon', 'Ножницы у напарника: он начнёт, вы поможете'); return; }
    if (this.pending?.ending === 'director' && this.pending.by !== p.id) { this.flag('z14_both'); this.finish('director'); return; }
    this.decide(p, 'director');
  }
  private hand(p: Player, e: OpeningEnding) {
    if (!OPENING_ENDINGS.includes(e) || !this.live) return;
    if (p.id !== this.holder) { this.deny('zo_scissors', 'Ножницы не у вас, а у напарника'); return; }
    this.decide(p, e);
  }
  /** Поступок сделан. Вдвоём у напарника есть несколько секунд, чтобы помочь или решить иначе — один раз туда и один обратно */
  private decide(p: Player, ending: OpeningEnding) {
    if (!this.live || !this.f.z14_cut) return;
    const was = this.pending; if (was && (was.by === p.id || was.changes >= 2)) return;
    this.pending = { ending, by: p.id, at: this.m.t + (this.duo ? WINDOW.duo : WINDOW.solo), changes: (was?.changes ?? 0) + 1 };
    if (this.duo) this.later(0, 'Клод', was ? `${p.name} решает иначе. Площадь затаила дыхание.` : ending === 'director' ? `${p.name} подносит ножницы к ленточке. Напарник может резать вместе.` : `${p.name} делает выбор. Несогласный напарник ещё успеет.`, STAGE);
  }
  private finish(ending: OpeningEnding) {
    this.live = false; this.cue = []; this.pending = null; this.trouble = null; this.holder = '';
    this.unflag('z14_cut', 'z14_scissors', 'z14_flicker', 'z14_storm', 'z14_song'); this.flag('z14_after');
    this.leg.zavtra.openCity(ending); this.outcome();
    if (ending === 'blackout') for (const q of this.room.players.values()) if (q.inv.core_947) this.room.take(q, 'core_947', q.inv.core_947);
    OPENING_AFTER[ending].forEach(([who, text], i) => this.later(1 + i * 6, who, text, [STAGE[0], STAGE[1], 520]));
    this.later(2 + OPENING_AFTER[ending].length * 6, `Финал «Прогресса»: ${ZAVTRA_ENDINGS[ending].title}`, ZAVTRA_ENDINGS[ending].epilogue, [STAGE[0], STAGE[1], 520]);
    if (!this.f.z14_sun && (ending === 'director' || ending === 'families')) this.later(28, 'Клод', 'Свет слишком яркий. «Солнце-1» работает на полную, а кольца в нём прогорели. Неделя, не больше. Вентили на сорок пятом ещё можно закрыть.', [STAGE[0], STAGE[1], 520]);
    this.clearAt = this.m.t + 75; this.room.saveAll();
  }
  /** Бот-проверкам и тестам: идёт ли церемония */
  get on() { return this.live; }
}
