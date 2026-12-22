// Серверный каркас M6.5 «Люди и легенды»: флаги мира с сохранением, очередь отложенных эффектов по часам долины,
// прогресс плёнок и дел для браслета, реплики-реакции NPC на флаги.
import {
  EMPTY_TAPES, isEffectDue, npcReaction, sanitizeCases, sanitizeDelayed, sanitizeTapes, sanitizeWorldFlags, scheduleAt,
  COLLECTIBLE_TAPE_IDS, tapeById, journalById, tapeDisplayText, skillValue,
  type CaseEntry, type DelayedEffect, type FlagValue, type LegendsSave, type MsgLegends, type TapeProgress, type WorldFlags,
} from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import { DefuseController } from './Defuse.ts';
import { PowerController } from './Power.ts';
import { L01Quest } from './L01.ts';
import { ShowController } from './Show.ts';
import { QuestsP46Server } from './CourtMailArk.ts';
import { MednogorskController } from './MednogorskQuests.ts';
import { HomesController } from './Homes.ts';
import { UnionController } from './Union.ts';
import { ZavtraController } from './Zavtra.ts';

export type EffectHandler = (effect: DelayedEffect) => void;

export class Legends {
  flags: WorldFlags = {};
  delayed: DelayedEffect[] = [];
  tapes: TapeProgress = EMPTY_TAPES();
  cases: CaseEntry[] = [];
  playing: MsgLegends['playing'] = null;
  defuse: DefuseController;
  power: PowerController;
  l01: L01Quest;
  show: ShowController;
  p46: QuestsP46Server;
  mednogorsk: MednogorskController;
  homes: HomesController;
  union: UnionController;
  zavtra: ZavtraController;
  private handlers = new Map<string, EffectHandler[]>();
  /** Какие пары npc+flag+value уже озвучили в текущей сессии, чтобы не спамить на каждый клик */
  private spoken = new Set<string>();
  /** Каким номером соединения герой был в прошлый раз (renameId.ts): heroId → p.id */
  lastId: Record<string, string> = {};

  constructor(private room: WorldRoom) {
    this.defuse = new DefuseController(room);
    this.power = new PowerController(room);
    this.l01 = new L01Quest(room, this);
    this.show = new ShowController(room);
    this.p46 = new QuestsP46Server(room, this);
    this.mednogorsk = new MednogorskController(room, this);
    this.homes = new HomesController(room, this);
    this.union = new UnionController(room, this);
    this.zavtra = new ZavtraController(room, this);
  }

  get(key: string): FlagValue | undefined {
    if (key in this.flags) return this.flags[key];
    return this.room.mission?.flags[key];
  }

  set(key: string, value: FlagValue) {
    if (this.flags[key] === value) return;
    this.flags[key] = value;
    // При смене значения флага NPC снова смогут на него отреагировать
    for (const s of [...this.spoken]) if (s.includes(`:${key}:`)) this.spoken.delete(s);
    this.room.achievements?.onFlag(key, value);
    this.sync();
    this.room.saveAll();
  }

  setMany(entries: WorldFlags) {
    let changed = false;
    for (const [k, v] of Object.entries(entries)) {
      if (this.flags[k] !== v) {
        this.flags[k] = v;
        changed = true;
        for (const s of [...this.spoken]) if (s.includes(`:${k}:`)) this.spoken.delete(s);
      }
    }
    if (changed) {
      for (const [k, v] of Object.entries(entries)) this.room.achievements?.onFlag(k, v);
      this.sync();
      this.room.saveAll();
    }
  }

  /** Поставить отложенный эффект в очередь (повторяющийся id перезаписывает старый) */
  schedule(effect: DelayedEffect) {
    this.delayed = this.delayed.filter(e => e.id !== effect.id);
    this.delayed.push(effect);
    this.room.saveAll();
  }

  /** Поставить эффект через addDays игровых дней и addMin минут от текущих часов долины */
  scheduleIn(id: string, addDays: number, addMin: number, rest: Omit<DelayedEffect, 'id' | 'atDay' | 'atMin'>) {
    const at = scheduleAt(this.room.worldDay, this.room.worldTime, addDays, addMin);
    this.schedule({ id, ...at, ...rest });
  }

  cancel(id: string) {
    const before = this.delayed.length;
    this.delayed = this.delayed.filter(e => e.id !== id);
    if (this.delayed.length !== before) this.room.saveAll();
  }

  onEffect(kind: string, fn: EffectHandler) {
    const list = this.handlers.get(kind) ?? [];
    list.push(fn);
    this.handlers.set(kind, list);
  }

