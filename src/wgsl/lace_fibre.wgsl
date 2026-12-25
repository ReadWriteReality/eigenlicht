// lace_fibre.wgsl: loose fibres that stand off the net. Hardly seen on the face of the glove, they break its outline, and with the lamp behind them they burn.
// The shape is the MIT licensed lace-glove-webgpu's (Maxim Esipov): a bent hair turned to the camera, never thinner than a pixel, paid for with cover. Light and placement are new.
import { Cam, Scene, PI, sat, lum, unpackVtx, unpackLit, flatVtx, unfold, unfoldAt, Surf } from "./lib/core.wgsl";
import { THREAD, fibrePhase, comes, RUFFLE, BAND } from "./lace_yarn.wgsl";
import { keyVisible } from "./skin_shadow.wgsl";
struct Fib { pool: array<vec4u, 4>, gain: f32, grow: f32, face: f32, pad: f32 }      // pool: first vertex, rows of `lit` outside and inside. gain: cover per fibre when only some are drawn
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> vtx: array<vec4u>;
@group(0) @binding(3) var<storage, read> lit: array<vec4u>;
@group(0) @binding(4) var lin: sampler;
@group(0) @binding(5) var keyShadow: texture_depth_2d;
@group(0) @binding(6) var cmp: sampler_comparison;
@group(0) @binding(7) var fluence: texture_2d<f32>;
@group(1) @binding(0) var<uniform> set_: Fib;
@group(1) @binding(1) var<storage, read> fib: array<vec4u>;             // (vertex a, vertex b, uv a, uv b) (flat a, flat b, place|length|rise|cover, seed << 3 | kind)
struct V { @builtin(position) clip: vec4f, @location(0) @interpolate(perspective, centroid) p: vec3f, @location(1) @interpolate(perspective, centroid) c: vec3f, @location(2) @interpolate(perspective, centroid) a: f32 }
fn pcg3(s: u32) -> vec3f { var v = vec3u(s, s * 1664525u + 1013904223u, s ^ 0x9e3779b9u) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> vec3u(16u); v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3f(v >> vec3u(8u)) / 16777216.0 - 0.5; }
// light of one side of the cloth on a hair with direction g: what comes from everywhere, and what comes from one direction and is mostly passed on
fn hair(e: vec3f, d: vec3f, n: vec3f, g: vec3f, v: vec3f, wide: f32) -> vec3f {
  let l = length(d); if (l < 1e-7) { return e * wide; } let dir = d / l; let one = sat(l / max(lum(e), 1e-6)); let s = sqrt(max(1.0 - pow(dot(g, dir), 2.0), 0.0));
  return e * ((1.0 - one) * wide + one / max(dot(n, dir), 0.30) * s * 0.25 * fibrePhase(-dot(dir, v)));
}
@vertex fn vs_main(@builtin(vertex_index) k: u32, @builtin(instance_index) q: u32) -> V {
  var o: V; let A = fib[2u * q]; let F = fib[2u * q + 1u]; let kind = F.w & 7u; let sh = unpack4x8unorm(F.z); let t = sh.x; let P = set_.pool[kind];
  let a = unpackVtx(vtx[A.x]); let b = unpackVtx(vtx[A.y]); let r1 = pcg3(F.w); let r2 = pcg3(F.w ^ 0x5bd1e995u); var on = 1.0;
  let out = select(1.0, sign(r2.x + 1e-3), kind == 2u); var n = normalize(mix(a.nrm, b.nrm, t)) * out;
  var p = mix(a.pos, b.pos, t); let h = t * (1.0 - t); p += (a.nrm * dot(p - a.pos, a.nrm) + b.nrm * dot(p - b.pos, b.nrm)) * -h;      // from the chord onto the curved surface
  if (sc.morph < 1.0) {
    if (kind < 2u) { let z = sc.pane.z - select(0.4, 0.6, kind == 0u); let f = mix(flatVtx(unpack2x16unorm(F.x), sc.pane, z), flatVtx(unpack2x16unorm(F.y), sc.pane, z), t); let w = unfoldAt(f.y, sc.morph); p = unfold(f, p, sc.morph); n = normalize(mix(vec3f(0.0, 0.0, select(1.0, -1.0, kind == 0u)), n, w) + vec3f(0.0, 0.0, 1e-3)); on = mix(0.5, 1.0, w); }
    else { on = smoothstep(0.96, 1.0, comes(sc.morph, select(BAND.x, RUFFLE.x, kind == 2u), select(BAND.y, RUFFLE.y, kind == 2u))); }
  }
  // a bent hair, longest where it lies low; its far end curls
  let L = sh.y * 2.0; let rise = sh.z; let s = f32(k >> 1u) / 4.0; let e = f32(k & 1u) * 2.0 - 1.0;
  let u = normalize(cross(n, r1 + vec3f(0.001, 0.002, 0.003))); let d = normalize(n * rise + u * (1.0 - rise)); let c = r2 * 1.5 - n * 0.25; let c3 = cross(n, u) * r1.z * 1.6;
  let y = p + n * 0.03 + (d * s + c * s * s + c3 * s * s * s) * L; let g = normalize(d + 2.0 * c * s + 3.0 * c3 * s * s);
  let eye = cam.eye - y; let v = normalize(eye); let px = 2.0 * tan(0.5 * cam.fovy) / cam.res.y * length(eye);
  let w0 = 0.0095 * (1.0 - 0.55 * s); let w = max(w0, 0.5 * px); let across = normalize(cross(g, v) + vec3f(1e-5, 0.0, 0.0));
  o.p = y + across * w * e; o.clip = cam.vp * vec4f(o.p, 1.0);
  let rim = 1.0 - abs(dot(n, v)); o.a = sat(w0 / w * set_.gain) * mix(set_.face, 1.0, smoothstep(0.35, 0.92, rim)) * (1.0 - 0.35 * s) * smoothstep(0.05, 0.35, sh.w) * on;
  // ---- light
  let i0 = A.x - P.x; let i1 = A.y - P.x; let a0 = unpackLit(lit[P.y + i0]); let a1 = unpackLit(lit[P.y + i1]); let b0 = unpackLit(lit[P.z + i0]); let b1 = unpackLit(lit[P.z + i1]);
  let e0 = mix(a0.e, a1.e, t); let d0 = mix(a0.d, a1.d, t); let e1 = mix(b0.e, b1.e, t); let d1 = mix(b0.d, b1.d, t); let nn = n * out;
  var x = hair(e0, d0, nn, g, v, 0.62) + hair(e1, d1, -nn, g, v, 0.16);
  if (sc.morph < 1.0) { x *= smoothstep(0.0, 0.6, sc.morph); }
  if (sc.key.w > 0.0) { let l = vec3f(sc.key.xy, sc.pane.z) - y; let r = dot(l, l) + sc.key.z * sc.key.z; let dir = l / sqrt(r); let si = sqrt(max(1.0 - pow(dot(g, dir), 2.0), 0.0)); x += sc.keyCol.rgb * (max(dir.z, 0.0) / r * sc.key.w * si * 0.25 * fibrePhase(-dot(dir, v)) * keyVisible(p + n * 0.1, n, sc, keyShadow, cmp)); }
  if (sc.inGlass > 0.0) { let f = (y.xy - sc.win.xy) / sc.win.z; let z = sc.pane.z - y.z; x += textureSampleLevel(fluence, lin, f * vec2f(0.5, -0.5) + 0.5, 0.0).rgb * sc.inGlass * exp(-z * z * 0.12) * step(max(abs(f.x), abs(f.y)), 0.98) * 0.6; }
  o.c = THREAD * x * (0.8 + 0.5 * (r1.x + 0.5)); return o;
}
@fragment fn fs_main(i: V) -> Surf { return Surf(vec4f(i.c, i.a), vec4f(dot(i.p - cam.eye, cam.fwd) * smoothstep(0.05, 0.4, i.a), 0.0, 0.0, i.a)); }
