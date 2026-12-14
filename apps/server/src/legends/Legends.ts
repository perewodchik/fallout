// Серверный каркас M6.5 «Люди и легенды»: флаги мира с сохранением, очередь отложенных эффектов по часам долины,
// прогресс плёнок и дел для браслета, реплики-реакции NPC на флаги.
import {
  EMPTY_TAPES, isEffectDue, npcReaction, sanitizeCases, sanitizeDelayed, sanitizeTapes, sanitizeWorldFlags, scheduleAt,
  type CaseEntry, type DelayedEffect, type FlagValue, type LegendsSave, type MsgLegends, type TapeProgress, type WorldFlags,
} from '@db/shared';
import type { WorldRoom } from '../WorldRoom.ts';

export type EffectHandler = (effect: DelayedEffect) => void;

export class Legends {
  flags: WorldFlags = {};
  delayed: DelayedEffect[] = [];
  tapes: TapeProgress = EMPTY_TAPES();
  cases: CaseEntry[] = [];
  playing: MsgLegends['playing'] = null;
  private handlers = new Map<string, EffectHandler[]>();
  /** Какие пары npc+flag+value уже озвучили в текущей сессии, чтобы не спамить на каждый клик */
  private spoken = new Set<string>();

  constructor(private room: WorldRoom) {}

  get(key: string): FlagValue | undefined {
    if (key in this.flags) return this.flags[key];
    return this.room.mission?.flags[key];
  }

  set(key: string, value: FlagValue) {
    if (this.flags[key] === value) return;
    this.flags[key] = value;
    // При смене значения флага NPC снова смогут на него отреагировать
    for (const s of [...this.spoken]) if (s.includes(`:${key}:`)) this.spoken.delete(s);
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
    if (changed) { this.sync(); this.room.saveAll(); }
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

  /** Вызывается из тика комнаты: проверяет очередь отложенных эффектов по часам долины */
  step(day: number, min: number) {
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
  send(sendFn: (type: string, data: unknown) => void) { sendFn('legends', this.state()); }

  save(): LegendsSave {
    return {
      flags: { ...this.flags },
      delayed: this.delayed.map(e => ({ ...e })),
      tapes: {
        found: [...this.tapes.found],
        repaired: [...this.tapes.repaired],
        listened: [...this.tapes.listened],
        journals: [...this.tapes.journals],
      },
      cases: this.cases.map(c => ({ ...c })),
    };
  }

  restore(raw?: LegendsSave) {
    this.spoken.clear();
    this.playing = null;
    if (!raw) {
      this.flags = {}; this.delayed = []; this.tapes = EMPTY_TAPES(); this.cases = [];
      return;
    }
    this.flags = sanitizeWorldFlags(raw.flags);
    this.delayed = sanitizeDelayed(raw.delayed);
    this.tapes = sanitizeTapes(raw.tapes);
    this.cases = sanitizeCases(raw.cases);
  }
}
