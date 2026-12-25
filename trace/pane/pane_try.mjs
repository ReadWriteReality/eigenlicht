// pane.js: the sheet of glass as a thing in the dark. 190.6 x 238.3 x 4 mm, clear where the picture is black, a picture towards the eye, a lamp towards the hand,
// and at its four edges the light that could not get out through the faces.
//
// ==== FOR THE AIR AUTHOR: E.pane.airScreen(pass, cam, { texels, dark } = {}) -> boolean =====================================================================
//   Call it inside your own square pass (rgba16float, one colour, no depth, no msaa), after `update` of this frame, FIRST, then draw the hand over it (hand wins).
//   Coordinates  the square's ndc = view clip xy scaled by (w/max(w,h), h/max(w,h)), w,h = cam.res. `cam` = the uniform block (E.camU.view) or plain camera() numbers.
//   What it writes, no blending, straight into your `scene` texture:   rgb = S, the radiance an opaque emitter would have (NOT multiplied by a)
//                                                                      a   = opacity per texel length, 0..1 (1 = opaque), as in air_rhrc.wgsl.
//     lamp     the pane's outline as this camera sees it, S = picture * lamp[181].rgb * glassOn * picOn (what leaves towards the hand; averaged over the texel's footprint on
//              the pane, so a pane seen edge-on has the mean of each row), a = min(1.5 / N, 1), N = the outline's width in texels. So a row of the pane always sends out the same
//              total (sum of S a over the row = 1.5 x the row's mean), whatever the angle: seen from the side a line that is almost opaque, seen at a slant a wide area that is almost clear. Never narrower than 1.5 texels.
//              Why an area: added up along the line of sight, the light of a point lamp in air falls off as 1/rho, which is the law of light in flatland. So the screen
//              plane with every lamp at its projected place IS the lit air (shadows apart).
//              (Until 02:20 on the build day a was up to 30 x too low close to edge-on. If you tuned a strength there before that, look again.)
//     back     rgb 0, a 1: a dark strip, `dark` texels wide (default 2.5), against the outline on the eye's side (the side where +z points on the screen).
//   texels = size of your square in pixels, default E.airN.   Returns false, and draws nothing, when E.pane.airWeight(cam) is 0.
//   E.pane.airWeight(cam) -> 0..1: 0 while the camera is within 12 degrees of the pane's axis in front (your front solution holds there), 1 from 30 degrees on. a is
//              already multiplied by it; use (1 - airWeight) for your front solution and the two change places without a jump.
// ============================================================================================================================================================
import { mul, look, perspective } from '../mat.js'; import { b64, gunzip } from '../data.js';
const STENCIL = 'H4sIAAAAAAACA+3ZQbarIAwAUDkMGLIElsLScCd/K+7kuQSHDjzmH6VKsIGYfvrOH8jovdbeKiQx2K57xjM+HaGxB205BX1TT9/3/NDWC+uNg0zyPADAUplp/NVmO5g4l6u31rzx6r3PgE1eYL0Jf66BN/Oeu+8FPLklz6fXArMetrGn8cnbwvqG5O3rO9dSab2ub1fzOg314M4/H/Byo2MG+oJYzxOz16ncW+oJB6Ur+9Tri/+lKbvveaFnaqt7zzMSz2UzRkXLFpb/tedwUbNkhOIvH7/nKTL4vcybmnqG98IP8lw2Px95IPPmjkkm+CPwNOspcF/0yIrWFQjS06vEU5ggk8mstq234JjjvC6/IRGenbEXuF6ruQddPZncJPLCb3t+xC8D15vjL7RU8IdB5OEbkvsND3qhNwg8BVwD7zJvIBKo+9ijkkmvuObyHpfsuze388yCPa4dau8ZJpns3NZzJU9DGj1do0hvwodkf6Yx0jckyvNjwbO8RyWT3FuqXhhknhJ5KPU+9KAveHg9BrIHopJJwfbJhfDUgS2lHVzJ06TH7zApT6+Zx7VD+zQ09WzyqOQ0i9BzKfsoz85Cz4s8th3angjUPDcJPRSNVDvk8hBjPcV4Xuhp+Kl6IffYdsig3UALz0K6IVHJFFN0ve25ta3nUbdNeOri8e3fbJp6MKdVIJJJCz0Fk655WznAdYfzNIwSj22HDAwpOwlvKwcSz0KfbkhEMlU8st9w0FW9rbwUPPL+5ld0DOH53MMVjbz/hgXt4ChvjEF409uv9fSIZApDFiWct8fKefS/e3uuhYoXXzk9XNGo9dhry8m8e6riUfGybz7OHdd7Minoil5x81bxtNDbp+4Mk3fPrPkbXDu0H+gq3iLyYuAfHpHsVubFcDrKCuG5WeTF6bVlzx9ef6sdil93eMSj/iDz4tvHRby3Q0cpu+vFSDFFz8YzTg/IQ90LmWev17tl6PRK1OmsANXw688dl7puTOLnlxczn70b++wKe9O19zu85fR67sejOG+66Ln8/HruWaK663nmelWsFvE0C94s8qb0SNG8r4fcG9OyFLzptR7TMX+1BuEVpnsV1IUfGyXjtVa+1e/3/hW3a/eMZzzjGc/4zvgL0Q2+8gAoAAA=';      // 'A I = lambda I', 640 x 128 bits (bake/pane_stamp.mjs)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export default async function pane(E) {
  const { V, gpu, D, P } = E, sh = await E.shader('pane'), gsh = await E.shader('pane_glow'), ash = await E.shader('pane_air'), x = D.hw, y = D.hh, z0 = P.Z0, z1 = D.paneFront;
  const mirrored = V.sampler(gpu, { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 16, addressModeU: 'mirror-repeat', addressModeV: 'mirror-repeat' });
  const glow = V.storage(gpu, (4 * 96 + 1) * 16, 'read-write'), jGlow = V.compute(gpu, gsh, { label: 'pane glow' }); E.bind(jGlow, gsh); jGlow.set({ mirrored, glow });
  // ---- the stamp every sheet of hardened glass has in a corner. Sand opens the surface, so the light caught in the glass gets out there
  const stencil = V.texture(gpu, { kind: '2d', size: [320, 64], format: 'r8unorm', mipLevelCount: 7, usage: ['copy_dst', 'texture_binding'], label: 'stencil' });
  { const bits = await gunzip(b64(STENCIL)); let w = 640, h = 128, a = Float32Array.from({ length: w * h }, (_, i) => (bits[i >> 3] >> (7 - (i & 7))) & 1); for (let l = -1; l < 7; l++) { if (l >= 0) E.dev.queue.writeTexture({ texture: stencil.gpu, mipLevel: l }, Uint8Array.from(a, (v) => Math.round(v * 255)), { bytesPerRow: w }, [w, h]);
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), n = new Float32Array(W * H), sx = w > 1 ? 2 : 1, sy = h > 1 ? 2 : 1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) s += a[(y * sy + j) * w + x * sx + i]; n[y * W + x] = s / sx / sy; } a = n; w = W; h = H; } }
  // ---- the slab: six plain faces. Its bevels are 0.4 mm, less than a pixel almost always, so they are lines drawn on the faces, not triangles
  const mesh = (faces) => { const p = [], n = []; for (const [c, nn] of faces) for (const k of [0, 1, 2, 0, 2, 3]) { p.push(...c[k]); n.push(...nn); } return V.geometry(gpu, { label: 'pane', buffers: [{ data: new Float32Array(p), attributes: { position: 'float32x3' } }, { data: new Float32Array(n), attributes: { normal: 'float32x3' } }] }); };
  const FRONT = [[[-x, -y, z1], [x, -y, z1], [x, y, z1], [-x, y, z1]], [0, 0, 1]], LAMPS = [[[x, -y, z0], [-x, -y, z0], [-x, y, z0], [x, y, z0]], [0, 0, -1]];
  const EDGES = [[[[-x, -y, z0], [-x, -y, z1], [-x, y, z1], [-x, y, z0]], [-1, 0, 0]], [[[x, -y, z1], [x, -y, z0], [x, y, z0], [x, y, z1]], [1, 0, 0]], [[[-x, -y, z0], [x, -y, z0], [x, -y, z1], [-x, -y, z1]], [0, -1, 0]], [[[-x, y, z1], [x, y, z1], [x, y, z0], [-x, y, z0]], [0, 1, 0]]];
  const add = { color: { src: 'one', dst: 'one' }, alpha: { src: 'one', dst: 'one-minus-src-alpha' } }, take = { color: { src: 'zero', dst: 'src' }, alpha: { src: 'zero', dst: 'one' } }, over = { blend: add, colors: [null, { blend: 'alpha' }], depth: { write: false } };
  const I = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), pn = V.uniforms(gpu, { coincide: 0, behind: 0, mirrorOn: 0, stamp: 1, mirror: I });
  // seen from behind, the glass is a mirror (4 % head on, half at a slant) and what stands before it is the lit hand. The camera's twin on the eye's side looks at it through the pane, as through a window
  const size2 = E.eyeT.size.map((q) => Math.round(q * 0.75)), nothing = V.texture(gpu, { kind: '2d', size: [1, 1], format: 'rgba16float', usage: ['copy_dst', 'texture_binding'], label: 'no mirror yet' }); let twinT = null, twin = null, mirrorM = I;      // the target is made when the camera first goes behind the glass
  const twinCam = (c) => { const m = (v, w = 0) => [v[0], v[1], w - v[2]], e = m(c.eye, 2 * z0), f = m(c.fwd), v = look(e, e.map((q, i) => q + f[i]), m(c.up)), p = perspective(Math.PI / 2, 1, 5, 4000), q = mul(p, v.m); let b = [1, -1, 1, -1];
    for (const [a, h] of [[-x, y], [x, y], [x, -y], [-x, -y]]) { const o = [0, 1, 3].map((r) => q[r] * a + q[4 + r] * h + q[8 + r] * z0 + q[12 + r]); if (o[2] < 5) return null; const X = o[0] / o[2], Y = o[1] / o[2]; b = [Math.min(b[0], X), Math.max(b[1], X), Math.min(b[2], Y), Math.max(b[3], Y)]; }
    b = b.map((q) => Math.max(-1, Math.min(1, q))); const sx = 2 / Math.max(b[1] - b[0], 1e-3), sy = 2 / Math.max(b[3] - b[2], 1e-3); p[0] *= sx; p[5] *= sy; p[8] = sx * (b[0] + b[1]) / 2; p[9] = sy * (b[2] + b[3]) / 2;
    return { ...c, vp: mul(p, v.m), eye: e, fwd: v.fwd, right: v.right, up: v.up, res: size2, isEye: 0, aperture: 0 }; };
  const face = (label, faces, fragment, opt = {}) => { const d = V.draw(gpu, { label, shader: sh, geometry: mesh(faces), cull: 'back', entry: { vertex: 'vs_main', fragment }, ...opt }); E.bind(d, sh); d.set({ pn, mirrored, glow, stencil, reflected: nothing }); return d; };
  const clear = face('pane clear', [FRONT, ...EDGES], 'fs_clear', { blend: take, colors: [null, { writeMask: [] }], depth: { write: false } }), front = face('pane front', [FRONT], 'fs_front', over), edge = face('pane edge', EDGES, 'fs_edge', over);
  const lamps = face('pane lamps', [LAMPS], 'fs_lamps'), edgeB = face('pane edge from behind', EDGES, 'fs_edge');
  // ---- the pane as the lamp of the lit air
  const strip = (label) => { const air = V.uniforms(gpu, { texel: 2 / 512, back: 0, weight: 1, pad: 0 }), d = V.draw(gpu, { label, shader: ash, vertices: 6, depth: false }); E.bind(d, ash); d.set({ air, mirrored }); return { d, air }; }, dark = strip('pane dark side'), lit = strip('pane lamp side');
  let own = null; const nums = (c) => (c && c.vp && c.eye && typeof c.set !== 'function' ? c : null);
  const airWeight = (c) => { const n = nums(c) ?? E.viewCam; if (!n || n.isEye) return 0; const d = [n.eye[0], n.eye[1], n.eye[2] - z0], a = Math.acos(Math.max(-1, Math.min(1, d[2] / Math.hypot(...d)))) * 180 / Math.PI; return smooth(12, 30, a); };
  const airScreen = (pass, c, { texels = E.airN, dark: wide = 2.5 } = {}) => {
    const w = airWeight(c) * (E.state.glassOn > 0 ? 1 : 0); if (w <= 0) return false; let cam = c ?? E.camU.view; if (nums(c)) { own ??= V.uniforms(gpu, c); own.set(c); cam = own; }
    dark.air.set({ texel: 2 / texels, back: wide, weight: 1, pad: 0 }); lit.air.set({ texel: 2 / texels, back: 0, weight: w, pad: 0 }); for (const s of [dark, lit]) { s.d.set({ cam }); pass.draw(s.d); } return true; };
  /** the eight corners of the slab on the screen, uv (0,0 top left): front four (tl tr br bl), then lamp side. Points behind the camera come back as null */
  const corners = (c = E.viewCam) => [z1, z0].flatMap((z) => [[-x, y], [x, y], [x, -y], [-x, -y]].map(([a, b]) => { const m = c.vp, q = [0, 1, 3].map((r) => m[r] * a + m[4 + r] * b + m[8 + r] * z + m[12 + r]); return q[2] > 0 ? [0.5 + 0.5 * q[0] / q[2], 0.5 - 0.5 * q[1] / q[2]] : null; }));
  await Promise.all([clear, front, edge, lamps, edgeB].map((d) => d.compile(E.viewT)));      // now, not in the first frame of the walk
  let show = false, behind = false, mirrors = false;
  return { name: 'pane', airWeight, airScreen, corners, glow,
    update(t, s, c) { const e = c.eye, off = Math.hypot(e[0], e[1], e[2] - P.EYE.dist) / P.EYE.dist, coincide = E.quality.coincide ?? 1 - smooth(0.006, 0.045, off); behind = e[2] < (z0 + z1) / 2; show = !c.isEye && s.glassOn > 0 && coincide < 1;
      const n = show && behind && E.quality.mirror !== false ? twinCam(c) : null; if (n) { if (!twinT) { twinT = V.target(gpu, { label: 'mirror', size: size2, colors: [{ format: 'rgba16float' }, { format: 'rg16float' }], depth: true, msaa: E.quality.msaa }); lamps.set({ reflected: twinT.colors[0] }); } mirrorM = n.vp; twin ??= V.uniforms(gpu, n); twin.set(n); } mirrors = !!n; pn.set({ coincide, behind: behind ? 1 : 0, mirrorOn: n ? 1 : 0, stamp: E.quality.stamp === false ? 0 : 1, mirror: mirrorM }); },
    pre(f) { if (!mirrors) return; f.pass({ target: twinT, clear: [0, 0, 0, 0] }, (p) => { for (const o of ['opaque', 'cloth']) for (const k of ['skin', 'jewel', 'lace']) E[k]?.[o]?.(p, 'eye', twin); }); },
    compute(p) { if (show) p.dispatch(jGlow, 25); },
    // from the hand's side the pane is the furthest thing there is: it goes first, so that lace can be laid over it. From the eye's side it is the nearest: it goes last
    opaque(p, view, cam) { if (view !== 'view' || !show || !behind) return; for (const d of [lamps, edgeB]) { d.set({ cam }); p.draw(d); } },
    late(p, view, cam) { if (view !== 'view' || !show || behind) return; for (const d of [clear, front, edge]) { d.set({ cam }); p.draw(d); } } };
}
