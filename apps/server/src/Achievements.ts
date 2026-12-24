// Серверный контроллер «Заслуги» (44 ачивки) и «Находки» (8 новых наборов + интеграция со старыми).
// Личные заслуги и выбранный титул сохраняются в CharSave, бандовые заслуги, коллекции и Доска позора — в WorldSave.
import {
  ACHIEVEMENTS, ACH_BY_ID, ALL_ACH_TITLES, BASE_SHAME_BOARD, BASE_TROPHY_WALL,
  COLLECTION_BY_ID, COLLECTION_ITEM_BY_ID, COLLECTION_SETS, COLLECTIBLE_TAPE_IDS,
  DAY_MINUTES, EVSEY_DISCOVERIES, EVSEY_MAP_PINS, HAUL, PS, RIVER,
  achRewardText, emptyAchProgress, emptyWorldAch, floorAt, inPlateau,
  isCollectionSetComplete, levelAt, sanitizeAchProgress, sanitizeWorldAch, unlockedTitlesOf,
  type AchProgressSave, type CollectionFindRecord, type CollectionSetId,
  type FlagValue, type MsgAchievements, type ShameLeader, type WorldAchSave,
} from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';

const PICKUP_DIST = 3.6;

export class Achievements {
  private personal = new Map<string, AchProgressSave>();
  world: WorldAchSave = emptyWorldAch();

  // Сессионные трекеры (живут в памяти комнаты)
  private carryTrack = new Map<string, { x: number; z: number; dist: number }>();
  private combatDmg = new Map<string, { enemy: number; ally: number; lastAt: number }>();
  private airPeak = new Map<string, { peak: number; air: boolean }>();
  private radTrack = new Map<string, { hit600: boolean; usedRadaway: boolean; surviveSec: number }>();
  private ragdollOn = new Map<string, boolean>();
  private fordSide = new Map<string, 's' | 'n'>();
  private casinoSession = new Map<string, { day: number; net: number; lostBig: boolean }>();
  private diceSixStreak = new Map<string, number>();
  private stowawayWays = new Set<string>();
  private ringWinStreak = 0;
  private quietMin = 0;
  private cleanDayLast = 0;
  private cleanDays = 0;
  private cheated = new Set<string>();

  constructor(private room: WorldRoom) {}

  private keyOf(p: Pick<Player, 'id' | 'heroId'>): string {
    return p.heroId || p.id;
  }

  private recOf(p: Pick<Player, 'id' | 'heroId'>): AchProgressSave {
    const k = this.keyOf(p);
    let r = this.personal.get(k);
    if (!r) { r = emptyAchProgress(); this.personal.set(k, r); }
    return r;
  }

  /** Включить/выключить режим хаос-мутаторов (отключает заслуги для всего мира) */
  setChaosDisabled(disabled: boolean) {
    this.world.chaosDisabled = disabled;
    this.syncAll();
    this.room.saveAll();
  }

  /** Отметить игрока как использовавшего чит/отладку в сессии */
  markCheated(p: Player) {
    this.cheated.add(this.keyOf(p));
    this.sync(p);
  }

  isDisabled(p?: Player): boolean {
    if (this.world.chaosDisabled) return true;
    if (p && (p.god || this.cheated.has(this.keyOf(p)))) return true;
    return false;
  }

  // ——— Сохранения (CharSave и WorldSave) ———

  loadChar(p: Player, rawAch: unknown, rawTitle?: unknown) {
    const clean = sanitizeAchProgress(rawAch, rawTitle);
    const k = this.keyOf(p);
    this.personal.set(k, clean);
    // Проверяем, что выбранный титул реально открыт
    const allowed = unlockedTitlesOf(clean, this.world);
    p.title = clean.title && allowed.includes(clean.title) ? clean.title : '';
    if (!p.title) delete clean.title;
  }

  saveChar(p: Player): { achievements: AchProgressSave; title?: string } {
    const rec = this.recOf(p);
    return {
      achievements: {
        unlocked: { ...rec.unlocked },
        variants: Object.fromEntries(Object.entries(rec.variants).map(([k, v]) => [k, [...v]])),
        counters: { ...rec.counters },
        ...(p.title ? { title: p.title } : {}),
      },
      ...(p.title ? { title: p.title } : {}),
    };
  }

