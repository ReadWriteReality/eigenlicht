// skin_lib.wgsl: how flesh answers light. No bindings here: textures arrive as arguments.
import { Scene, PI, sat, lum, ggx, vis } from "./lib/core.wgsl";
export fn gauss(x: f32, w: f32) -> f32 { let q = x / w; return exp(-q * q); }
// tilt a normal by a height field in millimetres (from lace-glove-webgpu, MIT, (c) 2026 Maxim Esipov)
export fn bump(p: vec3f, n: vec3f, h: f32) -> vec3f {
  let dx = dpdx(p); let dy = dpdy(p); let a = cross(dy, n); let b = cross(n, dx); let det = dot(dx, a);
  return normalize(abs(det) * n - sign(det) * (dpdx(h) * a + dpdy(h) * b) + n * 1e-9);
}
// a cosine whose shadow edge is not sharp: light that enters on the lit side comes out up to w further round
export fn softcos(x: vec3f, w: vec3f) -> vec3f { let q = max(x + w, vec3f(0.0)); return select(x, q * q / (4.0 * w), x < w); }
// relief per colour. Red light forgets the fine shape of the surface it entered, blue remembers it
export fn relief3(n0: vec3f, n: vec3f, e: vec3f, d: vec3f) -> vec3f {
  let l = length(d); let dir = d / max(l, 1e-6); let one = sat(l / max(lum(e), 1e-6)); let a = max(dot(n0, dir), 0.0) + 0.30; let f = dot(n - n0, dir) * vec3f(0.62, 0.85, 1.0);
  return max(vec3f(1.0) + f * one / a, vec3f(0.15));
}
// the picture, mirrored in something that is not quite a mirror. r: mirrored view ray. s: half width of the lobe (tangent). The lobe leaves a round patch on the glass; what of it lies on the picture counts. (A texel of a small copy is as wide as the half width: any coarser and the light of the hand leaks onto the arm.)
// Radiance in picture units: the caller multiplies by lamp[181]
export fn sheen(p: vec3f, r: vec3f, s: f32, sc: Scene, picture: texture_2d<f32>, lin: sampler) -> vec3f {
  let z = max(r.z, 0.03); let t = max(sc.pane.z - p.z, 0.5) / z; let q = p.xy + r.xy * t; let w = s * t; let e = saturate((sc.pane.xy + w - abs(q)) / (2.0 * w)); let on = e * e * (3.0 - 2.0 * e);
  let uv = clamp(vec2f(q.x, -q.y) / sc.pane.xy * 0.5 + 0.5, vec2f(0.0), vec2f(1.0)); let px = f32(textureDimensions(picture).x) / (2.0 * sc.pane.x);
  return max(textureSampleLevel(picture, lin, uv, clamp(log2(1.15 * w * px), 0.0, 6.0)).rgb, vec3f(0.0)) * on.x * on.y * smoothstep(0.0, 0.06, r.z);
}
export fn fres(f0: f32, c: f32, rough: f32) -> f32 { return f0 + (max(1.0 - rough, f0) - f0) * pow(1.0 - sat(c), 5.0); }
// highlight of a small lamp in direction d: two lobes, times the cosine
export fn glint(n: vec3f, v: vec3f, d: vec3f, a1: f32, a2: f32, f0: f32) -> f32 {
  let h = normalize(d + v); let nh = max(dot(n, h), 0.0); let nl = max(dot(n, d), 0.0); let nv = max(dot(n, v), 1e-3); let f = f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0);
  return (0.55 * ggx(nh, a1) * vis(nv, nl + 1e-3, a1) + 0.45 * ggx(nh, a2) * vis(nv, nl + 1e-3, a2)) * f * nl * PI;
}
// how much of a light that goes straight through way millimetres of flesh is left. Red has a long tail: what is left after a centimetre is the deepest red, and that goes on (the lamp hardens on its way)
export fn through(way0: f32) -> vec3f { let way = max(way0, 0.0);      // at a silhouette the way is extrapolated and can come out negative: exp() of that once turned the whole film red
  return vec3f(0.45 * exp(-way / 3.2) + 0.32 * exp(-way / 8.0), 0.75 * exp(-way / 1.5), 0.75 * exp(-way / 0.7)); }
