// Задание L01 «Тишина над Изделием» (M6.5 П3): пути А (обезвредить), Б (взорвать с голосованием),
// В («Солнце-2» через плёнку Зотова и разводку питания), Г (10 дней бездействия).
// Документ: docs/missions/l01-silence-over-izdelie.md
import {
  L01, SUN2_POWER_PUZZLE, placeAt, skillValue,
  type MsgBlowVote,
} from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Legends } from './Legends.ts';

export class L01Quest {
  vote: { initiator: string; votes: Record<string, 'yes' | 'no' | null> } | null = null;

  constructor(private room: WorldRoom, private leg: Legends) {
    // Регистрируем обработчики отложенных эффектов Пути Г и выплат Пути В
    leg.onEffect('l01_expire', () => this.onExpire());
    leg.onEffect('l01_sun_pay', (e) => {
      const left = Number(e.payload?.left ?? 0);
      for (const p of this.room.players.values()) this.room.give(p, { caps: L01.sunCapsChunk }, 'Посёлок «Изделие» (доля «Солнца-2»)');
      if (left > 1) {
        this.leg.scheduleIn('l01_sun_pay', L01.sunPayoutDays, 0, {
          kind: 'l01_sun_pay',
          payload: { left: left - 1 },
          say: { who: 'Изделие', text: `Из посёлка «Изделие» передали долю за свет «Солнца-2»: +${L01.sunCapsChunk} крышек.` },
        });
      }
    });
  }

  /** Как только кто-то впервые входит в Изделие — запускается 10-дневный таймер Пути Г */
  ensureTimer() {
    const leg = this.room.legends;
    if (leg.get('izdelie_bomb') || leg.get('l01_started')) return;
    leg.set('l01_started', true);
    leg.set('izdelie_bomb', 'sleep');
    leg.set('l01_days_left', L01.expireDays);
    leg.scheduleIn('l01_warn', L01.warnDays, 0, {
      say: { who: 'DJ Кривой Лёня', text: 'Говорят, в Изделии гость с подарком. Не люблю такие подарки. Кто рядом — загляните к воронке!' },
    });
    leg.scheduleIn('l01_expire', L01.expireDays, 0, {
      kind: 'l01_expire',
    });
  }

  private cancelTimers() {
    this.room.legends.cancel('l01_warn');
    this.room.legends.cancel('l01_expire');
    if (this.room.legends.get('l01_days_left') !== 0) this.room.legends.set('l01_days_left', 0);
  }

  /** Обновить остаток игровых дней до развязки L01 для журнала и браслета */
  syncDaysLeft() {
    const leg = this.room.legends;
    if (!leg.get('l01_started')) return;
    const state = leg.get('izdelie_bomb');
    if (state === 'dead' || state === 'blown' || state === 'sun') {
      if (leg.get('l01_days_left') !== 0) leg.set('l01_days_left', 0);
      return;
    }
    const eff = leg.delayed.find(e => e.id === 'l01_expire');
    if (!eff) return;
    const rem = Math.max(0, Math.ceil((eff.atDay - this.room.worldDay) + (eff.atMin - this.room.worldTime) / 1440));
    if (leg.get('l01_days_left') !== rem) leg.set('l01_days_left', rem);
  }

  /** Проверка входа в Изделие (вызывается из тика) */
  checkEntry() {
    if (this.room.legends.get('l01_started')) { this.syncDaysLeft(); return; }
    for (const p of this.room.players.values()) {
      if (placeAt(p.s.x, p.s.z)?.id === 'izdelie') { this.ensureTimer(); return; }
    }
  }

  /** Лучший релевантный навык (Взрывчатка или Наука) среди игроков рядом */
  bestDefuseSkill(): number {
    let best = 0;
    for (const p of this.room.players.values()) {
      best = Math.max(best, skillValue(p.profile, 'Взрывчатка'), skillValue(p.profile, 'Наука'));
    }
    return best;
  }

