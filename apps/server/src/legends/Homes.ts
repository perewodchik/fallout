// Серверный контроллер M6.5 П13 + П14:
// — Персонажи по долине (Евсей-картограф и его обновляемая карта, Жгут, Нюра «Марка», расширенные реакции старых NPC)
// — 11 домов персонажей: хозяйские сундуки, проверка тайников по Восприятию (ВОС), фиксация краж лор-предметов
//   и отложенная реакция хозяина на следующий игровой день + слух в баре Варвары / Ржавого Брода.
import { ITEMS, rollLoot, skillValue, type Inv } from '@db/shared';
import {
  EVSEY_DISCOVERIES,
  discoveryReady,
  EVSEY_RUMORS,
  HOMES_ITEMS,
  OWNER_CONTAINERS,
  buildEvseyMap,
  containerById,
  theftReactionFor,
  type BarRumorEntry,
  type HomesSave,
  type MsgHomesView,
  type OwnerContainer,
  type TheftRecord,
} from '../../../../packages/shared/src/legends/homes.ts';
import { npcReactions } from '../../../../packages/shared/src/legends/reactions.ts';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { LootSource } from '../LootWindow.ts';
import type { Legends } from './Legends.ts';

const INTERACT_DIST = 4.5;

export class HomesController {
  thefts: TheftRecord[] = [];
  lootedContainers = new Set<string>();
  lootedStashes = new Set<string>();
  discoveredStashes = new Set<string>();
  soldDiscoveries = new Set<string>();
  boughtRumors = new Set<string>();
  rumors: BarRumorEntry[] = [];
  /** Открытое окно (карта Евсея или хозяйский сундук) для каждого игрока */
  private panels = new Map<string, MsgHomesView['openPanel']>();
  private spokenExtra = new Set<string>();

  constructor(private room: WorldRoom, private leg: Legends) {
    // Отложенный эффект на следующий игровой день: хозяин замечает пропажу лор-предмета + появляется слух в баре
    leg.onEffect('home_theft_notice', (eff) => {
      const ownerId = String(eff.payload?.ownerId ?? '');
      const containerId = String(eff.payload?.containerId ?? '');
      const itemId = typeof eff.payload?.itemId === 'string' ? eff.payload.itemId : undefined;
      if (!ownerId) return;
      this.onTheftNoticed(ownerId, containerId, itemId);
    });

    // Отложенный слух в баре Варвары / салуне Ржавого Брода (через 20 игровых минут после обнаружения пропажи)
    leg.onEffect('home_theft_rumor', (eff) => {
      const who = String(eff.payload?.barWho ?? 'Варвара Кнут');
      const text = String(eff.payload?.barRumor ?? '');
      const ownerId = String(eff.payload?.ownerId ?? '');
      if (!text) return;
      if (!this.rumors.some((r) => r.id === eff.id)) {
        this.rumors.push({ id: eff.id, who, text, day: this.room.worldDay, ownerId });
        if (this.rumors.length > 24) this.rumors.shift();
      }
      this.room.mission?.say(who, `[Слух в баре] ${text}`);
      this.syncAll();
      this.room.saveAll();
    });
  }

  // ——— Восприятие и тайники ———

  /** Восприятие (ВОС) игрока */
  perceptionOf(p: Player): number {
    return p.profile?.stats?.['ВОС'] ?? 5;
  }

  /** Видит ли игрок тайник у данного контейнера (ВОС >= perReq или тайник раскрыт слухом/находкой) */
  canSpotStash(p: Player, containerId: string): boolean {
    const c = containerById(containerId);
    if (!c?.stash) return false;
    if (this.discoveredStashes.has(c.id)) return true;
    return this.perceptionOf(p) >= c.stash.perReq;
  }

  /** Все тайники, которые видит данный игрок прямо сейчас */
  visibleStashesFor(p: Player): string[] {
    const out: string[] = [];
    for (const c of OWNER_CONTAINERS) {
      if (c.stash && this.canSpotStash(p, c.id)) out.push(c.id);
    }
    return out;
  }

