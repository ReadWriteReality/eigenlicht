// solver.js: light in a flat world. N x N texels, every one lights every other one through whatever stands between them. Noiseless, constant cost.
//
//   const air = await createSolver(E, N);          // N: 256 or 512 (any power of two >= 64). E.fluence must be N x N, or pass { out: yourTexture }
//   frame.pass({ target: air.scene, clear: [0, 0, 0, 0] }, (p) => { p.draw(yourScene); });      // 1. draw the scene
//   air.encode(frame);                                                                          // 2. solve. 3. air.out holds the light
//
// THE SCENE (air.scene, rgba16float, row 0 at the top):
//   rgb = radiance S of the matter in the texel, a = its opacity per texel length.
//   a >= 1     opaque: a lamp (S > 0) or a wall (S = 0). It shows S to the rays that hit it and stops them.
//   0 < a < 1  a medium: a ray that crosses the texel keeps the share (1 - a) and gains a * S. Thread: a ~ 0.05 .. 0.5, S = 0. Haze: a ~ 0.0005 .. 0.003, S = 0.
//   a = 0      nothing. (rgb is ignored there: a texel that should glow needs some opacity.)
//   Not premultiplied: S is the radiance of the matter itself. If you blend, blend so that rgb ends up as sum(a S) / sum(a).
//   A lamp smaller than a texel: lampTexels() below, or airLampTexel() in src/wgsl/air_lib.wgsl. A wide lamp: S as it is, a = 1; at its rim a = the share of the texel it covers.
//   Keep S within 1e-3 .. 6e4 (it travels as f16).
//
// THE LIGHT (air.out, rgba16float, N x N, = E.fluence by default):
//   rgb = mean radiance over all directions (fluence / 2 pi), averaged over the texel. In a closed room of radiance 1 it is 1. Next to a wide lamp of radiance 1 it is 1/2.
//         A small round lamp of radius R and radiance S gives S R / (pi r) at distance r: light in Flatland falls off as 1/r.
//         Opaque texels show their own S. a = the scene's opacity, handed through.
// ITS DIRECTION (air.flux, rgba16float, N x N):
//   xy = first moment of the light's luminance: where it is GOING, x right, y DOWN (as rows). |xy| <= z. |xy| / z = 1: one far lamp, 0: from everywhere.   z = luminance of rgb, a = opacity.
//   For relief: l = -normalize(flux.xy) points to the light (in the plane, y down), k = length(flux.xy) / flux.z says how much one side is favoured.
//
// How rays may bend (tent): 0 is the sharpest and cheapest, but the glow of a lamp of 1..3 texels in empty air has fine hair in it. 2 removes the hair (the glow is round) for ~1.6 x the reads and a little blur.
//   createSolver(E, N, { tents: [0, 2] }) prepares both on the same buffers; air.encode(frame, { tent: 2 }) picks one. Default 0.
// Cost at 512: 36 dispatches, 72 MB. At 256: 32 dispatches (18 with split), 19 MB (36 MB). Verified against rhrc-ts and a C port: trace/air.md.
import { coneTable, rayCount } from './tables.js';
const STRIDE = 256;
export async function createSolver(E, N = E.airN, { out = E.fluence, tent = 0, tents = [tent], split = false, scene, sky = [0, 0, 0], label = 'air' } = {}) {
  if (N < 64 || (N & (N - 1))) throw new RangeError(`air: size must be a power of two >= 64, got ${N}`);
  const { V, gpu, dev } = E, sh = await E.shader('air_rhrc'), k = split ? 2 : 1; let bytes = N * N * 24;
  const buf = (n) => { const s = Math.max(16, Math.ceil(n / 16) * 16); bytes += s; return V.storage(gpu, s, 'read-write'); };
  scene ??= V.target(gpu, { label: label + ' scene', size: [N, N], format: 'rgba16float' });
  const flux = V.texture(gpu, { kind: '2d', size: [N, N], format: 'rgba16float', usage: ['texture_binding', 'storage_binding', 'copy_src'], label: label + ' flux' });
  const halves = buf(k * 2 * N * N * 8), acc = buf(N * N * 16), keep = {}, need = [0, 0], par = (L) => Math.log2(L) & 1;
  for (let L = 2; L < N; L *= 2) { keep[L] = buf(k * rayCount(N, L) * 8); need[par(L)] = Math.max(need[par(L)], k * rayCount(N, L) * 12); }
  const spare = need.map(buf), none = buf(16), nowhere = buf(16), cones = null;
  // one small block of numbers per dispatch
  const jobs = [], groups = (n) => Math.ceil(n / 256), Z = split ? 2 : 1;
  const add = (entry, level, count, orient, top, at, set) => jobs.push({ entry, at, set, ints: [level, count, orient, top] });
  const program = (o) => {
    add('halve', 0, 2 * N * N, o, 0, [groups(2 * N * N), 1, Z], { scene, halvesOut: halves });
    for (let L = 2; L < N; L *= 2) { const top = L === N / 2 ? 1 : 0, n = rayCount(N, L); add('up', L, n, o, top, [groups(n), 1, Z], { halves, keepIn: L === 2 ? none : keep[L / 2], spareIn: L === 2 ? none : spare[par(L / 2)], keepOut: keep[L], spareOut: top ? nowhere : spare[par(L)] }); }
    for (let L = N / 2; L >= 2; L /= 2) { const top = L === N / 2 ? 1 : 0, n = rayCount(N, L); add('down', L, n, o, top, [groups(n), 1, Z], { cones, keepIn: keep[L], adjIn: top ? none : spare[par(2 * L)], adjOut: spare[par(L)] }); }
    if (!split) gather(o);
  };
  const gather = (o) => add('gather', 1, N * N, o, 0, [N / 64, N / 4, 1], { halves, cones, adjIn: spare[1], scene, acc, outTex: out, fluxTex: flux });
  program(0); if (split) { gather(0); gather(1); } else program(1);
  const data = new ArrayBuffer(jobs.length * STRIDE), params = dev.createBuffer({ label: label + ' jobs', size: data.byteLength, usage: 0x40 | 0x8 });       // UNIFORM | COPY_DST
  const write = (s) => { jobs.forEach((j, i) => { new Int32Array(data, i * STRIDE, 4).set(j.ints); new Float32Array(data, i * STRIDE + 16, 4).set([...s, 0]); }); dev.queue.writeBuffer(params, 0, data); }; write(sky);
  // the same passes and buffers for each bend rule; only the shader constant and the table of cones differ
  const runs = {}, ways = {}, even = [1, 1, 1, 1, 1, 1, 1, 1], flat = [0, 0, 0, 1]; for (const t of tents) { ways[t] = dev.createBuffer({ label: label + ' way', size: 48, usage: 0x40 | 0x8 }); dev.queue.writeBuffer(ways[t], 0, new Float32Array([...even, ...flat])); const table = coneTable(N, t), c = buf(table.byteLength); c.write(table);
    runs[t] = jobs.map((j, i) => V.compute(gpu, sh, { label: `${label} ${j.entry} ${j.ints[0]} [${j.ints[2]}] tent ${t}`, entry: j.entry, constants: { N, TENT: t, SPLIT: split }, set: { job: { buffer: params, offset: i * STRIDE, size: 32 }, ...(j.entry === 'halve' ? {} : { way: ways[t] }), ...j.set, ...('cones' in j.set ? { cones: c } : {}) } }));
    await Promise.all(['halve', 'up', 'down', 'gather'].map((e) => runs[t][jobs.findIndex((j) => j.entry === e)].compile())); }
  return { N, scene, out, flux, tents, split, bytes, dispatches: jobs.length,
    /** record one solve into a vgpu frame (its own compute pass). tent: one of the rules named in `tents`. way: eight numbers, how strongly the lamps shine towards right, right-down, down .. (default: all round).
     *  ball: [x, y, 1 / radius^2, factor], centre in texels: the result fades away from there (default: it does not) */
    encode(frame, { tent: t = tents[0], way = even, ball = flat } = {}) { dev.queue.writeBuffer(ways[t], 0, new Float32Array([...way, ...ball])); frame.computePass({ label }, (p) => runs[t].forEach((r, i) => p.dispatch(r, ...jobs[i].at))); },
    /** light from outside the square, the same from every direction. Only for tests. */
    setSky: write };
}
/** a round lamp (centre x, y and radius r in texels, radiance rgb), smaller than about a texel, as at most four texels [x, y, r, g, b, a]. Its energy is right however small it is and wherever it sits
 *  (within 1 %), it drifts without popping, and it casts almost no shadow itself. depth: its optical depth, chosen so that nothing overflows f16. In WGSL: airLampTexel() in air_lib.wgsl does the same per fragment. */
export function lampTexels(x, y, r, rgb, depth = Math.max(0.1, 2 * r * Math.max(...rgb) / 3e4)) {
  const k = 2 * r / depth * (1 + 0.25 * depth), X = Math.floor(x - 0.5), Y = Math.floor(y - 0.5), u = x - 0.5 - X, v = y - 0.5 - Y;      // what leaves a disc is 4 pi r S; what leaves a thin medium is 2 pi (optical depth) S' per texel
  return [[X, Y, (1 - u) * (1 - v)], [X + 1, Y, u * (1 - v)], [X, Y + 1, (1 - u) * v], [X + 1, Y + 1, u * v]].filter((q) => q[2] > 1e-3).map(([i, j, w]) => [i, j, ...rgb.map((c) => c * k), 1 - Math.exp(-depth * w)]);
}
