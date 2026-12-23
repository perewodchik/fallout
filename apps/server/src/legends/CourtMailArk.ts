// Серверные контроллеры M6.5 П4–П6:
// — CourtController: Механика 6 («Расследование и суд») + L03 «Суд в воронке»
// — MailController:  Механика 7 («Письма») + L04 «Почта Пустоши»
// — ArkController:   Механика 10 («Рост и видимые изменения») + L06 «Семенной Ковчег»
// Интеграция с Legends.delayed, PowerController (ARK_POWER_PUZZLE), флагами мира и сохранениями.
import { skillValue } from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Legends } from './Legends.ts';
import {
  L03_CASE, createCaseState, presentEvidence, computeCaseOutcome, generateBoardCase,
  type CaseDef, type CaseRole, type CaseState, type MsgCourt,
} from '../../../../packages/shared/src/legends/case.ts';
import {
  LIVING_LETTERS, MAILBAG_CAPACITY, PREWAR_TOTAL, PREWAR_VAN_MILESTONE, L04_NYURA_POINT,
  livingLetterById, getPrewarLetter, createEmptyMailState, steamOpenLetter, canForgeLetter, sanitizeMailState,
  type MailState, type MsgMail, type MailLetterState,
} from '../../../../packages/shared/src/legends/letters.ts';
import {
  ARK_BUNKER, ARK_POWER_PUZZLE, GARDEN_SPOTS, L06_ARK, MAX_GROWTH_PLOTS, PLANT_SPECIES,
  createEmptyArkState, elapsedGameDays, growthStageAt, stageLabel, sanitizeArkState,
  type ArkChoice, type ArkState, type GrowthPlot, type MsgArk, type PlantSpecies,
} from '../../../../packages/shared/src/legends/growth.ts';

// ============================================================================
// 1. CourtController — Механика 6 («Расследование и суд») + L03 «Суд в воронке»
// ============================================================================

export interface CourtSave {
  caseId: string;
  state: CaseState;
  seed?: number;
}

export class CourtController {
  def: CaseDef = L03_CASE;
  state: CaseState = createCaseState(L03_CASE);
  boardSeed?: number;
  /** Какие игроки сейчас держат открытым окно суда */
  openFor = new Set<string>();
  private syncAcc = 0;

  constructor(private room: WorldRoom, private _leg?: Legends) {
    this.leg.onEffect('court_consequence', (e) => {
      if (e.payload?.event === 'l03_pickaxe') {
        this.leg.addCaseEntry({
          id: 'l03_conscience_pickaxe',
          caseId: this.def.id,
          title: 'Кирка Гаврилы из мастерской Пыля',
          kind: 'note',
          body: 'На следующий день после казни Нестора Мастер Ёлка принесла отряду окровавленную кирку с буквой «Г», найденную в мастерской Аристарха Пыля.',
        });
      }
    });
  }

  private get leg(): Legends {
    return this._leg ?? this.room.legends;
  }

  /** Сформировать представление суда для конкретного игрока */
  view(playerId?: string): MsgCourt {
    const players = [...this.room.players.values()].map(pl => ({
      id: pl.id,
      name: pl.name,
      role: this.state.roles[pl.id] ?? null,
    }));
    const myRole = playerId ? (this.state.roles[playerId] ?? null) : null;
    const currentWitness = this.state.phase === 'trial'
      ? (this.def.witnesses[this.state.witnessIdx] ?? null)
      : null;

    // Пыль предлагает взятку, когда дошёл его черёд на суде и улика о пропилах ещё не потеряна
    const pyl = this.def.witnesses.find(w => !!w.bribe);
    const canBribe = !!(
      pyl?.bribe &&
      this.state.phase === 'trial' &&
      !this.state.bribeTaken &&
      currentWitness?.id === pyl.id &&
      this.state.foundFacts.includes(pyl.bribe.factId) &&
      !this.state.lostFacts.includes(pyl.bribe.factId)
    );

    // Красноречие 60 для отправки Кирилла в Орден при полной правде
    let bestSpeech = 0;
    for (const pl of this.room.players.values()) {
      bestSpeech = Math.max(bestSpeech, skillValue(pl.profile, 'Красноречие'));
    }
    const canOrderPersuade = this.state.truthScore >= this.def.truthThreshold && bestSpeech >= this.def.persuadeSkillReq;

    return {
      open: playerId ? this.openFor.has(playerId) : this.openFor.size > 0,
      def: {
        id: this.def.id,
        title: this.def.title,
        defendant: this.def.defendant,
        victim: this.def.victim,
        judge: this.def.judge,
        place: this.def.place,
        maxJuryTrust: this.def.maxJuryTrust,
        truthThreshold: this.def.truthThreshold,
        persuadeSkillReq: this.def.persuadeSkillReq,
      },
      state: {
        ...this.state,
        roles: { ...this.state.roles },
        foundFacts: [...this.state.foundFacts],
        factExtras: { ...this.state.factExtras },
        lostFacts: [...this.state.lostFacts],
        markedPairs: this.state.markedPairs.map(pair => [pair[0], pair[1]]),
        brokenStatements: [...this.state.brokenStatements],
        observerVotes: { ...this.state.observerVotes },
        log: [...this.state.log],
      },
      myRole,
      players,
      currentWitness,
      facts: this.def.facts,
      witnesses: this.def.witnesses,
      canBribe,
      canOrderPersuade,
    };
  }

  broadcast() {
    for (const pl of this.room.players.values()) {
      pl.client?.send('court', this.view(pl.id));
    }
  }

  send(sendFn: (type: string, data: unknown) => void, playerId?: string) {
    if (this.state.phase !== 'idle' || (playerId && this.openFor.has(playerId))) {
      sendFn('court', this.view(playerId));
    }
  }

  private recomputeNpcSide() {
    const assigned = Object.values(this.state.roles);
    const hasDef = assigned.includes('defense');
    const hasPros = assigned.includes('prosecution');
    if (hasDef && !hasPros) this.state.npcSide = 'prosecution';
    else if (!hasDef && hasPros) this.state.npcSide = 'defense';
    else if (!hasDef && !hasPros) this.state.npcSide = 'prosecution';
    else this.state.npcSide = null; // Дуэт по разные стороны!
  }

  private addLog(line: string) {
    this.state.log = [...this.state.log.slice(-14), line];
  }

