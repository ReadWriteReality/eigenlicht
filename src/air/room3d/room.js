// room.js: the house on the GPU. No page in here: createRoom(device, format, { code, wgsl }) then use({ N, angles, fans }) then step(encoder, view, w, h, dt) once per frame.
import { createSolver3D, AIR_ROOM } from '../solver3d.js'; import { BOXES, PAINT, DEPTH, HINGES, route, inside } from './house.js';
export const LOOK = { glow: [92, 66, 38], sky: [0.012, 0.018, 0.04], radius: 2.6, haze: 0.0035, exposure: 1.7 };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export async function createRoom(dev, format, { code, wgsl }) {
  const module = dev.createShaderModule({ label: 'room', code: wgsl + AIR_ROOM }), boxes = dev.createBuffer({ size: BOXES.length * 48, usage: 0x80 | 8 }), uni = dev.createBuffer({ size: 256, usage: 0x40 | 8 }), lin = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' }); dev.queue.writeBuffer(boxes, 0, new Float32Array(BOXES.flat()));
  const [fill, draw] = await Promise.all([dev.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'fill' } }), dev.createRenderPipelineAsync({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' } })]);
  const data = new Float32Array(64), lamp = { at: [13, 17], path: [], pace: 62 }, doors = HINGES.map(() => 0.4), eye = [32, 34]; let making = 0, quiet = 0, frame = 0, groups = null;
  function walk(dt) { let left = lamp.pace * dt, moved = false; while (lamp.path.length && left > 0) { const p = lamp.path[0], d = far(lamp.at, p); if (d <= left) { lamp.at = [...p]; lamp.path.shift(); left -= d; } else { const k = left / d; lamp.at = [lamp.at[0] + (p[0] - lamp.at[0]) * k, lamp.at[1] + (p[1] - lamp.at[1]) * k]; left = 0; } moved = true; }
    HINGES.forEach(([x, y], i) => { const d = (0.32 + 1.25 * (1 - smooth(5, 15, far(lamp.at, [x, y + 11]))) - doors[i]) * (1 - Math.exp(-7 * dt)); doors[i] += d; if (Math.abs(d) > 2e-3) moved = true; }); return moved; }
  const room = { air: null, lamp, cut: 0,
    /** a solver for this choice; the old one keeps running until the new one is ready */
    async use({ N, angles, fans }) { const turn = ++making; dev.pushErrorScope('out-of-memory'); const a = createSolver3D(dev, { code, N, angles, fans }), full = dev.popErrorScope().catch(() => null); a.sky = LOOK.sky; await a.ready; if (await full) { a.destroy(); throw new Error('not enough graphics memory'); } if (turn !== making) { a.destroy(); return; }
      const bind = (p, set) => dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: Object.entries(set).map(([b, resource]) => ({ binding: +b, resource })) }), base = { 0: { buffer: uni }, 1: { buffer: boxes }, 2: lin, 3: a.light.createView(), 4: a.flow.createView() };
      const g = { fill: bind(fill, { ...base, 5: a.scene.createView() }), draw: bind(draw, base) }, old = room.air; room.air = a; groups = g; quiet = 0; old?.destroy(); },
    goTo(p) { lamp.path = route(lamp.at, inside(p)); },
    /** voxels, light, picture. fine: samples per pixel and side. pass: handed to the solver's compute pass (timestamps) */
    step(e, view, w, h, dt, { fine = 1, pass = {} } = {}) {
      const air = room.air, N = air.N; quiet = walk(dt) ? 0 : quiet + 1; frame++; [32 + (lamp.at[0] - 32) * 0.55, 34 + (lamp.at[1] - 32) * 0.12].forEach((t, i) => { eye[i] += (t - eye[i]) * (1 - Math.exp(-3 * dt)); });
      const a = (frame / 420) * Math.PI, c = Math.cos(a), s = Math.sin(a), ax = Math.abs(s) > Math.abs(c) ? 1 : 0;
      data.set([...lamp.at, DEPTH, LOOK.radius, ...LOOK.glow, LOOK.haze]); HINGES.forEach(([x, y, swing], i) => data.set([x, y, doors[i], swing], 8 + 4 * i)); data.set([...eye, 190, fine, w, h, LOOK.exposure, frame % 64, N, BOXES.length, 1, 0, room.cut, ax, ax ? c / s : s / c, 0], 16); PAINT.forEach((p, i) => data.set([...p, 0], 32 + 4 * i)); dev.queue.writeBuffer(uni, 0, data);
      let p = e.beginComputePass(); p.setPipeline(fill); p.setBindGroup(0, groups.fill); p.dispatchWorkgroups(N / 4, N / 4, N / 4); p.end();
      air.encode(e, { share: air.fans === 1 ? 1 : 1 / Math.min(64, 5 + Math.max(0, quiet - 12)), pass });      // the light trails the lantern by about five frames: less, and the turning slices shimmer. At rest it settles into the mean of all fans
      p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }); p.setPipeline(draw); p.setBindGroup(0, groups.draw); p.draw(3); p.end();
    } };
  return room;
}
