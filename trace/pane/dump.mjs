// dump the converged picture (linear light, 432x540) and the lamp numbers for the Cycles check
import { start, ROOT } from '/home/claude/eigen/tools/node.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const { E, gpu } = await start({ size: [540, 675], quality: { eyeRes: [432, 540] }, modules: await Promise.all(['skin', 'jewel', 'lace'].map(async (m) => (await import(`/home/claude/eigen/src/modules/${m}.js`)).default)) });
E.setLamp(new Float32Array(readFileSync(ROOT + '/work/lamp_0.00.f32').buffer.slice(0))); E.view = null; for (let i = 0; i < 3; i++) E.turn({ time: 0, glassOn: 0 }); await gpu.settled();
const px = await E.pic0.color.read({ mipLevel: 0, region: 'all' }); writeFileSync('/tmp/pane/pic.f16', Buffer.from(px.buffer, px.byteOffset, px.byteLength)); const l = await E.readLamp(); writeFileSync('/tmp/pane/lamp.f32', Buffer.from(l.buffer)); console.log('gain', l.slice(720, 723), 'mul', l.slice(724, 727), px.byteLength);
gpu.dispose(); process.exit(0);