  /** Открыть тайник для всего отряда (например, по подсказке или слуху Евсея) */
  revealStash(containerId: string) {
    if (!containerById(containerId)?.stash) return;
    this.discoveredStashes.add(containerId);
    this.syncAll();
    this.room.saveAll();
  }

  // ——— Выдача предметов (поддерживает HOMES_ITEMS даже до слияния в ITEMS) ———

  private giveHomeItems(p: Player, items: Inv, from: string) {
    const base: Inv = {};
    const extra: Inv = {};
    for (const [id, n] of Object.entries(items)) {
      if (n <= 0) continue;
      if (ITEMS[id]) base[id] = (base[id] ?? 0) + n;
      else if (HOMES_ITEMS[id]) extra[id] = (extra[id] ?? 0) + n;
    }
    if (Object.keys(base).length) this.room.give(p, base, from);
    if (Object.keys(extra).length) {
      for (const [id, n] of Object.entries(extra)) p.inv[id] = (p.inv[id] ?? 0) + n;
      this.room.fx.push({ k: 'got', id: p.id, items: extra, from });
      this.room.sendInv(p);
    }
  }

  // ——— Обыск хозяйских сундуков и тайников + фиксация кражи ———

  /** Открыть окно осмотра хозяйского контейнера/тайника */
  openContainer(p: Player, containerId: string): boolean {
    const c = containerById(containerId);
    if (!c) return false;
    const distBox = Math.hypot(p.s.x - c.x, p.s.z - c.z);
    const distStash = c.stash ? Math.hypot(p.s.x - c.stash.x, p.s.z - c.stash.z) : Infinity;
    if (Math.min(distBox, distStash) > INTERACT_DIST) {
      this.room.fx.push({ k: 'deny', id: containerId, text: 'Подойдите ближе к сундуку' });
      return false;
    }
    if (c.stash && this.perceptionOf(p) >= c.stash.perReq && !this.discoveredStashes.has(c.id)) {
      this.discoveredStashes.add(c.id);
      this.room.mission?.say(p.name, `[ВОС ${this.perceptionOf(p)}] Заметил тайник: ${c.stash.hint}`);
    }
    this.sendTo(p);
    return this.room.lootWin.look(p, `${distStash < distBox ? 'stash' : 'home'}:${c.id}`);
  }

