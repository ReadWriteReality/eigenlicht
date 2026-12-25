import { start, save } from './node.mjs';
const t0 = performance.now(), { E, gpu } = await start({ quality: { eyeRes: [432, 540] } }); console.log('ready', Math.round(performance.now() - t0), 'ms');
const show = async (tag) => { const l = await E.readLamp(); console.log(tag, 'gain', [...l.slice(720, 723)].map((x) => x.toFixed(4)).join(' '), 'change', [...l.slice(728, 731)].map((x) => x.toFixed(4)).join(' ')); };
E.state.shadow = false;
let t = performance.now();
E.turn({ time: 0, key: [-40, 10, 0.5, 1], keyCol: [900, 774, 648, 0.4], closed: 0, picOn: 0, rate: 1 }); await gpu.settled(); await show('one pixel'); await save(E, 'shots/first_0.png'); console.log('ms', Math.round(performance.now() - t));
E.turn({ closed: 0, rate: 1 });
for (let k = 1; k <= 24; k++) { E.turn({ key: [-40, 10, 0.5, 0], closed: 1, picOn: 1, rate: 1 }); if ([1, 2, 3, 4, 8, 16, 24].includes(k)) { t = performance.now(); await show('pass ' + k); await save(E, `shots/first_${k}.png`); } }
gpu.dispose(); process.exit(0);
