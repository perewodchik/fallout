// Звери и машины пустоши (M5): поведение зверей и стаи, которые живут в долине сами по себе и возвращаются через несколько минут.
// Документ — docs/content/bestiary.md
import { ENEMIES, ES, PS, PLACE_WILD, levelAt, wantedFlag, type Town } from '@db/shared';
import type { WorldRoom, Enemy, Target } from './WorldRoom.ts';

const DT = 1 / 30;
const SPOOK = 16, SPOOK_CROUCH = 8;   // м — олень замечает идущего и крадущегося

const nearest = (e: Enemy, targets: Target[]) => {
  let best: Target | null = null, d = Infinity;
  for (const t of targets) { if (levelAt(t.s.x) !== levelAt(e.x)) continue; const dd = Math.hypot(t.s.x - e.x, t.s.z - e.z); if (dd < d) { d = dd; best = t; } }
  return { t: best, d };
};

/** Бродит у дома: новая точка в 8 м, шагом */
function wander(room: WorldRoom, e: Enemy) {
  const [hx, hz] = e.home;
  if (!e.wp || Math.hypot(e.wp[0] - e.x, e.wp[1] - e.z) < 0.6 || Math.random() < 0.002) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 8;
    e.wp = [hx + Math.cos(a) * r, hz + Math.sin(a) * r];
  }
  if (Math.random() < 0.6) { e.state = ES.Idle; return; }   // пасётся: то стоит, то делает шаг
  room.moveEnemy(e, e.wp[0], e.wp[1], e.def.speed * 0.25);
  e.yaw = Math.atan2(e.wp[0] - e.x, e.wp[1] - e.z); e.state = ES.Chase;
}

function run(room: WorldRoom, e: Enemy, from: Target | null) {
  const fx = from ? from.s.x : e.home[0], fz = from ? from.s.z : e.home[1];
  let dx = e.x - fx, dz = e.z - fz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  room.moveEnemy(e, e.x + dx * 3, e.z + dz * 3, e.def.speed);
  e.yaw = Math.atan2(dx, dz); e.state = ES.Chase; e.target = '';
}

/** Ход зверя. true — ход сделан здесь; false — зверь дерётся как обычный враг (псы, раки, кожаны) */
export function updateBeast(room: WorldRoom, e: Enemy, targets: Target[]): boolean {
  if (e.fleeT > 0) e.fleeT -= DT;
  const { t, d } = nearest(e, targets);
  if (e.def.prey) {        // олень: не нападает — замечает и уносится
    const spook = t && (d < (('crouch' in t && t.crouch) ? SPOOK_CROUCH : SPOOK));
    if (spook) e.fleeT = Math.max(e.fleeT, 3);
    if (e.fleeT > 0) run(room, e, t); else wander(room, e);
    return true;
  }
  if (e.fleeT > 0) { run(room, e, t); return true; }    // раненый пёс удирает, потом возвращается в драку
  if ((!t || d > e.def.aggro) && e.alert <= 0) { wander(room, e); return true; }
  if (e.def.fly && e.state === ES.Chase) {                // кожан: рваный полёт, в него трудно попасть
    const k = Math.sin(room.now() / 170 + e.id * 1.7) * 2.2 * DT;
    e.x += Math.cos(e.yaw) * k; e.z -= Math.sin(e.yaw) * k;
  }
  return false;
}

