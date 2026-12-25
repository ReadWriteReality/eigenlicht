// lens.js: light becomes the numbers a screen shows.
const PLATE = 128;
/** the noise plate, computed once: rgb = blue noise from three far corners of one plate (every grey exactly as often as every other), a = grain. Blue noise by turns: take away the soft part, then put the greys back in rank order. */
function noisePlate(n = PLATE) {
  const N = n * n, out = new Uint8Array(N * 4), m = n - 1; let seed = 20260 >>> 0; const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const soft = (a, s) => { const r = Math.ceil(3 * s), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), k = w.reduce((x, y) => x + y); let p = a; for (const ax of [0, 1]) { const q = new Float32Array(N); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let i = -r; i <= r; i++) v += w[i + r] * (ax ? p[((y + i) & m) * n + x] : p[y * n + ((x + i) & m)]); q[y * n + x] = v / k; } p = q; } return p; };
  const key = new Uint32Array(N), rank = (h) => { for (let i = 0; i < N; i++) key[i] = (Math.max(0, Math.min(262143, Math.round((h[i] + 1.5) * 87381))) * 16384 + i) >>> 0; key.sort(); const o = new Float32Array(N); for (let r = 0; r < N; r++) o[key[r] & 16383] = r / N; return o; };
  let a = Float32Array.from({ length: N }, rnd); for (let t = 0; t < 9; t++) { const b = soft(a, 1.4); a = rank(a.map((v, i) => v - b[i])); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) [[0, 0], [41, 83], [89, 29]].forEach(([dx, dy], c) => { out[4 * (y * n + x) + c] = Math.floor(a[((y + dy) & m) * n + ((x + dx) & m)] * 256); });
  const g = Float32Array.from({ length: N }, () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2831853 * rnd())), f = soft(g, 0.62), b = soft(g, 2.4), d = f.map((v, i) => v - b[i]); let e = 0; for (const v of d) e += v * v; e = Math.sqrt(e / N); for (let i = 0; i < N; i++) out[4 * i + 3] = Math.max(0, Math.min(255, Math.round(127.5 + 48 * d[i] / e)));
  return out;
}
/** 0-9 and the point as the distance to their outline: 11 cells of 42 x 60 texels, 72 to the em, 3 texels of margin, distances up to +-3 texels. Computed from the Bezier curves at the end of this file. */
function digitPlate() {
  const CW = 42, CH = 60, W = CW * 11, R = 3, out = new Uint8Array(W * CH), d2 = new Float32Array(CW * CH), turn = new Int8Array((CW + 1) * CH);
  DIGITS.split('|').forEach((g, n) => {
    d2.fill(R * R); turn.fill(0); let x = 0, y = 0, sx = 0, sy = 0;                    // font units, y up; texels, y down
    const line = (a, b) => { const x0 = x * 0.072 + R, y0 = CH - R - y * 0.072, ex = (a - x) * 0.072, ey = (y - b) * 0.072, l = ex * ex + ey * ey || 1, x1 = x0 + ex, y1 = y0 + ey; x = a; y = b;
      for (let j = Math.max(0, Math.floor(Math.min(y0, y1) - R)); j < CH && j <= Math.max(y0, y1) + R; j++) { const fy = j + 0.5 - y0;
        for (let i = Math.max(0, Math.floor(Math.min(x0, x1) - R)); i < CW && i <= Math.max(x0, x1) + R; i++) { const fx = i + 0.5 - x0, t = Math.max(0, Math.min(1, (fx * ex + fy * ey) / l)), q = (fx - ex * t) ** 2 + (fy - ey * t) ** 2, k = j * CW + i; if (q < d2[k]) d2[k] = q; }
        if (y0 <= j + 0.5 !== y1 <= j + 0.5) turn[j * (CW + 1) + Math.max(0, Math.min(CW, Math.ceil(x0 + fy / ey * ex - 0.5)))] += ey > 0 ? 1 : -1; } };
    for (const [, op, a] of g.replace(/^\d+/, '').matchAll(/([mlcz])([-\d,]*)/g)) { const v = (a.match(/-?\d+/g) ?? []).map(Number);
      if (op === 'm') { [x, y] = v; sx = x; sy = y; } else if (op === 'l') line(x + v[0], y + v[1]); else if (op === 'z') line(sx, sy);
      else { const x0 = x, y0 = y; for (let i = 1; i <= 6; i++) { const t = i / 6, u = 1 - t, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; line(x0 + b * v[0] + c * v[2] + d * v[4], y0 + b * v[1] + c * v[3] + d * v[5]); } } }
    for (let j = 0; j < CH; j++) for (let i = 0, w = 0; i < CW; i++) { w += turn[j * (CW + 1) + i]; out[j * W + n * CW + i] = Math.round(127.5 + (w ? 1 : -1) * Math.sqrt(d2[j * CW + i]) / R * 127.5); } });
  return { W, H: CH, out };
}
/** a canvas made with { colorSpace: 'display-p3' } says so itself */
const wideGamut = (tg) => { try { return tg.context?.getConfiguration?.()?.colorSpace === 'display-p3'; } catch { return false; } };
const clamp = (x) => Math.max(0, Math.min(1, x)), ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const LAST = 0.58, FREE = 5, END = 13;       // one square at the very end is 0.58 of the frame high; up to 5 the dive is log2 of the zoom to the letter, after that it slows down and lands softly at 13
/** dive (0..13) -> log2 of the zoom, for a picture of `rows` pixels */
export const octaves = (dive, rows = 540) => { if (dive <= FREE) return Math.max(0, dive); const n = END - FREE, t = Math.min(1, (dive - FREE) / n), top = Math.log2(LAST * rows); return FREE + n * t * (1 - t) * (1 - t) + (top - FREE) * t * t * (3 - 2 * t); };
export default async function lens(E) {
  const { V, gpu, dev, S } = E, R16 = 'rgba16float', fx = V.effect(gpu, await E.shader('lens_present'), { label: 'lens present' });
  const plate = V.texture(gpu, { kind: '2d', size: [PLATE, PLATE], format: 'rgba8unorm', usage: ['copy_dst', 'texture_binding'], label: 'noise plate' }); dev.queue.writeTexture({ texture: plate.gpu }, noisePlate(), { bytesPerRow: PLATE * 4 }, [PLATE, PLATE]);
  const aim = V.storage(gpu, 64, 'read-write'), none = V.texture(gpu, { kind: '2d', size: [1, 1], format: R16, usage: ['copy_dst', 'texture_binding'], label: 'nothing' });
  fx.set({ lin: S.lin, lamp: E.R.lamp, plate, aim, small: none, blur: none });
  // ---- the thin lens: made when it is first opened, half the size of the picture
  const aimSh = await E.shader('lens_aim'), ask = V.compute(gpu, aimSh, { entry: 'focus', set: { aim } }), dofSh = await E.shader('lens_dof'); let dof = null;
  const size2 = () => { const [w, h] = E.viewT.size, a = [Math.max(1, w >> 1), Math.max(1, h >> 1)], b = [Math.ceil(a[0] / 8), Math.ceil(a[1] / 8)]; return { a, b }; };
  const openLens = () => { const { a, b } = size2(); if (dof) { for (const k of ['small', 'raw', 'blur']) dof[k].resize(a); dof.tile.resize(b); dof.reach.resize(b); return dof; }
    const T = (size, n) => V.target(gpu, { label: 'lens ' + n, size, format: R16 }); dof = { small: T(a, 'small'), tile: T(b, 'tile'), reach: T(b, 'reach'), blur: T(a, 'blur'), raw: T(a, 'raw') };
    const e = (entry, set) => V.effect(gpu, dofSh, { label: 'lens ' + entry, entry: { fragment: entry }, set });
    dof.fx = { shrink: e('shrink', { aim }), tile: e('tile', { small: dof.small }), reach: e('reach', { tiles: dof.tile }), gather: e('gather', { small: dof.small, tiles: dof.reach }), fill: e('fill', { small: dof.small, raw: dof.raw, tiles: dof.reach }) }; return dof; };
  // ---- the dive: made when it is first needed
  const seek = V.compute(gpu, aimSh, { entry: 'pixel', set: { aim, lamp: E.R.lamp } }), diveSh = await E.shader('lens_dive'); let dive = null;
  const openDive = () => { if (dive) return dive; const g = digitPlate(), t = V.texture(gpu, { kind: '2d', size: [g.W, g.H], format: 'r8unorm', usage: ['copy_dst', 'texture_binding'], label: 'digits' }); dev.queue.writeTexture({ texture: t.gpu }, g.out, { bytesPerRow: g.W }, [g.W, g.H]);
    dive = V.effect(gpu, diveSh, { label: 'lens dive', set: { lin: S.lin, lamp: E.R.lamp, plate, aim, glyphs: t } }); return dive; };
  // seen from anywhere but the EYE, or through an open lens, the squares have to be made here: the finished picture first (still light), then its averages
  let own = null; const print = (w, h) => { const g = [Math.max(1, Math.round(540 * w / h)), 540]; if (!own) own = { full: V.target(gpu, { label: 'lens print', size: [w, h], format: R16 }), squares: V.target(gpu, { label: 'lens squares', size: g, format: R16 }) }; else { own.full.resize([w, h]); own.squares.resize(g); }
    own.fit ??= V.effect(gpu, fitSh, { label: 'lens squares', set: { src: own.full, lin: S.lin } }); return own; };
  const fitSh = await E.shader('fit');
  /** blur what is out of focus: leaves the blurred light in dof.blur and returns what the last pass must know about the lens.
   *  aperture = how large a point becomes that lies a tenth farther away than the focus: diameter of its disc in frame heights (so at infinity 11 x that). 0.01 gentle, 0.015 .. 0.03 a 100 mm macro wide open */
  const open = (f, s, scene, aux) => {
    const A = s.aperture || E.view?.aperture || 0; if (!(A > 0)) return { focus: 0, open: 0, most: 0, same: 1 };
    const F = s.focus ?? E.view?.focus ?? null, H2 = E.viewT.size[1] / 2, d = openLens(), ref = F ?? E.viewCam?.focus ?? 750, wide = 11 * A * H2 / 2, q = { focus: F ?? 0, open: wide, most: 0.03 * H2, same: Math.max(0.35, wide * 5 / ref), near: ref, pad: [0, 0, 0] };        // same: 5 mm apart is still one surface
    if (F === null) { ask.set({ ask: { at: s.focusAt ?? [0.5, 0.5], radius: 0.09, fallback: ref }, scene, aux }); f.computePass((p) => p.dispatch(ask, 1)); }
    for (const n of ['shrink', 'gather', 'fill']) d.fx[n].set({ q }); d.fx.shrink.set({ scene, aux });
    f.pass(d.small, d.fx.shrink); f.pass(d.tile, d.fx.tile); f.pass(d.reach, d.fx.reach); f.pass(d.raw, d.fx.gather); f.pass(d.blur, d.fx.fill); fx.set({ small: d.small, blur: d.blur }); return q;
  };
  let ready = typeof document === 'undefined';
  /** draw the finished picture of E.viewT into any target. set: overrides for the signals (trace/lens.md) */
  function present(f, tg, set = {}) {
    if (!ready) { ready = true; warm(tg).catch(() => {}); }        // in a browser: compile close-up and ending in the background, long before they are needed
    const s = { ...E.state, ...set }, [w, h] = tg.size, [sw, sh] = E.viewT.size, k = (w / h) / (sw / sh), fit = Math.abs(k - 1) < 0.01 ? [1, 1] : k > 1 ? [k, 1] : [1, 1 / k];                        // another shape of canvas: black beside the picture
    const tick = s.grain > 0 ? Math.floor((s.t ?? s.time) * 24 + 1e-4) : 0, jump = [Math.floor(((tick * 0.7548776662) % 1 + 1) % 1 * PLATE), Math.floor(((tick * 0.5698402910) % 1 + 1) % 1 * PLATE)];
    const scene = E.viewT.colors[0], aux = E.viewT.colors[1], haze = s.haze * (1 - (s.onPane ?? 0)), base = { res: [w, h], src: [sw, sh], fit, jump, exposure: s.exposure, fade: s.fade, grain: s.grain, haze, p3: s.p3 ?? wideGamut(tg) ? 1 : 0, raw: s.raw ?? 0 };
    const q = open(f, s, scene, aux), last = { open: q.open, most: q.most, focus: q.focus, same: q.same, tight: s.tight ?? 0, warm: s.warm ?? 0 };
    if (!(s.dive > 0 || s.alone > 0)) { fx.set({ ln: { ...base, ...last }, scene, aux, fluence: E.fluence }); f.pass(tg, fx); return; }
    const d = openDive(); let pic = E.pic0.color ?? E.pic0, photo = scene;
    if (E.view || q.open > 0) { const o = print(sw, sh); fx.set({ ln: { ...base, ...last, res: [sw, sh], fit: [1, 1], raw: 2 }, scene, aux, fluence: E.fluence }); f.pass(o.full, fx); f.pass(o.squares, o.fit); pic = o.squares.color; photo = o.full.color; base.haze = 0; }
    const [gw, gh] = pic.size, o = octaves(s.dive, gh), Z = 2 ** o, px = Z * h / gh / fit[1], r = Z / gh, near = clamp((r - 0.305) / 0.215), alone = s.alone ?? 0;                    // px, r: one square in pixels of the target, in frame heights. near: how close we are to the glass
    seek.set({ ask: { at: s.diveAt, radius: s.snap ?? 20, fallback: 0 }, scene: pic, aux }); f.computePass((p) => p.dispatch(seek, 1));
    d.set({ dv: { ...base, grain: s.grain * (1 - ramp(1, 4, o)), inv: 1 / Z, pull: Z ** -1.7, grid: [gw, gh], px, steps: 1 + (px - 1) * ramp(1.6, 4, o) ** 3, coarse: ramp(0.5, 2.2, o), straight: near ** 1.9, rim: 0.05 - 0.028 * near, glow: 0.004,
      digits: (s.numbers ?? 1) * ramp(0.15, 0.2, r) * (1 - ramp(0.35, 0.43, r)), alone, em: 0.088, halo: 0.008 + 0.05 * ramp(0.2, 1, alone), milk: [0.36, 0.34 - 0.24 * ramp(0.35, 0.9, near)], gather: ramp(0.3, 0.8, near), full: 0.6 * ramp(0.4, 1, near) }, scene: photo, squares: pic, fluence: E.fluence });
    f.pass(tg, d);
  }
  /** compile everything for this target while loading, so that neither the first close-up nor the dive stumbles */
  const warm = async (tg) => { const d = openDive(), o = openLens(); await Promise.all([fx.compile(tg), fx.compile({ colors: [R16] }), d.compile(tg), ask.compile(), seek.compile(), ...Object.values(o.fx).map((e) => e.compile({ colors: [R16] }))]); };
  return { name: 'lens', present, warm, octaves, aim, get dof() { return dof; } };
}
// Latin Modern Roman 10, the face mathematics is printed in (GUST Font License): 0-9 and the point. advance, then contours in 1/1000 em, each step relative to the last point. m = go to, l = line, c = curve
const DIGITS = '500m460,320c0,80-5,160-40,234c-46,96-128,112-170,112c-60,0-133-26-174-119c-32-69-37-147-37-227c0-75,4-165,45-241c43-81,116-101,165-101c54,0,130,21,174,116c32,69,37,147,37,226zm377,332c0-75,0-143-11-207c-15-95-72-125-117-125c-39,0-98,25-116,121c-11,60-11,152-11,211c0,64,0,130,8,184c19,119,94,128,119,128c33,0,99-18,118-117c10-56,10-132,10-195z|500m419,0l0,31l-32,0c-90,0-93,11-93,48l0,561c0,24,0,26-23,26c-62-64-150-64-182-64l0-31c20,0,79,0,131,26l0-518c0-36-3-48-93-48l-32,0l0-31c35,3,122,3,162,3c40,0,127,0,162-3z|500m449,174l-25,0c-5-30-12-74-22-89c-7-8-73-8-95-8l-180,0l106,103c156,138,216,192,216,292c0,114-90,194-212,194c-113,0-187-92-187-181c0-56,50-56,53-56c17,0,52,12,52,53c0,26-18,52-53,52c-8,0-10,0-13-1c23,65,77,102,135,102c91,0,134-81,134-163c0-80-50-159-105-221l-192-214c-11-11-11-13-11-37l371,0z|500m457,171c0,82-63,160-167,181c82,27,140,97,140,176c0,82-88,138-184,138c-101,0-177-60-177-136c0-33,22-52,51-52c31,0,51,22,51,51c0,50-47,50-62,50c31,49,97,62,133,62c41,0,96-22,96-112c0-12-2-70-28-114c-30-48-64-51-89-52c-8-1-32-3-39-3c-8-1-15-2-15-12c0-11,7-11,24-11l44,0c82,0,119-68,119-166c0-136-69-165-113-165c-43,0-118,17-153,76c35-5,66,17,66,55c0,36-27,56-56,56c-24,0-56-14-56-58c0-91,93-157,202-157c122,0,213,91,213,193z|500m471,165l0,31l-100,0l0,455c0,20,0,26-16,26c-9,0-12,0-20-12l-307-469l0-31l266,0l0-87c0-36-2-47-76-47l-21,0l0-31c41,3,93,3,135,3c42,0,95,0,136-3l0,31l-21,0c-74,0-76,11-76,47l0,87zm300,196l-244,0l244,373z|500m449,201c0,119-82,219-190,219c-48,0-91-16-127-51l0,195c20-6,53-13,85-13c123,0,193,91,193,104c0,6-3,11-10,11c0,0-3,0-8-3c-20-9-69-29-136-29c-40,0-86,7-133,28c-8,3-12,3-12,3c-10,0-10-8-10-24l0-296c0-18,0-26,14-26c7,0,9,3,13,9c11,16,48,70,129,70c52,0,77-46,85-64c16-37,18-76,18-126c0-35,0-95-24-137c-24-39-61-65-107-65c-73,0-130,53-147,112c3-1,6-2,17-2c33,0,50,25,50,49c0,24-17,49-50,49c-14,0-49-7-49-53c0-86,69-183,181-183c116,0,218,96,218,223z|500m457,204c0,127-89,223-200,223c-68,0-105-51-125-99l0,24c0,253,124,289,175,289c24,0,66-6,88-40c-15,0-55,0-55-45c0-31,24-46,46-46c16,0,46,9,46,48c0,60-44,108-127,108c-128,0-263-129-263-350c0-267,116-338,209-338c111,0,206,94,206,226zm367,205c0-48,0-98-17-134c-30-60-76-65-99-65c-63,0-93,60-99,75c-18,47-18,127-18,145c0,78,32,178,122,178c16,0,62,0,93-62c18-37,18-88,18-137z|500m485,644l-243,0c-122,0-124,13-128,32l-25,0l-33-206l25,0c3,16,12,79,25,91c7,6,85,6,98,6l207,0l-112-158c-90-135-123-274-123-376c0-10,0-55,46-55c46,0,46,45,46,55l0,51c0,55,3,110,11,164c4,23,18,109,62,171l135,190c9,12,9,14,9,35z|500m457,168c0,36-11,81-49,123c-19,21-35,31-99,71c72,37,121,89,121,155c0,92-89,149-180,149c-100,0-181-74-181-167c0-18,2-63,44-110c11-12,48-37,73-54c-58-29-144-85-144-184c0-106,102-173,207-173c113,0,208,83,208,190zm386,517c0-57-39-105-99-140l-124,80c-46,30-50,64-50,81c0,61,65,103,136,103c73,0,137-52,137-124zm407,132c0-74-75-126-157-126c-86,0-158,62-158,145c0,58,32,122,117,169l123-78c28-19,75-49,75-110z|500m457,329c0,269-115,337-204,337c-55,0-104-18-147-63c-41-45-64-87-64-162c0-125,88-223,200-223c61,0,102,42,125,100l0-32c0-234-104-280-162-280c-17,0-71,2-98,36c44,0,52,29,52,46c0,31-24,46-46,46c-16,0-46-9-46-48c0-67,54-108,139-108c129,0,251,136,251,351zm365,421c0-83-34-180-122-180c-16,0-62,0-93,63c-18,37-18,87-18,136c0,54,0,101,21,138c27,50,65,63,100,63c46,0,79-34,96-79c12-32,16-95,16-141z|278m192,53c0,29-24,53-53,53c-29,0-53-24-53-53c0-29,24-53,53-53c29,0,53,24,53,53z';
