// Предметы, с которыми можно взаимодействовать, должны быть видны. Здесь: модели для точек, у которых их не было
// (ящики, пульты, улики, люки, тайники), и метки — точка над каждым предметом рядом, кольцо над тем, который сработает по E.
// Проверка: apps/client/e2e/visible.mjs (у каждой точки есть модель) и sheet.mjs (снимок каждой точки).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PLACE_LOCKERS, PLACE_NOTES, TAPE2_CABINET, TAPE_DESKS, POSTMAN_BOOTH, CONTAINERS, INTERACT, M03_AT, M06_AT, M07_AT, M08_AT, S, WORLD, levelAt, floorAt, YURKO_HIDEOUT, rayBox, vaultGoal, type Interactable } from '@db/shared';
import { PUNCHCARDS } from '../../../packages/shared/src/legends/mednogorsk.ts';
import { net, flagOn } from './net';
import { Build, Static, boxUV, tileOf, type Mat, type V3 } from './Vault';
import { Sign } from './Surface';
import { createCharacter } from './char/character';
import { interactHidden, nearInteract, nearLoot, roomTasks } from './MissionHud';

const H = Math.PI / 2;
/** Сборка предмета в его собственных осях: x вправо, z — лицом к игроку, поворот yaw */
export class Local {
  constructor(private b: Build, private x: number, private y: number, private z: number, private yaw = 0) {}
  private at(x: number, y: number, z: number): V3 { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + x * c + z * s, this.y + y, this.z - x * s + z * c]; }
  private turn(r: V3 = [0, 0, 0]): V3 { return [r[0], r[1] + this.yaw, r[2]]; }
  box(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, r?: V3) { this.b.add(m, boxUV(new THREE.BoxGeometry(w, h, d), tileOf(m)), this.at(x, y, z), this.turn(r)); return this; }
  cyl(m: Mat, x: number, y: number, z: number, r: number, h: number, rot?: V3, r2 = r, seg = 16) { this.b.add(m, new THREE.CylinderGeometry(r2, r, h, seg), this.at(x, y, z), this.turn(rot)); return this; }
  ball(m: Mat, x: number, y: number, z: number, r: number) { this.b.add(m, new THREE.SphereGeometry(r, 16, 12), this.at(x, y, z)); return this; }
  /** Нарисовать мягкое (бельё, полог): см. Build.soft */
  softly(f: (o: this) => void) { const was = this.b.soft; this.b.soft = true; try { f(this); } finally { this.b.soft = was; } return this; }
  ring(m: Mat, x: number, y: number, z: number, r: number, t: number, rot?: V3) { this.b.add(m, new THREE.TorusGeometry(r, t, 8, 24), this.at(x, y, z), this.turn(rot)); return this; }
}
/** Место предмета на земле (высота рельефа) */
export const on = (b: Build, x: number, z: number, yaw = 0) => new Local(b, x, floorAt(x, z), z, yaw);

// ——— виды предметов ———
/** Армейский ящик с крышкой, ручками и замком */
const crate = (o: Local, m: Mat = 'green', w = 1.1, h = 0.6) => o.box(m, 0, h / 2, 0, w, h, 0.62).box(m, 0, h + 0.05, 0, w + 0.06, 0.1, 0.68).box('dark', -w * 0.32, h / 2, 0.325, 0.07, h, 0.02).box('dark', w * 0.32, h / 2, 0.325, 0.07, h, 0.02)
  .box('steel', 0, h - 0.02, 0.34, 0.14, 0.16, 0.03).cyl('steel', -w / 2 - 0.04, h * 0.6, 0, 0.018, 0.24, [H, 0, 0]).cyl('steel', w / 2 + 0.04, h * 0.6, 0, 0.018, 0.24, [H, 0, 0]);
