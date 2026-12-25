// thread_hair.wgsl: loose fibres. No thread is tidy: single filaments, a hundredth of a millimetre thick, stand off it and catch the light. One per wall of the net, one per point of a yarn; the rest is arithmetic.
import { PI, sat } from "./lib/core.wgsl";
import { Stage, THREAD, place, lightUv, aim, grade, hash11, hash21 } from "./thread_lib.wgsl";
@group(0) @binding(0) var fluence: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@group(1) @binding(0) var<uniform> st: Stage;
@group(1) @binding(1) var<storage, read> walls: array<vec4f>;
@group(1) @binding(2) var<storage, read> pts: array<vec4f>;
struct V { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) t: vec2f, @location(2) d: f32, @location(3) a: f32 }
const NONE = vec4f(0.0, 0.0, 2.0, 1.0);
/** o: root, u: along the thread, R: its radius, seed. The fibre leaves the thread at a slant and bends back */
fn hair(o: vec2f, u: vec2f, R: f32, seed: f32, long: f32, k: u32) -> V {
  let r1 = hash11(seed + 0.17); let r2 = hash11(seed * 1.7 + 3.1); let r3 = hash11(seed * 2.3 + 5.9); let r4 = hash11(seed * 3.1 + 8.3); let sg = select(-1.0, 1.0, r1 > 0.5); let n = vec2f(-u.y, u.x) * sg;
  let l = long * (0.35 + 1.1 * r2 * r2); let s = f32(k >> 1u) / 7.0; let side = f32(k & 1u) * 2.0 - 1.0;
  let a0 = (0.15 + 0.9 * r3) * select(1.0, -1.0, r4 > 0.5); let bend = (r4 - 0.35) * 3.4 + (r1 - 0.5) * 1.4; let e = u * cos(a0) * sign(a0) + n * abs(sin(a0)); let g = vec2f(-e.y, e.x) * sg;
  let q = s * l; let c = bend / long; let p = o + n * R * (0.55 + 0.4 * r2) + e * (q - c * c * q * q * q / 6.0) + g * (c * q * q * 0.5 - c * c * c * q * q * q * q / 24.0) * sign(a0);      // a piece of a circle
  let an = c * q * sign(a0); let t = e * cos(an) + g * sin(an); let w = 0.0042 * (1.0 - 0.75 * s); let half_ = max(w, 0.55 * st.win.w) + 0.35 * st.win.w;
  var v: V; v.p = p + vec2f(-t.y, t.x) * side * half_; v.clip = place(v.p, st); v.t = t; v.d = side * half_; v.a = min(1.0, w / (0.55 * st.win.w)) * smoothstep(0.0, 0.12, s) * st.tone.y * st.part.x; return v;
}
@vertex fn vs_wall(@builtin(vertex_index) k: u32, @builtin(instance_index) id: u32) -> V {
  let w = walls[2u * id]; let t = w.zw - w.xy; let l = length(t); let seed = hash21(w.xy * 3.3 + w.zw); if (seed > 0.62) { var o: V; o.clip = NONE; return o; }
  return hair(w.xy + t * (0.15 + 0.7 * hash11(seed * 77.0)), t / l, 0.05, seed * 97.0, 0.20, k);
}
@vertex fn vs_yarn(@builtin(vertex_index) k: u32, @builtin(instance_index) id: u32) -> V {
  let b = pts[id]; let ib = bitcast<u32>(b.w); if ((ib & 16u) != 0u) { var o: V; o.clip = NONE; return o; } let c = pts[id + 1u]; let t = c.xy - b.xy + vec2f(1e-6, 0.0);
  return hair(b.xy, normalize(t), b.z, hash21(b.xy * 5.1) * 131.0, select(0.24, 0.38, (ib & 7u) == 4u), k);
}
@fragment fn fs_main(i: V) -> @location(0) vec4f {
  let half_ = max(0.0042, 0.55 * st.win.w); let c = smoothstep(half_ + 0.35 * st.win.w, half_ - 0.35 * st.win.w, abs(i.d)) * i.a; if (c < 0.004) { discard; }
  let a = aim(i.p, st); let F = max(textureSampleLevel(fluence, lin, lightUv(i.p, st), 0.0).rgb, vec3f(0.0)); let t = normalize(i.t); let q = clamp(i.d / half_, -1.0, 1.0); let n = vec2f(-t.y, t.x);
  let along = t.x * a.x + t.y * a.y; let s2 = max(1.0 - along * along, vec3f(0.0)); let s8 = s2 * s2 * s2 * s2; let face = (n.x * a.x + n.y * a.y) * q;                       // a round, clear fibre: brightest where it lies across the light, a line on the near side, a weaker one on the far side
  let l = F * (THREAD * (0.22 + 0.30 * s2) + s8 * s8 * (0.9 * smoothstep(vec3f(0.1), vec3f(0.8), face) + 0.5 * smoothstep(vec3f(0.2), vec3f(0.8), -face) + 0.35)); return vec4f(grade(l * 1.25, st), c * st.view.y);
}
