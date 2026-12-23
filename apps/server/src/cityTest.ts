// Общие помощники тестов города «Прогресс»: комната без сети, дойти, нажать, поговорить (только для *.test.ts)
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, INTERACT, S, SERVER_HZ, optionOpen, sideQuests } from '@db/shared';

export function room(n = 1) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, fx: any[] = []; r.broadcast = (t: string, q: any) => { if (t === 'fx') fx.push(...q.fx); }; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate(); r.saveAll = () => {};
  for (const id of ['A', 'B'].slice(0, n)) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  r.worldTime = 12 * 60; const o = { r, m: r.mission, a: r.players.get('A'), b: r.players.get('B'), fx, leg: r.legends, z: r.legends.zavtra, pl: r.mission.plateau };
  run(o, 0.2); return o;
}
export type O = ReturnType<typeof room>;
export const run = (o: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
export const until = (o: any, sec: number, ok: () => boolean) => { for (let i = 0; i < sec * SERVER_HZ && !ok(); i++) o.r.update(); return ok(); };
export const at = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; p.ride = null; };
export const go = (p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); at(p, it.x, it.z); return it; };
export const use = (o: O, id: string, sec = 0.3, p = o.a) => { const it = go(p, id); o.m.startUse(p, id); run(o, (it.hold || 0) + sec); };
export const talk = (o: O, npc: string, picks: string[], p = o.a) => {
  const it = INTERACT.find(i => i.id === `talk_${npc}`) ?? INTERACT.find(i => i.npc === npc)!; assert.ok(it, npc); at(p, it.x, it.z); o.m.startUse(p, it.id);
  const d = () => o.m.talks.get(p.id); assert.ok(d(), `не говорит ${npc}: ${o.fx.at(-1)?.text}`);
  for (const t of picks) { const l = DIALOGS[npc][d().node].options!, i = l.findIndex(q => q.text.includes(t) && optionOpen(q, o.m.knows)); assert.ok(i >= 0, `${npc}.${d().node}: ${t}`); o.m.choose(p, i); }
  o.m.cur = p.id; if (DIALOGS[npc][d().node].end) o.m.endDialog(); else o.m.dropDialog(); run(o, 0.1);
};
/** Есть ли сейчас такая строка в начале разговора */
export const offers = (o: O, npc: string, t: string) => DIALOGS[npc].start.options!.some(q => q.text.includes(t) && optionOpen(q, o.m.knows));
export const quest = (o: O, id: string) => sideQuests({ flags: o.m.flags, legends: o.leg.flags }).find(q => q.id === id);
export const said = (o: O, t: string) => o.fx.some(f => (f.k === 'say' || f.k === 'deny') && f.text.includes(t));
export { INTERACT };
