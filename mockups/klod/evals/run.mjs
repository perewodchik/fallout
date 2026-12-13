// Прогон сценариев качества Клода.
//   node klod/evals/run.mjs                 — показать сценарии и оценку стоимости (без вызовов API)
//   node klod/evals/run.mjs --yes           — прогнать через Claude API (тратит деньги: ~$0.02 за сценарий на claude-opus-5-5)
//   ANTHROPIC_BASE_URL=http://localhost:8099 ANTHROPIC_API_KEY=x node klod/evals/run.mjs --yes   — проверка связки на подставном API
//   --only base-tower,attack-left           — выбрать сценарии
import { CASES } from './cases.mjs';
import { step, MODEL } from '../brain.mjs';
const arg = k => process.argv.includes('--' + k), val = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const only = val('only')?.split(',');
const cases = CASES.filter(c => !only || only.includes(c.id));
const match = (v, want) => typeof want === 'function' ? want(v) : want instanceof RegExp ? want.test(String(v)) : String(v) === String(want);
const hit = (call, spec) => call.name === spec.name && Object.entries(spec.args || {}).every(([k, w]) => match(call.input?.[k], w));

if (!arg('yes')) {
  console.log(`Сценариев: ${cases.length}. Модель: ${MODEL}. Оценка: ~$${(cases.length * 0.02).toFixed(2)} за прогон.`);
  for (const c of cases) console.log(`  ${c.id.padEnd(18)} [${c.ctx}] «${c.say}»`);
  console.log('\nЗапуск с вызовами API: добавьте --yes');
  process.exit(0);
}
let pass = 0, usd = 0;
for (const c of cases) {
  const messages = [{ role: 'user', content: `<speech speaker="${c.who || 'Вася'}">${c.say}</speech>` }, { role: 'system', content: c.snap }];
  let msg = null, text = '';
  try { await step(messages, { effort: c.ctx === 'base' ? 'medium' : 'low', context: c.ctx, send: ev => { if (ev.type === 'message') msg = ev; if (ev.type === 'text') text += ev.delta; } }); }
  catch (e) { console.log(`✖ ${c.id}: ошибка API ${e?.status ?? ''} ${e?.message}`); continue; }
  const calls = (msg?.content || []).filter(b => b.type === 'tool_use');
  const u = msg?.usage || {}; usd += ((u.input_tokens || 0) * 4 + (u.output_tokens || 0) * 20 + (u.cache_read_input_tokens || 0) * 0.2 + (u.cache_creation_input_tokens || 0) * 5) / 1e6;
  const problems = [];
  for (const alts of c.expect || []) if (!alts.some(spec => calls.some(call => hit(call, spec)))) problems.push(`нет ${alts.map(a => a.name).join(' / ')}`);
  for (const spec of c.forbid || []) if (calls.some(call => hit(call, spec))) problems.push(`запрещено ${spec.name}`);
  if (c.noTools && calls.length) problems.push('лишние инструменты');
  if (msg?.stop_reason === 'refusal') problems.push('отказ модели');
  const ok = !problems.length; pass += ok;
  console.log(`${ok ? '✔' : '✖'} ${c.id.padEnd(18)} ${calls.map(x => `${x.name}(${JSON.stringify(x.input)})`).join(' ') || (text ? `«${text.slice(0, 60)}»` : '—')}${ok ? '' : '  ← ' + problems.join('; ')}`);
}
console.log(`\nИтог: ${pass}/${cases.length} (${Math.round(100 * pass / cases.length)}%) · стоимость ≈ $${usd.toFixed(3)} · модель ${MODEL}`);
