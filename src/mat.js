// mat.js: the few matrices the scene needs, column major, WebGPU clip space (z 0..1).
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
export const perspective = (fovy, aspect, n, f) => { const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16); o[0] = t / aspect; o[5] = t; o[10] = f / (n - f); o[11] = -1; o[14] = n * f / (n - f); return o; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
export function look(eye, at, up = [0, 1, 0]) { const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x), m = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); return { m, right: x, up: y, fwd: z.map((q) => -q) }; }
/** a camera as the shaders want it. shift: principal point offset in half-frames, zoom: crop factor, both for looking closer without moving */
export function camera({ eye, at, up, fov = 20, aspect = 0.8, near = 5, far = 4000, focus, aperture = 0, res = [1, 1], isEye = 0, zoom = 1, shift = [0, 0], roll = 0 }) {
  let v = look(eye, at, up); if (roll) { const c = Math.cos(roll), s = Math.sin(roll), u = v.up.map((q, i) => q * c + v.right[i] * s); v = look(eye, at, u); }
  const f = fov * Math.PI / 180, p = perspective(f, aspect, near, far); p[0] *= zoom; p[5] *= zoom; p[8] = shift[0] * zoom; p[9] = shift[1] * zoom;
  return { vp: mul(p, v.m), eye, fovy: f / zoom, fwd: v.fwd, focus: focus ?? Math.hypot(...sub(eye, at)), right: v.right, aperture, up: v.up, aspect, res, near, isEye };
}
