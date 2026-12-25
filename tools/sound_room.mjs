// sound_room.mjs: measure the room. Light one of the 180 places of the glass, look, write down what comes back to every place. 180 looks = one matrix per colour.
// This is the picture's own "light it, look at it, show it" as numbers, taken from the running engine, so the sound can use the same room.
//   ./tools/slot.sh node tools/sound_room.mjs            -> work/sound/room.f32  (3 x 180 x 180: colour, seen at, lit at)  + work/sound/stand.f32 (20 instants of the hand's 10 s loop, converged, 180 x rgb)
//   ... --only stand | matrix     --res 432x540
import { start, ROOT } from './node.mjs'; import { writeFileSync, mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, only = arg('only', 'both'), res = arg('res', '432x540').split('x').map(Number), OUT = ROOT + '/work/sound/';
mkdirSync(OUT, { recursive: true });
const { E, gpu } = await start({ size: res, quality: { eyeRes: res, msaa: false } }), N = 180, base = { time: 0, morph: 1, skinOn: 1, glassOn: 0, key: [0, 0, 0.35, 0], keyCol: [1, 1, 1, 0.3], picOn: 0, closed: 1, seed: 0, rate: 1, keep: 0, shadow: false };
if ('grab' in E.state) base.grab = 1;
const seen = async () => new Float32Array(await E.R.tmp.read()).slice(0, N * 4);
const t0 = performance.now();
if (only !== 'stand') {
  const A = new Float32Array(3 * N * N), U = 400; let t = performance.now();
  for (let j = 0; j < N; j++) { const l = new Float32Array(E.R.lamp.gpu ? 1600 : 1600); for (let c = 0; c < 3; c++) l[4 * j + c] = U; l[720] = l[721] = l[722] = 1e5; E.setLamp(l);      // [180] is the exposure of the look before: large, so that the guard in reduce.wgsl lets everything through
    E.turn(base); await gpu.settled(); const s = await seen(); for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) A[(c * N + i) * N + j] = s[4 * i + c] / U;
    if (j % 20 === 0) console.log('lit place', j, 'comes back', A.slice().reduce((a, b) => a + b, 0).toExponential(2), Math.round((performance.now() - t) / (j + 1)), 'ms each'); }
  writeFileSync(OUT + 'room.f32', Buffer.from(A.buffer));
}
if (only !== 'matrix') {                                    // the photograph through the hand's loop: 20 instants, each converged from the one before
  const K = 20, S = new Float32Array(K * N * 3); E.setLamp(new Float32Array(1600).fill(1));
  for (let i = 0; i < 14; i++) E.turn({ ...base, picOn: 1 }); await gpu.settled();
  for (let k = 0; k < K; k++) { for (let i = 0; i < 7; i++) E.turn({ ...base, picOn: 1, time: 10 * k / K }); await gpu.settled(); const l = await E.readLamp(); for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) S[(k * N + i) * 3 + c] = l[4 * i + c]; console.log('instant', k, 'change', l[728].toExponential(1)); }
  writeFileSync(OUT + 'stand.f32', Buffer.from(S.buffer));
}
console.log('done in', Math.round((performance.now() - t0) / 1000), 's'); gpu.dispose(); process.exit(0);