  /** Обработка сетевых команд суда (через Legends.on) */
  on(p: Player, msg: any): boolean {
    if (!msg || typeof msg !== 'object' || typeof msg.do !== 'string' || !msg.do.startsWith('court_')) return false;

    switch (msg.do) {
      case 'court_open': {
        if (this.state.phase === 'idle') {
          this.state.phase = 'roles';
          if (this.def.id === L03_CASE.id) this.leg.set('l03_started', true);   // запись «Суд в воронке» в журнале (quests.ts)
          this.addLog(`${this.def.judge}: «Вас тут никто не любит. Значит, вы честные. Выберите стороны — защита и обвинение.»`);
          this.room.mission?.say(this.def.judge, 'Объявляю первый за тридцать лет суд в Изделии! Подсудимый — Сторож Нестор. Выбирайте стороны.');
        }
        this.openFor.add(p.id);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_close': {
        this.openFor.delete(p.id);
        p.client?.send('court', this.view(p.id));
        return true;
      }

      case 'court_role': {
        const role = msg.role as CaseRole;
        if (role !== 'defense' && role !== 'prosecution' && role !== 'observer') return true;
        if (this.state.phase !== 'roles' && this.state.phase !== 'investigate') return true;
        this.state.roles[p.id] = role;
        this.recomputeNpcSide();
        const roleName = role === 'defense' ? 'Защита' : role === 'prosecution' ? 'Обвинение' : 'Присяжный-наблюдатель';
        this.addLog(`${p.name} занимает место: ${roleName}.`);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_start_investigate': {
        if (this.state.phase !== 'roles') return true;
        if (!this.state.roles[p.id]) this.state.roles[p.id] = 'defense';
        this.recomputeNpcSide();
        this.state.phase = 'investigate';
        this.state.inspectTimeLeft = this.def.inspectSeconds;
        this.state.trampled = false;
        this.addLog(this.state.npcSide
          ? `Вторую сторону (${this.state.npcSide === 'prosecution' ? 'Обвинение' : 'Защиту'}) ведёт Варвара Кнут. У вас 5 минут на осмотр воронки!`
          : 'Дуэт разделился по разные стороны! У вас 5 минут на сбор улик в чаше.');
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_inspect': {
        const factId = typeof msg.factId === 'string' ? msg.factId : '';
        return this.inspectFact(p, factId);
      }

      case 'court_mark': {
        const factId = typeof msg.factId === 'string' ? msg.factId : '';
        const statementId = typeof msg.statementId === 'string' ? msg.statementId : '';
        if (!factId || !statementId) return true;
        const idx = this.state.markedPairs.findIndex(([f, s]) => f === factId && s === statementId);
        if (idx >= 0) this.state.markedPairs.splice(idx, 1);
        else this.state.markedPairs.push([factId, statementId]);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_start_trial': {
        if (this.state.phase !== 'investigate' && this.state.phase !== 'roles') return true;
        if (!this.state.roles[p.id]) this.state.roles[p.id] = 'defense';
        this.recomputeNpcSide();
        this.state.phase = 'trial';
        this.state.witnessIdx = 0;
        this.state.statementIdx = 0;
        this.addLog(`Заседание открыто! ${this.def.judge} вызывает первого свидетеля: ${this.def.witnesses[0]?.name ?? ''}.`);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_present': {
        if (this.state.phase !== 'trial') return true;
        const factId = typeof msg.factId === 'string' ? msg.factId : '';
        const statementId = typeof msg.statementId === 'string' ? msg.statementId : '';
        const role = this.state.roles[p.id];
        const side: 'defense' | 'prosecution' = role === 'prosecution' ? 'prosecution' : 'defense';
        const res = presentEvidence(this.def, this.state, side, factId, statementId);
        if (res.hit && res.contradiction) {
          const w = this.def.witnesses.find(x => x.id === res.contradiction!.whoBreaks);
          const st = w?.statements.find(x => x.id === statementId);
          if (w && st?.brokenText) {
            this.addLog(`${w.name} (сломан): «${st.brokenText}»`);
            this.room.mission?.say(w.name, st.brokenText);
          }
          this.room.giveXp(40, `Улика в суде: ${factId}`);
        } else if (!res.ok) {
          this.room.fx.push({ k: 'deny', id: 'court', text: res.message });
        }
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_next': {
        if (this.state.phase !== 'trial') return true;
        const w = this.def.witnesses[this.state.witnessIdx];
        if (w && this.state.statementIdx + 1 < w.statements.length) {
          this.state.statementIdx++;
        } else if (this.state.witnessIdx + 1 < this.def.witnesses.length) {
          // Если вторую сторону ведёт Варвара, она давит на присяжных между свидетелями
          if (this.state.npcSide === 'prosecution' && this.state.truthScore < this.def.truthThreshold) {
            this.state.juryLean = Math.max(-5, this.state.juryLean - 1);
            this.addLog('Варвара Кнут (обвинение): «Колокольчик был в руках у Нестора. Жители ждут приговора!»');
          } else if (this.state.npcSide === 'defense') {
            this.state.juryLean = Math.min(5, this.state.juryLean + 1);
            this.addLog('Варвара Кнут (защита): «У Сторожа не было мотива грабить старателя!»');
          }
          this.state.witnessIdx++;
          this.state.statementIdx = 0;
          const nextW = this.def.witnesses[this.state.witnessIdx];
          if (nextW) this.addLog(`К трибуне вызывается: ${nextW.name} (${nextW.roleLabel}).`);
        } else {
          this.state.phase = 'verdict';
          this.addLog(`${this.def.judge}: «Допрос окончен! Присяжные готовы вынести приговор.»`);
        }
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_bribe': {
        const accept = !!msg.accept;
        const pyl = this.def.witnesses.find(w => !!w.bribe);
        if (!pyl?.bribe || this.state.bribeTaken) return true;
        if (accept) {
          this.state.bribeTaken = true;
          this.state.bribeBy = p.name;
          if (!this.state.lostFacts.includes(pyl.bribe.factId)) {
            this.state.lostFacts.push(pyl.bribe.factId);
          }
          this.room.give(p, { caps: pyl.bribe.caps }, 'Аристарх Пыль (взятка)');
          this.addLog(`[СДЕЛКА] ${p.name} принял ${pyl.bribe.caps} крышек от Пыля — протокол о пропилах «потерян»!`);
          this.room.mission?.say('Аристарх Пыль', 'Умные люди всегда договорятся… Тише, заседание продолжается.');
        } else {
          this.addLog(`${p.name} публично отверг взятку Аристарха Пыля! Присяжные в шоке.`);
          this.state.juryLean = Math.min(5, this.state.juryLean + 1);
          this.state.truthScore += 1;
        }
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_observer_vote': {
        const v = msg.vote;
        if (v !== 'guilty' && v !== 'innocent' && v !== 'truth') return true;
        if (this.state.roles[p.id] !== 'observer') return true;
        this.state.observerVotes[p.id] = v;
        this.addLog(`Присяжный-наблюдатель ${p.name} опустил свой бюллетень (вес: 3 голоса).`);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_verdict': {
        if (this.state.phase !== 'trial' && this.state.phase !== 'verdict') return true;
        const wantOrder = !!msg.persuadeOrder;
        let bestSpeech = 0;
        for (const pl of this.room.players.values()) bestSpeech = Math.max(bestSpeech, skillValue(pl.profile, 'Красноречие'));
        const orderOk = wantOrder && bestSpeech >= this.def.persuadeSkillReq && this.state.truthScore >= this.def.truthThreshold;

        const result = computeCaseOutcome(this.def, this.state, orderOk);
        this.state.phase = 'done';
        this.state.outcome = result.outcome;
        this.addLog(`[ПРИГОВОР] ${result.summary}`);
        this.applyVerdictEffects(result.outcome, result.winnerSide, result.summary);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'court_reset_board': {
        // главное дело (L03) и уже открытое с доски сначала доводят до приговора; номер дела выбирает сервер — одно и то же не пересудить
        if (this.state.phase !== 'done') { this.room.fx.push({ k: 'deny', id: p.id, text: 'Сначала закончите текущее дело' }); return true; }
        const seed = this.room.worldDay * 1440 + Math.floor(this.room.worldTime); if (this.boardSeed && Math.floor(this.boardSeed / 1440) === this.room.worldDay) { this.room.fx.push({ k: 'deny', id: p.id, text: 'На сегодня дел больше нет. Приходите завтра' }); return true; }
        this.boardSeed = seed;
        this.def = generateBoardCase(seed);
        this.state = createCaseState(this.def);
        this.state.phase = 'roles';
        this.openFor.add(p.id);
        this.addLog(`Открыто новое дело с доски заказов: ${this.def.title}`);
        this.broadcast();
        this.room.saveAll();
        return true;
      }
    }
    return false;
  }

  /** Осмотреть улику (из мира по E или из HUD расследования) */
  inspectFact(p: Player, factId: string): boolean {
    const fact = this.def.facts.find(f => f.id === factId);
    if (!fact) return false;
    if (this.state.phase === 'idle') {
      // Осмотр улики до открытия суда не пропускает выбор сторон и не запускает таймер до разговора у кафедры
      this.state.phase = 'roles';
      if (this.def.id === L03_CASE.id) this.leg.set('l03_started', true);
      this.addLog('Улика замечена до начала заседания. Подойдите к кафедре в часовне, чтобы выбрать стороны и начать расследование.');
    }
    if (this.state.trampled && !this.state.foundFacts.includes(factId)) {
      this.room.fx.push({ k: 'deny', id: 'court', text: 'Жители уже затоптали эту улику — пора идти в суд!' });
      return true;
    }
    const isNew = !this.state.foundFacts.includes(factId);
    if (isNew) {
      this.state.foundFacts.push(factId);
      this.room.giveXp(30, `Улика: ${fact.title}`);
    }
    let body = fact.desc;
    if (fact.skillBonus) {
      let best = 0;
      for (const pl of this.room.players.values()) best = Math.max(best, skillValue(pl.profile, fact.skillBonus.skill));
      if (best >= fact.skillBonus.req) {
        this.state.factExtras[factId] = fact.skillBonus.extraText;
        body += `\n[${fact.skillBonus.skill} ${fact.skillBonus.req}]: ${fact.skillBonus.extraText}`;
      }
    }
    this.leg.addCaseEntry({
      id: `${this.def.id}_${fact.id}`,
      caseId: this.def.id,
      title: fact.title,
      kind: 'clue',
      body,
      meta: `Найдено: ${p.name}`,
    });
    if (isNew) {
      this.addLog(`${p.name} зафиксировал улику: «${fact.title}».`);
      this.room.mission?.say(p.name, `Улика: ${fact.title}. ${this.state.factExtras[factId] ?? fact.desc}`);
    }
    this.broadcast();
    this.room.saveAll();
    return true;
  }

  private applyVerdictEffects(outcome: NonNullable<CaseState['outcome']>, winnerSide: 'defense' | 'prosecution' | 'both', summary: string) {
    const isMain = this.def.id === L03_CASE.id;
    this.room.giveXp(this.def.rewards.baseXp, `${this.def.title} (${outcome})`);
    // Победившая сторона получает дополнительный опыт (+400 в L03)
    const winners = [...this.room.players.values()].filter(pl => {
      const r = this.state.roles[pl.id];
      return winnerSide === 'both' || r === winnerSide;
    });
    if (winners.length) this.room.giveXp(this.def.rewards.winnerXp, `Победа в суде (${this.def.rewards.perkName})`);

    if (!isMain) {
      this.room.mission?.say(this.def.judge, summary);
      return;
    }

    const flags: Record<string, string | boolean | number> = {
      l03_done: true,
      l03_outcome: outcome,
      [this.def.rewards.perkId]: true,
    };

    if (outcome === 'truth') {
      flags.laptev_resigned = true;
      flags.pyl_arrested = true;
      this.room.mission?.say('Шериф Лаптев', 'Кирилл… мой собственный сын. Я снимаю звезду. Закон един для всех — даже для Лаптева.');
    } else if (outcome === 'truth_order') {
      flags.kirill_in_order = true;
      flags.pyl_arrested = true;
      this.room.mission?.say('Шериф Лаптев', 'Вы правы… Петля его не исправит. Командор Ворон сделает из него человека. Звезда остаётся на мне — и спасибо вам.');
    } else if (outcome === 'innocent_hanged') {
      flags.nestor_hanged = true;
      this.room.mission?.say('Шериф Лаптев', 'Приговор приведён в исполнение. Расходитесь по домам… почему же так тошно на душе?');
      // Отложенное последствие через 1 игровой день: Ёлка приносит кирку из мастерской Пыля!
      this.leg.scheduleIn('l03_conscience_pickaxe', 1, 0, {
        kind: 'court_consequence',
        setFlags: { l03_conscience_pickaxe: true },
        payload: { event: 'l03_pickaxe' },
        say: {
          who: 'Мастер Ёлка',
          text: 'Ребята… я чистила верстак и нашла там кирку Гаврилы в крови. Её принёс Пыль. Вы… вы повесили не того.',
        },
      });
    } else if (outcome === 'acquitted_unsolved') {
      flags.nestor_freed = true;
      flags.l03_killer_free = true;
      this.room.mission?.say('Сестра Мирра', 'Нестор жив, спасибо защите. Но убийца Гаврилы всё ещё ходит среди нас.');
    } else if (outcome === 'deal') {
      flags.l03_corrupt_deal = true;
      this.room.mission?.say('Варвара Кнут', 'Ну и спектакль… Все в Изделии поняли, сколько стоит ваше правосудие.');
    }

    this.leg.setMany(flags);
  }

  update(dt: number) {
    if (this.state.phase !== 'investigate' || this.state.trampled) return;
    this.state.inspectTimeLeft = Math.max(0, this.state.inspectTimeLeft - dt);
    if (this.state.inspectTimeLeft <= 0) {
      this.state.trampled = true;
      this.addLog('Время осмотра вышло! Жители затоптали ненайденные улики у воронки — пора начинать суд.');
      this.room.mission?.say(this.def.judge, 'Толпа затоптала следы в чаше! Всем в часовню — начинаем заседание.');
      this.broadcast();
      return;
    }
    if ((this.syncAcc += dt) >= 2) {
      this.syncAcc = 0;
      if (this.openFor.size > 0) this.broadcast();
    }
  }

  save(): CourtSave {
    return {
      caseId: this.def.id,
      state: { ...this.state },
      ...(this.boardSeed !== undefined ? { seed: this.boardSeed } : {}),
    };
  }

  restore(raw?: CourtSave) {
    this.openFor.clear();
    if (!raw || !raw.state) {
      this.def = L03_CASE;
      this.boardSeed = undefined;
      this.state = createCaseState(L03_CASE);
      return;
    }
    if (raw.seed !== undefined && raw.caseId !== L03_CASE.id) {
      this.boardSeed = raw.seed;
      this.def = generateBoardCase(raw.seed);
    } else {
      this.boardSeed = undefined;
      this.def = L03_CASE;
    }
    this.state = { ...createCaseState(this.def), ...raw.state };
  }
}

// ============================================================================
// 2. MailController — Механика 7 («Письма») + L04 «Почта Пустоши»
// ============================================================================

export class MailController {
  state: MailState = createEmptyMailState();
  openFor = new Set<string>();

