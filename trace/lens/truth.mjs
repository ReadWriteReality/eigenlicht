// truth.mjs: what a real thin lens would see: the scene rendered from N points of the pupil and averaged. The yardstick for lens_dof.wgsl.
// node trace/lens/truth.mjs --view ring --size 1080x1350 --aperture 0.3 --n 64 --focus 326 --out t_ring     (writes the pinhole picture in dump.mjs format too)
import { start, ROOT, device, shader, json, image } from '../../tools/node.mjs'; import { VIEWS } from '../../tools/views.mjs'; import { look } from '../../src/mat.js'; import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const n = arg('view', 'ring'), [w, h] = arg('size', '1080x1350').split('x').map(Number), N = +arg('n', 64), a = +arg('aperture', 0.3), out = arg('out', 't_' + n);
// the lace of 25 Dec blends its distance with MAX: loose threads then carry the distance of what lies behind them. For the yardstick they get their own, as CONTRACT 3 says (premixed by coverage)
import * as V from 'vgpu/node'; import { resolveShader } from '@vgpu/wgsl/runtime'; import { prepareShader } from '@vgpu/wgsl/prepare'; import { createEngine } from '../../src/engine.js';
const T = ROOT + '/work/lens/', lw = readFileSync(ROOT + '/src/wgsl/lace.wgsl', 'utf8').replace(/far \* smoothstep\(0\.0, 0\.12, alpha\)/, 'far').replaceAll('"./', `"${ROOT}/src/wgsl/`), lj = readFileSync(ROOT + '/src/modules/lace.js', 'utf8').replace(/\{ blend: \{ color: MAX, alpha: MAX \} \}/, "{ blend: 'alpha' }");
for (const f of lw.matchAll(/"(\/[^"]+)"/g)) f; const rel = lw.replace(/"\/home[^"]*\/src\/wgsl\//g, '"../../src/wgsl/'); writeFileSync(T + 'lace_true.wgsl', rel); writeFileSync(T + 'lace_true.mjs', lj);
const sh2 = async (nm) => nm === 'lace' ? prepareShader(await resolveShader({ entry: T + 'lace_true.wgsl' }), T + 'lace_true.wgsl') : shader(nm);
const gpu = await device(); gpu.onError?.((e) => console.error('[gpu]', String(e?.message ?? e).slice(0, 600))); const mods = [(await import('../../src/modules/skin.js')).default, (await import('../../src/modules/jewel.js')).default, (await import(T + 'lace_true.mjs')).default];
const E = await createEngine({ V, gpu, shader: sh2, json, image, size: [w, h], quality: { eyeRes: [432, 540] }, modules: mods }), { view, settle, ...o } = VIEWS[n], s = { time: 0, morph: 1, skinOn: 1, glassOn: 0, key: [0, 0, 0.35, 0], keyCol: [1, 1, 1, 0.3], picOn: 1, closed: 1, seed: 0, rate: 1, keep: 0, ...o };
const lf = `${ROOT}/work/lamp_${s.time.toFixed(2)}.f32`; if (existsSync(lf)) E.setLamp(new Float32Array(readFileSync(lf).buffer.slice(0)));
const f = +arg('focus', Math.hypot(...view.eye.map((v, i) => v - view.at[i]))), th = Math.tan((view.fov ?? 20) * Math.PI / 360), R = a * f * th, b = look(view.eye, view.at), W = `${ROOT}/work/lens/${out}`, asp = w / h;
E.view = view; for (let i = 0; i < 2; i++) E.turn(s); await gpu.settled(); const l = await E.readLamp();
const bytes = async (t, file) => { const c = await t.readFloats({ mipLevel: 0, region: 'all' }); writeFileSync(W + file, Buffer.from(c.buffer, c.byteOffset, c.byteLength)); return c; };
await bytes(E.viewT.colors[0], '.rgba.f32'); await bytes(E.viewT.colors[1], '.aux.f32'); await bytes(E.pic0.color, '.pic0.f32'); writeFileSync(W + '.json', JSON.stringify({ w, h, gain: [...l.slice(720, 723)], mul: [...l.slice(724, 727)], cam: E.viewCam, focus: f, aperture: a }));
const acc = new Float64Array(w * h * 3), t0 = performance.now();
for (let k = 0; k < N; k++) { const r = R * Math.sqrt((k + 0.5) / N), q = k * 2.399963, dx = r * Math.cos(q), dy = r * Math.sin(q), mv = (p) => p.map((v, i) => v + b.right[i] * dx + b.up[i] * dy);
  E.view = { ...view, eye: mv(view.eye), at: mv(view.at), shift: [-dx / (f * th * asp), -dy / (f * th)] }; E.setLamp(l); E.turn(s); await gpu.settled(); const c = await E.viewT.colors[0].readFloats({ mipLevel: 0, region: 'all' }); for (let i = 0, j = 0; i < c.length; i += 4, j += 3) { acc[j] += c[i]; acc[j + 1] += c[i + 1]; acc[j + 2] += c[i + 2]; }
  if (k % 16 === 15) console.log(k + 1, 'of', N, Math.round((performance.now() - t0) / 1000), 's'); }
const o32 = new Float32Array(acc.length); for (let i = 0; i < acc.length; i++) o32[i] = acc[i] / N; writeFileSync(W + '.truth.f32', Buffer.from(o32.buffer)); console.log('done', W); gpu.dispose(); process.exit(0);