  /** Путь А: запустить мини-игру «Обезвреживание вдвоём» */
  startDefuse(p: Player, seed?: number): boolean {
    const leg = this.room.legends;
    const state = leg.get('izdelie_bomb');
    if (state === 'dead' || state === 'blown' || state === 'sun') {
      this.room.fx.push({ k: 'deny', id: 'l01', text: 'Судьба «Изделия № 7» уже решена' });
      return false;
    }
    if (!leg.get('izdelie_permit')) {
      this.room.fx.push({ k: 'deny', id: 'l01', text: 'Нужен допуск шерифа Лаптева (или сначала поговорите с ним)' });
      return false;
    }
    const hasBoard = !!(p.inv.yolka_board || leg.get('izdelie_board'));
    const req = hasBoard ? L01.skillWithBoard : L01.skillBase;
    const sk = this.bestDefuseSkill();
    if (sk < req) {
      this.room.fx.push({ k: 'deny', id: 'l01', text: `Нужна Взрывчатка или Наука ${req} (лучший в отряде — ${sk})${hasBoard ? '' : '; плата Ёлки снизит порог до 30'}` });
      return false;
    }
    return this.room.legends.defuse.start({
      id: 'l01_bomb',
      mode: 'defuse',
      tech: p,
      seed,
      onWin: () => this.completePathA(),
      onFail: () => {
        this.room.mission?.say('Изделие № 7', 'Взрыватель снова заклинило в последний миг! Посёлок в панике — шериф поднимает ополчение!');
        this.room.mission?.towns.setWanted('izdelie', 'Шериф Лаптев');
      },
    });
  }

  private completePathA() {
    this.cancelTimers();
    const r = this.room, leg = r.legends;
    leg.set('izdelie_bomb', 'dead');
    r.giveXp(L01.xp, '«Изделие № 7» обезврежено');
    for (const p of r.players.values()) {
      r.give(p, { caps: L01.defuseCaps, steady_hand: 1, ...(!p.inv.reactor_card ? { reactor_card: 1 } : {}) }, 'Шериф Лаптев');
    }
    r.mission?.say('Шериф Лаптев', 'Тишина. Настоящая тишина над Изделием! Вот триста крышек и жетон «Твёрдая рука». В отсеке ещё лежала старая карта «Солнца-2» — берите.');
    r.mission?.say('Брат Фитиль', 'Вы убили бога… Свидетели Воронки этого не забудут.');
    leg.scheduleIn('l01_witness_raid', L01.raidDays, 0, {
      setFlags: { witnesses_hostile: true },
      say: { who: 'Пустошь', text: 'Свидетели Воронки объявили отряду войну за убийство «Изделия № 7».' },
    });
  }

  /** Путь Б: голосование отряда перед подрывом посёлка (необратимо!) */
  startBlowVote(p: Player): boolean {
    const leg = this.room.legends;
    const state = leg.get('izdelie_bomb');
    if (state === 'dead' || state === 'blown' || state === 'sun') return false;
    const votes: Record<string, 'yes' | 'no' | null> = {};
    for (const pl of this.room.players.values()) votes[pl.id] = pl.id === p.id && this.room.players.size > 1 ? 'yes' : null;   // в одиночку — то же окно вопросом «точно?»: посёлок не вернуть
    this.vote = { initiator: p.id, votes };
    this.broadcastVote();
    return true;
  }

  /** Кто-то вышел: его голос не ждём; ушёл тот, кто предложил, — голосование снято */
  dropVoter(id: string) {
    if (!this.vote || !(id in this.vote.votes)) return;
    delete this.vote.votes[id];
    const left = Object.entries(this.vote.votes);
    if (id === this.vote.initiator || !left.length) { this.vote = null; this.broadcastVote(); return; }
    if (left.every(([, v]) => v === 'yes')) { const p = this.room.players.get(this.vote.initiator); this.vote = null; this.broadcastVote(); if (p) this.startArm(p); return; }
    this.broadcastVote();
  }

  castBlowVote(p: Player, yes: boolean, seed?: number) {
    if (!this.vote || !(p.id in this.vote.votes)) return;
    if (!yes) {
      this.vote = null;
      this.broadcastVote();
      this.room.mission?.say('Брат Фитиль', `${p.name} струсил… Ничего, я найду в долине того, у кого не дрогнет рука.`);
      return;
    }
    this.vote.votes[p.id] = 'yes';
    const allYes = Object.values(this.vote.votes).every(v => v === 'yes');
    if (allYes) {
      const init = this.room.players.get(this.vote.initiator) ?? p;
      this.vote = null;
      this.broadcastVote();
      this.startArm(init, seed);
    } else {
      this.broadcastVote();
    }
  }