/** Железный шкафчик на ножках, дверца приоткрыта */
const cabinet = (o: Local, m: Mat = 'tech') => o.box(m, 0, 0.85, 0, 0.72, 1.5, 0.44).box('dark', 0, 0.05, 0, 0.66, 0.1, 0.38).box('dark', 0.03, 0.86, 0.222, 0.6, 1.36, 0.01).box(m, 0, 0.86, 0.24, 0.64, 1.4, 0.03).box('dark', 0, 1.36, 0.258, 0.34, 0.03, 0.01).box('dark', 0, 1.29, 0.258, 0.34, 0.03, 0.01).box('steel', 0.24, 0.86, 0.27, 0.03, 0.18, 0.03);
/** Красный ящик с инструментом на табурете */
const toolbox = (o: Local) => { o.box('wood', 0, 0.46, 0, 0.8, 0.06, 0.5); for (const [x, z] of [[-0.34, -0.19], [0.34, -0.19], [-0.34, 0.19], [0.34, 0.19]]) o.box('wood', x, 0.22, z, 0.06, 0.44, 0.06); o.box('red', 0, 0.62, 0, 0.6, 0.26, 0.3).box('red', 0, 0.78, 0, 0.54, 0.08, 0.24).cyl('steel', 0, 0.87, 0, 0.018, 0.34, [0, 0, H]).box('steel', -0.16, 0.72, 0.156, 0.07, 0.09, 0.02).box('steel', 0.16, 0.72, 0.156, 0.07, 0.09, 0.02); };
/** Пульт с экраном, ручками и лампами */
const console_ = (o: Local, m: Mat = 'tech', glow: Mat = 'amber') => { o.box(m, 0, 0.45, 0, 1.5, 0.9, 0.7).box('dark', 0, 0.98, 0.06, 1.5, 0.06, 0.72, [0.28, 0, 0]).box(m, 0, 1.35, -0.26, 1.5, 0.8, 0.2).box('black', -0.36, 1.4, -0.15, 0.56, 0.42, 0.03).box(glow, -0.36, 1.4, -0.13, 0.48, 0.34, 0.01); for (let i = 0; i < 5; i++) o.cyl(i % 2 ? 'red' : 'steel', 0.08 + i * 0.14, 1.06, 0.12, 0.035, 0.05, [0.28, 0, 0]); for (let i = 0; i < 4; i++) o.box(i % 2 ? glow : 'cold', 0.14 + i * 0.14, 1.52, -0.15, 0.07, 0.05, 0.02); o.ring('steel', 0.36, 1.28, -0.14, 0.11, 0.015).box('hazard', 0, 0.06, 0.36, 1.5, 0.12, 0.02); };
/** Стойка-терминал у двери: чтобы было видно, куда подойти */
const post = (o: Local, m: Mat = 'teal') => o.box('dark', 0, 0.05, 0, 0.56, 0.1, 0.46).box(m, 0, 0.6, 0, 0.34, 1.1, 0.26).box(m, 0, 1.24, 0.03, 0.52, 0.36, 0.22, [-0.35, 0, 0]).box('cold', 0, 1.27, 0.14, 0.4, 0.22, 0.02, [-0.35, 0, 0]).box('copper', 0, 1.46, -0.02, 0.56, 0.04, 0.26);
/** Чугунная крышка люка в бетонном кольце, с ломом */
const hatch = (o: Local) => { o.cyl('concrete', 0, 0.08, 0, 0.86, 0.16, undefined, 0.78, 24).cyl('rust', 0, 0.19, 0, 0.62, 0.08, undefined, 0.6, 24).ring('steel', 0, 0.25, 0, 0.5, 0.025, [H, 0, 0]).ring('steel', 0, 0.28, 0, 0.12, 0.02, [H, 0, 0]); for (let i = 0; i < 4; i++) o.box('steel', 0, 0.235, 0, 0.94, 0.02, 0.05, [0, i * Math.PI / 4, 0]); };
/** Жёлтая табличка-улика с номером */
const tent = (o: Local, x: number, z: number) => o.box('yellow', x, 0.11, z, 0.16, 0.22, 0.012, [-0.3, 0, 0]).box('yellow', x, 0.11, z - 0.07, 0.16, 0.22, 0.012, [0.3, 0, 0]).box('dark', x, 0.12, z + 0.012, 0.04, 0.12, 0.012, [-0.3, 0, 0]);
/** Планшет с записью на колу */
const note = (o: Local) => o.cyl('wood', 0, 0.55, -0.03, 0.035, 1.1).box('wood', 0, 1, 0.03, 0.42, 0.52, 0.03, [-0.15, 0, 0.04]).box('cream', 0, 0.98, 0.055, 0.34, 0.42, 0.01, [-0.15, 0, 0.04]).box('steel', 0, 1.21, 0.03, 0.14, 0.05, 0.03).box('red', 0.08, 0.86, 0.085, 0.08, 0.08, 0.005, [-0.15, 0, 0.04]);

/** Стоянка Почтаря у шоссе, лицом к дороге: навес с задней стенкой, площадка робота, полка с посылками, тумба для писем.
 *  Середина свободна и без столкновений — сюда робот возвращается с обхода */
