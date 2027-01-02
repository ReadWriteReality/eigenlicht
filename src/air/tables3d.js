// tables3d.js: the numbers that turn a pile of flat slices into a room. For one direction on the ground: which voxel goes into which slice, how long the rays are, how much of all directions each stands for.
//
// Ground track mostly along x (axis 0) with slope t = dz / dx, or mostly along z (axis 1) with t = dx / dz; |t| <= 1. Along the track x', across it z':
//   voxel (x', y, z')  belongs to slice  q = z' - shift[x']  (mod N),  at column x', height y.        shift[x'] = round(t (x' - middle))
// Every voxel sits in exactly one slice, once. Nothing is resampled, so nothing is blurred and light p -> q stays light q -> p. Cells of a slice are w = sqrt(1 + t^2) wide and 1 high.
const log2 = Math.log2;
export const rayCount3D = (N, L) => (N / L) * (2 * L + 1) * (N + L);
export const coneLength = (N) => 2 * (N - 1) + log2(N) + 2 * N + 1;         // levels 1, 2, 4 .. N, each 2 L + 1 numbers
export const tableLength = (N) => 2 * coneLength(N) + N;                     // cones for rays along the ground, cones for rays along the height, shifts
/** Length of a one-column ray of slope 0 and of slope 1. Every longer ray is made of these two steps, so its length comes out as a straight line in s where it should be sqrt(A^2 + B^2 s^2). This pair is right on average over all directions of a sphere.
 *  The pair in Orion Reed's playground (0.96043387, 1.3582586 for square cells) keeps the worst direction as small as it can be instead: "alpha max plus beta min". It is 1.3 % too long on average, which made small lamps that much too bright.
 *  Neither is new. In a flat world the average rule gives 0.9481, 1.3408, the 3 x 3 chamfer weights of Verwer (1991). */
export function chords(A, B) { const P = Math.atan2(B, A), k = 2 / (1 + P / Math.sin(P)); return [k * A, k * Math.hypot(A, B)]; }
const GAUSS = (() => { const n = 16, o = []; for (let i = 0; i < n; i++) { let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5)), d = 1; for (let k = 0; k < 50; k++) { let a = 1, b = x; for (let j = 2; j <= n; j++) [a, b] = [b, ((2 * j - 1) * x * b - (j - 1) * a) / j]; d = (n * (x * b - a)) / (x * x - 1); x -= b / d; } o.push([(1 - x) / 2, 1 / ((1 - x * x) * d * d)]); } return o; })();
/** Cones for one orientation. The 2D solver gives a line of slope s the weight d(angle). A slice of a room has to weigh it with the cosine of its climb as well: slices that meet in a vertical line crowd together there. */
function cones(N, w, orient, c0, c1) {
  const A = orient === 0 ? (s) => (w * w) / (w * w + s * s) ** 1.5 : (s) => (Math.abs(s) * w * w) / (1 + s * s * w * w) ** 1.5;      // cos(climb) d(climb) / ds
  let up = new Float64Array(2 * N + 1); const out = new Float64Array(coneLength(N)), put = (L, v) => out.set(v, 2 * (L - 1) + log2(L));
  for (let i = -N; i < N; i++) for (const [x, g] of GAUSS) { const s = (i + x) / N, v = (g / N) * A(s) / (c0 + (c1 - c0) * Math.abs(s)); up[i + N] += v * (1 - x); up[i + 1 + N] += v * x; }
  put(N, up);
  for (let L = N / 2; L >= 1; L /= 2) { const o = new Float64Array(2 * L + 1); for (let a = -L; a <= L; a++) o[a + L] = up[2 * a + 2 * L] + 0.5 * ((up[2 * a + 1 + 2 * L] ?? 0) + (up[2 * a - 1 + 2 * L] ?? 0)); put(L, o); up = o; }
  return out;
}
/** One direction. angle in radians, 0 = +x, pi / 2 = +z. Its cones already hold share / 4 pi, so that all directions together add up to the mean radiance over the sphere. */
export function direction(N, angle, share) {
  const c = Math.cos(angle), s = Math.sin(angle), axis = Math.abs(s) > Math.abs(c) ? 1 : 0, slope = axis ? c / s : s / c, w = Math.hypot(1, slope), flat = chords(w, 1), steep = chords(1, w);
  const shift = Int32Array.from({ length: N }, (_, x) => Math.floor(slope * (x - (N - 1) / 2) + 0.5)), k = share / (4 * Math.PI);
  return { axis, slope, half: [flat[0] / 2, flat[1] / 2, steep[0] / 2, steep[1] / 2], cones: [cones(N, w, 0, ...flat).map((v) => v * k), cones(N, w, 1, ...steep).map((v) => v * k)], shift };
}
/** `fans` sets of `angles` directions each, every set evenly spread over half a turn, the sets turned against each other. One set per solve; averaged over all sets it is one solve with fans x angles directions. */
export function fanOf(N, angles, fan = 0, fans = 1) {
  let r = 0; for (let f = fan, h = 0.5; f > 0; f >>= 1, h /= 2) r += h * (f & 1);                            // 0, 1/2, 1/4, 3/4 ..: each new set falls into the widest gap
  const off = fans === 1 ? 0.5 : (r + 0.5 / fans) % 1; return Array.from({ length: angles }, (_, j) => direction(N, ((j + off) * Math.PI) / angles, Math.PI / angles));
}
