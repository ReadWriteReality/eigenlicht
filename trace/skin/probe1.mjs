// look at the static attributes: do skin and glove share vertices, where do the nail normals point, how big are gaps
import { readFileSync } from 'node:fs';
import { openGeo } from '/home/claude/eigen/src/data.js';
const geo = await openGeo(JSON.parse(readFileSync('/home/claude/eigen/data/geo.json', 'utf8'))), M = geo.meta;
const mean = (pool) => { const p = M.pools[pool], m = geo.get(pool + '.m'), o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) o[3 * i + a] = p.lo[a] + p.size[a] * m[3 * i + a] / 65535; return o; };
const nmean = (pool) => { const p = M.pools[pool], m = geo.get(pool + '.nm'), o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const l = Math.hypot(m[3 * i], m[3 * i + 1], m[3 * i + 2]); for (let a = 0; a < 3; a++) o[3 * i + a] = m[3 * i + a] / l; } return o; };
const S = mean('skin'), SN = nmean('skin'), G = mean('glove'), GN = nmean('glove');
for (const k of ['D', 'P']) {
  const sv = geo.get('skin' + k + '.v'), gv = geo.get('glove' + k + '.v'), su = geo.get('skin' + k + '.uv'), gu = geo.get('glove' + k + '.uv'), si = geo.get('skin' + k + '.i'), gi = geo.get('glove' + k + '.i');
  let same = 0; for (let i = 0; i < su.length; i++) same += su[i] === gu[i]; let ti = 0; for (let i = 0; i < si.length; i++) ti += si[i] === gi[i];
  const gap = geo.get('glove' + k + '.gap'), gm = M.meshes['glove' + k].gap; let d = [], g2 = [], lat = [];
  for (let i = 0; i < sv.length; i++) { const a = sv[i], b = gv[i]; const dx = [0, 1, 2].map((q) => G[3 * b + q] - S[3 * a + q]); const nn = dx[0] * SN[3 * a] + dx[1] * SN[3 * a + 1] + dx[2] * SN[3 * a + 2]; d.push(nn); lat.push(Math.sqrt(Math.max(0, dx[0] ** 2 + dx[1] ** 2 + dx[2] ** 2 - nn * nn))); g2.push(gm.lo[0] + gm.size[0] * gap[i] / 65535); }
  const q = (a) => { const s = [...a].sort((x, y) => x - y); return [0.01, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99].map((t) => s[Math.floor(t * (s.length - 1))].toFixed(2)).join(' '); };
  console.log(k, 'same uv', same / su.length, 'same idx', ti / si.length, 'len', si.length, gi.length); console.log('  normal gap from positions', q(d)); console.log('  lateral', q(lat)); console.log('  gap attribute', q(g2));
  let c = 0, md = 0, ma = 0; for (let i = 0; i < d.length; i++) { md += d[i]; ma += g2[i]; } md /= d.length; ma /= d.length; let sa = 0, sb = 0, sab = 0; for (let i = 0; i < d.length; i++) { sa += (d[i] - md) ** 2; sb += (g2[i] - ma) ** 2; sab += (d[i] - md) * (g2[i] - ma); } console.log('  corr', sab / Math.sqrt(sa * sb));
}
// nails: five plates? normals against the nearest skin normal
const N = mean('nail'), NN = nmean('nail'), nv = geo.get('nail.v'), nu = geo.get('nail.uv');
let agree = 0, tot = 0, dist = [];
for (let i = 0; i < M.pools.nail.count; i += 27) { let b = -1, bd = 1e9; for (let j = 0; j < 40000; j++) { const e = (S[3 * j] - N[3 * i]) ** 2 + (S[3 * j + 1] - N[3 * i + 1]) ** 2 + (S[3 * j + 2] - N[3 * i + 2]) ** 2; if (e < bd) { bd = e; b = j; } } const dt = SN[3 * b] * NN[3 * i] + SN[3 * b + 1] * NN[3 * i + 1] + SN[3 * b + 2] * NN[3 * i + 2]; agree += dt > 0; tot++; dist.push(Math.sqrt(bd)); }
console.log('nail normals agree with the skin under them', agree, '/', tot, 'distance', dist.sort((a, b) => a - b).filter((_, i) => i % 40 === 0).map((x) => x.toFixed(2)).join(' '));
// winding against normals
for (const [mesh, pool, P, Nn] of [['skinD', 'skin', S, SN], ['skinP', 'skin', S, SN], ['skinA', 'skin', S, SN], ['nail', 'nail', N, NN], ['gloveD', 'glove', G, GN], ['gloveP', 'glove', G, GN]]) { const v = geo.get(mesh + '.v'), I = geo.get(mesh + '.i'); let ok = 0, n = 0; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [v[I[t]], v[I[t + 1]], v[I[t + 2]]]; const e = [0, 1, 2].map((q) => P[3 * b + q] - P[3 * a + q]), f = [0, 1, 2].map((q) => P[3 * c + q] - P[3 * a + q]); const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const s = x[0] * Nn[3 * a] + x[1] * Nn[3 * a + 1] + x[2] * Nn[3 * a + 2]; ok += s > 0; n++; } console.log(mesh, 'winding agrees with normals', (ok / n).toFixed(4)); }
