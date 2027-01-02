// reference3d.js: two slow, plain answers to hold the 3D solver against. One colour. Arrays are N^3, x fastest, then y (up), then z.
import { fanOf } from './tables3d.js';
/** The same sum as rhrc3d.wgsl, in double precision, written for reading. S radiance, a opacity (>= 1 solid). Returns { light, flow: [x, y, z] } */
export function solveCPU3D(S, a, N, { angles = 16, fan = 0, fans = 1, sky = 0 } = {}) {
  const light = new Float64Array(N ** 3), flow = [0, 1, 2].map(() => new Float64Array(N ** 3)), off = (L) => 2 * (L - 1) + Math.log2(L), tau = Float64Array.from(a, (v) => (v >= 1 ? Infinity : -Math.log1p(-Math.max(0, v))));
  const EMPTY = [0, 0, 1], hit = (rise, row) => Math.min(row, row + rise) <= N - 1 && Math.max(row, row + rise) >= 0;
  for (const d of fanOf(N, angles, fan, fans)) for (let q = 0; q < N; q++) {
    const at = (x, y, u) => { const z = u & (N - 1); return d.axis ? (x * N + y) * N + z : (z * N + y) * N + x; }, seen = (v) => (a[v] >= 1 || a[v] > 0 ? S[v] : 0);
    const door = (x, y) => { if (x < 0 || x >= N - 1 || y < 0 || y >= N) return [0, 1]; const u = q + d.shift[x], w = q + d.shift[x + 1]; if ((u & -N) !== (w & -N)) return [sky, 0]; if (u === w) return [0, 1]; const A = at(x + 1, y, u), B = at(x, y, w), s = Math.min(1, Math.max(0, 2 * Math.min(a[A], a[B]) - 1)); return [0.5 * s * (S[A] + S[B]), 1 - s]; };
    for (const o of [0, 1]) {
      const id = (c, r) => (o ? at(r, c, q + d.shift[r]) : at(c, r, q + d.shift[c])), H = [d.half[2 * o], d.half[2 * o + 1]], cone = (L, R) => d.cones[o][off(L) + R + L];
      const T_ = [0, 1].map((k) => Float64Array.from({ length: N * N }, (_, i) => Math.exp(-tau[id((i / N) | 0, i % N)] * H[k]))), half = (c, k, r) => (r < 0 || r >= N ? EMPTY : [seen(id(c, r)) * (1 - T_[k][c * N + r]), 0, T_[k][c * N + r]]);
      const parts = (c, R, row) => { const k = Math.abs(R), p = half(c, k, row), s = half(c, k, row + R); return [p, s, o && R ? door(R > 0 ? row : row - 1, c) : [0, 1], o ? [0, 1] : row + R >= 0 && row + R < N ? door(c, row + R) : [0, 1]]; };
      const leaf = (c, R, row) => { const [p, s, m, e] = parts(c, R, row); return [e[0] + e[1] * (s[0] + s[2] * (m[0] + m[1] * p[0])), p[0] + p[2] * (m[0] + m[1] * (s[0] + s[2] * e[0])), p[2] * m[1] * s[2] * e[1]]; };
      const lv = { 1: new Map() }, key = (L, b, R, row) => (b * (2 * L + 1) + R + L) * 4 * N + row + N, get = (L, b, R, row) => (hit(R, row) ? lv[L].get(key(L, b, R, row)) : EMPTY), rows = function* (R) { for (let r = Math.max(-N, -Math.max(R, 0)); r < N + Math.max(-R, 0); r++) if (hit(R, r)) yield r; };
      for (let c = 0; c < N; c++) for (const R of [-1, 0, 1]) for (const r of rows(R)) lv[1].set(key(1, c, R, r), leaf(c, R, r));
      const split = (R) => (R & 1 ? [[(R - 1) / 2, 0.5], [(R + 1) / 2, 0.5]] : [[R / 2, 1]]);
      for (let L = 2; L < N; L *= 2) { lv[L] = new Map(); for (let b = 0; b < N / L; b++) for (let R = -L; R <= L; R++) for (const r of rows(R)) { const s = [0, 0, 0]; for (const [h, w] of split(R)) { const x = get(L / 2, 2 * b, h, r), y = get(L / 2, 2 * b + 1, R - h, r + h); s[0] += w * (y[0] + y[2] * x[0]); s[1] += w * (x[1] + x[2] * y[1]); s[2] += w * x[2] * y[2]; } lv[L].set(key(L, b, R, r), s); } }
      let ad = null;
      for (let L = N / 2; L >= 1; L /= 2) { const nw = new Map(), P = 2 * L, add = (k, g, h) => { const v = nw.get(k); if (v) { v[0] += g; v[1] += h; } else nw.set(k, [g, h]); };
        for (let b = 0; b < N / P; b++) for (let R = -P; R <= P; R++) for (const [h, w] of split(R)) { const c = cone(P, R); for (let r = -2 * N; r < 3 * N; r++) { const e1 = hit(h, r), e2 = hit(R - h, r + h); if (!e1 && !e2) continue; const m = ad ? ad.get(key(P, b, R, r)) ?? [0, 0] : [c * sky, c * sky], x = get(L, 2 * b, h, r), y = get(L, 2 * b + 1, R - h, r + h);
          if (e1) add(key(L, 2 * b, h, r), w * (c * y[1] + y[2] * m[0]), w * m[1]); if (e2) add(key(L, 2 * b + 1, R - h, r + h), w * m[0], w * (c * x[0] + x[2] * m[1])); } } ad = nw; }
      const give = (c, r, k, sum, fwd, dr) => { if (r < 0 || r >= N) return; const v = id(c, r); if (a[v] >= 1) return; const s = tau[v] * H[k], f = s < 1e-9 ? 1 : (1 - Math.exp(-s)) / s; light[v] += sum * H[k] * f; const e = 0.5 * f * fwd, X = o ? e * dr : e, Y = o ? e : e * dr; flow[1][v] += Y; flow[d.axis ? 2 : 0][v] += X; flow[d.axis ? 0 : 2][v] += X * d.slope; };
      for (let c = 0; c < N; c++) for (const R of [-1, 0, 1]) { const cn = cone(1, R), k = Math.abs(R); for (const r of rows(R)) { const [g, h] = ad.get(key(1, c, R, r)), [p, s, m, e] = parts(c, R, r), b1 = cn * e[0] + e[1] * g, b2 = cn * m[0] + m[1] * (cn * s[0] + s[2] * b1), f = cn * m[0] + m[1] * (cn * p[0] + p[2] * h); give(c, r, k, b2 + h, h - b2, R); give(c, r + R, k, b1 + f, f - b1, R); } }
      for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) { const v = id(c, r); if (a[v] >= 1) continue; for (const R of [-1, 0, 1]) { const x = tau[v] * H[R ? 1 : 0]; light[v] += 4 * cone(1, R) * H[R ? 1 : 0] * (x < 1e-6 ? x / 2 : 1 - (1 - Math.exp(-x)) / x) * seen(v); } }
    } }
  return { light, flow };
}
/** Straight rays through voxels that are exact boxes, each starting at its own point inside the voxel it is for. points: indices of voxels. Returns [mean radiance, flow x, y, z] per point */
export function traceCPU3D(S, a, N, points, { rays = 4096, sky = 0 } = {}) {
  let seed = 1; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, tau = Float64Array.from(a, (v) => (v >= 1 ? Infinity : -Math.log1p(-Math.max(0, v)))), step = [1, N, N * N];
  return points.map((v0) => { const o = [0, 0, 0, 0], at = [v0 % N, ((v0 / N) | 0) % N, (v0 / (N * N)) | 0], turn = rnd() * 7;
    for (let i = 0; i < rays; i++) { const y = 1 - (2 * (i + 0.5)) / rays, r = Math.sqrt(1 - y * y), f = turn + i * 2.399963229728653, d = [r * Math.cos(f), y, r * Math.sin(f)], c = [...at], t = [], dt = []; for (let k = 0; k < 3; k++) { const u = rnd(); dt[k] = Math.abs(1 / d[k]); t[k] = (d[k] > 0 ? 1 - u : u) * dt[k]; }
      let v = v0, s = 0, T = 1, L = 0;
      for (;;) { const k = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : t[1] < t[2] ? 1 : 2; if (tau[v] > 0) { const q = Math.exp(-tau[v] * (t[k] - s)); L += T * (1 - q) * S[v]; T *= q; if (T < 1e-6) break; } s = t[k]; t[k] += dt[k]; const e = d[k] > 0 ? 1 : -1; c[k] += e; if (c[k] < 0 || c[k] >= N) { L += T * sky; break; } v += e * step[k]; }
      o[0] += L / rays; for (let k = 0; k < 3; k++) o[k + 1] -= (L * d[k]) / rays; }          // seen along d, so travelling along -d
    return o; });
}
