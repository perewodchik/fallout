// Z01 «Входной билет»: пять способов попасть за Арку, каждый — на своём месте. Люди, точки и тексты — packages/shared/src/legends/entry.ts,
// вид — apps/client/src/Entry.tsx, журнал — quests.ts (z01). Первый вход и подарки Выставки — Zavtra.enterCity
import { PIPE_EYE, PIPE_IN, PLATEAU, PLATEAU_X0, PS, TURNSTILE_PASSES, WEAPONS, inPlateau, insideExpo, type EntryRoute, type Interactable } from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

interface Stash { inv: Record<string, number>; mags: Record<string, number> }
const who = (p: Player) => p.heroId || p.name;
const stashKey = (p: Player) => `zn_stash_${who(p)}`, wallKey = (p: Player) => `zn_wall_${who(p)}`;
const PIPE: [number, number, number] = [PLATEAU_X0 + PIPE_IN[0], PIPE_IN[1], 45], ARCH: [number, number, number] = [PLATEAU_X0, 112, 45];
const PYATAK = 'Пятак', STAR = 'Старшина Кнутов';
const FAKE = ['press_blank', 'press_stamp', 'press_photo'] as const;

export class Entry {
  constructor(private m: Mission, private room: WorldRoom) {}
  private get f() { return this.m.flags; }
  private get leg() { return this.room.legends; }
  private queue: [number, string, string, [number, number, number]][] = [];
  private beamAt = 0; private next = 0; private guard = new Map<string, number>();

  private flag(...ids: string[]) { let n = 0; for (const id of ids) if (!this.f[id]) { this.f[id] = true; n++; } if (n) this.m.sync(); return n > 0; }
  private unflag(...ids: string[]) { let n = 0; for (const id of ids) if (this.f[id]) { this.f[id] = false; n++; } if (n) this.m.sync(); }
  private later(dt: number, name: string, text: string, near: [number, number, number]) { this.queue.push([this.m.t + dt, name, text, near]); }
  private deny(id: string, text: string) { this.room.fx.push({ k: 'deny', id, text }); }
  private long(p: Player) { return Object.keys(WEAPONS).filter(w => WEAPONS[w].hands === 2 && (p.inv[w] ?? 0) > 0); }
  private stash(p: Player): Stash | null { const raw = this.leg.get(stashKey(p)); if (typeof raw !== 'string' || !raw) return null; try { return JSON.parse(raw) as Stash; } catch { return null; } }
  private has(p: Player) { return TURNSTILE_PASSES.some(id => (p.inv[id] ?? 0) > 0); }
  /** Пролез под стеной и билета так и не купил */
  ticketless(p: Player) { return !!this.leg.get(wallKey(p)) && !this.has(p); }

  update() {
    const t = this.m.t;
    for (let i = this.queue.length - 1; i >= 0; i--) { const [at, name, text, near] = this.queue[i]; if (t < at) continue; this.queue.splice(i, 1); this.room.fx.push({ k: 'say', who: name, text, near }); }
    if (t < this.next) return; this.next = t + 0.25;
    const ps = [...this.room.players.values()].filter(p => p.state === PS.Ok && inPlateau(p.s.x));
    // дело начинается само, когда отряд увидел Арку: город и есть повод
    if (!this.f.z01_seen && !this.leg.get('zavtra_entered') && ps.some(p => p.s.z > PLATEAU.wall.z1 && Math.hypot(p.s.x - PLATEAU_X0, p.s.z - 118) < 45)) {
      this.flag('z01_seen'); this.later(1, STAR, 'Подходим по одному! Билеты в кассе, длинное оружие в камеру хранения. У кого ни билета, ни совести, тем в очередь направо.', ARCH);
      this.later(8, 'Клод', 'Стена, касса, старшина. И мальчишка у трубы машет нам рукой. По-моему, вход тут не один.', ARCH);
    }
    // прожектор водит лучом, только пока у трубы кто-то есть
    if (this.f.z01_pipe && ps.some(p => Math.hypot(p.s.x - PIPE[0], p.s.z - PIPE[1]) < 45)) {
      if (t >= this.beamAt) { const lit = !this.f.zn_beam; this.beamAt = t + (lit ? PIPE_EYE.lit : PIPE_EYE.away); if (lit) this.flag('zn_beam'); else this.unflag('zn_beam'); }
    }
    // постовые у Арки изнутри узнают безбилетных; без билета подходить к ним близко не стоит
    for (const p of ps) {
      if (!this.ticketless(p) || !insideExpo(p.s.x, p.s.z) || p.ride) { this.guard.delete(p.id); continue; }
      const near = [-9, 9].some(x => Math.hypot(p.s.x - PLATEAU_X0 - x, p.s.z - 104) < 6.5); if (!near) { this.guard.delete(p.id); continue; }
      const was = this.guard.get(p.id); if (was === undefined) { this.guard.set(p.id, t); this.room.fx.push({ k: 'say', who: 'Постовой ПС-4', text: `Товарищ ${p.name}, ваш билет? Ищу вас в списке. Ищу. Ищу.`, near: ARCH }); continue; }
      if (t - was < 7) continue;
      this.guard.delete(p.id); this.leg.set(wallKey(p), ''); this.m.teleport(p, [PLATEAU_X0 - 3.6, PLATEAU.wall.z1 + 6]);
      this.room.fx.push({ k: 'say', who: 'Постовой ПС-4', text: 'В списке не найдены. Выход прямо, касса слева. Приходите ещё, товарищ!', near: ARCH });
    }
  }