  restoreWorld(rawAch: unknown, rawCols?: unknown) {
    this.world = sanitizeWorldAch(rawAch, rawCols);
  }

  saveWorld(): { achievements: WorldAchSave; collections: Record<string, Record<string, CollectionFindRecord>> } {
    return {
      achievements: {
        duoUnlocked: { ...this.world.duoUnlocked },
        duoVariants: Object.fromEntries(Object.entries(this.world.duoVariants).map(([k, v]) => [k, [...v]])),
        collections: this.world.collections,
        shameBoard: this.world.shameBoard,
        ...(this.world.chaosDisabled ? { chaosDisabled: true } : {}),
      },
      collections: this.world.collections,
    };
  }

  // ——— Состояние для клиента и базы ———

  /** Список открытых трофеев для «Стены трофеев» на базе «Атом-Ойл» */
  trophiesList(): string[] {
    const out: string[] = [];
    for (const s of COLLECTION_SETS) {
      if (isCollectionSetComplete(s.id, this.world.collections)) out.push(s.trophy.name);
    }
    const anyUnlocked = (id: string) =>
      !!this.world.duoUnlocked[id] || [...this.personal.values()].some(r => !!r.unlocked[id]);
    for (const a of ACHIEVEMENTS) {
      if (a.reward.trophy && a.id !== 'full_set' && anyUnlocked(a.id)) out.push(a.reward.trophy);
    }
    return [...new Set(out)];
  }

