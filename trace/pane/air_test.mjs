import { start, ROOT } from '../tools/node.mjs'; import { readFileSync, writeFileSync } from 'node:fs'; import * as V from 'vgpu/node';
const { E, gpu } = await start({ size: [540, 675], quality: { eyeRes: [432, 540] }, modules: await Promise.all(['skin', 'jewel', 'lace', 'pane'].map(async (m) => (await import(`../src/modules/${m}.js`)).default)) });
E.setLamp(new Float32Array(readFileSync(ROOT + '/work/lamp_0.00.f32').buffer.slice(0)));
const orb = (az, el, d, at) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return { eye: [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d], at, fov: 20 }; };
const N = 512, T = V.target(gpu, { size: [N, N], format: 'rgba16float' });
for (const [n, az, el, d] of [['m20', -20, 2, 785], ['m62', -62, 7, 900], ['m84', -84, 5, 860], ['m86', -86.2, 5, 860], ['m88', -88, 5, 860], ['m142', -142, 9, 820], ['p62', 62, 7, 900], ['up', -30, 80, 860]]) {
  E.view = orb(az, el, d, [0, 0, 20]); for (let i = 0; i < 2; i++) E.turn({ time: 0, morph: 1, skinOn: 1, glassOn: 1, key: [0, 0, 0.35, 0], picOn: 1, closed: 1, seed: 0, rate: 1 });
  let did = false; V.frame(gpu, (f) => f.pass({ target: T, clear: [0, 0, 0, 0] }, (p) => { did = E.pane.airScreen(p, n === 'p62' ? E.viewCam : E.camU.view); })); await gpu.settled();
  const px = await T.color.read({ mipLevel: 0, region: 'all' }); writeFileSync(`/tmp/pane/air_${n}.f16`, Buffer.from(px.buffer, px.byteOffset, px.byteLength)); console.log(n, 'drawn', did, 'weight', E.pane.airWeight(E.viewCam).toFixed(3), 'corners', JSON.stringify(E.pane.corners().slice(0, 2).map((q) => q.map((x) => +x.toFixed(3))))); }
const l = await E.readLamp(); writeFileSync('/tmp/pane/air.lamp', Buffer.from(l.buffer)); gpu.dispose(); process.exit(0);
