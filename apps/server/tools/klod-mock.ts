// Проверка связки с настоящей программой Claude Code без входа и без траты лимита: вместо Anthropic — подставной сервер на этом ПК.
//   npx tsx apps/server/tools/klod-mock.ts
import { createServer } from 'node:http';
import { KlodMind } from '../src/KlodMind.ts';
const reqs: any[] = [];
const srv = createServer((q, res) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  if (!q.url?.startsWith('/v1/messages') || q.url.includes('count_tokens')) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{}'); return; }
  const r = JSON.parse(b); reqs.push(r); const tool = (r.tools ?? []).find((t: any) => t.name === 'StructuredOutput'), answered = JSON.stringify(r.messages.at(-1)).includes('tool_result');
  const out = { say: `Ход ${reqs.length}`, do: [{ act: 'follow', target: 'p1' }] }, use = tool && !answered;
  res.writeHead(200, { 'content-type': 'text/event-stream' }); const ev = (type: string, d: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
  ev('message_start', { message: { id: 'msg_' + reqs.length, type: 'message', role: 'assistant', model: r.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } });
  ev('content_block_start', { index: 0, content_block: use ? { type: 'tool_use', id: 'toolu_' + reqs.length, name: tool.name, input: {} } : { type: 'text', text: '' } });
  ev('content_block_delta', { index: 0, delta: use ? { type: 'input_json_delta', partial_json: JSON.stringify(out) } : { type: 'text_delta', text: tool ? 'ok' : JSON.stringify(out) } });
  ev('content_block_stop', { index: 0 }); ev('message_delta', { delta: { stop_reason: use ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 20 } }); ev('message_stop', {}); res.end(); }); });
await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok)); const port = (srv.address() as any).port;
const mind = new KlodMind(() => ['Вася боится радтараканов'], () => {}, { ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`, ANTHROPIC_API_KEY: 'test-local-mock', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' });
for (const s of ['первый', 'второй']) { const t = Date.now(), r = await mind.ask(`<world/>\n<speech speaker="Вася">${s}</speech>`); console.log(s, Date.now() - t, 'мс', JSON.stringify(r), mind.state); }
const a = reqs[0]; console.log('запросов', reqs.length, '| модель', a?.model, '| effort', JSON.stringify(a?.output_config), '| инструменты', a?.tools?.map((t: any) => t.name), '| система', JSON.stringify(a?.system).length, 'симв., память', JSON.stringify(a?.system).includes('радтаракан'), '| весь запрос', JSON.stringify(a).length);
console.log('лишнее:', JSON.stringify(a?.messages).slice(0, 700)); mind.stop(); srv.close(); process.exit(0);