  private startArm(p: Player, seed?: number): boolean {
    return this.room.legends.defuse.start({
      id: 'l01_arm',
      mode: 'arm',
      tech: p,
      seed,
      onWin: () => this.completePathB(),
      onFail: () => {
        this.room.mission?.say('Брат Фитиль', 'Провода перепутали! Убирайтесь, пока ополчение не сбежалось!');
        this.room.mission?.towns.setWanted('izdelie', 'Шериф Лаптев');
      },
    });
  }

  private completePathB() {
    this.cancelTimers();
    const r = this.room, leg = r.legends;
    leg.setMany({ izdelie_bomb: 'blown', witnesses_ally: true });
    r.fx.push({ k: 'boom', x: 750, y: 2, z: -18, by: 'l01', hits: 0 });
    r.giveXp(L01.xp, '«Изделие № 7» взорвано');
    for (const p of r.players.values()) {
      r.give(p, { caps: L01.blowCaps, light_robe: 1 }, 'Свидетели Воронки');
    }
    r.mission?.say('DJ Кривой Лёня', '…[30 секунд тишины в эфире]… Посёлка Изделие больше нет. Ставлю песню про дом.');
  }

  /** Путь В: запустить мини-игру «Разводка питания» у люка «Солнце-2» */
  startSunPower(p: Player): boolean {
    const leg = this.room.legends;
    const state = leg.get('izdelie_bomb');
    if (state === 'blown' || state === 'sun') {
      this.room.fx.push({ k: 'deny', id: 'iz_hatch', text: state === 'sun' ? '«Солнце-2» уже работает!' : 'Подвал завален взрывом.' });
      return false;
    }
    if (!p.inv.reactor_card) {
      this.room.fx.push({ k: 'deny', id: 'iz_hatch', text: 'Нужен пропуск «Солнце-2» (почините плёнку Зотова или обезвредьте бомбу)' });
      return false;
    }
    return this.room.legends.power.start(
      SUN2_POWER_PUZZLE,
      () => this.completePathV(),
      () => { this.room.mission?.say('Пульт «Солнце-2»', 'Сработала защита по времени. Попробуйте развести нагрузку заново.'); },
    );
  }

  private completePathV() {
    this.cancelTimers();
    const r = this.room, leg = r.legends;
    leg.setMany({ izdelie_bomb: 'sun', sun2_keycard: true });
    r.giveXp(L01.xp, 'Зажгли «Солнце-2»');
    for (const p of r.players.values()) {
      r.give(p, { caps: L01.sunCapsChunk }, 'Посёлок «Изделие»');
    }
    // Отложенные выплаты от растущего посёлка (по 80 крышек каждые 2 дня)
    leg.scheduleIn('l01_sun_pay', L01.sunPayoutDays, 0, {
      kind: 'l01_sun_pay',
      payload: { left: L01.sunPayoutCount - 1 },
      say: { who: 'Изделие', text: `Из посёлка «Изделие» передали долю за свет «Солнца-2»: +${L01.sunCapsChunk} крышек.` },
    });
    r.mission?.say('Мастер Ёлка', 'ГОРИТ!! Четыреста вольт по всей улице! Зотов был гений — и вы тоже!');
    r.mission?.say('Сестра Мирра', 'Тёплый свет… Может, это и есть чудо, которого мы ждали.');
  }

  /** Путь Г: прошло 10 игровых дней без решения */
  private onExpire() {
    const leg = this.room.legends;
    const state = leg.get('izdelie_bomb');
    if (state && state !== 'sleep') return;
    leg.setMany({ izdelie_bomb: 'blown', izdelie_expired: true });
    this.room.mission?.say('DJ Кривой Лёня', 'Срочно: над Изделием встал столб дыма. Фитиль нашёл другого помощника, пока долина молчала…');
  }

  voteMsg(): MsgBlowVote {
    return this.vote
      ? { open: true, initiator: this.vote.initiator, votes: { ...this.vote.votes } }
      : { open: false, initiator: '', votes: {} };
  }

  broadcastVote() { this.room.broadcast('blowvote', this.voteMsg()); }
}
