// Аттракционы Парка Чудес: касса и колесо обозрения, карусель с лошадками, качели, машинки электродрома, тир. Седок сидит на стуле системы Chairs
// (как за пианино), только стул едет: его место в каждый миг — parkSeat(код, время сервера). Клиент считает то же по своему
// времени (apps/client/src/PlateauPark.tsx), поэтому вдвоём кабины и лошадки совпадают. Данные — packages/shared/src/legends/plateauPark.ts
import { PS, HORSES, PLATEAU_X0, parkDark, parkClock, WHEEL_BROKEN, WHEEL_FARE, cabinAtDeck, nextCabin, horse, ELECTRO, ELECTRO_GATE, electroCar, TIR_SHOTS, TIR_FARE, TIR_DAILY_LIMIT, TIR_PRIZES, tirHit, type Interactable, type Chair } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';

const TICKET = 'zavtra_wheel_ticket', CHIP = 'zavtra_chip';
/** Что говорит кассирша колеса: по кругу */
const KASSA_LINES = ['Один оборот — вся Выставка как на ладони. Не раскачивать!', 'Кабины четыре и девять не предлагать: на ремонте с открытия.', 'Сверху видно Сто первый? Видно. Не смотрите туда, смотрите на Шпиль.', 'Билет отрывают у двери. Детям до шести — с родителями.'];

/** Что говорит тирщица по числу попаданий (0…5) */
const TIR_LINES = [
  'Мимо всех. Мушку не трогайте, она так и стоит.',
  'Одна утка. Утка довольна, вы — не очень.',
  'Две из пяти. На приз — от трёх и выше.',
  'Три из пяти! Неплохо — жетон за пульки возвращаю.',
  'Четыре из пяти! Меткий глаз — держите два жетона.',
  'Пять из пяти! Главный приз — плюшевый медведь и три жетона, берите, пока не передумала!',
];

export class ParkRides {
  private said = 0;
  /** Число игр в тире на жителя за текущий игровой день: ключ `${day}:${heroKey}` (#197) */
  private tirPlays = new Map<string, number>();
  constructor(private room: WorldRoom) {}
  private tirKey(p: Player) { return `${this.room.worldDay}:${p.heroId || p.name}`; }
  get dark() { return parkDark(k => this.room.legends.get(k)); }
  /** Время аттракционов, с: то же, что у клиента (тики сервера); без тока — стоит */
  get t() { return parkClock(this.room.now() / 1000, this.dark); }
  private deny(id: string, text: string) { this.room.fx.push({ k: 'deny', id, text }); }
  private taken(code: string) { return this.room.chairs.seated().some(c => c.park === code); }
  private seat(p: Player, code: string) {
    if (p.state !== PS.Ok || p.carrying || p.ride || p.carriedBy || this.room.garage.of(p.id) || this.room.chairs.of(p.id)) return false;
    const c: Chair = { x: p.s.x, z: p.s.z, yaw: 0, h: 0.45, park: code }; p.use = null; this.room.chairs.put(p.id, c); return true;
  }