  /** Вызывается из тика комнаты: проверяет очередь отложенных эффектов, мини-игры и все контроллеры M6.5 */
  step(day: number, min: number, dt = 1 / 30) {
    this.defuse.update(dt);
    this.power.update(dt);
    this.l01.syncDaysLeft();
    this.show.update(dt);
    this.p46.update(dt);
    this.mednogorsk.update(dt);
    this.union.update(dt);
    this.zavtra.update(dt);
    if (!this.delayed.length) return;
    const due: DelayedEffect[] = [];
    const keep: DelayedEffect[] = [];
    for (const e of this.delayed) {
      if (isEffectDue(e, day, min)) due.push(e); else keep.push(e);
    }
    if (!due.length) return;
    this.delayed = keep;
    let changed = false;
    for (const e of due) {
      if (e.setFlags) {
        for (const [k, v] of Object.entries(e.setFlags)) {
          if (this.flags[k] !== v) { this.flags[k] = v; changed = true; }
        }
      }
      if (e.say) this.room.mission?.say(e.say.who, e.say.text);
      if (e.kind) {
        for (const fn of this.handlers.get(e.kind) ?? []) fn(e);
      }
    }
    if (changed) this.sync();
    this.room.saveAll();
  }

  /** Реакция NPC на текущие флаги мира. Если once=true — не повторяет ту же самую реплику подряд */
  reactFor(npc: string, speakerLabel?: string, once = true): string | null {
    const r = npcReaction(npc, this.flags, this.room.mission?.flags ?? {});
    if (!r) return null;
    const key = `${npc}:${r.flag}:${String(r.value)}`;
    if (once && this.spoken.has(key)) return null;
    this.spoken.add(key);
    if (speakerLabel) this.room.mission?.say(speakerLabel, r.line);
    return r.line;
  }

  addCaseEntry(entry: CaseEntry) {
    if (this.cases.some(c => c.id === entry.id)) return;
    this.cases.push(entry);
    this.sync();
    this.room.saveAll();
  }

  removeCase(caseId: string) {
    const before = this.cases.length;
    this.cases = this.cases.filter(c => c.caseId !== caseId);
    if (this.cases.length !== before) { this.sync(); this.room.saveAll(); }
  }

  // ——— «Голоса Медногорска» (П2): подбор, починка, прослушивание и «на громкую» ———
  findTape(p: Player, tapeId: string): boolean {
    const t = tapeById(tapeId); if (!t) return false;
    if (this.tapes.found.includes(tapeId)) {
      this.room.fx.push({ k: 'deny', id: `tape_${tapeId}`, text: 'Эта плёнка уже в коллекции браслета' });
      return false;
    }
    this.tapes.found.push(tapeId);
    this.room.giveXp(20, `Плёнка: ${t.title}`);
    if (t.damaged) this.room.fx.push({ k: 'deny', id: `tape_${tapeId}`, text: 'Лента повреждена. Починить можно в браслете: Ремонт 40 или катушка' });
    // Все 12 коллекционных плёнок → открываем полную финальную запись Зотова
    const allCollected = COLLECTIBLE_TAPE_IDS.every(id => this.tapes.found.includes(id));
    if (allCollected && !this.tapes.found.includes('zotov_final')) {
      this.tapes.found.push('zotov_final');
      this.flags.mednogorsk_all_tapes = true;
      this.room.giveXp(100, 'Собраны все 12 «Голосов Медногорска»');
      this.room.mission?.say('Пульс-3', 'Все 12 голосов Медногорска собраны! Разблокирована полная финальная запись Гордея Зотова.');
    }
    this.room.achievements?.onExternalFind(p, 'tapes', allCollected);
    // Плёнка звучит сразу при подборе для всех, повреждённая — с треском и провалами (#019)
    this.playTape(p, tapeId, true); this.room.saveAll();
    return true;
  }

  findJournal(p: Player, jId: string): boolean {
    const j = journalById(jId); if (!j) return false;
    if (this.tapes.journals.includes(jId)) {
      this.room.fx.push({ k: 'deny', id: `journal_${jId}`, text: 'Эта запись журнала уже сохранена' });
      return false;
    }
    this.tapes.journals.push(jId);
    this.room.giveXp(15, `Журнал Зотова №${j.num}`);
    this.room.mission?.say('Журнал Зотова', `${j.date} — «${j.title}»: ${j.text}`);
    this.sync(); this.room.saveAll();
    return true;
  }

  repairTape(p: Player, tapeId: string): boolean {
    const t = tapeById(tapeId);
    if (!t || !t.damaged || !this.tapes.found.includes(tapeId) || this.tapes.repaired.includes(tapeId)) return false;
    const rep = skillValue(p.profile, 'Ремонт');
    if (rep < 40) {
      if ((p.inv.tape_spool ?? 0) < 1) {
        this.room.fx.push({ k: 'deny', id: 'legends', text: `Нужен Ремонт 40 (у ${p.name} — ${rep}) или Магнитная катушка (лавка Пыля)` });
        return false;
      }
      this.room.take(p, 'tape_spool', 1);
    }
    this.tapes.repaired.push(tapeId);
    this.room.giveXp(25, `Починена плёнка: ${t.title}`);
    if (tapeId === 'zotov_tape') {
      this.flags.zotov_tape_repaired = true;
      for (const pl of this.room.players.values()) {
        if (!pl.inv.reactor_card) this.room.give(pl, { reactor_card: 1 }, 'Футляр плёнки Зотова');
      }
      this.room.mission?.say('Пульс-3', 'Внутри футляра плёнки Зотова найден магнитный пропуск от люка «Солнце-2»!');
    }
    this.sync(); this.room.saveAll();
    return true;
  }

