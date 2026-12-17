// Что из мелких предметов видно на экране игрока: бочки, ящики, столы, покрышки. Список уходит вместе с фразой, и Клод понимает
// «иди к синей бочке» без догадок — по тому же кадру, что видит игрок. Модели отмечаются сами, когда их рисует Inst (Surface.tsx).
import * as THREE from 'three';
import { WORLD, rayBox, terrainAt } from '@db/shared';

/** Модель → как её назовёт человек (цвет в имени: по нему различают «синюю» и «красную») */
const NAMES: Record<string, string> = {
  barrel_03: 'синяя бочка', Barrel_01: 'красная бочка', Barrel_02: 'ржавая бочка', wooden_military_crate: 'деревянный ящик', old_military_crate: 'зелёный военный ящик', cardboard_box_01: 'картонная коробка',
  wooden_picnic_table: 'деревянный стол', WoodenTable_03: 'деревянный стол', metal_office_desk: 'железный стол', vintage_radio_transceiver: 'рация', portable_generator: 'генератор', metal_jerrycan: 'канистра', korean_fire_extinguisher_01: 'красный огнетушитель',
  street_lamp_01: 'фонарь', sofa_02: 'диван', ArmChair_01: 'кресло', SchoolChair_01: 'стул', metal_stool_01: 'табурет', old_tyre: 'чёрная покрышка', rusted_wheel_rim_01: 'ржавый обод', metal_toolbox: 'ящик с инструментом', metal_tool_chest: 'красный шкаф с инструментом', tool_cart: 'тележка',
  industrial_storage_cart: 'тележка', hand_truck: 'тележка', medical_box: 'аптечка', drawer_cabinet: 'тумбочка', steel_frame_shelves_03: 'стеллаж', worn_metal_rack: 'стеллаж', Shelf_01: 'полка', propane_tank: 'баллон', power_box_01: 'щиток', utility_box_01: 'щиток', dead_tree_trunk_02: 'бревно',
  concrete_road_barrier: 'бетонный блок', Television_01: 'телевизор', wild_rooibos_bush: 'куст', namaqualand_boulder_05: 'камень', wheelchair_01: 'коляска', fire_hydrant: 'красный гидрант', dry_branches_medium_01: 'ветки', potted_plant_02: 'цветок в горшке', security_camera_01: 'камера',
};
type P = [number, number, number?, number?, number?];
const lists = new Map<P[], string>();
/** Отметить расставленную модель; вернёт отмену */
export function markProps(model: string, list: P[]) { const n = NAMES[model]; if (!n) return () => {}; lists.set(list, n); return () => { lists.delete(list); }; }

/** До 24 предметов в кадре, ближе к центру — раньше: [имя, x, z] */
export function seenProps(cam: THREE.PerspectiveCamera): [string, number, number][] {
  const o = cam.position, v = new THREE.Vector3(), d = new THREE.Vector3(), out: { n: string; x: number; z: number; k: number }[] = [];
  for (const [list, n] of lists) for (const [x, z, , , y = 0] of list) {
    const far = Math.hypot(x - o.x, z - o.z); if (far > 70) continue;
    v.set(x, terrainAt(x, z) + y + 0.5, z).project(cam); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1.1) continue;
    out.push({ n, x, z, k: Math.hypot(v.x, v.y) + far / 120 });
  }
  out.sort((a, b) => a.k - b.k);
  return out.slice(0, 60).filter(s => {   // за стеной не видно
    d.set(s.x, terrainAt(s.x, s.z) + 0.6, s.z).sub(o); const l = d.length(); d.normalize();
    return !WORLD.boxes.some(b => b.kind !== 'bound' && b.kind !== 'water' && Math.abs(b.x - o.x) < 80 && Math.abs(b.z - o.z) < 80 && b.h > 1.2 && rayBox(o, d, b) < l - 1.4);
  }).slice(0, 24).map(s => [s.n, Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10]);
}