function postBooth(b: Build) {
  const o = on(b, POSTMAN_BOOTH[0], POSTMAN_BOOTH[1], H);
  o.cyl('steel', 0, 0.04, 0.1, 0.8, 0.08, undefined, 0.74, 28).ring('yellow', 0, 0.085, 0.1, 0.66, 0.025, [H, 0, 0]);
  o.box('blue', 0, 1.2, -0.95, 2.7, 2.4, 0.1).box('cream', 0, 2.02, -0.89, 2.5, 0.5, 0.03).box('dark', 0, 0.12, -0.9, 2.74, 0.24, 0.16);
  for (const x of [-1.3, 1.3]) o.box('rust', x, 1.22, -0.9, 0.09, 2.44, 0.09).box('rust', x, 1.16, 0.95, 0.09, 2.32, 0.09).box('rust', x, 2.36, 0.02, 0.07, 0.07, 1.95);
  o.box('blue', 0, 2.46, 0.05, 2.95, 0.07, 2.3).box('yellow', 0, 2.38, 1.19, 2.95, 0.18, 0.04).cyl('cold', 0, 2.38, 0.1, 0.03, 1.3, [0, 0, H]);
  for (const y of [0.55, 1.05, 1.55]) o.box('wood', -0.82, y, -0.72, 0.86, 0.04, 0.34);
  o.box('crateBox', -1.02, 0.71, -0.72, 0.32, 0.27, 0.26).box('crateBox', -0.62, 0.67, -0.7, 0.28, 0.2, 0.24).box('crateBox', -0.9, 1.18, -0.72, 0.46, 0.22, 0.26).box('cream', -0.56, 1.1, -0.7, 0.2, 0.07, 0.26).box('cream', -0.98, 1.6, -0.7, 0.24, 0.06, 0.2).box('crateBox', -0.64, 1.67, -0.72, 0.26, 0.2, 0.24);
  o.box('tech', 0.86, 0.75, -0.74, 0.5, 1.1, 0.32).box('black', 0.86, 1.08, -0.57, 0.34, 0.2, 0.02).box('green', 0.78, 0.82, -0.57, 0.06, 0.06, 0.02);
  o.box('blue', 1.05, 0.5, 0.62, 0.46, 1, 0.42).box('yellow', 1.05, 1.02, 0.62, 0.5, 0.05, 0.46).box('black', 1.05, 0.82, 0.84, 0.3, 0.035, 0.02).box('cream', 1.05, 0.6, 0.835, 0.24, 0.16, 0.01);
  o.box('burlap', -1, 0.24, 0.35, 0.42, 0.46, 0.36).box('rust', -1, 0.49, 0.35, 0.14, 0.05, 0.14);
}
function makeThings(b: Build) {
  // заправка: железный шкаф у верстака, дверца настежь — на средней полке плёнка машиниста (voice_02)
  { const o = on(b, TAPE2_CABINET.x, TAPE2_CABINET.z, Math.PI);
    o.box('tech', 0, 0.97, -0.22, 0.95, 1.86, 0.03); for (const x of [-0.46, 0.46]) o.box('tech', x, 0.97, 0, 0.03, 1.86, 0.46);
    for (const y of [0.06, 0.55, 1.04, 1.5, 1.9]) o.box(y > 1.8 ? 'rust' : 'tech', 0, y, 0, 0.95, 0.03, 0.46);
    o.box('tech', -0.62, 0.97, 0.6, 0.03, 1.8, 0.8, [0, -0.35, 0]).box('steel', -0.73, 1, 0.92, 0.06, 0.16, 0.03, [0, -0.35, 0]);
    o.box('crateBox', -0.2, 0.21, 0, 0.42, 0.27, 0.34).cyl('rust', 0.24, 0.2, 0, 0.1, 0.26).cyl('red', -0.28, 0.66, 0, 0.06, 0.19).cyl('teal', -0.12, 0.65, 0.05, 0.06, 0.17).cyl('steel', 0.2, 0.63, -0.02, 0.12, 0.13);
    for (let i = 0; i < 5; i++) o.box((['red', 'cream', 'teal', 'wood', 'cream'] as Mat[])[i], -0.36 + i * 0.07, 1.64, -0.03, 0.05, 0.24, 0.2); o.box('burlap', 0.2, 1.59, 0, 0.36, 0.13, 0.28);
    // фуражка машиниста на крючке сбоку шкафа
    o.box('steel', 0.5, 1.62, 0.02, 0.06, 0.02, 0.02).cyl('blue', 0.6, 1.52, 0.02, 0.13, 0.07, [0, 0, -1.2], 0.15, 20).cyl('dark', 0.565, 1.5, 0.02, 0.125, 0.035, [0, 0, -1.2], 0.125, 20).box('black', 0.56, 1.44, 0.14, 0.02, 0.05, 0.1); }
  // учительский стол Нины Семёновой: две тумбы, журнал, звонок (табличку рисует TapeNotes)
  { const d = TAPE_DESKS.school, o = on(b, d.x, d.z, Math.PI); o.box('wood', 0, d.h - 0.025, 0, d.w, 0.05, d.d).box('teal', -0.42, 0.37, 0, 0.4, 0.74, 0.52).box('teal', 0.42, 0.37, 0, 0.4, 0.74, 0.52).box('wood', 0, 0.5, -0.24, 0.5, 0.45, 0.03); for (const x of [-0.42, 0.42]) for (const y of [0.2, 0.56]) o.box('cream', x, y, 0.265, 0.34, 0.28, 0.012).box('steel', x, y, 0.278, 0.12, 0.02, 0.02); o.box('red', -0.08, d.h + 0.012, 0.12, 0.2, 0.024, 0.27, [0, 0.2, 0]).cyl('copper', -0.52, d.h + 0.05, 0.1, 0.05, 0.07, undefined, 0.02); }
  // стол Громова у люка: папки, лампа; магнитофон и календарь «41 день»
  { const d = TAPE_DESKS.gromov, o = on(b, d.x, d.z, -H); o.box('wood', 0, d.h - 0.03, 0, d.d, 0.06, d.w).box('green', 0.02, d.h + 0.004, 0.06, 0.7, 0.008, 0.44); for (const x of [-0.56, 0.56]) for (const z of [-0.28, 0.28]) o.box('wood', x, 0.36, z, 0.06, 0.72, 0.06); o.box('wood', 0, 0.6, -0.3, 1.1, 0.2, 0.03).box('cream', 0.45, d.h + 0.03, 0.1, 0.24, 0.06, 0.32, [0, 0.15, 0]).box('red', 0.45, d.h + 0.075, 0.1, 0.22, 0.03, 0.3, [0, -0.1, 0]).cyl('dark', 0.5, d.h + 0.015, -0.22, 0.09, 0.03).cyl('steel', 0.5, d.h + 0.2, -0.22, 0.012, 0.4).cyl('green', 0.42, d.h + 0.4, -0.2, 0.12, 0.1, [0, 0, 0.35], 0.05); }
  // ящик прораба Ивана у скалы: инструмент, на крышке каска
  { const d = TAPE_DESKS.foreman, o = on(b, d.x, d.z, -H); o.box('orange', 0, d.h / 2 - 0.03, 0, d.d, d.h - 0.06, d.w).box('rust', 0, d.h - 0.03, 0, d.d + 0.03, 0.06, d.w + 0.03).box('dark', 0, d.h - 0.14, d.w / 2 + 0.01, 0.18, 0.12, 0.02).box('hazard', 0, 0.1, d.w / 2 + 0.006, d.d, 0.1, 0.01).cyl('yellow', 0.27, d.h + 0.015, 0.02, 0.17, 0.025, undefined, 0.17, 24).cyl('yellow', 0.27, d.h + 0.08, 0.02, 0.135, 0.11, undefined, 0.1, 24).ball('yellow', 0.27, d.h + 0.1, 0.02, 0.1).box('steel', 0.62, 0.35, -0.1, 0.03, 0.7, 0.05, [0, 0, 0.18]); }
  // стойка бортинженера в гондоле: приборы и оранжевый бортовой самописец
  { const d = TAPE_DESKS.gondola, o = on(b, d.x, d.z, H); o.box('tech', 0, d.h / 2, 0, d.d, d.h, d.w).box('steel', 0, d.h - 0.01, 0, d.d + 0.04, 0.03, d.w + 0.03).box('tech', 0, d.h + 0.45, -0.27, d.d, 0.8, 0.12); for (const [x, y] of [[-0.45, 0.62], [-0.1, 0.62], [0.25, 0.62], [-0.45, 0.28], [-0.1, 0.28]]) o.cyl('cream', x, d.h + y, -0.2, 0.12, 0.02, [H, 0, 0], 0.12, 22).box('red', x + 0.03, d.h + y + 0.02, -0.186, 0.012, 0.09, 0.005, [0, 0, -0.7]); o.box('orange', 0.42, d.h + 0.14, 0.02, 0.4, 0.27, 0.36).box('cream', 0.42, d.h + 0.14, 0.205, 0.34, 0.06, 0.005).cyl('steel', 0.42, d.h + 0.29, 0.02, 0.015, 0.2, [0, 0, H]); }
  // пульт Зотова у воронки: из него и достали плёнку
  { const d = TAPE_DESKS.zotov, o = on(b, d.x, d.z, Math.PI); o.box('tech', 0, d.h / 2, 0, d.w, d.h, d.d).box('dark', 0, d.h - 0.01, 0, d.w + 0.02, 0.03, d.d + 0.02).box('tech', 0.2, d.h + 0.3, -0.22, 0.95, 0.56, 0.18).box('black', 0.42, d.h + 0.34, -0.125, 0.38, 0.3, 0.015).box('steel', -0.02, d.h + 0.42, -0.12, 0.24, 0.12, 0.02); for (let i = 0; i < 4; i++) o.cyl(i ? 'cream' : 'red', -0.08 + i * 0.08, d.h + 0.2, -0.12, 0.022, 0.03, [H, 0, 0]); o.cyl('steel', -0.6, d.h + 0.6, -0.24, 0.012, 1.2).box('rust', 0, 0.3, d.d / 2 + 0.006, 0.9, 0.4, 0.01); }
  // ящики и шкафчики, у которых было только имя
  crate(on(b, 966, 500.4, 0.4)); crate(on(b, 967.2, 499.6, -0.3), 'crateBox', 0.8, 0.5);
  { const o = on(b, 572, 63, -0.5); crate(o, 'rust', 1, 0.5); o.ball('burlap', -0.75, 0.2, 0.1, 0.28).ball('burlap', -0.6, 0.18, 0.5, 0.24).cyl('wood', 0.7, 0.6, -0.2, 0.03, 1.2, [0.2, 0, 0.1]).box('red', 0.78, 1.05, -0.12, 0.4, 0.26, 0.01, [0, 0.4, 0]); }
  toolbox(on(b, 1295.4, 50.4, 0.2)); { const o = on(b, 1310.4, 50.4); o.box('crateBox', 0, 0.28, 0, 0.6, 0.56, 0.5).cyl('copper', 0, 0.68, 0, 0.16, 0.24).cyl('steel', 0, 0.81, 0, 0.165, 0.03).box('cream', 0, 0.68, 0.162, 0.16, 0.12, 0.005); }
  for (const l of PLACE_LOCKERS) cabinet(on(b, l.x, l.z, l.yaw), l.color);
  crate(on(b, 1244.1, 314, H), 'crateBox', 1.3, 0.75); crate(on(b, 1276.1, 288, H), 'crateBox', 1.3, 0.75);
  { const o = on(b, 1002.6, 247.4, H); o.box('tech', 0, 0.5, 0, 0.6, 0.3, 0.4).box('dark', 0, 0.5, 0.21, 0.5, 0.2, 0.02).box('steel', 0, 0.57, 0.23, 0.14, 0.03, 0.02).box('rust', -0.2, 0.18, 0, 0.06, 0.36, 0.3).box('rust', 0.2, 0.18, 0, 0.06, 0.36, 0.3); }
  { const o = on(b, 1029, 247.2, 0.3); o.box('wood', 0, 0.06, 0, 0.9, 0.05, 0.7, [0.05, 0, 0.12]).box('soil', 0, 0.02, 0, 1.1, 0.05, 0.9).box('rust', 0.15, 0.16, 0.12, 0.46, 0.22, 0.3).box('steel', 0.15, 0.2, 0.28, 0.1, 0.08, 0.02); }
  { const o = on(b, 774.2, -42.6); for (const [x, z, r] of [[-0.3, 0, 0.3], [0.28, 0.1, 0.27], [0, -0.3, 0.26]]) o.ball('burlap', x, r * 0.9, z, r).cyl('burlap', x, r * 1.9, z, 0.06, 0.14, undefined, 0.11).ring('rust', x, r * 1.75, z, 0.07, 0.015, [H, 0, 0]); o.box('cream', 0.1, 0.02, 0.5, 0.2, 0.01, 0.13, [0, 0.4, 0]).box('cream', -0.2, 0.02, 0.56, 0.2, 0.01, 0.13, [0, -0.6, 0]); }
  { const o = on(b, 390.2, 578, -H); o.box('wood', 0, 0.3, 0, 1.1, 0.5, 0.6).cyl('wood', 0, 0.55, 0, 0.3, 1.1, [0, 0, H]).box('rust', -0.36, 0.42, 0.01, 0.07, 0.86, 0.64).box('rust', 0.36, 0.42, 0.01, 0.07, 0.86, 0.64).box('copper', 0, 0.5, 0.32, 0.14, 0.16, 0.03); }

  // «Око»: пульт у тарелки; пульт «Волны» стоит в студии (Volna.tsx)
  console_(on(b, 956, 489.6), 'tech', 'cold');
  // лагерь на холме над «Колесом»: рация, карта, коврик
  { const o = on(b, 374, -22, -1.4); o.box('green', 0.9, 0.03, 0.3, 0.8, 0.05, 1.8).box('crateBox', -0.8, 0.25, 0.2, 0.6, 0.5, 0.45).box('green', -0.8, 0.64, 0.2, 0.42, 0.28, 0.3).box('amber', -0.72, 0.68, 0.36, 0.16, 0.08, 0.01).cyl('steel', -0.98, 1.1, 0.1, 0.01, 0.8); for (const a of [0, 2.1, 4.2]) o.cyl('wood', Math.sin(a) * 0.28, 0.62, Math.cos(a) * 0.28, 0.025, 1.36, [-Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42]); o.box('dark', 0, 1.32, 0, 0.2, 0.08, 0.2).cyl('dark', -0.07, 1.42, 0.05, 0.05, 0.34, [H, 0, 0], 0.065).cyl('dark', 0.07, 1.42, 0.05, 0.05, 0.34, [H, 0, 0], 0.065).cyl('cold', -0.07, 1.42, 0.225, 0.05, 0.01, [H, 0, 0]).cyl('cold', 0.07, 1.42, 0.225, 0.05, 0.01, [H, 0, 0]); }
  // укрытие Юрко у реки: навес из брезента на двух жердях, лежанка, холодное кострище — видно издалека, что тут кто-то прячется
  { const o = on(b, YURKO_HIDEOUT.x - 2, YURKO_HIDEOUT.z - 0.6, Math.PI * 0.4); for (const x of [-1.1, 1.1]) o.cyl('rust', x, 0.7, 0.9, 0.04, 1.4); o.box('green', 0, 0.78, 0.15, 2.6, 0.04, 1.9, [-0.62, 0, 0]).box('burlap', 0, 0.06, -0.1, 0.8, 0.1, 1.8).box('dark', 0.7, 0.05, 1.7, 0.5, 0.06, 0.5); for (const a of [0, 1.3, 2.6]) o.cyl('dark', 0.7 + Math.cos(a) * 0.2, 0.08, 1.7 + Math.sin(a) * 0.2, 0.04, 0.5, [Math.PI / 2, a, 0]); }
  // «Колесо»: сундук под троном, цистерны с вентилями
  { const o = on(b, 322, 0, H); crate(o, 'yellow', 1.1, 0.5); o.ring('dark', 0, 0.12, 0.5, 0.34, 0.12, [H, 0, 0]).ring('dark', 0.3, 0.12, -0.62, 0.34, 0.12, [H, 0, 0]).box('steel', 0, 0.36, 0.36, 0.22, 0.24, 0.05); }
  for (const z of [14.9, 17.1]) { const o = on(b, 344.4, z, -H); o.cyl('rust', 0, 1, -0.2, 0.75, 2.4, [0, 0, H], 0.75, 22).box('dark', -0.8, 0.2, -0.2, 0.16, 0.5, 1.1).box('dark', 0.8, 0.2, -0.2, 0.16, 0.5, 1.1).box('hazard', 0, 1, 0.56, 1.1, 0.22, 0.01).cyl('steel', 0.3, 0.36, 0.5, 0.05, 0.3, [H, 0, 0]).ring('red', 0.3, 0.36, 0.68, 0.13, 0.022); }
  // клетка с пленными
  { const o = on(b, 312.6, -14.6, H); for (const [x, z, w, d] of [[0, -1.2, 4, 0.1], [-2, 0, 0.1, 2.5], [2, 0, 0.1, 2.5]]) { o.box('rust', x, 2.2, z, w, 0.1, d).box('rust', x, 0.06, z, w, 0.12, d); const n = Math.round(Math.max(w, d) / 0.28); for (let i = 0; i <= n; i++) o.cyl('steel', x + (w > d ? (i / n - 0.5) * w : 0), 1.13, z + (w > d ? 0 : (i / n - 0.5) * d), 0.02, 2.1, undefined, 0.02, 6); } for (let i = 0; i <= 14; i++) if (i < 6 || i > 8) o.cyl('steel', (i / 14 - 0.5) * 4, 1.13, 1.2, 0.02, 2.1, undefined, 0.02, 6); o.box('rust', 0, 2.2, 1.2, 4, 0.1, 0.1).box('rust', 0, 1.1, 1.24, 0.9, 2.1, 0.05).box('yellow', 0.3, 1.1, 1.3, 0.14, 0.18, 0.08); }
  // Изделие: улики у воронки. Каждая отмечена жёлтой табличкой
  { const o = on(b, 746.5, -22.8); tent(o, 0.35, 0); for (const [x, z] of [[-0.1, -0.25], [0.1, 0.2]]) o.box('soil', x, 0.012, z, 0.14, 0.02, 0.34).box('copper', x, 0.024, z + 0.1, 0.09, 0.006, 0.07); }
  { const o = on(b, 752.8, -23.4); tent(o, 0.3, 0); o.cyl('copper', 0, 0.03, 0, 0.025, 0.12, [0, 0.5, H]).cyl('copper', 0.06, 0.03, 0.14, 0.025, 0.12, [0, 1.4, H]); }
  { const o = on(b, 748.2, -12.6); tent(o, 0.34, 0.1); o.cyl('copper', 0, 0.12, 0, 0.14, 0.2, undefined, 0.06).ring('copper', 0, 0.25, 0, 0.04, 0.012).cyl('copper', 0, 0.03, 0, 0.16, 0.04); }
  { const o = on(b, 744.4, -15.2); tent(o, 0.4, 0.1); o.box('rust', 0, 0.05, 0, 0.26, 0.07, 0.18, [0, 0.5, 0.1]).box('wood', -0.3, 0.05, 0.2, 0.05, 0.05, 0.8, [0, 0.8, 0]); }
  { const o = on(b, 753.6, -14.8); tent(o, 0.3, 0.1); o.box('steel', 0, 0.35, -0.1, 0.8, 0.7, 0.04, [-0.2, 0, 0]); for (let i = 0; i < 5; i++) o.box('cold', -0.2 + i * 0.1, 0.4, -0.05, 0.015, 0.34, 0.01, [-0.2, 0, 0.3]); o.box('steel', 0.1, 0.04, 0.3, 0.4, 0.03, 0.06, [0, 0.5, 0]); }
  // записи пароля «Витязя»
  for (const [x, z, r] of PLACE_NOTES) note(on(b, x, z, r));
  // «Медь-ТВ»: окошки кассы и ставок, прожектор над воротами гаража
  for (const [z, glow] of [[-32.2, 'amber'], [-25.8, 'cold']] as const) { const o = on(b, 727.78, z, H); o.box('cream', 0, 1.5, 0.35, 1.5, 1.1, 0.06).box('black', 0, 1.5, 0.39, 1.2, 0.8, 0.02).box(glow, 0, 1.86, 0.41, 1.1, 0.06, 0.02).box('wood', 0, 1.05, 0.5, 1.6, 0.07, 0.4); for (let i = 0; i < 5; i++) o.cyl('steel', -0.4 + i * 0.2, 1.5, 0.42, 0.014, 0.8); }
  // Восточное плато: стойки у дверей (застава у Арки строится в ZavtraCity.tsx)
  for (const [x, z, yaw, m] of [[2154, 306.6, Math.PI, 'orange'], [2186, 307, Math.PI, 'teal'], [2340, 337, 0, 'rust'], [2270, 385.8, Math.PI, 'red'], [2364, 217.4, 0, 'teal'], [2436, 217.4, 0, 'yellow'], [2230, 77, 0, 'red'], [2290, -56.4, 0, 'blue'], [2400, -63.4, 0, 'cream'], [2072, 287.8, 0, 'orange'], [2370, 243.4, 0, 'teal']] as const) post(on(b, x, z, yaw), m);
  for (const z of [236.5, 223.5]) for (const x of [2398.9, 2401.1]) { const o = on(b, x, z); o.box('steel', 0, 0.55, 0, 0.3, 1.1, 1.1).box('cold', 0, 1.12, 0, 0.2, 0.03, 0.8); for (let i = 0; i < 3; i++) o.cyl('steel', x > 2400 ? -0.45 : 0.45, 0.8, 0, 0.025, 0.6, [i * 2.09, 0, H - 0.2]); }
  { const o = on(b, 2509.8, 342, -H); o.box('rust', 0, 0.05, 0, 1.4, 0.1, 0.8).box('yellow', -0.8, 0.8, 0, 0.06, 1.6, 0.06).box('yellow', 0.8, 0.8, 0, 0.06, 1.6, 0.06); }
  // живая земля у Убежища 156: рыхлая грядка, лопата, мешок
  { const o = on(b, 366, 719.4); o.cyl('soil', 0, 0.12, 0, 1, 0.24, undefined, 0.5, 18).cyl('wood', 0.3, 0.75, 0, 0.022, 1.1, [0.1, 0, -0.15]).box('steel', 0.22, 0.2, 0.03, 0.22, 0.32, 0.03, [0.1, 0, -0.15]).ball('burlap', -0.85, 0.2, 0.3, 0.26); for (let i = 0; i < 7; i++) o.cyl('leaf', Math.sin(i * 2.4) * 0.5, 0.28, Math.cos(i * 2.4) * 0.5, 0.012, 0.2, [0.2, i, 0.15], 0.004, 5); }
  // M03: колесо «Фермера-56», аккумулятор «Заряд-56», канистра с насосом
  { const o = on(b, M03_AT.wheel[0], M03_AT.wheel[1], 0.4); o.ring('dark', 0, 0.42, 0, 0.32, 0.12, [0, 0.2, 0]).cyl('steel', 0, 0.42, 0, 0.2, 0.18, [H, 0, 0]).box('red', 0.45, 0.12, 0.15, 0.22, 0.24, 0.16); }
  { const o = on(b, M03_AT.battery[0], M03_AT.battery[1], -0.3); o.box('wood', 0, 0.24, 0, 0.65, 0.48, 0.48).box('dark', 0, 0.62, 0, 0.38, 0.26, 0.24).cyl('copper', -0.11, 0.78, 0, 0.025, 0.06).cyl('steel', 0.11, 0.78, 0, 0.025, 0.06); }
  { const o = on(b, M03_AT.fuel[0], M03_AT.fuel[1], 0.5); o.box('crateBox', 0, 0.22, 0, 0.8, 0.44, 0.55).box('red', -0.12, 0.64, 0, 0.3, 0.4, 0.18).cyl('steel', 0.2, 0.56, 0.04, 0.07, 0.24).cyl('dark', -0.12, 0.88, 0, 0.035, 0.08); }
  // M06: рубильник вывески «Атом-Ойл» у шоссе
  { const o = on(b, M06_AT.signSwitch[0], M06_AT.signSwitch[1], Math.PI); o.cyl('steel', 0, 0.7, 0, 0.06, 1.4).box('orange', 0, 1.25, 0.08, 0.42, 0.52, 0.22).box('dark', 0, 1.25, 0.2, 0.28, 0.36, 0.02).box('red', 0.08, 1.28, 0.24, 0.06, 0.22, 0.06, [0.45, 0, 0]); }
  // M07: старый грузовик Степана Жука во дворе «Колеса» и медный Катализатор ЖИВИЦЫ в кузове
  { const o = on(b, M07_AT.truckBox[0], M07_AT.truckBox[1], 0);
    o.box('rust', 0, 0.9, -0.5, 2.2, 0.35, 2.8).box('green', 0, 1.35, 1.4, 2.1, 1.25, 1.5).box('green', 0, 1.0, 2.05, 1.85, 0.65, 0.5).box('cold', 0, 1.65, 2.16, 1.7, 0.48, 0.03);
    o.box('wood', -1.04, 1.35, -0.5, 0.1, 0.65, 2.7).box('wood', 1.04, 1.35, -0.5, 0.1, 0.65, 2.7).box('wood', 0, 1.35, -1.85, 2.18, 0.65, 0.1);
    for (const [wx, wz] of [[-1.08, 1.35], [1.08, 1.35], [-1.08, -1.1], [1.08, -1.1]]) o.cyl('dark', wx, 0.44, wz, 0.44, 0.28, [0, 0, H], 0.44, 14);
    // медный перегонный «аппарат» (Катализатор ЖИВИЦЫ) в кузове
    o.cyl('copper', 0, 1.58, -0.45, 0.36, 0.95, undefined, 0.32, 14).cyl('steel', 0, 2.12, -0.45, 0.14, 0.22).ring('copper', 0.42, 1.62, -0.45, 0.22, 0.035).cyl('copper', -0.42, 1.48, -0.2, 0.16, 0.55); }
  // M08: кассеты Веры № 3 (сейф Мэрии), № 5 (часовня Изделия), № 6 (у крана Шурупа)
  { const o = on(b, M08_AT.tape3[0], M08_AT.tape3[1], -H); o.box('tech', 0, 0.48, 0, 0.72, 0.96, 0.58).box('steel', 0, 0.52, 0.3, 0.56, 0.78, 0.03).ring('yellow', 0.12, 0.54, 0.33, 0.08, 0.015); }
  { const o = on(b, M08_AT.tape5[0], M08_AT.tape5[1], 0); o.box('wood', 0, 0.34, 0, 0.7, 0.68, 0.48).box('dark', 0, 0.74, 0, 0.34, 0.12, 0.22).box('amber', -0.06, 0.81, 0, 0.12, 0.02, 0.08).box('cream', 0.18, 0.71, 0.06, 0.14, 0.03, 0.1, [0, 0.3, 0]); }
  { const o = on(b, M08_AT.tape6[0], M08_AT.tape6[1], 0.5); o.box('rust', 0, 0.32, 0, 0.85, 0.64, 0.52).box('yellow', 0, 0.66, 0, 0.52, 0.05, 0.38).box('dark', 0.08, 0.72, 0.04, 0.26, 0.08, 0.18).box('amber', 0.08, 0.77, 0.04, 0.1, 0.015, 0.06); }
}

