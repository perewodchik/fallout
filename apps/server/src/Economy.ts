// Экономика на сервере (M5): торговля, разбор хлама, верстак (химия и моды пистолета), доска заказов.
// Числа и формулы — packages/shared/src/economy.ts; документы — docs/systems/inventory-economy.md, crafting-mods.md
import { SHOPS, shopDisc, buyPrice, sellPrice, canSellTo, lotSize, SALVAGE, RECIPES, MODS, JOBS, JOB_COOLDOWN, hasItems, modGun, weaponOf, WEAPONS, ENEMIES, ES, PS, INTERACT, ITEMS,
  type Inv, type JobState, type MsgShop } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';
import { valueOf } from './Mission.ts';

const near = (p: Player, id: string, extra = 1.2) => { const it = INTERACT.find(i => i.id === id); return !!it && Math.hypot(p.s.x - it.x, p.s.z - it.z) < it.r + extra; };

export class Economy {
  /** Запас и касса торговцев — живут, пока работает хост (перезапуск — новый завоз) */
  stock: Record<string, { items: Inv; caps: number }> = Object.fromEntries(Object.values(SHOPS).map(s => [s.id, { items: { ...s.stock }, caps: s.caps }]));
  constructor(private m: Mission, private room: WorldRoom) {}

  /** Где торговец: у постоянных — их прилавок, у торгобота — точка события */
  /** Моды меняют магазин пистолета: лишние патроны — не исчезают, просто не влезут (обрезаем заряженное) */
  clampMag(p: Player, gun: string) {   // лишние патроны из укороченного магазина — обратно в сумку
    const mag = weaponOf(gun, p.mods).mag, cur = p.weapon === gun ? p.ammo : p.mags[gun]; if (cur === undefined || cur <= mag) return;
    const a = WEAPONS[gun].ammo; p.inv[a] = (p.inv[a] ?? 0) + cur - mag; if (p.weapon === gun) p.ammo = mag; else p.mags[gun] = mag;
  }
  shopNear(p: Player, shop: string) {
    if (shop === 'robot') return this.m.events.near(p, 'robot');
    if (shop === 'convoy') { const at = this.m.towns.convoyPos(); return this.m.towns.convoyHere() && !!at && Math.hypot(p.s.x - at[0], p.s.z - at[1]) < 5; }
    return near(p, `shop_${shop}`);
  }
  sendShop(p: Player, shop: string) {
    const s = this.stock[shop]; if (!s) return;
    const msg: MsgShop = { id: shop, items: s.items, caps: s.caps, disc: this.disc(shop) };
    p.client?.send('shop', msg);
  }
  deny(text: string) { this.room.fx.push({ k: 'deny', id: 'trade', text }); }

  /** Купить (sell=false) или продать (sell=true) n лотов предмета */
  /** Верстак Брода или свой, на базе */
  atBench(p: Player) { return near(p, 'bench') || this.m.room.base.nearPiece(p, 'bench'); }
  trade(p: Player, shop: string, item: string, n: number, sell: boolean) {
    const def = SHOPS[shop], s = this.stock[shop], r = this.room;
    if (!def || !s || !ITEMS[item] || p.state !== PS.Ok || !this.shopNear(p, shop)) return;
    n = Math.max(1, Math.min(50, Math.floor(n) || 1));
    const lot = lotSize(item);
    if (sell) {
      if (!canSellTo(def, item)) { this.deny(`${def.name} такое не берёт`); return; }
      const have = Math.floor((p.inv[item] ?? 0) / lot); n = Math.min(n, have); if (n < 1) return;
      const price = sellPrice(item, p.profile, def) * lot * n;
      if (s.caps < price) { this.deny(`У ${def.name} в кассе только ${s.caps} крышек`); return; }
      r.take(p, item, n * lot); s.caps -= price; s.items[item] = (s.items[item] ?? 0) + n * lot; r.give(p, { caps: price }, def.name);
    } else {
      const left = Math.floor((s.items[item] ?? 0) / lot); n = Math.min(n, left); if (n < 1) { this.deny('Этого больше нет'); return; }
      const price = buyPrice(item, p.profile, this.disc(shop)) * lot * n;
      if ((p.inv.caps ?? 0) < price) { this.deny(`Не хватает крышек: нужно ${price}`); return; }
      r.take(p, 'caps', price); s.caps += price; s.items[item] -= n * lot; if (s.items[item] <= 0) delete s.items[item];
      r.give(p, { [item]: n * lot }, def.name);
    }
    this.sendShop(p, shop);
  }

  private disc(shop: string) { return shopDisc(shop, !!this.m.flags.caravan, this.room.legends.get('altyn_persona')); }

