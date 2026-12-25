// thread_yarn.wgsl: everything of the lace that is not net: ties and fine mesh, rows of the cloth, outlines, cords, and the loose fibres that stand off them. One quad per piece of a curve.
import { PI, sat } from "./lib/core.wgsl";
import { Stage, Yarn, THREAD, place, lightUv, aim, grade, ply, over, onThread, hash11, hash21, noise2 } from "./thread_lib.wgsl";
@group(0) @binding(0) var fluence: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@group(1) @binding(0) var<uniform> st: Stage;
@group(1) @binding(1) var<storage, read> pts: array<vec4f>;                   // x, y, radius (mm), bits: 0-2 kind, 3 first of its strand, 4 last, 5-15 seed, 16-31 length so far in 1/200 mm
struct V { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) sd: vec2f, @location(2) t: vec2f, @location(3) r: f32, @location(4) @interpolate(flat) info: vec2u }
fn bits(p: vec4f) -> u32 { return bitcast<u32>(p.w); }
@vertex fn vs_main(@builtin(vertex_index) k: u32, @builtin(instance_index) id: u32) -> V {
  var o: V; let b = pts[id]; let ib = bits(b); if ((ib & 16u) != 0u) { o.clip = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
  let c = pts[id + 1u]; let ic = bits(c); var a = 2.0 * b - c; if ((ib & 8u) == 0u) { a = pts[id - 1u]; } var d = 2.0 * c - b; if ((ic & 16u) == 0u) { d = pts[id + 2u]; }
  let far = ((0x32u >> k) & 1u) == 1u; let side = select(-1.0, 1.0, ((0x2Cu >> k) & 1u) == 1u); let u = normalize(c.xy - b.xy + vec2f(1e-7, 0.0)); let nu = vec2f(-u.y, u.x);
  let t = normalize(select(c.xy - a.xy, d.xy - b.xy, far)); let n = vec2f(-t.y, t.x); let q = select(b, c, far); let w = q.z * 1.25 + st.win.w * 1.5;
  let p = q.xy + n * side * w / max(dot(n, nu), 0.5); o.clip = place(p, st); o.p = p; o.t = t; o.r = q.z; o.sd = vec2f(f32(select(ib, ic, far) >> 16u) / 200.0, side * w); o.info = vec2u(ib & 7u, (ib >> 5u) & 2047u); return o;
}
struct Kind { n: i32, pitch: f32, nf: f32, lay: f32, shut: f32 }              // plies, mm for one turn, filaments across a ply, turns of the filaments per mm, how much of the light in the glass it takes
fn kind(k: u32) -> Kind {
  if (k == 4u) { return Kind(3, 1.25, 9.0, 5.0, 0.85); } if (k == 3u) { return Kind(2, 0.42, 5.0, 8.0, 0.80); } if (k == 2u) { return Kind(2, 0.80, 6.0, 6.0, 0.42); } if (k == 1u) { return Kind(1, 1.0, 5.0, 7.0, 0.45); } return Kind(1, 1.0, 1.0, 0.0, 0.25);
}
fn yarn(sd: vec2f, r: f32, info: vec2u) -> Yarn {
  let K = kind(info.x); let seed = f32(info.y) * 0.0617; let s = sd.x; let px = st.win.w; let d = sd.y; let wob = 1.0 + 0.10 * (noise2(vec2f(s * 2.7, seed)) - 0.5) + 0.08 * (noise2(vec2f(s * 9.0, seed + 3.0)) - 0.5); let R = r * wob;
  if (K.n == 1) { return ply(d, vec2f(0.0, 1.0), 0.0, R, 0.0, s * K.lay + seed * 17.0, K.lay, K.nf, px, vec3f(seed, s, 1.0), vec2f(0.0)); }
  let two = K.n == 2; let a = R * select(0.50, 0.48, two); let rp = R * select(0.54, 0.56, two); let w = 2.0 * PI / K.pitch; let ph0 = s * w + seed * 5.0 + 0.7 * (noise2(vec2f(s * 1.3, seed + 9.0)) - 0.5); var y: Yarn; y.cover = 0.0; y.h = -1.0;
  for (var k = 0; k < K.n; k++) { let ph = ph0 + 2.0 * PI * f32(k) / f32(K.n); let cs = cos(ph); let sn = sin(ph); let sl = -a * sn * w; let kk = 1.0 / sqrt(1.0 + sl * sl); let q = ply((d - a * cs) * kk, vec2f(-sl * kk, kk), a * sn, rp, a * cs * w, s * K.lay + seed * 17.0 + f32(k) * 5.3, K.lay, K.nf, px, vec3f(seed + f32(k) * 0.31, s, 1.0), vec2f(0.0)); if (k == 0) { y = q; } else { y = over(y, q); } }
  y.h /= R; return y;
}
@fragment fn fs_main(i: V) -> @location(0) vec4f { return look(i); }
fn look(i: V) -> vec4f {
  let y = yarn(i.sd, i.r, i.info); let c = y.cover * st.part.x * min(1.0, 2.0 * i.r / st.win.w); if (c < 0.004) { discard; }
  let u = normalize(i.t); let n2 = vec2f(-u.y, u.x); let n = vec3f(u * y.n.x + n2 * y.n.y, y.up); let f = vec3f(u * y.f.x + n2 * y.f.y, y.f.z); let a = aim(i.p, st);
  let F = max(textureSampleLevel(fluence, lin, lightUv(i.p + vec2f(a.x.g, a.y.g) * i.r * 1.6, st), 0.0).rgb, vec3f(0.0)); let G = max(textureSampleLevel(fluence, lin, lightUv(i.p, st), 0.0).rgb, vec3f(0.0));
  let l = onThread(n, f, F, a, 0.8, y.fine) * y.line * mix(0.45, 1.0, sat(y.h * 0.8 + 0.15)) + G * st.body.z * 0.35;
  return vec4f(grade(l, st), c * st.view.y);
}
@fragment fn fs_scene(i: V) -> @location(0) vec4f {
  let px = st.win.w; let r = i.r * 0.96; let c = sat((r - abs(i.sd.y)) / px + 0.5) * min(1.0, 2.0 * r / px); return vec4f(0.0, 0.0, 0.0, (1.0 - exp(-st.body.x * px * c * kind(i.info.x).shut)) * st.part.x);
}
