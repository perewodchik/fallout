// Задания города «Прогресс» в мире (решение Р4, docs/locations/progress-v2.md):
// Z10 «Подземный цех» — Лида Воронец, клиника, цех под ней; три развязки: Правило 12, выкуп, рубильник.
// Z05 «Электроипподром» — Ося Каплун и его пульт: подставной забег, Ладыга или Баргузины.
// Z13 «Голос настоящего Лучинского» — после M11: лестница из машинного зала, квартира 58, диктофон, письма Галине (зацепка к главному сюжету).
// Люди, разговоры, вещи — packages/shared/src/legends/progress.ts и halls.ts; журнал — packages/shared/src/quests.ts
import { CHIP_ITEM_ID, HALLS, Z13_RECORDER, hallAt, type Interactable } from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const GLUHAR = 'Старшина цеха Глухарёв', VERA = 'Вера, по рации';

export class ProgressQuests {
  constructor(private m: Mission, private room: WorldRoom) {}
  /** Отложенные реплики: [когда, кто, что, где слышно] */
  private queue: [number, string, string, [number, number, number] | undefined][] = [];

  private flag(id: string) { if (this.m.flags[id]) return false; this.m.flags[id] = true; this.m.sync(); return true; }
  private later(dt: number, who: string, text: string, near?: [number, number, number]) { this.queue.push([this.m.t + dt, who, text, near]); }
  private hallNear(id: 'apt58' | 'tseh'): [number, number, number] { const H = HALLS[id]; return [H.cx, (H.z0 + H.z1) / 2, 30]; }

  update() {
    const t = this.m.t;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const [at, who, text, near] = this.queue[i]; if (t < at) continue;
      this.queue.splice(i, 1); this.room.fx.push({ k: 'say', who, text, ...(near ? { near } : {}) });
    }
    // Z13: впервые вошли в квартиру 58 — шаг задания и тишина вместо гула машинного зала
    if (!this.m.flags.z13_in && [...this.room.players.values()].some(p => hallAt(p.s.x)?.id === 'apt58')) {
      this.flag('z13_in'); this.room.giveXp(20, 'Квартира 58');
      this.later(1.5, 'Клод', 'Часы стоят. Тут все часы стоят, даже наручные на руке у того, кто в кресле.', this.hallNear('apt58'));
    }
  }

  /** Нажали E у точки zq_*. true — обработано */
  use(p: Player, it: Interactable): boolean {
    if (it.id === 'zq_recorder') { this.recorder(); return true; }
    if (it.id === 'zq_letters') { this.letters(); return true; }
    if (it.id === 'zq_breaker') { this.breaker(); return true; }
    return false;
  }

  /** Диктофон: три записи с паузой; голос другой, чем у Директора внизу, — Клод это замечает */
  private recorder() {
    const near = this.hallNear('apt58');
    Z13_RECORDER.forEach((line, i) => this.later(i * 7, 'Голос с диктофона', line, near));
    this.later(Z13_RECORDER.length * 7 + 1, 'Клод', 'Это не тот голос, что внизу в мозаике. Похож, но живой. Директор внизу — запись того, кто сидит в кресле.', near);
    if (this.flag('z13_heard')) this.room.giveXp(30, 'Голос настоящего Лучинского');
  }

  /** Письма: вещь всем в квартире, Вера по рации узнаёт фамилию конструктора ЖИВИЦЫ */
  private letters() {
    if (!this.flag('z13_letters')) return;
    for (const q of this.room.players.values()) if (hallAt(q.s.x)?.id === 'apt58' && !q.inv.galina_letters) this.room.give(q, { galina_letters: 1 }, 'Квартира 58');
    this.room.giveXp(60, 'Письма Галине Лучинской');
    this.later(4, VERA, 'Лучинская? Галина Сергеевна? Так подписаны чертежи ЖИВИЦЫ. Я думала, это просто фамилия на штампе. Выходит, у неё был муж, и он ждал её здесь.');
    this.later(12, VERA, 'Привезите письма ко мне. Если она писала, куда везёт Регулятор, мы узнаем, где искать остальное.');
    this.room.saveAll();
  }

  /** Z10, третья развязка: выключили конвейер — цех встал, всех выгоняют наверх, Костя уходит с толпой. Старшина запомнит */
  private breaker() {
    if (this.m.flags.z10_home) return;
    this.flag('z10_riot'); this.flag('z10_home');
    const near = this.hallNear('tseh');
    this.room.fx.push({ k: 'say', who: GLUHAR, text: 'Кто трогал рубильник?! Стоять! Всем стоять!', near });
    this.later(3, 'Голос из толпы', 'Конвейер встал! Наверх, пока не починили!', near);
    this.later(7, GLUHAR, 'Я вас запомнил. Дирекция всё узнает, а мне за вас отвечать.', near);
    this.room.giveXp(50, 'Цех встал');
  }

  /** Исходы разговоров z10_*. true — обработано */
  dialogEnd(end: string, sp: Player | undefined): boolean {
    switch (end) {
      case 'z10_job': this.flag('z10_job'); return true;
      case 'z13_dir': if (this.flag('z13_dir')) this.room.giveXp(25, 'Директор узнал почерк'); return true;
      case 'z10_rule12': this.flag('z10_rule12'); return true;
      case 'z10_rule': this.flag('z10_rule'); this.flag('z10_home'); this.room.giveXp(80, 'Правило двенадцать'); return true;
      case 'z10_buy': this.flag('z10_buy'); this.flag('z10_home'); this.room.giveXp(40, 'Костя выкуплен'); return true;
      case 'z10_paid':
        if (!this.flag('z10_paid')) return true;
        if (sp) this.room.give(sp, { caps: 40, stim: 1 }, 'Лида Воронец');
        this.room.giveXp(40, 'Костя дома'); this.room.saveAll(); return true;
      // Z05 «Электроипподром»: Ося со своим пультом. Сам забег и доля Оси — legends/Zavtra.ts (osyaPayday)
      case 'z05_deal': if (this.flag('z05_deal') && sp) this.room.give(sp, { [CHIP_ITEM_ID]: 100 }, 'Ося Каплун'); return true;
      case 'z05_law': return this.z05('z05_law', 'law', 100, 'Приёмник снят', sp, 0);
      case 'z05_nina': return this.z05('z05_nina', 'nina', 60, 'Ося сдан Баргузиным', sp, 400);
    }
    return false;
  }

  /** Z05: дело закрыто без подставного забега. Ладыга снимает приёмник; Ирина Баргузина платит, а Ося уходит в цех */
  private z05(f: string, val: string, xp: number, why: string, sp: Player | undefined, chips: number) {
    if (this.m.flags.z05_done) return true;
    this.flag(f); this.flag('z05_done'); this.room.legends.set('race_fixed', val);
    if (sp && chips) this.room.give(sp, { [CHIP_ITEM_ID]: chips }, 'Ирина Баргузина');
    this.room.giveXp(xp, why);
    if (val === 'nina') this.later(5, 'Голос из динамика', 'Букмекер Каплун, пройдите к служебному лифту клиники. Букмекер Каплун.');
    this.room.saveAll(); return true;
  }
}