  constructor(private room: WorldRoom, private _leg?: Legends) {
    // Отмечаем отложенные последствия писем как свершившиеся в журнале
    this.leg.onEffect('mail_consequence', (e) => {
      const entryId = String(e.payload?.journalId ?? '');
      if (!entryId) return;
      const j = this.state.journal.find(x => x.id === entryId);
      if (j) {
        j.resolved = true;
        this.broadcast();
        this.room.saveAll();
      }
    });
  }

  private get leg(): Legends {
    return this._leg ?? this.room.legends;
  }

  private isNearCampfire(p: Player): boolean {
    for (const f of this.room.camp.fires.values()) {
      if (Math.hypot(f.x - p.s.x, f.z - p.s.z) <= 5.5) return true;
    }
    // Котелок Нюры в Почте Изделия тоже подходит для пара
    return this.isAtNyura(p);
  }

  private isAtNyura(p: Player): boolean {
    return Math.hypot(L04_NYURA_POINT.x - p.s.x, L04_NYURA_POINT.z - p.s.z) <= 7.5;
  }

  view(playerId?: string): MsgMail {
    const p = playerId ? this.room.players.get(playerId) : undefined;
    const nearCampfire = p ? this.isNearCampfire(p) : false;
    const atNyura = p ? this.isAtNyura(p) : false;

    const bagDetails = this.state.bag.map(entry => {
      if (entry.kind === 'living') {
        const def = livingLetterById(entry.id);
        const canRead = !entry.sealed || entry.steamed;
        const text = !def ? null : !canRead ? null : (entry.forgedIdx !== null ? def.forgedVariants[entry.forgedIdx].text : def.text);
        const dist = p && def ? Math.hypot(def.x - p.s.x, def.z - p.s.z) : 999;
        return {
          entry,
          title: def?.subject ?? entry.id,
          from: def?.from ?? 'Неизвестный',
          to: def?.to ?? 'Адресат',
          place: def?.place ?? 'Долина',
          x: def?.x ?? 0,
          z: def?.z ?? 0,
          text,
          sealed: entry.sealed,
          forgedVariants: def?.forgedVariants.map(v => ({ id: v.id, label: v.label, text: v.text })),
          forgeReq: def?.forgeSkill ? `${def.forgeSkill.skill} ${def.forgeSkill.req}` : 'Наука 40',
          hasSample: def ? (!def.needsSample || this.state.handwritingSamples.includes(def.fromId)) : false,
          canDeliverHere: dist <= 12,
        };
      } else {
        const pw = getPrewarLetter(entry.prewarNum ?? 1);
        const dist = p && pw ? Math.hypot(pw.x - p.s.x, pw.z - p.s.z) : 999;
        return {
          entry,
          title: pw ? `Довоенное №${pw.num} · ${pw.oldAddress}` : entry.id,
          from: pw?.from ?? '2077',
          to: pw?.to ?? 'Адресат',
          place: pw?.modernPlace ?? 'Долина',
          x: pw?.x ?? 0,
          z: pw?.z ?? 0,
          text: pw?.text ?? null,
          sealed: false,
          canDeliverHere: dist <= 12,
        };
      }
    });

    const inBagIds = new Set(this.state.bag.map(b => b.id));
    const doneLiving = new Set([...this.state.completedLiving, ...this.state.burned]);
    const availableLiving = LIVING_LETTERS
      .filter(l => !inBagIds.has(l.id) && !doneLiving.has(l.id))
      .map(l => ({ id: l.id, from: l.from, to: l.to, place: l.place, subject: l.subject }));

    const donePrewar = new Set(this.state.completedPrewar);
    const nextPrewarBatch: MsgMail['nextPrewarBatch'] = [];
    for (let n = 1; n <= PREWAR_TOTAL && nextPrewarBatch.length < 12; n++) {
      const id = `pw_${String(n).padStart(3, '0')}`;
      if (donePrewar.has(n) || inBagIds.has(id) || this.state.burned.includes(id)) continue;
      const pw = getPrewarLetter(n);
      if (pw) nextPrewarBatch.push({ num: pw.num, id: pw.id, oldAddress: pw.oldAddress, modernPlace: pw.modernPlace, from: pw.from, to: pw.to });
    }

    return {
      open: playerId ? this.openFor.has(playerId) : this.openFor.size > 0,
      state: {
        ...this.state,
        bag: this.state.bag.map(b => ({ ...b })),
        completedLiving: [...this.state.completedLiving],
        completedPrewar: [...this.state.completedPrewar],
        burned: [...this.state.burned],
        journal: [...this.state.journal],
        handwritingSamples: [...this.state.handwritingSamples],
      },
      nearCampfire,
      atNyura,
      bagDetails,
      availableLiving,
      nextPrewarBatch,
    };
  }

