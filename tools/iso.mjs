// iso.mjs: look at the scene. node tools/iso.mjs [--views hero,side|all] [--mods skin,lace,jewel] [--only lace] [--size 540x675] [--t 0] [--out name] [--turns 1] [--raw] [--set '{"morph":0.3}'] [--lens '{"exposure":1}']
// The light has settled before a view is drawn: it comes from work/lamp_<time>.f32 if an earlier run left it there, or else from six looks and their mixture (src/settle.js). --turns counts what comes after that.
import { start, save, ROOT } from './node.mjs'; import { VIEWS } from './views.mjs'; import { settle as sixLooks } from '../src/settle.js'; import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, has = (k) => process.argv.includes('--' + k);
const names = arg('views', 'hero') === 'all' ? Object.keys(VIEWS) : arg('views', 'hero').split(','), [w, h] = arg('size', '540x675').split('x').map(Number), out = arg('out', arg('only', 'scene')), tOver = arg('t', null), set = JSON.parse(arg('set', '{}')), lens = JSON.parse(arg('lens', '{}'));
const all = readdirSync(ROOT + '/src/modules').filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)), rank = ['skin', 'jewel', 'lace']; let mods = arg('mods', null)?.split(',') ?? [...rank, ...all.filter((m) => !rank.includes(m) && !['index', 'sound', 'touch', 'film', 'captions'].includes(m))]; if (arg('only', null)) mods = arg('only').split(',');
const t0 = performance.now(), { E, gpu } = await start({ size: [w, h], quality: { eyeRes: [432, 540] }, modules: await Promise.all(mods.map(async (m) => (await import(`../src/modules/${m}.js`)).default)) });
console.log(`[iso] ${mods.join(' ')} ready in ${Math.round(performance.now() - t0)} ms`);
const files = []; const base = { time: 0, morph: 1, skinOn: 1, glassOn: 0, key: [0, 0, 0.35, 0], keyCol: [1, 1, 1, 0.3], picOn: 1, closed: 1, seed: 0, rate: 1, keep: 0, grab: 1 };
for (const n of names) { const { view, settle = 1, ...o } = VIEWS[n], s = { ...base, ...o, ...set }; if (tOver !== null) s.time = +tOver; E.view = view;
  const lf = `${ROOT}/work/lamp_${s.time.toFixed(2)}.f32`, whole = settle && s.morph === 1, kept = whole && existsSync(lf);      // the converged light at this instant, so that one turn is enough to look. It is the finished hand's: on the way there (morph < 1) the light is another
  const alone = s.closed && s.picOn && s.grab && s.rate === 1 && !s.seed && !s.key[3], looks = settle && !kept && alone ? 6 : 0;      // the mixture holds only while nothing but the picture lights the hand. With --set key, seed ... the loop has to do it: 14 turns
  const t = performance.now(), turns = +arg('turns', settle && !kept && !alone ? 14 : 2);
  if (kept) E.setLamp(new Float32Array(readFileSync(lf).buffer.slice(0))); else if (!settle) E.setLamp(new Float32Array(2240)); else if (looks) await sixLooks(E, s, looks);
  for (let i = 0; i < turns; i++) E.turn(s); await gpu.settled(); const l = await E.readLamp();
  if (whole && !kept && !has('nolamp') && mods.length >= 3) writeFileSync(lf, Buffer.from(l.buffer));
  const f = `${ROOT}/shots/${out}_${n}.png`; await save(E, f, { set: lens }); files.push(f); console.log(`[iso] ${n}: gain ${[...l.slice(720, 723)].map((x) => x.toFixed(3))} change ${l[728].toExponential(1)} ${looks + turns} turns, ${Math.round((performance.now() - t) / (looks + turns))} ms/turn -> ${f.replace(ROOT + '/', '')}`); }
if (files.length > 1) { execFileSync('python3', [ROOT + '/tools/sheet.py', `${ROOT}/shots/sheet_${out}.png`, String(Math.min(4, files.length)), '430', ...files]); console.log(`[iso] sheet -> shots/sheet_${out}.png`); }
gpu.dispose(); process.exit(0);