  /** Лидеры стенгазеты «Доска позора» (от большего числа шуточных титулов к меньшему) */
  shameLeaders(): ShameLeader[] {
    return Object.entries(this.world.shameBoard)
      .map(([heroId, e]) => ({ heroId, name: e.name, count: e.titles.length, titles: [...e.titles] }))
      .filter(e => e.count > 0)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  viewFor(p: Player): MsgAchievements {
    return {
      personal: this.recOf(p),
      world: this.world,
      disabled: this.isDisabled(p),
      trophies: this.trophiesList(),
      shameLeaders: this.shameLeaders(),
    };
  }

  sync(p: Player) {
    const msg = this.viewFor(p);
    p.client?.send('ach', msg);
    for (const f of this.room.phones.values()) if (f.owner === p.id) f.client.send('ach', msg);
  }

  syncAll() {
    for (const p of this.room.players.values()) this.sync(p);
  }

  hasUnlocked(p: Player, achId: string, variantId?: string): boolean {
    const rec = this.recOf(p);
    if (variantId) {
      return !!(rec.variants[achId]?.includes(variantId) || this.world.duoVariants[achId]?.includes(variantId));
    }
    return !!(rec.unlocked[achId] || this.world.duoUnlocked[achId]);
  }

  // ——— Ядро: разблокировка и прогресс ———

  unlock(p: Player, achId: string, variantId?: string): boolean {
    const def = ACH_BY_ID[achId];
    if (!def || this.isDisabled(p)) return false;

    const variant = variantId && def.variants ? def.variants.find(v => v.id === variantId) : undefined;
    if (variantId && !variant) return false;

    // Бандовые заслуги засчитываются всем игрокам банды в той же локации (levelAt)
    const recipients: Player[] = def.duo
      ? [...this.room.players.values()].filter(o => !this.isDisabled(o) && levelAt(o.s.x) === levelAt(p.s.x))
      : [p];
    if (!recipients.includes(p)) recipients.unshift(p);

    const now = Date.now();
    let newlyUnlocked = false;

    if (def.duo) {
      if (variant) {
        const list = this.world.duoVariants[achId] ?? [];
        if (!list.includes(variant.id)) {
          this.world.duoVariants[achId] = [...list, variant.id];
          this.world.duoUnlocked[achId] = this.world.duoUnlocked[achId] || now;
          newlyUnlocked = true;
        }
      } else if (!this.world.duoUnlocked[achId]) {
        this.world.duoUnlocked[achId] = now;
        newlyUnlocked = true;
      }
    }

    for (const r of recipients) {
      const rec = this.recOf(r);
      if (variant) {
        const list = rec.variants[achId] ?? [];
        if (!list.includes(variant.id)) {
          rec.variants[achId] = [...list, variant.id];
          rec.unlocked[achId] = rec.unlocked[achId] || now;
          newlyUnlocked = true;
        }
      } else if (!rec.unlocked[achId]) {
        rec.unlocked[achId] = now;
        if (def.goal) rec.counters[achId] = Math.max(rec.counters[achId] ?? 0, def.goal);
        newlyUnlocked = true;
      }

      if (def.shame && def.reward.title) {
        const k = this.keyOf(r);
        const cur = this.world.shameBoard[k] ?? { name: r.name, titles: [], count: 0 };
        cur.name = r.name;
        if (!cur.titles.includes(def.reward.title)) cur.titles.push(def.reward.title);
        cur.count = cur.titles.length;
        this.world.shameBoard[k] = cur;
      }
    }

    if (!newlyUnlocked) return false;

    // Выдаём опыт (бандовым — всем получателям, личной — игроку)
    if (def.reward.xp && def.reward.xp > 0) {
      for (const r of recipients) this.room.addXp(r, def.reward.xp);
      this.room.fx.push({ k: 'xp', amount: def.reward.xp, why: `Заслуга: ${variant?.name ?? def.name}` });
    }

    const title = variant ? `${def.name}: ${variant.name}` : def.name;
    this.room.fx.push({
      k: 'ach',
      id: p.id,
      achId,
      name: title,
      desc: variant?.desc ?? def.desc,
      reward: achRewardText(def, variant?.id),
      line: def.line,
      by: p.name,
      ...(def.duo ? { duo: true } : {}),
      ...(def.shame ? { shame: true } : {}),
    });

    this.syncAll();
    this.room.saveAll();
    return true;
  }

  addProgress(p: Player, achId: string, delta: number, exact?: number): boolean {
    const def = ACH_BY_ID[achId];
    if (!def || this.isDisabled(p)) return false;
    if (this.hasUnlocked(p, achId)) return false;
    const rec = this.recOf(p);
    const goal = def.goal ?? 1;
    const next = exact !== undefined ? exact : (rec.counters[achId] ?? 0) + delta;
    rec.counters[achId] = Math.max(0, Math.min(goal, next));
    if (rec.counters[achId] >= goal) return this.unlock(p, achId);
    this.sync(p);
    return false;
  }

  // ——— Выбор активного титула ———

  setTitle(p: Player, rawTitle: string): boolean {
    const title = rawTitle.trim();
    const rec = this.recOf(p);
    if (!title) {
      p.title = '';
      delete rec.title;
      this.room.sendRoster();
      this.sync(p);
      this.room.saveChar(p);
      return true;
    }
    if (!ALL_ACH_TITLES.includes(title)) return false;
    const allowed = unlockedTitlesOf(rec, this.world);
    if (!allowed.includes(title)) {
      this.room.fx.push({ k: 'deny', id: 'title', text: `Титул «${title}» ещё не открыт` });
      return false;
    }
    p.title = title;
    rec.title = title;
    this.room.sendRoster();
    this.sync(p);
    this.room.saveChar(p);
    return true;
  }

  // ——— Находки (подбор в мире и выдача за игры/события) ———

  pickup(p: Player, itemId: string): boolean {
    if (p.state !== PS.Ok || p.carrying || p.ride) return false;
    const item = COLLECTION_ITEM_BY_ID[itemId];
    if (!item || item.kind !== 'world' || !item.at) return false;
    if (levelAt(p.s.x) !== levelAt(item.at.x)) {
      this.room.fx.push({ k: 'deny', id: 'find', text: 'Далеко' });
      return false;
    }
    const dist = Math.hypot(p.s.x - item.at.x, p.s.z - item.at.z);
    const y = floorAt(item.at.x, item.at.z) + item.at.yOff;
    if (dist > PICKUP_DIST || Math.abs(p.s.y - y) > 2.4) {
      this.room.fx.push({ k: 'deny', id: 'find', text: 'Подойдите ближе к находке' });
      return false;
    }
    const ok = this.grantCollectionItem(p, itemId);
    if (ok && item.needBoost) {
      // Если рядом напарник (или Клод/Лиза), засчитываем №3 «Лестница из друзей»
      const mateNear =
        [...this.room.players.values()].some(o => o !== p && o.state === PS.Ok && Math.hypot(o.s.x - p.s.x, o.s.z - p.s.z) < 6) ||
        this.room.pals.some(l => l.ok() && Math.hypot(l.s.x - p.s.x, l.s.z - p.s.z) < 6);
      if (mateNear) this.unlock(p, 'friend_ladder');
    }
    return ok;
  }

  grantCollectionItem(p: Player, itemId: string): boolean {
    const item = COLLECTION_ITEM_BY_ID[itemId];
    if (!item) return false;
    const set = COLLECTION_BY_ID[item.setId];
    const bucket = this.world.collections[item.setId] ?? (this.world.collections[item.setId] = {});
    if (bucket[item.id]) return false;

    bucket[item.id] = { by: p.name, byId: this.keyOf(p), at: Date.now() };
    const count = Object.keys(bucket).length;
    const total = set.items.length;
    const complete = count >= total;

    if (set.xpEach > 0) this.room.giveXp(set.xpEach, `Находка: ${item.name}`);

    this.room.fx.push({
      k: 'find',
      setId: set.id,
      itemId: item.id,
      name: item.name,
      setName: set.name,
      count,
      total,
      by: p.name,
      ...(complete ? { complete: true } : {}),
    });

    // Мета-заслуга №42 «Первая находка»
    this.unlock(p, 'first_find');

    if (complete) {
      if (set.completeXp) this.room.giveXp(set.completeXp, `Набор: ${set.name}`);
      // Мета-заслуга №43 «Полный набор» (бандовая)
      this.unlock(p, 'full_set');
      this.checkKeeperOfValley(p);
    }

    this.syncAll();
    this.room.saveAll();
    return true;
  }

  /** Внешняя находка (плёнка «Голосов Медногорска» и т.п.) */
  onExternalFind(p: Player, kind: 'tapes' | 'atomchik', completedSet = false) {
    this.unlock(p, 'first_find');
    if (completedSet) {
      this.unlock(p, 'full_set');
      this.checkKeeperOfValley(p);
    }
  }

  private checkKeeperOfValley(p: Player) {
    const allNewDone = COLLECTION_SETS.every(s => isCollectionSetComplete(s.id, this.world.collections));
    const tapesDone = COLLECTIBLE_TAPE_IDS.every(id => this.room.legends.tapes.found.includes(id));
    if (allNewDone && tapesDone) this.unlock(p, 'keeper_of_valley');
  }

  // ——— Осмотр стендов базы «Атом-Ойл» ———

  inspectBoard(p: Player, kind: 'trophies' | 'shame'): boolean {
    if (p.state !== PS.Ok) return false;
    const spot = kind === 'trophies' ? BASE_TROPHY_WALL : BASE_SHAME_BOARD;
    if (levelAt(p.s.x) !== 4 || Math.hypot(p.s.x - spot.x, p.s.z - spot.z) > spot.r + 1.5) {
      this.room.fx.push({ k: 'deny', id: kind, text: 'Подойдите ближе к стенду на базе' });
      return false;
    }
    this.sync(p);
    p.client?.send('panel', { kind, id: kind });
    return true;
  }

  // ——— Сетевая обработка сообщений 'ach' ———

  on(p: Player, msg: any) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.do === 'pickup' && typeof msg.id === 'string') { this.pickup(p, msg.id); return; }
    if (msg.do === 'setTitle' && typeof msg.title === 'string') { this.setTitle(p, msg.title); return; }
    if (msg.do === 'inspect' && (msg.kind === 'trophies' || msg.kind === 'shame')) { this.inspectBoard(p, msg.kind); return; }
    if (msg.do === 'ragdoll') { this.ragdollOn.set(p.id, !!msg.on); return; }
  }

  // ——— Игровые хуки (вызываются из WorldRoom, Mission, Garage, Vaults, Zavtra, Homes) ———

  /** Подъём из нокдауна → №4 «Санитар года» */
  onRevive(helper: Player) {
    this.addProgress(helper, 'medic_of_year', 1);
  }

  /** Сброс счётчика переноса, когда положили напарника */
  onDropCarry(p: Player) {
    this.carryTrack.delete(p.id);
  }

  /** Нокдаун/смерть от своей гранаты → №11 «Сам себе сапёр» */
  onSelfGrenadeDown(p: Player) {
    this.addProgress(p, 'self_sapper', 1);
  }

  /** Урон по напарнику (граната / взрыв) → трекер №12 «Дружеский огонь» */
  onFriendlyDamage(attacker: Player, dmg: number) {
    if (dmg <= 0) return;
    const now = this.room.now();
    const cur = this.combatDmg.get(attacker.id) ?? { enemy: 0, ally: 0, lastAt: now };
    if (now - cur.lastAt > 25_000) { cur.enemy = 0; cur.ally = 0; }
    cur.ally += dmg;
    cur.lastAt = now;
    this.combatDmg.set(attacker.id, cur);
    if (cur.ally >= 25 && cur.ally > cur.enemy) {
      this.unlock(attacker, 'friendly_fire');
    }
  }

  /** Урон по врагу → трекер №12 */
  onEnemyDamage(attacker: Player, dmg: number) {
    if (dmg <= 0) return;
    const now = this.room.now();
    const cur = this.combatDmg.get(attacker.id) ?? { enemy: 0, ally: 0, lastAt: now };
    if (now - cur.lastAt > 25_000) { cur.enemy = 0; cur.ally = 0; }
    cur.enemy += dmg;
    cur.lastAt = now;
    this.combatDmg.set(attacker.id, cur);
  }

  /** Убийство врага → №5 «Спина к спине», №8 «Штурман», №9 «Опасная пара» */
  onEnemyKill(killer: Player, enemyStunned: boolean) {
    // №8 «Штурман»: пассажир убивает врага из машины, водитель без недавней аварии
    const seat = this.room.garage.of(killer.id);
    if (seat && seat[1] > 0 && seat[0].crashT <= -2) {
      this.addProgress(killer, 'navigator', 1);
    }

    // №9 «Опасная пара»: враг оглушён/удержан напарником, второй добил
    if (enemyStunned) {
      const mateNear = [...this.room.players.values()].some(
        o => o !== killer && o.state === PS.Ok && Math.hypot(o.s.x - killer.s.x, o.s.z - killer.s.z) < 12,
      );
      if (mateNear) this.addProgress(killer, 'dangerous_pair', 1);
    }

    // №5 «Спина к спине»: бой завершён (живых агрессивных врагов рядом нет), у обоих < 10% ХП
    const aliveNear = this.room.enemies.some(
      e => e.state !== 3 && !e.ally && !e.passive && !e.def.civil &&
        levelAt(e.x) === levelAt(killer.s.x) && Math.hypot(e.x - killer.s.x, e.z - killer.s.z) < 28,
    );
    if (!aliveNear && killer.hp > 0 && killer.hp / Math.max(1, killer.maxHp) < 0.1) {
      const mateLow = [...this.room.players.values()].some(
        o => o !== killer && o.state === PS.Ok && o.hp > 0 && o.hp / Math.max(1, o.maxHp) < 0.1 &&
          Math.hypot(o.s.x - killer.s.x, o.s.z - killer.s.z) < 25,
      );
      if (mateLow) this.unlock(killer, 'back_to_back');
    }
  }

  /** Наезд машиной на напарника → №13 «Водитель катка» */
  onCarHitMate(driver: Player) {
    this.addProgress(driver, 'roller_driver', 1);
  }

  /** Выстрел на поверхности сбрасывает таймер №41 «Тихий час» */
  onShot(p: Player) {
    if (levelAt(p.s.x) === 4) this.quietMin = 0;
  }

  /** Использование Рад-Вона сбрасывает чистое выживание для №40 «Лёгкие светлячка» */
  onUseRadaway(p: Player) {
    const t = this.radTrack.get(p.id);
    if (t) t.usedRadaway = true;
  }

  /** Смена радиации → трекер №40 «Лёгкие светлячка» (600 рад и выжить без Рад-Вона) */
  onRadsChanged(p: Player) {
    const cur = this.radTrack.get(p.id) ?? { hit600: false, usedRadaway: false, surviveSec: 0 };
    if (p.rads >= 600) {
      if (!cur.hit600) { cur.hit600 = true; cur.surviveSec = 0; }
    } else if (cur.hit600 && !cur.usedRadaway && p.state === PS.Ok && p.rads < 200) {
      // Дошёл до доктора / очистился без Рад-Вона
      this.unlock(p, 'firefly_lungs');
      cur.hit600 = false;
    }
    this.radTrack.set(p.id, cur);
  }

  /** Завершение задания/главы → №6 «Ни царапины», №10 «Вся банда в сборе» */
  onMissionComplete(downsTotal: number) {
    const players = [...this.room.players.values()];
    if (!players.length) return;
    if (downsTotal === 0) this.unlock(players[0], 'no_scratch');
    if (players.length >= 4) {
      const lv = levelAt(players[0].s.x);
      if (players.every(p => levelAt(p.s.x) === lv)) this.unlock(players[0], 'full_gang');
    }
  }

  /** Флаги мира/убежищ/квестов (Убежище 156, Z14, Прогресс) */
  onFlag(key: string, value: FlagValue, actor?: Player) {
    const p = actor ?? [...this.room.players.values()][0];
    if (!p) return;

    // Убежище 156 (19–24)
    if (key === 'v156_found' && value === true && !this.room.vaults.flags.v156_mitrich_hint) {
      this.unlock(p, 'ravine_voices');
    }
    if (key === 'v156_news' && value === true) this.unlock(p, 'on_air');
    if (key === 'v156_portraits' && value === true) this.unlock(p, 'names_on_board');
    if ((key === 'v156_coffee' || key === 'v156_soil') && value === true) {
      const f = this.room.vaults.flags;
      if (f.v156_coffee && f.v156_soil && f.v156_door === 'closed') this.unlock(p, 'pie_and_truth');
    }
    if (key === 'v156_door' && (value === 'open' || value === 'ksenia' || value === 'secret')) {
      this.unlock(p, 'v156_council_outcomes', value);
      if (!this.room.legends.get('v156_snitched')) this.unlock(p, 'no_snitch');
    }

    // Z14 «Открытие» (№36 — 6 финалов)
    if (key === 'opening_outcome' && typeof value === 'string') {
      const map: Record<string, string> = {
        director: 'director',
        revolution: 'revolution',
        free: 'free',
        families: 'families',
        union: 'union',
        blackout: 'blackout',
      };
      const v = map[value];
      if (v) this.unlock(p, 'grand_opening', v);
    }

    // Прогресс: прочие флаги
    if (key === 'beer_fountain_broken' && value === true) this.unlock(p, 'beer_festival');
    if (key === 'pyataki_pickpocket_done' && value === true) this.unlock(p, 'pyataki_pupil');
    if (key === 'zavtra_weapon_smuggled' && value === true) this.unlock(p, 'bring_your_own');
    if (key === 'zavtra_entry_route' && typeof value === 'string' && value !== 'ticket' && value !== 'vip') {
      this.stowawayWays.add(value);
      this.addProgress(p, 'stowaway', 0, this.stowawayWays.size);
    }
  }

  /** Итог раунда казино → Памятные фишки, №34 «Касса в минусе», №16 «Всё на красное» */
  onCasinoResult(p: Player, game: string, info: {
    net: number;
    bet: number;
    payout: number;
    zeroWin?: boolean;
    fairWheelWin?: boolean;
    bjThreeCards21?: boolean;
    diceDoubleSix?: boolean;
    sekachTellWin?: boolean;
    raceUnderdogWin?: boolean;
    lotoMatches?: number;
    nineNatural?: boolean;
    chipsLeft?: number;
    capsLeft?: number;
  }) {
    // 1. Памятные фишки
    if (game === 'roulette' && info.zeroWin) this.grantCollectionItem(p, 'chip_orbita');
    if (game === 'roulette' && info.fairWheelWin) this.grantCollectionItem(p, 'chip_wheel');
    if (game === 'blackjack' && info.bjThreeCards21) this.grantCollectionItem(p, 'chip_ochko');
    if (game === 'sekach' && info.sekachTellWin) this.grantCollectionItem(p, 'chip_sekach');
    if (game === 'races' && info.raceUnderdogWin) this.grantCollectionItem(p, 'chip_races');
    if (game === 'sportloto' && (info.lotoMatches ?? 0) >= 4) this.grantCollectionItem(p, 'chip_loto');
    if (game === 'nine' && info.nineNatural) this.grantCollectionItem(p, 'chip_nine');
    if (game === 'dice') {
      const prev = this.diceSixStreak.get(p.id) ?? 0;
      const next = info.diceDoubleSix ? prev + 1 : 0;
      this.diceSixStreak.set(p.id, next);
      if (next >= 2) this.grantCollectionItem(p, 'chip_zariki');
    }

    // 2. №34 «Касса в минусе» (чистый выигрыш 10 000 жетонов за вечер)
    const day = this.room.worldDay;
    const s = this.casinoSession.get(p.id);
    const cur = s && s.day === day ? s : { day, net: 0, lostBig: false };
    cur.net += info.net;
    if (info.net < 0 && info.bet >= 20) cur.lostBig = true;
    this.casinoSession.set(p.id, cur);

    if (cur.net > 0) this.addProgress(p, 'house_in_red', 0, cur.net);

    // 3. №16 «Всё на красное» (проиграть все крышки и жетоны за одну ночь)
    const isNight = this.room.worldTime < 360 || this.room.worldTime >= 1260;
    const chips = info.chipsLeft ?? (p.inv.zavtra_chips ?? 0);
    const caps = info.capsLeft ?? (p.inv.caps ?? 0);
    if (isNight && cur.lostBig && info.net < 0 && chips <= 0 && caps <= 0) {
      this.unlock(p, 'all_on_red');
    }
  }

  /** Итог боя на Железном ринге → №35 «Свой робот» (3 победы подряд) и фишка за победу ≤ 30 с */
  onRingFight(p: Player, won: boolean, quickUnder30s = false) {
    if (won) {
      this.ringWinStreak++;
      this.addProgress(p, 'own_robot', 0, this.ringWinStreak);
      if (quickUnder30s) this.grantCollectionItem(p, 'chip_ring');
    } else {
      this.ringWinStreak = 0;
    }
  }

  /** Штраф «Метёлки» в Прогрессе сбрасывает счётчик №32 «Чистые ботинки» */
  onProgressFine() {
    this.cleanDays = 0;
  }

  /** Открытие на карте Евсея → №37 «Карта Евсея» (20 булавок/сведений) */
  onEvseyProgress(p: Player) {
    const leg = this.room.legends;
    let count = 0;
    for (const pin of EVSEY_MAP_PINS) if (leg.get(pin.flag)) count++;
    for (const d of EVSEY_DISCOVERIES) if (leg.get(`evsey_${d.id}`)) count++;
    this.addProgress(p, 'evsey_map', 0, count);
  }

  /** Есть ли бонус +10% у Евсея (за №37 «Карта Евсея») */
  evseyBonusMul(p: Player): number {
    return this.hasUnlocked(p, 'evsey_map') ? 1.1 : 1;
  }

  /** Потеря груза с Доски заказов → №18 «Гонец без письма» */
  onLostCargo(p: Player) {
    this.addProgress(p, 'lost_cargo', 1);
  }

  /** Тик сервера: дистанция переноса, падения > 4 м, рэгдолл, 600 рад, ночной брод, суточное выживание без выстрела */
  step(dt: number) {
    const players = [...this.room.players.values()];
    if (!players.length) return;

    // 1. Суточное выживание в Пустоши без выстрела (№41 «Тихий час»)
    const anySurface = players.some(p => p.state === PS.Ok && levelAt(p.s.x) === 4);
    if (anySurface && !this.room.clockPaused) {
      this.quietMin += this.room.clockBaseRate * this.room.clockBoost * dt;
      if (this.quietMin >= DAY_MINUTES) {
        const surfPlayer = players.find(p => p.state === PS.Ok && levelAt(p.s.x) === 4);
        if (surfPlayer) this.unlock(surfPlayer, 'quiet_hour');
      }
    }

    // 2. Игровая неделя в Прогрессе без штрафа «Метёлки» (№32)
    if (this.room.worldDay !== this.cleanDayLast) {
      const onPlateau = players.find(p => inPlateau(p.s.x));
      if (onPlateau && this.cleanDayLast > 0) {
        this.cleanDays++;
        this.addProgress(onPlateau, 'clean_boots', 0, this.cleanDays);
      }
      this.cleanDayLast = this.room.worldDay;
    }

    const isNight = this.room.worldTime < 360 || this.room.worldTime >= 1320;

    for (const p of players) {
      // Перенос на плече 100 м за раз (№1 «Мешок картошки»)
      if (p.carrying && p.carrying !== HAUL && p.state === PS.Ok) {
        const tr = this.carryTrack.get(p.id);
        if (!tr) {
          this.carryTrack.set(p.id, { x: p.s.x, z: p.s.z, dist: 0 });
        } else {
          const d = Math.hypot(p.s.x - tr.x, p.s.z - tr.z);
          if (d < 8) tr.dist += d; // защита от телепортов
          tr.x = p.s.x; tr.z = p.s.z;
          if (tr.dist >= 100) {
            this.unlock(p, 'potato_sack');
            tr.dist = 0;
          }
        }
      } else if (this.carryTrack.has(p.id)) {
        this.carryTrack.delete(p.id);
      }

      // Падение с высоты > 4 м (№17 «Девять жизней»)
      if (p.state === PS.Ok && !p.ride && !this.room.garage.of(p.id)) {
        const ap = this.airPeak.get(p.id) ?? { peak: p.s.y, air: false };
        if (!p.s.ground) {
          if (!ap.air) { ap.air = true; ap.peak = p.s.y; }
          else if (p.s.y > ap.peak) ap.peak = p.s.y;
        } else if (ap.air) {
          const drop = ap.peak - p.s.y;
          ap.air = false; ap.peak = p.s.y;
          if (drop > 4) this.addProgress(p, 'nine_lives', 1);
        }
        this.airPeak.set(p.id, ap);
      }

      // Выживание с 600+ рад без Рад-Вона (№40 «Лёгкие светлячка»)
      const rt = this.radTrack.get(p.id);
      if (rt?.hit600 && !rt.usedRadaway && p.state === PS.Ok) {
        rt.surviveSec += dt;
        if (rt.surviveSec >= 60) {
          this.unlock(p, 'firefly_lungs');
          rt.hit600 = false;
        }
      }

      // Добровольный рэгдолл при свидетелях (№14 «Обмякший»)
      if (this.ragdollOn.get(p.id) && p.state === PS.Ok) {
        const witness = players.some(o => o !== p && Math.hypot(o.s.x - p.s.x, o.s.z - p.s.z) < 18);
        if (witness) this.addProgress(p, 'ragdoll_fan', dt);
      }

      // Ночной брод через Медянку у моста Ржавого Брода (№39)
      if (isNight && levelAt(p.s.x) === 4 && Math.abs(p.s.x - 500) < 60 && Math.abs(p.s.x - 500) > 9) {
        if (p.s.z > RIVER.z1 + 1 && p.s.z < RIVER.z1 + 25) this.fordSide.set(p.id, 's');
        else if (p.s.z < RIVER.z0 - 1 && p.s.z > RIVER.z0 - 25) {
          if (this.fordSide.get(p.id) === 's') { this.unlock(p, 'night_ford'); this.fordSide.delete(p.id); }
          else this.fordSide.set(p.id, 'n');
        }
      }
    }
  }
}
