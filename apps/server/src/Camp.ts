// Привал у костра (А4): костровища в мире, набор для костра, костёр базы, общий привал, лечение,
// жарка еды, 40 вопросов, байка Клода, «Переждать» с ночными гостями и дозором. Документ — docs/systems/campfire.md
import { CAMP, CAMPFIRES, COOK, CAMP_QUESTIONS, KLOD_STORIES, PULSE, ENEMIES, ES, PS, ITEMS, PLACES,
  canCamp, campSeatPos, inHub, sheltered, levelAt, minutesUntil, isBetween,
  type MsgCamp, type CampFireSnap } from '@db/shared';
import type { WorldRoom, Player } from './WorldRoom.ts';

const DT = 1 / 30;
const WAIT_TARGETS: Record<string, string> = { morning: '06:00', noon: '12:00', evening: '19:00' };

interface CookSlot { item: string; out: string; t: number }
interface Fire {
  id: string;
  name: string;
  x: number;
  z: number;
  kit?: boolean;
  burnLeft?: number;
  seated: string[];
  watch: string[];
  cooking: CookSlot[];
  phase: 'idle' | 'rest' | 'wait';
  restT: number;
  savedThisRest: boolean;
  question?: string;
  storyTold: boolean;
  harmonica: string[];
  waitLeftMin: number;
  waitTo?: string;
  waitNight: boolean;
  waitAmbushRolled: boolean;
}

export class Camp {
  fires = new Map<string, Fire>();
  /** Последний костёр, у которого был привал (точка возрождения на поверхности) */
  respawnAt = '';
  /** Индексы уже показанных «Вопросов у костра» (без повторов за сохранение) */
  askedQ: number[] = [];
  /** Эффект «Отдохнувший» по id игрока (остаток секунд) */
  rested = new Map<string, number>();
  private nextKitId = 1;
  private syncAcc = 0;
  private dirty = false;

  constructor(private room: WorldRoom) {
    for (const c of CAMPFIRES) this.fires.set(c.id, this.mkFire(c.id, c.name, c.x, c.z));
  }

  private mkFire(id: string, name: string, x: number, z: number, kit = false): Fire {
    return {
      id, name, x, z, ...(kit ? { kit: true, burnLeft: CAMP.kitBurn } : {}),
      seated: [], watch: [], cooking: [], phase: 'idle', restT: 0,
      savedThisRest: false, storyTold: false, harmonica: [],
      waitLeftMin: 0, waitNight: false, waitAmbushRolled: false,
    };
  }

  /** Проверка и синхронизация костров, построенных на базе «Атом-Ойл» */
  private syncBaseFires() {
    const alive = new Set<string>();
    for (const p of this.room.base.pieces.values()) {
      if (p.t !== 'campfire') continue;
      const id = `base_camp_${p.id}`;
      alive.add(id);
      if (!this.fires.has(id)) this.fires.set(id, this.mkFire(id, 'Костёр базы', p.x, p.z));
    }
    for (const [id] of this.fires) {
      if (id.startsWith('base_camp_') && !alive.has(id)) this.fires.delete(id);
    }
  }

  /** Сидит ли игрок у костра */
  seatedFire(pid: string): Fire | undefined {
    for (const f of this.fires.values()) if (f.seated.includes(pid)) return f;
    return undefined;
  }

  /** Есть ли у игрока эффект «Отдохнувший» (+10% ОД, +5 Красноречие) */
  isRested(pid: string) { return (this.rested.get(pid) ?? 0) > 0; }

  /** Точка возрождения у последнего костра привала (если задана и существует) */
  respawnPoint(slot: number): [number, number] | null {
    if (!this.respawnAt) return null;
    const f = this.fires.get(this.respawnAt);
    if (!f) return null;
    const [x, z] = campSeatPos(f.x, f.z, slot % 6, 6);
    return [x, z];
  }

  msg(): MsgCamp {
    const fires: CampFireSnap[] = [];
    for (const f of this.fires.values()) {
      fires.push({
        id: f.id, name: f.name, x: f.x, z: f.z,
        ...(f.kit ? { kit: true, burnLeft: Math.ceil(f.burnLeft ?? 0) } : {}),
        seated: [...f.seated], watch: [...f.watch],
        cooking: f.cooking.map(c => ({ item: c.item, out: c.out, t: Math.round(c.t * 10) / 10, ready: c.t >= CAMP.cookTime, burned: c.t >= CAMP.burnTime })),
        phase: f.phase, restT: Math.round(f.restT * 10) / 10,
        ...(f.waitTo ? { waitTo: f.waitTo } : {}),
        ...(f.question ? { question: f.question } : {}),
        harmonica: [...f.harmonica],
      });
    }
    const rested: Record<string, number> = {};
    for (const [id, t] of this.rested) if (t > 0) rested[id] = Math.ceil(t);
    return { fires, rested };
  }