  /** Что осталось в начатых сундуках и тайниках (общие на мир) */
  private rest: Record<string, Inv> = {};
  /** Источник для окна обыска: home:<id> — сундук, stash:<id> — тайник при нём */
  lootSource(p: Player, what: string): LootSource | null {
    const stash = what.startsWith('stash:'), c = containerById(what.slice(what.indexOf(':') + 1));
    if (!c || (stash && !c.stash)) return null;
    const at = stash ? c.stash! : c, done = stash ? this.lootedStashes : this.lootedContainers;
    const base = { x: at.x, z: at.z, r: INTERACT_DIST, shared: true, foreign: true };
    const closed = (why: string): LootSource => ({ ...base, name: c.name, items: {}, locked: () => why, onEmpty: () => {}, give: () => {} });
    if (done.has(c.id)) return closed(stash ? 'Тайник уже пуст' : 'Уже обыскано');
    if (stash && !this.canSpotStash(p, c.id)) return closed(`Тайник не обнаружен: нужно Восприятие ${c.stash!.perReq} (у ${p.name} — ${this.perceptionOf(p)}) или наводка`);
    const items = this.rest[what] ??= stash ? { ...c.stash!.items } : this.rollHome(c), lore = stash ? c.stash!.loreItems : c.loreItems;
    return { ...base, name: stash ? `Тайник: ${c.ownerName}` : `${c.name} · ${c.ownerName}`, items,
      note: lore.length ? 'Личная вещь хозяина: пропажу заметят на следующий день' : '',
      locked: () => stash ? '' : this.lockOf(p, c),
      give: i => this.giveHomeItems(p, i, stash ? `Тайник: ${c.ownerName}` : c.name),
      onTake: got => {
        if (c.town) { const w = this.room.mission?.towns?.witness(p, c.town); if (w) this.room.mission?.towns?.setWanted(c.town, w); }
        const stolen = lore.filter(id => got[id]); if (stolen.length) this.recordTheft(p, c, stolen);
        if (stash && c.stash!.caseEntry) this.leg.addCaseEntry(c.stash!.caseEntry);
        this.discoveredStashes[stash ? 'add' : 'has'](c.id);
      },
      onEmpty: () => { delete this.rest[what]; done.add(c.id); this.room.giveXp(stash ? 25 : 15, stash ? `Тайник в доме (${c.ownerName})` : `Обыск: ${c.name}`); this.syncAll(); this.room.saveAll(); } };
  }
  private rollHome(c: OwnerContainer): Inv {
    const loot: Inv = { ...c.fixed };
    if (c.lootTable) for (const [k, v] of Object.entries(rollLoot(c.lootTable))) loot[k] = (loot[k] ?? 0) + v;
    return loot;
  }
  private lockOf(p: Player, c: OwnerContainer): string {
    if (!c.lock || (c.key && (p.inv[c.key] ?? 0) > 0)) return '';
    const [sk, req] = c.lock, val = skillValue(p.profile, sk); if (val >= req) return '';
    if (c.alarmOnFail) { this.room.mission?.say(c.ownerName, 'Эй! Сработал мой звонок на замке! Кто там лезет в мастерскую?!'); if (c.town) this.room.mission?.towns?.setWanted(c.town, c.ownerName); }
    const keyName = c.key ? (ITEMS[c.key]?.name ?? HOMES_ITEMS[c.key]?.name ?? 'ключ') : '';
    return `Заперто: нужно ${sk} ${req}${keyName ? ` или ${keyName}` : ''} (у ${p.name} — ${val})`;
  }

  /** Забрать содержимое хозяйского контейнера (takeStash=false) или его тайника (takeStash=true) */
  lootContainer(p: Player, containerId: string, takeStash = false): boolean {
    return this.room.lootWin.take(p, `${takeStash ? 'stash' : 'home'}:${containerId}`);
  }

  /** Зафиксировать кражу лор-предмета и запланировать реакцию хозяина на следующий игровой день */
  recordTheft(p: Player, c: OwnerContainer, stolenLoreIds: string[]) {
    const id = `theft_${c.ownerId}_${c.id}`;
    if (this.thefts.some((t) => t.id === id)) return;
    const rec: TheftRecord = {
      id,
      ownerId: c.ownerId,
      ownerName: c.ownerName,
      containerId: c.id,
      items: [...stolenLoreIds],
      stolenDay: this.room.worldDay,
      stolenMin: Math.round(this.room.worldTime),
      noticed: false,
      by: p.name,
    };
    this.thefts.push(rec);
    // Через 1 игровой день хозяин обнаружит пропажу и разнесёт слух по бару!
    this.leg.scheduleIn(`notice_${id}`, 1, 0, {
      kind: 'home_theft_notice',
      payload: {
        ownerId: c.ownerId,
        containerId: c.id,
        itemId: stolenLoreIds[0] ?? '',
      },
    });
  }

