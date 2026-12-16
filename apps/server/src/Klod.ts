// Тело Клода: ходит, стреляет, поднимает, обыскивает, показывает план постройки — обычный игровой ИИ. Что делать, решает разум
// (KlodMind.ts): модель отдаёт приказы, сервер проверяет каждый. Чит-кодов нет: видит то же, что отряд рядом.
// До поверхности тела нет — говорит по рации браслета. Документ — docs/systems/claude-companion.md
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BLUEPRINTS, BUILT, CONTAINERS, ES, ITEMS, KLOD, KLOD_HOME, KLOD_PLACES, DRIVE_PLACES, MATS, PS, REVIVE_HP, KLOD_TEASE, S, STAGES, WEAPONS, WORLD, addItems, checkPlan, expandPlan, inZone, levelAt, planCost, pushOut, floorAt, usedLoad, BASE,
  type Inv, type KlodDo, type KlodTease, type Mat, type MsgKlod, type NewPiece, type Stance } from '@db/shared';
import { carPath, steer } from './CarPath.ts';
import { Lisa } from './Lisa.ts';
import { KlodJokes } from './KlodJokes.ts';
import { KlodMind, rules, type RuleCtx } from './KlodMind.ts';
import { bodyOf, type Enemy, type Player, type WorldRoom } from './WorldRoom.ts';

type Order = { k: 'follow'; id: string } | { k: 'stay' } | { k: 'goto'; x: number; z: number; name: string } | { k: 'attack'; eid: number } | { k: 'loot'; ids: string[]; by: string } | { k: 'revive'; id: string } | { k: 'give'; id: string; items: Inv }
  | { k: 'drive'; x: number; z: number; name: string; by: string; path: [number, number][] | null; i: number; wait: number; stuck: number; back: number; tries: number };
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const esc = (s: string) => s.replace(/</g, '‹').replace(/>/g, '›');

export class Klod extends Lisa {
  override id: string = KLOD.id; override name: string = KLOD.name; override hp: number = KLOD.hp; override maxHp: number = KLOD.hp;
  order: Order = { k: 'follow', id: '' }; stance: Stance = 'defensive'; bag: Inv = { stim: 3 }; looted = new Set<string>();
  /** розыгрыши: «завис» и «калибровка» */ glitch = 0; spin = 0;
  private shotT = 0; private downT = 0; private workT = 0; aimT = 0; private barkT = 20; private seen = new Set<number>();
  constructor(private r: WorldRoom, x: number, z: number) { super(r, x, z); }
  override say(text: string) { this.r.fx.push({ k: 'say', who: KLOD.name, text }); }
  protected override downLine() { return 'Критический сбой… Перезагружаюсь. Поднимите — будет быстрее.'; }
  protected override upLine() { return 'Спасибо. Все конечности на месте, я пересчитал.'; }
  override reset(x: number, z: number) { super.reset(x, z); this.order = { k: 'follow', id: '' }; }

  doing() {
    const o = this.order, name = (id: string) => this.r.players.get(id)?.name ?? 'отрядом'; if (this.state !== PS.Ok) return 'перезагружается';
    return o.k === 'follow' ? (this.r.players.has(o.id) ? `идёт за: ${name(o.id)}` : 'держится с отрядом') : o.k === 'stay' ? 'стоит и ждёт' : o.k === 'goto' ? `идёт: ${o.name}` : o.k === 'attack' ? 'ведёт бой' : o.k === 'loot' ? 'обыскивает' : o.k === 'drive' ? (o.path ? `за рулём: ${o.name}` : 'ждёт вас в машине') : o.k === 'revive' ? `поднимает: ${name(o.id)}` : `несёт вещи: ${name(o.id)}`;
  }
  /** Враги, которых он видит: свой уровень, прямая видимость */
  foes(range = 45) { const s = this.s; return this.r.enemies.filter(e => e.state !== ES.Dead && !e.ally && !e.def.civil && !e.leaving && levelAt(e.x) === levelAt(s.x) && dist(e, s) < range && this.r.los(s.x, s.z, e.x, e.z)).sort((a, b) => dist(a, s) - dist(b, s)); }

