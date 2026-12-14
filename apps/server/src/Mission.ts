// Сценарий M01 (финальная часть побега): стадии, взаимодействия по E, диалог с Хватом, волны охраны у двери, чекпоинты, финал.
// Данные — packages/shared/src/mission.ts; документ — docs/missions/m01-escape-vault-77.md
import { INTERACT, STAGES, HVAT_DIALOG, HVAT_TALK_RADIUS, DOOR_TIME, DOOR_DECAY, DOOR_WAVES, WAVE_SIZE, MISSION_XP, CHECKPOINT, LOUDSPEAKER,
  ENEMIES, EXIT_Z, SOLO_DOOR_K, HACK_TRIES, HACK_LOCKOUT, makePuzzle, hackDuds, likeness, pickZone, type MsgHack, PS, ES, STAT_KEYS, skillValue, setDoorOpen, type Interactable, type MsgQuest, type MsgDlg, type DlgCheck, type StatKey } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import { START_INV, START_BG_ITEM, addItems } from '@db/shared';
const WorldRoom_startInv = (p: Player) => addItems(addItems({}, START_INV), START_BG_ITEM[p.profile.bg] ?? {});

const DT = 1 / 30;
type Hvat = MsgQuest['hvat'];

export class Mission {
  stage = 0;
  flags: Record<string, boolean> = {};
  hvat: Hvat = 'idle';
  door = 0;
  waves = 0;
  wipe = 0;
  wipeT = 0;
  alarm = false;
  t = 0;
  done: MsgQuest['done'];
  dlg: { node: string; speaker: string; endAt: number; result?: MsgDlg['result'] } | null = null;
  speakerLine = 0;
  speakerT = 0;
  stats = new Map<string, { kills: number; revives: number; downs: number }>();
  /** Взлом терминала: головоломка живёт на сервере, клиенты видят слова и подсказки без пароля */
  hack: (MsgHack & { password: string }) | null = null;
  hackLockUntil = 0;
  wedge = false;
  /** «Отмычка»: кто вскрывает и где верный угол (уходит только ему) */
  pick: { id: string; picker: string; sweet: number } | null = null;

  constructor(private room: WorldRoom) { setDoorOpen(false); }

  // ——— состояние для клиентов ———
  state(): MsgQuest { return { stage: this.stage, flags: this.flags, hvat: this.hvat, wipe: this.wipe, ...(this.done ? { done: this.done } : {}) }; }
  sync() { this.room.broadcast('quest', this.state()); }
  stat(id: string) { let s = this.stats.get(id); if (!s) { s = { kills: 0, revives: 0, downs: 0 }; this.stats.set(id, s); } return s; }
  spawnPoint(slot: number): [number, number] { const c = CHECKPOINT[Math.min(this.stage, CHECKPOINT.length - 1)]; return c[slot % c.length]; }
  say(who: string, text: string) { this.room.fx.push({ k: 'say', who, text }); }

  /** Для world.json: только то, что переживает перезапуск (враги и дверь — заново с начала стадии, как чекпоинт) */
  saveState() { return { stage: this.stage, flags: this.flags, hvat: this.hvat, wipe: this.wipe, done: !!this.done }; }
  restore(w: { stage: number; flags: Record<string, boolean>; hvat: string; wipe: number; done: boolean }) {
    this.flags = { ...w.flags }; this.wipe = w.wipe | 0;
    if (w.done) { this.stage = STAGES.length; setDoorOpen(true); this.done = { seconds: 0, xp: 0, stats: [], pacifist: false }; return; }
    this.hvat = w.stage >= 2 && (w.hvat === 'surrender' || w.hvat === 'dead') ? w.hvat as Hvat : 'idle';
    this.setStage(Math.max(0, Math.min(STAGES.length - 1, w.stage | 0)));
  }

  setStage(n: number) {
    this.stage = n;
    if (n === 1) this.spawnPost();
    if (n === 3) { setDoorOpen(true); this.speakerLine = 0; this.speakerT = 1.5; }
    if (n < STAGES.length) this.say('Цель', `${STAGES[n].title}: ${STAGES[n].goal}`);
    this.sync(); this.room.saveAll();
  }

