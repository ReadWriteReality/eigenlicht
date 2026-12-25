// light on the nails against light on the skin round them, read back from the engine
import { readFileSync, existsSync } from 'node:fs';
import { start, ROOT } from '/home/claude/eigen/tools/node.mjs';
import { half } from '/home/claude/eigen/src/data.js';
const mods = await Promise.all(['skin', 'jewel', 'lace'].map(async (m) => (await import(`/home/claude/eigen/src/modules/${m}.js`)).default));
const { E, gpu } = await start({ size: [270, 338], quality: { eyeRes: [432, 540] }, modules: mods });
const lf = `${ROOT}/work/lamp_0.00.f32`; if (existsSync(lf)) E.setLamp(new Float32Array(readFileSync(lf).buffer.slice(0)));
for (let i = 0; i < 2; i++) E.turn({ time: 0 }); await gpu.settled();
const L = new Uint32Array(await E.R.lit.read()), Vx = new Uint32Array(await E.R.vtx.read()), F = new Float32Array(Vx.buffer);
const lit = (r) => { const a = L[4 * r], b = L[4 * r + 1], c = L[4 * r + 2]; return [half(a & 65535), half(a >>> 16), half(b & 65535), half(b >>> 16), half(c & 65535), half(c >>> 16)]; };
const lamp = await E.readLamp(); console.log('gain', lamp.slice(720, 723), 'mul', lamp.slice(724, 727));
const base = E.pools.nail.base;
for (let p = 0; p < 5; p++) { const s = [0, 0, 0, 0, 0, 0]; const ctr = [0, 0, 0]; for (let i = 0; i < 1080; i++) { const q = lit(base + p * 1080 + i); q.forEach((x, k) => s[k] += x / 1080); for (let a = 0; a < 3; a++) ctr[a] += F[4 * (base + p * 1080 + i) + a] / 1080; }
  let t = [0, 0, 0, 0, 0, 0], n = 0; for (let j = 0; j < E.pools.skin.count; j++) { const d = Math.hypot(F[4 * j] - ctr[0], F[4 * j + 1] - ctr[1], F[4 * j + 2] - ctr[2]); if (d < 9) { lit(j).forEach((x, k) => t[k] += x); n++; } }
  console.log('plate', p, ctr.map((x) => x.toFixed(0)).join(','), 'nail e', s.map((x) => x.toFixed(4)).join(' '), '| skin within 9 mm', t.map((x) => (x / n).toFixed(4)).join(' '), n); }
gpu.dispose(); process.exit(0);
