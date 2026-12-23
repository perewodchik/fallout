// Склейка кадров в один лист: node tools/sheet.mjs лист.jpg ширина_кадра кадр1.jpg кадр2.jpg …  (по два в ряд)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const [out, w, ...files] = process.argv.slice(2), W = +w;
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: W * 2, height: 400 } });
await p.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap">${files.map(f => `<img style="width:${W}px" src="data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}">`).join('')}`);
await p.waitForFunction(() => [...document.images].every(i => i.complete));
await p.screenshot({ path: out, type: 'jpeg', quality: 80, fullPage: true }); await b.close();
