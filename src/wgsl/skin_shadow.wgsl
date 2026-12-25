// skin_shadow.wgsl: is this point lit by the one pixel? Owned by the skin module; lace and jewel import keyVisible, its signature is fixed.
//
// The pixel sits in the glass and sees a whole half-space, from 18 mm away. One perspective picture cannot hold 180 degrees, so its picture of the
// hand is an octahedron unfolded onto a square: divide by |x| + |y| + depth instead of by depth. Inside each quarter that is an ordinary perspective
// picture (triangles stay triangles, depth stays exact), the four quarters meet without a seam, and the middle, where the hand is, gets the most texels.
import { Scene } from "./lib/core.wgsl";
const NEAR: f32 = 2.0; const FAR: f32 = 900.0; const DK: f32 = 1.0022272;             // DK = FAR / (FAR - NEAR)
// r = (x, y, depth behind the glass) as seen from the pixel, mm
export fn keyRay(p: vec3f, sc: Scene) -> vec3f { return vec3f(p.xy - sc.key.xy, sc.pane.z - p.z); }
export fn keyClip(p: vec3f, sc: Scene) -> vec4f { let r = keyRay(p, sc); let w = abs(r.x) + abs(r.y) + r.z; return vec4f(r.x - r.y, r.x + r.y, (w - NEAR) * DK, w); }
export fn keyUv(r: vec3f) -> vec3f { let w = abs(r.x) + abs(r.y) + r.z; let q = vec2f(r.x - r.y, r.x + r.y) / w; return vec3f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5, DK * (1.0 - NEAR / w)); }
export fn keyDist(z: f32) -> f32 { return NEAR / max(1.0 - z / DK, 1e-6); }           // stored depth -> |x| + |y| + depth, mm
// Everything a lookup needs about the receiver: ray r, its length, two directions across it, and the plane it lies in.
struct Recv { r: vec3f, len: f32, a: vec3f, b: vec3f, n: vec3f, nr: f32, slack: f32 }
fn receiver(p: vec3f, n: vec3f, sc: Scene) -> Recv {
  let r0 = keyRay(p, sc); let l0 = length(r0); let m = vec3f(n.xy, -n.z); let c = dot(m, r0) / l0;
  let tn = min(sqrt(max(1.0 - c * c, 0.0)) / max(abs(c), 0.05), 5.0);                 // slope of the surface against the ray
  let r = r0 - m * sign(c) * 0.10; let len = length(r); let d = r / len;
  let a = normalize(cross(d, select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), d.z > 0.8))); 
  return Recv(r, len, a, cross(d, a), m, dot(m, r), 0.10 + 0.0026 * len * tn);
}
// one question: does the pixel see past the point of the receiver's own plane that lies in this direction? Asking about the plane, not about the point, is what keeps the surface from shading itself
fn tap(q: Recv, o: vec2f, tex: texture_depth_2d, cmp: sampler_comparison) -> f32 {
  let s = q.r + (q.a * o.x + q.b * o.y) * q.len; let k = clamp(q.nr / dot(q.n, s), 0.80, 1.25); let t = s * select(1.0, k, abs(q.nr) > 0.02 * q.len); let l = length(t);
  return textureSampleCompareLevel(tex, cmp, keyUv(t).xy, keyUv(t * max(1.0 - q.slack / l, 0.5)).z);
}
fn disc(i: i32, n: f32, turn: f32) -> vec2f { let r = sqrt((f32(i) + 0.5) / n); let a = f32(i) * 2.3999632 + turn; return vec2f(cos(a), sin(a)) * r; }
// how far away is whatever stands in the way? 0 = nothing. Four looks: straight, and three round it, as wide as the lamp could possibly spread
fn blocker(q: Recv, wide: f32, tex: texture_depth_2d) -> f32 {
  let dim = vec2f(textureDimensions(tex)); let l1 = (abs(q.r.x) + abs(q.r.y) + q.r.z) / q.len; var s = 0.0; var w = 0.0;
  for (var i = 0; i < 4; i++) { let o = select(vec2f(cos(f32(i) * 2.0944 + 0.5), sin(f32(i) * 2.0944 + 0.5)) * wide, vec2f(0.0), i == 0); let u = keyUv(q.r + (q.a * o.x + q.b * o.y) * q.len).xy;
    let z = keyDist(textureLoad(tex, vec2i(clamp(u, vec2f(0.0), vec2f(0.9999)) * dim), 0)) / l1; let k = smoothstep(0.15, 0.6, q.len - z - q.slack); s += z * k; w += k; }
  return select(s / max(w, 1e-4), 0.0, w < 1e-3);
}
export fn keyVisible(p: vec3f, n: vec3f, sc: Scene, tex: texture_depth_2d, cmp: sampler_comparison) -> f32 {
  if (sc.key.w <= 0.0) { return 1.0; }
  let q = receiver(p, n, sc); let R = max(sc.key.z, 0.02);
  let z = blocker(q, R * (1.0 / 20.0 - 1.0 / max(q.len, 25.0)) + 0.002, tex);
  let wide = select(clamp(R * (1.0 / z - 1.0 / q.len), 0.0, 0.05), 0.0, z == 0.0) + 0.0018;      // the penumbra as an angle: nothing at the touch, wider with the distance between
  var s = 0.0; for (var i = 0; i < 6; i++) { s += tap(q, disc(i, 6.0, 1.9) * wide, tex, cmp); }
  return s / 6.0;
}
// The same question asked by skin. The answer has three colours, because light that enters beside a shadow walks into it: red about a millimetre, green less than half of that, blue hardly.
// And the three colours start from three places, sub_ apart. way: millimetres of flesh between this point and the pixel, for the light that comes straight through.
export struct Under { seen: vec3f, way: f32 }
export fn keyUnder(p: vec3f, n: vec3f, turn: f32, sc: Scene, tex: texture_depth_2d, cmp: sampler_comparison) -> Under {
  let q = receiver(p, n, sc); let R = max(sc.key.z, 0.02); let z = blocker(q, R * (1.0 / 20.0 - 1.0 / max(q.len, 25.0)) + 0.002, tex);
  let gap = select(max(1.0 / max(z, 5.0) - 1.0 / q.len, 0.0), 0.0, z == 0.0); let W = clamp(R * gap, 0.0, 0.05) + 0.0027 + vec3f(1.05, 0.42, 0.20) * 0.75 / q.len; let part = vec2f(q.a.x, q.b.x) * sc.sub_ * gap;
  var s = vec3f(0.0); var ws = vec3f(1e-5);
  for (var i = 0; i < 6; i++) {
    let o = disc(i, 6.0, turn) * pow((f32(i) + 0.5) / 6.0, 0.25) * W.r; let v = tap(q, o, tex, cmp); let a = o + part; let b = o - part;
    let w = exp(-vec3f(dot(a, a), dot(o, o), dot(b, b)) * 2.6 / (W * W)); s += w * v; ws += w;
  }
  return Under(s / ws, select(max(q.len - z - 0.25, 0.0), 0.0, z == 0.0));
}
