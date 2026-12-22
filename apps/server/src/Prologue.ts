// M00, сцены 5–6: тир Хвата и ночная дверь серверной. Шаги и места — packages/shared/src/prologue.ts.
// Оружие в тире казённое: на отбое сдаётся, и побег начинается как раньше — без ствола, со стартовым набором.
import { ENEMIES, ES, PS, S, m00Step, M00_LINES, RANGE_TARGETS, RANGE_DUMMIES, RANGE_STACK, type Interactable, type M00Step } from '@db/shared';
import type { Mission } from './Mission.ts';
import type { WorldRoom, Player } from './WorldRoom.ts';

const DT = 1 / 30, AMMO = 36;
/** Отбой длится столько: экран темнеет, Хват уходит */
const NIGHT = 4;
/** От конца записи до сирены — дослушать Веру */
const TAPE = 7;

export class Prologue {
  private t = 0;
  private tag = 'range';
  /** Казённое на руках: что было у жителя до стойки — столько и останется после отбоя (свой пистолет не отбираем) */
  private loan = new Map<string, { own: boolean; ammo: number; nade: number }>();
  constructor(private m: Mission, private r: WorldRoom) {}
  get step(): M00Step | null { return this.m.stage === S.alarm ? m00Step(this.m.flags) : null; }

  /** Новый мир: вместо тревоги — тир */
  begin() { this.m.flags.m00 = true; this.r.enemies = []; this.m.setStage(S.alarm); this.hvat(M00_LINES.start); }
  /** Начало стадии, загрузка сохранения, возврат с чекпоинта: расставить то, что нужно на этом шаге */
  enter() {
    this.t = 0; this.r.enemies = this.r.enemies.filter(e => e.tag !== this.tag);
    const s = this.step;
    if (s === 'shot') this.put('target', RANGE_TARGETS); if (s === 'fist') this.put('dummy', RANGE_DUMMIES); if (s === 'nade') this.put('dummy', RANGE_STACK, 12);   // чучела валит и неточный бросок
  }
  private hvat(text: string) { this.m.say('Офицер Хват', text); }
  private put(type: string, at: [number, number][], hp = ENEMIES[type].hp) { for (const [x, z] of at) { const e = this.r.spawnAt(ENEMIES[type], x, z, { passive: true }); e.hp = e.maxHp = hp; e.yaw = 0; e.tag = this.tag; } }
  private left() { return this.r.enemies.some(e => e.tag === this.tag && e.state !== ES.Dead); }
  private pass(s: M00Step) { this.m.flags[`m00_${s}`] = true; this.enter(); this.m.sync(); this.r.saveAll(); }

