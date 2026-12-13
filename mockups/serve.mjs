// Мини-сервер без зависимостей: node mockups/serve.mjs  → http://localhost:8080
// Слушает 0.0.0.0, поэтому напарник в той же Wi-Fi сети тоже может открыть http://<ваш-IP>:8080
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 8080);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.hdr': 'application/octet-stream', '.json': 'application/json' };

// ИИ-напарник Клод: прокси к Claude API (ключ только здесь). Без ключа браузер включает запасной режим.
let klod = null;
const klodMod = () => (klod ??= import('./klod/brain.mjs'));
async function klodRoute(req, res, p) {
  const k = await klodMod();
  if (p === '/api/klod/status') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(await k.checkStatus())); return; }
  let body = ''; for await (const ch of req) body += ch;
  const { messages, effort, context } = JSON.parse(body || '{}');
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const ac = new AbortController(); req.on('close', () => ac.abort());
  const send = ev => res.write(`data: ${JSON.stringify(ev)}\n\n`);
  try { await k.step(messages, { effort, context, send, signal: ac.signal }); }
  catch (e) { if (!ac.signal.aborted) { console.error('[klod]', e?.status ?? '', e?.message); send({ type: 'error', status: e?.status ?? 0, message: String(e?.message || e) }); } }
  res.end();
}

createServer(async (req, res) => {
  try {
    const path0 = new URL(req.url, 'http://x').pathname;
    if (path0.startsWith('/api/klod')) return await klodRoute(req, res, path0);
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(root, p));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    await stat(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end('not found'); }
}).listen(port, '0.0.0.0', () => {
  const ips = Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log(`Макет: http://localhost:${port}`);
  klodMod().then(k => k.checkStatus()).then(st => console.log(st.online ? `Клод: онлайн (${st.model})` : `Клод: запасной режим — ${st.reason}`));
  ips.forEach(ip => console.log(`В локальной сети: http://${ip}:${port}`));
});
