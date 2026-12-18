// Город «Прогресс» без окон (решение Р2, docs/locations/progress-v2.md): исходы разговоров с кассирами и менялой.
// Крышки за покупку уже взял разговор (DlgOption.pay); здесь выдаём жетоны или меняем их обратно на крышки.
// Люди и тексты — packages/shared/src/legends/progress.ts
import { CHIP_ITEM_ID, CHIP_RATES, PROGRESS_DWELLERS } from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

export class Progress {
  constructor(private m: Mission, private room: WorldRoom) {}

  /** Исход разговора. true — обработано */
  dialogEnd(npc: string, end: string, sp: Player | undefined): boolean {
    const c = /^zcash_(buy25|buy100|sell)_(sber|tolk)$/.exec(end); if (!c || !sp) return false;
    const who = PROGRESS_DWELLERS.find(d => d.id === npc)?.name ?? 'Касса', [, what, kind] = c;
    if (what === 'sell') {
      const n = sp.inv[CHIP_ITEM_ID] ?? 0;
      if (!n) { this.room.fx.push({ k: 'deny', id: 'zcash', text: 'Жетонов нет' }); return true; }
      this.room.take(sp, CHIP_ITEM_ID, n);
      this.room.give(sp, { caps: n * (kind === 'tolk' ? CHIP_RATES.tolkuchkaSell : CHIP_RATES.sberkassaSell) }, who);
    } else this.room.give(sp, { [CHIP_ITEM_ID]: what === 'buy25' ? 25 : 100 }, who);
    return true;
  }
}
