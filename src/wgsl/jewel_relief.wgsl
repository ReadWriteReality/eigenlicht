// jewel_relief.wgsl: the skin of the pearl, once, at the start. An octahedral map of its directions: normal (local) and height of the fine relief.
// The coarse form is the exact formula (jewel_shape), so the mirror has no triangles in it. Everything finer is written here, in millimetres.
import { octDecode, vnoise, hash31 } from "./lib/core.wgsl";
import { PS, pearlRadius } from "./jewel_shape.wgsl";
fn pits(x: vec3f, cell: f32) -> f32 {                              // tiny dimples where a grain of something sat: one here and there
  let q = x / cell; let i = floor(q); var h = 0.0;
  for (var a = -1; a <= 1; a++) { for (var b = -1; b <= 1; b++) { for (var c = -1; c <= 1; c++) {
    let j = i + vec3f(f32(a), f32(b), f32(c)); let r = hash31(j + 7.3); if (r > 0.34) { continue; }
    let o = j + vec3f(hash31(j + 1.7), hash31(j + 3.1), hash31(j + 5.9)); let w = 0.10 + 0.55 * r; let d = distance(q, o) / w; h -= w * exp(-d * d * 1.6); } } }
  return h * cell;
}
fn fine(d: vec3f) -> f32 {                                         // height in mm
  let x = d * PS; let w = vec3f(vnoise(x * 0.55 + 3.0), vnoise(x * 0.55 + 9.0), vnoise(x * 0.55 + 17.0)) - 0.5;
  var h = 0.0105 * (vnoise(x * 1.35) - 0.5) + 0.0040 * (vnoise(x * 2.9 + 5.0) - 0.5);                                   // the slow unevenness of something grown
  let s = distance(x, vec3f(-2.6, 7.4, 3.6)) + 2.6 * w.x + 0.35 * vnoise(x * 2.2); let k = smoothstep(0.45, 0.80, vnoise(x * 0.42 + 21.0));      // terraces of nacre, here and there
  h += k * (0.00070 * sin(s * 11.0 + 6.0 * w.y) + 0.00030 * sin(s * 27.0 + 9.0 * w.z));
  return h + 0.055 * pits(x, 1.7) * 0.32;
}
@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let d = octDecode(uv * 2.0 - 1.0); let s = pearlRadius(d);
  let g = d - (s.g - d * dot(d, s.g)) / s.r; let n = normalize(g / PS);                                                 // gradient of |q| - r(q/|q|), q = (p - centre) / half axes
  let e = 0.0035; let t = normalize(cross(select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), abs(d.z) > 0.7), d)); let b = cross(d, t); let h = fine(d);
  let ht = (fine(normalize(d + t * e)) - h) / (e * length(t * PS)); let hb = (fine(normalize(d + b * e)) - h) / (e * length(b * PS));   // slopes, per mm
  let T = normalize(t * PS); let B = normalize(b * PS); let m = T * ht + B * hb;
  return vec4f(normalize(n - (m - n * dot(m, n))), h);
}
