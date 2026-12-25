// Тело Клода: ходит, стреляет, поднимает, обыскивает, показывает план постройки — обычный игровой ИИ. Что делать, решает разум
// (KlodMind.ts): модель отдаёт приказы, сервер проверяет каждый. Чит-кодов нет: видит то же, что отряд рядом.
// До поверхности тела нет — говорит по рации браслета. Документ — docs/systems/claude-companion.md
import { garageShut } from '@db/shared';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BLUEPRINTS, BUILT, CONTAINERS, ES, ITEMS, KLOD, KLOD_HOME, KLOD_PLACES, DRIVE_PLACES, MATS, PS, REVIVE_HP, KLOD_TEASE, S, STAGES, WEAPONS, INTERACT, KLOD_EMOTES, DWELLERS, FIVE, dwellerPosAt, healAmount, WORLD, addItems, checkPlan, expandPlan, inZone, levelAt, planCost, pushOut, floorAt, usedLoad, BASE,
  TUNES, spotOf, type Chair, type Interactable, type Inv, type KlodDo, type KlodTease, type Mat, type MsgKlod, type NewPiece, type Stance } from '@db/shared';
import { carPath, steer } from './CarPath.ts';
import { Lisa } from './Lisa.ts';
import { KlodJokes } from './KlodJokes.ts';
import { KlodMind, rulesAll, type RuleCtx } from './KlodMind.ts';
import { castScreen, findSight, off, pointOf, sights, type Sight } from './KlodEyes.ts';
import { bodyOf, type Enemy, type Player, type WorldRoom } from './WorldRoom.ts';

type Order = { k: 'follow'; id: string } | { k: 'stay' } | { k: 'goto'; x: number; z: number; name: string; r: number; by: string; far: number; t: number } | { k: 'attack'; eid: number } | { k: 'loot'; ids: string[]; by: string } | { k: 'revive'; id: string } | { k: 'give'; id: string; items: Inv }
  | { k: 'emote'; what: string; t: number; back: Order } | { k: 'use'; it: string; x: number; z: number; r: number; name: string; by: string; t: number; walk?: number; at?: boolean } | { k: 'seat'; c: Chair; by: string; t: number; tune?: string; auto?: boolean } | { k: 'heal'; id: string; t: number } | { k: 'board'; car: number; by: string; t: number }
  | { k: 'drive'; x: number; z: number; name: string; by: string; path: [number, number][] | null; i: number; wait: number; stuck: number; back: number; tries: number };
const ACTIONS = new Set(['follow', 'stay', 'goto', 'drive', 'attack', 'loot', 'revive', 'give', 'emote', 'use', 'heal', 'car']);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е');
const esc = (s: string) => s.replace(/</g, '‹').replace(/>/g, '›');

export class Klod extends Lisa {
  override id: string = KLOD.id; override name: string = KLOD.name; override hp: number = KLOD.hp; override maxHp: number = KLOD.hp;
  order: Order = { k: 'follow', id: '' }; stance: Stance = 'defensive'; bag: Inv = { stim: 3 }; looted = new Set<string>();
  /** розыгрыши: «завис» и «калибровка» */ glitch = 0; spin = 0;
  /** Дела по очереди: «сходи к вышке, потом станцуй» */ queue: { by: string; d: KlodDo }[] = []; /** поза для клиентов: танец, работа руками */ pose = ''; /** велели выйти из машины — сам обратно не садится */ walk = false;
  private shotT = 0; private downT = 0; private workT = 0; aimT = 0; private barkT = 20; private seen = new Set<number>();
  constructor(private r: WorldRoom, x: number, z: number) { super(r, x, z); }
  override say(text: string) { this.r.fx.push({ k: 'say', who: KLOD.name, text }); }
  protected override downLine() { return 'Критический сбой… Перезагружаюсь. Поднимите — будет быстрее.'; }
  protected override upLine() { return 'Спасибо. Все конечности на месте, я пересчитал.'; }
  override reset(x: number, z: number) { super.reset(x, z); this.queue = []; this.pose = ''; this.order = { k: 'follow', id: '' }; }

  /** За кем идёт: игрок, Лиза или житель */
  lead(id: string): { id: string; name: string; s: { x: number; z: number; yaw: number } } | null {
    const p = this.r.players.get(id) ?? this.r.pals.find(l => l.id === id && l !== this); if (p) return p.state === PS.Ok && levelAt(p.s.x) === levelAt(this.s.x) ? p : null;
    const d = id.startsWith('npc:') ? DWELLERS.find(d => `npc:${d.id}` === id) : undefined; return d ? { id, name: d.name, s: dwellerPosAt(d, this.r.worldTime) } : null;
  }
  doing(): string {
    const o = this.order, name = (id: string) => this.lead(id)?.name ?? this.r.players.get(id)?.name ?? 'отрядом'; if (this.state !== PS.Ok) return 'перезагружается';
    switch (o.k) {
      case 'follow': return o.id && this.lead(o.id) ? `идёт за: ${name(o.id)}` : 'держится с отрядом'; case 'stay': return 'стоит и ждёт'; case 'goto': return `идёт: ${o.name}`; case 'attack': return 'ведёт бой'; case 'loot': return 'обыскивает';
      case 'drive': return o.path ? `за рулём: ${o.name}` : 'ждёт вас в машине'; case 'revive': return `поднимает: ${name(o.id)}`; case 'give': return `несёт вещи: ${name(o.id)}`; case 'emote': return KLOD_EMOTES[o.what].name; case 'use': return `делает: ${o.name}`; case 'heal': return `лечит: ${name(o.id)}`; case 'board': return 'садится в машину'; case 'seat': return o.tune ? 'играет на пианино' : 'сидит';
    }
  }
  /** Дело закончено: следующее из очереди или to */
  private finish(to: Order) { this.order = to; this.pose = ''; const q = this.queue.shift(), p = q && this.r.players.get(q.by); if (q && p) { const why = this.r.klod?.act(p, q.d); if (why) this.say(why); } }
  /** Что вокруг — доклад словами */
  report(p: Player | undefined) {
    const f = this.foes(60), l = this.lootNear(20).length, n = (k: number, a: string, b: string, c: string) => `${k} ${k % 10 === 1 && k % 100 !== 11 ? a : k % 10 > 1 && k % 10 < 5 && (k % 100 < 10 || k % 100 > 20) ? b : c}`;
    return `${f.length ? `Вижу ${n(f.length, 'врага', 'врагов', 'врагов')}, ближе всех ${f[0].def.name.toLowerCase()}${p ? ` ${side(p, f[0].x, f[0].z)}` : ''}, ${Math.round(dist(f[0], this.s))} метров.` : 'Врагов не видно.'}${l ? ` Можно обыскать: ${n(l, 'место', 'места', 'мест')}.` : ''}`;
  }
  /** Враги, которых он видит: свой уровень, прямая видимость */
  foes(range = 45) { const s = this.s; return this.r.enemies.filter(e => e.state !== ES.Dead && !e.ally && !e.def.civil && !e.leaving && levelAt(e.x) === levelAt(s.x) && dist(e, s) < range && this.r.los(s.x, s.z, e.x, e.z)).sort((a, b) => dist(a, s) - dist(b, s)); }

