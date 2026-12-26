// own_loop.mjs: our half of own_loop.py. The lamp and the picture the page's engine settles on, at any of the 24 poses in data/geo.json (pose p is second p / 2.4 of the hand's ten). node audit/own_loop.mjs 0
import { start, ROOT } from '../tools/node.mjs'; import { writeFileSync } from 'node:fs'; import skin from '../src/modules/skin.js'; import jewel from '../src/modules/jewel.js'; import lace from '../src/modules/lace.js';
const { E, gpu } = await start({ size: [432, 540], quality: { eyeRes: [432, 540] }, modules: [skin, jewel, lace] }), base = { morph: 1, skinOn: 1, glassOn: 0, haze: 0, seed: 0, rate: 1, keep: 0, grab: 1, macro: 0, onPane: 0, key: [0, 0, 0.3, 0], keyCol: [900, 774, 648, 0.35], dive: 0, aperture: 0, closed: 1, picOn: 1 }; E.view = null;
const save = (n, a) => writeFileSync(`${ROOT}/audit/data/${n}.f32`, Buffer.from(a.buffer, a.byteOffset, a.byteLength));
for (const p of process.argv.slice(2).map(Number)) {
  if (!(Number.isInteger(p) && p >= 0 && p < 24)) throw new RangeError(`pose ${p}: 0 to 23`);
  const time = p / 2.4; E.setLamp(new Float32Array(2240).fill(0.5)); for (let i = 0; i < 30; i++) E.turn({ ...base, time });
  const lamp = await E.readLamp(); E.turn({ ...base, time, rate: 0 }); save(`own_${p}_pic`, new Float32Array(await E.pic0.color.readFloats({ mipLevel: 0, region: 'all' }))); save(`own_${p}_lamp`, lamp);      // the picture under that very lamp
}
gpu.dispose(); process.exit(0);
