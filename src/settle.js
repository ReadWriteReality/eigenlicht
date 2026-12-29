// settle.js: the lamp the loop is heading for, after six looks instead of about sixteen.
// A turn sends the lamp through the hand and keeps what comes back, and .72 of what was still wrong stays wrong. But each turn also says what the hand makes of one lamp.
// So keep the last lamps shown, and what came back of each. Of all their mixtures take the one that comes back most nearly unchanged, and send it through once more:
// Rayleigh-Ritz on the Krylov space, a textbook method. It needs no look that the loop did not take anyway.
// The page does not use it: there the settling is what one is meant to see. It is for stills, for recordings and for a hand that has just moved.
const N = 180, SEEN = 6;                     // patches; how many of the last lamps are mixed at most
/** One colour. X: lamps shown, Y: what came back of each, newest first. Gives the mixture, once more through the hand. */
function ritz(X, Y) {
  const Q = [], Z = [];                      // Q: the lamps shown, made perpendicular. Z: the same steps done to what came back, so Z = hand times Q
  for (let j = 0; j < X.length; j++) { const q = Float64Array.from(X[j]), z = Float64Array.from(Y[j]), was = Math.sqrt(dot(q, q));
    for (let twice = 0; twice < 2; twice++) for (let i = 0; i < Q.length; i++) { const d = dot(Q[i], q); for (let b = 0; b < N; b++) { q[b] -= d * Q[i][b]; z[b] -= d * Z[i][b]; } }
    const l = Math.sqrt(dot(q, q)); if (!(l > 1e-6 * was)) continue; for (let b = 0; b < N; b++) { q[b] /= l; z[b] /= l; } Q.push(q); Z.push(z); }
  const H = Q.map((q) => Z.map((z) => dot(q, z))); let best = null;                          // H: the hand as these few lamps see it
  // Once the light has nearly settled, the lamps differ by little more than rounding, and an old one can spoil the mixture. So try the newest alone, the newest two, three ... and keep what comes back least changed.
  for (let k = 1; k <= Q.length; k++) { let v = Array.from({ length: k }, (_, i) => (i ? 0 : 1)); for (let i = 0; i < 200; i++) { const w = v.map((_, r) => v.reduce((s, x, c) => s + H[r][c] * x, 0)), l = Math.hypot(...w) || 1; v = w.map((x) => x / l); }      // its strongest mixture, by turning again. Here that costs nothing
    const q = new Float64Array(N), z = new Float64Array(N); v.forEach((x, j) => { for (let b = 0; b < N; b++) { q[b] += x * Q[j][b]; z[b] += x * Z[j][b]; } });
    const g = dot(q, z); let off = 0; for (let b = 0; b < N; b++) off += (z[b] - g * q[b]) ** 2; off /= dot(z, z); if (!best || off < best.off) best = { z, off }; }
  return best?.z;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < N; i++) s += a[i] * b[i]; return s; }, sum = (a) => a.reduce((s, x) => s + x, 0), row = (l, c) => Float64Array.from({ length: N }, (_, b) => l[4 * b + c]);
/** lamps: what E.readLamp() gave before the first look and after every look, oldest first, with nothing but the picture lighting the hand. Gives a lamp for E.setLamp(), as bright as the last one. */
export function mix(lamps) {
  const last = lamps.at(-1), out = Float32Array.from(last);
  for (let c = 0; c < 3; c++) { const X = [], Y = [];
    for (let k = lamps.length - 1; k > 0 && X.length < SEEN; k--) { const x = row(lamps[k - 1], c), f = lamps[k][4 * 181 + c]; if (!(sum(x) > 0 && f > 0) || lamps[k][720 + c] > 4 * lamps[k - 1][720 + c]) break; X.push(x); Y.push(row(lamps[k], c).map((y) => y / f)); }      // [181] is the exposure a look was given: out with it. [180] goes with brightness: a look far brighter than the one before was clipped by the guard in reduce.wgsl, and says nothing true
    const r = X.length > 1 ? ritz(X, Y)?.map((x) => Math.max(0, x)) : null, s = r ? sum(r) : 0; if (!(s > 0)) continue;      // no lamp is darker than dark
    const lit = sum(row(last, c)); for (let b = 0; b < N; b++) out[4 * b + c] = out[4 * (380 + b) + c] = r[b] / s * lit; }      // [380..] is where a slow pass is heading
  return out;
}
/** Take the looks, mix them, put the mixture up as the lamp. The next E.turn(set) draws the settled picture. It starts from the lamp as it stands, whatever that is: the engine begins all but dark. */
export async function settle(E, set = {}, looks = SEEN) {
  const on = { ...set, picOn: 1, closed: 1, seed: 0, rate: 1, grab: 1, key: [...(set.key ?? E.state.key).slice(0, 3), 0] }, first = await E.readLamp(), lamps = [first];
  // The guard clips a look at sixteen times the exposure of the one before. So start as bright as a settled lamp, about a half per patch, and take the first look without it: after a dim one the second would be clipped
  for (let c = 0; c < 3; c++) { const s = sum(row(first, c)); for (let b = 0; b < N; b++) first[4 * b + c] = s > 0 ? first[4 * b + c] * N / 2 / s : 0.5; first[720 + c] = 1e5; }
  E.setLamp(first); for (let i = 0; i < looks; i++) { E.turn(on); lamps.push(await E.readLamp()); }
  const lamp = mix(lamps); E.setLamp(lamp); return lamp;
}