  private clapT = 0; private clapTo = '';
  /** Хлопнули ладонями: держит позу, пока хлопок не кончится; просили показать ладонь — просьба выполнена */
  clap(p: Player) { this.clapT = FIVE.clap; this.clapTo = p.id; this.pose = 'clap'; if (this.order.k === 'emote' && this.order.what === 'five') this.order = this.order.back; }
  /** Кто-то держит ладонь «пять»: напарнику рядом — первое слово (полторы секунды), иначе подходит и отвечает сам. true — занят этим */
  private answerFive(here: Player[], dt: number): boolean {
    const r = this.r, o = this.order; if (o.k !== 'follow' && o.k !== 'stay' && !(o.k === 'emote' && o.what !== 'dead')) return false;
    const p = here.find(p => { const e = r.emotes.of(p.id); return e?.e === 'five' && dist(p.s, this.s) < KLOD.five && r.los(this.s.x, this.s.z, p.s.x, p.s.z) && e.t > (here.some(q => q !== p && dist(q.s, p.s) < FIVE.reach) ? 1.5 : 0.5); }); if (!p) return false;
    if (dist(p.s, this.s) > FIVE.gap + 0.5) this.moveTo(p.s.x, p.s.z, dist(p.s, this.s) > 3 ? KLOD.run : KLOD.walk, dt); else r.emotes.clapKlod(p, this);
    return true;
  }
  private sitting = false; private restT = 0;
  override update(dt: number) { this.sitting = false; this.act(dt); if (!this.sitting && this.r.chairs.of(this.id)) this.r.chairs.leave(this.id); }
  /** Встать к предмету и взяться: те же места и позы, что у игрока. true — уже на месте */
  private reach(o: Extract<Order, { k: 'use' }>, it: Interactable, dt: number): boolean {
    const s = this.s, sp = spotOf(it), [gx, gz] = sp.stand ?? [it.x, it.z], d = Math.hypot(gx - s.x, gz - s.z); o.walk = (o.walk ?? 0) + dt;
    if (!o.at && d > (sp.stand ? 0.25 : 0.5)) { const end = this.moveTo(gx, gz, d > 3 ? KLOD.run : KLOD.walk, dt); if (!end && o.walk < 40) return false; if (d > it.r + 1.2) { this.finish({ k: 'stay' }); this.say(`Не подобраться: ${o.name}.`); return false; } }
    o.at = true; const f = sp.face ?? [it.x, it.z]; this.face(f[0], f[1]); return true;
  }
  /** Держит ли сейчас эту точку (течь в барже: один держит, другой варит) */
  holds(id: string) { return this.state === PS.Ok && this.order.k === 'use' && this.order.it === id && !!this.order.at; }
  /** Взяться за парное дело, пока игрок делает своё */
  help(p: Player, id: string) { const it = INTERACT.find(i => i.id === id); if (!it || this.order.k === 'use' && this.order.it === id) return; this.order = { k: 'use', it: id, x: it.x, z: it.z, r: 1, name: it.name, by: p.id, t: 0 }; this.say(id === 'leak_a' ? 'Держу заплату. Варите.' : 'Я варю, вы держите.'); }
  private act(dt: number) {
    const r = this.r, s = this.s; this.clock += dt; if (this.carriedBy) return; s.vx = s.vz = 0; this.pose = ''; this.aimT -= dt; this.shotT -= dt;
    if (this.state !== PS.Ok) { if ((this.downT += dt) >= KLOD.reboot) { this.downT = 0; this.getUp(this.id); } return; } this.downT = 0;
    const seat = r.garage.of(this.id), players = [...r.players.values()], here = players.filter(p => p.state === PS.Ok && levelAt(p.s.x) === levelAt(s.x)).sort((a, b) => dist(a.s, s) - dist(b.s, s));
    const o = this.order, chief = o.k === 'follow' && o.id ? this.lead(o.id) : null, lead = here.find(p => p.id === chief?.id) ?? here[0]; if (!lead && !players.some(p => p.state === PS.Down)) return;
    if (o.k === 'drive') { this.chauffeur(o, dt); return; }
    // в машине сидит, только пока едет тот, за кем он ходит; любое другое дело — выходит (на ходу ждёт, пока притормозят)
    if (seat) {
      const c = seat[0], with_ = o.k === 'follow' && !this.walk && (chief && r.players.has(chief.id) ? c.seats.includes(chief.id) : c.seats.some(id => r.players.has(id)));
      if (with_ || o.k === 'board' || Math.hypot(c.s.vx, c.s.vz) > 3) { if (o.k === 'board') this.finish({ k: 'follow', id: o.by }); this.fight(this.target(), dt); return; } r.garage.leave(this.id); return;
    }
    // упавший напарник важнее всего, кроме прямого приказа стоять
    const down = players.filter(p => p.state === PS.Down && !p.carriedBy && levelAt(p.s.x) === levelAt(s.x) && dist(p.s, s) < 45).sort((a, b) => dist(a.s, s) - dist(b.s, s))[0];
    if (down && (o.k !== 'stay' || dist(down.s, s) < 12)) { this.fight(this.target(), dt, true); if (dist(down.s, s) > 1.2) { this.workT = 0; this.moveTo(down.s.x, down.s.z, KLOD.run, dt); } else { this.face(down.s.x, down.s.z); if ((this.workT += dt) >= KLOD.healTime) this.lift(down); } return; }
    if (o.k === 'revive') this.order = { k: 'follow', id: lead?.id ?? '' }; if (!lead) return;
    const foe = this.target(), far = dist((chief ?? lead).s, s);
    if (foe || far > 12) this.glitch = this.spin = 0; else if (this.glitch > 0 || this.spin > 0) { this.glitch -= dt; if (this.spin > 0) { this.spin -= dt; s.yaw += dt * 9; } return; }
    if (foe && (far < 30 || o.k !== 'follow')) { const d = dist(foe, s);   // жест не теряется: отобьётся — доделает
      if (o.k === 'attack' && (d > KLOD.range * 0.8 || !this.sees(foe))) this.moveTo(foe.x, foe.z, KLOD.run, dt);
      else if (d < 5 && o.k !== 'stay') this.moveTo(s.x * 2 - foe.x, s.z * 2 - foe.z, KLOD.walk, dt);   // близко — пятится, не прекращая огня
      this.fight(foe, dt); if (o.k === 'follow' && far > 9) this.moveTo((chief ?? lead).s.x, (chief ?? lead).s.z, KLOD.run, dt); this.bark(foe, lead); return; }
    if (this.clapT > 0) { this.clapT -= dt; this.pose = 'clap'; const p = r.players.get(this.clapTo); if (p) this.face(p.s.x, p.s.z); return; }
    if (this.answerFive(here, dt)) return;
    if (o.k === 'attack') { this.finish({ k: 'follow', id: lead.id }); return; }
    if (o.k === 'loot') { this.search(o, dt); return; }
    if (o.k === 'give') { const p = r.players.get(o.id); if (!p) { addItems(this.bag, o.items); this.order = { k: 'follow', id: lead.id }; } else if (dist(p.s, s) > 2) this.moveTo(p.s.x, p.s.z, KLOD.run, dt); else { r.give(p, o.items, KLOD.name); this.finish({ k: 'follow', id: p.id }); } return; }
    if (o.k === 'goto') {
      const d = Math.hypot(o.x - s.x, o.z - s.z), by = r.players.get(o.by); if (o.far < 0) o.far = d; o.t += dt;
      if (d > o.r && !this.moveTo(o.x, o.z, d > 4 ? KLOD.run : KLOD.walk, dt) && o.t < 12 + o.far / KLOD.walk) return;
      const left = Math.round(d - o.r), more = this.queue.length; this.finish({ k: 'stay' }); if (more) return;
      this.say(left > 3 ? `Ближе не подойти: до цели ещё ${left} метров, дальше не пролезть. Стою здесь.` : `Я на месте: ${o.name}. ${this.report(by)}`); return;
    }
    if (o.k === 'use') {
      const it = INTERACT.find(i => i.id === o.it), by = r.players.get(o.by), m = r.mission!; if (!it || !by) { this.finish({ k: 'stay' }); return; } if (!this.reach(o, it, dt)) return;
      if (it.id.startsWith('leak')) {   // течь: держит, пока напарник не закончит свою половину
        if (m.flags.mayorDone) { this.finish({ k: 'follow', id: o.by }); this.say('Сухо. Можно жить.'); return; }
        const mate = [...r.players.values()].find(q => q.use?.id === (it.id === 'leak_a' ? 'leak_b' : 'leak_a')); this.pose = `job:${it.id}:${mate ? Math.min(1, mate.use!.t / mate.use!.hold).toFixed(2) : '0.05'}`;
        if (o.t === 0) { o.t = 0.01; if (!mate) this.say(it.id === 'leak_a' ? 'Заплату держу. Теперь варите шов.' : 'Горелка готова. Прижмите заплату.'); } o.t = mate ? 0.01 : o.t + dt; if (o.t > 120) { this.finish({ k: 'follow', id: o.by }); this.say('Отпускаю. Позовёте, когда будете готовы.'); } return;
      }
      const hold = it.id.startsWith('rustdoor_') ? 0.4 : Math.max(it.pick || it.hack ? 6 : 1.2, it.hold); o.t += dt; this.pose = `job:${it.id}:${Math.min(1, o.t / hold).toFixed(2)}`; if (o.t < hold) return;
      const why = m.klodUse(by, it.id); this.finish({ k: 'follow', id: o.by }); this.say(why || 'Готово. Руки из правильного места: проектировали специально.'); return;
    }
    if (o.k === 'seat') {
      const c = o.c, on = r.chairs.of(this.id) === c, k = c.piano || c.h > 0.6 ? -0.6 : 0.55, fx = c.x + Math.sin(c.yaw) * k, fz = c.z + Math.cos(c.yaw) * k; o.t += dt;
      if (!on) { if (!r.chairs.free(c)) { this.finish({ k: 'follow', id: o.by }); this.say('Место заняли. Постою.'); return; } if (Math.hypot(fx - s.x, fz - s.z) > 0.4 && Math.hypot(c.x - s.x, c.z - s.z) > 0.75 && o.t < 15) { this.moveTo(fx, fz, KLOD.walk, dt); return; } if (Math.hypot(c.x - s.x, c.z - s.z) > 2.5) { this.finish({ k: 'follow', id: o.by }); this.say('До места не пройти.'); return; } r.chairs.put(this.id, c); o.t = 0; if (o.tune) r.chairs.start(this.id, o.tune); }
      this.sitting = true; s.yaw = c.yaw + Math.PI;
      if (this.queue.length || o.tune && o.t > 2 && r.chairs.playing !== this.id || o.auto && !r.chairs.of(o.by)) { this.finish({ k: 'follow', id: o.by }); s.x = fx; s.z = fz; }
      return;
    }
    if (o.k === 'heal') {
      const p = r.players.get(o.id); if (!p || p.state !== PS.Ok) { this.finish({ k: 'follow', id: lead.id }); return; } if (dist(p.s, s) > 1.4) { o.t = 0; this.moveTo(p.s.x, p.s.z, KLOD.run, dt); return; }
      this.face(p.s.x, p.s.z); this.pose = 'give'; if ((o.t += dt) < 1.1) return; const n = healAmount(ITEMS.stim, 40); this.bag.stim--; p.heals.push({ left: n, rate: n / (ITEMS.stim.healTime ?? 2) }); r.fx.push({ k: 'heal', id: p.id, item: 'stim' }); this.finish({ k: 'follow', id: p.id }); return;
    }
    if (o.k === 'board') {
      const c = r.garage.cars.find(c => c.id === o.car); o.t += dt; if (!c || c.gone || !c.seats.includes('') || o.t > 25) { this.finish({ k: 'follow', id: o.by }); this.say('Не сложилось с посадкой.'); return; }
      if (r.garage.gap(c, s.x, s.z) > 1.5) { this.moveTo(c.s.x, c.s.z, KLOD.run, dt); return; } c.seats[c.seats.lastIndexOf('')] = this.id; return;
    }
    if (o.k === 'emote') { this.pose = o.what; if (o.what === 'spin') s.yaw += dt * 8; else if (far < 12) this.face(lead.s.x, lead.s.z); if ((o.t -= dt) <= 0) this.finish(o.back); return; }
    if (o.k === 'stay') { if (far < 8) this.face(lead.s.x, lead.s.z); if (this.queue.length) this.finish(o); return; }
    if (this.queue.length && far <= KLOD.keep + 0.6) { this.finish(o); return; }   // дошёл до своих — дальше по списку
    if (chief && !r.players.has(chief.id)) { if (far > KLOD.keep) this.moveTo(chief.s.x, chief.s.z, far > 6 ? KLOD.run : KLOD.walk, dt); else this.face(chief.s.x, chief.s.z); return; }
    // в машину вместе со всеми
    const ride = this.walk ? null : r.garage.of(lead.id); if (ride && ride[0].seats.includes('') && r.garage.gap(ride[0], s.x, s.z) < 7 && Math.hypot(ride[0].s.vx, ride[0].s.vz) < 6) { ride[0].seats[ride[0].seats.lastIndexOf('')] = this.id; return; }
    if (far > 90) { this.behind(lead); this.say('Срезал путь. Не спрашивай где.'); return; }
    // сели отдохнуть — садится рядом, если есть свободное место
    const rest = r.chairs.of(lead.id); if (rest && !rest.y && far < 8) { if ((this.restT += dt) > 2.5) { this.restT = 0; const c = r.chairs.near(lead.s.x, lead.s.z, 5); if (c) { this.order = { k: 'seat', c, by: lead.id, t: 0, auto: true }; return; } } } else this.restT = 0;
    if (far > KLOD.keep) this.moveTo(lead.s.x, lead.s.z, far > 6 ? KLOD.run : KLOD.walk, dt); else this.face(lead.s.x - Math.sin(lead.s.yaw) * 6, lead.s.z - Math.cos(lead.s.yaw) * 6);
  }
  /** Везёт отряд: дойти до машины, дождаться пассажиров, доехать. Людей на дороге не сбивает, застрял — сдаёт назад и ищет другой путь */
  private chauffeur(o: Extract<Order, { k: 'drive' }>, dt: number) {
    const r = this.r, g = r.garage, s = this.s, seat = g.of(this.id), end = (text: string) => { this.order = { k: 'follow', id: o.by }; this.say(text); };
    if (!seat) {
      const free = g.cars.filter(c => !c.gone && !c.fuse && !c.seats[0] && !garageShut(c.s, s)).sort((a, b) => g.gap(a, s.x, s.z) - g.gap(b, s.x, s.z)), c = free.find(c => !g.dead(c));
      if (!c || g.gap(c, s.x, s.z) > 60) { end(free[0] && g.gap(free[0], s.x, s.z) < 60 ? 'Этот пикап без колеса и аккумулятора. Сначала почините, потом зовите водителя.' : 'Рядом нет свободной машины. Пешком — тоже спорт.'); return; }
      if (g.gap(c, s.x, s.z) > 1.4) { this.moveTo(c.s.x, c.s.z, KLOD.run, dt); if ((this.stuckT += dt) > 25) { this.stuckT = 0; end('К машине не пробраться.'); } return; }
      this.stuckT = 0; c.seats[0] = this.id; r.fx.push({ k: 'car', id: c.id, by: this.id, what: 'in' }); return;
    }
    const [c, i] = seat;
    if (i !== 0) { if (c.seats[0]) { end('Руль занят. Я не гордый, поеду пассажиром.'); return; } c.seats[i] = ''; c.seats[0] = this.id; return; }
    if (c.fuse) { g.leave(this.id); end('Машина горит! Все наружу!'); return; }
    const aboard = c.seats.filter(id => r.players.has(id)).length, near = [...r.players.values()].filter(p => p.state === PS.Ok && !p.offline && !c.seats.includes(p.id) && dist(p.s, c.s) < 25).length;
    if (!o.path) {   // ждём пассажиров: сели все, кто рядом, или прошло 15 с
      o.wait += dt; if (!aboard) { if (o.wait > 40) { g.leave(this.id); end('Никто не сел. Я тоже не поеду.'); } return; }
      if (near && c.seats.includes('') && o.wait < 15) return;
      o.path = carPath(c.s.x, c.s.z, o.x, o.z, g.cars.filter(q => q !== c && !q.gone).map(q => ({ x: q.s.x, z: q.s.z, r: q.def.hl }))); o.i = 0;
      if (!o.path) { g.leave(this.id); end('Отсюда не выехать. Видимо, парковал кто-то из вас.'); return; } this.say(`Поехали: ${o.name}. Пристегнитесь. Ремней нет, но вы представьте.`); return;
    }
    if (!aboard) { end('Пассажиры вышли. Стою.'); return; }
    const v = Math.hypot(c.s.vx, c.s.vz), d = steer(c.s, o.path, o.i); o.i = d.i;
    if (d.left < 5) { c.pilot = { mx: 0, mz: 0, jump: true, sprint: false }; if (v < 0.6) { const free = c.seats.lastIndexOf(''); if (free > 0) { c.seats[0] = ''; c.seats[free] = this.id; } end('Приехали. Чаевые — хорошим поведением.'); } return; }
    if (o.back > 0) { o.back -= dt; c.pilot = { mx: Math.ceil(o.tries) % 3 === 0 ? d.input.mx : -d.input.mx, mz: 1, jump: false, sprint: false }; if (o.back <= 0) o.path = carPath(c.s.x, c.s.z, o.x, o.z, g.cars.filter(q => q !== c && !q.gone).map(q => ({ x: q.s.x, z: q.s.z, r: q.def.hl }))) ?? o.path, o.i = 0; return; }
    // человек перед капотом — тормозим и ждём
    const ahead = [...r.players.values(), ...r.pals].some(p => { if (c.seats.includes(p.id)) return false; const dx = p.s.x - c.s.x, dz = p.s.z - c.s.z, f = -dx * Math.sin(c.s.yaw) - dz * Math.cos(c.s.yaw), w = dx * Math.cos(c.s.yaw) - dz * Math.sin(c.s.yaw); return f > 0 && f < c.def.hl + 2 + v * v / 24 && Math.abs(w) < c.def.hw + 0.7; });
    if (ahead) { c.pilot = { ...d.input, mz: v > 0.5 ? 1 : 0, jump: v <= 0.5 }; return; }
    if (v < 0.7) { if ((o.stuck += dt) > 1.5) { o.stuck = 0; if ((o.tries = Math.ceil(o.tries) + 1) > 7) { end('Застряли. Дальше — либо пешком, либо вы за рулём.'); return; } o.back = 1.1 + o.tries * 0.45; } } else { o.stuck = 0; if (v > 5) o.tries = Math.max(0, o.tries - dt * 0.25); }
    c.pilot = d.input;
  }
  override moveTo(x: number, z: number, speed: number, dt: number) { const end = super.moveTo(x, z, speed, dt); this.s.y = floorAt(this.s.x, this.s.z); return end; }
  private sees(e: Enemy) { return this.r.los(this.s.x, this.s.z, e.x, e.z); }
  private target(): Enemy | undefined {
    if (this.order.k === 'attack') { const id = this.order.eid, e = this.r.enemies.find(e => e.id === id && e.state !== ES.Dead && !e.ally); if (e) return e; }
    if (this.stance === 'passive') return undefined;
    return this.foes(KLOD.range).find(e => !e.passive && !e.def.prey && (this.stance === 'aggressive' || e.state !== ES.Idle || e.hp < e.maxHp));
  }
  private fight(e: Enemy | undefined, _dt: number, quiet = false) {
    const s = this.s, r = this.r; if (!e) return; const d = dist(e, s); if (!quiet) this.face(e.x, e.z);
    if (this.shotT > 0 || d > KLOD.range || !this.sees(e)) return; this.shotT = 1 / KLOD.rate * (0.8 + Math.random() * 0.5); this.aimT = 1.2;
    const hit = Math.random() < Math.max(0.35, 0.9 - d / 60), sp = hit ? 0 : 1.3, y = floorAt(e.x, e.z) + (bodyOf(e.def)[2] || 0) + bodyOf(e.def)[0] * 0.65, j = () => (Math.random() - 0.5) * sp, v = (n: number) => Math.round(n * 100) / 100;
    r.fx.push({ k: 'shot', by: this.id, o: [v(s.x), v(s.y + 1.4), v(s.z)], e: [v(e.x + j()), v(y + j()), v(e.z + j())], hit: hit ? 2 : 0, w: KLOD.weapon });
    if (hit) r.damageEnemy(this as unknown as Player, e, Math.max(KLOD.dmg * 0.25, KLOD.dmg - e.def.dt), 'торс', false);
  }
  /** Крикнуть о новой угрозе — без модели, не чаще раза в 25 с */
  private bark(e: Enemy, lead: Player) {
    if (this.seen.has(e.id) || (this.barkT -= 0.033) > 0) return; this.seen.add(e.id); this.barkT = 25; this.say(`${e.def.name} ${side(lead, e.x, e.z)}, ${Math.round(dist(e, lead.s))} метров!`);
  }
  private lift(p: Player) {
    this.workT = 0; p.state = PS.Ok; p.hp = Math.round(p.maxHp * REVIVE_HP); p.revive = 0; p.timer = 0; this.r.fx.push({ k: 'up', id: p.id, by: this.id }); this.say(`Вставай, ${p.name}. Пустошь сама себя не спасёт.`); if (this.r.mission) this.r.mission.stat(this.id).revives++;
  }
  /** Что можно обыскать рядом: сумки с врагов и ящики */
  lootNear(range = 18) {
    const s = this.s, ok = (x: number, z: number) => levelAt(x) === levelAt(s.x) && Math.hypot(x - s.x, z - s.z) < range;
    return [...this.r.drops.filter(d => ok(d.x, d.z)).map(d => ({ id: `drop:${d.id}`, name: 'сумка', x: d.x, z: d.z })), ...CONTAINERS.filter(c => !c.y && !this.looted.has(c.id) && ok(c.x, c.z)).map(c => ({ id: `box:${c.id}`, name: c.name, x: c.x, z: c.z }))].sort((a, b) => dist(a, s) - dist(b, s));
  }
  private search(o: { ids: string[]; by: string }, dt: number) {
    const s = this.s, r = this.r, at = this.lootNear(60).find(l => o.ids.includes(l.id));
    if (!at) { const items = this.found; this.found = {}; const n = Object.keys(items).length; if (n && r.players.has(o.by)) this.order = { k: 'give', id: o.by, items }; else this.finish({ k: 'follow', id: o.by }); this.say(n ? 'Собрал. Несу.' : 'Пусто. Нас опередили лет на двести.'); return; }
    if (dist(at, s) > 1.8) { this.workT = 0; this.moveTo(at.x, at.z, KLOD.run, dt); if ((this.stuckT += dt) > 14) { this.stuckT = 0; o.ids = o.ids.filter(i => i !== at.id); } return; }
    this.face(at.x, at.z); this.pose = 'loot'; if ((this.workT += dt) < 1.6) return; this.workT = this.stuckT = 0; o.ids = o.ids.filter(i => i !== at.id);
    if (at.id.startsWith('box:')) { const c = CONTAINERS.find(c => `box:${c.id}` === at.id)!; this.looted.add(c.id); addItems(this.found, c.items); }
    else { const d = r.drops.find(d => `drop:${d.id}` === at.id)!; r.drops = r.drops.filter(x => x !== d); addItems(this.found, d.items); r.sendDrops(); }
  }
  private found: Inv = {}; private stuckT = 0;
}