  /** Срабатывание на следующий день: хозяин замечает пропажу, ставит флаги последствий и запускает слух в баре */
  private onTheftNoticed(ownerId: string, containerId: string, itemId?: string) {
    const matching = this.thefts.filter(
      (t) => t.ownerId === ownerId && (!containerId || t.containerId === containerId) && !t.noticed,
    );
    for (const t of matching) t.noticed = true;

    const reaction = theftReactionFor(ownerId, itemId);
    if (!reaction) return;

    const flags: Record<string, string | number | boolean> = {
      [`theft_noticed_${ownerId}`]: true,
      ...(reaction.penaltyFlags ?? {}),
    };
    this.leg.setMany(flags);
    this.room.mission?.say(reaction.ownerName, reaction.ownerLine);

    // Через 20 игровых минут новость долетает до бара Варвары / салуна Ржавого Брода
    this.leg.scheduleIn(`rumor_${ownerId}_${containerId || 'home'}`, 0, 20, {
      kind: 'home_theft_rumor',
      payload: {
        ownerId,
        barWho: reaction.barWho,
        barRumor: reaction.barRumor,
      },
    });
    this.syncAll();
  }

  /** Если пропажа уже замечена, вернуть гневную реплику хозяина при разговоре */
  theftGreeting(ownerId: string): string | null {
    const noticed = this.thefts.find((t) => t.ownerId === ownerId && t.noticed);
    if (!noticed) return null;
    return theftReactionFor(ownerId, noticed.items[0])?.ownerLine ?? null;
  }

  // ——— Карта Евсея-картографа: открытия, слухи и обновление по флагам мира ———

  /** Проверить, выполнено ли условие открытия для продажи Евсею */
  canSellDiscovery(p: Player, discoveryId: string): boolean {
    if (this.soldDiscoveries.has(discoveryId)) return false;
    const d = EVSEY_DISCOVERIES.find((x) => x.id === discoveryId);
    return !!d && discoveryReady(d, (f) => this.leg.get(f), this.leg.tapes.found.length, p.inv);
  }

  /** Продать открытие Евсею-картографу: крышки, XP и обновление карты на стене Брода */
  sellDiscovery(p: Player, discoveryId: string): boolean {
    const d = EVSEY_DISCOVERIES.find((x) => x.id === discoveryId);
    if (!d) return false;
    if (this.soldDiscoveries.has(d.id)) {
      this.room.fx.push({ k: 'deny', id: d.id, text: 'Евсей уже внёс это открытие на карту' });
      return false;
    }
    if (!this.canSellDiscovery(p, d.id)) {
      this.room.fx.push({ k: 'deny', id: d.id, text: 'У вас ещё нет сведений для этой отметки' });
      return false;
    }
    this.soldDiscoveries.add(d.id);
    this.leg.set(`evsey_${d.id}`, true);
    const capsFor = (q: Player) => Math.round(d.rewardCaps * this.room.achievements.evseyBonusMul(q)), caps = capsFor(p);
    for (const q of this.room.players.values()) this.room.give(q, { caps: capsFor(q) }, 'Картограф Евсей');   // платит каждому, как reward(); надбавка за собранную карту у каждого своя
    this.room.giveXp(d.rewardXp, `Карта Евсея: ${d.title}`);
    this.room.achievements.onEvseyProgress(p);
    this.room.mission?.say('Картограф Евсей', `${d.note} Держи ${caps} крышек!`);
    this.syncAll();
    this.room.saveAll();
    return true;
  }

  /** Купить слух у Евсея: списывает крышки, добавляет запись в «ДЕЛО» и раскрывает тайник! */
  buyRumor(p: Player, rumorId: string): boolean {
    const r = EVSEY_RUMORS.find((x) => x.id === rumorId);
    if (!r) return false;
    if (this.boughtRumors.has(r.id)) {
      this.room.fx.push({ k: 'deny', id: r.id, text: 'Вы уже купили этот слух' });
      return false;
    }
    if ((p.inv.caps ?? 0) < r.price) {
      this.room.fx.push({ k: 'deny', id: r.id, text: `Нужно ${r.price} крышек (у ${p.name} — ${p.inv.caps ?? 0})` });
      return false;
    }
    this.room.take(p, 'caps', r.price);
    this.boughtRumors.add(r.id);
    if (r.revealsStashId) this.discoveredStashes.add(r.revealsStashId);
    this.leg.addCaseEntry({
      id: `evsey_${r.id}`,
      caseId: 'evsey_rumors',
      title: `Наводка Евсея: ${r.title}`,
      kind: 'note',
      body: r.text,
    });
    this.room.mission?.say('Картограф Евсей', r.text);
    this.syncAll();
    this.room.saveAll();
    return true;
  }

