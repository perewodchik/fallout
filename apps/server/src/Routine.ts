// Мир, который не знает, что умер (А3): расписание старого мира (сирена в полдень, разбрызгиватели, гараж, ТВ,
// фонари, светофор) и три довоенных робота (Почтарь, Газонокос, Жезл). Документ — docs/systems/old-world-routine.md
import { ENEMIES, ES, PS, S, INTERACT, ROUTINES, MAILBOXES, POSTMAN_BOOTH, MOWER_RECT, TRAFFIC_POS, LETTERS, TV_NEWS_LINES, SIREN_VILLAGER_LINES,
  isBetween, parseHHMM, trafficState, levelAt, type Interactable, type MsgRoutine, type RoutineKind } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import { valueOf } from './Mission.ts';

const DT = 1 / 30;

export class Routine {
  /** Секунды до окончания активных событий расписания */
  sirenT = 0;
  sprinklersT = 0;
  garageT = 0;
  tvT = 0;
  lampsOn = false;
  /** Какие id расписания уже сработали в какой игровой день (чтобы сирена звучала ровно раз в сутки) */
  private firedDay = new Map<string, number>();
  private lastMin = -1;
  private tvLineIdx = 0;
  private tvLineT = 0;
  private klodCommented = false;
  /** Почта: id ящика → id письма */
  mailbox = new Map<string, string>();
  /** Прочитанные отрядом письма */
  readLetters = new Set<string>();
  /** Маршруты роботов */
  private postIdx = 1;
  private postPause = 0;
  private mowerRow = 0;
  private mowerDir = 1;
  private mowerAllyT = 0;
  private mowerOverheatDay = -1;
  private mowerHitCd = new Map<string | number, number>();
  private fineCd = new Map<string, number>();
  private trafficChaseT = 0;
  private trafficTargetCar = -1;
  private trafficFreezeCd = 0;
  private botsSpawned = false;

  constructor(private room: WorldRoom) {
    // в начале игры в нескольких ящиках уже лежат старые письма
    this.mailbox.set('mailbox_17', LETTERS[0].id);
    this.mailbox.set('mailbox_14', LETTERS[3].id);
    this.mailbox.set('mailbox_12', LETTERS[5].id);
  }

  private emit(kind: RoutineKind, active: boolean, left?: number, text?: string) {
    const m: MsgRoutine = { kind, active, ...(left !== undefined ? { left } : {}), ...(text ? { text } : {}) };
    this.room.broadcast('routine', m);
  }

  /** Отправить текущее состояние расписания вошедшему игроку */
  sendSync(send: (type: string, data: unknown) => void) {
    if (this.sirenT > 0) send('routine', { kind: 'siren', active: true, left: Math.ceil(this.sirenT) } satisfies MsgRoutine);
    if (this.sprinklersT > 0) send('routine', { kind: 'sprinklers', active: true, left: Math.ceil(this.sprinklersT) } satisfies MsgRoutine);
    if (this.garageT > 0) send('routine', { kind: 'garage', active: true, left: Math.ceil(this.garageT) } satisfies MsgRoutine);
    if (this.tvT > 0) send('routine', { kind: 'tv', active: true, left: Math.ceil(this.tvT) } satisfies MsgRoutine);
    if (this.lampsOn) send('routine', { kind: 'lamps', active: true } satisfies MsgRoutine);
    if (this.readLetters.size) send('letters', { ids: [...this.readLetters] });
  }

  private hasSurface() {
    for (const p of this.room.players.values()) if (levelAt(p.s.x) === 4) return true;
    return false;
  }

  /** Часы перевели скачком (отладка, загрузка сохранения): события, через которые перескочили, не запускаем —
   *  иначе «time 15» с утра включал полуденную сирену, и только что вызванный гуль замирал на минуту. */
  clockJumped() { this.lastMin = Math.floor(this.room.worldTime); }

