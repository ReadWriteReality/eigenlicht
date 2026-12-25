// tables.js: how much of all directions each ray of the hierarchy stands for. Ported from rhrc-ts src/tables.ts (MIT, (c) 2026 rhrc-ts contributors).
const CHORDS = [0.96043387, 1.3582586];                     // length of a one-column ray of slope 0 and of slope 1, as tuned in Orion Reed's playground
export const rayCount = (N, L) => (N / L) * (2 * L + 1) * (N + L);
export const coneOffset = (L) => 2 * (L - 1) + Math.log2(L);
/** tent 0: straight. 1: rhrc-ts 'tent'. 2: rise 0 may bend too */
export function bendWeight(L, rise, bend, tent) {
  const r = Math.abs(rise); if (r > L || ((rise - bend) & 1) !== 0) return 0;
  const b = Math.abs(bend), t = tent && r >= (tent === 2 ? 0 : 2) && r <= L - 2; return b === 0 ? (t ? 0.75 : 1) : b === 1 ? 0.5 : b === 2 && t ? 0.125 : 0;
}
function gaussLegendre(n) {
  const nodes = [], weights = [];
  for (let i = 0; i < n; i++) { let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5)), d = 1;
    for (let k = 0; k < 100; k++) { let p0 = 1, p1 = x; for (let j = 2; j <= n; j++) [p0, p1] = [p1, ((2 * j - 1) * x * p1 - (j - 1) * p0) / j]; d = (n * (x * p1 - p0)) / (x * x - 1); const s = p1 / d; x -= s; if (Math.abs(s) < 1e-16) break; }
    nodes.push((1 - x) / 2); weights.push(1 / ((1 - x * x) * d * d)); }
  return { nodes, weights };
}
/** mean length per column of a ray of N columns and rise R, over all its bent paths. Without bends at rise 0 this is chord0 + (chord1 - chord0) |R| / N */
function meanChords(N, tent) {
  let c = [CHORDS[1], CHORDS[0], CHORDS[1]];                 // one column: rises -1, 0, 1
  for (let L = 2; L <= N; L *= 2) { const h = L / 2, o = new Array(2 * L + 1).fill(0); for (let R = -L; R <= L; R++) for (let b = -2; b <= 2; b++) { const w = bendWeight(L, R, b, tent); if (w) { const x = (R - b) / 2; o[R + L] += w * 0.5 * (c[x + h] + c[R - x + h]); } } c = o; }
  return c;
}
/** lines of slope s = tan(theta), theta in [-45, 45] degrees, shared between the two nearest whole rises, weighted d(theta) / chord(s): so that measure x length is exactly an angle, and a uniform sky stays uniform */
function topCones(N, tent) {
  const { nodes, weights } = gaussLegendre(16), ch = meanChords(N, tent);
  const integrate = (a, b, rise, other) => { let sum = 0; for (let i = 0; i < 16; i++) { const s = a + (b - a) * nodes[i], f = Math.abs(N * s - rise), c = ch[rise + N] * (1 - f) + ch[other + N] * f; sum += weights[i] * Math.max(0, 1 - f) / ((1 + s * s) * c); } return sum * (b - a); };
  const cones = new Float64Array(2 * N + 1);
  for (let R = -N; R <= N; R++) cones[R + N] = (R > -N ? integrate((R - 1) / N, R / N, R, R - 1) : 0) + (R < N ? integrate(R / N, (R + 1) / N, R, R + 1) : 0);
  return cones;
}
/** levels 1, 2, 4 .. N, each 2 L + 1 numbers, one after the other */
export function coneTable(N, tent = 0) {
  const lv = new Map([[N, topCones(N, tent)]]);
  for (let L = N; L > 1; L /= 2) { const up = lv.get(L), h = L / 2, o = new Float64Array(2 * h + 1);
    for (let a = -h; a <= h; a++) for (let b = -2; b <= 2; b++) { const R = 2 * a + b; if (Math.abs(R) <= L) o[a + h] += bendWeight(L, R, b, tent) * up[R + L]; }
    lv.set(h, o); }
  const t = new Float32Array(coneOffset(N) + 2 * N + 1); for (let L = 1; L <= N; L *= 2) t.set(lv.get(L), coneOffset(L)); return t;
}