  send(to?: (type: string, data: unknown) => void) {
    const m = this.msg();
    if (to) to('camp', m); else this.room.broadcast('camp', m);
  }

  /** Игрок пытается поставить свой костёр из «Набора для костра» */
  placeKit(p: Player) {
    const r = this.room;
    if (p.state !== PS.Ok || !(p.inv.camp_kit > 0)) return;
    if (levelAt(p.s.x) !== 4) { r.fx.push({ k: 'deny', id: 'camp', text: 'Костёр можно развести только на поверхности' }); return; }
    if (sheltered(p.s.x, p.s.z) || inHub(p.s.x, p.s.z)) { r.fx.push({ k: 'deny', id: 'camp', text: 'Нельзя разводить костёр под крышей или в хабе' }); return; }
    for (const pl of PLACES) {
      if (pl.town && Math.hypot(p.s.x - pl.x, p.s.z - pl.z) < CAMP.kitMinTown) {
        r.fx.push({ k: 'deny', id: 'camp', text: `Слишком близко к поселению (${pl.name})` }); return;
      }
    }
    const fx = p.s.x - Math.sin(p.s.yaw) * 1.8, fz = p.s.z - Math.cos(p.s.yaw) * 1.8;
    const id = `kit_${this.nextKitId++}`;
    this.fires.set(id, this.mkFire(id, 'Походный костёр', Math.round(fx * 10) / 10, Math.round(fz * 10) / 10, true));
    r.take(p, 'camp_kit', 1);
    r.mission?.say(p.name, 'Костёр разведён — хватит на 10 минут.');
    this.dirty = true;
  }

  /** Обработка клиентской команды 'camp' */
  on(p: Player, msg: any) {
    const act = String(msg?.do ?? '');
    if (act === 'kit') { this.placeKit(p); return; }
    if (act === 'stand') { this.leave(p.id); return; }
    const f = this.fires.get(String(msg?.id ?? ''));
    if (!f || p.state !== PS.Ok) return;
    const r = this.room, d = Math.hypot(p.s.x - f.x, p.s.z - f.z);

    if (act === 'sit') {
      if (d > 4.5 || r.garage.of(p.id)) return;
      if (f.seated.includes(p.id)) { this.leave(p.id); return; }
      const why = canCamp(r.enemies.map(e => ({ x: e.x, z: e.z, state: e.state, ally: e.ally, civil: e.def.civil, beast: e.def.beast })), r.mission?.events.ev?.kind === 'storm', f.x, f.z);
      if (why) { r.fx.push({ k: 'deny', id: 'camp', text: why }); return; }
      if (f.seated.length >= 6) { r.fx.push({ k: 'deny', id: 'camp', text: 'У костра нет свободных мест' }); return; }
      this.leave(p.id);
      const seatIdx = f.seated.length;
      f.seated.push(p.id);
      const [sx, sz, yaw] = campSeatPos(f.x, f.z, seatIdx, 6);
      p.s = { ...p.s, x: sx, z: sz, vx: 0, vy: 0, vz: 0, yaw, ground: true };
      this.dirty = true;
      return;
    }

    if (act === 'watch') {
      if (d > CAMP.radius) return;
      if (f.watch.includes(p.id)) { f.watch = f.watch.filter(x => x !== p.id); this.dirty = true; return; }
      this.leave(p.id);
      f.watch.push(p.id);
      r.mission?.say(p.name, 'Встаю на часы — прикрою, пока отдыхаете.');
      this.dirty = true;
      return;
    }

    if (act === 'cook') {
      if (d > 4.5) return;
      const item = String(msg?.item ?? ''), rec = COOK[item];
      if (!rec || !(p.inv[item] > 0)) return;
      if (f.cooking.length >= CAMP.maxCook) { r.fx.push({ k: 'deny', id: 'camp', text: 'На углях уже 3 порции' }); return; }
      r.take(p, item, 1);
      f.cooking.push({ item, out: rec.out, t: 0 });
      this.dirty = true;
      return;
    }

    if (act === 'take') {
      if (d > 4.5) return;
      const idx = Number(msg?.idx);
      const slot = f.cooking[idx];
      if (!slot || slot.t < CAMP.cookTime) { r.fx.push({ k: 'deny', id: 'camp', text: 'Ещё не готово' }); return; }
      f.cooking.splice(idx, 1);
      r.give(p, { [slot.out]: 1 }, 'костёр');
      if (slot.t >= CAMP.burnTime) r.mission?.say(p.name, 'Чуть пригорело, зато горячее.');
      this.dirty = true;
      return;
    }

    if (act === 'harmonica') {
      if (!f.seated.includes(p.id)) return;
      if (f.harmonica.includes(p.id)) f.harmonica = f.harmonica.filter(x => x !== p.id);
      else {
        f.harmonica.push(p.id);
        if (f.harmonica.length === 2) r.mission?.say('Привал', 'Губная гармошка и подпевка — пустошь на минуту затихает.');
      }
      this.dirty = true;
      return;
    }

    if (act === 'wait') {
      if (!f.seated.includes(p.id) || f.phase !== 'rest') return;
      const to = String(msg?.to ?? 'morning');
      const hhmm = WAIT_TARGETS[to]; if (!hhmm) return;
      const mins = minutesUntil(r.worldTime, hhmm);
      f.phase = 'wait';
      f.waitTo = to;
      f.waitLeftMin = mins;
      f.waitNight = isBetween(r.worldTime, '21:00', '05:00') || to === 'morning';
      f.waitAmbushRolled = false;
      r.clockBoost = 30;
      r.sendClock();
      this.dirty = true;
    }
  }