  broadcast() {
    for (const pl of this.room.players.values()) {
      pl.client?.send('mail', this.view(pl.id));
    }
  }

  send(sendFn: (type: string, data: unknown) => void, playerId?: string) {
    if (this.state.active || (playerId && this.openFor.has(playerId))) {
      sendFn('mail', this.view(playerId));
    }
  }

  /** Выдать стартовую сумку почтальона при первом обращении к Нюре */
  private ensureStarted(p: Player) {
    if (this.state.active) return;
    this.state.active = true;
    this.leg.set('l04_started', true);
    // Кладём первые 3 живых письма + 2 довоенных в сумку сразу
    for (const l of LIVING_LETTERS.slice(0, 3)) {
      this.state.bag.push({
        id: l.id, kind: 'living', sealed: l.sealed, steamed: !l.sealed, steamBotched: false,
        forgedIdx: null, holderId: p.id, status: 'in_bag',
      });
    }
    for (const num of [1, 2]) {
      const pw = getPrewarLetter(num)!;
      this.state.bag.push({
        id: pw.id, kind: 'prewar', prewarNum: num, sealed: false, steamed: true, steamBotched: false,
        forgedIdx: null, holderId: p.id, status: 'in_bag',
      });
    }
    this.room.mission?.say('Нюра «Марка»', 'Протез из лыжи треснул, внучек! Назначаю вас временными почтальонами долины. Вот сумка — берегите сургуч… или не берегите, я не подглядываю.');
  }