  // ——— верстак ———
  salvage(p: Player, item: string) {
    const out = SALVAGE[item]; if (!out || !(p.inv[item] > 0) || p.state !== PS.Ok || !this.atBench(p)) return;
    this.room.take(p, item, 1); this.room.give(p, { ...out }, `разобрали: ${ITEMS[item].name}`);
  }
  craft(p: Player, id: string) {
    if (p.state !== PS.Ok || !this.atBench(p)) return;
    const r = this.room, rec = RECIPES.find(x => x.id === id), mod = MODS[id];
    const need = rec ?? mod; if (!need) return;
    const [sk, req] = need.skill, v = valueOf(p, sk);
    if (v < req) { r.fx.push({ k: 'deny', id: 'craft', text: `Нужно: ${sk} ${req} (у ${p.name} — ${v}). Пусть сделает напарник` }); return; }
    if (!hasItems(p.inv, need.cost)) { r.fx.push({ k: 'deny', id: 'craft', text: 'Не хватает компонентов' }); return; }
    if (mod && !p.inv[modGun(mod)]) { r.fx.push({ k: 'deny', id: 'craft', text: `Нет ствола: ${WEAPONS[modGun(mod)].name}` }); return; }
    if (mod && p.mods[mod.slot] === mod.id) return;
    for (const [k, n] of Object.entries(need.cost)) r.take(p, k, n);
    if (rec) { r.give(p, { ...rec.out }, 'верстак'); return; }
    p.mods[mod!.slot] = mod!.id;               // старый мод в этом слоте разбирается при замене
    this.clampMag(p, modGun(mod!));
    r.fx.push({ k: 'used', id: 'bench', by: p.id, how: `Поставлен мод: ${mod!.name}` });
    r.sendInv(p);
  }
  unmod(p: Player, slot: string) {
    if (!this.atBench(p) || !(slot in p.mods)) return;
    const gun = modGun(MODS[p.mods[slot]!]); delete p.mods[slot]; this.clampMag(p, gun); this.room.sendInv(p);
  }

  // ——— доска заказов ———
  jobs: JobState[] = JOBS.map(j => ({ id: j.id, state: 'open' as const }));
  restore(js: JobState[] | undefined) { for (const j of js ?? []) { const o = this.jobs.find(x => x.id === j.id); if (o) o.state = j.state === 'active' ? 'open' : j.state; } }
  saveState(): JobState[] { return this.jobs.map(j => ({ id: j.id, state: j.state })); }
  job(p: Player, id: string, act: string) {
    const j = this.jobs.find(x => x.id === id), def = JOBS.find(x => x.id === id), r = this.room;
    if (!j || !def || p.state !== PS.Ok || !near(p, 'board', 2)) return;
    if (act === 'take' && j.state === 'open') {
      j.state = 'active';
      if (def.spawn) { const [, countK] = r.scale(); for (const [kind, x, z] of def.spawn) for (let i = 0; i < (countK > 1.2 && kind !== 'spiky' ? 2 : 1); i++) { const e = r.spawnAt(ENEMIES[kind], x + i * 1.5, z + i); e.tag = `job:${id}`; } }
      if (def.kind === 'deliver') r.give(p, { parcel: 1 }, 'Бабка Фая');
      this.m.say('Доска заказов', `Взят заказ: ${def.title}`);
      this.m.sync(); return;
    }
    if (act === 'turnin' && j.state === 'active' && def.need) {
      if (!hasItems(p.inv, def.need)) { r.fx.push({ k: 'deny', id: 'board', text: 'Не всё собрано' }); return; }
      for (const [k, n] of Object.entries(def.need)) r.take(p, k, n);
      this.finish(id);
    }
  }
  finish(id: string) {
    const j = this.jobs.find(x => x.id === id)!, def = JOBS.find(x => x.id === id)!, r = this.room;
    j.state = 'done'; j.t = this.m.t + JOB_COOLDOWN;
    for (const p of r.players.values()) r.give(p, { caps: def.caps }, 'заказ');
    r.giveXp(def.xp, def.title);
    this.m.say('Доска заказов', `Заказ выполнен: ${def.title} (+${def.caps} крышек каждому)`);
    this.m.sync(); r.saveAll();
  }
  onEnemyKilled(e: Enemy) {
    if (!e.tag?.startsWith('job:')) return;
    const id = e.tag.slice(4), left = this.room.enemies.filter(o => o.tag === e.tag && o.state !== ES.Dead).length;
    if (!left) { this.finish(id); return; }
    // по ходу зачистки — спокойный счёт сверху экрана: видно, что дело движется и сколько ещё прячется
    this.room.fx.push({ k: 'tally', text: `${JOBS.find(x => x.id === id)?.title ?? 'Заказ'}: осталось ${left}` });
  }
  /** Доставка: отшельник Пахом */
  hermit(p: Player) {
    const j = this.jobs.find(x => x.id === 'parcel')!;
    if (j.state === 'active' && p.inv.parcel > 0) { this.room.take(p, 'parcel', 1); this.m.say('Отшельник Пахом', 'Фая не забыла! Тут мои травы и… носки. Спасибо, синие.'); this.finish('parcel'); return; }
    this.m.say('Отшельник Пахом', ['Тише. Скалы слушают.', 'Брод — шумное место. Я туда раз в год, за носками.', 'Радиовышку видели? По ночам на ней огонёк. Кто-то там живёт.'][Math.floor(Math.random() * 3)]);
  }
  update() {
    let ch = false;
    for (const j of this.jobs) if (j.state === 'done' && (j.t ?? 0) <= this.m.t) { j.state = 'open'; j.t = undefined; ch = true; }
    if (ch) this.m.sync();
  }
}