  /** Игрок встал, ушёл, умер или отключился */
  leave(pid: string) {
    let changed = false;
    for (const f of this.fires.values()) {
      const had = f.seated.includes(pid) || f.watch.includes(pid) || f.harmonica.includes(pid);
      if (!had) continue;
      f.seated = f.seated.filter(x => x !== pid);
      f.watch = f.watch.filter(x => x !== pid);
      f.harmonica = f.harmonica.filter(x => x !== pid);
      if (f.phase === 'wait' && !f.seated.length) { f.phase = 'idle'; f.waitTo = undefined; this.room.clockBoost = 1; this.room.sendClock(); }
      changed = true;
    }
    if (changed) this.dirty = true;
  }

  private pickQuestion(): string {
    const pool = CAMP_QUESTIONS.map((_, i) => i).filter(i => !this.askedQ.includes(i));
    const idx = pool.length ? pool[Math.floor(Math.random() * pool.length)] : Math.floor(Math.random() * CAMP_QUESTIONS.length);
    if (!this.askedQ.includes(idx)) this.askedQ.push(idx);
    return CAMP_QUESTIONS[idx];
  }

  update() {
    this.syncBaseFires();
    const r = this.room;

    // тикаем бафф «Отдохнувший»
    for (const p of r.players.values()) p.rested = false;
    for (const [id, left] of this.rested) {
      const next = left - DT;
      if (next <= 0) this.rested.delete(id);
      else {
        this.rested.set(id, next);
        const p = r.players.get(id);
        if (p && p.state === PS.Ok) { p.rested = true; p.ap = Math.min(p.apMax, p.ap + PULSE.apRegen * 0.1 * DT); }
      }
    }

    const storm = r.mission?.events.ev?.kind === 'storm';
    const enemies = r.enemies.map(e => ({ x: e.x, z: e.z, state: e.state, ally: e.ally, civil: e.def.civil, beast: e.def.beast }));
    let anyWait = false;

    for (const [id, f] of this.fires) {
      // чистим вышедших или раненых игроков
      const before = f.seated.length + f.watch.length;
      f.seated = f.seated.filter(pid => { const p = r.players.get(pid); return p && p.state === PS.Ok; });
      f.watch = f.watch.filter(pid => { const p = r.players.get(pid); return p && p.state === PS.Ok && Math.hypot(p.s.x - f.x, p.s.z - f.z) <= CAMP.radius; });
      f.harmonica = f.harmonica.filter(pid => f.seated.includes(pid));
      if (f.seated.length + f.watch.length !== before) this.dirty = true;

      // таймер горения походного костра
      if (f.kit && f.burnLeft !== undefined) {
        f.burnLeft -= DT;
        if (f.burnLeft <= 0) {
          if (f.phase === 'wait') { r.clockBoost = 1; r.sendClock(); }
          this.fires.delete(id); this.dirty = true; continue;
        }
      }

      // жарка еды идёт, даже если все встали (можно спалить!)
      for (const c of f.cooking) {
        const wasReady = c.t >= CAMP.cookTime, wasBurned = c.t >= CAMP.burnTime;
        c.t += DT;
        if ((!wasReady && c.t >= CAMP.cookTime) || (!wasBurned && c.t >= CAMP.burnTime)) this.dirty = true;
      }

      // если рядом опасность — привал прерывается
      const danger = canCamp(enemies, storm, f.x, f.z);
      if (danger && f.seated.length) {
        r.fx.push({ k: 'deny', id: 'camp', text: danger });   // не молча: та же причина, что при отказе
        f.seated = []; f.harmonica = []; f.phase = 'idle'; f.restT = 0; f.savedThisRest = false; f.question = undefined; f.storyTold = false; f.waitTo = undefined;
        this.dirty = true; continue;
      }

      // проверяем условие общего привала: хотя бы один сидит И все живые в 15 м либо сидят, либо на часах
      const near = [...r.players.values()].filter(p => p.state === PS.Ok && Math.hypot(p.s.x - f.x, p.s.z - f.z) <= CAMP.radius);
      const everyoneReady = f.seated.length > 0 && near.every(p => f.seated.includes(p.id) || f.watch.includes(p.id));

      if (!everyoneReady) {
        if (f.phase !== 'idle') {
          f.phase = 'idle'; f.restT = 0; f.savedThisRest = false; f.question = undefined; f.storyTold = false; f.waitTo = undefined;
          this.dirty = true;
        }
        continue;
      }

      if (f.phase === 'idle') {
        f.phase = 'rest'; f.restT = 0; f.question = undefined; f.storyTold = false;
        this.respawnAt = f.id;
        if (!f.savedThisRest) { f.savedThisRest = true; r.saveAll(); }
        this.dirty = true;
      }

      // режим «Переждать» (×30 времени, ночные гости, Крысолов)
      if (f.phase === 'wait') {
        anyWait = true;
        const stepMin = r.clockBaseRate * r.clockBoost * DT;
        f.waitLeftMin -= stepMin;

        // в середине ночного ожидания — проверка ночных гостей
        if (f.waitNight && !f.waitAmbushRolled && f.waitLeftMin < 180) {
          f.waitAmbushRolled = true;
          const chance = f.watch.length > 0 ? 0.15 : 0.25;
          if (Math.random() < chance) {
            const kind = Math.random() < 0.5 ? 'dog' : 'ghoul';
            const n = kind === 'dog' ? 3 : 2;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2 + 0.5;
              const e = r.spawnAt(ENEMIES[kind], f.x + Math.cos(a) * 16, f.z + Math.sin(a) * 16);
              e.alert = 15;
            }
            for (const pid of f.seated) { const p = r.players.get(pid); if (p) p.hp = p.maxHp; }
            f.seated = []; f.harmonica = []; f.phase = 'idle'; f.waitTo = undefined; f.restT = 0;
            r.clockBoost = 1; r.sendClock();
            r.mission?.say('Ночь', f.watch.length ? 'Дозорный заметил глаза в темноте! К оружию!' : 'Шорохи в темноте — ночные гости! Все на ноги!');
            this.dirty = true; continue;
          }
        }

        if (f.waitLeftMin <= 0) {
          f.phase = 'rest'; f.waitTo = undefined;
          r.clockBoost = 1; r.sendClock();
          for (const pid of [...f.seated, ...f.watch]) {
            const p = r.players.get(pid);
            if (p) { p.hp = p.maxHp; this.rested.set(pid, CAMP.restedSec); }
          }
          // без дозора ночью: 20% шанс Крысолова
          if (f.waitNight && f.watch.length === 0 && f.seated.length && Math.random() < 0.2) {
            const victim = r.players.get(f.seated[Math.floor(Math.random() * f.seated.length)]);
            if (victim) {
              const junk = Object.keys(victim.inv).find(k => ITEMS[k]?.cat === 'junk' && victim.inv[k] > 0);
              if (junk) {
                r.take(victim, junk, 1);
                r.mission?.say('Записка у углей', `Из рюкзака ${victim.name} пропала мелочь (${ITEMS[junk].name}). На камне записка: «Спасибо за угощение. Крысолов».`);
              }
            }
          }
          this.dirty = true;
        }
        continue;
      }

      // обычный привал: лечение +2%/с (не трогая хвост радиации), ОД ×2, вопрос на 15 с, байка Клода на 28 с, «Отдохнувший» на 60 с
      f.restT += DT;
      for (const pid of f.seated) {
        const p = r.players.get(pid); if (!p) continue;
        p.hp = Math.min(p.maxHp, p.hp + p.baseMaxHp * CAMP.heal * DT);
        p.ap = Math.min(p.apMax, p.ap + PULSE.apRegen * DT);
      }
      if (!f.question && f.restT >= CAMP.questionAt) {
        f.question = this.pickQuestion();
        this.dirty = true;
      }
      if (!f.storyTold && f.restT >= CAMP.storyAt && r.klod) {
        f.storyTold = true;
        r.mission?.say('Клод', KLOD_STORIES[Math.floor(Math.random() * KLOD_STORIES.length)]);
      }
      if (f.restT >= CAMP.restedAfter) {
        for (const pid of [...f.seated, ...f.watch]) if (!this.rested.has(pid)) { this.rested.set(pid, CAMP.restedSec); this.dirty = true; }
      }
    }

    if (!anyWait && r.clockBoost !== 1) { r.clockBoost = 1; r.sendClock(); }
    if (this.dirty || (this.syncAcc += DT) >= 1) { this.dirty = false; this.syncAcc = 0; this.send(); }
  }
}