  use(p: Player, it: Interactable): boolean {
    const t = this.m.t;
    if (it.id === 'zn_cans') {
      if (!this.f.zn_beam) { this.deny(it.id, 'Прожектор и так смотрит в сторону. Лезьте!'); return true; }
      this.unflag('zn_beam'); this.beamAt = t + PIPE_EYE.cans; this.room.fx.push({ k: 'say', who: 'Голос со стены', text: 'Кто там гремит? Стоять! …Кошка, что ли.', near: PIPE }); return true;
    }
    if (it.id === 'zn_pipe') {
      if (!this.f.z01_pipe) { this.deny(it.id, 'Решётка на месте. Пятак рядом ухмыляется: он знает, где она отходит'); return true; }
      if (this.f.zn_beam) { this.caught(p, it); return true; }
      this.leg.set(wallKey(p), this.has(p) ? '' : 'yes'); this.m.travel(p, it); return true;
    }
    if (it.id === 'zn_hatch') { this.leg.set(wallKey(p), ''); this.m.travel(p, it); return true; }
    if (it.id === 'zn_barrel') { if (!this.long(p).length) { this.deny(it.id, 'Прятать нечего: пистолет Арка пропускает и так'); return true; } return false; }
    if (it.id === 'zn_keg') { if (!this.stash(p)) { this.deny(it.id, 'В двойном дне пусто. Стволы прячут внизу, у Раисы'); return true; } return false; }
    return false;
  }
  private caught(p: Player, it: Interactable) {
    const fine = Math.min(40, p.inv.caps ?? 0); if (fine) this.room.take(p, 'caps', fine);
    this.deny(it.id, fine ? `Прожектор поймал вас у решётки. Штраф ${fine} крышек` : 'Прожектор поймал вас у решётки. Взять с вас нечего');
    this.room.fx.push({ k: 'say', who: 'Голос со стены', text: 'Труба для воды, а не для граждан! Отойти от решётки!', near: PIPE });
    if (!this.f.z01_tip) { this.flag('z01_tip'); this.later(4, PYATAK, 'Я же говорил: сначала посветит, потом уйдёт. Потом лезть! Или банками гремите.', PIPE); }
  }
  complete(p: Player, id: string) {
    if (id === 'zn_barrel') {
      const box = this.stash(p) ?? { inv: {}, mags: {} }, long = this.long(p); if (!long.length) return;
      for (const w of long) {
        box.inv[w] = (box.inv[w] ?? 0) + p.inv[w]; const mag = p.weapon === w ? p.ammo : p.mags[w]; if (mag) box.mags[w] = (box.mags[w] ?? 0) + mag;
        if (p.weapon === w) { p.weapon = ''; p.ammo = 0; p.holstered = false; } delete p.mags[w]; delete p.inv[w];
      }
      this.leg.set(stashKey(p), JSON.stringify(box)); this.room.sendInv(p); this.room.saveAll();
      this.room.fx.push({ k: 'say', who: 'Квасница Раиса', text: 'Гремит что-то. Это лёд гремит. Лёд, говорю!', near: [p.s.x, p.s.z, 25] });
    }
    if (id === 'zn_keg') {
      const box = this.stash(p); if (!box) return; this.leg.set(stashKey(p), '');
      for (const [w, n] of Object.entries(box.mags)) p.mags[w] = (p.mags[w] ?? 0) + n;
      this.room.give(p, box.inv, 'Двойное дно'); this.leg.set('zavtra_weapon_smuggled', true); this.way('parts');
      this.room.fx.push({ k: 'say', who: 'Клод', text: 'Затвор, ствол, приклад. И кружка кваса. Кружка лишняя, остальное совпало.', near: [p.s.x, p.s.z, 25] }); this.room.saveAll();
    }
  }
  /** Каким способом вошли: по нему узнают Старшина, счётчица и достижение «Безбилетник» */
  way(route: EntryRoute) { if (this.f[`z01_by_${route}`]) return; this.flag(`z01_by_${route}`); this.leg.set('zavtra_entry_route', route); }
  /** Прошли сквозь турникет */
  through(p: Player) {
    const route: EntryRoute = (p.inv.press_pass ?? 0) > 0 ? 'press' : this.stash(p) ? 'parts' : (p.inv.zavtra_ticket ?? 0) > 0 || !this.has(p) && !this.m.towns.m11.on ? 'ticket' : (p.inv.mission_list ?? 0) > 0 || this.m.towns.m11.on ? 'invite' : 'guest';
    this.leg.set(wallKey(p), ''); this.enter(route);
  }
  private enter(route: EntryRoute) { if (route !== 'parts') this.way(route); else this.leg.set('zavtra_entry_route', route); this.leg.zavtra.enterCity(route); }
  /** Сцена перехода дошла до середины: из трубы вылез — значит, вошёл */
  arrive(p: Player, it: Interactable) {
    if (it.id !== 'zn_pipe') return; const first = !this.f.z01_by_wall; this.enter('wall');
    if (first) this.later(3, 'Клод', 'Мы за депо трамваев. Билета нет. Мимо постовых у Арки лучше не гулять, а в казино нас спросят.', [p.s.x, p.s.z, 30]);
  }