/** Подписи у плёнок: табличка Ксюши и календарь Громова */
function TapeNotes() {
  const s = TAPE_DESKS.school, g = TAPE_DESKS.gromov;
  return <>
    <group position={[s.x + 0.38, s.h + 0.07, s.z - 0.12]} rotation-x={-0.25}><Sign text="Ксюша Ремез" sub="подсолнух" pos={[0, 0, 0]} rot={Math.PI} w={0.46} color="#5a3416" bg="#e9d48c" /></group>
    <Sign text="41 ДЕНЬ" sub="до пуска «Солнца-2»" pos={[g.x + 0.05, g.h + 0.1, g.z + 0.22]} rot={-H} w={0.62} color="#a8281c" bg="#efe7d2" />
  </>;
}

/** Течь на мосту (поручение мэра): лопнувшая труба и пар, пока поручение не сдано */
function Leaks() {
  const g = useRef<THREE.Group>(null!), puffs = useRef<THREE.Group>(null!);
  const steam = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d')!, a = q.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, 'rgba(255,255,255,.9)'); a.addColorStop(0.45, 'rgba(255,255,255,.35)'); a.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = a; q.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c); return Array.from({ length: 24 }, (_, i) => new THREE.SpriteMaterial({ map, color: '#e6eef0', transparent: true, depthWrite: false, rotation: i })); }, []);
  const make = useMemo(() => (b: Build) => { for (const x of [515, 521]) { const o = on(b, x, -321); o.cyl('rust', 0, 0.55, 0, 0.17, 2.6, [0, 0, H]).cyl('steel', -0.9, 0.55, 0, 0.21, 0.14, [0, 0, H]).cyl('steel', 0.9, 0.55, 0, 0.21, 0.14, [0, 0, H]).box('dark', -0.9, 0.2, 0, 0.12, 0.4, 0.3).box('dark', 0.9, 0.2, 0, 0.12, 0.4, 0.3).box('black', 0.05, 0.68, 0.08, 0.34, 0.05, 0.06, [0.6, 0, 0.2]).box('steel', 0.5, 0.05, 0.5, 0.4, 0.04, 0.4, [0, 0.4, 0]); } }, []);
  useFrame(({ clock }) => { const f = net.quest.flags; g.current.visible = !!f.mayorJob && !f.mayorDone; if (!g.current.visible) return; const t = clock.elapsedTime; puffs.current.children.forEach((m, i) => { const k = (t * 0.55 + i / 12) % 1; m.position.set((i % 2 ? 521 : 515) + 0.05 + Math.sin(i * 3 + t) * 0.16 * k, floorAt(518, -321) + 0.72 + k * 1.3, -320.9 + k * 0.35); m.scale.setScalar(0.14 + k * 0.75); (m as THREE.Sprite).material.opacity = 0.34 * Math.min(1, k * 8) * (1 - k); }); });
  return <group ref={g}><Static make={make} /><group ref={puffs}>{steam.map((m, i) => <sprite key={i} material={m} raycast={() => null} />)}</group></group>;
}

