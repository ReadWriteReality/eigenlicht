// solver3d.js: light in a room. N x N x N voxels, every one lights every other one through whatever stands between them. No noise, no samples to wait for, constant cost.
//
//   const air = createSolver3D(device, { code, N: 64, angles: 16 });       // plain WebGPU, no library. code: the text of src/air/rhrc3d.wgsl
//   ... fill air.scene (a 3D texture) from a compute pass or with writeTexture ...
//   air.encode(commandEncoder);                                            // air.light and air.flow now hold the light
//
// THE SCENE (air.scene, rgba16float, N^3, x right, y UP, z towards you; or pass your own):  as in the flat solver, rgb = radiance S of the matter in the voxel, a = its opacity per voxel length.
//   a >= 1     solid: a lamp (S > 0) or a wall (S = 0).     0 < a < 1  a medium: haze a ~ 0.0005 .. 0.01, thin cloth a ~ 0.5.     a = 0  nothing.
//   Not premultiplied. S may be negative: the sum is linear. A wall may be one voxel thin at any angle and lets nothing through. A wall lit from one side glows on both unless it is two voxels thick.
// THE LIGHT (air.light, rgba16float): rgb = mean radiance over the whole sphere (fluence / 4 pi), a = 1 in the open, 0 in solid voxels, where rgb is 0 too.
//   So sample it with a linear sampler and divide by a: solid neighbours then drop out instead of darkening the wall they belong to.
//   A lamp of area A and radiance S, seen face on from distance r in empty space, gives S A / (4 pi r^2).
// ITS FLOW (air.flow, rgba16float): xyz = first moment of the light, over 4 pi: where it is GOING. w = luminance of rgb. |xyz| / w = 1: all from one side, 0: from everywhere.
//   What a matt surface with normal n sends back: airRoom() below, WGSL to paste.
//
// DIRECTIONS. `angles` directions on the ground, spread over half a turn; the climb is always complete. Few angles show as streaks round small lamps: a lamp k voxels wide is seen by every voxel up to about k angles / 3 away.
//   fans > 1: every encode() uses the next of `fans` sets, turned against each other, and mixes it into the light so far, so that 8 angles x 8 fans is as smooth as 64 after 8 frames, at the cost of 8.
//   After a cut, or when nothing should be remembered: air.reset().
// COST. angles x N solves of N x N. Memory: 66 MB at 64^3; at 128^3 215 MB with the default batch of 32 slices. One encode() per submit is the normal case; up to 16 work.
import { fanOf, tableLength, rayCount3D } from './tables3d.js';
const ALIGN = 256, U = { UNIFORM: 0x40, STORAGE: 0x80, COPY_DST: 0x8, COPY_SRC: 0x4 }, T = { TEX: 0x4, STORE: 0x8, SRC: 0x1, DST: 0x2 };
export function createSolver3D(device, { code, N = 64, angles = 16, fans = 1, batch = N <= 64 ? N : 32, scene, sky = [0, 0, 0], label = 'air3d' } = {}) {
  if (N < 16 || (N & (N - 1))) throw new RangeError(`air3d: size must be a power of two >= 16, got ${N}`);
  if (batch < 1 || batch > N || N % batch) throw new RangeError(`air3d: batch must divide ${N}, got ${batch}`);
  let bytes = 0; const buf = (name, size, usage = U.STORAGE) => { bytes += size; return device.createBuffer({ label: `${label} ${name}`, size, usage }); }, own = [];
  const tex = (name, usage) => { bytes += N ** 3 * 8; const t = device.createTexture({ label: `${label} ${name}`, size: [N, N, N], dimension: '3d', format: 'rgba16float', usage }); own.push(t); return t; };
  scene ??= tex('scene', T.TEX | T.STORE | T.DST | T.SRC); const light = tex('light', T.TEX | T.STORE | T.SRC), flow = tex('flow', T.TEX | T.STORE | T.SRC);
  const levels = []; for (let L = 2; L < N; L *= 2) levels.push(L); const par = (L) => Math.log2(L) & 1, n = (L) => rayCount3D(N, L);
  const cells = buf('cells', batch * 2 * N * N * 16), keep = Object.fromEntries(levels.map((L) => [L, buf(`keep ${L}`, batch * n(L) * 8)])), spare = [0, 1].map((p) => buf(`spare ${p}`, Math.max(16, ...levels.filter((L) => par(L) === p).map((L) => batch * n(L) * 12))));
  const sum = buf('sum', N ** 3 * 24, U.STORAGE | U.COPY_DST), none = buf('none', 16), nowhere = buf('nowhere', 16);
  // ---- numbers: per dispatch (step), per direction and batch of slices (turn), per encode (mix)
  const tl = tableLength(N), tables = new Float32Array(tl * angles * fans), turns = [];
  for (let f = 0; f < fans; f++) fanOf(N, angles, f, fans).forEach((d, j) => { const id = f * angles + j; tables.set(d.cones[0], id * tl); tables.set(d.cones[1], id * tl + d.cones[0].length); tables.set(d.shift, (id + 1) * tl - N); for (let first = 0; first < N; first += batch) turns.push({ ...d, id, first }); });
  const table = buf('tables', tables.byteLength, U.STORAGE | U.COPY_DST); device.queue.writeBuffer(table, 0, tables);
  const steps = [], program = (o) => { const add = (entry, level, count, top, at) => steps.push({ entry, level, ints: [level, count, o, top], at }), g = (c) => Math.ceil(c / 256), TR = Math.min(64, N), last = levels.at(-1);
    add('halve', 0, 2 * N * N, 0, [g(2 * N * N), 1, batch]); for (const L of levels) add('up', L, n(L), L === last ? 1 : 0, [g(n(L)), 1, batch]);
    for (const L of [...levels].reverse()) add('down', L, n(L), L === last ? 1 : 0, [g(n(L)), 1, batch]); add('gather', 1, N * N, 0, [N / TR, Math.max(1, N * TR / 256), batch]); };
  program(0); program(1);
  const stepData = new ArrayBuffer(steps.length * ALIGN), turnData = new ArrayBuffer(turns.length * ALIGN); steps.forEach((s, i) => new Int32Array(stepData, i * ALIGN, 4).set(s.ints));
  turns.forEach((t, i) => { new Int32Array(turnData, i * ALIGN, 4).set([t.axis, t.first, t.id * tl, t.id]); new Float32Array(turnData, i * ALIGN + 16, 5).set([...t.half, t.slope]); });
  const stepBuf = buf('steps', stepData.byteLength, U.UNIFORM | U.COPY_DST), turnBuf = buf('turns', turnData.byteLength, U.UNIFORM | U.COPY_DST), RING = 16, mixBuf = buf('mix', RING * ALIGN, U.UNIFORM | U.COPY_DST); device.queue.writeBuffer(stepBuf, 0, stepData); device.queue.writeBuffer(turnBuf, 0, turnData);
  // ---- what is bound to what
  const { g0, layouts, pipes, ready } = pipelines(device, code, N), numbers = device.createBindGroup({ layout: g0, entries: [[stepBuf, 16], [turnBuf, 48], [mixBuf, 32]].map(([buffer, size], binding) => ({ binding, resource: { buffer, size } })) });
  const S = scene.createView();
  const bind = (entry, set) => device.createBindGroup({ label: `${label} ${entry}`, layout: layouts[entry], entries: Object.entries(set).map(([b, r]) => ({ binding: +b, resource: r instanceof Object && 'size' in r && 'usage' in r ? { buffer: r } : r })) });
  const groups = steps.map(({ entry, level: L }) => { const lo = L === 2, top = L === levels.at(-1); return entry === 'halve' ? bind(entry, { 0: S, 1: table, 2: cells }) : entry === 'up' ? bind(entry, { 3: cells, 4: lo ? none : keep[L / 2], 5: lo ? none : spare[par(L / 2)], 6: keep[L], 7: top ? nowhere : spare[par(L)] })
    : entry === 'down' ? bind(entry, { 1: table, 4: keep[L], 8: top ? none : spare[par(2 * L)], 9: spare[par(L)] }) : bind(entry, { 0: S, 1: table, 3: cells, 8: spare[1], 10: sum }); });
  const resolveGroup = bind('resolve', { 0: S, 10: sum, 11: light.createView(), 12: flow.createView() }), perFan = turns.length / fans;
  let slot = 0, count = 0;
  const air = { N, angles, fans, batch, scene, light, flow, bytes, dispatches: perFan * steps.length + 1, sky, ready,
    /** One solve, with the next fan. to: a GPUCommandEncoder, or a compute pass that is already open.
     *  share: how much of the new light replaces the old. Left out: the running mean over the last `fans` solves. The first solve after reset() always replaces everything.
     *  pass: more fields for beginComputePass, e.g. timestampWrites */
    encode(to, { share, fan, pass = {} } = {}) {
      count++; fan ??= (count - 1) % fans; share = count === 1 ? 1 : share ?? 1 / Math.min(count, fans);
      const p = to.dispatchWorkgroups ? to : to.beginComputePass({ label, ...pass }), at = slot; slot = (slot + 1) % RING;
      const m = new ArrayBuffer(32); new Float32Array(m).set([...air.sky, 0, share]); new Int32Array(m)[5] = fan * angles; device.queue.writeBuffer(mixBuf, at * ALIGN, m);
      for (let t = fan * perFan; t < (fan + 1) * perFan; t++) for (let i = 0; i < steps.length; i++) { const s = steps[i]; p.setPipeline(pipes[s.entry]); p.setBindGroup(0, numbers, [i * ALIGN, t * ALIGN, at * ALIGN]); p.setBindGroup(1, groups[i]); p.dispatchWorkgroups(...s.at); }
      p.setPipeline(pipes.resolve); p.setBindGroup(0, numbers, [0, 0, at * ALIGN]); p.setBindGroup(1, resolveGroup); p.dispatchWorkgroups(Math.ceil(N / 4), Math.ceil(N / 4), Math.ceil(N / 4)); if (p !== to) p.end();
    },
    /** forget the light so far: the next encode() replaces it */
    reset() { count = 0; },
    destroy() { for (const b of [cells, ...Object.values(keep), ...spare, sum, none, nowhere, table, stepBuf, turnBuf, mixBuf, ...own]) b.destroy(); } };
  return air;
}
// Compiled once per device and size, and shared: another number of angles or fans costs nothing to switch to.
const made = new WeakMap();
function pipelines(device, code, N) {
  let mine = made.get(device); if (!mine) made.set(device, (mine = new Map())); const key = `${N} ${code}`; if (mine.has(key)) return mine.get(key);
  const module = device.createShaderModule({ label: 'air3d', code }), C = 4, uni = (b, size) => ({ binding: b, visibility: C, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: size } }), g0 = device.createBindGroupLayout({ label: 'air3d numbers', entries: [uni(0, 16), uni(1, 48), uni(2, 32)] });
  const R = { buffer: { type: 'read-only-storage' } }, W = { buffer: { type: 'storage' } }, S3 = { texture: { sampleType: 'unfilterable-float', viewDimension: '3d' } }, O3 = { storageTexture: { access: 'write-only', format: 'rgba16float', viewDimension: '3d' } };
  const uses = { halve: { 0: S3, 1: R, 2: W }, up: { 3: R, 4: R, 5: R, 6: W, 7: W }, down: { 1: R, 4: R, 8: R, 9: W }, gather: { 0: S3, 1: R, 3: R, 8: R, 10: W }, resolve: { 0: S3, 10: W, 11: O3, 12: O3 } }, layouts = {}, pipes = {};
  const ready = Promise.all(Object.entries(uses).map(async ([entry, u]) => { layouts[entry] = device.createBindGroupLayout({ label: `air3d ${entry}`, entries: Object.entries(u).map(([b, r]) => ({ binding: +b, visibility: C, ...r })) });
    pipes[entry] = await device.createComputePipelineAsync({ label: `air3d ${entry} ${N}`, layout: device.createPipelineLayout({ bindGroupLayouts: [g0, layouts[entry]] }), compute: { module, entryPoint: entry, constants: entry === 'gather' ? { N, TR: Math.min(64, N), TC: 256 / Math.min(64, N) } : { N } } }); }));
  const p = { g0, layouts, pipes, ready }; mine.set(key, p); ready.catch(() => mine.delete(key)); return p;
}
/** WGSL. airRoom(light, flow, n): the radiance a white matt surface with normal n sends out, from samples of air.light and air.flow (linear sampler) taken about one voxel in front of it. Times albedo, it is the colour.
 *  Between "from everywhere" and "all from one side" it follows the usual two-number fit (Geomerics), exact at both ends for a surface facing the light. */
export const AIR_ROOM = /* wgsl */`fn airRoom(light: vec4f, flow: vec4f, n: vec3f) -> vec3f {
  let lum = max(flow.w, 1e-9); let len = length(flow.xyz); let r = min(len / lum, 1.0); let q = 0.5 - 0.5 * dot(flow.xyz, n) / max(len, 1e-9);
  let p = 1.0 + 2.0 * r; let a = (1.0 - r) / (1.0 + r); return light.rgb / max(light.a, 1e-3) * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 0.0), p));
}`;