/** Где живут звери и машины. respawn — через сколько секунд стая возвращается, если её перебили */
export const WILD: { id: string; type: string; at: [number, number][]; respawn: number; town?: Town }[] = [
  { id: 'dogs', type: 'dog', at: [[446, -14], [449, -10], [443, -8], [451, -16]], respawn: 240 },
  { id: 'crab_w', type: 'crab', at: [[452, -62]], respawn: 300 },
  { id: 'crab_e', type: 'crab', at: [[548, -61], [556, -63]], respawn: 300 },
  { id: 'deer', type: 'deer', at: [[562, 128], [566, 122], [558, 118]], respawn: 240 },
  { id: 'bats12', type: 'bat', at: [[424, 58], [428, 60], [431, 57]], respawn: 300 },
  // юг и восток долины: между поселениями пустошь живая
  { id: 'dogs_s', type: 'dog', at: [[470, 250], [474, 254], [467, 256]], respawn: 300 }, { id: 'dogs_e', type: 'dog', at: [[860, 300], [864, 296], [857, 304], [866, 305]], respawn: 300 }, { id: 'dogs_far', type: 'dog', at: [[640, 520], [645, 524], [637, 526]], respawn: 300 },
  { id: 'deer_s', type: 'deer', at: [[640, 260], [646, 254], [636, 252]], respawn: 300 }, { id: 'deer_far', type: 'deer', at: [[930, 560], [936, 566], [926, 570]], respawn: 300 }, { id: 'deer_w', type: 'deer', at: [[440, 480], [446, 486]], respawn: 300 },
  { id: 'bats_s', type: 'bat', at: [[690, 224], [694, 230]], respawn: 300 }, { id: 'ghoul_s', type: 'ghoul', at: [[466, 630], [460, 622], [471, 619]], respawn: 420 }, { id: 'ghoul_e', type: 'ghoul', at: [[882, 384], [876, 376]], respawn: 420 },
  { id: 'raid_s', type: 'raider', at: [[596, 560], [579, 566]], respawn: 600 }, { id: 'raid_s2', type: 'raider_rifle', at: [[600, 572]], respawn: 600 },
  { id: 'bats16', type: 'bat', at: [[468, 56], [472, 58]], respawn: 300 },
  // заброшенный пост «Купол-Строй» у шоссе: машины всё ещё охраняют склад
  { id: 'kupol_t', type: 'turret2', at: [[561, -22]], respawn: 900 },
  { id: 'kupol', type: 'sentry', at: [[568, -18]], respawn: 600 },
  { id: 'kupol_l', type: 'loader', at: [[570, -28]], respawn: 600 },
  { id: 'kupol_d', type: 'drone', at: [[560, -12], [574, -14]], respawn: 400 },
  // места пустоши (places.ts): гарнизон Колеса, гули Тихой Гавани, машины у дирижабля, застава Хмыря, ополчение поселений
  ...PLACE_WILD,
];
const FAR = 45;           // м — стая появляется, только если рядом никого нет (не на глазах)

export class Wildlife {
  wait = new Map<string, number>();   // группа → сколько ещё ждать
  tick = 0;
  constructor(private room: WorldRoom) {}
  update() {
    if ((this.tick += DT) < 1) return; this.tick = 0;
    const r = this.room, ps = [...r.players.values()].filter(p => p.state !== PS.Dead && levelAt(p.s.x) === 4);
    if (!ps.length) return;
    for (const g of WILD) {
      const tag = 'wild:' + g.id;
      if (r.enemies.some(e => e.tag === tag && e.state !== ES.Dead)) continue;
      const w = this.wait.get(g.id) ?? 0; if (w > 0) { this.wait.set(g.id, w - 1); continue; }
      if (g.id === 'wheel_king' && r.mission?.flags.kingDead) continue;   // Король Покрышек — один на всю игру
      if (ps.some(p => g.at.some(([x, z]) => Math.hypot(p.s.x - x, p.s.z - z) < FAR))) continue;
      // ополчение поселения — мирное, пока отряд не в розыске; стоит лицом к улице
      const calm = !!g.town && !r.mission?.flags[wantedFlag(g.town)];
      for (const [x, z] of g.at) { const e = r.spawnAt(ENEMIES[g.type], x, z, { passive: calm }); e.tag = tag; }
    }
  }
  /** Перебили всю группу — вернётся через respawn */
  onEnemyKilled(e: Enemy) {
    if (!e.tag.startsWith('wild:')) return;
    const id = e.tag.slice(5), g = WILD.find(w => w.id === id); if (!g) return;
    if (!this.room.enemies.some(o => o !== e && o.tag === e.tag && o.state !== ES.Dead)) this.wait.set(id, g.respawn ? g.respawn * (0.9 + Math.random() * 0.2) : Infinity);
  }
}
