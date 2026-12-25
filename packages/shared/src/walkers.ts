// Жители с распорядком: точка разговора и карманы ходят вместе с человеком. Одно правило для сервера и клиента: раньше точку двигал
// только сервер, и у клиента «[E] Поговорить» висело над пустым местом, а у самого человека его не было.
import { DWELLERS } from './places.ts';
import { INTERACT } from './mission.ts';
import { IZDELIE_SCHEDULES, dwellerPosAt } from './legends/izdelie.ts';
import { V12_SCHEDULES } from './vaults/v12.ts';
import { V156_SCHEDULES } from './vaults/v156.ts';
import { V163_DWELLERS } from './vaults/v163.ts';
import { V174_SCHEDULES } from './vaults/v174.ts';
import { V189_SCHEDULES } from './vaults/v189.ts';

const WALKERS = [IZDELIE_SCHEDULES, V156_SCHEDULES, V189_SCHEDULES, Object.fromEntries(V163_DWELLERS.map(d => [d.id, 1])), V174_SCHEDULES, V12_SCHEDULES].flatMap(s => Object.keys(s)).flatMap(id => {
  const d = DWELLERS.find(x => x.id === id); return d ? [{ d, talk: INTERACT.find(i => i.id === `talk_${id}`), pock: INTERACT.find(i => i.id === `pocket_${id}`) }] : [];
});
/** Поставить точки туда, где жители сейчас. busy — с кем говорят: он стоит на месте */
export function moveWalkers(worldTime: number, busy: (npc: string) => boolean) {
  for (const { d, talk, pock } of WALKERS) {
    if (busy(d.id)) continue; const p = dwellerPosAt(d, worldTime);
    if (talk) { talk.x = p.x; talk.z = p.z; } if (pock) { pock.x = p.x - Math.sin(p.yaw); pock.z = p.z - Math.cos(p.yaw); }
  }
}