  /** Принудительно запустить сирену (также удобно для отладки/тестов) */
  startSiren(sec = 60) {
    this.sirenT = sec;
    this.emit('siren', true, sec);
    const m = this.room.mission;
    if (m && this.hasSurface()) {
      m.say('Сирена', 'Вой сирены гражданской обороны прокатывается по всей долине…');
      if (!this.klodCommented && this.room.klod) {
        this.klodCommented = true;
        m.say('Клод', 'Расписание соблюдается. Похвально и бессмысленно.');
      } else {
        m.say('Житель', SIREN_VILLAGER_LINES[Math.floor(Math.random() * SIREN_VILLAGER_LINES.length)]);
      }
    }
  }

  spawnBots() {
    if (this.botsSpawned || !this.room.mission || this.room.mission.stage < S.light) return;
    this.botsSpawned = true;
    const f = this.room.mission.flags;
    if (!f.postman_broken && !this.bot('postman')) {
      const e = this.room.spawnAt(ENEMIES.postman, POSTMAN_BOOTH[0], POSTMAN_BOOTH[1]);
      e.tag = 'civil';
    }
    if (!f.mower_broken && !this.bot('mower')) {
      const e = this.room.spawnAt(ENEMIES.mower, MOWER_RECT.x0 + 2, MOWER_RECT.z0 + 1);
      e.tag = 'civil';
    }
    if (!f.traffic_broken && !this.bot('traffic_bot')) {
      const e = this.room.spawnAt(ENEMIES.traffic_bot, TRAFFIC_POS[0], TRAFFIC_POS[1]);
      e.tag = 'civil';
    }
  }

  bot(id: 'postman' | 'mower' | 'traffic_bot'): Enemy | undefined {
    return this.room.enemies.find(e => e.def.id === id && e.state !== ES.Dead);
  }

  update() {
    const r = this.room;
    if (!r.players.size) return;
    this.spawnBots();

    // таймеры активных событий
    if (this.sirenT > 0) { this.sirenT = Math.max(0, this.sirenT - DT); if (this.sirenT === 0) this.emit('siren', false); }
    if (this.sprinklersT > 0) { this.sprinklersT = Math.max(0, this.sprinklersT - DT); if (this.sprinklersT === 0) this.emit('sprinklers', false); }
    if (this.garageT > 0) { this.garageT = Math.max(0, this.garageT - DT); if (this.garageT === 0) this.emit('garage', false); }
    if (this.tvT > 0) {
      this.tvT = Math.max(0, this.tvT - DT);
      if ((this.tvLineT -= DT) <= 0 && this.tvLineIdx < TV_NEWS_LINES.length) {
        this.tvLineT = 14;
        const near12 = [...r.players.values()].some(p => Math.hypot(p.s.x - 430, p.s.z - 80) < 16);
        if (near12) r.mission?.say('Телевизор', TV_NEWS_LINES[this.tvLineIdx]);
        this.tvLineIdx++;
      }
      if (this.tvT === 0) this.emit('tv', false);
    }

    // ночные фонари: горят 20:00–06:00
    const wantLamps = isBetween(r.worldTime, '20:00', '06:00');
    if (wantLamps !== this.lampsOn) { this.lampsOn = wantLamps; this.emit('lamps', wantLamps); }

    // проверка расписания раз в игровую минуту
    const curMin = Math.floor(r.worldTime);
    if (curMin !== this.lastMin) {
      const prev = this.lastMin;
      this.lastMin = curMin;
      for (const rt of ROUTINES) {
        if (rt.kind === 'lamps') continue;
        const target = parseHHMM(rt.at);
        const crossed = prev < 0 ? curMin === target : prev < curMin ? (target > prev && target <= curMin) : (target > prev || target <= curMin);
        if (crossed && this.firedDay.get(rt.id) !== r.worldDay) {
          this.firedDay.set(rt.id, r.worldDay);
          if (rt.kind === 'siren') this.startSiren(rt.duration);
          else if (rt.kind === 'sprinklers') { this.sprinklersT = rt.duration; this.emit('sprinklers', true, rt.duration); }
          else if (rt.kind === 'garage') { this.garageT = rt.duration; this.emit('garage', true, rt.duration); }
          else if (rt.kind === 'tv') { this.tvT = rt.duration; this.tvLineIdx = 0; this.tvLineT = 0.5; this.emit('tv', true, rt.duration); }
        }
      }
    }

    this.updateBots();
  }