  on(p: Player, msg: any): boolean {
    if (!msg || typeof msg !== 'object' || typeof msg.do !== 'string' || !msg.do.startsWith('mail_')) return false;

    switch (msg.do) {
      case 'mail_open': {
        this.ensureStarted(p);
        this.openFor.add(p.id);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'mail_close': {
        this.openFor.delete(p.id);
        p.client?.send('mail', this.view(p.id));
        return true;
      }

      case 'mail_take': {
        this.ensureStarted(p);
        if (this.state.bag.length >= MAILBAG_CAPACITY) {
          this.room.fx.push({ k: 'deny', id: 'mail', text: `Сумка почтальона полна (${MAILBAG_CAPACITY}/${MAILBAG_CAPACITY})!` });
          return true;
        }
        const kind = msg.kind === 'prewar' ? 'prewar' : 'living';
        if (kind === 'living') {
          const id = typeof msg.letterId === 'string' ? msg.letterId : '';
          const def = livingLetterById(id);
          if (!def) return true;
          if (this.state.bag.some(b => b.id === id) || this.state.completedLiving.includes(id) || this.state.burned.includes(id)) return true;
          this.state.bag.push({
            id: def.id, kind: 'living', sealed: def.sealed, steamed: !def.sealed, steamBotched: false,
            forgedIdx: null, holderId: p.id, status: 'in_bag',
          });
        } else {
          const num = typeof msg.num === 'number' ? Math.floor(msg.num) : 1;
          const pw = getPrewarLetter(num);
          if (!pw) return true;
          if (this.state.bag.some(b => b.id === pw.id) || this.state.completedPrewar.includes(pw.num)) return true;
          this.state.bag.push({
            id: pw.id, kind: 'prewar', prewarNum: pw.num, sealed: false, steamed: true, steamBotched: false,
            forgedIdx: null, holderId: p.id, status: 'in_bag',
          });
        }
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'mail_give': {
        const id = typeof msg.letterId === 'string' ? msg.letterId : '';
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const entry = this.state.bag.find(b => b.id === id);
        const target = this.room.players.get(targetId);
        if (!entry || !target) return true;
        entry.holderId = target.id;
        this.room.mission?.say('Почта', `${p.name} передал письмо в сумку напарника (${target.name}).`);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'mail_steam': {
        const id = typeof msg.letterId === 'string' ? msg.letterId : '';
        const entry = this.state.bag.find(b => b.id === id);
        if (!entry || entry.kind !== 'living') return true;
        if (!this.isNearCampfire(p)) {
          this.room.fx.push({ k: 'deny', id: 'mail', text: 'Нужен котелок у костра (или чайник у Нюры в Изделии), чтобы вскрыть письмо над паром!' });
          return true;
        }
        const agi = skillValue(p.profile, 'Проворство');
        const res = steamOpenLetter(entry, agi);
        if (!res.ok) {
          this.room.fx.push({ k: 'deny', id: 'mail', text: res.message });
          return true;
        }
        const def = livingLetterById(entry.id);
        if (def) {
          if (!this.state.handwritingSamples.includes(def.fromId)) {
            this.state.handwritingSamples.push(def.fromId);
          }
          if (def.steamFlags) this.leg.setMany(def.steamFlags);
          if (def.steamNote) {
            this.leg.addCaseEntry({
              id: `mail_steam_${def.id}`,
              caseId: 'l04_mail',
              title: `Тайна письма: ${def.from} → ${def.to}`,
              kind: 'note',
              body: def.steamNote,
            });
          }
        }
        this.room.mission?.say(p.name, res.message);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'mail_forge': {
        const id = typeof msg.letterId === 'string' ? msg.letterId : '';
        const vIdx = typeof msg.variantIdx === 'number' ? Math.floor(msg.variantIdx) : -1;
        const entry = this.state.bag.find(b => b.id === id);
        if (!entry || entry.kind !== 'living' || vIdx < 0 || vIdx > 2) return true;
        const def = livingLetterById(entry.id);
        if (!def) return true;
        const check = canForgeLetter(
          def,
          { science: skillValue(p.profile, 'Наука'), speech: skillValue(p.profile, 'Красноречие') },
          this.state.handwritingSamples,
        );
        if (!check.ok) {
          this.room.fx.push({ k: 'deny', id: 'mail', text: check.reason ?? 'Нельзя подделать письмо' });
          return true;
        }
        const first = entry.forgedIdx === null;   // опыт — за письмо, а не за каждую правку
        entry.forgedIdx = vIdx;
        entry.sealed = true; // Аккуратно запечатываем обратно после подделки
        if (first) this.room.giveXp(20, `Подделка письма: ${def.subject}`);
        this.room.mission?.say(p.name, `Письмо переписано («${def.forgedVariants[vIdx].label}») и снова запечатано.`);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'mail_deliver': {
        const id = typeof msg.letterId === 'string' ? msg.letterId : '';
        return this.deliverLetter(p, id);
      }

      case 'mail_burn': {
        const id = typeof msg.letterId === 'string' ? msg.letterId : '';
        return this.burnLetter(p, id);
      }
    }
    return false;
  }

  private deliverLetter(p: Player, id: string): boolean {
    const idx = this.state.bag.findIndex(b => b.id === id);
    if (idx < 0) return true;
    const entry = this.state.bag[idx];

    if (entry.kind === 'living') {
      const def = livingLetterById(entry.id);
      if (!def) return true;
      const dist = Math.hypot(def.x - p.s.x, def.z - p.s.z);
      if (dist > 14) {
        this.room.fx.push({ k: 'deny', id: 'mail', text: `Подойдите ближе к адресату: ${def.to} (${def.place}, ~${Math.round(dist)} м)` });
        return true;
      }

      this.state.bag.splice(idx, 1);
      if (!this.state.completedLiving.includes(def.id)) this.state.completedLiving.push(def.id);

      const eff = entry.forgedIdx !== null ? def.forgedVariants[entry.forgedIdx].effect : def.effects.delivered;
      const action = entry.forgedIdx !== null ? 'forge' : 'deliver';
      const xp = eff.xp ?? 45;
      const caps = eff.caps ?? 12;
      this.room.giveXp(xp, `Доставлено письмо: ${def.to}`);
      if (caps > 0) this.room.reward({ caps }, `Почта Пустоши (${def.to})`);

      if (entry.steamBotched) {
        this.room.mission?.say(def.to, 'Погодите… конверт сырой и переклеенный! Вы что, вскрывали мою почту?! Непрофессионально!');
      } else {
        this.room.mission?.say(def.to, `Письмо от ${def.from}? Спасибо, почтальоны! Почитаю — и приму решение.`);
      }

      const jId = `mj_${def.id}_${this.room.worldDay}`;
      this.state.journal.push({
        id: jId,
        letterId: def.id,
        title: `${def.from} → ${def.to}`,
        action,
        day: this.room.worldDay,
        text: `${eff.journalText} (эффект через ${eff.delayDays} игр. дн.)`,
        resolved: false,
      });

      // Отложенный эффект в очереди мира через 1–3 игровых дня!
      this.leg.scheduleIn(`mail_eff_${def.id}`, Math.max(1, Math.min(3, eff.delayDays)), 0, {
        kind: 'mail_consequence',
        setFlags: eff.setFlags,
        say: eff.say,
        payload: { journalId: jId, letterId: def.id },
      });

      // Три письма доставлены — задание L04 закрыто (quests.ts)
      if (this.state.completedLiving.length + this.state.completedPrewar.length >= 3 && !this.leg.get('perk_postman')) {
        this.leg.set('perk_postman', true);
        this.room.mission?.say('Нюра «Марка»', 'Три письма, и все на месте. Вы настоящие почтальоны! Сумку оставьте себе: в долине ещё полно тех, кто ждёт вестей.');
      }
    } else {
      const pw = getPrewarLetter(entry.prewarNum ?? 1);
      if (!pw) return true;
      const dist = Math.hypot(pw.x - p.s.x, pw.z - p.s.z);
      if (dist > 14) {
        this.room.fx.push({ k: 'deny', id: 'mail', text: `Доставьте в ящик по адресу: ${pw.modernPlace} (~${Math.round(dist)} м)` });
        return true;
      }

      this.state.bag.splice(idx, 1);
      if (!this.state.completedPrewar.includes(pw.num)) this.state.completedPrewar.push(pw.num);
      this.room.giveXp(25, `Довоенное письмо №${pw.num}`);
      if (!this.leg.get('l04_newspaper')) {
        this.leg.set('l04_newspaper', true);
        this.room.give(p, { newspaper_2077: 1 }, 'Почтовый ящик 2077');
        this.room.mission?.say(p.name, 'В ящике под письмами лежит газета «Медногорский вестник» за 24 октября 2077-го. Возьму: это последний день старого мира.');
      }
      this.room.reward({ caps: 8 }, 'Нюра «Марка»');

      if (pw.hasReply && pw.replyText) {
        this.room.mission?.say('Почтовый ящик 2077', `${pw.replyText}`);
        this.state.journal.push({
          id: `mj_pw_${pw.num}`,
          letterId: pw.id,
          title: `Довоенное №${pw.num} (с ответом!)`,
          action: 'deliver',
          day: this.room.worldDay,
          text: pw.replyText,
          resolved: true,
        });
      } else {
        this.room.mission?.say('Почта 2077', `Письмо «${pw.oldAddress}» положено в ящик (${pw.modernPlace}). Доставлено: ${this.state.completedPrewar.length}/${PREWAR_TOTAL}.`);
      }

      // Вехи: 50 → опыт, 200 → «Почтовая марка Медногорска»
      if (this.state.completedPrewar.length >= PREWAR_VAN_MILESTONE && !this.state.vanUnlocked) {
        this.state.vanUnlocked = true;
        this.leg.set('mail_van_unlocked', true);
        this.room.giveXp(300, '50 довоенных писем доставлено');
        this.room.mission?.say('Нюра «Марка»', 'Пятьдесят писем дошли до адресатов! Двести лет лежали, а вы разнесли. Вписала вас в почтовую книгу первой строкой.');
      }
      if (this.state.completedPrewar.length >= PREWAR_TOTAL && !this.state.stampUnlocked) {
        this.state.stampUnlocked = true;
        this.leg.set('mednogorsk_stamp', true);
        this.room.reward({ mednogorsk_stamp: 1 }, 'Нюра «Марка»');
        this.room.giveXp(1000, 'Все 200 довоенных писем доставлены!');
        this.room.mission?.say('Нюра «Марка»', 'Все двести писем 2077 года наконец дома… Держите «Почтовую марку Медногорска». Почта снова жива!');
      }
    }

    this.broadcast();
    this.room.saveAll();
    return true;
  }

  private burnLetter(p: Player, id: string): boolean {
    const idx = this.state.bag.findIndex(b => b.id === id);
    if (idx < 0) return true;
    const entry = this.state.bag[idx];
    this.state.bag.splice(idx, 1);
    if (!this.state.burned.includes(entry.id)) this.state.burned.push(entry.id);

    if (entry.kind === 'living') {
      const def = livingLetterById(entry.id);
      if (def) {
        const eff = def.effects.burned;
        const jId = `mj_burn_${def.id}_${this.room.worldDay}`;
        this.state.journal.push({
          id: jId,
          letterId: def.id,
          title: `[СОЖЖЕНО] ${def.from} → ${def.to}`,
          action: 'burn',
          day: this.room.worldDay,
          text: `${eff.journalText} (эффект через ${eff.delayDays} игр. дн.)`,
          resolved: false,
        });
        this.leg.scheduleIn(`mail_burn_${def.id}`, Math.max(1, Math.min(3, eff.delayDays)), 0, {
          kind: 'mail_consequence',
          setFlags: eff.setFlags,
          say: eff.say,
          payload: { journalId: jId, letterId: def.id },
        });
        this.room.mission?.say(p.name, `Письмо (${def.from} → ${def.to}) превратилось в пепел.`);
      }
    } else {
      this.room.mission?.say(p.name, 'Старый довоенный конверт сгорел за секунду.');
    }

    this.broadcast();
    this.room.saveAll();
    return true;
  }

  update(_dt: number) {
    // Отложенные последствия обрабатываются автоматически в Legends.step() по часам долины
  }

  save(): MailState {
    return {
      ...this.state,
      bag: this.state.bag.map(b => ({ ...b })),
      completedLiving: [...this.state.completedLiving],
      completedPrewar: [...this.state.completedPrewar],
      burned: [...this.state.burned],
      journal: this.state.journal.map(j => ({ ...j })),
      handwritingSamples: [...this.state.handwritingSamples],
    };
  }

  restore(raw?: MailState) {
    this.openFor.clear();
    this.state = sanitizeMailState(raw);
  }
}

// ============================================================================
// 3. ArkController — Механика 10 («Рост и видимые изменения») + L06 «Семенной Ковчег»
// ============================================================================

export class ArkController {
  state: ArkState = createEmptyArkState();
  openFor = new Set<string>();
  private bugAcc = 0;

  constructor(private room: WorldRoom, private _leg?: Legends) {
    this.leg.onEffect('ark_bloom', () => {
      // Пересылаем свежие стадии роста всем клиентам, когда подрастает новая фаза
      this.broadcast();
    });
  }

  private get leg(): Legends {
    return this._leg ?? this.room.legends;
  }

  /** Вычислить текущие стадии всех посаженных клумб по игровому времени */
  plotsView() {
    const day = this.room.worldDay;
    const min = this.room.worldTime;
    return this.state.plots.map(pl => {
      const stage = growthStageAt(pl, day, min);
      const daysElapsed = Math.round(elapsedGameDays(pl.plantedDay, pl.plantedMin, day, min) * 10) / 10;
      return {
        ...pl,
        stage,
        daysElapsed,
        label: stageLabel(stage, pl.species),
      };
    });
  }

  view(playerId?: string): MsgArk {
    const { plots: _ignored, ...rest } = this.state;
    return {
      open: playerId ? this.openFor.has(playerId) : this.openFor.size > 0,
      state: { ...rest },
      plots: this.plotsView(),
      arkAlive: !!this.leg.get('ark_alive'),
      sun2Ready: this.leg.get('izdelie_bomb') === 'sun',
      worldDay: this.room.worldDay,
      worldTime: this.room.worldTime,
    };
  }

  broadcast() {
    for (const pl of this.room.players.values()) {
      pl.client?.send('ark', this.view(pl.id));
    }
  }

  send(sendFn: (type: string, data: unknown) => void, playerId?: string) {
    sendFn('ark', this.view(playerId));
  }

  on(p: Player, msg: any): boolean {
    if (!msg || typeof msg !== 'object' || typeof msg.do !== 'string' || !msg.do.startsWith('ark_')) return false;

    switch (msg.do) {
      case 'ark_open': {
        this.openFor.add(p.id);
        this.broadcast();
        return true;
      }

      case 'ark_close': {
        this.openFor.delete(p.id);
        p.client?.send('ark', this.view(p.id));
        return true;
      }

      case 'ark_well_coin': {
        if ((p.inv.caps ?? 0) < 1) {
          this.room.fx.push({ k: 'deny', id: 'ark', text: 'Нет крышки, чтобы бросить в колодец!' });
          return true;
        }
        this.room.take(p, 'caps', 1);
        this.state.wellCaps++;
        if (this.state.wellCaps >= L06_ARK.wellCapsNeeded && !this.state.discovered) {
          this.state.discovered = true;
          this.leg.set('ark_discovered', true);
          this.room.mission?.say('Голос из колодца', 'Хватит кидать мусор! Кто там наверху? Вход в Ковчег — люк за южным домом, у подсолнухов. Не рейдеры — спускайтесь.');
        } else if (!this.state.discovered) {
          this.room.mission?.say('Колодец Сухого Ключа', `Крышка звякнула о металл в глубине (${this.state.wellCaps}/${L06_ARK.wellCapsNeeded}). Снизу тянет странным холодом…`);
        }
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'ark_descend': {
        this.state.discovered = true;
        this.state.entered = true;
        if (!this.state.zoyaCalm) {
          this.room.mission?.say('Бабка Зоя', 'Стой! Ни шагу к холодильникам! [выстрел из сигнальной ракетницы поверх голов] Кто такие?! Не трогайте ящик 114!');
        }
        this.openFor.add(p.id);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'ark_calm_zoya': {
        if (this.state.zoyaCalm) return true;
        const speech = skillValue(p.profile, 'Красноречие');
        const hasVoice = this.leg.tapes.found.length > 0;
        if (speech < L06_ARK.calmSpeechReq && !hasVoice) {
          this.room.fx.push({ k: 'deny', id: 'ark', text: `Нужно Красноречие ${L06_ARK.calmSpeechReq} (у вас ${speech}) или любая найденная плёнка «Голосов Медногорска»` });
          return true;
        }
        this.state.zoyaCalm = true;
        this.leg.set('ark_zoya_met', true);
        this.room.giveXp(80, 'Знакомство с Бабкой Зоей');
        this.room.mission?.say('Бабка Зоя', hasVoice
          ? 'Голос из Медногорска… живой голос! Проходите, милые. Холодильники умирают — помогите удержать ток, пока я чиню компрессор!'
          : 'Ладно… не похожи вы на мародёров. Помогите с щитком холодильных залов — 220 лет их держала, а теперь сил нет.');
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'ark_start_power': {
        if (!this.state.zoyaCalm) {
          this.room.fx.push({ k: 'deny', id: 'ark', text: 'Сначала успокойте Бабку Зою!' });
          return true;
        }
        if (this.state.powerStabilized) {
          this.room.fx.push({ k: 'deny', id: 'ark', text: 'Холодильники «Ковчега» уже стабилизированы!' });
          return true;
        }
        this.state.bugsThreat = 20;
        // Закрываем HUD Ковчега, чтобы не перекрывал общую мини-игру PowerController
        this.openFor.delete(p.id);
        this.broadcast();
        this.leg.power.start(
          ARK_POWER_PUZZLE,
          () => this.onPowerStabilized(),
          () => {
            this.room.mission?.say('Бабка Зоя', 'Компрессор захлебнулся, температура поползла вверх! Попробуйте развести рубильники ещё раз!');
            this.broadcast();
          },
        );
        return true;
      }

      case 'ark_bug_shoo': {
        if (this.state.bugsThreat <= 0) return true;
        this.state.bugsThreat = Math.max(0, this.state.bugsThreat - 35);
        this.room.mission?.say(p.name, this.state.bugsThreat <= 0
          ? 'Жуки-мусорщики отогнаны от кабелей Ковчега!'
          : 'Отогнал часть жуков от шины питания!');
        this.broadcast();
        return true;
      }

      case 'ark_fuel': {
        const method = msg.method === 'sun2_cable' ? 'sun2_cable' : 'batteries';
        if (this.state.permanentPower !== 'none') return true;
        if (method === 'sun2_cable') {
          if (this.leg.get('izdelie_bomb') !== 'sun') {
            this.room.fx.push({ k: 'deny', id: 'ark', text: 'Сначала нужно зажечь «Солнце-2» в Изделии (L01-В)!' });
            return true;
          }
          const rep = skillValue(p.profile, 'Ремонт');
          if (rep < L06_ARK.sunCableRepairReq) {
            this.room.fx.push({ k: 'deny', id: 'ark', text: `Нужен Ремонт ${L06_ARK.sunCableRepairReq} (сейчас ${rep})` });
            return true;
          }
          this.state.permanentPower = 'sun2_cable';
          this.leg.set('ark_power_permanent', 'sun2_cable');
          this.room.giveXp(200, 'Кабель от «Солнца-2» к Ковчегу');
          this.room.mission?.say('Бабка Зоя', 'Свет от самого «Солнца-2»! Компрессор поёт, как в 2063 году! Спасибо вам, родные!');
        } else {
          // Проверяем наличие 3 электронных батарей/элементов (elec >= 3 или servo >= 3)
          if ((p.inv.elec ?? 0) < L06_ARK.batteriesNeeded) {
            this.room.fx.push({ k: 'deny', id: 'ark', text: `Нужно ${L06_ARK.batteriesNeeded} ед. электроники/батарей (в инвентаре: ${p.inv.elec ?? 0})` });
            return true;
          }
          this.room.take(p, 'elec', L06_ARK.batteriesNeeded);
          this.state.permanentPower = 'batteries';
          this.leg.set('ark_power_permanent', 'batteries');
          this.room.giveXp(150, 'Довоенные батареи для Ковчега');
          this.room.mission?.say('Бабка Зоя', 'Три батареи встали как родные — холода хватит ещё на сто урожаев!');
        }
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'ark_choice': {
        const choice = msg.choice as ArkChoice;
        if (choice === 'tell_agafya' && !this.state.agafyaTold) {
          this.state.agafyaTold = true;
          this.leg.set('ark_agafya_kin', true);
          this.room.giveXp(150, 'Воссоединение семьи Агафьи и Зои');
          this.room.mission?.say('Староста Агафья', 'Прабабка Зоя?! Живая, под самой нашей деревней?! Несу ей пирог, а Сухой Ключ берёт Ковчег под охрану!');
        } else if (choice === 'sell_syndicate' && this.state.choice === 'none') {
          this.state.choice = 'sell_syndicate';
          this.leg.setMany({ ark_choice: 'sell_syndicate', ark_alive: false });
          this.room.reward({ caps: L06_ARK.sellSyndicateCaps }, 'Синдикат «Сияние» (семена табака и хмеля)');
          this.room.mission?.say('Бабка Зоя', 'Вы продали семена дельцам… Двести двадцать лет я берегла их не для этого…');
        } else if (choice === 'give_order' && this.state.choice === 'none') {
          this.state.choice = 'give_order';
          this.leg.setMany({ ark_choice: 'give_order', ark_alive: false });
          this.room.giveXp(400, 'Ковчег передан Ордену');
          this.room.mission?.say('Бабка Зоя', 'Орден опечатал двери «для сохранности»… Что ж. Уйду в Гнилые Заводи.');
        }
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'ark_plant': {
        const spotId = typeof msg.spotId === 'string' ? msg.spotId : '';
        const species: PlantSpecies = (typeof msg.species === 'string' && msg.species in PLANT_SPECIES)
          ? (msg.species as PlantSpecies)
          : 'sunflower_ksusha';
        return this.plantSeed(p, spotId, species);
      }

      case 'ark_water': {
        const plotId = typeof msg.plotId === 'string' ? msg.plotId : '';
        const plot = this.state.plots.find(x => x.id === plotId);
        if (!plot || plot.watered) return true;
        plot.watered = true;
        this.room.giveXp(15, `Полив: ${PLANT_SPECIES[plot.species].name}`);
        this.room.mission?.say(p.name, `Полил клумбу (${PLANT_SPECIES[plot.species].name}) — ростки пойдут быстрее!`);
        this.broadcast();
        this.room.saveAll();
        return true;
      }

      case 'ark_trample': {
        const plotId = typeof msg.plotId === 'string' ? msg.plotId : '';
        const plot = this.state.plots.find(x => x.id === plotId);
        if (!plot) return true;
        plot.trampled = true;
        this.broadcast();
        this.room.saveAll();
        return true;
      }
    }
    return false;
  }

  private onPowerStabilized() {
    this.state.powerStabilized = true;
    this.state.bugsThreat = 0;
    this.leg.set('ark_power_saved', true);
    this.room.giveXp(250, 'Холодильники «Ковчега» спасены');
    for (const pl of this.room.players.values()) if (!(pl.inv.ark_calendar ?? 0)) { this.room.give(pl, { ark_calendar: 1 }, 'Бабка Зоя'); break; }
    // Автоматически выдаём плёнку «Аллея Первоклассников» (Ксюша Ремез), если ещё не найдена
    if (!this.leg.tapes.found.includes(L06_ARK.ksushaTapeId)) {
      this.leg.tapes.found.push(L06_ARK.ksushaTapeId);
      this.leg.sync();
    }
    this.room.mission?.say('Бабка Зоя', 'Держит! Минус восемнадцать в каждом зале! Возьмите ящик №114 — подсолнухи девочки Ксюши Ремез. Посадите их наверху, на солнце… я так давно его не видела.');
    this.broadcast();
    this.room.saveAll();
  }

  /** Посадить семена на клумбе (механика 10: записываем plantedDay / plantedMin) */
  plantSeed(p: Player, spotId: string, species: PlantSpecies): boolean {
    if (!this.state.powerStabilized) {
      this.room.fx.push({ k: 'deny', id: 'ark', text: 'Сначала спасите холодильники «Ковчега», чтобы получить живые семена у Бабки Зои!' });
      return true;
    }
    if (this.state.choice === 'sell_syndicate' || this.state.choice === 'give_order') {
      this.room.fx.push({ k: 'deny', id: 'ark', text: 'Семенной фонд Ковчега больше недоступен.' });
      return true;
    }
    const spot = GARDEN_SPOTS.find(s => s.id === spotId);
    if (!spot) return false;

    const existing = this.state.plots.find(x => x.spotId === spotId);
    if (existing && !existing.trampled) {
      this.room.fx.push({ k: 'deny', id: 'ark', text: `На грядке «${spot.name}» уже растёт ${PLANT_SPECIES[existing.species].name}` });
      return true;
    }
    if (!existing && this.state.plots.length >= MAX_GROWTH_PLOTS) {
      this.room.fx.push({ k: 'deny', id: 'ark', text: `Достигнут предел клумб долины (${MAX_GROWTH_PLOTS})` });
      return true;
    }

    const plot: GrowthPlot = {
      id: existing ? existing.id : `plot_${spot.id}`,
      spotId: spot.id,
      species,
      x: spot.x,
      z: spot.z,
      place: spot.place,
      plantedDay: this.room.worldDay,
      plantedMin: this.room.worldTime,
      plantedBy: p.name,
      watered: false,
      trampled: false,
    };
    if (existing) {
      const i = this.state.plots.indexOf(existing);
      this.state.plots[i] = plot;
    } else {
      this.state.plots.push(plot);
    }

    this.room.giveXp(35, `Посадка: ${PLANT_SPECIES[species].name}`);
    this.room.mission?.say(p.name, `Посадил «${PLANT_SPECIES[species].name}» (${spot.name}). Табличка: «${p.name}».`);

    // Первая посадка подсолнухов Ксюши пробуждает Ковчег — Бабка Зоя выходит наружу впервые за 220 лет!
    if (species === 'sunflower_ksusha' && !this.leg.get('ark_alive')) {
      this.state.choice = 'keep_alive';
      this.leg.setMany({ ark_alive: true, ark_choice: 'keep_alive' });
      this.room.giveXp(L06_ARK.xp, 'Подсолнухи Ксюши посажены на солнце');
      this.room.mission?.say('Бабка Зоя', '…Солнце. Оно всё ещё тёплое… [Бабка Зоя впервые за 220 лет вышла из Ковчега и села у грядки Ксюши]');

      // Планируем уведомления по стадиям роста (+2 дня ростки, +5 дней стебли, +10 дней цветение)
      this.leg.scheduleIn('ark_stage_1', 2, 0, {
        kind: 'ark_bloom',
        say: { who: 'Сухой Ключ', text: 'На грядках «Ковчега» пробились первые зелёные ростки!' },
      });
      this.leg.scheduleIn('ark_stage_2', 5, 0, {
        kind: 'ark_bloom',
        say: { who: 'Бабка Зоя', text: 'Поглядите — стебли вытянулись по колено! Скоро зацветут, как до войны.' },
      });
      this.leg.scheduleIn('ark_stage_3', 10, 0, {
        kind: 'ark_bloom',
        setFlags: { ark_full_bloom: true },
        say: { who: 'DJ Кривой Лёня', text: 'Вот это новость, пустошь! В Сухом Ключе и Изделии расцвели живые подсолнухи и огурцы — над грядками гудят пчёлы!' },
      });
    }

    this.broadcast();
    this.room.saveAll();
    return true;
  }

  update(dt: number) {
    // Пока идёт мини-игра питания Ковчега, жуки-мусорщики пытаются грызть кабели
    if (this.leg.power.active?.puzzle.id === ARK_POWER_PUZZLE.id) {
      if ((this.bugAcc += dt) >= 12) {
        this.bugAcc = 0;
        this.state.bugsThreat = Math.min(100, this.state.bugsThreat + 15);
        this.room.mission?.say('Бабка Зоя', 'Жуки-мусорщики грызут силовой кабель! Отгоните их, пока не перегрызли шину!');
      }
    }
  }

  save(): ArkState {
    return {
      ...this.state,
      plots: this.state.plots.map(p => ({ ...p })),
    };
  }

  restore(raw?: ArkState) {
    this.openFor.clear();
    this.state = sanitizeArkState(raw);
  }
}

// ============================================================================
// Удобная обёртка для быстрого подключения всех трёх контроллеров в Legends.ts
// ============================================================================

export interface QuestsP46Save {
  court?: CourtSave;
  mail?: MailState;
  ark?: ArkState;
}

export class QuestsP46Server {
  court: CourtController;
  mail: MailController;
  ark: ArkController;

  constructor(room: WorldRoom, leg?: Legends) {
    this.court = new CourtController(room, leg);
    this.mail = new MailController(room, leg);
    this.ark = new ArkController(room, leg);
  }

  on(p: Player, msg: any): boolean {
    return this.court.on(p, msg) || this.mail.on(p, msg) || this.ark.on(p, msg);
  }

  update(dt: number) {
    this.court.update(dt);
    this.mail.update(dt);
    this.ark.update(dt);
  }

  send(sendFn: (type: string, data: unknown) => void, playerId?: string) {
    this.court.send(sendFn, playerId);
    this.mail.send(sendFn, playerId);
    this.ark.send(sendFn, playerId);
  }

  save(): QuestsP46Save {
    return {
      court: this.court.save(),
      mail: this.mail.save(),
      ark: this.ark.save(),
    };
  }

  restore(raw?: QuestsP46Save) {
    this.court.restore(raw?.court);
    this.mail.restore(raw?.mail);
    this.ark.restore(raw?.ark);
  }
}