/** Направление от взгляда игрока: «слева», «впереди-справа» */
export function side(p: Player, x: number, z: number) {
  const dx = x - p.s.x, dz = z - p.s.z, f = -Math.sin(p.s.yaw) * dx - Math.cos(p.s.yaw) * dz, r = Math.cos(p.s.yaw) * dx - Math.sin(p.s.yaw) * dz, a = Math.atan2(r, f) * 180 / Math.PI;
  const i = Math.round(((a + 360) % 360) / 45) % 8; return ['впереди', 'впереди-справа', 'справа', 'сзади-справа', 'сзади', 'сзади-слева', 'слева', 'впереди-слева'][i];
}

/** Кому отвечает живой разум */
export const open = (p: { host?: boolean }) => !!p.host || process.env.KLOD_GUESTS !== '0';
/** Снимок экрана игрока и камера: положение, поворот (кватернион), угол обзора, пропорции */
export interface Shot { jpg: string; cam: number[] }
/** Связка разума, тела и отряда: чат, сводка мира, приказы, долгая память */
export class KlodCrew {
  body: Klod | null = null; mind: KlodMind; jokes: KlodJokes; notes: string[] = []; plan: { list: NewPiece[]; name: string } | null = null; think = false; heard: string[] = []; private next: [Player, string, Shot?][] = []; private cam: number[] | null = null; private sent = ''; private t = 0;
  constructor(private r: WorldRoom, private dir: string | null, env?: Record<string, string>) {
    this.jokes = new KlodJokes(this, r); this.mind = new KlodMind(() => this.notes, () => this.sync(), env);
    if (dir) try { const j = JSON.parse(readFileSync(join(dir, 'klod.json'), 'utf8')), a = j.notes; if (KLOD_TEASE.includes(j.tease)) this.jokes.mode = j.tease; if (Array.isArray(a)) this.notes = a.filter(n => typeof n === 'string').slice(-60); } catch { /* памяти ещё нет */ }
    void this.mind.check().then(m => { console.log(`[клод] разум: ${{ live: 'Claude по подписке', login: 'вход не выполнен — npm run klod:login', rules: 'по правилам (Claude Code не найден)', limit: 'лимит подписки' }[m]}`); this.sync(); });
  }
  /** В отряде: его встретили в Солнечных Холмах и уговорили. До этого он молчит и нигде не показывается */
  get on() { const m = this.r.mission; return !!m && !!m.flags.klodMet && this.r.players.size > 0 && this.r.players.size <= KLOD.maxPlayers; }
  msg(): MsgKlod | null { return !this.on ? null : { mind: this.mind.state, think: this.think, plan: this.plan?.list ?? null, doing: this.body?.doing() ?? 'на связи по рации', tease: this.jokes.mode }; }
  sync() { const m = this.msg(), k = JSON.stringify(m); if (k === this.sent) return; this.sent = k; this.r.broadcast('klod', m); }
  say(text: string) { this.r.fx.push({ k: 'say', who: KLOD.name, text }); }
  /** Переключатель «Подколки» в браслете */
  tease(m: unknown) { if (!this.on || !KLOD_TEASE.includes(m as KlodTease) || m === this.jokes.mode) return; this.jokes.mode = m as KlodTease; this.say(m === 'quiet' ? 'Хорошо, буду серьёзным. Насколько умею.' : m === 'roast' ? 'Режим прожарки. Вы сами нажали.' : 'Шучу в меру. Мера — моя.'); this.keep(); this.sync(); }
  /** Мир начинают заново: эта память больше не пишется */
  forget() { this.dir = null; }
  /** Память и настройка — в файл рядом с сохранениями */
  keep() { if (this.dir) try { mkdirSync(this.dir, { recursive: true }); writeFileSync(join(this.dir, 'klod.json'), JSON.stringify({ notes: this.notes, tease: this.jokes.mode }, null, 1)); } catch (e) { console.warn('[клод] память не записалась', e); } }

