// private bench: any camera, several shots per start.  node look.mjs name:az,el,d,x,y,z[;k=v...] ... --size 800x1000 --mods skin,jewel,lace --set '{}' --time 0
import { start, save, ROOT } from '/home/claude/eigen/tools/node.mjs'; import { VIEWS } from '/home/claude/eigen/tools/views.mjs'; import { readFileSync, existsSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const shots = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && !(l[i - 1] ?? '').startsWith('--')), [w, h] = arg('size', '600x750').split('x').map(Number), set = JSON.parse(arg('set', '{}')), lens = JSON.parse(arg('lens', '{}')), out = arg('out', '/tmp/lace/');
const orb = (az, el, d, at) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return { eye: [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d], at, fov: +arg('fov', 20) }; };
const mods = arg('mods', 'skin,jewel,lace').split(','), q = JSON.parse(arg('q', '{}'));
const { E, gpu } = await start({ size: [w, h], quality: { eyeRes: [432, 540], ...q }, modules: await Promise.all(mods.map(async (m) => (await import(`/home/claude/eigen/src/modules/${m}.js`)).default)) });
const base = { time: 0, morph: 1, skinOn: 1, glassOn: 0, key: [0, 0, 0.35, 0], keyCol: [1, 1, 1, 0.3], picOn: 1, closed: 1, seed: 0, rate: 1, keep: 0 };
for (const s of shots) { const [name, spec] = s.split(':'); let st = { ...base }, turns = 1;
  if (VIEWS[spec ?? name]) { const { view, settle, ...o } = VIEWS[spec ?? name]; E.view = view; Object.assign(st, o); if (settle === 0) turns = 2; } else { const n = spec.split(',').map(Number); E.view = orb(n[0], n[1], n[2], n.slice(3, 6)); }
  Object.assign(st, set); if (arg('time')) st.time = +arg('time');
  const lf = `${ROOT}/work/lamp_${st.time.toFixed(2)}.f32`; if (st.closed && existsSync(lf)) E.setLamp(new Float32Array(readFileSync(lf).buffer.slice(0))); else if (!st.closed) E.setLamp(new Float32Array(1600));
  if (arg('fake')) { const { fake } = await import(arg('fake')); fake(E, st); }
  for (let i = 0; i < +arg('turns', turns); i++) E.turn(st); await gpu.settled(); await save(E, `${out}${name}.png`, { set: lens }); console.log(name, 'done'); }
gpu.dispose(); process.exit(0);
