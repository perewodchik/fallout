// Комната для сюжетных тестов M13 и M14: Брод открыт, всё нужное для Убежища 12 сделано
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, S } from '@db/shared';

export function room(names = ['A']) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, said: string[] = [], denied: string[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') for (const f of m.fx) { if (f.k === 'say') said.push(`${f.who}: ${f.text}`); if (f.k === 'deny') denied.push(f.text); } };
  r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const ps = names.map(id => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); });
  Object.assign(r.mission.flags, { volna_reply: true, m11_call: true, m11_regulator: true, m11_bye: true, m07_done: true, m09_done: true, m10_done: true, m12_done: true, m08_code_ready: true, volnaSeen: true, volna_tape: true }); r.worldTime = 12 * 60;
  return { r, ps, p: ps[0], f: r.mission.flags as Record<string, boolean>, w: r.legends.flags as Record<string, any>, said, denied };
}