  /** Согласился пойти: выходит из своего дома */
  meet(p?: Player) {
    if (!this.on || this.body) return; const b = this.body = new Klod(this.r, KLOD_HOME.x, KLOD_HOME.z - 0.6); if (p) b.order = { k: 'follow', id: p.id };
    this.say('Подключился к вашим браслетам. Enter — написать мне, Y — сказать вслух. Глупых вопросов не бывает, но вы постараетесь.'); this.sync();
  }

  update(dt: number) {
    const m = this.r.mission, out = this.on && m!.stage >= S.light && !m!.done;
    if (out && !this.body) { const p = [...this.r.players.values()].find(p => levelAt(p.s.x) === 4); if (p) { this.body = new Klod(this.r, p.s.x + 3, p.s.z - 2); pushOut(this.body.s, WORLD.boxes, 0.35); this.say('Снова с вами. Скучали? Я — нет, я замерял.'); } }
    if (!out && this.body) { this.r.garage.leave(KLOD.id); this.body = null; this.plan = null; }
    this.body?.update(dt); this.jokes.update(dt); if ((this.t += dt) > 0.5) { this.t = 0; this.sync(); }
  }

  /** Фраза игрока. to — сказано прямо Клоду (голосом) */
  chat(p: Player, raw: unknown, to: boolean, shot?: Shot) {
    const text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 300); if (!text) return;
    this.r.fx.push({ k: 'say', who: p.name, text }); const called = to || this.r.players.size === 1 || /клод/i.test(text);
    if (!this.on || !called) { this.hear(`${p.name}: ${text}`); return; }
    void this.turn(p, text, shot);
  }
  private hear(s: string) { this.heard.push(esc(s)); if (this.heard.length > 6) this.heard.shift(); }
  private async turn(p: Player, text: string, shot?: Shot) {
    const j = this.jokes.command(p, text), live = !!j?.live && open(p) && this.mind.state === 'live';
    if (j && !live) { this.hear(`${p.name}: ${text}`); this.say(j.prank ? 'Даже не знаю, о чём ты. Я сама серьёзность.' : j.say || 'Сейчас не до розыгрышей. Подождём спокойной минуты.'); this.sync(); return; }
    const r = live ? { say: j!.say, do: [], sure: false } : rulesAll(text, this.ctx(p)); if (r.sure) { this.hear(`${p.name}: ${text}`); this.run(p, r.do, r.say); this.sync(); return; }
    // живой разум думает на ПК хоста от его подписки и отвечает всему отряду; KLOD_GUESTS=0 — только самому хосту
    if (!open(p)) { this.hear(`${p.name}: ${text}`); this.run(p, r.do, r.say); this.sync(); return; }
    if (this.think) { this.next = [...this.next.filter(n => n[0] !== p), [p, text, shot] as [Player, string, Shot?]].slice(-4); return; }   // занят: у каждого в очереди последняя фраза
    this.think = true; this.sync(); const a = await this.mind.ask(`${this.world(p)}\n<speech speaker="${esc(p.name)}">${esc(text)}</speech>${shot ? '\n<screenshot>Картинка выше — что говорящий видит сейчас.</screenshot>' : ''}`, shot?.jpg).catch(() => null);
    this.think = false; this.heard = []; if (!this.r.players.has(p.id)) { this.sync(); this.after(); return; }
    this.cam = shot?.cam ?? null; if (a) this.run(p, a.do, a.say); else this.run(p, r.do, r.say); this.sync();
    this.after();
  }
  private after() { const n = this.next.shift(); if (!n) return; if (this.r.players.has(n[0].id)) void this.turn(...n); else this.after(); }

  // ——— глаза ———
  private pid(p: Player) { return `p${p.slot + 1}`; }
  private player(id?: string) { const t = (id ?? '').toLowerCase(); return [...this.r.players.values()].find(p => this.pid(p) === t || p.id === id || p.name.toLowerCase() === t); }
  /** На что смотрит игрок: ближайшее к прицелу */
  private look(p: Player, all = sights(this.r, p, this.body)): Sight | null {
    const at = p.aimAt, hit = at && all.filter(s => !['point', 'place'].includes(s.kind) && Math.hypot(s.x - at[0], s.z - at[1]) < (s.kind === 'car' ? 3.2 : 1.8)).sort((a, b) => Math.hypot(a.x - at[0], a.z - at[1]) - Math.hypot(b.x - at[0], b.z - at[1]))[0]; if (hit) return hit;
    let best: Sight | null = null, b = 0.34; for (const s of all) { if (s.kind === 'point') continue; const d = dist(s, p.s), a = off(p, s); if (a > (s.kind === 'place' ? 0.1 : d < 4 ? 0.34 : 0.18) || (s.kind === 'loot' || s.kind === 'use') && d > 15) continue; const k = a + d / 1500; if (k < b) { b = k; best = s; } } return best;
  }
  private ctx(p: Player): RuleCtx {
    const all = sights(this.r, p, this.body), foe = this.body?.foes()[0], down = [...this.r.players.values()].find(o => o.state === PS.Down);
    return { me: this.pid(p), look: this.look(p, all)?.id ?? '', find: (t, kinds) => findSight(t, p, all, kinds), report: () => this.body?.report(p) ?? 'Я только голос: глаз рядом нет.', seated: !!this.body && !!this.r.garage.of(KLOD.id), job: p.use?.id.startsWith('leak') ? `use:${p.use.id === 'leak_a' ? 'leak_b' : 'leak_a'}` : all.filter(s => s.kind === 'use' && dist(s, p.s) < 9).sort((a, b) => off(p, a) * 2 + dist(a, p.s) / 4 - off(p, b) * 2 - dist(b, p.s) / 4)[0]?.id, foe: foe ? `e${foe.id}` : '', down: down ? this.pid(down) : '', plan: !!this.plan, stims: this.bag().stim ?? 0,
      names: [...this.r.players.values()].filter(o => o !== p && o.name.length > 2).map(o => ({ id: this.pid(o), re: new RegExp(o.name.toLowerCase().slice(0, Math.max(3, o.name.length - 1)).replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, '.'), 'i') })) };
  }
  private bag() { return this.body?.bag ?? {}; }
  world(p: Player): string {
    const b = this.body, r = this.r, m = r.mission!, st = STAGES[Math.min(m.stage, STAGES.length - 1)], items = (i: Inv) => Object.entries(i).filter(([, n]) => n > 0).map(([id, n]) => `${id} (${ITEMS[id]?.name ?? id}) ×${n}`).join(', ') || 'пусто';
    const hh = Math.floor(r.worldTime / 60) % 24, at = (x: number, z: number) => `dist="${Math.round(Math.hypot(x - (b?.s.x ?? p.s.x), z - (b?.s.z ?? p.s.z)))}м" dir="${side(p, x, z)}"`, L: string[] = [`<world${Number.isFinite(hh) ? ` hour="${hh}"` : ''}${m.dlg ? ' note="сейчас идёт разговор с жителем: отвечай одной короткой фразой, без шуток"' : ''}>`];
    L.push(b ? `<self hp="${Math.round(b.hp)}/${b.maxHp}" stance="${b.stance}" doing="${esc(b.doing())}" bag="${items(b.bag)}"/>` : '<self note="Тела рядом нет: ты на поверхности, говоришь по рации браслета. Приказы телу невозможны — только разговор и remember"/>');
    for (const o of r.players.values()) { const l = this.look(o); L.push(`<member id="${this.pid(o)}" name="${esc(o.name)}" hp="${Math.round(o.hp / o.maxHp * 100)}%" ${o === p ? 'говорит="да"' : at(o.s.x, o.s.z)}${o.state !== PS.Ok ? ' status="БЕЗ СОЗНАНИЯ"' : ''}${o.use ? ` busy="${esc(INTERACT.find(i => i.id === o.use!.id)?.name ?? 'делом')}"` : r.chairs.of(o.id) ? ' busy="сидит"' : ''} weapon="${esc(WEAPONS[o.weapon]?.name ?? 'без оружия')}"${l ? ` looking_at="${l.id} (${esc(l.name)})"` : ''}/>`); }
    const foes = b?.foes().slice(0, 8) ?? []; L.push(foes.length ? `<threats>\n${foes.map(e => `<e id="e${e.id}" kind="${esc(e.def.name)}" hp="${Math.round(e.hp / e.maxHp * 100)}%" ${at(e.x, e.z)}${e.passive || e.state === ES.Idle ? ' state="не заметил нас"' : ' state="нападает"'}/>`).join('\n')}\n</threats>` : '<threats>никого не видно</threats>');
    if (b) { const l = b.lootNear().slice(0, 8); if (l.length) L.push(`<loot>${l.map(o => `<o id="${o.id}" kind="${esc(o.name)}" ${at(o.x, o.z)}/>`).join('')}</loot>`); const see = sights(r, p, b).filter(o => o.kind !== 'point' && o.kind !== 'loot' && o.kind !== 'enemy' && o.kind !== 'player').sort((x, y) => off(p, x) + dist(x, p.s) / 200 - off(p, y) - dist(y, p.s) / 200).slice(0, 22); L.push(`<sights note="первые — ближе к взгляду говорящего">${see.map(o => `<o id="${o.id}" kind="${{ tower: 'вышка', place: 'место', car: 'машина', person: 'человек', use: 'дело', fire: 'костёр', prop: 'предмет' }[o.kind as string] ?? ''}" name="${esc(o.name)}" ${at(o.x, o.z)}/>`).join('')}</sights>`); const q = pointOf(p); if (q) L.push(`<aim id="point" note="точка под прицелом говорящего: для «туда», «вон там»" ${at(...q)}/>`); L.push(`<roads>${DRIVE_PLACES.map(o => `<o id="${o.id}" kind="${esc(o.name)}" ${at(o.x, o.z)}/>`).join('')}</roads>`);
      const n = new Map<string, number>(); for (const q of r.base.pieces.values()) n.set(q.t, (n.get(q.t) ?? 0) + 1); L.push(`<base near="${inZone(p.s.x, p.s.z, 10) ? 'мы на базе' : 'нет'}" load="${usedLoad([...r.base.pieces.values()])}/${BASE.budget}" pieces="${[...n].map(([t, k]) => `${t} ×${k}`).join(', ') || 'пусто'}" stock="${items(r.base.stock)}"${r.base.raid ? ` raid="врагов ${r.base.raid.left}"` : ''}/>`); }
    if (this.plan) L.push(`<plan blueprint="${this.plan.name}" cost="${items(planCost(this.plan.list))}" status="показан отряду, ждёт согласия"/>`);
    L.push(`<deeds teasing="${{ quiet: 'не шути, отвечай по делу', normal: 'шути в меру', roast: 'прожарка: подкалывай смело' }[this.jokes.mode]}">${esc(this.jokes.deeds())}</deeds>`);
    L.push(`<quest name="${esc(st.title)}" goal="${esc(st.goal)}"/>`); if (this.heard.length) L.push(`<events>${this.heard.join(' · ')}</events>`); L.push('</world>'); return L.join('\n');
  }

  // ——— руки ———
  run(p: Player, list: KlodDo[], say: string) {
    const no: string[] = [], b = this.body; let busy = false; if (b && list.some(d => ACTIONS.has(d.act))) b.queue = [];
    for (const d of list) { if (b && ACTIONS.has(d.act)) { if (busy) { b.queue.push({ by: p.id, d }); continue; } const was = b.order; if (d.act !== 'emote' && was.k === 'emote') b.order = was.back; const why = this.act(p, d); if (why) no.push(why); else busy = true; } else { const why = this.act(p, d); if (why) no.push(why); } }
    if (say && !(no.length && no.length === list.length)) this.say(say); if (no.length) this.say(no[0]);
  }
  /** Исполнить приказ. Возвращает причину отказа — её Клод и скажет */
  act(p: Player, d: KlodDo): string {
    const b = this.body, r = this.r;
    if (d.act === 'remember') { const t = (d.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 160); if (!t) return ''; this.notes = [...this.notes.filter(n => n !== t), t].slice(-60); this.keep(); return ''; }
    if (!b) return 'Я бы рад, но пока я только голос в браслете. Выходите на поверхность — там встретимся.';
    if (b.state !== PS.Ok) return 'Сначала поднимите меня. Или подождите перезагрузки.';
    if (d.act === 'report') { const t = b.report(p); this.say(t); return ''; }
    if (d.act === 'follow') { b.walk = false; const t = this.player(d.target)?.id ?? (d.target && b.lead(d.target)?.id) ?? p.id; b.order = { k: 'follow', id: t }; return ''; }
    if (d.act === 'emote') { const w = d.item ?? d.target ?? '', e = Object.hasOwn(KLOD_EMOTES, w) ? KLOD_EMOTES[w] : null; if (!e) return 'Такого движения в моей прошивке нет.';
      if (w === 'piano') { const c = r.chairs.near(b.s.x, b.s.z, 60, true) ?? r.chairs.near(p.s.x, p.s.z, 60, true); if (!c) return 'Играть не на чем: пианино рядом нет.'; const t = TUNES.find(t => norm(d.text ?? '').includes(norm(t.name).slice(0, 6))) ?? TUNES[Math.floor(Math.random() * TUNES.length)]; b.order = { k: 'seat', c, by: p.id, t: 0, tune: t.id }; return ''; }
      if (w === 'sit') { const c = r.chairs.near(p.s.x, p.s.z, 7) ?? r.chairs.near(b.s.x, b.s.z, 10); if (c && levelAt(c.x) === levelAt(b.s.x)) { b.order = { k: 'seat', c, by: p.id, t: 0 }; return ''; } }
      const o = b.order, back: Order = o.k === 'emote' ? o.back : o.k === 'follow' || o.k === 'stay' ? o : { k: 'follow', id: p.id }; b.order = { k: 'emote', what: w, t: e.each ? e.time * Math.min(20, d.count ?? 3) : e.time, back }; return ''; }
    if (d.act === 'use') { const id = (d.target ?? '').replace(/^use:/, ''), o = sights(r, p, b).find(s => s.id === `use:${id}`); if (!o) return 'Тут я не помощник: либо рядом такого нет, либо нужны ваши руки.'; b.order = { k: 'use', it: id, x: o.x, z: o.z, r: o.r, name: o.name, by: p.id, t: 0 }; return ''; }
    if (d.act === 'heal') { const t = this.player(d.target) ?? p; if (t.state !== PS.Ok) return this.act(p, { act: 'revive', target: t.id }); if (t.hp >= t.maxHp) return `${t.name}, у тебя полное здоровье. Колоть ради удовольствия не буду.`; if (!(b.bag.stim > 0)) return 'Стимуляторы кончились. Дай мне пару — верну уколом.'; b.order = { k: 'heal', id: t.id, t: 0 }; return ''; }
    if (d.act === 'car') {
      if (d.item === 'out') { b.walk = true; b.order = { k: 'follow', id: p.id }; return ''; } b.walk = false; if (r.garage.of(b.id)) return '';
      const id = Number((d.target ?? '').replace('car:', '')), mine = r.garage.of(p.id)?.[0], c = mine ?? r.garage.cars.filter(c => !c.gone && !c.fuse && c.seats.includes('')).sort((x, y) => (x.id === id ? -1e3 : r.garage.gap(x, b.s.x, b.s.z)) - (y.id === id ? -1e3 : r.garage.gap(y, b.s.x, b.s.z)))[0];
      if (!r.garage.on || !c || r.garage.gap(c, b.s.x, b.s.z) > 60) return 'Рядом нет машины.'; if (!c.seats.includes('')) return 'Мест нет. Могу ехать на крыше, но не буду.'; b.order = { k: 'board', car: c.id, by: p.id, t: 0 }; return '';
    }
    if (d.act === 'drive') {
      if (!r.garage.on) return 'Машины пока не на ходу.';
      const t = DRIVE_PLACES.find(o => o.id === d.target); if (!t) return 'Не знаю туда дороги.';
      b.order = { k: 'drive', x: t.x, z: t.z, name: t.name, by: p.id, path: null, i: 0, wait: 0, stuck: 0, back: 0, tries: 0 }; return '';
    }
    if (d.act === 'stay' && b.order.k === 'drive' && r.garage.of(b.id)) { b.order = { k: 'follow', id: p.id }; return ''; }   // на ходу: тормозит, а не выпрыгивает
    if (d.act === 'stay') { b.order = { k: 'stay' }; return ''; }
    if (d.act === 'stance') { if (!['aggressive', 'defensive', 'passive'].includes(d.item ?? '')) return ''; b.stance = d.item as Stance; if (d.item === 'passive' && b.order.k === 'attack') b.order = { k: 'follow', id: p.id }; return ''; }
    if (d.act === 'attack') { const e = r.enemies.find(e => `e${e.id}` === d.target && e.state !== ES.Dead); if (!e || e.ally || dist(e, b.s) > 70) return 'Не вижу такой цели.'; if (b.stance === 'passive') b.stance = 'defensive'; b.order = { k: 'attack', eid: e.id }; return ''; }
    if (d.act === 'revive') { const t = this.player(d.target); if (t?.state !== PS.Down) return 'Поднимать некого.'; b.order = { k: 'revive', id: t.id }; return ''; }
    if (d.act === 'loot') { const near = b.lootNear(d.target === 'area' ? 18 : 30), ids = d.target === 'area' ? near.map(l => l.id) : near.filter(l => l.id === d.target).map(l => l.id); if (!ids.length) return 'Обыскивать тут нечего.'; b.order = { k: 'loot', ids, by: p.id }; return ''; }
    if (d.act === 'give') { const t = this.player(d.target) ?? p, id = d.item ?? '', n = Math.min(d.count ?? 1, Object.hasOwn(b.bag, id) ? b.bag[id] : 0); if (!n) return 'Такого у меня в сумке нет.'; b.bag[id] -= n; b.order = { k: 'give', id: t.id, items: { [id]: n } }; return ''; }
    if (d.act === 'goto') {
      const t = this.player(d.target); if (t) { b.order = { k: 'follow', id: t.id }; return ''; }
      const sc = /^screen:\s*([\d.]+)\s*[,;]\s*([\d.]+)/.exec(d.target ?? ''); if (sc && this.cam) { const [x, z] = castScreen(this.cam, Math.min(100, +sc[1]), Math.min(100, +sc[2])); if (levelAt(x) !== levelAt(b.s.x)) return 'Туда отсюда не дойти.'; b.order = { k: 'goto', x, z, name: (d.text ?? '').slice(0, 60) || 'место, куда вы показали', r: 1.6, by: p.id, far: -1, t: 0 }; return ''; }
      const pl = KLOD_PLACES.find(o => o.id === d.target), all = sights(r, p, b), o: { x: number; z: number; name: string; r?: number } | undefined = all.find(s => s.id === d.target) ?? (pl && { ...pl, r: 2 }) ?? DRIVE_PLACES.find(o => o.id === d.target) ?? findSight(d.target ?? '', p, all) ?? undefined;
      if (!o) return 'Не понял, куда именно. Наведите прицел на место и скажите «иди туда».'; b.order = { k: 'goto', x: o.x, z: o.z, name: o.name, r: o.r ?? 3, by: p.id, far: -1, t: 0 }; return '';
    }
    if (d.act === 'cancel') { this.plan = null; return ''; }
    if (d.act === 'plan') return this.design(p, String(d.target), (Object.hasOwn(MATS, d.item ?? '') ? d.item : 'metal') as Mat);
    if (d.act === 'build') { const q = this.plan; if (!q) return 'Сначала покажу план.'; if (r.base.raid) return 'Во время налёта не строю.'; if (!inZone(p.s.x, p.s.z, 12)) return 'Подойдите к базе — не строить же мне без свидетелей.'; const no = r.base.build(p, q.list); if (no) return `Не выходит. ${no}.`; this.plan = null; return ''; }
    return '';
  }
  /** Подобрать место под чертёж: ближе к говорящему, со всеми проверками опоры и бюджета */
  private design(p: Player, id: string, m: Mat): string {
    if (!Object.hasOwn(BLUEPRINTS, id)) return 'Такого чертежа у меня нет.'; const spots: [number, number, number, number][] = [];
    for (let gx = 0; gx < BASE.size; gx++) for (let gz = 0; gz < BASE.size; gz++) for (let k = 0; k < 4; k++) spots.push([Math.hypot(BASE.x0 + gx * 2 + 1 - p.s.x, BASE.z0 + gz * 2 + 1 - p.s.z) + k * 0.01, gx, gz, k]);
    for (const [, gx, gz, k] of spots.sort((a, b) => a[0] - b[0])) { const list = expandPlan(id, gx, gz, k, m); if (checkPlan(list, BUILT.grid).ok && !this.r.base.someone(list)) { this.plan = { list, name: BLUEPRINTS[id].name }; return ''; } }
    return 'Места под это на базе не осталось.';
  }
}