  /** Своё начало действия: рычаг держат, а не нажимают. true — обработано */
  startUse(p: Player, it: Interactable): boolean {
    if (it.id !== 'm00_lever') return false;
    if (this.r.players.size === 1) p.use = { id: it.id, t: 0, hold: 2, how: 'Заклинить рычаг ящиком' };
    else { p.use = { id: it.id, t: 0, hold: 0, how: 'lever' }; this.m.say(p.name, M00_LINES.lever); }
    return true;
  }
  /** true — время удержания сейчас не идёт: рычаг держат сколько нужно, а код без рычага не вводится */
  holding(p: Player, it: Interactable): boolean {
    if (it.id === 'm00_lever') return p.use!.how === 'lever';
    if (it.id !== 'm00_panel' || this.m.flags.m00_wedge) return false;
    if ([...this.r.players.values()].some(o => o !== p && o.use?.id === 'm00_lever' && o.use.here !== false)) return false;
    p.use = null; this.r.fx.push({ k: 'deny', id: it.id, text: 'Панель без питания — кто-то должен держать рычаг в тоннеле' });
    return true;
  }
  complete(p: Player, id: string) {
    const f = this.m.flags;
    if ((id === 'm00_rack' || id === 'm00_skip') && this.step === 'night') return;
    if (id === 'm00_rack') {
      this.lend(p);
      const need = AMMO - (p.inv.ammo10 ?? 0), got = { ...(p.inv.pistol10 ? {} : { pistol10: 1 }), ...(need > 0 ? { ammo10: need } : {}) };
      if (Object.keys(got).length) this.r.give(p, got, 'стойка'); else this.r.fx.push({ k: 'deny', id, text: 'Патронов у вас хватает' });
    }
    if (id === 'm00_skip') this.night();
    if (id === 'm00_journal' && !f.m00_code) { this.m.say(p.name, M00_LINES.code); this.pass('code'); }
    if (id === 'm00_lever') { f.m00_wedge = true; this.m.say(p.name, 'Держится. Теперь код.'); this.m.sync(); }
    if (id === 'm00_panel' && !f.m00_door) { for (const o of this.r.players.values()) if (o.use?.id === 'm00_lever') o.use = null; this.m.say('Панель', M00_LINES.door); this.pass('door'); }
    if (id === 'm00_tape' && !f.m00_tape) { for (const o of this.r.players.values()) if (!o.inv.tape1) this.r.give(o, { tape1: 1 }, 'стол в серверной'); this.m.say('Вера', M00_LINES.vera); this.pass('tape'); }
  }
  /** Отбой: казённое — на стойку, у каждого остаётся его стартовый набор */
  private night() {
    for (const s of ['kit', 'shot', 'fist', 'nade']) this.m.flags[`m00_${s}`] = true;
    this.hvat(M00_LINES.night);
    for (const p of this.r.players.values()) this.strip(p);
    this.r.nades = []; this.enter(); this.m.sync(); this.r.saveAll();
  }
  private lend(p: Player) { if (!this.loan.has(p.id)) this.loan.set(p.id, { own: p.inv.pistol10 > 0, ammo: p.inv.ammo10 ?? 0, nade: p.inv.nade ?? 0 }); }
  private strip(p: Player) {
    const was = this.loan.get(p.id); if (!was) return; this.loan.delete(p.id);
    if (!was.own) { delete p.inv.pistol10; delete p.mags.pistol10; p.weapon = ''; p.ammo = 0; }
    for (const [k, n] of [['ammo10', was.ammo], ['nade', was.nade]] as const) { if (n) p.inv[k] = n; else delete p.inv[k]; }
    this.r.sendInv(p); this.r.sendRoster();
  }

  update() {
    const r = this.r, s = this.step, ps = [...r.players.values()]; if (!ps.length) return;
    this.t += DT;
    // рычаг держат — панель у серверной светится у всех
    const held = ps.some(p => p.use?.id === 'm00_lever' && p.use.how === 'lever' && p.use.here); if (held !== !!this.m.flags.m00_held) { if (held) this.m.flags.m00_held = true; else delete this.m.flags.m00_held; this.m.sync(); }
    if (s === 'kit' && ps.every(p => p.inv.pistol10 > 0)) { this.hvat(M00_LINES.shot); this.pass('kit'); }
    else if (s === 'shot' && !this.left()) { this.hvat(M00_LINES.fist); this.pass('shot'); }
    else if (s === 'fist' && !this.left()) { this.hvat(M00_LINES.nade); this.pass('fist'); this.nades(); }
    else if (s === 'nade') {
      if (!this.left()) { this.night(); return; }
      if (!r.nades.length && this.t > 3 && ps.some(p => p.state === PS.Ok && !(p.inv.nade > 0))) { this.t = 0; this.hvat(M00_LINES.more); this.nades(); }
    } else if (s === 'night' && this.t >= NIGHT) this.pass('night');
    else if (s === null && this.t >= TAPE) this.end();
  }
  private nades() { for (const p of this.r.players.values()) { this.lend(p); if (!(p.inv.nade > 0)) this.r.give(p, { nade: 1 }, 'Офицер Хват'); } }
  /** Сирена: дальше — обычное начало побега */
  private end() {
    const f = this.m.flags; for (const k of Object.keys(f)) if (k.startsWith('m00')) delete f[k];
    this.r.enemies = this.r.enemies.filter(e => e.tag !== this.tag);
    for (const p of this.r.players.values()) this.strip(p);
    this.m.stats.clear(); this.m.t = 0;
    this.m.say('Громкоговоритель', M00_LINES.alarm); this.m.setStage(S.alarm);
  }
}
