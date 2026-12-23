// Чутьё лагерных врагов: спокоен → насторожен → бой → поиск → вернулся. Только для стоящих лагерем (метки wild:, job:, den):
// волны, погони и засады сценария знают, куда идут, их не трогаем. Мирные лагеря решают сами (Towns): сюда приходит уже враждебная цель.
import { ES, levelAt } from '@db/shared';
import type { Enemy, Target, WorldRoom } from './WorldRoom.ts';

const DT = 1 / 30;
export const SENSE = {
  /** заметил: столько секунд разглядывает, прежде чем в бой; ближе near — сразу */ notice: 0.6, near: 12,
  /** шаги за стеной слышны */ steps: 5,
  /** потерял из виду: столько ещё идёт по пятам, потом ищет */ lost: 3.5, search: [15, 25] as const,
  /** крик своим: видят — дальше, за стеной — ближе */ shout: 18, muffled: 9,
  /** выстрел: за стеной слышно на эту долю */ wall: 0.5,
  /** шум: сколько идёт проверять */ check: 14,
};
export type Mood = 'calm' | 'wary' | 'fight' | 'search';
export interface Mind { mood: Mood; t: number; /** последнее место цели или шума */ at: [number, number]; go: [number, number]; pause: number; sees: boolean; look: number; notice: number; away: boolean; lost: number; stuck: number }
const LINES = {
  wary: ['Слышал?', 'Кто там?', 'Пойду гляну.', 'Эй, кто ходит?', 'Опять ветер… или нет.'],
  fight: ['Вон они!', 'Чужие! К оружию!', 'Вижу! Бей!', 'Гости! Сюда!'],
  search: ['Где они?', 'Только что тут были!', 'Обойди слева!', 'Далеко не ушли.'],
  mates: ['У меня пусто!', 'И тут никого.', 'Смотри за ящиками.', 'Чисто!'],
  home: ['Показалось.', 'Ушли. И ладно.', 'Хватит бегать, по местам.'],
};
export class Senses {
  private saidAt = new Map<string, number>();
  constructor(private room: WorldRoom) {}
  /** У кого есть чутьё */
  has(e: Enemy) { return /^(wild:|job:|den$)/.test(e.tag) && !e.def.static && !e.def.prey && !e.ally && !e.def.civil && !e.passive && !e.leaving; }
  mind(e: Enemy): Mind { return e.mind ??= { mood: 'calm', t: 0, at: [e.x, e.z], go: [e.x, e.z], pause: 0, sees: false, look: Math.random() * 0.2, notice: 0, away: false, lost: 0, stuck: 0 }; }
  /** Биты для снимка: 16 — насторожен, 32 — ищет */
  flags(e: Enemy) { const m = e.mind?.mood; return e.state === ES.Dead || e.passive ? 0 : m === 'wary' ? 16 : m === 'search' ? 32 : 0; }
  private shout(e: Enemy, kind: keyof typeof LINES, gap = 3) {
    const now = this.room.now() / 1000, key = `${e.tag}|${kind}`; if (now - (this.saidAt.get(key) ?? -99) < gap) return; this.saidAt.set(key, now);
    const l = LINES[kind]; this.room.fx.push({ k: 'shout', eid: e.id, mood: kind === 'mates' ? 'search' : kind, text: e.def.human ? l[Math.floor(Math.random() * l.length)] : '' });
  }
  /** Шум в точке: слышит, если не в бою — идёт проверить */
  hear(e: Enemy, x: number, z: number, r: number) {
    const d = Math.hypot(e.x - x, e.z - z); if (levelAt(e.x) !== levelAt(x) || d > r || d > r * SENSE.wall && !this.room.los(e.x, e.z, x, z)) return false;
    const m = this.mind(e); if (m.mood === 'fight') return true;
    if (m.mood === 'search') { m.at = m.go = [x, z]; m.pause = 0; return true; }
    if (m.mood === 'calm') { m.notice = 0; this.shout(e, 'wary'); } m.mood = 'wary'; m.t = SENSE.check; m.at = [x, z]; m.pause = 0.5; m.stuck = 0; return true;
  }
  /** В бой: знает, где цель; крик поднимает соседей, но не весь лагерь через стены */
  rouse(e: Enemy, x: number, z: number, loud = true) {
    const m = this.mind(e); m.at = [x, z]; m.lost = 0; e.alert = Math.max(e.alert, 8); if (m.mood === 'fight') return; m.mood = 'fight'; m.away = true; if (!loud) return; this.shout(e, 'fight');
    for (const o of this.room.enemies) {
      if (o === e || o.tag !== e.tag || o.state === ES.Dead || !this.has(o)) continue; const d = Math.hypot(o.x - e.x, o.z - e.z);
      if (d < SENSE.muffled || d < SENSE.shout && this.room.los(e.x, e.z, o.x, o.z)) this.rouse(o, x, z, false); else if (d < 30) this.hear(o, e.x, e.z, 60);
    }
  }
  /** Ход. true — враг занят делом сам (идёт проверять, ищет, возвращается); false — обычный бой с целью tgt */
  step(e: Enemy, tgt: Target | null, dist: number): boolean {
    const m = this.mind(e), r = this.room;
    if ((m.look -= DT) <= 0) { m.look = 0.2; m.sees = !!tgt && r.los(e.x, e.z, tgt.s.x, tgt.s.z); }
    if (!tgt) m.sees = false;
    // подняли сценарием (тревога в лагере, ворота) — сразу в бой, без разглядывания
    if (m.mood === 'calm' && e.alert > 0 && tgt) this.rouse(e, tgt.s.x, tgt.s.z, false);
    if (m.mood === 'fight') {
      if (tgt && m.sees) { m.lost = 0; m.at = [tgt.s.x, tgt.s.z]; }
      else if (tgt && r.enemies.some(o => o !== e && o.tag === e.tag && o.state !== ES.Dead && o.mind?.mood === 'fight' && o.mind.sees && Math.hypot(o.x - e.x, o.z - e.z) < 25)) { m.lost = 0; m.at = [tgt.s.x, tgt.s.z]; }   // свой видит — кричит, где
      else m.lost += DT;
      if (tgt && m.lost < SENSE.lost) return false;
      m.mood = 'search'; m.t = SENSE.search[0] + Math.random() * (SENSE.search[1] - SENSE.search[0]); m.go = [...m.at]; m.pause = 0; m.stuck = 0; e.alert = 0; this.shout(e, 'search', 1);
    }
    e.target = ''; if (e.state === ES.Attack) e.state = ES.Chase;
    if (tgt && m.sees) {   // увидел: вблизи и при поиске — сразу, издали — секунду разглядывает
      m.notice += DT * (dist < SENSE.near || m.mood === 'search' ? 9 : 1); e.yaw = Math.atan2(tgt.s.x - e.x, tgt.s.z - e.z);
      if (m.notice >= SENSE.notice) { m.notice = 0; this.rouse(e, tgt.s.x, tgt.s.z); return false; }
      if (m.mood === 'calm') { m.mood = 'wary'; m.t = SENSE.check; m.stuck = 0; this.shout(e, 'wary'); } m.at = [tgt.s.x, tgt.s.z]; m.pause = 0.6; e.state = ES.Idle; return true;
    }
    m.notice = Math.max(0, m.notice - DT * 0.5);
    if (m.mood === 'calm') {
      if (tgt && dist < SENSE.steps && !(('crouch' in tgt) && tgt.crouch)) { this.hear(e, tgt.s.x, tgt.s.z, 60); return true; }
      e.state = ES.Idle; if (!m.away) return true;
      const [hx, hz] = e.home; if (this.walk(e, m, hx, hz, 0.5, 1.2) || (m.stuck > 4)) { m.away = false; if (m.stuck > 4) e.home = [e.x, e.z]; m.stuck = 0; } return true;
    }
    m.t -= DT; m.away = true;
    if (m.pause > 0) { m.pause -= DT; e.state = ES.Idle; if (m.mood === 'wary') e.yaw = Math.atan2(m.at[0] - e.x, m.at[1] - e.z); else e.yaw += Math.sin(m.pause * 2.2 + e.id) * 1.3 * DT; }
    else if (m.mood === 'wary') { if (this.walk(e, m, m.at[0], m.at[1], 0.55, 1.5) || m.stuck > 2) { m.t = Math.min(m.t, 3); m.pause = 9; m.at = [e.x + Math.sin(e.yaw + 1.2) * 5, e.z + Math.cos(e.yaw + 1.2) * 5]; } }
    else if (this.walk(e, m, m.go[0], m.go[1], 0.75, 1) || m.stuck > 1.2) {   // дошёл — осмотрелся, новая точка вокруг последнего места
      m.stuck = 0; m.pause = 0.8 + Math.random() * 1.4; const a = Math.random() * Math.PI * 2, k = 3 + Math.random() * 6; m.go = [m.at[0] + Math.sin(a) * k, m.at[1] + Math.cos(a) * k]; if (Math.random() < 0.4) this.shout(e, 'mates', 4);
    }
    if (m.t <= 0) { if (m.mood === 'search') this.shout(e, 'home', 0.5); m.mood = 'calm'; m.notice = 0; m.pause = 0; m.stuck = 0; e.alert = 0; e.state = ES.Idle; }
    return true;
  }
  private walk(e: Enemy, m: Mind, x: number, z: number, k: number, stop: number) {
    if (Math.hypot(x - e.x, z - e.z) < stop) return true;
    const way = this.room.base.walk(e, x, z), [wx, wz] = way && !way.busy ? way.to : this.room.waypoint(e, x, z), x0 = e.x, z0 = e.z; this.room.moveEnemy(e, wx, wz, e.def.speed * k);
    m.stuck = Math.hypot(e.x - x0, e.z - z0) < e.def.speed * k * DT * 0.3 ? m.stuck + DT : Math.max(0, m.stuck - DT); e.state = ES.Chase; e.yaw = Math.atan2(wx - e.x, wz - e.z); return false;
  }
}