  private updateBots() {
    this.updatePostman();
    this.updateMower();
    this.updateTrafficBot();
    // обновляем позиции точек взаимодействия для подвижных роботов
    for (const [bid, iid] of [['postman', 'bot_postman'], ['mower', 'bot_mower'], ['traffic_bot', 'bot_traffic']] as const) {
      const b = this.bot(bid), it = INTERACT.find(i => i.id === iid);
      if (it) { if (b) { it.x = b.x; it.z = b.z; } else { it.x = it.z = -9999; } }
    }
  }

  private updatePostman() {
    const e = this.bot('postman'); if (!e) return;
    const r = this.room, working = isBetween(r.worldTime, '08:00', '17:00');
    if (this.postPause > 0) { this.postPause -= DT; e.state = ES.Idle; return; }
    const target = working ? MAILBOXES[this.postIdx % MAILBOXES.length] : null;
    const [tx, tz] = target ? [target.x, target.z] : POSTMAN_BOOTH;
    const d = Math.hypot(tx - e.x, tz - e.z);
    if (d < 0.7) {
      e.state = ES.Idle;
      if (target) {
        // кладёт письмо в ящик и делает паузу
        const l = LETTERS[(r.worldDay + this.postIdx) % LETTERS.length];
        this.mailbox.set(target.id, l.id);
        this.postIdx = (this.postIdx + 1) % MAILBOXES.length;
        if (this.postIdx === 0) this.postIdx = 1;
        this.postPause = 3.5;
      }
      return;
    }
    e.yaw = Math.atan2(tx - e.x, tz - e.z);
    r.moveEnemy(e, tx, tz, e.def.speed);
    e.state = ES.Chase;
  }

  private updateMower() {
    const e = this.bot('mower'); if (!e) return;
    const r = this.room;
    // взломанный Газонокос («Режим живой изгороди»): 60 с рубит врагов, затем перегревается до следующего дня
    if (e.ally) {
      if ((this.mowerAllyT -= DT) <= 0) {
        e.ally = false;
        this.mowerOverheatDay = r.worldDay;
        r.mission?.say('Газонокос', 'ПЕРЕГРЕВ НОЖА. Отдых до завтра. Газон — лицо вашего дома!');
      }
      return;
    }
    const working = isBetween(r.worldTime, '09:00', '15:00') && this.mowerOverheatDay !== r.worldDay;
    if (!working) { e.state = ES.Idle; return; }
    const zRow = MOWER_RECT.z0 + 1 + (this.mowerRow % 4) * 2;
    const tx = this.mowerDir > 0 ? MOWER_RECT.x1 - 1 : MOWER_RECT.x0 + 1;
    if (Math.hypot(tx - e.x, zRow - e.z) < 0.7) {
      this.mowerDir = -this.mowerDir;
      this.mowerRow = (this.mowerRow + 1) % 4;
    }
    e.yaw = Math.atan2(tx - e.x, zRow - e.z);
    r.moveEnemy(e, tx, zRow, e.def.speed);
    e.state = ES.Chase;

    // всё, что стоит на полосе (гули и игроки), получает 15 урона по ногам
    const now = r.now();
    for (const o of r.enemies) {
      if (o === e || o.state === ES.Dead || o.def.civil) continue;
      if (Math.hypot(o.x - e.x, o.z - e.z) < 1.25 && now - (this.mowerHitCd.get(o.id) ?? -9999) > 1200) {
        this.mowerHitCd.set(o.id, now);
        o.hp -= e.def.dmg;
        o.stun = Math.max(o.stun, 0.25);
        if (o.hp <= 0) { o.hp = 0; o.state = ES.Dead; o.t = 8; r.dropLoot(o); }
      }
    }
    for (const p of r.players.values()) {
      if (p.state !== PS.Ok || Math.hypot(p.s.x - e.x, p.s.z - e.z) >= 1.15) continue;
      if (now - (this.mowerHitCd.get(p.id) ?? -9999) > 1200) {
        this.mowerHitCd.set(p.id, now);
        r.hurt(p, e.def.dmg, e.id);
      }
    }
  }

