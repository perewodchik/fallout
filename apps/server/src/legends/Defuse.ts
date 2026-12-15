// Серверный модуль механики 1: «Обезвреживание вдвоём» (переиспользуемый: L01, мины, сейфы с ловушкой).
// Гарантирует раздельную видимость: техник (А) получает только провода, чтец (Б) — только текст схемы;
// соло видит оба экрана с таймером ×0,5.
import {
  DEFUSE_DUO_TIME, DEFUSE_ERR_PENALTY, DEFUSE_MAX_ERRORS, DEFUSE_SOLO_TIME,
  evalDefuseWire, makeDefusePuzzle,
  type DefuseMode, type DefusePuzzle, type MsgDefuse,
} from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';

export interface DefuseSession {
  id: string;
  puzzle: DefusePuzzle;
  techId: string;
  readerId: string | null; // null = solo
  stage: number;
  timeLeft: number;
  errors: number;
  note?: string;
  onWin: () => void;
  onFail: (reason: 'errors' | 'timeout' | 'abort') => void;
}

export class DefuseController {
  active: DefuseSession | null = null;
  private syncAcc = 0;

  constructor(private room: WorldRoom) {}

  start(opts: {
    id: string;
    mode: DefuseMode;
    tech: Player;
    seed?: number;
    onWin: () => void;
    onFail: (reason: 'errors' | 'timeout' | 'abort') => void;
  }): boolean {
    if (this.active) return false;
    // Ищем напарника-чтеца (другой живой игрок в комнате)
    const others = [...this.room.players.values()].filter(o => o.id !== opts.tech.id);
    const reader = others[0] ?? null;
    const seed = opts.seed ?? ((Date.now() ^ (opts.tech.id.length * 7919)) >>> 0);
    const puzzle = makeDefusePuzzle(seed, opts.mode);
    const timeLeft = reader ? DEFUSE_DUO_TIME : DEFUSE_SOLO_TIME;

    this.active = {
      id: opts.id,
      puzzle,
      techId: opts.tech.id,
      readerId: reader ? reader.id : null,
      stage: 0,
      timeLeft,
      errors: 0,
      onWin: opts.onWin,
      onFail: opts.onFail,
    };
    this.syncAcc = 0;
    this.broadcast();
    return true;
  }

  /** Сформировать персональное сообщение для конкретного клиента (раздельная видимость!) */
  viewFor(playerId: string): MsgDefuse {
    const s = this.active;
    if (!s) {
      return { open: false, id: '', mode: 'defuse', role: 'spectator', techName: '', stage: 0, total: 4, timeLeft: 0, errors: 0, maxErrors: DEFUSE_MAX_ERRORS };
    }
    const st = s.puzzle.stages[Math.min(s.stage, s.puzzle.stages.length - 1)];
    const techName = this.room.players.get(s.techId)?.name ?? 'Техник';
    const readerName = s.readerId ? (this.room.players.get(s.readerId)?.name ?? 'Чтец') : undefined;
    const isSolo = !s.readerId && playerId === s.techId;
    const role: MsgDefuse['role'] = isSolo ? 'solo' : playerId === s.techId ? 'tech' : playerId === s.readerId ? 'reader' : 'spectator';

    return {
      open: true,
      id: s.id,
      mode: s.puzzle.mode,
      role,
      techName,
      readerName,
      stage: s.stage,
      total: s.puzzle.stages.length,
      timeLeft: Math.max(0, Math.ceil(s.timeLeft)),
      errors: s.errors,
      maxErrors: DEFUSE_MAX_ERRORS,
      // Строго раздельная видимость!
      ...(role === 'tech' || role === 'solo' ? { wires: st.wires } : {}),
      ...(role === 'reader' || role === 'solo' ? { manual: st.manual } : {}),
      ...(s.note ? { note: s.note } : {}),
    };
  }

  broadcast() {
    for (const p of this.room.players.values()) p.client?.send('defuse', this.viewFor(p.id));
  }

  close() {
    if (!this.active) return;
    this.active = null;
    this.broadcast();
  }

  /** Игрок-техник режет / подключает провод */
  cut(p: Player, wireId: number): 'ok' | 'stage' | 'win' | 'err' | 'fail' | 'ignore' {
    const s = this.active;
    if (!s || p.id !== s.techId) return 'ignore';
    const good = evalDefuseWire(s.puzzle, s.stage, wireId);
    if (good) {
      s.stage++;
      s.note = s.stage >= s.puzzle.stages.length
        ? (s.puzzle.mode === 'defuse' ? 'Контур обесточен! Устройство заглушено.' : 'Детонатор замкнут!')
        : `Этап ${s.stage} пройден! Переход к этапу ${s.stage + 1}.`;
      if (s.stage >= s.puzzle.stages.length) {
        const win = s.onWin;
        this.close();
        win();
        return 'win';
      }
      // Новый этап получает свежий таймер (90 с дуэт / 45 с соло)
      s.timeLeft = s.readerId ? DEFUSE_DUO_TIME : DEFUSE_SOLO_TIME;
      this.broadcast();
      return 'stage';
    }

    s.errors++;
    s.timeLeft = Math.max(0, s.timeLeft - DEFUSE_ERR_PENALTY);
    s.note = `Ошибка! Бомба ворочается — колокольчики звенят! (−${DEFUSE_ERR_PENALTY} с, ошибок ${s.errors}/${DEFUSE_MAX_ERRORS})`;
    this.room.mission?.say('Изделие № 7', 'Глухой металлический скрежет… Жестянки на проволоке разом зазвенели!');
    if (s.errors >= DEFUSE_MAX_ERRORS || s.timeLeft <= 0) {
      const fail = s.onFail;
      this.close();
      fail(s.errors >= DEFUSE_MAX_ERRORS ? 'errors' : 'timeout');
      return 'fail';
    }
    this.broadcast();
    return 'err';
  }

  abort(p: Player) {
    const s = this.active;
    if (!s || (p.id !== s.techId && p.id !== s.readerId)) return;
    const fail = s.onFail;
    this.close();
    fail('abort');
  }

  update(dt: number) {
    const s = this.active;
    if (!s) return;
    s.timeLeft -= dt;
    if (s.timeLeft <= 0) {
      const fail = s.onFail;
      this.close();
      fail('timeout');
      return;
    }
    if ((this.syncAcc += dt) >= 1) {
      this.syncAcc = 0;
      this.broadcast();
    }
  }
}
