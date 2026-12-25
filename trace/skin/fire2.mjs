// the same, in the film: node fire2.mjs 96.5 mods
import { start, ROOT } from '/home/claude/eigen/tools/node.mjs'; import { readFileSync } from 'node:fs'; import { film } from '/home/claude/eigen/src/film.js';
const T = process.argv[2].split(',').map(Number), mods = process.argv[3].split(','), front = process.argv[4] === 'front', parts = process.argv[5] ? JSON.parse(process.argv[5]) : undefined;
const { E, gpu } = await start({ size: [432, 540], quality: { eyeRes: [432, 540] }, modules: await Promise.all(mods.map(async (m) => (await import(`/home/claude/eigen/src/modules/${m}.js`)).default)) });
E.setLamp(new Float32Array(readFileSync(`${ROOT}/work/lamp_0.00.f32`).buffer.slice(0)));
for (const t of T) { const { s, view } = film(t, { thread: E.thread }); E.view = front ? null : view; for (let i = 0; i < 2; i++) E.turn({ ...s, rate: 1, ...(parts ? { skinParts: parts } : {}) }); await gpu.settled(); const l = await E.readLamp(), px = await (E.view ? E.eyeT : E.viewT).colors[0].readFloats({ mipLevel: 0, region: 'all' }), top = []; for (let i = 0; i < 432 * 540; i++) if (!(px[4 * i] < 5.5)) top.push([px[4 * i], i % 432, i / 432 | 0, px[4 * i + 1], px[4 * i + 2]]); top.sort((a, b) => b[0] - a[0]);
  console.log('film', t, 'time', s.time.toFixed(4), 'gain', [...l.slice(720, 723)].map((x) => x.toFixed(3)).join(), 'hot', top.length, top.slice(0, 8).map((q) => q.map((x) => +x.toFixed(2)).join('/')).join('  ')); }
gpu.dispose(); process.exit(0);
