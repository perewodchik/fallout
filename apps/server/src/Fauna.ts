// Звери и машины пустоши (M5): поведение зверей и стаи, которые живут в долине сами по себе и возвращаются через несколько минут.
// Документ — docs/content/bestiary.md
import { ENEMIES, ES, PS, PLACE_WILD, CAMP_WILD, levelAt, wantedFlag, type Town, TALE_CLEARED } from '@db/shared';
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
  { id: 'crab_w', type: 'crab', at: [[452, -262]], respawn: 300 },
  { id: 'crab_e', type: 'crab', at: [[548, -261], [556, -263]], respawn: 300 },
  { id: 'deer', type: 'deer', at: [[562, 128], [566, 122], [558, 118]], respawn: 240 },
  { id: 'bats12', type: 'bat', at: [[424, 58], [428, 60], [431, 57]], respawn: 300 },
  // юг и восток долины: между поселениями пустошь живая
  { id: 'dogs_s', type: 'dog', at: [[470, 250], [474, 254], [467, 256]], respawn: 300 }, { id: 'dogs_e', type: 'dog', at: [[1090, 300], [1094, 296], [1087, 304], [1096, 305]], respawn: 300 }, { id: 'dogs_far', type: 'dog', at: [[720, 680], [725, 684], [717, 686]], respawn: 300 }, { id: 'dogs_se', type: 'dog', at: [[1250, 840], [1254, 846], [1246, 848]], respawn: 300 },
  { id: 'deer_s', type: 'deer', at: [[640, 260], [646, 254], [636, 252]], respawn: 300 }, { id: 'deer_far', type: 'deer', at: [[1160, 700], [1166, 706], [1156, 710]], respawn: 300 }, { id: 'deer_w', type: 'deer', at: [[440, 480], [446, 486]], respawn: 300 }, { id: 'deer_sw', type: 'deer', at: [[440, 800], [446, 806], [436, 808]], respawn: 300 }, { id: 'deer_e', type: 'deer', at: [[1200, 360], [1206, 366]], respawn: 300 },
  { id: 'bats_s', type: 'bat', at: [[690, 224], [694, 230]], respawn: 300 }, { id: 'bats_far', type: 'bat', at: [[1060, 526], [1064, 530]], respawn: 300 }, { id: 'ghoul_s', type: 'ghoul', at: [[566, 738], [560, 744], [572, 745]], respawn: 420 }, { id: 'ghoul_e', type: 'ghoul', at: [[1202, 444], [1196, 436]], respawn: 420 }, { id: 'ghoul_m', type: 'ghoul', at: [[800, 934], [806, 926], [794, 928]], respawn: 420 },
  { id: 'raid_s', type: 'raider', at: [[640, 660], [600, 650]], respawn: 600 }, { id: 'raid_s2', type: 'raider_rifle', at: [[646, 654]], respawn: 600 }, { id: 'raid_e', type: 'raider', at: [[1180, 30], [1188, 34]], respawn: 600 }, { id: 'raid_se', type: 'raider_shot', at: [[1000, 600], [1008, 596]], respawn: 600 },
  { id: 'bats16', type: 'bat', at: [[468, 56], [472, 58]], respawn: 300 },
  // заброшенный пост «Купол-Строй» у шоссе: машины всё ещё охраняют склад
  { id: 'kupol_t', type: 'turret2', at: [[961, 503]], respawn: 900 },
  { id: 'kupol', type: 'sentry', at: [[968, 507]], respawn: 600 },
  { id: 'kupol_l', type: 'loader', at: [[970, 497]], respawn: 600 },
  { id: 'kupol_d', type: 'drone', at: [[960, 513], [974, 511]], respawn: 400 },
  // места пустоши (places.ts): гарнизон Колеса, гули Тихой Гавани, машины у дирижабля, застава Хмыря, ополчение поселений
  ...PLACE_WILD,
  // лагеря рейдеров и логова гулей у дорог (salvage.ts)
  ...CAMP_WILD,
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
      if (TALE_CLEARED[g.id] && r.mission?.flags[TALE_CLEARED[g.id]]) continue;   // место обжили (spotTales.ts): банда или стая не возвращается
      const w = this.wait.get(g.id) ?? 0; if (w > 0) { this.wait.set(g.id, w - 1); continue; }
      if (g.id === 'volna' && r.mission?.flags.volna_power) continue;   // дальше толпу у вышки ведёт legends/Volna.ts
      if (g.id === 'wheel_king' && r.mission?.flags.kingDead) continue;   // Король Покрышек — один на всю игру
      if (ps.some(p => g.at.some(([x, z]) => Math.hypot(p.s.x - x, p.s.z - z) < FAR))) continue;
      // ополчение поселения — мирное, пока отряд не в розыске; стоит лицом к улице
      const calm = !!g.town && !r.mission?.flags[wantedFlag(g.town)] || !!r.mission?.towns.tales.calmGroup(g.id);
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
