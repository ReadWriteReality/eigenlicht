// fewer_looks.mjs: is the settled light there after six looks? The engine itself, from several first patches, against a run of 45 looks. No browser.
//   node tools/fewer_looks.mjs             the hand at 0 s and at 5 s; exit code 1 if a lamp ends up more than half a percent off
//   ... --looks 3                          too few: this one has to fail
//   ... --time 5   --starts 40,90   --res 432x540   --msaa 0
// The loop: every look's lamp becomes the next one. Mixed: src/settle.js. Then both draw one more picture, the one you would keep.
// All lamps go to work/looks/, for audit/fewer_looks.py, where numpy does the mixing.
import { start, ROOT } from './node.mjs'; import { mix, settle } from '../src/settle.js'; import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, list = (k, d) => arg(k, d).split(',').map(Number);
const N = 180, looks = +arg('looks', 6), LONG = 16, REF = 45, times = list('time', '0,5'), starts = list('starts', '40,63,78,90,101,127'), res = arg('res', '432x540').split('x').map(Number);
const { E, gpu } = await start({ size: res, quality: { eyeRes: res, msaa: arg('msaa', '1') === '1' } }), base = { morph: 1, skinOn: 1, glassOn: 0, haze: 0, seed: 0, rate: 1, keep: 0, grab: 1, macro: 0, onPane: 0, key: [0, 0, 0.3, 0], keyCol: [900, 774, 648, 0.35], dive: 0, aperture: 0, closed: 1, picOn: 1 };      // as in audit/ours.mjs
const patch = (b) => { const l = new Float32Array(2240).fill(1e-6); for (let c = 0; c < 3; c++) l[4 * b + c] = 60; l[720] = l[721] = l[722] = 1e5; return l; };       // one lit patch, and no guard on the exposure of the first look
const picture = async () => { const p = await E.pic0.color.readFloats({ mipLevel: 0, region: 'all' }), l = await E.readLamp(), o = new Float32Array(p.length / 4 * 3); for (let i = 0; i < p.length / 4; i++) for (let c = 0; c < 3; c++) o[3 * i + c] = p[4 * i + c] / l[720 + c]; return o; };      // linear light, exposure taken out
const total = (l, c) => { let s = 0; for (let b = 0; b < N; b++) s += l[4 * b + c]; return s; };
const lampOff = (l, u) => [0, 1, 2].map((c) => { const a = total(l, c), b = total(u, c); let d = 0; for (let i = 0; i < N; i++) d += Math.abs(l[4 * i + c] / a - u[4 * i + c] / b); return 50 * d; });      // % of a colour's light that sits in the wrong place
const picOff = (p, u) => { let d = 0, s = 0; for (let i = 0; i < p.length; i++) { d += Math.abs(p[i] - u[i]); s += Math.abs(u[i]); } return [100 * d / s]; };                                      // % the picture differs by, over all pixels
const run = async (first, turns, keep = {}) => { E.setLamp(first); const lamps = [first]; for (let i = 1; i <= turns; i++) { E.turn(base); lamps.push(await E.readLamp()); if (keep[i - 1]) keep[i - 1](await picture()); } return lamps; };
const save = (file, lamps) => writeFileSync(file, Buffer.concat(lamps.map((l) => Buffer.from(Float32Array.from(l.subarray(0, 736)).buffer)))), show = (a) => `${(a.reduce((s, x) => s + x, 0) / a.length).toFixed(3).padStart(7)} /${Math.max(...a).toFixed(3).padStart(7)}`;
let worst = 0; const settled = {}, t0 = performance.now(); base.time = times[0]; const cold = await settle(E, base, looks);       // before anything else has lit the hand: the engine starts all but dark, and that is where a renderer of stills begins
for (const time of times) {
  base.time = time; const D = `${ROOT}/work/looks/${time}/`; rmSync(D, { recursive: true, force: true }); mkdirSync(D, { recursive: true }); let ref; const long = await run(Float32Array.from({ length: 2240 }, (_, i) => (i > 719 && i < 723 ? 1e5 : 1)), REF, { [REF - 1]: (p) => { ref = p; } }), U = long.at(-1); save(D + 'ref.f32', long); settled[time] = U;
  const T = { [`${looks} looks, the loop`]: [[], []], [`${looks} looks, mixed`]: [[], []], [`${LONG} looks, the loop`]: [[], []] }, [plain, mixed, sixteen] = Object.values(T);
  for (const s of starts) { const lamps = await run(patch(s), LONG + 1, { [looks]: (p) => plain[1].push(...picOff(p, ref)), [LONG]: (p) => sixteen[1].push(...picOff(p, ref)) }); plain[0].push(...lampOff(lamps[looks], U)); sixteen[0].push(...lampOff(lamps[LONG], U));
    save(`${D}start_${s}.f32`, lamps); save(`${D}mix${looks}_${s}.f32`, [mix(lamps.slice(0, looks + 1))]);
    E.setLamp(patch(s)); const l = await settle(E, base, looks); mixed[0].push(...lampOff(l, U)); E.turn(base); mixed[1].push(...picOff(await picture(), ref)); }
  const dark = time === times[0] ? lampOff(cold, U) : []; worst = Math.max(worst, ...mixed[0], ...dark); console.log(`\nhand at ${time} s, first patches ${starts.join(' ')}, three colours each. Off by %, mean / worst\n${''.padEnd(20)}  the lamp           the picture it draws`); for (const [k, [a, b]] of Object.entries(T)) console.log(k.padEnd(20), show(a), '  ', show(b));
  if (dark.length) console.log(`${looks} looks, mixed, from the dark the engine starts in: ${dark.map((x) => x.toFixed(3)).join(' ')}`);
}
if (times.length > 1) { const [a, b] = times, U = settled[b]; base.time = b; const rows = []; for (const m of [2, 3, 4]) { const f = Float32Array.from(settled[a]), l = await run(f, m); E.setLamp(f); rows.push(`${m} looks: the loop ${Math.max(...lampOff(l[m], U)).toFixed(3)}, mixed ${Math.max(...lampOff(await settle(E, base, m), U)).toFixed(3)}`); }
  console.log(`\nthe hand jumps from ${a} s to ${b} s with its light still on (${Math.max(...lampOff(settled[a], U)).toFixed(2)} % off): worst colour after ${rows.join('; ')}`); }
console.log(`\n${worst <= 0.5 ? 'fine' : 'TOO FAR OFF'}: the worst mixed lamp is ${worst.toFixed(3)} % off. ${Math.round((performance.now() - t0) / 1000)} s`); gpu.dispose(); process.exit(worst <= 0.5 ? 0 : 1);
