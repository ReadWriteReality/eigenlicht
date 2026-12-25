// thread.js: the macro stage. One pixel is three lamps standing in a sheet of glass; a lace glove lies on it. The light runs through the glass, thread by thread.
//   airPane(pass, s)      the flat world for the solver: opacity of every thread in the square s.win, and the three lamps
//   late(pass, view)      the picture of that square, weight s.macro
//   path(t, { start })    where to look and where the pixel is, for the first 41.5 seconds of the film
//                         { win, key, sub, macro, inGlass, glow }. The dot stays where the visitor put it on the screen; while everything else is dark, the pane slides under it until the dot stands in the net
// The back piece is drawn from its strands (data/thread.json, traced by bake/thread_trace.py), so it is sharp at any distance; from ~35 mm on both pieces come from the published maps.
import { gunzip, b64 } from '../data.js';
import { D, P } from '../params.js';
import { curve } from '../film.js';
const mix = (a, b, q) => a + (b - a) * q, sat = (x) => Math.min(1, Math.max(0, x)), ramp = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export default async function thread(E) {
  const { V, gpu, maps, M, S } = E, J = await E.json('thread'), [HW, HH] = J.pane;
  // ---- unpack
  const u16 = (b, o, n) => { const a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = b[o + i] | b[o + n + i] << 8; return a; }, run = (a) => { for (let i = 1; i < a.length; i++) a[i] = a[i] + a[i - 1]; return a; };
  const X = (q) => (q / 65535 * 2 - 1) * HW, Y = (q) => (q / 65535 * 2 - 1) * HH, stor = (data) => { const s = V.storage(gpu, Math.ceil(data.byteLength / 16) * 16, 'read'); s.write(data); return s; };
  const TX = Math.ceil(2 * HW / J.tile), TY = Math.ceil(2 * HH / J.tile), cell = (x, y) => Math.min(TY - 1, Math.floor((y + HH) / J.tile)) * TX + Math.min(TX - 1, Math.floor((x + HW) / J.tile));
  // net: knots and walls. For every end of a wall the angles to the walls beside it
  const net = await (async () => {
    const { verts: nv, walls: nw } = J.net, b = await gunzip(b64(J.net.gz)), x = run(u16(b, 0, nv)), y = run(u16(b, 2 * nv, nv)), a = run(u16(b, 4 * nv, nw)), c = u16(b, 4 * nv + 2 * nw, nw), px = Float32Array.from(x, X), py = Float32Array.from(y, Y), B = Uint16Array.from(c, (d, i) => a[i] + d), at = Array.from({ length: nv }, () => []);
    for (let i = 0; i < nw; i++) { at[a[i]].push(B[i]); at[B[i]].push(a[i]); }
    const half = (v, w) => { const t = Math.atan2(py[w] - py[v], px[w] - px[v]); let l = 7, r = 7; for (const u of at[v]) { if (u === w) continue; const q = ((Math.atan2(py[u] - py[v], px[u] - px[v]) - t) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); l = Math.min(l, q); r = Math.min(r, 2 * Math.PI - q); } const cot = (q) => q > 6.9 ? -9 : Math.max(-9, Math.min(4, 1 / Math.tan(q / 2))); return [cot(l), cot(r)]; };
    const order = Array.from({ length: nw }, (_, i) => i), key = order.map((i) => cell((px[a[i]] + px[B[i]]) / 2, (py[a[i]] + py[B[i]]) / 2)); order.sort((i, j) => key[i] - key[j] || i - j);
    const out = new Float32Array(nw * 8), first = new Uint32Array(TX * TY + 1); order.forEach((i, k) => { const v = a[i], w = B[i], A = half(v, w), Z = half(w, v); out.set([px[v], py[v], px[w], py[w], A[0], A[1], Z[1], Z[0]], 8 * k); first[key[i] + 1]++; });      // left of A -> B is right of B -> A
    for (let i = 0; i < TX * TY; i++) first[i + 1] += first[i]; return { buf: stor(out), first, count: nw };
  })();
  // everything else: points of curves, by kind and tile
  const yarn = await (async () => {
    const { strands: ns, points: np } = J.yarn, b = await gunzip(b64(J.yarn.gz)), kind = b.subarray(0, ns), n = b.subarray(ns, 2 * ns); let o = 2 * ns; const sx = run(u16(b, o, ns)), sy = run(u16(b, o + 2 * ns, ns)); o += 4 * ns; const nd = np - ns, dx = new Int8Array(b.buffer, b.byteOffset + o, nd), dy = new Int8Array(b.buffer, b.byteOffset + o + nd, nd), dr = new Int8Array(b.buffer, b.byteOffset + o + 2 * nd, np);
    const f = new Float32Array(np * 4), bits = new Uint32Array(f.buffer), first = Array.from({ length: 6 }, () => new Uint32Array(TX * TY + 1)); let i = 0, j = 0;
    for (let s = 0; s < ns; s++) {
      let qx = sx[s], qy = sy[s], vx = 0, vy = 0, r = 0, len = 0, mx = 0, my = 0; const at = i;
      for (let k = 0; k < n[s]; k++, i++) { if (k) { vx = (vx + dx[j] << 24) >> 24; vy = (vy + dy[j] << 24) >> 24; qx += vx; qy += vy; j++; } r = r + dr[i] & 255; const x = X(qx), y = Y(qy); if (k) len += Math.hypot(x - f[4 * i - 4], y - f[4 * i - 3]); f[4 * i] = x; f[4 * i + 1] = y; f[4 * i + 2] = r / 1000; mx += x; my += y; bits[4 * i + 3] = (kind[s] | (k === 0 ? 8 : 0) | (k === n[s] - 1 ? 16 : 0) | (s * 7919 % 2048) << 5 | Math.min(65535, Math.round(len * 200)) << 16) >>> 0; }
      first[kind[s]][cell(mx / n[s], my / n[s]) + 1] += n[s];
    }
    let base = 0; for (const t of first) { t[0] = base; for (let j = 0; j < TX * TY; j++) t[j + 1] += t[j]; base = t[TX * TY]; } return { buf: stor(f), first, count: np };
  })();
  // ---- draws: once for the solver's square, once for the picture
  const zero = [0, 0, 0, 0], block = () => V.uniforms(gpu, { win: [0, 0, 12, 1], lamp: zero, view: [1, 1, 1, 1], body: zero, part: zero, time: zero, tone: zero }), st = { scene: block(), view: block(), eye: block() };
  const sh = {}; for (const n of ['net', 'yarn', 'glass', 'lace', 'hair', 'dust']) sh[n] = await E.shader('thread_' + n);
  const add = { color: { src: 'zero', dst: 'one' }, alpha: { src: 'one', dst: 'one-minus-src-alpha' } }, put = { color: { src: 'one', dst: 'zero' }, alpha: { src: 'one', dst: 'one-minus-src-alpha' } }, flat = { depth: false, colors: [{ blend: 'alpha' }, { writeMask: [] }] };
  const make = (name, label, entry, opt, set) => { const d = V.draw(gpu, { label: 'thread ' + label, shader: sh[name], entry, ...opt }); d.set({ fluence: E.fluence, lin: S.lin, ...set }); return d; };
  const quad = { vertices: 6 }, piece = (n, map, mm, k) => { const m = M.meshes[n], t = maps[map], g = E.geometry(n, ['flat']), a = E.flatAxes?.[k]; return { g, set: { mat: { uvLo: m.uv.lo, uvSize: m.uv.size, size: t.size, mm, mine: k, ax: a ?? [1, 0, 0, 1], pane: [D.hw, D.hh, 0, 0] }, laceMap: t, aniso: S.aniso } }; };
  const F = await E.json('flat'), axes = (k) => [...F[k][0][0], ...F[k][0][1]]; E.flatAxes = [axes('D'), axes('P')]; const pD = piece('gloveD', 'dorsal', M.uvsizeD, 0), pP = piece('gloveP', 'palmar', M.uvsizeP, 1); delete E.flatAxes;
  const strip = (n) => V.geometry(gpu, { label: 'thread strip', buffers: [], vertexCount: n, topology: 'triangle-strip' });
  const pic = { back: make('glass', 'glass', { vertex: 'vs_full', fragment: 'fs_back' }, flat), net: make('net', 'net', { fragment: 'fs_main' }, { ...flat, ...quad }, { walls: net.buf }), yarn: make('yarn', 'yarn', { fragment: 'fs_main' }, { ...flat, ...quad }, { pts: yarn.buf }), lamp: make('glass', 'lamps', { vertex: 'vs_lamp', fragment: 'fs_lamp' }, { ...flat, ...quad, colors: [{ blend: 'premultiplied' }, { writeMask: [] }] }),
    hairN: make('hair', 'fibres of the net', { vertex: 'vs_wall' }, { ...flat, geometry: strip(16) }, { walls: net.buf }), hairY: make('hair', 'fibres of the yarn', { vertex: 'vs_yarn' }, { ...flat, geometry: strip(16) }, { pts: yarn.buf }), dust: make('dust', 'dust', undefined, { ...flat, ...quad, colors: [{ blend: 'premultiplied' }, { writeMask: [] }] }),
    d: make('lace', 'back piece', { fragment: 'fs_main' }, { ...flat, geometry: pD.g }, pD.set), p: make('lace', 'palm piece', { fragment: 'fs_main' }, { ...flat, geometry: pP.g }, pP.set) };
  const sc = { clear: make('glass', 'clear glass', { vertex: 'vs_full', fragment: 'fs_clear' }, { depth: false, blend: add }), net: make('net', 'net, for the solver', { fragment: 'fs_scene' }, { depth: false, blend: add, ...quad }, { walls: net.buf }), yarn: make('yarn', 'yarn, for the solver', { fragment: 'fs_scene' }, { depth: false, blend: add, ...quad }, { pts: yarn.buf }), bars: make('glass', 'bars, for the solver', { vertex: 'vs_lamp', fragment: 'fs_bars' }, { depth: false, blend: put, ...quad }),
    d: make('lace', 'back piece, for the solver', { fragment: 'fs_scene' }, { depth: false, blend: add, geometry: pD.g }, pD.set), p: make('lace', 'palm piece, for the solver', { fragment: 'fs_scene' }, { depth: false, blend: add, geometry: pP.g }, pP.set) };
  // the tiles a window touches, as few ranges as possible
  const ranges = (first, win, aspect) => { const g = 1.2, x0 = Math.max(0, Math.floor((win[0] - win[2] * aspect - g + HW) / J.tile) - 1), x1 = Math.min(TX - 1, Math.floor((win[0] + win[2] * aspect + g + HW) / J.tile) + 1), y0 = Math.max(0, Math.floor((win[1] - win[2] - g + HH) / J.tile) - 1), y1 = Math.min(TY - 1, Math.floor((win[1] + win[2] + g + HH) / J.tile) + 1), o = []; if (x1 < x0) return o;
    for (let y = y0; y <= y1; y++) { const a = first[y * TX + x0], b = first[y * TX + x1 + 1]; if (b > a) { const l = o.at(-1); if (l && l[0] + l[1] === a) l[1] += b - a; else o.push([a, b - a]); } } return o; };
  const strands = (pass, set, u, win, aspect, w) => { if (w <= 0) return; set.net.set({ st: u }); for (const [a, n] of ranges(net.first, win, aspect)) pass.draw(set.net, { firstInstance: a, instances: n }); set.yarn.set({ st: u }); for (const k of [1, 2, 3, 4, 5]) for (const [a, n] of ranges(yarn.first[k], win, aspect)) pass.draw(set.yarn, { firstInstance: a, instances: n }); };
  // ---- the numbers of the stage
  const q = { thread: 15, threadFar: 7, glass: 0.05, haze: 0.17, lit: 1.35, power: 0.80, wide: 0.56, top: 3, lamp: 900, core: [1.7, 4.5], unit: 1, near: 30, far: 44, palm: [18, 50] };      // thread, glass: optical depth of 1 mm at half = 1 mm
  const stage = (s, aspect, rows) => {
    const h = s.win[2], wide = ramp(Math.log(8), Math.log(119), Math.log(h)), draw = 1 - ramp(q.near, q.far, h), S0 = q.lamp, texel = 2 * h / E.airN, sub = s.sub, sp = Math.max(sub, 4 * texel), free = 1.8 * sub * S0 / (2 * Math.PI * 0.45 * h), power = mix(q.power, q.wide, ramp(26, 100, h));
    const fluff = 1 - ramp(9, 20, h), octave = Math.floor(Math.log2(h / 6));
    return { win: [...s.win, 2 * h / rows], lamp: [s.key[0], s.key[1], sub, s.key[3]], view: [aspect, s.macro, q.lit / free * (s.glow ?? 1), power], body: [mix(q.thread, q.threadFar, wide) / h, q.glass / h, q.haze / q.lit * (1 - 0.45 * ramp(30, 100, h)), q.unit], part: [draw, 1 - draw, ramp(...q.palm, h), mix(1, (P.EYE.dist - P.Z0) / (P.EYE.dist - P.Z0 + 0.6), ramp(40, 118, h))], time: [s.time, S0, sp, mix(...q.core, ramp(Math.log(2), Math.log(20), Math.log(h)))], tone: [q.top, fluff, 2 ** octave, Math.log2(h / 6) - octave] };
  };
  // ---- the way through the first 45 seconds: half height of the square (mm), the lamp, and where on the screen it stands
  const L = Math.log, lnH = curve([[0, L(HH)], [5.4, L(HH)], [7.2, L(46)], [9.1, L(5)], [10.9, L(1.05)], [13.2, L(0.5)], [15.8, L(0.56)], [18.8, L(1.5)], [22.6, L(3.4)], [26.6, L(7)], [30, L(12.5)], [33.2, L(33)], [36.6, L(88)], [39.8, L(HH)], [60, L(HH)]]);
  const NET = [-2.2, -1.2], DT = 1 / 60, T0 = 11, way = (() => { const o = [[0, 0]]; let x = 0, y = 0; for (let t = T0; t < 38; t += DT) { const h = Math.exp(lnH(t)), v = 0.085 * Math.min(h, 9) * ramp(T0, 15, t) * (1 - ramp(29.5, 36, t)), a = 2.45 - 0.115 * (t - T0) + 0.35 * Math.sin(t * 0.61); x += Math.cos(a) * v * DT; y += Math.sin(a) * v * DT; o.push([x, y]); } return o; })();
  const drift = (t) => { const k = Math.max(0, Math.min(way.length - 1.001, (t - T0) / DT)), i = Math.floor(k), f = k - i; return [0, 1].map((c) => mix(way[i][c], way[i + 1][c], f)); };
  const path = (t, { start = [-52, 26] } = {}) => {
    const h = Math.exp(lnH(t)), d = drift(t), go = ramp(4.2, 6.2, t), lamp = [0, 1].map((c) => mix(start[c], NET[c], go) + d[c]), into = 1 - ramp(5.4, 9.4, t), lean = ramp(15, 19, t) * (1 - ramp(28, 33, t)), out = ramp(31.5, 39.4, t);
    const at = [0, 1].map((c) => start[c] / HH * into + [-0.10 * Math.cos(t * 0.21), 0.09 * Math.sin(t * 0.17 + 1)][c] * lean + lamp[c] / HH * out);
    return { win: [lamp[0] - at[0] * h, lamp[1] - at[1] * h, h], key: [...lamp, 0.3, 1], sub: 0.11, macro: 1, inGlass: 1, glow: ramp(6, 10.6, t) ** 2.4 };
  };
  const h1 = (u) => u.win[2];
  return { name: 'thread', q, net, yarn, st, hearts: J.hearts, stage, path,
    airPane(pass, s) {
      const u = stage(s, 1, E.airN); u.time[0] = -1; st.scene.set(u); const go = (d) => { d.set({ st: st.scene }); pass.draw(d); };
      go(sc.clear); if (u.part[2] > 0) go(sc.p); if (u.part[1] > 0) go(sc.d); strands(pass, sc, st.scene, s.win, 1, u.part[0]); go(sc.bars);
    },
    late(pass, view, cam) {
      const s = E.state; if (!(s.macro > 0)) return; const T = view === 'eye' ? E.eyeT : E.viewT, aspect = (view === 'eye' ? E.eyeCam : E.viewCam).aspect, u = stage(s, aspect, T.size[1]), U = st[view]; U.set(u); const go = (d) => { d.set({ st: U }); pass.draw(d); };
      go(pic.back); if (u.part[2] > 0) go(pic.p); if (u.part[1] > 0) go(pic.d); strands(pass, pic, U, s.win, aspect, u.part[0]);
      if (u.tone[1] > 0) { pic.hairN.set({ st: U }); for (const [a, n] of ranges(net.first, s.win, aspect)) pass.draw(pic.hairN, { firstInstance: a, instances: n }); pic.hairY.set({ st: U }); for (const k of [2, 3, 4]) for (const [a, n] of ranges(yarn.first[k], s.win, aspect)) pass.draw(pic.hairY, { firstInstance: a, instances: n }); }
      if (h1(u) < 40) { pic.dust.set({ st: U }); pass.draw(pic.dust, { instances: 3 * 26 * 26 }); } go(pic.lamp);
    },
  };
}
