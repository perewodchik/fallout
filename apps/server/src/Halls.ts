// Залы города «Прогресс» (halls.ts): буфеты, вечернее представление «Авроры», рампа, певица «Космоса», приветствие Директора.
// Столы и автоматы открывают окно игры (Towns.complete → legends/Zavtra.ts), двери — обычные сцены Mission.travel.
import { HALLS, HALL_SOUNDS, SHOW_TIME, PS, directorLineForFlags, hallAt, inHalls, isBetween, type HallId, type Interactable } from '@db/shared';
import type { WorldRoom, Player } from './WorldRoom.ts';

/** Что наливают: цена, чем платят, сколько лечит */
const DRINKS: Record<string, { item: 'caps' | 'zavtra_chip'; cost: number; hp: number; who: string; text: string }> = {
  zh_drink_cosmos: { item: 'zavtra_chip', cost: 5, hp: 20, who: 'Официант «Космонавт»', text: 'Коктейль «Мягкая посадка». Пейте через трубочку, скафандр не испачкайте.' },
  zh_drink_aurora: { item: 'zavtra_chip', cost: 5, hp: 20, who: 'Буфетчица', text: 'Сироп с газом, довоенный рецепт. Газ, правда, тоже довоенный.' },
  zh_drink_bar: { item: 'caps', cost: 10, hp: 25, who: 'Барменша Зоя Бетон', text: 'Пей до дна, дна не видно. Следующий.' },
  zh_drink_orbita: { item: 'zavtra_chip', cost: 40, hp: 70, who: 'Метрдотель Эдуард', text: 'Ужин «Лунная дорожка»: бульон, котлета, мороженое. Котлета из настоящей курицы, курицу не спрашивайте.' },
};

export class Halls {
  constructor(private room: WorldRoom) {}
  private next: Partial<Record<HallId, number>> = {};
  private n = 0;
  private greeted = new Map<string, number>();   // герой → день, когда Директор поздоровался
  private acted = new Map<string, number>();     // герой → день выступления у рампы

  private say(h: HallId, who: string, text: string) { const H = HALLS[h]; this.room.fx.push({ k: 'say', who, text, near: [H.cx, (H.z0 + H.z1) / 2, 40] }); }
  private key(p: Player) { return p.heroId || p.name; }
  showOn() { return isBetween(this.room.worldTime, ...SHOW_TIME); }

  update(t: number) {
    const here = new Set<HallId>();
    for (const p of this.room.players.values()) {
      if (!inHalls(p.s.x) || p.ride) continue; const h = hallAt(p.s.x); if (!h) continue; here.add(h.id);
      if (h.id === 'spire' && this.greeted.get(this.key(p)) !== this.room.worldDay) { this.greeted.set(this.key(p), this.room.worldDay); this.say('spire', 'Директор', directorLineForFlags(this.room.legends.flags)); }
    }
    const line = (h: HallId, gap: number, who: string, lines: string[]) => {
      if (!here.has(h)) { delete this.next[h]; return; }
      if (this.next[h] === undefined) { this.next[h] = t + 4; return; }
      if (t < this.next[h]!) return; this.next[h] = t + gap; this.say(h, who, lines[this.n++ % lines.length]);
    };
    line('cosmos', 55, 'Вета Звонарёва', HALL_SOUNDS.veta);
    if (this.showOn()) line('aurora', 28, 'Эраст Вольный', HALL_SOUNDS.erast); else delete this.next.aurora;
  }

  /** Нажали E у точки zh_*. true — обработано здесь */
  use(p: Player, it: Interactable): boolean {
    if (it.id === 'zh_up_sun' && !this.room.mission?.flags.m11_key) { this.deny(it, 'Кнопка 45-го этажа закрыта на ключ'); return true; }
    const d = DRINKS[it.id], r = this.room, m = r.mission;
    if (it.id === 'zh_drink_orbita' && m?.flags.z02_dinner && !m.flags.z02_ate) {   // Z02: ужин за счёт Ларисы Павловны, один раз на весь отряд в зале
      m.flags.z02_ate = true; m.sync();
      for (const q of r.players.values()) if (hallAt(q.s.x)?.id === 'orbita') q.hp = q.maxHp; this.say('orbita', 'Метрдотель Эдуард', 'Лариса Павловна предупредила. Столик у окна, ужин за её счёт. Она тут ни разу не ужинала, между прочим.'); return true;
    }
    if (d) {
      if ((p.inv[d.item] ?? 0) < d.cost) { this.deny(it, d.item === 'caps' ? `Нужно ${d.cost} крышек` : `Нужно ${d.cost} жетонов: их меняют в кассе`); return true; }
      p.inv[d.item] -= d.cost; if (p.inv[d.item] <= 0) delete p.inv[d.item];
      p.hp = Math.min(p.maxHp, p.hp + d.hp); r.sendInv(p); this.say(hallAt(it.x)!.id, d.who, d.text); return true;
    }
    if (it.id === 'zh_ramp') { this.act(p, it); return true; }
    return false;
  }
  private deny(it: Interactable, text: string) { this.room.fx.push({ k: 'deny', id: it.id, text }); }

  /** Выступить у рампы: вечером, раз в день; вдвоём зал платит больше */
  private act(p: Player, it: Interactable) {
    if (!this.showOn()) { this.deny(it, `Зал пуст. Представление с ${SHOW_TIME[0]} до ${SHOW_TIME[1]}`); return; }
    if (this.acted.get(this.key(p)) === this.room.worldDay) { this.deny(it, 'На сегодня публике хватит. Приходите завтра'); return; }
    const duo = [...this.room.players.values()].filter(q => q !== p && q.state === PS.Ok && Math.hypot(q.s.x - it.x, q.s.z - it.z) < 5), chips = duo.length ? 25 : 10;
    this.say('aurora', p.name, HALL_SOUNDS.act[this.n++ % HALL_SOUNDS.act.length]);
    for (const q of [p, ...duo]) { this.acted.set(this.key(q), this.room.worldDay); this.room.give(q, { zavtra_chip: chips }, 'Публика «Авроры»'); }
    this.room.giveXp(duo.length ? 30 : 15, duo.length ? 'Дуэт у рампы' : 'Номер у рампы');
  }
}
