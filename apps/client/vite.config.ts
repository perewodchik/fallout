import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Dev: vite на :5173, сервер игры на :7777 (клиент сам подключается к нему). Сборка кладётся в dist и раздаётся сервером хоста.
export default defineConfig({ plugins: [react()], server: { host: true, port: 5173, proxy: { '/voice': 'http://localhost:7777', '/api': 'http://localhost:7777' } }, build: { target: 'es2022', chunkSizeWarningLimit: 2000 } });
