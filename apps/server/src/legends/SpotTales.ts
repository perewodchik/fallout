// Истории малых мест (packages/shared/src/legends/spotTales.ts): шаги, расчёт, мирные гули «Звёздочки» и Гавани, прогноз бури.
import { ES, OKO_NIGHTS, TALES, TALE_CALM, levelAt, stepOpen, taleReady, SPOT_WILD, PLACE_WILD, type Interactable, type Tale, type TaleStep } from '@db/shared';
import type { Mission } from '../Mission.ts';
import type { Enemy, Player, WorldRoom } from '../WorldRoom.ts';

const DT = 1 / 30, STEP_XP = 20;
const stepOf = new Map<string, [Tale, TaleStep]>(TALES.flatMap(t => t.steps.map((s): [string, [Tale, TaleStep]] => [s.id, [t, s]])));
const FOES = TALES.flatMap(t => t.steps.filter(s => s.foes).map((s): [Tale, TaleStep] => [t, s]));
const HOME = new Map([...SPOT_WILD, ...PLACE_WILD].map(g => [g.id, g.at]));
export class SpotTales {
  private tick = 0;
  /** Кто и в какой день уже брал ежедневное: огурцы, газировку, звёзды */
  private daily = new Map<string, number>();
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags; }
  /** Раз в игровой день на игрока; true — можно */
  private once(p: Player, what: string) { const k = `${p.heroId || p.id}:${what}`; if (this.daily.get(k) === this.r.worldDay) return false; this.daily.set(k, this.r.worldDay); return true; }
  private dark() { const h = this.r.worldTime / 60; return h >= 21 || h < 5; }

  /** Нажали E: null — не наше (разговор, поездка), строка — отказ, '' — начали */
  use(p: Player, it: Interactable): string | null {
    if (it.npc || it.to) return null;
    const st = stepOf.get(it.id);
    if (st) {
      const [t, s] = st;
      if (!stepOpen(s, this.f)) { const need = t.steps.find(q => s.after!.split(',').includes(q.id) && !this.f[q.id])!; return `Сначала: ${need.goal[0].toLowerCase()}${need.goal.slice(1)}`; }
      if (s.night && !this.dark()) return 'Днём видно только солнце. Приходите после девяти вечера';
      if (s.take && Object.entries(s.take).some(([k, n]) => (p.inv[k] ?? 0) < n)) return s.lack ?? 'Не хватает деталей';
    }
    if (it.id === 'pl_ferma_crop' && this.daily.get(`${p.heroId || p.id}:crop`) === this.r.worldDay) return 'Новые огурцы будут завтра';
    if (it.id === 'pl_oko_look' && !this.dark()) return 'Днём видно только солнце. Приходите после девяти вечера';
    p.use = { id: it.id, t: 0, hold: it.hold, how: it.name }; return '';
  }
  complete(p: Player, id: string) {
    const st = stepOf.get(id), f = this.f;
    if (st) {
      const [t, s] = st; if (f[id] || !f[`${t.id}_open`] || !stepOpen(s, f)) return;
      for (const [k, n] of Object.entries(s.take ?? {})) { if ((p.inv[k] ?? 0) < n) return; }
      for (const [k, n] of Object.entries(s.take ?? {})) this.r.take(p, k, n);
      this.done(t, s, p.name); return;
    }
    if (id === 'pl_ferma_crop' && this.once(p, 'crop')) this.r.give(p, { pickles: 1 }, 'грядка');
    if (id === 'pl_oko_look') this.m.say(p.name, OKO_NIGHTS[this.r.worldDay % OKO_NIGHTS.length]);
    if (id === 'pl_zep_ring') this.r.fx.push({ k: 'ding', n: 'blue' });
  }
  private done(t: Tale, s: TaleStep, by: string) {
    this.f[s.id] = true; this.r.giveXp(STEP_XP, t.title);
    if (s.say) this.m.say(s.say[0] || by, s.say[1]);
    if (s.id === 'pl_kino_start') this.calm('s_kino');
    if (s.id === 'pl_school_bell') this.r.fx.push({ k: 'ding', n: 'thin' });
    this.m.sync(); this.r.saveAll();
  }
  /** Конец разговора: взялись, рассчитались, поставили табличку, попросили газировку */
  dialogEnd(end: string, sp: Player | undefined) {
    const f = this.f, t = TALES.find(q => end === `${q.id}_open` || end === `${q.id}_done`);
    if (t && end.endsWith('_open')) { if (f[end]) return; f[end] = true; this.m.sync(); this.r.saveAll(); this.foes(); return; }
    if (t) {
      if (f[end] || !f[`${t.id}_open`] || !taleReady(t, f)) return;
      f[end] = true; this.r.reward(t.pay, t.from); this.r.giveXp(t.xp, t.title); if (t.id === 'pl_harbor') this.calm('harbor'); this.m.sync(); this.r.saveAll(); return;
    }
    const st = stepOf.get(end); if (st) { if (!f[end] && f[`${st[0].id}_open`] && stepOpen(st[1], f)) this.done(st[0], st[1], sp?.name ?? st[0].from); return; }
    if (end === 'pl_azs_cola' && sp) { if (this.once(sp, 'cola')) this.r.give(sp, { cola: 1 }, 'Кассир-4'); else this.m.say('Кассир-4', 'ПУНКТ ОДИННАДЦАТЬ. Одна в день. Приходите завтра, я никуда не денусь.'); }
    if (end === 'pl_toys_given' && f.pl_poezd_done && !f.pl_toys_given) { f.pl_toys_given = true; this.r.giveXp(60, 'Груз доставлен'); this.m.sync(); this.r.saveAll(); }
  }
  /** Гули сели смотреть кино или вернулись к своим фонарям: не нападают, пока их не тронут */
  calm(group: string) { for (const e of this.r.enemies) if (e.tag === `wild:${group}` && e.state !== ES.Dead) this.soothe(e); }
  private soothe(e: Enemy) { e.passive = true; e.alert = 0; e.target = ''; e.state = ES.Idle; }
  calmGroup(id: string) { const c = TALE_CALM[id]; return !!c && !!this.f[c.flag]; }
  /** Тронули одного — встаёт весь зал */
  onHurt(e: Enemy) {
    const id = e.tag.startsWith('wild:') ? e.tag.slice(5) : ''; if (!e.passive || !this.calmGroup(id)) return;
    for (const o of this.r.enemies) if (o.tag === e.tag && o.state !== ES.Dead) { o.passive = false; o.alert = 14; }
  }
  /** Перебили охрану места: шаг засчитан, когда рядом с местом никого из группы не осталось */
  private foes() {
    for (const [t, s] of FOES) {
      if (!this.f[`${t.id}_open`] || this.f[s.id]) continue;
      const near = [...this.r.players.values()].find(p => levelAt(p.s.x) === 4 && Math.hypot(p.s.x - s.at[0], p.s.z - s.at[1]) < 60); if (!near) continue;
      if (!this.r.enemies.some(e => s.foes!.some(g => e.tag === `wild:${g}`) && e.state !== ES.Dead)) this.done(t, s, near.name);
    }
  }
  /** Синоптик Инга видит бурю раньше: событие «радиобуря» объявляется за 40 секунд */
  forecast() { if (this.f.pl_meteo_done) this.m.say('Синоптик Инга', 'Всем, у кого браслет! Радиобуря, сорок секунд. Под крышу, под любую!'); }
  update() {
    if ((this.tick += DT) < 0.5) return; this.tick = 0; this.foes();
    for (const [id, c] of Object.entries(TALE_CALM)) {
      if (!this.f[c.flag]) continue; const at = HOME.get(id)!, all = this.r.enemies.filter(e => e.tag === `wild:${id}`);
      if (all.some(e => !e.passive && e.alert > 0 && e.state !== ES.Dead)) continue;   // их тронули — дерутся
      all.forEach((e, i) => { if (e.state === ES.Dead) return; if (!e.passive) this.soothe(e); if (c.look) { const [x, z] = at[i % at.length]; if (Math.hypot(e.x - x, e.z - z) < 1) e.yaw = Math.atan2(c.look[0] - e.x, c.look[1] - e.z); } });
    }
  }
}
