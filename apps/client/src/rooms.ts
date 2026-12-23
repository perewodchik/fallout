// Комнаты, которые стоят прямо на улице «Прогресса»: «Изобилие», «Луна», «Родник», лавки Сто первого. Камера внутри — улицу видно только
// через проём, а рисовалась она вся: у прилавка, спиной к двери, — 1,4 млн треугольников. Здесь — видно ли шар из комнаты: он в самой
// комнате или в клине от камеры через края проёма. Спрашивает cull.ts. Стены комнат сплошные; застеклённый фасад — проём целиком
import * as THREE from 'three';
import { CAFE_HALL, FACADE_Z, IZOB_DOOR, IZOB_HALL, PLATEAU_X0, PROSPECT_SHOPS, SHOP_FLOOR, SLUM_FRONT, houseRoom, shopWalk } from '@db/shared';

/** Комната: x0…x1, z0…z1, высота; проём — в южной стене (z1): от a до b, до высоты top. Все проёмы города смотрят на юг */
export interface Room { x0: number; x1: number; z0: number; z1: number; h: number; a: number; b: number; top: number }
const X = PLATEAU_X0;
export const ROOMS: Room[] = [
  { x0: X + IZOB_HALL.x - IZOB_HALL.w / 2, x1: X + IZOB_HALL.x + IZOB_HALL.w / 2, z0: IZOB_HALL.z0, z1: IZOB_HALL.z1, h: IZOB_HALL.h, a: X + IZOB_DOOR.x - IZOB_DOOR.w / 2, b: X + IZOB_DOOR.x + IZOB_DOOR.w / 2, top: IZOB_DOOR.h },
  ...PROSPECT_SHOPS.map(s => { const x0 = X + s.x - s.w / 2 + CAFE_HALL.t, x1 = X + s.x + s.w / 2 - CAFE_HALL.t; return { x0, x1, z0: FACADE_Z - CAFE_HALL.depth, z1: FACADE_Z - 0.1, h: CAFE_HALL.h, a: x0, b: x1, top: CAFE_HALL.h }; }),
  ...SLUM_FRONT.filter(h => shopWalk(h[5])).map(([x, z, w, d]) => { const x0 = X + x - w / 2 + 0.3, x1 = X + x + w / 2 - 0.3; return { x0, x1, z0: z + d / 2 - houseRoom(d), z1: z + d / 2 - 0.3, h: SHOP_FLOOR, a: x0, b: x1, top: SHOP_FLOOR }; }),
];
/** Вплотную к проёму клин раскрывается во всю улицу — там считаем по-старому */
const NEAR = 0.5, SLACK = 0.25;
export const roomAt = (x: number, y: number, z: number) => ROOMS.find(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 - NEAR && y > -0.5 && y < r.h) ?? null;

const planes = [0, 1, 2, 3].map(() => new THREE.Plane()), P = [0, 1, 2, 3].map(() => new THREE.Vector3()), cam = new THREE.Vector3(), mid = new THREE.Vector3();
let room: Room | null = null;
/** Перед обходом кусков: где камера. Возвращает комнату или null */
export function lookFrom(c: { x: number; y: number; z: number }) {
  room = roomAt(c.x, c.y, c.z); if (!room) return null;
  const { a, b, top, z1 } = room; cam.set(c.x, c.y, c.z);
  P[0].set(a - SLACK, -SLACK, z1); P[1].set(b + SLACK, -SLACK, z1); P[2].set(b + SLACK, top + SLACK, z1); P[3].set(a - SLACK, top + SLACK, z1); mid.set((a + b) / 2, top / 2, z1);
  planes.forEach((p, i) => { p.setFromCoplanarPoints(cam, P[i], P[(i + 1) % 4]); if (p.distanceToPoint(mid) < 0) p.negate(); });
  return room;
}
/** Не закрыт ли шар стенами комнаты. Вне комнат — всегда виден */
export function throughRoom(s: THREE.Sphere) {
  if (!room) return true; const c = s.center, r = s.radius + 1;   // метр запаса: сами стены, вывеска над дверью, козырёк
  const dx = Math.max(room.x0 - c.x, 0, c.x - room.x1), dy = Math.max(-c.y, 0, c.y - room.h), dz = Math.max(room.z0 - c.z, 0, c.z - room.z1);
  if (dx * dx + dy * dy + dz * dz <= r * r) return true;
  return c.z + s.radius > room.z1 && planes.every(p => p.distanceToPoint(c) >= -s.radius);
}
/** То же для коробки: у длинных сеток, склеенных по материалу на весь квартал, шар задевает любую комнату */
export function throughRoomBox(b: THREE.Box3) {
  if (!room) return true;
  if (b.max.x > room.x0 - 1 && b.min.x < room.x1 + 1 && b.max.z > room.z0 - 1 && b.min.z < room.z1 + 1 && b.max.y > -1 && b.min.y < room.h + 1) return true;
  return b.max.z > room.z1 && planes.every(({ normal: n, constant: c }) => n.x * (n.x > 0 ? b.max.x : b.min.x) + n.y * (n.y > 0 ? b.max.y : b.min.y) + n.z * (n.z > 0 ? b.max.z : b.min.z) + c >= 0);
}