  private updateTrafficBot() {
    const e = this.bot('traffic_bot'); if (!e) return;
    const r = this.room;
    const worldSec = r.now() / 1000;
    const light = trafficState(worldSec);

    // взломанный Жезл («Особый режим»): свистком останавливает врагов у перекрёстка на 3 с
    if (r.mission?.flags.traffic_hacked) {
      if (this.trafficFreezeCd > 0) this.trafficFreezeCd -= DT;
      else {
        let stopped = false;
        for (const o of r.enemies) {
          if (o === e || o.state === ES.Dead || o.def.civil || o.ally) continue;
          if (Math.hypot(o.x - TRAFFIC_POS[0], o.z - TRAFFIC_POS[1]) < 22) { o.stun = Math.max(o.stun, 3); stopped = true; }
        }
        if (stopped) { this.trafficFreezeCd = 8; r.mission.say('Регулировщик Жезл', 'Свисток! Граждане нарушители, стоять на месте!'); }
      }
    }

    // проверяем машины, пересекающие перекрёсток на красный
    for (const c of r.garage.cars) {
      if (c.gone || !c.seats[0]) continue;
      const driver = r.players.get(c.seats[0]); if (!driver) continue;
      const d = Math.hypot(c.s.x - TRAFFIC_POS[0], c.s.z - TRAFFIC_POS[1]);
      const speed = Math.hypot(c.s.vx, c.s.vz);
      const lastFine = this.fineCd.get(driver.id) ?? -99999;
      if (d < 5.5 && speed > 1.5 && r.now() - lastFine > 15000) {
        const knownOffender = (driver.inv.prewar_fine ?? 0) >= 5;
        if (light === 'red' || knownOffender) {
          this.fineCd.set(driver.id, r.now());
          this.trafficChaseT = 5;
          this.trafficTargetCar = c.id;
          r.give(driver, { prewar_fine: 1 }, 'Регулировщик Жезл');
          r.mission?.say('Регулировщик Жезл', knownOffender
            ? 'Фью-ю-ю! Опять вы! Злостный нарушитель — квитанция на 25 долларов!'
            : 'Фью-ю-ю! Проезд на красный! Распишитесь в квитанции — штраф 25 довоенных долларов.');
        }
      }
    }

    // погоня до 30 м или возврат на пост
    if (this.trafficChaseT > 0) {
      this.trafficChaseT -= DT;
      const car = r.garage.cars.find(c => c.id === this.trafficTargetCar);
      if (car && Math.hypot(car.s.x - TRAFFIC_POS[0], car.s.z - TRAFFIC_POS[1]) < 30) {
        e.yaw = Math.atan2(car.s.x - e.x, car.s.z - e.z);
        r.moveEnemy(e, car.s.x, car.s.z, e.def.speed);
        e.state = ES.Chase;
        return;
      }
      this.trafficChaseT = 0;
    }
    const dHome = Math.hypot(TRAFFIC_POS[0] - e.x, TRAFFIC_POS[1] - e.z);
    if (dHome > 0.6) {
      e.yaw = Math.atan2(TRAFFIC_POS[0] - e.x, TRAFFIC_POS[1] - e.z);
      r.moveEnemy(e, TRAFFIC_POS[0], TRAFFIC_POS[1], e.def.speed * 0.6);
      e.state = ES.Chase;
    } else {
      e.state = ES.Idle;
      e.yaw = Math.sin(worldSec * 0.6) * 0.5;
    }
  }

  /** Взаимодействие (E) с почтовыми ящиками и гражданскими роботами */
  use(p: Player, it: Interactable): boolean {
    const r = this.room;
    if (it.id.startsWith('mailbox_')) {
      p.use = { id: it.id, t: 0, hold: it.hold, how: 'Открыть ящик' };
      return true;
    }
    if (it.id === 'bot_postman' || it.id === 'bot_mower' || it.id === 'bot_traffic') {
      const m = r.mission!;
      const meth = m.method(p, it);
      if (!meth) {
        const [sk, req] = it.skill!;
        r.fx.push({ k: 'deny', id: it.id, text: `Нужно: ${sk} ${req} (у ${p.name} — ${valueOf(p, sk)})` });
        return true;
      }
      if (it.hack && meth.how && !it.fallback?.label.includes(meth.how)) {
        m.openHack(p, it);
        return true;
      }
      p.use = { id: it.id, t: 0, hold: meth.hold, how: meth.how };
      return true;
    }
    return false;
  }

