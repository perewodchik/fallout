// Озвучка: папка «озвучка» в корне проекта. Положили файл с кодом реплики (shpak-003.mp3) — игра играет его сама,
// без сборки и перезапуска. Коды реплик — озвучка/реплики.json, их пишет `npm run voice` (apps/server/tools/voice-script.mts)
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initKlodVoice, streamVoice, synthesizeKlod, synthesizeVoice } from './KlodVoice.ts';

export interface VoiceLine { who: string; text: string; keys: string[] }
export const VOICE_DIR = process.env.VOICE_DIR || fileURLToPath(new URL('../../../озвучка', import.meta.url));
const EXT = /\.(mp3|wav|ogg|opus|m4a|aac|flac|webm)$/i;
/** Код реплики из имени файла: «shpak-003.mp3», «Shpak-003 (2).wav» и «shpak-003_дубль.mp3» — одно и то же */
export const codeOf = (file: string) => EXT.test(file) ? /^([a-z0-9]+(?:-[a-z0-9]+)*-\d{3})(?!\d)/i.exec(file)?.[1].toLowerCase() ?? '' : '';
/** Все записи в папке и подпапках: код → файл. Дублей несколько — берётся самый новый */
export function scanVoice(dir = VOICE_DIR) {
  const out = new Map<string, { file: string; at: number }>(), odd: string[] = [];
  const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) { walk(p); continue; } if (!EXT.test(e.name)) continue;
    const code = codeOf(e.name), st = statSync(p); if (!code) { odd.push(p); continue; } if (!st.size) continue; const was = out.get(code); if (!was || st.mtimeMs > was.at) out.set(code, { file: p, at: st.mtimeMs }); } };
  if (existsSync(dir)) walk(dir); return { files: out, odd };
}
export function readLines(dir = VOICE_DIR): Record<string, VoiceLine> { try { return JSON.parse(readFileSync(join(dir, 'реплики.json'), 'utf8')); } catch { return {}; } }
/** Для страницы: ключ реплики → адрес записи. Метка времени в адресе — чтобы перезаписанный файл не брался из памяти браузера */
export function voiceIndex(dir = VOICE_DIR): Record<string, string> {
  const { files } = scanVoice(dir), lines = readLines(dir), out: Record<string, string> = {};
  for (const [code, f] of files) for (const k of lines[code]?.keys ?? []) out[k] = `${code}?v=${Math.round(f.at)}`;
  return out;
}
/** Адреса /voice/index.json, /voice/say, /voice/klod и /voice/<код> */
export function serveVoice(app: any) {
  initKlodVoice();
  app.get('/voice/index.json', (_q: any, res: any) => { res.set('Cache-Control', 'no-store'); try { res.json(voiceIndex()); } catch (e) { console.warn('озвучка: папка не прочиталась', e); res.json({}); } });
  app.get('/voice/stream', async (q: any, res: any) => {
    const who = typeof q.query?.who === 'string' ? q.query.who.slice(0, 120) : '';
    const text = typeof q.query?.t === 'string' ? q.query.t : '';
    if (!text.trim()) { res.status(400).end(); return; }
    let headersSent = false;
    let closed = false;
    res.on('close', () => { closed = true; });
    const r = await streamVoice(who || 'Житель', text, (pcm) => {
      if (closed) return;
      if (!headersSent) {
        headersSent = true;
        res.set({ 'Content-Type': 'application/octet-stream', 'X-Voice-Stream': 'pcm16-24k', 'Cache-Control': 'no-store' });
        res.flushHeaders?.();
      }
      res.write(pcm);
    });
    if (closed) return;
    if (headersSent) { res.end(); return; }
    if (!r.cached) { res.status(503).end(); return; }
    res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'public, max-age=3600' });
    res.send(r.cached);
  });
  app.get('/voice/say', async (q: any, res: any) => {
    const who = typeof q.query?.who === 'string' ? q.query.who.slice(0, 120) : '';
    const text = typeof q.query?.t === 'string' ? q.query.t : '';
    if (!text.trim()) { res.status(400).end(); return; }
    const wav = await synthesizeVoice(who || 'Житель', text);
    if (!wav) { res.status(503).end(); return; }
    res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'public, max-age=3600' });
    res.send(wav);
  });
  app.get('/voice/klod', async (q: any, res: any) => {
    const text = typeof q.query?.t === 'string' ? q.query.t : '';
    if (!text.trim()) { res.status(400).end(); return; }
    const wav = await synthesizeKlod(text);
    if (!wav) { res.status(503).end(); return; }
    res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'public, max-age=3600' });
    res.send(wav);
  });
  app.get('/voice/:code', (q: any, res: any) => { const f = scanVoice().files.get(String(q.params.code).toLowerCase()); if (!f) { res.status(404).end(); return; } res.sendFile(f.file, { dotfiles: 'allow' }); });
}
