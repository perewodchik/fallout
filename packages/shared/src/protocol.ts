// Сообщения клиент ↔ сервер (Colyseus сам упаковывает в msgpack). См. docs/03-networking.md
import type { Input } from './movement.ts';
export type Anim = 'idle' | 'walk' | 'run' | 'crouch' | 'jump';
/** Клиент → сервер */
export interface MsgInputs { inputs: Input[] }               // 'in' — пачка вводов за кадр
export interface MsgPing { t: number }                        // 'ping'
/** Сервер → клиент */
export interface MsgHello { id: string; color: string; name: string; urls: string[]; code: string }   // 'hello'
/** 'snap': t — тик сервера; acks — последний применённый seq по игрокам;
 *  p — [id, x, y, z, yaw, anim, имя, цвет, vx, vy, vz, на земле] (скорости нужны клиенту для сверки предсказания) */
export type SnapPlayer = [string, number, number, number, number, Anim, string, string, number, number, number, 0 | 1];
export interface MsgSnap { t: number; acks: Record<string, number>; p: SnapPlayer[] }
export interface MsgPong { t: number; st: number }           // 'pong'
export const animOf = (vx: number, vz: number, ground: boolean, crouch: boolean): Anim => {
  if (!ground) return 'jump'; const s = Math.hypot(vx, vz); if (crouch) return 'crouch'; return s > 4.5 ? 'run' : s > 0.3 ? 'walk' : 'idle';
};
