// air.js: light in the glass (macro stage) and in the air round the hand, solved once per frame in a flat world of N x N texels, every texel to every texel. The solver: src/air/solver.js. The numbers: trace/air.md.
//
//   s.onPane = 1   the square is a piece of the pane (s.win). E.thread.airPane(pass, s) draws threads and lamps into E.air.scene; solved in `pre`, so surfaces drawn in the same frame can read E.fluence and E.flux.
//   s.onPane = 0   the square is the screen (it covers the longer side of the view, centred): the lit air. Solved in `post`, when the view exists; the lens adds it with airLight() from src/wgsl/air_lib.wgsl.
//   s.haze = 0 and s.onPane = 0: nothing is solved.
import { createSolver } from '../air/solver.js';
const DEPTH = 190.62, KAPPA = 0.08, THROUGH = 0.5, REACH = 160;            // mm of lit air one unit of flat light stands for (= the pane's width, air_lib.wgsl). What a mm of finger swallows of it. How much of the pane's light behind the picture gets past the hand. How far the haze reaches (mm to 1/e)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export default async function air(E) {
  const { V, gpu, M, S, maps, P } = E, N = E.airN, solver = await createSolver(E, N, { tents: [0, 2] }); E.flux = solver.flux;
  const T = (label, o = {}) => V.target(gpu, { label, size: [N, N], format: 'rgba16float', ...o }), lamps = T('air lamps'), matter = T('air matter', { depth: true, msaa: true });
  const sceneSh = await E.shader('air_scene'), mx = V.uniforms(gpu, { fit: [0.8, 1], n: N, taps: 2, kappa: KAPPA, mm: 0.5, front: 1, picOn: 1, through: THROUGH, depth: DEPTH, dark: 0, spread: 2, reach: REACH, pad0: 0, pad1: 0, pad2: 0, key: [0, 0, 0, 0], keyS: [0, 0, 0, 0] });
  const both = V.effect(gpu, sceneSh, { label: 'air scene', set: { mx, seen: E.viewT, lamps, lin: S.lin, lamp: E.R.lamp } }), walk = V.effect(gpu, sceneSh, { label: 'air scene, walking', set: { mx, seen: matter, lamps, lin: S.lin, lamp: E.R.lamp } });
  // the hand without the glass, for the walk round it
  const msh = await E.shader('air_matter'), hand = [['skinD', 0, 'dorsal'], ['skinP', 0, 'palmar'], ['skinA', 0, 'dorsal'], ['ruffle', 3, 'ruffle']].map(([n, kind, map]) => { const m = M.meshes[n], d = V.draw(gpu, { label: 'air ' + n, shader: msh, geometry: E.geometry(n, ['flat']), entry: { vertex: 'vs_main', fragment: kind ? 'fs_lace' : 'fs_skin' }, cull: kind ? 'none' : 'back', ...(kind ? { blend: 'alpha', depth: { write: false } } : {}) });
    E.bind(d, msh); const base = E.pools[m.pool].base; return { d, mat: { uvLo: m.uv.lo, uvSize: m.uv.size, kind, pad: 0, row: E.row(m.pool, 0), back: E.row(m.pool, kind ? 1 : 0), base, pad2: 0 }, set: { laceMap: maps[map], aniso: S.aniso } }; });
  for (const h of hand) h.d.set({ mat: { ...h.mat, fit: [1, 1] }, ...(h.mat.kind ? h.set : {}) });
  const quality = { on: true, tent: 2, kappa: KAPPA, through: THROUGH, reach: REACH }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** the view as the square sees it */
  const frameOf = (c, [w, h]) => { const m = Math.max(w, h), d = Math.max(20, dot([-c.eye[0], -c.eye[1], 20 - c.eye[2]], c.fwd)); return { fit: [w / m, h / m], taps: Math.min(6, Math.max(1, Math.ceil(m / N / 2))), mm: 2 * d * Math.tan(c.fovy / 2) * m / h / N }; };
  const project = (c, p, [w, h]) => { const v = c.vp, q = [0, 1, 3].map((r) => v[r] * p[0] + v[4 + r] * p[1] + v[8 + r] * p[2] + v[12 + r]), m = Math.max(w, h); return q[2] > 0 ? [(0.5 + 0.5 * q[0] / q[2] * w / m) * N, (0.5 - 0.5 * q[1] / q[2] * h / m) * N] : null; };
  const lit = (f, s) => {
    const c = E.viewCam, size = E.viewT.size, own = !!E.view, fr = frameOf(c, size), side = own ? E.pane?.airWeight?.(c) ?? 0 : 0;
    const off = [c.eye[0], c.eye[1], c.eye[2] - P.Z0], facing = off[2] / Math.hypot(...off);                                     // 1: in front of the glass. 0: in its plane. -1: behind the hand
    const on = s.key[3] * (s.keyCol[0] + s.keyCol[1] + s.keyCol[2] > 0 ? 1 : 0), at = on > 0 ? project(c, [s.key[0], s.key[1], P.Z0], size) : null, depth = 0.12, spread = 2;
    const k = Math.PI / (2 * DEPTH * fr.mm) * s.key[3] / (depth * spread * spread);                                              // radiance x area / pi  ->  glow of the texels it is spread over
    mx.set({ ...fr, n: N, kappa: quality.kappa, front: 1 - side, picOn: s.picOn, through: quality.through, reach: quality.reach, depth: DEPTH, dark: 3 * smooth(-0.35, -0.02, facing), spread, key: at ? [...at, depth, 1] : [0, 0, 0, 0], keyS: [...s.keyCol.slice(0, 3).map((q) => q * k), 0] });
    f.pass({ target: lamps, clear: [0, 0, 0, 0] }, (p) => { if (side > 0) E.pane.airScreen(p, E.camU.view, { texels: N }); });
    if (own) f.pass({ target: matter, clear: [0, 0, 0, 0] }, (p) => { if (s.skinOn <= 0) return; for (const h of hand) { h.d.set({ cam: E.camU.view, mat: { ...h.mat, fit: fr.fit } }); p.draw(h.d); } });
    f.pass(solver.scene, own ? walk : both); solver.encode(f, { tent: quality.tent });
  };
  return { name: 'air', solver, scene: solver.scene, flux: solver.flux, lamps, matter, quality,
    pre(f, s) { if (!s.onPane || !E.thread?.airPane) return; f.pass({ target: solver.scene, clear: [0, 0, 0, 0] }, (p) => E.thread.airPane(p, s)); solver.encode(f, { tent: 0 }); },
    post(f, s) { if (s.onPane || !(s.haze > 0) || !quality.on) return; lit(f, s); },
  };
}