  /** Хват и охрана у двери — пока не начался бой, стоят и следят */
  spawnPost() {
    const r = this.room, [, countK] = r.scale();
    r.spawnAt(ENEMIES.hvat, 0, -3.5, { passive: true });
    const spots: [number, number][] = [[-3, -5.5], [3, -5.5], [-7, -1.5], [7, -1.5], [-1.5, -8], [1.5, -8]];
    const n = Math.max(2, Math.round(4 * countK));
    for (let i = 0; i < n && i < spots.length; i++) r.spawnAt(ENEMIES.guard, spots[i][0], spots[i][1], { passive: true });
  }

  // ——— взаимодействия (удержание E) ———
  find(id: string) { return INTERACT.find(i => i.id === id); }
  canUse(p: Player, it: Interactable): string {
    if (!it.stages.includes(this.stage)) return 'сейчас не нужно';
    if (it.needs && !this.flags[it.needs]) return it.needs === 'code' ? 'Сначала добудьте код в офисе смотрителя' : 'Сначала введите код на терминале двери';
    if (Math.hypot(p.s.x - it.x, p.s.z - it.z) > it.r + 0.4) return 'далеко';
    if (it.id === 'hvat' && this.hvat !== 'idle') return 'уже не до разговоров';
    return '';
  }
  /** Чем пользуется игрок: своим навыком (у терминалов и сейфов — руками, не «лучший рядом»); если не хватает — грубым способом */
  method(p: Player, it: Interactable): { hold: number; how: string; alarm?: boolean } | null {
    if (!it.skill) return { hold: it.hold, how: '' };
    const [sk, req] = it.skill, v = valueOf(p, sk);
    if (v >= req) return { hold: it.hold, how: `${sk} ${v}` };
    if (it.fallback) return { hold: it.fallback.hold, how: it.fallback.label, alarm: it.fallback.alarm };
    return null;
  }
  startUse(p: Player, id: string) {
    const it = this.find(id); if (!it || p.state !== PS.Ok) return;
    const why = this.canUse(p, it);
    if (why) { if (why !== 'далеко') this.room.fx.push({ k: 'deny', id, text: why }); return; }
    const m = this.method(p, it);
    if (!m) { const [sk, req] = it.skill!; this.room.fx.push({ k: 'deny', id, text: `Нужно: ${sk} ${req} (у ${p.name} — ${valueOf(p, sk)}). Пусть попробует напарник` }); return; }
    if (it.id === 'hvat') { this.openDialog(p); return; }
    if (it.hack && m.how) { this.openHack(p, it); return; }
    if (it.pick && m.how && !m.alarm) { this.openPick(p, it); return; }   // навыка хватает — мини-игра; иначе — грубый путь, если есть
    p.use = { id, t: 0, hold: m.hold, how: m.how };
    if (m.alarm && !this.alarm) { this.alarm = true; this.say('Тревога', 'Скрежет металла слышно на весь уровень — охрана идёт в офис!'); this.room.spawnWave(3, 'office'); }
  }
  updateUse(p: Player) {
    const u = p.use; if (!u) return;
    const it = this.find(u.id)!;
    if (p.state !== PS.Ok || this.canUse(p, it)) { p.use = null; return; }
    if (it.lever) { if (this.room.players.size === 1) this.wedge = true; else this.door = Math.min(1, this.door + DT / DOOR_TIME); return; }
    u.t += DT;
    if (u.t < u.hold) return;
    p.use = null;
    this.complete(p, it, u.how);
  }
  complete(p: Player, it: Interactable, how: string) {
    this.room.fx.push({ k: 'used', id: it.id, by: p.id, how });
    if (it.id === 'office_term' || it.id === 'office_safe') {
      if (this.flags.code) return;
      this.flags.code = true;
      this.say(p.name, it.id === 'office_term' ? 'Есть код: «Купол-77-Восход». Смотритель даже пароль не поменял.' : 'В сейфе — карточка с кодом двери и пачка Талонов Купола.');
      this.room.giveXp(40, it.id === 'office_term' ? 'Взлом терминала' : 'Сейф смотрителя');
      this.setStage(1);
    }
    if (it.id === 'door_term') { this.flags.unlocked = true; this.say('Терминал', 'КОД ПРИНЯТ. ГЕРМОДВЕРЬ: РУЧНОЙ ПРИВОД. ТРЕБУЕТСЯ УДЕРЖАНИЕ РЫЧАГА.'); this.sync(); }
  }

