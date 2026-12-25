// film.js: the film as a pure function of time. state(t) says where the camera stands, which pixels burn and how fast the picture feeds itself.
import { P, D } from './params.js';
import { LENGTH, BEATS, PASS } from './clock.js';
const sat = (x) => Math.min(1, Math.max(0, x)), lin = (a, b, t) => sat((t - a) / (b - a)), S = (a, b, t) => { const q = lin(a, b, t); return q * q * (3 - 2 * q); }, SS = (a, b, t) => { const q = lin(a, b, t); return q ** 3 * (q * (q * 6 - 15) + 10); }, mix = (a, b, q) => a + (b - a) * q;
/** monotone cubic through [t, v] knots, flat where told to rest */
export function curve(knots) { const n = knots.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((knots[i + 1][1] - knots[i][1]) / (knots[i + 1][0] - knots[i][0])); for (let i = 0; i < n; i++) m.push(i === 0 ? 0 : i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (t) => { if (t <= knots[0][0]) return knots[0][1]; if (t >= knots[n - 1][0]) return knots[n - 1][1]; let i = 0; while (t > knots[i + 1][0]) i++; const h = knots[i + 1][0] - knots[i][0], q = (t - knots[i][0]) / h, q2 = q * q, q3 = q2 * q; return (2 * q3 - 3 * q2 + 1) * knots[i][1] + (q3 - 2 * q2 + q) * h * m[i] + (-2 * q3 + 3 * q2) * knots[i + 1][1] + (q3 - q2) * h * m[i + 1]; }; }
const orbit = (az, el, d, at) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d]; };
// the walk round the glass: a full circle. Slow where the photograph folds into a line, slow against the lamp, then home
export const AZ = curve([[82, 0], [86.2, -34], [90.6, -66], [93.6, -84], [96.6, -128], [100.2, -188], [102.6, -254], [104.4, -318], [106.6, -360]]);
const EL = curve([[82, 0], [88, 7], [93.5, 4], [98, 8], [102, 5], [106.6, 0]]), DIST = curve([[82, 730.7], [89, 880], [94, 860], [98.5, 800], [102.5, 860], [106.6, 730.7]]), ATZ = curve([[82, 20], [90, 26], [98, 6], [106.6, 20]]);
// into the pearl and back to the eye
const PUSH = curve([[106.6, 0], [111.6, 1], [113.4, 1], [116.6, 0]]);
export const PEARL = { at: [44.5, 26, 34], from: [70, 38, 300], uv: [0.755, 0.41] };
const WARM = [1, 0.86, 0.72];
/** the hand's own time: it stands still until the picture holds, then moves; a whole number of cycles later the film ends where the hand began */
const HAND = curve([[0, 0], [66, 0], [70, 1.2], [80, 10.6], [116, 40], [130, 40]]);
export function film(t0, { start = [-52, 26], thread } = {}) {
  const t = ((t0 % LENGTH) + LENGTH) % LENGTH, s = { t, time: HAND(t) % P.LOOP, closed: 0, picOn: 0, speed: 1e3, seed: 0, keep: 0, glassOn: 0, haze: 0, exposure: 0.92, dive: 0, diveAt: PEARL.uv, fade: 1, grain: 1, focus: null, aperture: 0, macro: 0, onPane: 0, inGlass: 0, numbers: 0, alone: 0, glow: 1, warm: 0, morph: 0, skinOn: 0, sub: 0.11, win: [0, 0, D.hh] }; let view = null;
  let key = [...start, 0.3, 1];
  // --- flatland: one pixel, three lamps, threads, the whole pattern
  const LIFT = 45.8;     // until here the square of light lies in the glass; from here on it is the air
  if (t < LIFT) { const p = thread?.path?.(t, { start }); if (p) Object.assign(s, { win: p.win, sub: p.sub, macro: p.macro, inGlass: p.inGlass, glow: p.glow }), (key = p.key); else { s.macro = 1; s.win = [start[0], start[1], Math.exp(mix(Math.log(D.hh), Math.log(10), SS(6, 16, t) - SS(30, 40, t)))]; s.inGlass = 1; } s.onPane = 1; s.haze = 1; s.macro *= 1 - S(43.2, LIFT, t); s.inGlass *= 1 - S(43.4, LIFT, t); }
  else { const p = thread?.path?.(LIFT, { start }); if (p) key = p.key; s.haze = 0.9 * S(LIFT, 49, t); }
  // --- one more number: depth
  s.morph = SS(BEATS.depth[0], BEATS.depth[1] - 1, t); s.skinOn = S(45.5, 51, t);
  // the lamp walks from wherever the pattern left it to the place it will light the hand from: low on the left, close to the glass
  const kx = mix(key[0], start[0], S(LIFT, 53, t)), ky = mix(key[1], start[1], S(LIFT, 53, t)); key = [kx, ky, 0.3, 1 - S(PASS[0] + 0.05, PASS[0] + 1.2, t)];
  // --- the rule: at every pass the picture becomes the lamp
  // speed: how fast the light glides to the lamp a pass has asked for (1/s). A pass looks once; from the last one on, every frame is a pass
  let passes = 0; s.speed = 1e3; if (t >= PASS[0] - 0.1) { s.closed = 1; s.picOn = S(PASS[0], PASS[0] + 1, t); for (const [i, p] of PASS.entries()) if (t >= p) { passes = i + 1; s.speed = i === PASS.length - 1 ? 1e3 : 4.6 / Math.min(0.62, PASS[i + 1] - p); } if (t < PASS[0]) s.speed = 0;
    if (passes === 1) { const T = 1.2, w = Math.exp(-6 * (1 - lin(PASS[0], PASS[0] + T, t))); s.speed = Math.min(60, 6 / T * w / (1 - w + 1e-4)); s.picOn = w; }      // the picture outshines the pixel a hundredfold: it has to come up evenly on a logarithmic scale, or the first pass is a cut
    if (t > PASS.at(-1)) passes = PASS.length + Math.floor((t - PASS.at(-1)) * 60); }
  s.passes = passes; if (t >= 56) s.haze = 0.9;
  // --- the walk
  const w = t >= BEATS.side[0] && t < 106.6; if (w) { const at = [0, 0, ATZ(t)], az = AZ(t); view = { eye: orbit(az, EL(t), DIST(t), at), at, fov: 20, near: 20 }; const back = S(88, 126, -az) * (1 - S(236, 282, -az)); s.warm = back; s.exposure = 0.92 - 0.20 * back; s.az = az; s.glassOn = Math.min(S(82, 83.2, t), 1 - S(105.8, 106.6, t)); if (Math.abs(az) < 0.02 || Math.abs(az + 360) < 0.02) view = null; }
  // --- the pearl
  if (t >= 106.6 && t < 116.6) { const q = PUSH(t); if (q > 1e-4) { const e = [0, 1, 2].map((i) => mix([0, 0, P.EYE.dist][i], PEARL.from[i], q)), a = [0, 1, 2].map((i) => mix(0, PEARL.at[i], Math.min(1, q * 1.25))); view = { eye: e, at: a, fov: mix(20, 7.5, q), near: 20 }; s.aperture = 0.010 * q; s.focus = Math.hypot(...e.map((x, i) => x - PEARL.at[i])); } }
  // --- closer: not a move, an enlargement
  if (t >= BEATS.dive[0]) { const q = (t - 116.6) / (127 - 116.6); const g = sat(q), a = 0.12; s.dive = 13.2 * (g < a ? g * g / (2 * a) : g - a / 2) / (1 - a / 2); s.numbers = S(121.6, 122.6, t) * (1 - S(124.2, 125.2, t)); s.alone = S(126.2, 128, t); s.haze = 0.9 * (1 - S(117, 119, t)); s.grain = 1 - S(118, 121, t); }
  const flick = 1; s.key = key; s.keyCol = [...WARM.map((c) => c * 900 * flick), 0.35]; s.fade = S(1.9, 2.5, t) * (1 - S(128, 129.1, t));      // the last pixel goes out
  if (t < 2) s.key[3] = 0;
  return { s, view, passes };
}
/** the words. math = what the film says, in its own language. text = the subtitle that translates it */
export const LINES = [
  { t: [2.6, 6.2], math: 'one', text: 'One pixel.' },
  { t: [8.6, 13.4], math: 'rgb', text: 'White is three lamps,\nstanding close together.' },
  { t: [15.2, 20.4], math: 'join', text: 'Light goes wherever\nnothing stops it.' },
  { t: [22.2, 28.6], math: 'pairs', text: 'Every point of the glass\nlights every other point.' },
  { t: [32.6, 38.4], math: 'flat', text: 'A glove, lying flat.\nIt has no thickness at all.' },
  { t: [41.2, 47.0], math: 'depth', text: 'Give each point\none more number.' },
  { t: [58.2, 63.0], math: 'rule', text: 'Whatever the screen lights,\nthe screen shows.' },
  { t: [63.8, 68.4], math: 'loop', text: 'Whatever it shows, lights.' },
  { t: [69.4, 74.0], math: 'eigen', text: 'Nobody painted this picture.\nIt is its own lamp.' },
  { t: [74.6, 77.6], math: 'modes', text: 'Eight numbers a moment\nmove the hand.' },
  { t: [78.2, 82.6], math: 'any', text: 'You began with one pixel.\nAny other would have ended here.' },
  { t: [87.6, 93.4], math: 'surface', text: 'This is the picture.\nThat is what it lights.' },
  { t: [108.8, 114.2], math: 'mirror', text: 'The picture is in the pearl, too.' },
  { t: [117.6, 121.0], math: 'crop', text: 'Closer.' },
  { t: [122.0, 126.0], math: 'numbers', text: 'There is no hand in here.' },
];
export { LENGTH, BEATS };