  playTape(p: Player, tapeId: string, loud = false): boolean {
    const t = tapeById(tapeId);
    if (!t || !this.tapes.found.includes(tapeId)) return false;
    if (!this.tapes.listened.includes(tapeId)) this.tapes.listened.push(tapeId);
    const repaired = this.tapes.repaired.includes(tapeId);
    const line = tapeDisplayText(t, repaired);
    if (loud) {
      this.playing = { id: tapeId, by: p.name, at: this.room.now() };
      this.room.mission?.say(`${t.who} (${t.year})`, line);
    }
    this.sync(); this.room.saveAll();
    return true;
  }

  /** Обработка сетевой команды 'legends' от клиента */
  on(p: Player, msg: any) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.do === 'repair' && typeof msg.id === 'string') { this.repairTape(p, msg.id); return; }
    if (msg.do === 'play' && typeof msg.id === 'string') { this.playTape(p, msg.id, !!msg.loud); return; }
    if (msg.do === 'defuse_cut' && typeof msg.wire === 'number') { this.defuse.cut(p, msg.wire); return; }
    if (msg.do === 'defuse_abort') { this.defuse.abort(p); return; }
    if (msg.do === 'power_toggle' && typeof msg.node === 'string') { this.power.toggle(p, msg.node); return; }
    if (msg.do === 'power_close') { this.power.close(); return; }
    if (msg.do === 'l01_defuse') { this.l01.ensureTimer(); this.l01.startDefuse(p); return; }
    if (msg.do === 'l01_blow_vote') { this.l01.ensureTimer(); this.l01.startBlowVote(p); return; }
    if (msg.do === 'l01_vote' && typeof msg.yes === 'boolean') { this.l01.castBlowVote(p, msg.yes); return; }
    if (msg.do === 'l01_sun') { this.l01.ensureTimer(); this.l01.startSunPower(p); return; }
    if (this.p46.on(p, msg)) return;
    if (this.mednogorsk.on(p, msg)) return;
    if (this.union.on(p, msg)) return;
    if (this.zavtra.on(p, msg)) return;
    this.homes.on(p, msg);
  }

  state(): MsgLegends {
    return {
      flags: { ...this.flags },
      tapes: {
        found: [...this.tapes.found],
        repaired: [...this.tapes.repaired],
        listened: [...this.tapes.listened],
        journals: [...this.tapes.journals],
      },
      cases: [...this.cases],
      playing: this.playing,
    };
  }

  sync() { this.room.broadcast('legends', this.state()); }
  send(sendFn: (type: string, data: unknown) => void, playerId?: string) {
    sendFn('legends', this.state());
    if (this.defuse.active && playerId) sendFn('defuse', this.defuse.viewFor(playerId));
    if (this.power.active) sendFn('power', this.power.view());
    if (this.l01.vote) sendFn('blowvote', this.l01.voteMsg());
    sendFn('show', this.show.view(playerId));
    this.p46.send(sendFn, playerId);
    if (playerId) {
      this.mednogorsk.send(sendFn, playerId);
      sendFn('homes', this.homes.view(playerId));
      sendFn('union', this.union.view(playerId));
      sendFn('zavtra', this.zavtra.view(playerId));
    }
  }

  save(): LegendsSave {
    return {
      flags: { ...this.flags },
      lastId: { ...this.lastId },
      delayed: this.delayed.map(e => ({ ...e })),
      tapes: {
        found: [...this.tapes.found],
        repaired: [...this.tapes.repaired],
        listened: [...this.tapes.listened],
        journals: [...this.tapes.journals],
      },
      cases: this.cases.map(c => ({ ...c })),
      show: this.show.save(),
      p46: this.p46.save(),
      mednogorsk: this.mednogorsk.save(),
      homes: this.homes.save(),
      union: this.union.save(),
      zavtra: this.zavtra.save(),
    };
  }

  restore(raw?: LegendsSave) {
    this.spoken.clear();
    this.playing = null;
    if (!raw) {
      this.flags = {}; this.delayed = []; this.tapes = EMPTY_TAPES(); this.cases = [];
      return;
    }
    this.lastId = Object.fromEntries(Object.entries(raw.lastId ?? {}).filter(([, v]) => typeof v === 'string'));
    this.flags = sanitizeWorldFlags(raw.flags);
    this.delayed = sanitizeDelayed(raw.delayed);
    this.tapes = sanitizeTapes(raw.tapes);
    this.cases = sanitizeCases(raw.cases);
    if (raw.show) this.show.restore(raw.show as any);
    if (raw.p46) this.p46.restore(raw.p46 as any);
    if (raw.mednogorsk) this.mednogorsk.restore(raw.mednogorsk as any);
    if (raw.homes) this.homes.restore(raw.homes as any);
    if (raw.union) this.union.restore(raw.union as any);
    if (raw.zavtra) this.zavtra.restore(raw.zavtra as any);
  }
}