  // ——— «Подбор слова» ———
  openHack(p: Player, it: Interactable) {
    if (this.t < this.hackLockUntil) { this.room.fx.push({ k: 'deny', id: it.id, text: `Терминал заблокирован: ${Math.ceil(this.hackLockUntil - this.t)} с` }); return; }
    if (this.hack?.open) { if (this.hack.hacker !== p.id) this.room.fx.push({ k: 'deny', id: it.id, text: 'Терминал уже взламывает напарник — подсказывайте!' }); return; }
    const pz = makePuzzle(it.skill![1]);
    const duds = pz.words.filter(w => w !== pz.password).sort(() => Math.random() - 0.5).slice(0, hackDuds(valueOf(p, it.skill![0]), it.skill![1]));
    this.hack = { open: true, id: it.id, hacker: p.id, words: pz.words, removed: duds, log: [], tries: HACK_TRIES, len: pz.len, seed: Math.floor(Math.random() * 1e6), password: pz.password };
    this.sendHack();
  }
  sendHack() { const h = this.hack; const { password, ...pub } = h ?? ({} as any); this.room.broadcast('hack', h ? { ...pub, open: h.open } : { open: false }); }
  closeHack() { if (this.hack) { this.hack.open = false; this.sendHack(); this.hack = null; } }
  guess(p: Player, w: string) {
    const h = this.hack; if (!h?.open || h.hacker !== p.id || !h.words.includes(w) || h.removed.includes(w) || h.log.some(l => l.w === w)) return;
    if (w === h.password) {
      h.log.push({ w, like: h.len }); this.sendHack(); this.closeHack();
      this.complete(p, this.find(h.id)!, `Наука ${valueOf(p, 'Наука')}`);
      return;
    }
    h.tries--; h.log.push({ w, like: likeness(w, h.password) });
    if (h.tries <= 0) { this.hackLockUntil = this.t + HACK_LOCKOUT; this.room.fx.push({ k: 'deny', id: h.id, text: `ТЕРМИНАЛ ЗАБЛОКИРОВАН на ${HACK_LOCKOUT} с` }); this.closeHack(); return; }
    this.sendHack();
  }

  // ——— «Отмычка» ———
  openPick(p: Player, it: Interactable) {
    if (this.pick) { if (this.pick.picker !== p.id) this.room.fx.push({ k: 'deny', id: it.id, text: 'Сейф уже вскрывает напарник' }); return; }
    if (!(p.inv.pins > 0)) { this.room.fx.push({ k: 'deny', id: it.id, text: 'Нет шпилек — поищите в шкафчиках охраны' }); return; }
    this.pick = { id: it.id, picker: p.id, sweet: Math.round(Math.random() * 160 - 80) };
    p.client?.send('pick', { open: true, id: it.id, picker: p.id, sweet: this.pick.sweet, zone: pickZone(valueOf(p, it.skill![0]), it.skill![1]), pins: p.inv.pins });
    this.room.broadcast('pick', { open: true, id: it.id, picker: p.id }, { except: p.client ?? undefined } as any);
  }
  /** Итог от клиента: сломал шпильку / открыл / бросил. Мини-игра локальная (LAN-кооп) — сервер проверяет, что вскрывает тот же игрок рядом */
  pickResult(p: Player, r: string) {
    const k = this.pick; if (!k || k.picker !== p.id) return;
    const it = this.find(k.id)!;
    if (r === 'break') { this.room.take(p, 'pins', 1); if (!(p.inv.pins > 0)) { this.closePick(); this.room.fx.push({ k: 'deny', id: it.id, text: 'Шпильки кончились' }); } else p.client?.send('pick', { open: true, id: it.id, picker: p.id, sweet: k.sweet, zone: pickZone(valueOf(p, it.skill![0]), it.skill![1]), pins: p.inv.pins }); return; }
    if (r === 'ok' && Math.hypot(p.s.x - it.x, p.s.z - it.z) < it.r + 1.2) { this.closePick(); this.complete(p, it, `Взлом ${valueOf(p, 'Взлом')}`); return; }
    this.closePick();
  }
  closePick() { if (this.pick) { this.room.broadcast('pick', { open: false, id: this.pick.id, picker: '' }); this.pick = null; } }