const PEOPLE = {
  sych: { sex: 'm' as const, skin: '#c69678', hair: 'Hair_Buzzed', hairColor: '#33261c', beard: true, suit: '#3a332c', trim: '#8a3a24', num: '', height: 1, build: 0.4, dirt: 0.8 },
  zhgut: { sex: 'm' as const, skin: '#d8a988', hair: 'Hair_SimpleParted', hairColor: '#6a4526', beard: true, suit: '#4a2f3a', trim: '#c9a227', num: '', height: 1.02, build: 0.2, dirt: 0.5 },
  captive: { sex: 'f' as const, skin: '#c99a7c', hair: 'Hair_Long', hairColor: '#3a2a20', beard: false, suit: '#6f6a5c', trim: '#55503f', num: '', height: 0.96, build: 0.15, dirt: 0.8 },
};
/** Человек, который стоит или лежит на месте */
function Person({ look, x, z, yaw = 0, anim = 'idle', show }: { look: keyof typeof PEOPLE; x: number; z: number; yaw?: number; anim?: string; show?: () => boolean }) {
  const g = useRef<THREE.Group>(null!), ch = useRef<Awaited<ReturnType<typeof createCharacter>> | null>(null), [near, setNear] = useState(false);
  useEffect(() => {
    if (!near) return; let dead = false;
    void createCharacter({ ...PEOPLE[look], outfit: 'work' as const, bracelet: false, weapon: false, anim }).then(c => { if (dead) return c.dispose(); ch.current = c; if (anim === 'death') for (let i = 0; i < 60; i++) c.update(0.05); g.current.add(c.root); });
    return () => { dead = true; if (ch.current) { g.current?.remove(ch.current.root); ch.current.dispose(); ch.current = null; } };
  }, [near, look, anim]);
  useFrame((_, dt) => { const n = levelAt(net.me.x) === 4 && Math.hypot(net.me.x - x, net.me.z - z) < 90; if (n !== near) setNear(n); g.current.visible = !show || show(); if (n && anim !== 'death') ch.current?.update(dt); });
  return <group ref={g} position={[x, floorAt(x, z), z]} rotation-y={yaw} />;
}

