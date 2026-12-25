// lens_lib.wgsl: light becomes the numbers a screen shows. Pure functions, no bindings.
// The one relation everybody relies on:  display = scene / lamp[180].rgb * WHITE * exposure.  Only after it comes the curve.
export const WHITE = vec3f(1.0, 0.86, 0.72);                              // = P.WHITE, the white the loop aims at
export fn display(c: vec3f, gain: vec3f, exposure: f32) -> vec3f { return max(c, vec3f(0.0)) / max(gain, vec3f(1e-9)) * WHITE * exposure; }
// brightness -> brightness. Straight in the middle; a film's toe, so that the thin lit air of the empty room sinks to #000 and only what is near the hand stays; above 1/2 a shoulder that never quite arrives: 1 -> .79, 2.8 -> .95, 8 -> .99
export fn curve(x: f32) -> f32 {
  let u = max(x * 2.0 - 1.0, 1e-4); let hi = 0.5 + 0.5 * u / pow(1.0 + pow(u, 1.3), 0.76923);
  return select(hi, x, x < 0.5) * (1.0 - 0.3 * exp(x * -33.0)) * x / (x + 0.0012);
}
// colour: only its brightness goes through the curve, so skin stays skin and gold stays gold. The hottest light drifts to white; a pure red, green or blue lamp hardly does (it stays a lamp).
// Whites stay on the candle's side of yellow: a near-white with as much green as red gives some of the green back. Coloured light is left alone.
fn candle(c: vec3f) -> vec3f {
  let hi = max(c.r, max(c.g, c.b)); let y = max(min(c.r, c.g) - c.b, 0.0); let f = smoothstep(0.5, 1.0, y / (y + abs(c.r - c.g) + 1e-9));
  return vec3f(c.r, c.g - 0.5 * y * f * min(c.r, min(c.g, c.b)) / max(hi, 1e-9), c.b);
}
export fn tone(c0: vec3f) -> vec3f {
  let c = candle(c0); let q = c * c; let n = max(dot(q, c) / max(dot(q, vec3f(1.0)), 1e-20), 1e-9); let t = curve(n);
  let pure = min(c.r, min(c.g, c.b)) / max(max(c.r, max(c.g, c.b)), 1e-9);
  let w = mix(0.42 * (1.0 - exp(n * -0.045)), 1.0 - exp(-0.12 * n * sqrt(n)), pow(max(pure, 1e-4), 0.75));
  return clamp(mix(c * (t / n), vec3f(t), w), vec3f(0.0), vec3f(1.0));
}
export fn srgb(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(1e-6)), vec3f(1.0 / 2.4)) - 0.055, 12.92 * c, c < vec3f(0.0031308)); }
export fn toP3(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.822462, 0.177538, 0.0)), dot(c, vec3f(0.033194, 0.966806, 0.0)), dot(c, vec3f(0.017083, 0.072397, 0.910520))); }
// the last step to eight bits. v: encoded 0..1. n.rgb: blue noise 0..1, n.a: grain round 1/2. The mean is exact, long gradients never band, and 0 stays 0.
export fn develop(v: vec3f, n: vec4f, grain: f32) -> vec3f {
  let l = dot(v, vec3f(0.3, 0.59, 0.11)); let g = (n.a - 0.5) * grain * 0.07 * sqrt(l) * (1.15 - l);
  return floor(clamp(v + g * smoothstep(0.0, 0.02, l), vec3f(0.0), vec3f(1.0)) * 255.0 + (n.rgb * 255.0 + 0.5) / 256.0) / 255.0;
}
// a picture made larger so that threads stay threads: Catmull-Rom in five reads
export fn enlarge(t: texture_2d<f32>, s: sampler, uv: vec2f, size: vec2f) -> vec4f {
  let p = uv * size - 0.5; let i = floor(p) + 0.5; let f = p + 0.5 - i; let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f); let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w = w1 + w2; let a = (i - 1.0) / size; let m = (i + w2 / w) / size; let b = (i + 2.0) / size;
  let c = textureSampleLevel(t, s, m, 0.0) * w.x * w.y + textureSampleLevel(t, s, vec2f(a.x, m.y), 0.0) * w0.x * w.y + textureSampleLevel(t, s, vec2f(b.x, m.y), 0.0) * w3.x * w.y
    + textureSampleLevel(t, s, vec2f(m.x, a.y), 0.0) * w.x * w0.y + textureSampleLevel(t, s, vec2f(m.x, b.y), 0.0) * w.x * w3.y;
  return max(c / (w.x * w.y + (w0.x + w3.x) * w.y + w.x * (w0.y + w3.y)), vec4f(0.0));
}