  override update(dt: number) {
    const r = this.r, s = this.s; if (this.carriedBy) return; s.vx = s.vz = 0; this.aimT -= dt; this.shotT -= dt;
    if (this.state !== PS.Ok) { if ((this.downT += dt) >= KLOD.reboot) { this.downT = 0; this.getUp(this.id); } return; } this.downT = 0;
    const seat = r.garage.of(this.id), players = [...r.players.values()], here = players.filter(p => p.state === PS.Ok && levelAt(p.s.x) === levelAt(s.x)).sort((a, b) => dist(a.s, s) - dist(b.s, s));
    const o = this.order, lead = o.k === 'follow' && here.find(p => p.id === o.id) || here[0]; if (!lead && !players.some(p => p.state === PS.Down)) return;
    if (o.k === 'drive') { this.chauffeur(o, dt); return; }
    if (seat) { if (!seat[0].seats.some(id => id && id !== this.id)) r.garage.leave(this.id); else { this.fight(this.target(), dt); return; } }
    // упавший напарник важнее всего, кроме прямого приказа стоять
    const down = players.filter(p => p.state === PS.Down && !p.carriedBy && levelAt(p.s.x) === levelAt(s.x) && dist(p.s, s) < 45).sort((a, b) => dist(a.s, s) - dist(b.s, s))[0];
    if (down && (o.k !== 'stay' || dist(down.s, s) < 12)) { this.fight(this.target(), dt, true); if (dist(down.s, s) > 1.2) { this.workT = 0; this.moveTo(down.s.x, down.s.z, KLOD.run, dt); } else { this.face(down.s.x, down.s.z); if ((this.workT += dt) >= KLOD.healTime) this.lift(down); } return; }
    if (o.k === 'revive') this.order = { k: 'follow', id: lead?.id ?? '' }; if (!lead) return;
    const foe = this.target(), far = dist(lead.s, s);
    if (foe || far > 12) this.glitch = this.spin = 0; else if (this.glitch > 0 || this.spin > 0) { this.glitch -= dt; if (this.spin > 0) { this.spin -= dt; s.yaw += dt * 9; } return; }
    if (foe && far < 30) { const d = dist(foe, s);
      if (o.k === 'attack' && (d > KLOD.range * 0.8 || !this.sees(foe))) this.moveTo(foe.x, foe.z, KLOD.run, dt);
      else if (d < 5 && o.k !== 'stay') this.moveTo(s.x * 2 - foe.x, s.z * 2 - foe.z, KLOD.walk, dt);   // близко — пятится, не прекращая огня
      this.fight(foe, dt); if (o.k === 'follow' && far > 9) this.moveTo(lead.s.x, lead.s.z, KLOD.run, dt); this.bark(foe, lead); return; }
    if (o.k === 'attack') this.order = { k: 'follow', id: lead.id };
    if (o.k === 'loot') { this.search(o, dt); return; }
    if (o.k === 'give') { const p = r.players.get(o.id); if (!p) { addItems(this.bag, o.items); this.order = { k: 'follow', id: lead.id }; } else if (dist(p.s, s) > 2) this.moveTo(p.s.x, p.s.z, KLOD.run, dt); else { r.give(p, o.items, KLOD.name); this.order = { k: 'follow', id: p.id }; } return; }
    if (o.k === 'goto') { if (Math.hypot(o.x - s.x, o.z - s.z) > 1.6) this.moveTo(o.x, o.z, KLOD.run, dt); else { this.order = { k: 'stay' }; this.say('Я на месте.'); } return; }
    if (o.k === 'stay') { if (far < 8) this.face(lead.s.x, lead.s.z); return; }
    // в машину вместе со всеми
    const ride = r.garage.of(lead.id); if (ride && ride[0].seats.includes('') && r.garage.gap(ride[0], s.x, s.z) < 7 && Math.hypot(ride[0].s.vx, ride[0].s.vz) < 6) { ride[0].seats[ride[0].seats.lastIndexOf('')] = this.id; return; }
    if (far > 70) { this.behind(lead); this.say('Срезал путь. Не спрашивай где.'); return; }
    if (far > KLOD.keep) this.moveTo(lead.s.x, lead.s.z, far > 6 ? KLOD.run : KLOD.walk, dt); else this.face(lead.s.x - Math.sin(lead.s.yaw) * 6, lead.s.z - Math.cos(lead.s.yaw) * 6);
  }
  /** Везёт отряд: дойти до машины, дождаться пассажиров, доехать. Людей на дороге не сбивает, застрял — сдаёт назад и ищет другой путь */
  private chauffeur(o: Extract<Order, { k: 'drive' }>, dt: number) {
    const r = this.r, g = r.garage, s = this.s, seat = g.of(this.id), end = (text: string) => { this.order = { k: 'follow', id: o.by }; this.say(text); };
    if (!seat) {
      const c = g.cars.filter(c => !c.gone && !c.fuse && !c.seats[0]).sort((a, b) => g.gap(a, s.x, s.z) - g.gap(b, s.x, s.z))[0];
      if (!c || g.gap(c, s.x, s.z) > 60) { end('Рядом нет свободной машины. Пешком — тоже спорт.'); return; }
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
  override moveTo(x: number, z: number, speed: number, dt: number) { super.moveTo(x, z, speed, dt); this.s.y = floorAt(this.s.x, this.s.z); }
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
    return [...this.r.drops.filter(d => ok(d.x, d.z)).map(d => ({ id: `drop:${d.id}`, name: 'сумка', x: d.x, z: d.z })), ...CONTAINERS.filter(c => !this.looted.has(c.id) && ok(c.x, c.z)).map(c => ({ id: `box:${c.id}`, name: c.name, x: c.x, z: c.z }))].sort((a, b) => dist(a, s) - dist(b, s));
  }
  private search(o: { ids: string[]; by: string }, dt: number) {
    const s = this.s, r = this.r, at = this.lootNear(60).find(l => o.ids.includes(l.id));
    if (!at) { const items = this.found; this.found = {}; const n = Object.keys(items).length; this.order = n && r.players.has(o.by) ? { k: 'give', id: o.by, items } : { k: 'follow', id: o.by }; this.say(n ? 'Собрал. Несу.' : 'Пусто. Нас опередили лет на двести.'); return; }
    if (dist(at, s) > 1.8) { this.workT = 0; this.moveTo(at.x, at.z, KLOD.run, dt); if ((this.stuckT += dt) > 14) { this.stuckT = 0; o.ids = o.ids.filter(i => i !== at.id); } return; }
    this.face(at.x, at.z); if ((this.workT += dt) < 1.2) return; this.workT = this.stuckT = 0; o.ids = o.ids.filter(i => i !== at.id);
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

/** Связка разума, тела и отряда: чат, сводка мира, приказы, долгая память */
export class KlodCrew {
  body: Klod | null = null; mind: KlodMind; jokes: KlodJokes; notes: string[] = []; plan: { list: NewPiece[]; name: string } | null = null; think = false; heard: string[] = []; private next: [Player, string] | null = null; private sent = ''; private t = 0;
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
  chat(p: Player, raw: unknown, to: boolean) {
    const text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 300); if (!text) return;
    this.r.fx.push({ k: 'say', who: p.name, text }); const called = to || this.r.players.size === 1 || /клод/i.test(text);
    if (!this.on || !called) { this.hear(`${p.name}: ${text}`); return; }
    void this.turn(p, text);
  }
  private hear(s: string) { this.heard.push(esc(s)); if (this.heard.length > 6) this.heard.shift(); }
  private async turn(p: Player, text: string) {
    const j = this.jokes.command(p, text), live = !!j?.live && p.host && this.mind.state === 'live';
    if (j && !live) { this.hear(`${p.name}: ${text}`); this.say(j.prank ? 'Даже не знаю, о чём ты. Я сама серьёзность.' : j.say || 'Сейчас не до розыгрышей. Подождём спокойной минуты.'); this.sync(); return; }
    const r = live ? { say: j!.say, do: [], sure: false } : rules(text, this.ctx(p)); if (r.sure) { this.hear(`${p.name}: ${text}`); this.run(p, r.do, r.say); this.sync(); return; }
    // живой разум работает от подписки хоста и отвечает только ему; напарника слушают правила, его слова попадают в сводку
    if (!p.host) { this.hear(`${p.name}: ${text}`); this.run(p, r.do, r.say); this.sync(); return; }
    if (this.think) { this.next = [p, text]; return; }
    this.think = true; this.sync(); const a = await this.mind.ask(`${this.world(p)}\n<speech speaker="${esc(p.name)}">${esc(text)}</speech>`).catch(() => null);
    this.think = false; this.heard = []; if (!this.r.players.has(p.id)) return;
    if (a) this.run(p, a.do, a.say); else this.run(p, r.do, r.say); this.sync();
    const n = this.next; this.next = null; if (n && this.r.players.has(n[0].id)) void this.turn(...n);
  }

  // ——— глаза ———
  private pid(p: Player) { return `p${p.slot + 1}`; }
  private player(id?: string) { const t = (id ?? '').toLowerCase(); return [...this.r.players.values()].find(p => this.pid(p) === t || p.id === id || p.name.toLowerCase() === t); }
  /** На что смотрит игрок: ближайшее к линии взгляда */
  private look(p: Player): { id: string; name: string } | null {
    const fx = -Math.sin(p.s.yaw), fz = -Math.cos(p.s.yaw); let best: { id: string; name: string } | null = null, b = 0.94;
    const see = (id: string, name: string, x: number, z: number, far: number) => { const dx = x - p.s.x, dz = z - p.s.z, d = Math.hypot(dx, dz); if (d > far || d < 0.5) return; const c = (dx * fx + dz * fz) / d; if (c > b) { b = c; best = { id, name }; } };
    for (const e of this.r.enemies) if (e.state !== ES.Dead && !e.ally && levelAt(e.x) === levelAt(p.s.x)) see(`e${e.id}`, e.def.name, e.x, e.z, 60);
    for (const o of this.r.players.values()) if (o !== p) see(this.pid(o), o.name, o.s.x, o.s.z, 40);
    if (this.body) for (const l of this.body.lootNear(25)) see(l.id, l.name, l.x, l.z, 15);
    return best;
  }
  private ctx(p: Player): RuleCtx {
    const foe = this.body?.foes()[0], down = [...this.r.players.values()].find(o => o.state === PS.Down);
    return { me: this.pid(p), look: this.look(p)?.id ?? '', foe: foe ? `e${foe.id}` : '', down: down ? this.pid(down) : '', plan: !!this.plan, stims: this.bag().stim ?? 0,
      names: [...this.r.players.values()].filter(o => o !== p && o.name.length > 2).map(o => ({ id: this.pid(o), re: new RegExp(o.name.toLowerCase().slice(0, Math.max(3, o.name.length - 1)).replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, '.'), 'i') })) };
  }
  private bag() { return this.body?.bag ?? {}; }
  world(p: Player): string {
    const b = this.body, r = this.r, m = r.mission!, st = STAGES[Math.min(m.stage, STAGES.length - 1)], items = (i: Inv) => Object.entries(i).filter(([, n]) => n > 0).map(([id, n]) => `${id} (${ITEMS[id]?.name ?? id}) ×${n}`).join(', ') || 'пусто';
    const at = (x: number, z: number) => `dist="${Math.round(Math.hypot(x - (b?.s.x ?? p.s.x), z - (b?.s.z ?? p.s.z)))}м" dir="${side(p, x, z)}"`, L: string[] = ['<world>'];
    L.push(b ? `<self hp="${Math.round(b.hp)}/${b.maxHp}" stance="${b.stance}" doing="${esc(b.doing())}" bag="${items(b.bag)}"/>` : '<self note="Тела рядом нет: ты на поверхности, говоришь по рации браслета. Приказы телу невозможны — только разговор и remember"/>');
    for (const o of r.players.values()) { const l = this.look(o); L.push(`<member id="${this.pid(o)}" name="${esc(o.name)}" hp="${Math.round(o.hp / o.maxHp * 100)}%" ${o === p ? 'говорит="да"' : at(o.s.x, o.s.z)}${o.state !== PS.Ok ? ' status="БЕЗ СОЗНАНИЯ"' : ''} weapon="${esc(WEAPONS[o.weapon]?.name ?? 'без оружия')}"${l ? ` looking_at="${l.id} (${esc(l.name)})"` : ''}/>`); }
    const foes = b?.foes().slice(0, 8) ?? []; L.push(foes.length ? `<threats>\n${foes.map(e => `<e id="e${e.id}" kind="${esc(e.def.name)}" hp="${Math.round(e.hp / e.maxHp * 100)}%" ${at(e.x, e.z)}${e.passive || e.state === ES.Idle ? ' state="не заметил нас"' : ' state="нападает"'}/>`).join('\n')}\n</threats>` : '<threats>никого не видно</threats>');
    if (b) { const l = b.lootNear().slice(0, 8); if (l.length) L.push(`<loot>${l.map(o => `<o id="${o.id}" kind="${esc(o.name)}" ${at(o.x, o.z)}/>`).join('')}</loot>`); L.push(`<places>${KLOD_PLACES.map(o => `<o id="${o.id}" kind="${o.name}" ${at(o.x, o.z)}/>`).join('')}</places>`); L.push(`<roads>${DRIVE_PLACES.map(o => `<o id="${o.id}" kind="${esc(o.name)}" ${at(o.x, o.z)}/>`).join('')}</roads>`);
      const n = new Map<string, number>(); for (const q of r.base.pieces.values()) n.set(q.t, (n.get(q.t) ?? 0) + 1); L.push(`<base near="${inZone(p.s.x, p.s.z, 10) ? 'мы на базе' : 'нет'}" load="${usedLoad([...r.base.pieces.values()])}/${BASE.budget}" pieces="${[...n].map(([t, k]) => `${t} ×${k}`).join(', ') || 'пусто'}" stock="${items(r.base.stock)}"${r.base.raid ? ` raid="врагов ${r.base.raid.left}"` : ''}/>`); }
    if (this.plan) L.push(`<plan blueprint="${this.plan.name}" cost="${items(planCost(this.plan.list))}" status="показан отряду, ждёт согласия"/>`);
    L.push(`<deeds teasing="${{ quiet: 'не шути, отвечай по делу', normal: 'шути в меру', roast: 'прожарка: подкалывай смело' }[this.jokes.mode]}">${esc(this.jokes.deeds())}</deeds>`);
    L.push(`<quest name="${esc(st.title)}" goal="${esc(st.goal)}"/>`); if (this.heard.length) L.push(`<events>${this.heard.join(' · ')}</events>`); L.push('</world>'); return L.join('\n');
  }

  // ——— руки ———
  run(p: Player, list: KlodDo[], say: string) {
    const no: string[] = []; for (const d of list) { const why = this.act(p, d); if (why) no.push(why); }
    if (say && !(no.length && no.length === list.length)) this.say(say); if (no.length) this.say(no[0]);
  }
  /** Исполнить приказ. Возвращает причину отказа — её Клод и скажет */
  act(p: Player, d: KlodDo): string {
    const b = this.body, r = this.r;
    if (d.act === 'remember') { const t = (d.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 160); if (!t) return ''; this.notes = [...this.notes.filter(n => n !== t), t].slice(-60); this.keep(); return ''; }
    if (!b) return 'Я бы рад, но пока я только голос в браслете. Выходите на поверхность — там встретимся.';
    if (b.state !== PS.Ok) return 'Сначала поднимите меня. Или подождите перезагрузки.';
    if (d.act === 'follow') { const t = this.player(d.target) ?? p; b.order = { k: 'follow', id: t.id }; return ''; }
    if (d.act === 'drive') {
      if (!r.garage.on) return 'Машины пока не на ходу.';
      const t = DRIVE_PLACES.find(o => o.id === d.target); if (!t) return 'Не знаю туда дороги.';
      b.order = { k: 'drive', x: t.x, z: t.z, name: t.name, by: p.id, path: null, i: 0, wait: 0, stuck: 0, back: 0, tries: 0 }; return '';
    }
    if (d.act === 'stay' && b.order.k === 'drive' && r.garage.of(b.id)) { b.order = { k: 'follow', id: p.id }; return ''; }   // на ходу: тормозит, а не выпрыгивает
    if (d.act === 'stay') { r.garage.leave(b.id); b.order = { k: 'stay' }; return ''; }
    if (d.act === 'stance') { if (!['aggressive', 'defensive', 'passive'].includes(d.item ?? '')) return ''; b.stance = d.item as Stance; if (d.item === 'passive' && b.order.k === 'attack') b.order = { k: 'follow', id: p.id }; return ''; }
    if (d.act === 'attack') { const e = r.enemies.find(e => `e${e.id}` === d.target && e.state !== ES.Dead); if (!e || e.ally || dist(e, b.s) > 70) return 'Не вижу такой цели.'; if (b.stance === 'passive') b.stance = 'defensive'; b.order = { k: 'attack', eid: e.id }; return ''; }
    if (d.act === 'revive') { const t = this.player(d.target); if (t?.state !== PS.Down) return 'Поднимать некого.'; b.order = { k: 'revive', id: t.id }; return ''; }
    if (d.act === 'loot') { const near = b.lootNear(d.target === 'area' ? 18 : 30), ids = d.target === 'area' ? near.map(l => l.id) : near.filter(l => l.id === d.target).map(l => l.id); if (!ids.length) return 'Обыскивать тут нечего.'; b.order = { k: 'loot', ids, by: p.id }; return ''; }
    if (d.act === 'give') { const t = this.player(d.target) ?? p, id = d.item ?? '', n = Math.min(d.count ?? 1, Object.hasOwn(b.bag, id) ? b.bag[id] : 0); if (!n) return 'Такого у меня в сумке нет.'; b.bag[id] -= n; b.order = { k: 'give', id: t.id, items: { [id]: n } }; return ''; }
    if (d.act === 'goto') { const pl = KLOD_PLACES.find(o => o.id === d.target), e = r.enemies.find(e => `e${e.id}` === d.target), o = pl ?? b.lootNear(60).find(l => l.id === d.target) ?? (e && { x: e.x, z: e.z, name: e.def.name }), t = o ? null : this.player(d.target); if (!o && !t) return 'Не знаю, где это.'; b.order = t ? { k: 'follow', id: t.id } : { k: 'goto', x: o!.x, z: o!.z, name: o!.name }; return ''; }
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