  /** Расширенная реакция старого или долинного NPC на все флаги M6.5 */
  extraReaction(npcId: string, speakerLabel?: string, once = true): string | null {
    // Сначала проверяем, не заметил ли хозяин кражу в своём доме
    const theftLine = this.theftGreeting(npcId);
    if (theftLine) {
      const k = `theft:${npcId}`;
      if (!once || !this.spokenExtra.has(k)) {
        this.spokenExtra.add(k);
        if (speakerLabel) this.room.mission?.say(speakerLabel, theftLine);
        return theftLine;
      }
    }
    const list = npcReactions(npcId, this.leg.flags, this.room.mission?.flags ?? {});
    const best = list[0];
    if (!best) return null;
    const key = `${npcId}:${best.flag}:${String(best.value)}`;
    if (once && this.spokenExtra.has(key)) return null;
    this.spokenExtra.add(key);
    if (speakerLabel) this.room.mission?.say(speakerLabel, best.line);
    return best.line;
  }

  /** Обработка E-взаимодействия с точками HOMES_INTERACT (для вызова из Towns/Mission) */
  useInteract(p: Player, id: string): boolean {
    if (id === 'evsey_map_board') {
      this.panels.set(p.id, { kind: 'map' });
      this.sendTo(p);
      return true;
    }
    if (id === 'nyura_post_wall') {
      this.room.mission?.say('Нюра «Марка»', 'Не лезь в чужие ячейки без меня, внучек! Двести писем семьдесят седьмого года — каждое на счету.');
      return true;
    }
    if (id.startsWith('home_box_')) {
      return this.openContainer(p, id.slice('home_box_'.length));
    }
    if (id.startsWith('home_stash_')) {
      return this.openContainer(p, id.slice('home_stash_'.length));
    }
    return false;
  }

  // ——— Сетевой протокол, view и сохранение ———

  /** Обработка сетевой команды (через Legends.on(p, msg) или прямое сообщение 'homes') */
  on(p: Player, msg: any): boolean {
    if (!msg || typeof msg !== 'object') return false;
    switch (msg.do) {
      case 'homes_open_map':
        this.panels.set(p.id, { kind: 'map' });
        this.sendTo(p);
        return true;
      case 'homes_open_box':
        if (typeof msg.id === 'string') return this.openContainer(p, msg.id);
        return false;
      case 'homes_close':
        this.panels.set(p.id, null);
        this.sendTo(p);
        return true;
      case 'homes_loot':
        if (typeof msg.id === 'string') return this.lootContainer(p, msg.id, !!msg.stash);
        return false;
      case 'homes_sell_discovery':
        if (typeof msg.id === 'string') return this.sellDiscovery(p, msg.id);
        return false;
      case 'homes_buy_rumor':
        if (typeof msg.id === 'string') return this.buyRumor(p, msg.id);
        return false;
      case 'homes_sync':
        this.sendTo(p);
        return true;
      default:
        return false;
    }
  }

