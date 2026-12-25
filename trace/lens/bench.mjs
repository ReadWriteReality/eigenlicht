// bench.mjs: the lens alone, on light dumped by dump.mjs. No scene, no other module, two seconds a run.
// node trace/lens/bench.mjs --src a_hero --out name --set '{...}' [--size 540x675] [--jobs file.json] [--mod path]     jobs: [{out, src?, size?, set?, raw?}]
import * as V from 'vgpu/node'; import { device, shader as inPlace, ROOT } from '../../tools/node.mjs'; import { resolveShader } from '@vgpu/wgsl/runtime'; import { prepareShader } from '@vgpu/wgsl/prepare'; import { P, D } from '../../src/params.js'; import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import sharp from 'sharp'; import path from 'node:path';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const mod = path.resolve(arg('mod', ROOT + '/trace/lens/lens_dev.js')), W = ROOT + '/work/lens/';
const jobs = arg('jobs', null) ? JSON.parse(readFileSync(arg('jobs'), 'utf8')) : [{ out: arg('out', 'bench'), src: arg('src', 'a_hero'), size: arg('size', null), set: JSON.parse(arg('set', '{}')) }];
const own = (n) => `${ROOT}/work/lens/wgsl/${n}.wgsl`, shader = async (n) => existsSync(own(n)) ? prepareShader(await resolveShader({ entry: own(n) }), own(n)) : inPlace(n);      // the working copies, not what the others are rendering through
const gpu = await device(); gpu.onError?.((e) => console.error('[gpu]', String(e?.message ?? e).slice(0, 1500))); const dev = gpu.gpu;
const tex = (file, w, h, format, bpp) => { const t = V.texture(gpu, { kind: '2d', size: [w, h], format, usage: ['copy_dst', 'copy_src', 'texture_binding'] }); if (file) dev.queue.writeTexture({ texture: t.gpu }, readFileSync(file), { bytesPerRow: w * bpp }, [w, h]); return t; };
const S = { lin: V.sampler(gpu, { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' }), rep: V.sampler(gpu, { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' }) };
const worlds = new Map(), world = async (src) => { if (worlds.has(src)) return worlds.get(src); const j = JSON.parse(readFileSync(W + src + '.json', 'utf8')), lamp = V.storage(gpu, 400 * 16, 'read-write'), l = new Float32Array(1600); l.set([...j.gain, 0], 720); l.set([...j.mul, 0], 724); lamp.write(l);
  const c = tex(W + src + '.rgba.f16', j.w, j.h, 'rgba16float', 8), a = tex(W + src + '.aux.f16', j.w, j.h, 'rg16float', 4), p = tex(W + src + '.pic0.f16', 432, 540, 'rgba16float', 8), fl = tex(existsSync(W + src + '.fl.f16') ? W + src + '.fl.f16' : null, 512, 512, 'rgba16float', 8);
  const mine = j.own ?? !/hero|alive|pixel|flat|half/.test(src);
  const E = { V, gpu, dev, P, D, R: { lamp }, S, maps: {}, viewT: { size: [j.w, j.h], color: c, colors: [c, a] }, pic0: { size: [432, 540], color: p }, fluence: fl, airN: 512, shader, view: mine ? {} : null, viewCam: j.cam, quality: {}, state: { time: 0, exposure: 0.92, win: [0, 0, 12], onPane: 0, haze: existsSync(W + src + '.fl.f16') ? 1 : 0, dive: 0, diveAt: [0.755, 0.41], fade: 1, grain: 1, focus: null, aperture: 0, ...(j.state ?? {}) } };
  E.lens = await (await import(mod)).default(E); worlds.set(src, E); return E; };
for (const q of jobs) { const E = await world(q.src ?? 'a_hero'), [w, h] = (q.size ? q.size.split('x').map(Number) : E.viewT.size), t = V.target(gpu, { size: [w, h], format: q.raw ? 'rgba32float' : (q.format ?? 'rgba8unorm') }), t0 = performance.now();
  V.frame(gpu, (f) => { E.lens.update?.(E.state.time, E.state, E.viewCam); E.lens.present(f, t, { ...(q.set ?? {}), ...(q.raw ? { raw: 1 } : {}) }); }); await gpu.settled();
  if (q.raw) { const px = await t.color.readFloats({ mipLevel: 0, region: 'all' }); writeFileSync(`${W}${q.out}.raw.f32`, Buffer.from(px.buffer, px.byteOffset, px.byteLength)); console.log(q.out, 'raw', w, h, Math.round(performance.now() - t0), 'ms'); }
  else { const px = await t.color.read({ mipLevel: 0, region: 'all' }); await sharp(Buffer.from(px.buffer, px.byteOffset, px.byteLength), { raw: { width: w, height: h, channels: 4 } }).removeAlpha().png().toFile(`${ROOT}/shots/${q.out}.png`); console.log(q.out, w, h, Math.round(performance.now() - t0), 'ms'); }
  t.destroy?.(); }
gpu.dispose(); process.exit(0);
