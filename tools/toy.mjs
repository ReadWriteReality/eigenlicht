// toy.mjs: the toy in Chrome, its clock stepped by hand. Writes shots/toy_*.png
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs'; import { serve } from './serve.mjs'; import { writeFileSync } from 'node:fs';
const port = 8700 + (process.pid % 90), srv = await serve(port), b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--headless=new', '--no-sandbox', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-webgpu-adapter=swiftshader', '--disable-gpu-sandbox', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(); p.on('console', (m) => { const s = m.text(); if (!/ERR_TUNNEL|404/.test(s)) console.log(m.type(), s.slice(0, 600)); }); p.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack).slice(0, 600)));
await p.goto(`http://localhost:${port}/?quick`); for (let i = 0; i < 900 && !(await p.evaluate('!!(window.__ready || window.__err)')); i++) await p.waitForTimeout(200);
const shot = async (n, js) => { const T = Date.now(), u = await p.evaluate(`(async () => { ${js} })()`); writeFileSync(`shots/toy_${n}.png`, Buffer.from(u.split(',')[1], 'base64')); await p.screenshot({ path: `shots/toy_${n}_page.png` }); console.log(n, ((Date.now() - T) / 1000).toFixed(0) + ' s', JSON.stringify(await p.evaluate('[document.getElementById("line").textContent, document.getElementById("small").textContent, window.__err ?? null]'))); };
const at = (type, u, v) => `{ const r = document.getElementById('stage').getBoundingClientRect(); document.getElementById('stage').dispatchEvent(new PointerEvent('${type}', { clientX: r.left + r.width * ${u}, clientY: r.top + r.height * ${v}, pointerId: 5, bubbles: true, cancelable: true })); }`;
await shot('1_start', `document.getElementById('bPlay').click(); return window.__toy(2, 0.2);`);
await shot('2_finger', `${at('pointerdown', 0.30, 0.62)} return window.__toy(4, 0.06);`);
await shot('3_letgo', `${at('pointerup', 0.30, 0.62)} return window.__toy(9, 0.1);`);
await shot("4_settle", `return window.__toy(6, 0.3);`);
await b.close(); srv.close(); process.exit(0);
