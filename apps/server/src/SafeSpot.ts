// Где приходит в себя выбывший на поверхности: рядом с напарником, если тот не в бою, иначе — у ближайшего поселения, где отряд уже был.
// Раньше все вставали у моста Ржавого Брода, хоть бы и погибли на другом краю долины (docs/polish/audit/механики.md, 1.6).
import { ES, PLACES, PLATEAU, PLATEAU_X0, PS, S, SAFE_SPOTS, beenFlag, floorAt, inPlateau, levelAt, pw, wantedFlag } from '@db/shared';
import type { WorldRoom, Player } from './WorldRoom.ts';

type Spot = [number, number, number];
/** Ближе этого к напарнику дерутся — рядом с ним не вставать, м */
const FIGHT = 45;
const spread = (slot: number): [number, number] => [(slot % 2) * 1.6 - 0.8, slot > 1 ? 1.4 : 0];

/** Раз в секунду: где отряд побывал. Нужно и после перезапуска — поэтому флаг мира */
export function noteTowns(r: WorldRoom) {
  const m = r.mission; if (!m || m.stage < S.hub) return;
  for (const p of r.players.values()) if (p.state === PS.Ok && levelAt(p.s.x) === 4) for (const q of SAFE_SPOTS) {
    if (m.flags[beenFlag(q.id)]) continue; const w = PLACES.find(o => o.id === q.id); if (w && Math.hypot(p.s.x - w.x, p.s.z - w.z) < w.r) { m.flags[beenFlag(q.id)] = true; m.sync(); }
  }
}
/** null — решает обычная точка этапа: пролог, дорога до Брода, убежища и залы */
export function safeSpot(r: WorldRoom, p: Player, at: { x: number; z: number }): Spot | null {
  const m = r.mission; if (!m || m.stage < S.hub || levelAt(at.x) !== 4) return null;
  const far = (x: number, z: number) => Math.hypot(x - at.x, z - at.z), city = inPlateau(at.x);
  // напарник на ногах и не в бою, на той же стороне: к нему ближе всего возвращаться вдвоём
  const mate = [...r.players.values()].filter(q => q !== p && q.state === PS.Ok && !q.ride && !r.garage.of(q.id) && levelAt(q.s.x) === 4 && inPlateau(q.s.x) === city
    && !r.enemies.some(e => (e.state === ES.Chase || e.state === ES.Attack) && Math.hypot(e.x - q.s.x, e.z - q.s.z) < FIGHT)).sort((a, b) => far(a.s.x, a.s.z) - far(b.s.x, b.s.z))[0];
  const [ox, oz] = spread(p.slot), spots: Spot[] = [];
  if (city) {   // «Прогресс»: у Арки, с той стороны стены, где упал
    const inside = at.z < PLATEAU.wall.z1 && Math.abs(at.x - PLATEAU_X0) < PLATEAU.wall.x1, [x, z] = pw(-2 + (p.slot % 4) * 1.3, inside ? PLATEAU.wall.z1 - 14 : PLATEAU.wall.z1 + 11); spots.push([x, z, floorAt(x, z)]);
  } else {
    const [hx, hz] = m.spawnPoint(p.slot); spots.push([hx, hz, floorAt(hx, hz)]);
    for (const q of SAFE_SPOTS) if ((q.id === 'hills' || m.knows(beenFlag(q.id))) && !(q.town && m.flags[wantedFlag(q.town)])) spots.push([q.x + ox, q.z + oz, floorAt(q.x + ox, q.z + oz)]);
  }
  if (mate) spots.push([mate.s.x, mate.s.z, mate.s.y]);
  return spots.sort((a, b) => far(a[0], a[1]) - far(b[0], b[1]))[0];
}