  /** Нажали E у точки парка. true — обработано */
  use(p: Player, it: Interactable): boolean {
    const isCarousel = it.id === 'zp_carousel' || it.id.startsWith('zp_carousel_');
    if ((it.id === 'zp_wheel' || isCarousel || it.id === 'zp_electro') && this.dark) { this.deny(it.id, 'Аттракцион стоит: тока нет'); return true; }
    if (it.id === 'zp_wheel_kassa') {
      if ((p.inv[TICKET] ?? 0) > 0) { this.deny(it.id, 'Билет уже есть — наверх по лесенке, к двери кабины'); return true; }
      if ((p.inv[CHIP] ?? 0) < WHEEL_FARE) { this.deny(it.id, `Билет — ${WHEEL_FARE} жетона Выставки. Крышки здесь не берут`); return true; }
      p.inv[CHIP] -= WHEEL_FARE; if (p.inv[CHIP] <= 0) delete p.inv[CHIP]; p.inv[TICKET] = 1; this.room.sendInv(p);
      this.room.fx.push({ k: 'say', who: 'Кассирша колеса', text: KASSA_LINES[this.said++ % KASSA_LINES.length], near: [it.x, it.z, 14] });
      return true;
    }
    if (it.id === 'zp_wheel') {
      if ((p.inv[TICKET] ?? 0) < 1) { this.deny(it.id, `Без билета не сажают: касса внизу у лесенки, ${WHEEL_FARE} жетона`); return true; }
      const t = this.t, i = cabinAtDeck(t);
      if (i < 0 || WHEEL_BROKEN.includes(i)) { const n = nextCabin(t); this.deny(it.id, `Кабина подойдёт через ${Math.max(1, Math.ceil(n.s))} с`); return true; }
      const j = [0, 1].find(k => !this.taken(`w:${i}:${k}`)); if (j === undefined) { this.deny(it.id, 'В кабине уже двое — следующая'); return true; }
      if (this.seat(p, `w:${i}:${j}`)) { p.inv[TICKET] -= 1; if (p.inv[TICKET] <= 0) delete p.inv[TICKET]; this.room.sendInv(p); }
      return true;
    }
    if (isCarousel) {
      // ближайшая к игроку свободная лошадка (#196: посадка с любой стороны платформы)
      const t = this.t, gx = p.s.x - PLATEAU_X0, gz = p.s.z;
      const free = Array.from({ length: HORSES }, (_, i) => i).filter(i => !this.taken(`c:${i}`)).sort((a, b) => { const A = horse(a, t), B = horse(b, t); return Math.hypot(A.x - gx, A.z - gz) - Math.hypot(B.x - gx, B.z - gz); });
      if (!free.length) { this.deny(it.id, 'Все лошадки заняты'); return true; }
      this.seat(p, `c:${free[0]}`); return true;
    }
    if (it.id === 'zp_electro') {
      // ближайшая к калитке свободная машинка; сеанс идёт или стоит — садятся в любую
      const t = this.t, [gx, gz] = ELECTRO_GATE;
      const free = Array.from({ length: ELECTRO.n }, (_, i) => i).filter(i => !this.taken(`e:${i}`)).sort((a, b) => { const A = electroCar(a, t), B = electroCar(b, t); return Math.hypot(A.x - gx, A.z - gz) - Math.hypot(B.x - gx, B.z - gz); });
      if (!free.length) { this.deny(it.id, 'Все машинки заняты — ждите сеанса'); return true; }
      this.seat(p, `e:${free[0]}`); return true;
    }
    if (it.id === 'zp_tir') {
      const key = this.tirKey(p), played = this.tirPlays.get(key) ?? 0;
      if (played >= TIR_DAILY_LIMIT) {
        this.deny(it.id, `Лимит тира на сегодня исчерпан (${TIR_DAILY_LIMIT} из ${TIR_DAILY_LIMIT} игр). Тирщица: «Пульки казённые — приходите завтра!»`);
        return true;
      }
      if ((p.inv[CHIP] ?? 0) < TIR_FARE) { this.deny(it.id, `Пять пулек — ${TIR_FARE} жетон Выставки. Крышки тирщица не берёт`); return true; }
      p.inv[CHIP] -= TIR_FARE; if (p.inv[CHIP] <= 0) delete p.inv[CHIP];
      this.tirPlays.set(key, played + 1);
      const hits = Array.from({ length: TIR_SHOTS }, () => Math.random() < tirHit(this.dark) ? 1 : 0).reduce((a: number, b: number) => a + b, 0);
      const prize = TIR_PRIZES[hits] ?? 0;
      if (prize > 0) p.inv[CHIP] = (p.inv[CHIP] ?? 0) + prize;
      if (hits === TIR_SHOTS) p.inv.zavtra_bear = (p.inv.zavtra_bear ?? 0) + 1;
      this.room.sendInv(p);
      const left = TIR_DAILY_LIMIT - (played + 1);
      const leftNote = left > 0 ? ` (осталось игр сегодня: ${left} из ${TIR_DAILY_LIMIT})` : ' (лимит на сегодня исчерпан — приходите завтра)';
      this.room.fx.push({ k: 'say', who: 'Тирщица', text: (this.dark ? 'Утки без тока стоят — стреляйте по стоячим. ' : '') + TIR_LINES[hits] + leftNote, near: [it.x, it.z, 14] });
      return true;
    }
    if (it.id === 'zp_swing') {
      const s = [0, 1].find(k => !this.taken(`s:${k}`)); if (s === undefined) { this.deny(it.id, 'Обе качели заняты'); return true; }
      this.seat(p, `s:${s}`); return true;
    }
    return false;
  }
}
