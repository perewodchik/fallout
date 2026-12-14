// Общие константы клиента и сервера. См. docs/03-networking.md
export const PORT = 7777;
export const ROOM = 'world';
export const MAX_PLAYERS = 4;           // эталон — дуэт, максимум 4
export const SERVER_HZ = 30;            // тик симуляции сервера
export const INPUT_HZ = 60;             // шаг ввода/предсказания клиента
export const INPUT_DT = 1 / INPUT_HZ;
export const SNAP_HZ = 20;              // снимки сервер → клиенты
export const INTERP_DELAY_MS = 100;     // буфер интерполяции чужих игроков
export const MAX_INPUTS_PER_TICK = 4;   // защита от «ускорения» пачкой вводов
export const PLAYER_COLORS = ['#e8b83a', '#58d4ff', '#e8662b', '#7cdb4a'];