// ——— метки ———
/** Высота метки над предметом, м; по умолчанию чуть выше пояса */
const TALL: [RegExp, number][] = [[/^tape2$/, 2.95], [/^(tape_|journal_|l03_|puddle_)/, 0.75], [/^(l09_sych|l06_bed|vault_156_hatch|vault_156_soil)/, 0.8], [/^(union_|zavtra_|zp_|vault_|oko_|l10_|altyn)/, 1.9], [/^volna_down/, 1.1], [/^volna_bulb/, 1.85], [/^(talk_|hermit|l09_zhgut|bot_|volna_ladder)/, 2.05]];
const CARD_Y = new Map(PUNCHCARDS.map(c => [`card_${c.id}`, c.y + 0.55]));
const markY = (id: string) => CARD_Y.get(id) ?? TALL.find(t => t[0].test(id))?.[1] ?? 1.35;
function dotTex(ring: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d')!; g.translate(48, 48); g.lineCap = 'round';
  g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 6; g.fillStyle = '#ffd873'; g.beginPath(); g.arc(0, 0, ring ? 9 : 13, 0, 7); g.fill();
  if (ring) { g.strokeStyle = '#ffd873'; g.lineWidth = 6; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, 30, i * H + 0.35, i * H + H - 0.35); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const MARKS = 10, SEE = 6, GOAL_SEE = 13;
/** Без меток: проход и так виден, а «сказаться больным» — для тех, кто ищет */
const NO_MARK = /^(pocket_|event$|hvat$|door_[^t]|rustdoor_|fordgate_|m00_skip$|stairs)/;
/** Можно ли взяться за предмет прямо сейчас: метка не должна обещать того, чего нет */
function usable(it: Interactable) {
  const q = net.quest, f = q.flags;
  if (!it.stages.includes(q.stage) || NO_MARK.test(it.id) || it.npc || it.shop || interactHidden(it) || (it.needs && !flagOn(it.needs)) || (it.gone && flagOn(it.gone))) return false;
  if (it.id === 'm00_rack') return !(net.inv.items.pistol10 > 0);
  if (it.id === 'm00_panel') return !!(f.m00_wedge || f.m00_held);
  if (it.id === 'cargo3') return !!f.keycard;
  if (it.id === 'lever') return net.door < 1;
  return true;
}
/** Не закрыта ли точка стеной, дверью или ящиком */
const ray = { o: { x: 0, y: 0, z: 0 }, d: { x: 0, y: 0, z: 0 } };
function inSight(c: THREE.Vector3, x: number, y: number, z: number) {
  const dx = x - c.x, dy = y - c.y, dz = z - c.z, l = Math.hypot(dx, dy, dz) || 1; Object.assign(ray.o, { x: c.x, y: c.y, z: c.z }); Object.assign(ray.d, { x: dx / l, y: dy / l, z: dz / l });
  for (const b of WORLD.boxes) { if (b.kind === 'bound' || b.kind === 'water' || Math.abs(b.x - c.x) > b.w / 2 + l || Math.abs(b.z - c.z) > b.d / 2 + l) continue; if (rayBox(ray.o, ray.d, b) < l - 0.6) return false; }
  return true;
}
/** Точка на предмете, за который сейчас можно взяться, и кольцо на том, который сработает по E. Сквозь стены не светит */
export function Marks() {
  const camera = useThree(t => t.camera);
  const mats = useMemo(() => [false, true].map(r => new THREE.SpriteMaterial({ map: dotTex(r), depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false })), []);
  const pool = useMemo(() => Array.from({ length: MARKS }, () => { const s = new THREE.Sprite(mats[0]); s.renderOrder = 6; s.visible = false; s.raycast = () => {}; return s; }), [mats]);
  const t = useRef(0);
  useFrame(({ clock }, dt) => {
    if ((t.current += dt) < 0.12) { const k = 1 + Math.sin(clock.elapsedTime * 5) * 0.08; for (const s of pool) if (s.material === mats[1]) s.scale.setScalar(0.042 * k); return; }
    t.current = 0; const q = net.quest, me = net.me, off = !!net.rides.size || q.done || !!net.dlg.node, list: { id: string; x: number; y: number; z: number; d: number }[] = [];
    if (!off) {
      const put = (id: string, x: number, y: number, z: number, d: number) => { if (inSight(camera.position, x, y, z)) list.push({ id, x, y, z, d }); };
      for (const it of INTERACT as Interactable[]) {
        const d = Math.hypot(me.x - it.x, me.z - it.z); if (d > GOAL_SEE) continue; const goal = vaultGoal(it.id, q.stage, q.flags, levelAt(me.x)) === true || it.id.startsWith('m00_'); if (d > (goal ? GOAL_SEE : SEE) || !usable(it)) continue;
        if (it.y !== undefined && Math.abs(me.y - floorAt(me.x, me.z) - it.y) > 2) continue;
        const h = it.hand; if (h) put(it.id, h[0], h[1] + 0.16, h[2], d); else put(it.id, it.x, floorAt(it.x, it.z) + (it.y ?? 0) + markY(it.id), it.z, d);
      }
      if (q.stage === S.rooms) for (const t of roomTasks()) if (!t.done) { const d = Math.hypot(me.x - t.x, me.z - t.z); if (d < GOAL_SEE) put(t.id, t.x, markY(t.id), t.z, d); }
      for (const c of CONTAINERS) { const d = Math.hypot(me.x - c.x, me.z - c.z); if (d < SEE && Math.abs(me.y - floorAt(me.x, me.z) - (c.y ?? 0)) < 2 && !net.inv.looted.includes(c.id) && (!c.needs || q.flags[c.needs])) put(c.id, c.x, floorAt(c.x, c.z) + (c.y ?? 0) + (c.top ? c.top + 0.12 : markY(c.id)), c.z, d); }
      list.sort((a, b) => a.d - b.d);
    }
    const active = off ? undefined : nearInteract()?.id ?? nearLoot()?.id;
    pool.forEach((s, i) => { const m = list[i]; s.visible = !!m; if (!m) return; const on = m.id === active; s.material = mats[on ? 1 : 0]; s.scale.setScalar(on ? 0.042 : 0.013 + 0.008 * Math.max(0, 1 - m.d / SEE)); s.position.set(m.x, m.y, m.z); });
  });
  return <>{pool.map((s, i) => <primitive key={i} object={s} />)}</>;
}

/** Все добавленные предметы поверхности */
export function Points() {
  const l09 = () => net.mednogorsk?.l09;
  return (
    <group name="points">
      <Static make={makeThings} /><TapeNotes /><Static make={postBooth} /><Leaks />
      <Sign text="ПОЧТА" sub="робот на обходе, письма у него" pos={[POSTMAN_BOOTH[0] - 0.86, floorAt(...POSTMAN_BOOTH) + 2.02, POSTMAN_BOOTH[1]]} rot={H} w={2.3} color="#ffd86a" />
      <Person look="sych" x={370.2} z={48.4} yaw={0.6} anim="death" />
      {[-13.6, -15.4].map((z, i) => <Person key={z} look="captive" x={312.8} z={z} yaw={H + i * 0.5} show={() => (l09()?.prisonersFreed ?? 0) < 3} />)}
          </group>
  );
}
