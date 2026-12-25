// skin_hair.wgsl: the down on the forearm. Each hair is a bent ribbon of three pieces that always shows its face, never thinner than half a pixel (then it gets paler instead).
// It lies along the skin and is seen only where light catches it: along the edge of the arm, and against the lamp. Growth pattern after lace-glove-webgpu (MIT, (c) 2026 Maxim Esipov).
import { Cam, Scene, sat, lum, unpackVtx, Surf } from "./lib/core.wgsl";
import { ARM } from "./skin_body.wgsl";
import { keyVisible } from "./skin_shadow.wgsl";
struct H { across: vec4f, len: f32, thick: f32, on: f32, pad: f32 }                       // across: the direction round the arm, towards the little finger
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> vtx: array<vec4u>;
@group(0) @binding(7) var keyShadow: texture_depth_2d;
@group(0) @binding(8) var cmp: sampler_comparison;
@group(1) @binding(0) var<uniform> hair: H;
@group(1) @binding(4) var<storage, read> under: array<vec4u>;
struct V { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) t: vec3f, @location(2) n: vec3f, @location(3) @interpolate(perspective, centroid) l: vec3f, @location(4) @interpolate(perspective, centroid) d: vec4f, @location(5) k: vec3f }      // l: light where the hair stands, d: where it comes from and how much from one side, k: place along the hair, cover, tone
@vertex fn vs_main(@builtin(vertex_index) i: u32, @location(0) ids: vec2u, @location(1) a: vec4f, @location(2) b: vec4f) -> V {
  var o: V; let A = unpackVtx(vtx[ids.x]); let B = unpackVtx(vtx[ids.y]); let root = mix(A.pos, B.pos, a.x); let n = normalize(mix(A.nrm, B.nrm, a.x)); let s = f32(i / 2u) / 3.0; let side = f32(i & 1u) * 2.0 - 1.0;
  let f0 = ARM * 0.78 + hair.across.xyz * 0.48 + (b.xyz - 0.5) * 0.42; let t = normalize(f0 - n * dot(f0, n)); let lift = 0.16 + 0.22 * a.z; let d = normalize(n * lift + t * (1.0 - lift));
  let c0 = (vec3f(b.w, a.w, b.y) - 0.5) * 0.55; let c = (c0 - n * dot(c0, n)) * 0.42 - n * lift * 0.42; let len = hair.len * (0.42 + 0.58 * a.y * sqrt(a.y));      // bends back towards the skin
  let q = root + n * 0.02 + (d * s + c * s * s) * len; let g = normalize(d + 2.0 * c * s); let eye = cam.eye - q; let far = length(eye); let px = far * tan(cam.fovy * 0.5) * 2.0 / cam.res.y;
  let real = hair.thick * (1.0 - 0.74 * s); let w = max(real, px * 0.5); let x = normalize(cross(g, eye / far) + vec3f(1e-5, 0.0, 0.0));
  let u = under[select(ids.x, ids.y, a.x > 0.5)]; let e = vec3f(unpack2x16float(u.x), unpack2x16float(u.y).x); let m = vec3f(unpack2x16float(u.y).y, unpack2x16float(u.z)); let one = length(m); let dir = m / max(one, 1e-6);
  o.p = q + x * w * side; o.t = g; o.n = n; o.l = e / clamp(dot(n, m) / max(lum(e), 1e-6), 0.18, 1.0); o.d = vec4f(dir, sat(one / max(lum(e), 1e-6)));      // the skin takes light with the cosine, a hair does not
  o.k = vec3f(s, sat(real / w), b.w); o.clip = cam.vp * vec4f(o.p, 1.0); return o;
}
// light along direction d on a hair t, seen from v: a little all round, a sheen, and much of it straight through (it is a clear thread of horn)
fn strand(t: vec3f, d: vec3f, v: vec3f) -> f32 {
  let td = dot(t, d); let tv = dot(t, v); let sd = sqrt(max(1.0 - td * td, 0.0)); let sv = sqrt(max(1.0 - tv * tv, 0.0)); let r = max(sd * sv - td * tv, 0.0); let on = max(-dot(d, v), 0.0);
  return 0.22 * sd + 0.10 * pow(r, 24.0) + 0.65 * sd * pow(on, 5.0) * exp(-(td + tv) * (td + tv) * 9.0);
}
@fragment fn fs_main(i: V) -> Surf {
  let v = normalize(cam.eye - i.p); let t = normalize(i.t); let n = normalize(i.n); let tone = mix(vec3f(0.80, 0.62, 0.43), vec3f(0.97, 0.86, 0.68), i.k.z);
  var c = tone * i.l * mix(0.45, strand(t, i.d.xyz, v) * 2.2, i.d.w);
  if (sc.key.w > 0.0) { let k = vec3f(sc.key.xy, sc.pane.z) - i.p; let r2 = dot(k, k) + sc.key.z * sc.key.z; let d = k / sqrt(r2); c += tone * sc.keyCol.rgb * (sc.key.w * max(d.z, 0.0) / r2 * smoothstep(-0.16, 0.10, dot(n, d)) * keyVisible(i.p + n * 0.6, n, sc, keyShadow, cmp) * strand(t, d, v) * 3.14159); }
  let a = i.k.y * smoothstep(0.0, 0.14, i.k.x) * (1.0 - 0.8 * smoothstep(0.32, 1.0, i.k.x)) * mix(0.40, 1.0, smoothstep(0.80, 0.20, abs(dot(n, v)))) * hair.on;
  return Surf(vec4f(c, a), vec4f(dot(i.p - cam.eye, cam.fwd), 1.0, 0.0, a));
}