  /** Сформировать персонализированный снимок состояния домов и карты Евсея для игрока */
  view(playerId: string): MsgHomesView {
    const p = this.room.players.get(playerId);
    const playerPer = p ? this.perceptionOf(p) : 5;
    const mapPins = buildEvseyMap(this.leg.flags, this.room.mission?.flags ?? {});
    const visibleStashes = p ? this.visibleStashesFor(p) : [...this.discoveredStashes];

    const noticedMap = new Map<string, { ownerId: string; ownerName: string; ownerLine: string; barWho: string; barRumor: string }>();
    for (const t of this.thefts) {
      if (!t.noticed || noticedMap.has(t.ownerId)) continue;
      const r = theftReactionFor(t.ownerId, t.items[0]);
      if (r) {
        noticedMap.set(t.ownerId, {
          ownerId: r.ownerId,
          ownerName: r.ownerName,
          ownerLine: r.ownerLine,
          barWho: r.barWho,
          barRumor: r.barRumor,
        });
      }
    }

    return {
      openPanel: this.panels.get(playerId) ?? null,
      playerPer,
      mapPins,
      soldDiscoveries: [...this.soldDiscoveries],
      boughtRumors: [...this.boughtRumors],
      lootedContainers: [...this.lootedContainers],
      lootedStashes: [...this.lootedStashes],
      visibleStashes,
      noticedThefts: [...noticedMap.values()],
      rumors: [...this.rumors],
    };
  }

  sendTo(p: Player) {
    p.client?.send('homes', this.view(p.id));
  }

  syncAll() {
    for (const p of this.room.players.values()) this.sendTo(p);
  }

  save(): HomesSave {
    return {
      thefts: this.thefts.map((t) => ({ ...t, items: [...t.items] })),
      lootedContainers: [...this.lootedContainers],
      lootedStashes: [...this.lootedStashes],
      discoveredStashes: [...this.discoveredStashes],
      soldDiscoveries: [...this.soldDiscoveries],
      boughtRumors: [...this.boughtRumors],
      rumors: this.rumors.map((r) => ({ ...r })),
      rest: structuredClone(this.rest),
    };
  }

  restore(raw?: HomesSave) {
    this.panels.clear();
    this.spokenExtra.clear(); this.rest = {};
    if (!raw || typeof raw !== 'object') {
      this.thefts = [];
      this.lootedContainers.clear();
      this.lootedStashes.clear();
      this.discoveredStashes.clear();
      this.soldDiscoveries.clear();
      this.boughtRumors.clear();
      this.rumors = [];
      return;
    }
    const strList = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= 64) : [];

    this.thefts = Array.isArray(raw.thefts)
      ? raw.thefts
          .filter((t): t is TheftRecord => !!t && typeof t.id === 'string' && typeof t.ownerId === 'string')
          .map((t) => ({
            id: t.id.slice(0, 80),
            ownerId: t.ownerId.slice(0, 40),
            ownerName: String(t.ownerName ?? '').slice(0, 64),
            containerId: String(t.containerId ?? '').slice(0, 64),
            items: strList(t.items),
            stolenDay: Number.isFinite(t.stolenDay) ? Math.max(1, Math.floor(t.stolenDay)) : 1,
            stolenMin: Number.isFinite(t.stolenMin) ? Math.max(0, t.stolenMin) : 0,
            noticed: !!t.noticed,
            by: String(t.by ?? '').slice(0, 40),
          }))
      : [];
    this.rest = raw.rest && typeof raw.rest === 'object' ? structuredClone(raw.rest) : {};
    this.lootedContainers = new Set(strList(raw.lootedContainers));
    this.lootedStashes = new Set(strList(raw.lootedStashes));
    this.discoveredStashes = new Set(strList(raw.discoveredStashes));
    this.soldDiscoveries = new Set(strList(raw.soldDiscoveries));
    this.boughtRumors = new Set(strList(raw.boughtRumors));
    this.rumors = Array.isArray(raw.rumors)
      ? raw.rumors
          .filter((r): r is BarRumorEntry => !!r && typeof r.id === 'string' && typeof r.text === 'string')
          .map((r) => ({
            id: r.id.slice(0, 80),
            who: String(r.who ?? 'Бар').slice(0, 64),
            text: r.text.slice(0, 400),
            day: Number.isFinite(r.day) ? Math.max(1, Math.floor(r.day)) : 1,
            ...(typeof r.ownerId === 'string' ? { ownerId: r.ownerId.slice(0, 40) } : {}),
          }))
      : [];
  }
}