  // ——— диалог с Хватом ———
  openDialog(p: Player) {
    this.hvat = 'talk'; this.dlg = { node: 'start', speaker: p.id, endAt: 0 };
    this.sendDlg(); this.sync();
  }
  checks(): DlgCheck[] {
    const node = HVAT_DIALOG[this.dlg!.node], hv = this.room.enemies.find(e => e.def.id === 'hvat');
    return (node.options ?? []).flatMap((o, i) => {
      if (!o.check) return [];
      // «лучший из вас рядом»: в радиусе 10 м от Хвата; говорит тот, у кого навык выше
      let best: Player | null = null, bv = -1;
      for (const p of this.room.players.values()) {
        if (p.state !== PS.Ok || (hv && Math.hypot(p.s.x - hv.x, p.s.z - hv.z) > HVAT_TALK_RADIUS)) continue;
        const v = valueOf(p, o.check.skill); if (v > bv) { bv = v; best = p; }
      }
      return [{ i, who: best?.name ?? '—', value: Math.max(0, bv), ok: bv >= o.check.req }];
    });
  }
  sendDlg() { const d = this.dlg; this.room.broadcast('dlg', d ? { node: d.node, speaker: d.speaker, checks: this.checks(), ...(d.result ? { result: d.result } : {}) } : { node: null, speaker: '', checks: [] }); }
  choose(p: Player, i: number) {
    const d = this.dlg; if (!d || d.speaker !== p.id || d.endAt) return;
    const node = HVAT_DIALOG[d.node], o = node.options?.[i]; if (!o) return;
    let next = o.ok, ok = true, who = p.name;
    if (o.check) { const c = this.checks().find(c => c.i === i)!; ok = c.ok; who = c.who; next = ok ? o.ok : (o.fail ?? o.ok); }
    d.node = next; d.result = { i, ok, who };
    if (HVAT_DIALOG[next].end) d.endAt = this.t + 4;   // дать прочитать ответ
    this.sendDlg();
  }
  endDialog() {
    const end = HVAT_DIALOG[this.dlg!.node].end!;
    this.dlg = null; this.sendDlg();
    const r = this.room;
    if (end === 'surrender') {
      this.hvat = 'surrender';
      for (const e of r.enemies) if (e.passive) { e.leaving = true; }
      r.giveXp(75, 'Убеждение');
      this.setStage(2);
    } else if (end === 'duel') {
      this.hvat = 'duel';
      for (const e of r.enemies) if (e.passive) { if (e.def.id === 'hvat') e.passive = false; else e.leaving = true; }
      this.sync();
    } else this.startFight();
  }
  startFight() {
    if (this.hvat === 'fight' || this.hvat === 'dead' || this.hvat === 'surrender') return;
    this.hvat = 'fight'; this.dlg = null; this.sendDlg();
    for (const e of this.room.enemies) e.passive = false;
    this.sync();
  }
  /** Враг ранен: если стреляли в стоящую охрану — бой начался */
  onEnemyHurt(e: Enemy) { if (e.passive && !e.leaving && this.stage === 1) this.startFight(); }
  onEnemyKilled(e: Enemy, by: string) {
    this.stat(by).kills++;
    if (e.def.id === 'hvat' && this.stage === 1) { this.hvat = 'dead'; this.say('Офицер Хват', 'Смотритель… соврал… и мне…'); this.setStage(2); }
  }

