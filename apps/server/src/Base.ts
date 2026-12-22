// База банды на сервере: стройка, склад, опора, турели, налёт, точки возрождения. Правила — packages/shared/src/building.ts,
// описание — docs/systems/building.md. Сервер решает всё: клиент присылает желание («поставить стену сюда»), в ответ идут изменения.
import { STATION, moveBase, BASE, BASE_CX, BASE_CZ, BASE_STOCK, BUILDER, BUILT, Grid, PIECES, PILES, PILE_BACK, PAINTS, BLUEPRINTS, MATS, SALVAGE, ITEMS, ENEMIES, ES, PS, S, LEVEL, SLAB,
  addItems, basePath, cellAt, cellCenter, checkPlace, checkPlan, expandPlan, inZone, lacking, levelAt, levelY, pieceBoxes, pieceCost, pieceHp, planCost, powerOf, pushOut, setBuilt, unsupported, WORLD,
  type BaseSave, type Inv, type Mat, type MsgBase, type NewPiece, type Piece } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';

const REACH = 11;          // м: дальше от игрока — не достать
const UNDO = 60;           // с: снос возвращает всё, потом — три четверти
const RAID_REST = 60;      // с между налётами
const num = (v: unknown, a: number, b: number) => Math.max(a, Math.min(b, Number.isFinite(+(v as number)) ? +(v as number) : 0));
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export class Base {
  pieces = new Map<number, Piece>(); stock: Inv = { ...BASE_STOCK }; nextId = 1;
  private born = new Map<number, number>();      // когда поставлено — для полного возврата
  private last = new Map<string, number[][]>();  // последние постановки игрока — для отмены
  beds = new Map<string, number>();              // житель → его кровать
  private pileAt = new Map<string, number>();    // куча разобрана до этого времени
  private turrets = new Map<number, Enemy>();
  raid: { left: number; t: number } | null = null; private raidRest = 0; private tickT = 0;
  constructor(private r: WorldRoom) { setBuilt([]); }

  private get now() { return this.r.tick / 30; }
  open() { return !!this.r.mission && this.r.mission.stage >= S.light; }
  private deny(p: Player, text: string) { p.client?.send('fx', { fx: [{ k: 'deny', id: 'base', text }] }); }
  full(): MsgBase { return { rev: BUILT.rev, full: true, add: [...this.pieces.values()], stock: this.stock, raid: this.raid && { ...this.raid }, piles: this.gone() }; }
  private gone() { return PILES.filter(q => (this.pileAt.get(q.id) ?? 0) > this.now).map(q => q.id); }
  /** Изменения — всем; столкновения пересчитаны до рассылки */
  private sync(add: Piece[], del: number[] = []) {
    setBuilt(this.pieces.values());
    if (del.length) { for (const d of del) { this.born.delete(d); const t = this.turrets.get(d); if (t) { this.r.enemies = this.r.enemies.filter(e => e !== t); this.turrets.delete(d); } } for (const [k, v] of this.beds) if (del.includes(v)) this.beds.delete(k); }
    this.r.broadcast('base', { rev: BUILT.rev, add, del, stock: this.stock } satisfies MsgBase);
  }
  private sendStock() { this.r.broadcast('base', { rev: BUILT.rev, stock: this.stock, raid: this.raid && { ...this.raid }, piles: this.gone() } satisfies MsgBase); }

  // ——— сообщения игрока ———
  on(p: Player, m: any) {
    if (!this.open() || p.state !== PS.Ok || p.carrying || p.ride || this.r.garage.of(p.id)) return;
    const what = String(m?.do ?? '');
    if (what === 'place') this.place(p, m);
    else if (what === 'plan') this.plan(p, m);
    else if (what === 'remove') this.remove(p, num(m.id, 0, 1e9));
    else if (what === 'paint') this.paint(p, num(m.id, 0, 1e9), num(m.c, 0, PAINTS.length - 1) | 0);
    else if (what === 'undo') this.undo(p);
    else if (what === 'fix') this.fix(p, num(m.id, 0, 1e9));
    else if (what === 'use') this.use(p, num(m.id, 0, 1e9));
    else if (what === 'stock') this.move(p, String(m.item), num(m.n, -999, 999) | 0);
    else if (what === 'stockall') this.stockAll(p);
    else if (what === 'text') { const q = this.pieces.get(num(m.id, 0, 1e9)); if (q?.t === 'neon' && this.reach(p, q)) { q.text = String(m.text ?? '').replace(/[^\p{L}\p{N} !?.,\-№+]/gu, '').trim().toUpperCase().slice(0, 12); this.sync([q]); } }
  }
  private where(q: NewPiece): [number, number] { const k = PIECES[q.t].kind; if (k === 'free' || k === 'sign') return [q.x, q.z]; const [x, z] = cellCenter(q.gx, q.gz); return k === 'edge' ? q.dir === 0 ? [x, z - 1] : [x - 1, z] : [x, z]; }
  private reach(p: Player, q: NewPiece) { const [x, z] = this.where(q); return Math.hypot(p.s.x - x, p.s.z - z) < REACH; }
  /** Числам из сети не верим: сетка — целые, мебель — шаг 25 см и 15° */
  private clean(m: any): NewPiece | null {
    const t = String(m?.t), d = Object.hasOwn(PIECES, t) ? PIECES[t] : null; if (!d) return null; const mat = (Object.hasOwn(MATS, String(m.m)) ? m.m : 'metal') as Mat;
    const free = d.kind === 'free' || d.kind === 'sign', step = Math.PI / 12;
    return { t, m: mat, gx: num(m.gx, -2, 99) | 0, gz: num(m.gz, -2, 99) | 0, lv: num(m.lv, 0, 9) | 0, dir: m.dir ? 1 : 0, x: free ? r3(num(m.x, 0, 999)) : 0, z: free ? r3(num(m.z, -999, 999)) : 0,
      rot: r3(Math.round(num(m.rot, -99, 99) / step) * step), ...(t === 'neon' ? { text: 'СИНИЕ ПИЖАМЫ'.slice(0, 12) } : {}) };
  }
  /** Никого не замуровать: деталь не ставится сквозь человека */
  someone(list: NewPiece[]): string {
    for (const q of list) for (const b of pieceBoxes(q)) { if (b.slab && !b.y) continue;
      for (const o of this.r.players.values()) if (Math.abs(o.s.x - b.x) < b.w / 2 + 0.25 && Math.abs(o.s.z - b.z) < b.d / 2 + 0.25 && o.s.y < b.h - 0.1 && o.s.y + 1.7 > (b.y ?? 0)) return o.name; }
    return '';
  }
  private pay(p: Player, cost: Inv): string {
    const miss = lacking(cost, [this.stock, p.inv]); if (miss.length) return 'Не хватает: ' + miss.map(([r, n]) => `${ITEMS[r]?.name.toLowerCase() ?? r} ${n}`).join(', ');
    for (const [r, n] of Object.entries(cost)) { const a = Math.min(n, this.stock[r] ?? 0); this.stock[r] = (this.stock[r] ?? 0) - a; if (n > a) this.r.take(p, r, n - a); }   // сначала со склада, потом из карманов
    return '';
  }
  private add(p: Player, q: NewPiece): Piece { const n: Piece = { ...q, id: this.nextId++, hp: pieceHp(PIECES[q.t], q.m), by: p.name }; this.pieces.set(n.id, n); this.born.set(n.id, this.now); return n; }
  private place(p: Player, m: any) {
    const q = this.clean(m.p); if (!q) return; if (!this.reach(p, q)) { this.deny(p, 'Далеко'); return; }
    if (this.raid && PIECES[q.t].kind === 'cell') { this.deny(p, 'Идёт налёт — фундаменты и полы потом'); return; }
    const ok = checkPlace(q, new Grid(this.pieces.values())); if (!ok.ok) { this.deny(p, ok.why); return; }
    const who = this.someone([q]); if (who) { this.deny(p, `Мешает: ${who}`); return; }
    const no = this.pay(p, pieceCost(PIECES[q.t], q.m)); if (no) { this.deny(p, no); return; }
    const n = this.add(p, q); this.remember(p, [n.id]); this.sync([n]); this.r.fx.push({ k: 'build', what: 'place', x: this.where(n)[0], z: this.where(n)[1], lv: n.lv, by: p.id, t: n.t });
    this.r.mission?.towns.story.onBaseChanged();
  }
  private plan(p: Player, m: any) {
    const id = String(m.id); if (!Object.hasOwn(BLUEPRINTS, id) || this.raid) return;
    const list = expandPlan(id, num(m.gx, -9, 99) | 0, num(m.gz, -9, 99) | 0, num(m.r, 0, 3) | 0, (Object.hasOwn(MATS, String(m.m)) ? m.m : 'metal') as Mat); if (!list.length || !this.reach(p, list[0])) { this.deny(p, 'Далеко'); return; }
    this.build(p, list);
  }
  /** Поставить несколько деталей разом (чертёж игрока или постройка Клода). Возвращает причину отказа */
  build(p: Player, list: NewPiece[]): string {
    const ok = checkPlan(list, new Grid(this.pieces.values())), who = ok.ok ? this.someone(list) : '', no = !ok.ok ? ok.why : who ? `Мешает: ${who}` : this.pay(p, planCost(list));
    if (no) { this.deny(p, no); return no; }
    const add = list.map(q => this.add(p, q)); this.remember(p, add.map(a => a.id)); this.sync(add);
    const [x, z] = this.where(list[0]); this.r.fx.push({ k: 'build', what: 'plan', x, z, lv: 0, by: p.id, t: '' });
    this.r.mission?.towns.story.onBaseChanged();
    return '';
  }
  private remember(p: Player, ids: number[]) { const l = this.last.get(p.id) ?? []; l.push([this.now, ...ids]); if (l.length > 20) l.shift(); this.last.set(p.id, l); }
  private undo(p: Player) {
    const l = this.last.get(p.id); while (l?.length) { const [t, ...ids] = l.pop()!; if (this.now - t > UNDO) break; const alive = ids.filter(i => this.pieces.has(i)); if (!alive.length) continue; this.take(p, alive); return; }
    this.deny(p, 'Отменять нечего');
  }
  /** Покрасить деталь: бесплатно, цвет видят все и он сохраняется */
  private paint(p: Player, id: number, c: number) { const q = this.pieces.get(id); if (!q || (q.c ?? 0) === c) return; if (!this.reach(p, q)) { this.deny(p, 'Далеко'); return; } if (c) q.c = c; else delete q.c; this.sync([q]); }
  private remove(p: Player, id: number) { const q = this.pieces.get(id); if (!q) return; if (!this.reach(p, q)) { this.deny(p, 'Далеко'); return; } if (this.raid) { this.deny(p, 'Идёт налёт — разбирать нельзя'); return; } this.take(p, [id]); }
  /** Разобрать детали и всё, что на них держалось; материалы — на склад */
  private take(p: Player, ids: number[]) {
    const gone: Piece[] = []; let next = ids.map(i => this.pieces.get(i)!).filter(Boolean);
    while (next.length) { for (const q of next) { this.pieces.delete(q.id); gone.push(q); } next = unsupported(new Grid(this.pieces.values())); }
    for (const q of gone) { const k = this.now - (this.born.get(q.id) ?? -1e9) < UNDO ? 1 : 0.75; for (const [r, n] of Object.entries(pieceCost(PIECES[q.t], q.m))) this.stock[r] = (this.stock[r] ?? 0) + Math.floor(n * k + 0.25); }
    this.sync([], gone.map(q => q.id)); const [x, z] = this.where(gone[0]); this.r.fx.push({ k: 'build', what: 'remove', x, z, lv: gone[0].lv, by: p.id, t: gone[0].t });
  }
  /** Ремонт: четверть цены за полную прочность */
  private fix(p: Player, id: number) {
    const q = this.pieces.get(id); if (!q || !this.reach(p, q)) return; const d = PIECES[q.t], full = pieceHp(d, q.m); if (q.hp >= full) return;
    const no = this.pay(p, Object.fromEntries(Object.entries(pieceCost(d, q.m)).map(([r, n]) => [r, Math.ceil(n / 4)]))); if (no) { this.deny(p, no); return; }
    q.hp = full; this.sync([q]); const [x, z] = this.where(q); this.r.fx.push({ k: 'build', what: 'fix', x, z, lv: q.lv, by: p.id, t: q.t });
  }
  /** Удар врага по детали (или взрыв): проломили — рушится и всё, что на ней держалось */
  hit(q: Piece, dmg: number) {
    if (!this.pieces.has(q.id)) return; q.hp -= dmg; const [x, z] = this.where(q);
    this.r.fx.push({ k: 'build', what: q.hp > 0 ? 'hit' : 'break', x, z, lv: q.lv, by: '', t: q.t });
    if (q.hp > 0) { this.r.broadcast('base', { rev: BUILT.rev, add: [q] } satisfies MsgBase); return; }
    const gone: Piece[] = []; let next = [q]; while (next.length) { for (const o of next) { this.pieces.delete(o.id); gone.push(o); } next = unsupported(new Grid(this.pieces.values())); }
    this.sync([], gone.map(o => o.id));
  }

  // ——— склад и предметы ———
  nearStock(p: Player) { return Math.hypot(p.s.x - BUILDER[0], p.s.z - BUILDER[1]) < 3.2 || this.nearPiece(p, 'chest'); }
  nearPiece(p: Player, t: string) { return [...this.pieces.values()].some(q => q.t === t && Math.hypot(q.x - p.s.x, q.z - p.s.z) < 3 && Math.abs(levelY(q.lv) - SLAB - p.s.y) < 1.5); }
  private move(p: Player, item: string, n: number) {
    if (!this.nearStock(p) || ITEMS[item]?.cat !== 'part') return;
    if (n > 0) { const k = Math.min(n, p.inv[item] ?? 0); if (!k) return; this.r.take(p, item, k); this.stock[item] = (this.stock[item] ?? 0) + k; }
    else { const k = Math.min(-n, this.stock[item] ?? 0); if (!k) return; this.stock[item] -= k; this.r.give(p, { [item]: k }, 'склад базы'); }
    this.sendStock();
  }
  /** Сложить все компоненты и разобрать хлам прямо на склад */
  private stockAll(p: Player) {
    if (!this.nearStock(p)) return; let any = false;
    for (const [id, n] of Object.entries({ ...p.inv })) { if (!(n > 0)) continue; const part = ITEMS[id]?.cat === 'part', out = ITEMS[id]?.cat === 'junk' ? SALVAGE[id] : undefined; if (!part && !out) continue;
      delete p.inv[id]; any = true; addItems(this.stock, part ? { [id]: n } : Object.fromEntries(Object.entries(out!).map(([k, v]) => [k, v * n]))); }
    if (any) { this.r.sendInv(p); this.sendStock(); this.r.fx.push({ k: 'build', what: 'stock', x: p.s.x, z: p.s.z, lv: 0, by: p.id, t: '' }); } else this.deny(p, 'Нет ни компонентов, ни хлама');
  }
  private use(p: Player, id: number) {
    const q = this.pieces.get(id); if (!q || Math.hypot(q.x - p.s.x, q.z - p.s.z) > 3) return;
    if (q.t === 'bed') { this.beds.set(p.heroId || p.id, q.id); p.hp = this.raid ? p.hp : p.maxHp; this.r.mission?.say(p.name, 'Это моя койка. Теперь есть куда возвращаться.'); }
    if (q.t === 'chest') p.client?.send('panel', { kind: 'stock', id: 'stock' });
    if (q.t === 'bench') p.client?.send('panel', { kind: 'bench', id: 'bench' });
    if (q.t === 'neon') p.client?.send('panel', { kind: 'neon', id: String(q.id) });
    if (q.t === 'bell') this.startRaid(p);
  }
  pileBusy(id: string) { return (this.pileAt.get(id) ?? 0) > this.now; }
  pile(p: Player, id: string) {
    const q = PILES.find(o => o.id === id); if (!q || this.pileBusy(id)) return;
    this.pileAt.set(id, this.now + PILE_BACK); addItems(this.stock, q.give); this.sendStock();
    this.r.mission?.say(p.name, 'На склад: ' + Object.entries(q.give).map(([r, n]) => `${ITEMS[r].name.toLowerCase()} ${n}`).join(', '));
  }
  /** Где возродиться: своя кровать, потом Маяк — если это ближе к месту гибели, чем обычная точка */
  spawn(p: Player, x: number, z: number, usual: [number, number]): [number, number, number] | null {
    if (!this.open() || levelAt(x) !== 4) return null;
    const bed = this.pieces.get(this.beds.get(p.heroId || p.id) ?? -1), q = bed ?? [...this.pieces.values()].find(o => o.t === 'beacon'); if (!q) return null;
    if (Math.hypot(q.x - x, q.z - z) > Math.hypot(usual[0] - x, usual[1] - z)) return null;
    const a = q.rot + Math.PI / 2, s = { x: q.x - Math.sin(a) * 1.1, z: q.z - Math.cos(a) * 1.1, y: q.lv ? levelY(q.lv) : BUILT.grid.slab(...cellAt(q.x, q.z), 0) ? SLAB : 0 }; pushOut(s, WORLD.boxes, 0.35); return [s.x, s.y, s.z];
  }

  // ——— налёт ———
  private startRaid(p: Player) {
    const m = this.r.mission!; if (this.raid) return;
    if (this.raidRest > 0) { this.deny(p, `Пустошь ещё отдыхает: ${Math.ceil(this.raidRest)} с`); return; }
    const [, k] = this.r.scale(), strength = Math.min(3, this.pieces.size / 40), n = Math.round((5 + strength * 2) * k), guns = Math.max(1, Math.round(n * 0.35)), a0 = Math.random() * 6.28;
    for (let i = 0; i < n; i++) { const a = a0 + (i / n - 0.5) * 1.3, e = this.r.spawnAt(ENEMIES[i < guns ? 'raider' : 'ghoul'] ?? ENEMIES.ghoul, BASE_CX + Math.sin(a) * 44, BASE_CZ + Math.cos(a) * 44);
      pushOut(e, WORLD.boxes, 0.35); e.tag = 'raid'; e.state = ES.Chase; e.alert = 999; }
    this.raid = { left: n, t: 0 }; m.say(p.name, 'Бью в колокол! Все на стены!'); m.say('Радио', 'Слышу звон у старой заправки «Атом-Ойл». Гости уже идут на звук.'); this.sendStock();
  }
  private endRaid(won: boolean) {
    const r = this.r, m = r.mission!; r.enemies = r.enemies.filter(e => e.tag !== 'raid' || e.state === ES.Dead); this.raid = null; this.raidRest = RAID_REST; this.sendStock();
    if (!won) { m.say('Радио', 'Колокол замолчал. Гости разошлись по своим делам.'); return; }
    const caps = 40 + Math.min(80, this.pieces.size); for (const p of r.players.values()) r.give(p, { caps }, 'налёт отбит'); r.giveXp(120, 'Налёт отбит'); addItems(this.stock, { steel: 8, screw: 6, cloth: 3 }); this.sendStock();
    if (m.lisa) m.say('Лиза', 'Стоит! Ну… почти вся стоит.'); else m.say('Радио', 'Говорят, у заправки отбились. Крыша на месте, звон тоже.');
    m.towns.story.onBaseRaidWon();
  }

  /** Враги исчезли не победой (Mission.foesLost): налёт проигран, наград нет */
  foesLost() { if (this.raid) this.endRaid(false); }

  update(dt: number) {
    if (!this.open()) { if (this.raid) this.raid = null; return; }
    if (this.raidRest > 0) this.raidRest -= dt;
    if (this.raid) { this.raid.t += dt; const left = this.r.enemies.filter(e => e.tag === 'raid' && e.state !== ES.Dead).length; if (left !== this.raid.left) { this.raid.left = left; this.sendStock(); }
      if (!left) this.endRaid(true); else if (this.raid.t > 300 || ![...this.r.players.values()].some(p => Math.hypot(p.s.x - BASE_CX, p.s.z - BASE_CZ) < 90)) this.endRaid(false); }
    if ((this.tickT += dt) < 1) return; this.tickT = 0;
    const back = PILES.some(q => { const t = this.pileAt.get(q.id); if (t && t <= this.now) { this.pileAt.delete(q.id); return true; } return false; }); if (back) this.sendStock();
    // турели: деталь даёт союзную турель, пока хватает тока
    const { make, need } = powerOf(this.pieces.values()), on = make >= need && make > 0;
    for (const q of this.pieces.values()) { if (q.t !== 'turret') continue; let e = this.turrets.get(q.id);
      if (on && (!e || !this.r.enemies.includes(e))) { e = this.r.spawnAt(ENEMIES.turret, q.x, q.z); e.ally = true; e.tag = 'base'; e.yaw = q.rot; this.turrets.set(q.id, e); }
      else if (!on && e) { this.r.enemies = this.r.enemies.filter(o => o !== e); this.turrets.delete(q.id); } }
  }
  /** Путь врага через базу; стена на пути вплотную — бьёт по ней. true — враг занят стеной */
  walk(e: Enemy, tx: number, tz: number): { to: [number, number]; busy: boolean } | null {
    const s = basePath(e.x, e.z, tx, tz); if (!s) return null; if (!s.wall) return { to: s.to, busy: false };
    const [x, z] = this.where(s.wall), d = s.wall.dir === 0 ? Math.abs(z - e.z) : Math.abs(x - e.x); if (d > 0.75) return { to: s.to, busy: false };
    const q = this.pieces.get(s.wall.id); if (!q) return { to: s.to, busy: false }; e.yaw = Math.atan2(s.to[0] - e.x, s.to[1] - e.z);
    if (e.t <= 0) { e.t = Math.max(0.9, e.def.cooldown); this.r.fx.push({ k: 'atk', eid: e.id }); this.hit(q, Math.max(12, e.def.dmg)); } return { to: s.to, busy: true };
  }
  /** Цель забралась выше: враг ломает ближайшую опору под ней */
  undermine(e: Enemy): boolean {
    let best: Piece | null = null, bd = 1.6; for (const q of this.pieces.values()) { if (q.lv || PIECES[q.t].kind !== 'edge' && q.t !== 'stairs') continue; const [x, z] = this.where(q), d = Math.hypot(x - e.x, z - e.z); if (d < bd) { bd = d; best = q; } }
    if (!best) return false; const [x, z] = this.where(best); e.yaw = Math.atan2(x - e.x, z - e.z); if (e.t <= 0) { e.t = Math.max(0.9, e.def.cooldown); this.r.fx.push({ k: 'atk', eid: e.id }); this.hit(best, Math.max(12, e.def.dmg)); } return true;
  }
  /** Взрыв рейдерской или своей гранаты, взрыв машины */
  blast(x: number, y: number, z: number, dmg: (d: number) => number) {
    if (!inZone(x, z, 5)) return; for (const q of [...this.pieces.values()]) { if (q.t === 'foundation') continue; const [a, b] = this.where(q), n = dmg(Math.hypot(a - x, b - z, (q.lv ? levelY(q.lv) : 0) + LEVEL * 0.3 - y)); if (n > 5) this.hit(q, n * 0.8); }
  }
  save(): BaseSave { return { pieces: [...this.pieces.values()], stock: this.stock, nextId: this.nextId, at: [STATION.x, STATION.z] }; }
  restore(b?: BaseSave) {
    this.pieces.clear(); this.turrets.clear(); this.beds.clear();
    if (b && Array.isArray(b.pieces)) { b = moveBase(b); for (const q of b.pieces) if (PIECES[q.t] && MATS[q.m] && Number.isInteger(q.id)) this.pieces.set(q.id, q); this.stock = { ...b.stock }; this.nextId = Math.max(b.nextId || 1, ...[...this.pieces.keys()].map(k => k + 1)); }
    setBuilt(this.pieces.values()); this.r.broadcast('base', this.full());
  }
}