  complete(p: Player, it: Interactable, how: string): boolean {
    const r = this.room, m = r.mission!;
    if (it.id.startsWith('mailbox_')) {
      // взломанный Почтарь доставляет хлам/компоненты из ящика у шоссе прямо на склад базы «Атом-Ойл»
      if (it.id === 'mailbox_hw' && m.flags.postman_hacked) {
        m.say('Почтарь', 'Переадресация активна: почта и посылки уходят на склад базы «Атом-Ойл».');
      }
      const lid = this.mailbox.get(it.id);
      if (!lid) { m.say(p.name, 'Ящик пуст. Почтарь ещё не дошёл.'); return true; }
      const letter = LETTERS.find(l => l.id === lid) ?? LETTERS[0];
      this.mailbox.delete(it.id);
      this.readLetters.add(letter.id);
      if (!p.inv.prewar_letter) r.give(p, { prewar_letter: 1 }, 'почтовый ящик');
      r.broadcast('letters', { ids: [...this.readLetters] });
      m.say(`Письмо: ${letter.title}`, letter.body);
      return true;
    }
    if (it.id === 'bot_postman') {
      if (how.startsWith('Наука')) {
        m.flags.postman_hacked = true;
        r.giveXp(30, 'Взлом Почтаря');
        m.say('Почтарь', 'Адресат изменён: база «Атом-Ойл». Посылки будут доставлены в целости!');
        m.sync();
      } else {
        const l = LETTERS[Math.floor(Math.random() * LETTERS.length)];
        this.readLetters.add(l.id);
        if (!p.inv.prewar_letter) r.give(p, { prewar_letter: 1 }, 'Почтарь');
        r.broadcast('letters', { ids: [...this.readLetters] });
        m.say('Почтарь', `«Распишитесь в получении, гражданин!» (${l.title}: ${l.body})`);
      }
      return true;
    }
    if (it.id === 'bot_mower') {
      const b = this.bot('mower');
      if (b) {
        b.ally = true; b.owner = p.id; this.mowerAllyT = 60;
        r.giveXp(25, 'Взлом Газонокоса');
        m.say('Газонокос', 'РЕЖИМ ЖИВОЙ ИЗГОРОДИ АКТИВИРОВАН! Газон — лицо вашего дома!');
      }
      return true;
    }
    if (it.id === 'bot_traffic') {
      if (how.startsWith('Наука')) {
        m.flags.traffic_hacked = true;
        r.giveXp(35, 'Взлом Жезла');
        m.say('Регулировщик Жезл', 'Особый режим! Нарушители на перекрёстке будут остановлены свистком.');
        m.sync();
      } else {
        if (!(p.inv.prewar_fine > 0)) { m.say('Регулировщик Жезл', 'Нарушений за вами не числится. Счастливого пути, гражданин!'); return true; }
        const sp = valueOf(p, 'Красноречие');
        if (sp >= 35) {
          r.take(p, 'prewar_fine', 1);
          m.say('Регулировщик Жезл', 'Скорая помощь?! Приношу извинения, гражданин! Квитанция аннулирована.');
        } else {
          m.say('Регулировщик Жезл', `Правила едины для всех! (Нужно Красноречие 35, у вас ${sp}).`);
        }
      }
      return true;
    }
    return false;
  }

  onEnemyKilled(e: Enemy) {
    const m = this.room.mission; if (!m) return;
    if (e.def.id === 'postman') { m.flags.postman_broken = true; m.say('Пустошь', 'Почтарь затих. Письма в Солнечные Холмы больше не придут.'); m.sync(); }
    if (e.def.id === 'mower') { m.flags.mower_broken = true; m.sync(); }
    if (e.def.id === 'traffic_bot') {
      m.flags.traffic_broken = true;
      m.say('Слух', 'Король Покрышек узнал про Жезла: «Так делать нельзя». У Колеса выставили лишних часовых.');
      this.room.spawnAt(ENEMIES.raider_rifle, 355, -8).tag = 'wild:wheel_gate';
      this.room.spawnAt(ENEMIES.raider_smg, 355, 8).tag = 'wild:wheel_gate';
      m.sync();
    }
  }
}
