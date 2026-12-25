// find the pixels that upset the exposure at one moment of the hand: node fire.mjs time mods [parts]
import { start, save, ROOT } from '/home/claude/eigen/tools/node.mjs'; import { readFileSync } from 'node:fs';
const T = process.argv[2].split(',').map(Number), mods = process.argv[3].split(','), parts = process.argv[4] ? JSON.parse(process.argv[4]) : undefined;
const { E, gpu } = await start({ size: [432, 540], quality: { eyeRes: [432, 540] }, modules: await Promise.all(mods.map(async (m) => (await import(`/home/claude/eigen/src/modules/${m}.js`)).default)) });
const base = { morph: 1, skinOn: 1, glassOn: 0, key: [0, 0, 0.35, 0], keyCol: [1, 1, 1, 0.3], picOn: 1, closed: 1, seed: 0, rate: 1, keep: 0, ...(parts ? { skinParts: parts } : {}) };
E.setLamp(new Float32Array(readFileSync(`${ROOT}/work/lamp_0.00.f32`).buffer.slice(0))); E.view = null;
for (const time of T) { for (let i = 0; i < 2; i++) E.turn({ ...base, time }); await gpu.settled(); const l = await E.readLamp(), px = await E.viewT.colors[0].readFloats({ mipLevel: 0, region: 'all' }); const top = []; for (let i = 0; i < 432 * 540; i++) { const r = px[4 * i]; if (!(r < 6)) top.push([r, i % 432, i / 432 | 0, px[4 * i + 1], px[4 * i + 2]]); } top.sort((a, b) => b[0] - a[0]);
  let mx = 0; for (let i = 0; i < 432 * 540; i++) mx = Math.max(mx, px[4 * i]); console.log('time', time, 'gain', [...l.slice(720, 723)].map((x) => x.toFixed(3)).join(), 'max red', mx.toFixed(2), 'hot', top.length, top.slice(0, 6).map((q) => q.map((x) => +x.toFixed(2)).join('/')).join('  ')); }
gpu.dispose(); process.exit(0);
