// lace.js: glove, folds of spare net, wrist band, ruffle, loose fibres. Order: cloth (blended over the skin, nearest last).
const MAX = { src: 'one', dst: 'one', op: 'max' };                        // the second picture (distance, skin mask): sheer cloth keeps the distance of what is behind it, or gives its own where there is nothing
import { b64 } from '../data.js';
export default async function lace(E) {
  const { V, gpu, M, maps, S } = E, sh = await E.shader('lace'), RP = E.pools.ruffle, NC = M.ruffleCols, NR = RP.count / NC, PW = 8, PH = 4, PC = (NC - 1) / PW, NB = PC * Math.ceil((NR - 1) / PH);
  const sheer = { colors: [{ blend: 'alpha' }, { blend: { color: MAX, alpha: MAX } }] };
  const F = (await E.json('flat')), aff = { gloveD: F.D[0], gloveP: F.P[0] };
  const buffer = (n) => V.storage(gpu, n * 4, 'read'), idle = buffer(4);
  // which point of the skin lies under a point of the glove: the two pieces of the hand and of the glove are the same meshes
  const skinUnder = E.skin?.under, fleshOf = (() => { if (!skinUnder) return idle; const o = new Uint32Array(E.pools.glove.count); for (const k of ['D', 'P']) { const g = E.geo.get(`glove${k}.v`), s = E.geo.get(`skin${k}.v`); g.forEach((v, i) => { o[v] = s[i]; }); } const b = buffer(o.length); b.write(o); return b; })();
  const make = (n, kind, map, mm, opt, extra = {}) => {
    const m = M.meshes[n], t = maps[map], d = V.draw(gpu, { label: 'lace ' + n, shader: sh, ...sheer, ...opt }), [w, h] = t.size; E.bind(d, sh);
    const out = n === 'ruffle' ? 1 : 0, a = aff[n] ?? [[1, 0], [0, 1]], k = F.scale ?? 1;
    d.set({ mat: { uvLo: m.uv.lo, uvSize: m.uv.size, size: [w, h], mm: Array.isArray(mm) ? mm : [mm, mm * h / w], kind, wide: Math.max(0, Math.log2(0.9 / ((Array.isArray(mm) ? mm[0] : mm) / w))), flatZ: n === 'gloveD' ? 0.6 : 0.4, proud: 1, row: E.row(m.pool, out), back: E.row(m.pool, 1 - out), base: E.pools[m.pool].base, flesh: kind < 1.5 && skinUnder ? 1 : 0, flat_: [...a[0], ...a[1]].map((q) => q / k), ...extra }, laceMap: t, aniso: S.aniso, texels: kind > 2 ? S.rep : S.lin, order: idle, fleshOf, under: skinUnder ?? idle }); return d;
  };
  // the glove is a bag: first its far wall, seen from inside, then the near one
  const wall = (n, kind, map, mm) => { const geometry = E.geometry(n, ['tan', 'flat']); return ['front', 'back'].map((cull) => make(n, kind, map, mm, { geometry, cull, depth: { write: false } })); };
  const [d0, d1] = wall('gloveD', 0, 'dorsal', M.uvsizeD), [p0, p1] = wall('gloveP', 1, 'palmar', M.uvsizeP);
  const fold = make('fold', 2, 'palmar', M.uvsizeP, { geometry: E.geometry('fold', ['tan', 'flat']), depth: { write: false } }), band = make('band', 4, 'band', [34, 9.5], { geometry: E.geometry('band', ['tan', 'flat']) });
  // the ruffle folds over itself: small patches of it are put in order from far to near, one list for the eye, one for whoever else is looking
  const patch = []; for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) { const a = j * (PW + 1) + i, b = a + PW + 1; patch.push(a, b, b + 1, a, b + 1, a + 1); }
  const pg = V.geometry(gpu, { label: 'ruffle patch', buffers: [], vertexCount: (PW + 1) * (PH + 1), indices: new Uint32Array(patch) });
  const m0 = E.geo.get('ruffle.m'), mb = E.geo.get('ruffle.b'), R3 = 3 * RP.rank, mid = Array.from({ length: NB }, (_, b) => (Math.min((Math.floor(b / PC) + 0.5) * PH, NR - 1) | 0) * NC + ((b % PC + 0.5) * PW | 0));
  const sorted = { eye: null, view: null }; for (const k of ['eye', 'view']) { const list = buffer(NB), d = make('ruffle', 3, 'ruffle', 99, { geometry: pg, instances: NB, entry: { vertex: 'vs_ruffle' }, depth: { write: false } }); d.set({ order: list }); sorted[k] = { d, list, last: '' }; }
  const at = new Float32Array(3 * NB), dep = new Float32Array(NB), ord = new Uint32Array(NB); let atT = NaN;
  const sort = (q, t, c) => {
    const key = `${t.toFixed(3)},${c.fwd.map((x) => x.toFixed(3))}`; if (key === q.last) return; q.last = key;
    if (atT !== t) { atT = t; const w = E.weightsAt('ruffle', t); for (let b = 0; b < NB; b++) { const v = mid[b]; for (let a = 0; a < 3; a++) { let p = RP.lo[a] + RP.size[a] * m0[3 * v + a] / 65535; for (let j = 0; j < RP.rank; j++) p += w[j] * mb[v * R3 + 3 * j + a]; at[3 * b + a] = p; } } }
    const f = c.fwd; for (let b = 0; b < NB; b++) { dep[b] = at[3 * b] * f[0] + at[3 * b + 1] * f[1] + at[3 * b + 2] * f[2]; ord[b] = b; } ord.sort((x, y) => dep[y] - dep[x]); q.list.write(ord);
  };
  // ---- loose fibres: one record of eight numbers each, the rest is arithmetic in the vertex shader. Three quarters stand on the glove, the others on ruffle (half of them at the hem) and band
  const NF = E.quality.fibres ?? 24000, fibre = NF && await (async () => {
    let seed = 7; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const rec = new Uint32Array(NF * 8), u16 = (x) => Math.max(0, Math.min(65535, Math.round(x * 65535))), GP = E.pools.glove, gm = E.geo.get('glove.m'), at3 = (v) => [0, 1, 2].map((c) => GP.lo[c] + GP.size[c] * gm[3 * v + c] / 65535);
    const tri = [], cdf = []; let sum = 0; const mesh = ['gloveD', 'gloveP'].map((n) => ({ v: E.geo.get(n + '.v'), uv: E.geo.get(n + '.uv'), i: E.geo.get(n + '.i'), q: M.meshes[n].uv, flat: new Uint16Array(b64(F[n === 'gloveD' ? 'vD' : 'vP']).slice().buffer) }));
    mesh.forEach((m, k) => { for (let i = 0; i < m.i.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => at3(m.v[m.i[i + j]])), u = b.map((x, j) => x - a[j]), w = c.map((x, j) => x - a[j]); sum += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]); tri.push(k, i); cdf.push(sum); } });
    const NB_ = 841, bandV = M.meshes.band.uv, rufV = M.meshes.ruffle.uv;
    for (let f = 0; f < NF; f++) {
      const o = 8 * f, z = rnd(); let kind, a, b, ua, ub, fa = 0, fb = 0, len = Math.min(0.16 - 0.30 * Math.log(1 - rnd() * 0.985), 1.6);
      if (z < 0.76) { const t = rnd() * sum; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const c = (lo + hi) >> 1; if (cdf[c] < t) lo = c + 1; else hi = c; } const m = mesh[kind = tri[2 * lo]], j = Math.floor(rnd() * 3), i = m.i[tri[2 * lo + 1] + j], k = m.i[tri[2 * lo + 1] + (j + 1) % 3];
        const pu = (i) => u16(m.q.lo[0] + m.q.size[0] * m.uv[2 * i] / 65535) | u16(m.q.lo[1] + m.q.size[1] * m.uv[2 * i + 1] / 65535) << 16, pf = (i) => m.flat[2 * i] | m.flat[2 * i + 1] << 16; a = GP.base + m.v[i]; b = GP.base + m.v[k]; ua = pu(i); ub = pu(k); fa = pf(i); fb = pf(k); }
      else if (z < 0.95) { kind = 2; const c = Math.floor(rnd() * (NC - 3)), r = rnd() < 0.5 ? NR - 6 + Math.floor(rnd() * 5) : 2 + Math.floor(rnd() * (NR - 4)), pu = (r, c) => u16(c / (NC - 1)) | u16(rufV.lo[1] + rufV.size[1] * r / (NR - 1)) << 16; a = RP.base + r * NC + c; b = a + NC + 1; ua = pu(r, c); ub = pu(r + 1, c + 1); len *= 0.85; }
      else { kind = 3; const B = E.pools.band, c = Math.floor(rnd() * (NB_ - 3)), r = Math.floor(rnd() * 10), pu = (r, c) => u16(c / (NB_ - 1)) | u16(bandV.lo[1] + bandV.size[1] * r / 10) << 16; a = B.base + r * NB_ + c; b = a + NB_ + 2; ua = pu(r, c); ub = pu(r + 1, c + 2); }
      rec.set([a, b, ua, ub, fa, fb, (Math.floor(rnd() * 255) | Math.min(255, Math.round(len / 2 * 255)) << 8 | Math.round((0.10 + 0.75 * rnd() * rnd()) * 255) << 16) >>> 0, (Math.floor(rnd() * 0x1fffffff) << 3 | kind) >>> 0], o);
    }
    const fib = V.storage(gpu, rec.byteLength, 'read-write'); fib.write(rec);
    V.compute(gpu, await E.shader('lace_seat'), { set: { fib, m0: maps.dorsal, m1: maps.palmar, m2: maps.ruffle, m3: maps.band, rep: S.rep } }).dispatch(Math.ceil(NF / 64));
    const fs = await E.shader('lace_fibre'), hairs = V.geometry(gpu, { label: 'fibre', buffers: [], vertexCount: 10, topology: 'triangle-strip' }), pool = [['glove', 0], ['glove', 0], ['ruffle', 0], ['band', 0]].map(([n]) => [E.pools[n].base, E.row(n, 0), E.row(n, 1), 0]);
    const one = (gain, instances) => { const d = V.draw(gpu, { label: 'loose fibres', shader: fs, geometry: hairs, instances, ...sheer, depth: { write: false } }); E.bind(d, fs); d.set({ fib, set_: { pool, gain, grow: 0, face: 0.22, pad: 0 } }); return d; };
    const tuft = 2.6 * 24000 / NF; return { view: one(tuft, NF), eye: one(3 * tuft, Math.floor(NF / 3)) };                  // real yarn has some forty times this much fluff: where a hair is thinner than a pixel it stands for a small tuft. The small picture for the pane does not need every one
  })();
  return { name: 'lace', fold, band, sorted, fibre,
    update(t, s, c) { if (s.morph <= 0.68) return; sort(sorted.view, t, c); if (E.view) sort(sorted.eye, t, E.eyeCam); },
    cloth(p, view, cam) { const m = E.state.morph, draw = (d) => { d.set({ cam }); p.draw(d); }; [d0, p0, d1, p1].forEach(draw); if (m > 0.80) draw(fold); if (m > 0.60) draw(band); if (m > 0.68) draw(sorted[view].d); if (fibre) draw(fibre[view]); },
  };
}
