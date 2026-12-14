// Общие константы клиента и сервера. См. docs/03-networking.md
export const PORT = 7777;
export const ROOM = 'world';
export const MAX_PLAYERS = 4;           // эталон — дуэт, максимум 4
export const SERVER_HZ = 30;            // тик симуляции сервера
export const INPUT_HZ = 60;             // шаг ввода/предсказания клиента
export const INPUT_DT = 1 / INPUT_HZ;
export const SNAP_HZ = 30;              // снимки сервер → клиенты
export const INTERP_DELAY_MS = 80;      // буфер интерполяции чужих — наименьший; на неровной сети клиент сам растит его до INTERP_MAX_MS
export const INTERP_MAX_MS = 260;
export const MAX_INPUTS_PER_TICK = 4;   // защита от «ускорения» пачкой вводов
