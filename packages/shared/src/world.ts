// Карта M0: атриум Убежища 77 (36 × 22 м), как в docs/level-layouts.md. Прямоугольники столкновений — общие для сервера и клиента.
export interface Box { x: number; z: number; w: number; d: number; h: number; kind: 'wall' | 'pillar' | 'crate' | 'console' | 'door' }
export const WORLD = {
  name: 'Убежище 77 · атриум',
  halfW: 18, halfD: 11,
  spawn: [[-2, 6], [2, 6], [-4, 7], [4, 7]] as [number, number][],
  /** вентиляционные решётки — отсюда лезут гули (песочница боя M2; в M3 — сценарий побега) */
  vents: [[-17.2, -8], [17.2, -8], [-17.2, 8.5], [17.2, 8.5], [-11, -10.4], [11, -10.4]] as [number, number][],
  boxes: [
    // стены по периметру
    { x: 0, z: -11.25, w: 36.5, d: 0.5, h: 7, kind: 'wall' }, { x: 0, z: 11.25, w: 36.5, d: 0.5, h: 7, kind: 'wall' },
    { x: -18.25, z: 0, w: 0.5, d: 22.5, h: 7, kind: 'wall' }, { x: 18.25, z: 0, w: 0.5, d: 22.5, h: 7, kind: 'wall' },
    // колонны
    { x: -5.5, z: -4, w: 0.9, d: 0.9, h: 7, kind: 'pillar' }, { x: 5.5, z: -4, w: 0.9, d: 0.9, h: 7, kind: 'pillar' },
    { x: -5.5, z: 4, w: 0.9, d: 0.9, h: 7, kind: 'pillar' }, { x: 5.5, z: 4, w: 0.9, d: 0.9, h: 7, kind: 'pillar' },
    // гермодверь (проём закрыт) и пульт с рычагом
    { x: 0, z: -10.6, w: 7, d: 0.8, h: 6.5, kind: 'door' }, { x: 4.6, z: -9.8, w: 1.1, d: 0.7, h: 1.2, kind: 'console' },
    // ящики-укрытия
    { x: -6.6, z: -6.2, w: 1.2, d: 0.8, h: 1.1, kind: 'crate' }, { x: -5.4, z: -6.9, w: 1.0, d: 0.6, h: 0.6, kind: 'crate' },
    { x: 7.2, z: -7.4, w: 1.6, d: 1.6, h: 0.9, kind: 'crate' }, { x: -9, z: 2, w: 1.2, d: 1.2, h: 1.0, kind: 'crate' },
    { x: 10, z: 5, w: 2.0, d: 1.0, h: 0.8, kind: 'crate' }, { x: -12, z: -3, w: 1.0, d: 2.4, h: 1.2, kind: 'crate' },
  ] as Box[],
};