  dialogEnd(end: string, sp: Player | undefined): boolean {
    const all = () => [...this.room.players.values()], item = (id: string, from: string) => { if (sp) this.room.give(sp, { [id]: 1 }, from); };
    const drop = (id: string) => { for (const q of all()) if (q.inv[id]) this.room.take(q, id, q.inv[id]); };
    switch (end) {
      case 'z01_fine': if (sp) this.room.legends.zavtra.payFine(sp); break;
      case 'z01_blank': if (this.flag('z01_blank')) item('press_blank', 'Старьёвщик Мотя'); break;
      case 'z01_stamp': if (this.flag('z01_stamp')) item('press_stamp', 'Шинник Гриня'); break;
      case 'z01_photo': if (this.flag('z01_photo')) item('press_photo', 'Студент Ярик'); break;
      case 'z01_press': case 'z01_press_truth':
        if (!this.flag('z01_press', end)) break; FAKE.forEach(drop); this.room.reward({ press_pass: 1 }, STAR); this.room.giveXp(60, 'Удостоверение «Правды Завтра»');
        if (end === 'z01_press_truth') { this.leg.zavtra.crowdAnger(-5); this.later(3, STAR, 'Про хлеб… У меня у самого тёща за стеной.', ARCH); } break;
      case 'z01_burn': this.unflag('z01_blank', 'z01_stamp', 'z01_fake'); drop('press_blank'); drop('press_stamp'); break;
      case 'z01_barrel': this.flag('z01_barrel'); break;
      case 'z01_pipe': if (this.flag('z01_pipe', 'zn_beam')) this.beamAt = this.m.t + 6; break;
      case 'z01_list': if (this.flag('z01_list')) { this.room.reward({ mission_list: 1 }, 'Лейтенант Охрименко'); item('union_packet', 'Лейтенант Охрименко'); } break;
      case 'z01_packet': case 'z01_packet_sold':
        if (!all().some(q => q.inv.union_packet)) { this.later(1, 'Клод', 'Пакета с собой нет. Он у того, кто его брал.', [sp?.s.x ?? 0, sp?.s.z ?? 0, 30]); break; }
        if (!this.flag(end)) break; drop('union_packet'); this.room.reward({ zavtra_chip: end === 'z01_packet' ? 40 : 150 }, end === 'z01_packet' ? 'Ростислав Прядко' : 'Илья Баргузин'); this.room.giveXp(end === 'z01_packet' ? 80 : 20, end === 'z01_packet' ? 'Пакет дошёл целым' : 'Пакет продан'); break;
      case 'z01_late': if (sp) { this.room.give(sp, { zavtra_ticket: 1 }, 'Счётчица Эмма Карловна'); this.leg.set(wallKey(sp), ''); this.leg.zavtra.addVisitors(1, 'Билет задним числом'); } break;
      default: return false;
    }
    if (FAKE.every((_, i) => this.f[['z01_blank', 'z01_stamp', 'z01_photo'][i]]) && !this.f.z01_press && this.flag('z01_fake')) this.later(2, 'Клод', 'Бланк, печать, лицо. Склеил. Старшина Кнутов у турникетов проверит, и вопросы он любит.', [sp?.s.x ?? 0, sp?.s.z ?? 0, 30]);
    this.room.saveAll(); return true;
  }
}
