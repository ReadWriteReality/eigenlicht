// engine.js: one frame = move the hand, multiply light by matrix, look, and let what was seen be the next light.
import { P, D } from './params.js';
import { openGeo, openLight, b64 } from './data.js';
import { camera, look, perspective, mul } from './mat.js';
const ST = ['copy_dst', 'texture_binding'];
export async function createEngine({ V, gpu, shader, json, image, size, quality = {}, modules = [], onStage = () => {} }) {
  const dev = gpu.gpu, Q = { msaa: true, eyeRes: P.EYE_RES, hq: false, ...quality };
  const { draw, compute, effect, target, texture, storage, uniforms, sampler, geometry } = V;
  onStage('geometry'); const geo = await openGeo(await json('geo')), M = geo.meta; onStage('light'); const light = await openLight(await json('light')); const flat = await json('flat');
  // ---- animated points: pack the modes for the GPU
  const pools = {}; let words = 0; for (const [n, p] of Object.entries(M.pools)) { const pr = 2 + (3 * p.rank) / 2, nr = Math.ceil(3 * (p.nrank + 1) / 4); pools[n] = { ...p, bits: words, stride: pr + nr, nofs: pr }; words += p.count * (pr + nr); }
  const bits = new Uint32Array(words), bytes = new Uint8Array(bits.buffer);
  for (const [n, p] of Object.entries(pools)) { const m = geo.get(n + '.m'), b = geo.get(n + '.b'), nm = geo.get(n + '.nm'), nb = geo.get(n + '.nb'), R3 = 3 * p.rank, N3 = 3 * p.nrank; const sh = new Uint16Array(bits.buffer), bi = new Uint16Array(b.buffer, b.byteOffset, b.length);
    for (let v = 0; v < p.count; v++) { const o = p.bits + v * p.stride; bits[o] = m[3 * v] | (m[3 * v + 1] << 16); bits[o + 1] = m[3 * v + 2]; const h = 2 * (o + 2); for (let i = 0; i < R3; i++) sh[h + i] = bi[v * R3 + i]; const q = 4 * (o + p.nofs); for (let i = 0; i < 3; i++) bytes[q + i] = nm[3 * v + i]; for (let i = 0; i < N3; i++) bytes[q + 3 + i] = nb[v * N3 + i]; } }
  const buf = (data, access = 'read') => { const s = storage(gpu, Math.max(16, Math.ceil(data.byteLength / 16) * 16), access); s.write(data); return s; };
  const R = { bits: buf(bits), vtx: storage(gpu, M.verts * 16, 'read-write'), lit: storage(gpu, light.rows * 16, 'read-write'), coef: buf(light.coef), scale: buf(light.scale), basis: buf(light.basis), w: storage(gpu, 64 * 16, 'read-write'), lamp: storage(gpu, 560 * 16, 'read-write'), tmp: storage(gpu, 540 * 16, 'read-write') };
  R.lamp.write(new Float32Array(2240).fill(1e-6)); geo.bits = null;
  // ---- pictures
  const S = { lin: sampler(gpu, { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' }), rep: sampler(gpu, { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' }), aniso: sampler(gpu, { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 12, addressModeU: 'repeat' }), cmp: sampler(gpu, { compare: 'less', minFilter: 'linear', magFilter: 'linear' }) };
  const upload = (im, format = 'rgba8unorm') => { const t = texture(gpu, { kind: '2d', size: [im.width, im.height], format, usage: ['copy_dst', 'texture_binding', 'render_attachment'] }); if (im.bitmap) dev.queue.copyExternalImageToTexture({ source: im.bitmap }, { texture: t.gpu }, [im.width, im.height]); else dev.queue.writeTexture({ texture: t.gpu }, im.data, { bytesPerRow: im.width * 4 }, [im.width, im.height]); return t; };
  const mapsFx = await shader('maps'), chain = (src, w, h, first, format) => { // build a mip chain with plain render passes
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1, t = texture(gpu, { kind: '2d', size: [w, h], format, mipLevelCount: levels, usage: ['texture_binding', 'copy_dst', 'copy_src', 'render_attachment'] }); let from = src;
    for (let l = 0; l < levels; l++) { const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), tg = target(gpu, { size: [lw, lh], format }); const e = effect(gpu, mapsFx, { set: { m: { first: l === 0 ? (first ? 1 : 2) : 0, pad: 0 }, src: from } }); e.draw(tg); const enc = dev.createCommandEncoder(); enc.copyTextureToTexture({ texture: tg.color.gpu }, { texture: t.gpu, mipLevel: l }, [lw, lh]); dev.queue.submit([enc.finish()]); from = tg; } return t; };
  onStage('lace'); const maps = {}; const hq = Q.hq ? '_hq' : '';
  for (const [k, n] of [['dorsal', 'lace_dorsal' + hq], ['palmar', 'lace_palmar' + hq], ['ruffle', 'lace_ruffle'], ['band', 'lace_band']]) { const im = await image(n + '.webp'), s = upload(im); maps[k] = chain(s, im.width, im.height / 2, 1, 'rg8unorm'); }
  { const im = await image('skin.webp'), s = upload(im); maps.micro = chain(s, im.width, im.height, 0, 'rgba8unorm'); }
  const layers = [{ format: 'rgba16float' }, { format: 'rg16float' }], eyeT = target(gpu, { label: 'eye', size: Q.eyeRes, colors: layers, depth: true, msaa: Q.msaa }), pic0 = target(gpu, { label: 'picture', size: Q.eyeRes, format: 'rgba16float' }), PL = 8;
  const picture = texture(gpu, { kind: '2d', size: Q.eyeRes, format: 'rgba16float', mipLevelCount: PL, usage: ['texture_binding', 'copy_dst', 'copy_src'] }), half = []; for (let l = 1; l < PL; l++) half.push(target(gpu, { size: [Math.max(1, Q.eyeRes[0] >> l), Math.max(1, Q.eyeRes[1] >> l)], format: 'rgba16float' }));
  const airN = Q.airN ?? 512, fluence = texture(gpu, { kind: '2d', size: [airN, airN], format: 'rgba16float', usage: ['texture_binding', 'copy_dst', 'copy_src', 'storage_binding'], label: 'fluence' });   // the light in the air (or in the glass), written by the air module, read by lace, macro stage and lens
  const seedTex = texture(gpu, { kind: '2d', size: [216, 270], format: 'rgba16float', usage: ['texture_binding', 'copy_dst'] });
  const shadowT = target(gpu, { size: [1024, 1024], format: 'r8unorm', depth: 'depth32float' });
  const viewT = target(gpu, { label: 'view', size: size ?? Q.eyeRes, colors: layers, depth: true, msaa: Q.msaa });
  // ---- compute
  const poseSh = await shader('pose'); for (const [n, p] of Object.entries(pools)) p.job = compute(gpu, poseSh, { label: 'pose ' + n, set: { bits: R.bits, vtx: R.vtx } });
  const reduceSh = await shader('reduce'), jBlocks = compute(gpu, reduceSh, { entry: 'blocks', set: { picture: half[1], seedTex, tmp: R.tmp, lamp: R.lamp } }), jClose = compute(gpu, reduceSh, { entry: 'close', set: { lamp: R.lamp, tmp: R.tmp } });
  const jW = compute(gpu, await shader('weights'), { set: { basis: R.basis, lamp: R.lamp, w: R.w } }), jGlow = compute(gpu, await shader('glow'), { set: { coef: R.coef, scale: R.scale, w: R.w, lit: R.lit, n: [light.rows, 0, 0, 0] } });
  const copySh = await shader('copy'), halve = half.map((t, i) => effect(gpu, copySh, { set: { src: i ? half[i - 1] : pic0, lin: S.lin } })), fitSh = await shader('fit'), fit = effect(gpu, fitSh, { set: { src: eyeT, lin: S.lin } });
  // ---- shared uniform blocks
  const zero = [0, 0, 0, 0], camU = { eye: uniforms(gpu, camera({ eye: [0, 0, P.EYE.dist], at: [0, 0, 0] })), view: uniforms(gpu, camera({ eye: [0, 0, P.EYE.dist], at: [0, 0, 0] })) };
  const fl = (k) => [[...flat[k][0][0], ...flat[k][0][1]], [...flat[k][1], flat[k][2], 0]], [fd, fdt] = fl('D'), [fp, fpt] = fl('P');
  const state = { time: 0, morph: 1, skinOn: 1, glassOn: 0, key: [0, 0, 0.4, 0], keyCol: [1, 1, 1, 0.3], picOn: 1, exposure: 0.92, closed: 1, seed: 0, rate: 1, keep: 0, grab: 1, shadow: true,
    win: [0, 0, 12], onPane: 0, inGlass: 0, haze: 1, macro: 0, sub: 0.11,                       // the flatland stage
    dive: 0, diveAt: [0.5, 0.5], fade: 1, grain: 1, focus: null, aperture: 0 };              // the lens
  const scU = uniforms(gpu, { time: 0, morph: 1, skinOn: 1, glassOn: 0, pane: [D.hw, D.hh, P.Z0, P.GLASS], key: zero, keyCol: zero, flatD: fd, flatDt: fdt, flatP: fp, flatPt: fpt, picOn: 1, exposure: 1, closed: 1, spare: 0, tendons: zero, win: [0, 0, 12, 0], inGlass: 0, haze: 1, macro_: 0, sub_: 0.11 });
  const E = { V, gpu, dev, P, D, M, R, S, maps, geo, light, pools, camU, scU, state, eyeT, viewT, pic0, picture, half, shadowT, seedTex, fluence, airN, shader, quality: Q, image, json, upload, chain,
    shared: { cam: camU.view, sc: scU, vtx: R.vtx, lit: R.lit, lamp: R.lamp, picture, lin: S.lin, keyShadow: shadowT.depth, cmp: S.cmp, fluence },
    row: (pool, side = 0) => light.pools[pool][side] };
  /** set only the shared names this shader declares */
  E.bind = (d, sh, over = {}) => { const names = new Set(sh.reflection.bindings.map((b) => b.name)), s = {}; for (const [k, v] of Object.entries({ ...E.shared, ...over })) if (names.has(k)) s[k] = v; d.set(s); return d; };
  E.geometry = (name, extra = [], uv = true) => { const m = M.meshes[name]; if (!m) throw new Error('no mesh ' + name); const buffers = []; const pad4 = (a, w) => { const n = a.length / w, o = new Uint16Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) o[4 * i + c] = a[w * i + c]; return o; };
    if (m.vid) { buffers.push({ data: geo.get(name + '.v').map((v) => v + pools[m.pool].base), attributes: { vid: 'uint32' } }); if (uv) buffers.push({ data: geo.get(name + '.uv'), attributes: { uv: 'unorm16x2' } }); }
    for (const k of extra) { if (k === 'flat') { const has = /(skin|glove)[DP]$/.test(name), b = has ? b64(flat[/P$/.test(name) ? 'vP' : 'vD']) : new Uint8Array(m.verts * 4); buffers.push({ data: new Uint16Array(b.slice().buffer), attributes: { flat_: 'unorm16x2' } }); } else if (k === 'tan') { const t = geo.get(name + '.tan'), o = new Int8Array(t.length * 2); for (let i = 0; i < t.length / 2; i++) { o[4 * i] = t[2 * i]; o[4 * i + 1] = t[2 * i + 1]; } buffers.push({ data: o, stride: 4, attributes: { tan: 'snorm8x2' } }); } else if (k === 'position') buffers.push({ data: pad4(geo.get(name + '.p'), 3), attributes: { position: 'unorm16x4' } }); else if (k === 'normal') { const t = geo.get(name + '.n'), o = new Int8Array(t.length * 2); for (let i = 0; i < t.length / 2; i++) { o[4 * i] = t[2 * i]; o[4 * i + 1] = t[2 * i + 1]; } buffers.push({ data: o, stride: 4, attributes: { normal: 'snorm8x2' } }); } else buffers.push({ data: pad4(geo.get(name + '.' + k), m[k].dim), attributes: { [k]: 'unorm16x4' } }); }
    return geometry(gpu, { label: name, buffers, indices: new Uint32Array(geo.get(name + '.i')) }); };
  // ---- time
  const NK = M.keys, cat = (t) => { const k = ((t / P.LOOP) % 1 + 1) % 1 * NK, i = Math.floor(k), f = k - i, a = [-1, 0, 1, 2].map((d) => (i + d + NK) % NK), w = [0.5 * (-f + 2 * f * f - f ** 3), 0.5 * (2 - 5 * f * f + 3 * f ** 3), 0.5 * (f + 4 * f * f - 3 * f ** 3), 0.5 * (f ** 3 - f * f)]; return { i, f, a, w }; };
  E.cat = cat; E.weightsAt = (n, t) => { const { a, w } = cat(t), p = pools[n], o = new Float32Array(p.rank); for (let j = 0; j < p.rank; j++) for (let q = 0; q < 4; q++) o[j] += w[q] * p.w[a[q]][j]; return o; };
  const v4 = (a, n) => { const o = []; for (let i = 0; i < n; i++) o.push([a[4 * i] ?? 0, a[4 * i + 1] ?? 0, a[4 * i + 2] ?? 0, a[4 * i + 3] ?? 0]); return o; };
  E.ringAt = (t) => { const { a, w } = cat(t), m = new Float32Array(16); for (let e = 0; e < 16; e++) for (let q = 0; q < 4; q++) m[e] += w[q] * M.ring[a[q]][e]; for (let c = 0; c < 3; c++) { const l = Math.hypot(m[4 * c], m[4 * c + 1], m[4 * c + 2]); for (let r = 0; r < 3; r++) m[4 * c + r] /= l; } return m; };
  // ---- modules
  const mods = E.mods = []; for (const m of modules) { onStage(m.name ?? 'module'); const o = await m(E); mods.push(o); E[o.name] = o; }
  const orders = ['opaque', 'cloth', 'late'];           // opaque: writes depth. cloth: blended lace. late: glass and glow on top
  const flatland = () => state.macro >= 1, needs = (m) => !flatland() || m.name === 'thread' || m.name === 'air' || m.name === 'lens';      // while the macro stage covers the whole picture, nobody poses, lights or draws a hand
  const scene = (f, tg, view, cam) => { f.pass({ target: tg, clear: [0, 0, 0, 0] }, (p) => { for (const o of orders) for (const m of mods) if (needs(m)) m[o]?.(p, view, cam); }); };
  E.view = null;                                        // null: look through the eye itself. Otherwise { eye, at, up, fov, zoom, shift, focus, aperture, roll }
  const EYE = { eye: [0, 0, P.EYE.dist], at: [0, 0, 0], fov: P.EYE.fov, aspect: P.ASPECT };
  /** One turn: move, light by the lamp as it stands, look, and make the next lamp of what was seen. Hooks per module, in order: update, compute, pre, opaque/cloth/late, post. */
  E.encode = (f, over = {}) => {
    const s = Object.assign(state, over), t = s.time, c = cat(t), own = !!E.view;
    scU.set({ time: t, morph: s.morph, skinOn: s.skinOn, glassOn: s.glassOn, key: s.key, keyCol: s.keyCol, picOn: s.picOn, exposure: s.exposure, closed: s.closed, win: [...s.win, s.onPane], inGlass: s.inGlass, haze: s.haze, macro_: s.macro, sub_: s.sub });
    E.eyeCam = camera({ ...EYE, res: Q.eyeRes, isEye: 1 }); camU.eye.set(E.eyeCam);
    E.viewCam = camera({ ...EYE, ...(own ? { aspect: viewT.size[0] / viewT.size[1], ...E.view } : {}), res: viewT.size, isEye: own ? 0 : 1 }); camU.view.set(E.viewCam);
    for (const m of mods) m.update?.(t, s, E.viewCam);
    const k = ((t / P.LOOP) % 1 + 1) % 1 * 12, k0 = Math.floor(k) % 12;
    if (!flatland()) f.computePass((p) => {
      for (const [n, q] of Object.entries(pools)) { const wn = new Float32Array(q.nrank); for (let j = 0; j < q.nrank; j++) for (let z = 0; z < 4; z++) wn[j] += c.w[z] * q.wn[c.a[z]][j]; q.job.set({ pool: { base: q.base, count: q.count, bits: q.bits, stride: q.stride, rank: q.rank, nrank: q.nrank, nofs: q.nofs, pad: 0, lo: [...q.lo, 0], size: [...q.size, 0], w: v4(E.weightsAt(n, t), 4), wn: v4(wn, 4) } }); p.dispatch(q.job, Math.ceil(q.count / 128)); }
      jW.set({ at: { k0, k1: (k0 + 1) % 12, f: k - Math.floor(k), pad: 0 } }); p.dispatch(jW, 4); const g = Math.ceil(light.rows / 128); p.dispatch(jGlow, Math.min(g, 8192), Math.ceil(g / 8192));
      for (const m of mods) m.compute?.(p, s);
    });
    for (const m of mods) if (needs(m)) m.pre?.(f, s);
    if (own) scene(f, eyeT, 'eye', camU.eye); scene(f, viewT, 'view', camU.view);      // looking from elsewhere costs a second, small render: the pane still shows what the EYE sees
    fit.set({ src: own ? eyeT : viewT }); f.pass(pic0, fit); halve.forEach((e, i) => f.pass(half[i], e));
    const hat = s.keyCol.slice(0, 3).map((q) => q * s.key[3] * s.keyCol[3] * Math.PI / (D.tent * D.tent));      // the lit pixel seen as a dim tent: only for bounces and scatter
    const lp = { rate: s.rate, closed: s.closed, seed: s.seed, keep: s.keep, grab: s.grab, p0: 0, p1: 0, p2: 0, white: [...P.WHITE, P.LAMP], key: s.key, keyHat: [...hat, 0], pane: [D.hw, D.hh, P.Z0, 0] };
    jBlocks.set({ lp }); jClose.set({ lp }); f.computePass((p) => { p.dispatch(jBlocks, 45); p.dispatch(jClose, 1); });
    for (const m of mods) m.post?.(f, s);
  };
  /** after submit: keep the picture and its smaller copies, so that shiny things can reflect it in the next turn */
  E.after = () => { const enc = dev.createCommandEncoder(); [pic0, ...half].forEach((t, i) => enc.copyTextureToTexture({ texture: t.color.gpu }, { texture: picture.gpu, mipLevel: i }, t.size)); dev.queue.submit([enc.finish()]); };
  E.turn = (over = {}, extra) => { const f = V.frame(gpu, (q) => { E.encode(q, over); extra?.(q); }); E.after(); return f; };
  E.setLamp = (a) => R.lamp.write(a);
  E.resize = (w, h) => { if (viewT.size[0] !== w || viewT.size[1] !== h) viewT.resize([w, h]); };
  E.readLamp = async () => new Float32Array(await R.lamp.read());
  return E;
}
