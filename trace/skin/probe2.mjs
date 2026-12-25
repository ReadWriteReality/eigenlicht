import { readFileSync } from 'node:fs';
import { openGeo } from '/home/claude/eigen/src/data.js';
const geo = await openGeo(JSON.parse(readFileSync('/home/claude/eigen/data/geo.json', 'utf8'))), M = geo.meta;
const mean = (pool) => { const p = M.pools[pool], m = geo.get(pool + '.m'), o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) o[3 * i + a] = p.lo[a] + p.size[a] * m[3 * i + a] / 65535; return o; };
const nmean = (pool) => { const p = M.pools[pool], m = geo.get(pool + '.nm'), o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const l = Math.hypot(m[3 * i], m[3 * i + 1], m[3 * i + 2]); for (let a = 0; a < 3; a++) o[3 * i + a] = m[3 * i + a] / l; } return o; };
const S = mean('skin'), SN = nmean('skin'), N = mean('nail'), NN = nmean('nail'), nv = geo.get('nail.v'), nu = geo.get('nail.uv'), nI = geo.get('nail.i');
const sv = geo.get('skinD.v'), pv = geo.get('skinP.v'), nailAttr = geo.get('skinD.nail'), nm = M.meshes.skinD.nail, info = geo.get('skinD.info'), im = M.meshes.skinD.info;
// connected plates
const par = Array.from({ length: M.pools.nail.count }, (_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }; for (let t = 0; t < nI.length; t += 3) { const a = find(nv[nI[t]]), b = find(nv[nI[t + 1]]), c = find(nv[nI[t + 2]]); par[a] = b; par[find(b)] = find(c); }
const plates = new Map(); for (let i = 0; i < M.pools.nail.count; i++) { const r = find(i); if (!plates.has(r)) plates.set(r, []); plates.get(r).push(i); }
console.log('plates', plates.size, [...plates.values()].map((p) => p.length).join(' '));
for (const p of plates.values()) {
  const c = [0, 1, 2].map((a) => p.reduce((s, i) => s + N[3 * i + a], 0) / p.length), n = [0, 1, 2].map((a) => p.reduce((s, i) => s + NN[3 * i + a], 0) / p.length);
  let ag = 0, k = 0, ds = []; for (const i of p.filter((_, q) => q % 9 === 0)) { let b = -1, bd = 1e9; for (let j = 0; j < M.pools.skin.count; j++) { const e = (S[3 * j] - N[3 * i]) ** 2 + (S[3 * j + 1] - N[3 * i + 1]) ** 2 + (S[3 * j + 2] - N[3 * i + 2]) ** 2; if (e < bd) { bd = e; b = j; } } const dt = SN[3 * b] * NN[3 * i] + SN[3 * b + 1] * NN[3 * i + 1] + SN[3 * b + 2] * NN[3 * i + 2]; ag += dt > 0; k++; const h = (N[3 * i] - S[3 * b]) * SN[3 * b] + (N[3 * i + 1] - S[3 * b + 1]) * SN[3 * b + 1] + (N[3 * i + 2] - S[3 * b + 2]) * SN[3 * b + 2]; ds.push(h); }
  ds.sort((a, b) => a - b); console.log('plate centre', c.map((x) => x.toFixed(1)).join(','), 'normal', n.map((x) => x.toFixed(2)).join(','), 'agree with skin normal', ag, '/', k, 'height over skin', ds[0].toFixed(2), ds[ds.length >> 1].toFixed(2), ds[ds.length - 1].toFixed(2)); }
// uv layout of a plate: rows x cols
const p0 = [...plates.values()][0]; console.log('first plate uv (first 40):', p0.slice(0, 40).map((i) => { const q = nv.indexOf(i); return `${(nu[2 * q] / 65535 * 2 - 1).toFixed(2)},${(nu[2 * q + 1] / 65535).toFixed(2)}`; }).join(' '));
console.log('nail vid identity', nv.every((v, i) => v === i));
// skin order in the pool: which vids belong to which mesh
for (const m of ['skinD', 'skinP', 'skinA']) { const v = geo.get(m + '.v'); console.log(m, 'vid range', Math.min(...v), v.reduce((a, b) => Math.max(a, b), 0)); }
const dset = new Set(sv), both = [...pv].filter((v) => dset.has(v)).length, aset = new Set(geo.get('skinA.v')); console.log('shared D/P', both, 'A/D', [...sv].filter((v) => aset.has(v)).length, 'A/P', [...pv].filter((v) => aset.has(v)).length);