  // ——— каждый тик ———
  update() {
    const r = this.room;
    this.t += DT;
    if (this.done) return;
    for (const p of r.players.values()) this.updateUse(p);
    // взламывающий отошёл или упал — сеанс закрывается
    if (this.hack?.open) { const hp = r.players.get(this.hack.hacker), it = this.find(this.hack.id)!; if (!hp || hp.state !== PS.Ok || Math.hypot(hp.s.x - it.x, hp.s.z - it.z) > it.r + 1.2) this.closeHack(); }
    if (this.pick) { const pp = r.players.get(this.pick.picker), it = this.find(this.pick.id)!; if (!pp || pp.state !== PS.Ok || Math.hypot(pp.s.x - it.x, pp.s.z - it.z) > it.r + 1.2) this.closePick(); }
    if (this.dlg?.endAt && this.t >= this.dlg.endAt) this.endDialog();
    // гермодверь: открывается, пока рычаг держат; без рычага — закрывается; волны охраны на порогах
    if (this.stage === 2) {
      const held = this.wedge || [...r.players.values()].some(p => p.use?.id === 'lever');
      if (this.wedge) this.door = Math.min(1, this.door + DT / (DOOR_TIME * SOLO_DOOR_K));   // соло: рычаг на клине
      else if (!held) this.door = Math.max(0, this.door - DOOR_DECAY * DT);
      while (this.waves < DOOR_WAVES.length && this.door >= DOOR_WAVES[this.waves] && held) {
        r.spawnWave(WAVE_SIZE[this.waves], this.waves % 2 ? 'office' : 'post'); this.waves++;
        this.say('Громкоговоритель', ['Охрана — к гермодвери! Остановить их!', 'Вторая группа — через пост! Не дайте открыть!', 'Всем постам: дверь не открывать любой ценой!'][this.waves - 1]);
      }
      if (this.door >= 1) this.setStage(3);
    }
    if (this.stage === 3) {
      this.speakerT -= DT;
      if (this.speakerT <= 0 && this.speakerLine < LOUDSPEAKER.length) { const [who, ...rest] = LOUDSPEAKER[this.speakerLine++].split(': '); this.say(who, rest.join(': ')); this.speakerT = 6; }
      const alive = [...r.players.values()].filter(p => p.state === PS.Ok);
      if (alive.length && alive.every(p => p.s.z < EXIT_Z)) this.finish();
    }
    // все лежат одновременно — перезапуск стадии с чекпоинта, без штрафа (пролог)
    const ps = [...r.players.values()];
    if (this.stage >= 1 && ps.length && ps.every(p => p.state !== PS.Ok)) {
      this.wipeT += DT;
      if (this.wipeT > 3) this.resetStage();
    } else this.wipeT = 0;
  }
  resetStage() {
    const r = this.room;
    this.wipe++; this.wipeT = 0;
    r.enemies = []; r.nades = [];
    for (const p of r.players.values()) r.respawn(p);
    if (this.stage === 1) { this.hvat = 'idle'; this.dlg = null; this.sendDlg(); this.spawnPost(); }
    if (this.stage === 2) { this.door = 0; this.waves = 0; this.wedge = false; }
    this.say('Чекпоинт', 'Отряд пал — пробуем ещё раз с начала этапа');
    this.sync();
  }
  finish() {
    const r = this.room;
    r.giveXp(MISSION_XP, 'Побег из Убежища 77');
    this.stage = STAGES.length;
    this.done = { seconds: Math.round(this.t), xp: MISSION_XP, pacifist: false,
      stats: [...r.players.values()].map(p => ({ id: p.id, name: p.name, ...this.stat(p.id) })) };
    this.sync(); r.saveAll();
  }
  restart() {
    const r = this.room;
    Object.assign(this, { stage: 0, flags: {}, hvat: 'idle', door: 0, waves: 0, wipe: 0, wipeT: 0, alarm: false, t: 0, done: undefined, dlg: null, wedge: false, hackLockUntil: 0 }); this.closeHack(); this.closePick();
    this.stats.clear(); setDoorOpen(false);
    r.enemies = []; r.nades = [];
    r.drops = []; r.sendDrops();
    for (const p of r.players.values()) { r.respawn(p); p.inv = WorldRoom_startInv(p); p.looted.clear(); p.ammo = 12; r.sendInv(p); }
    this.sendDlg(); this.setStage(0);
  }
}

/** Значение навыка или характеристики игрока (в диалогах встречаются обе: «Красноречие 40», «СИЛ 7») */
export function valueOf(p: Player, key: string) {
  return (STAT_KEYS as readonly string[]).includes(key) ? p.profile.stats[key as StatKey] : skillValue(p.profile, key);
}
export { ES };
