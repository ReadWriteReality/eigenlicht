// dump.mjs: the linear light of a few framings as raw floats, so that curves can be tried in numpy without rendering again.
// node trace/lens/dump.mjs --views hero,ring --size 1080x1350 [--mods skin,jewel,lace] [--set '{...}'] [--out tag]   -> work/lens/<tag>_<view>.{rgba,aux}.f32 + .json
import { start, ROOT } from '../../tools/node.mjs'; import { VIEWS } from '../../tools/views.mjs'; import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const names = arg('views', 'hero').split(','), [w, h] = arg('size', '1080x1350').split('x').map(Number), tag = arg('out', 'a'), set = JSON.parse(arg('set', '{}')), mods = arg('mods', 'skin,jewel,lace,pane,air').split(',');
const { E, gpu } = await start({ size: [w, h], quality: { eyeRes: [432, 540] }, modules: await Promise.all(mods.map(async (m) => (await import(`../../src/modules/${m}.js`)).default)) });
const base = { time: 0, morph: 1, skinOn: 1, glassOn: 0, key: [0, 0, 0.35, 0], keyCol: [1, 1, 1, 0.3], picOn: 1, closed: 1, seed: 0, rate: 1, keep: 0 };
for (const n of names) { const { view, settle = 1, ...o } = VIEWS[n], s = { ...base, ...o, ...set }; E.view = view;
  const lf = `${ROOT}/work/lamp_${s.time.toFixed(2)}.f32`; if (settle && existsSync(lf)) E.setLamp(new Float32Array(readFileSync(lf).buffer.slice(0))); else if (!settle) E.setLamp(new Float32Array(1600));
  const t = performance.now(); for (let i = 0; i < 2; i++) E.turn(s); await gpu.settled(); const l = await E.readLamp();
  const c = await E.viewT.colors[0].readFloats({ mipLevel: 0, region: 'all' }), a = await E.viewT.colors[1].readFloats({ mipLevel: 0, region: 'all' }), p = await E.pic0.color.readFloats({ mipLevel: 0, region: 'all' }), f = `${ROOT}/work/lens/${tag}_${n}`;
  writeFileSync(f + '.rgba.f32', Buffer.from(c.buffer, c.byteOffset, c.byteLength)); writeFileSync(f + '.aux.f32', Buffer.from(a.buffer, a.byteOffset, a.byteLength)); writeFileSync(f + '.pic0.f32', Buffer.from(p.buffer, p.byteOffset, p.byteLength));
  for (const [k, t2] of [['rgba', E.viewT.colors[0]], ['aux', E.viewT.colors[1]], ['pic0', E.pic0.color], ['fl', E.fluence]]) { const q = await t2.read({ mipLevel: 0, region: 'all' }); writeFileSync(`${f}.${k}.f16`, q); }      // raw halves for bench.mjs
  writeFileSync(f + '.json', JSON.stringify({ w, h, gain: [...l.slice(720, 723)], mul: [...l.slice(724, 727)], cam: E.viewCam, rgba: c.length / w / h, aux: a.length / w / h, pic0: p.length }));
  console.log(n, Math.round(performance.now() - t), 'ms', 'gain', [...l.slice(720, 723)].map((x) => x.toFixed(4)).join(' ')); }
gpu.dispose(); process.exit(0);
