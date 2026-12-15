// Серверный модуль механики 5: «Разводка питания» (переиспользуемый: L01-В «Солнце-2», L06 «Семенной Ковчег», убежища).
import {
  createPowerState, powerUsed, togglePowerNode,
  type MsgPower, type PowerPuzzle, type PowerState,
} from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';

export class PowerController {
  active: { puzzle: PowerPuzzle; state: PowerState; onWin: () => void; onFail: () => void } | null = null;
  private syncAcc = 0;

  constructor(private room: WorldRoom) {}

  start(puzzle: PowerPuzzle, onWin: () => void, onFail: () => void = () => {}): boolean {
    if (this.active) return false;
    this.active = { puzzle, state: createPowerState(puzzle), onWin, onFail };
    this.syncAcc = 0;
    this.broadcast();
    return true;
  }

  view(): MsgPower {
    const a = this.active;
    if (!a) return { open: false, id: '', title: '', unit: 'МВт', budget: 0, used: 0, timeLeft: 0, nodes: [], orderDone: [] };
    return {
      open: true,
      id: a.puzzle.id,
      title: a.puzzle.title,
      unit: a.puzzle.unit,
      budget: a.puzzle.budget,
      used: powerUsed(a.puzzle, a.state.on),
      timeLeft: Math.max(0, Math.ceil(a.state.timeLeft)),
      nodes: a.puzzle.nodes.map(n => ({ ...n, on: !!a.state.on[n.id] })),
      orderDone: [...a.state.activatedOrder],
      ...(a.state.error ? { error: a.state.error } : {}),
    };
  }

  broadcast() { this.room.broadcast('power', this.view()); }

  close() {
    if (!this.active) return;
    this.active = null;
    this.broadcast();
  }

  toggle(_p: Player, nodeId: string): boolean {
    const a = this.active;
    if (!a) return false;
    const res = togglePowerNode(a.puzzle, a.state, nodeId);
    if (res.solved) {
      const win = a.onWin;
      this.close();
      win();
      return true;
    }
    this.broadcast();
    return res.ok;
  }

  update(dt: number) {
    const a = this.active;
    if (!a) return;
    a.state.timeLeft -= dt;
    if (a.state.timeLeft <= 0) {
      const fail = a.onFail;
      this.close();
      fail();
      return;
    }
    if ((this.syncAcc += dt) >= 1) {
      this.syncAcc = 0;
      this.broadcast();
    }
  }
}
