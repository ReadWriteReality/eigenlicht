// thread_dust.wgsl: what is in the glass and on it. Specks, bubbles, and scratches as fine as a hair that light up only where they lie across the light, so they draw circles round a lamp, as on every window at night.
// They live on grids of 26 x 26 cells round the middle of the frame, three sizes at a time; as we come closer the next smaller size fades in.
import { PI, sat } from "./lib/core.wgsl";
import { Stage, place, lightUv, aim, grade, hash11, hash21, hash22 } from "./thread_lib.wgsl";
@group(0) @binding(0) var fluence: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@group(1) @binding(0) var<uniform> st: Stage;
struct V { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) q: vec2f, @location(2) t: vec2f, @location(3) @interpolate(flat) kind: vec4f }
@vertex fn vs_main(@builtin(vertex_index) k: u32, @builtin(instance_index) id: u32) -> V {
  var o: V; let lv = id / 676u; let i = id % 676u; let f = st.tone.w; let g = st.tone.z * 0.62 * exp2(f32(lv) - 1.0);                                // g: size of a cell in mm. lv 0: the smallest
  let c = floor(st.win.xy / g) + vec2f(f32(i % 26u), f32(i / 26u)) - 12.0; let salt = log2(g / 0.62) * 13.7; let h = hash22(c + salt); let r = hash22(c * 1.7 + salt + 31.0); let z = hash22(c * 2.3 + salt + 57.0);
  var w = 1.0; if (lv == 0u) { w = 1.0 - smoothstep(0.0, 0.8, f); } if (lv == 2u) { w = smoothstep(0.2, 1.0, f); }                                // coming closer (f from 1 to 0) the small ones appear, the big ones have gone past
  let p0 = (c + h) * g; let kind = select(select(2.0, 1.0, r.x < 0.55), 0.0, r.x < 0.42); let turn = z.x * PI; var t = vec2f(cos(turn), sin(turn)); var size = vec2f(g * (0.010 + 0.022 * r.y * r.y));      // 0 speck, 1 bubble, 2 scratch
  if (kind == 1.0) { size = vec2f(g * (0.018 + 0.040 * r.y * r.y)); t = vec2f(1.0, 0.0); } if (kind == 2.0) { size = vec2f(g * (0.20 + 0.50 * r.y), 0.0); }
  let px = st.win.w; size = max(size, vec2f(0.9 * px)); if (kind == 2.0) { size.y = 0.9 * px; } let m = size + 1.2 * px;
  let e = vec2f(select(-1.0, 1.0, ((0x32u >> k) & 1u) == 1u), select(-1.0, 1.0, ((0x2Cu >> k) & 1u) == 1u)) * m; o.p = p0 + t * e.x + vec2f(-t.y, t.x) * e.y; o.q = e; o.t = t; o.kind = vec4f(kind, size.x, w * (0.35 + 0.65 * z.y), z.x); o.clip = place(o.p, st);
  if (w * st.view.y < 0.004) { o.clip = vec4f(0.0, 0.0, 2.0, 1.0); } return o;
}
@fragment fn fs_main(i: V) -> @location(0) vec4f {
  let px = st.win.w; let R = i.kind.y; let a = aim(i.p, st); let F = max(textureSampleLevel(fluence, lin, lightUv(i.p, st), 0.0).rgb, vec3f(0.0)); var l = vec3f(0.0); var hide = 0.0;
  if (i.kind.x < 0.5) {                                                       // a speck: a little facet
    let d = length(i.q); let c = smoothstep(R + 0.5 * px, R - 0.9 * px, d) ; let tw = abs(cos(i.kind.w * 19.0) * a.x + sin(i.kind.w * 19.0) * a.y); l = F * c * (0.30 + 1.6 * tw * tw * tw * tw * tw * tw); hide = c * 0.5;
  } else if (i.kind.x < 1.5) {                                                // a bubble: clear, dark at the rim, the lamp small and sharp in it, once on the near side, once upside down on the far side
    let d = i.q / R; let r = length(d); let c = smoothstep(R + 0.6 * px, R - 0.6 * px, length(i.q)); let s = d.x * a.x + d.y * a.y; let v = abs(d.x * a.y - d.y * a.x); let w = 0.055 + 0.6 * px / R;
    let near_ = exp(-((s - 0.80) * (s - 0.80) + v * v * 0.55) / (w * w)); let far = exp(-((s + 0.62) * (s + 0.62) * 0.35 + v * v) / (w * w * 1.8)); let rim = smoothstep(0.70, 0.96, r) * c; l = F * c * (near_ * 3.2 + far * 1.8 + rim * 0.55 * max(s, vec3f(0.0)) + 0.04); hide = rim * 0.55;
  } else {                                                                    // a scratch
    let c = smoothstep(1.3 * px, 0.2 * px, abs(i.q.y)) * (1.0 - smoothstep(0.4, 1.0, abs(i.q.x) / R)); let s = i.t.x * a.x + i.t.y * a.y; let e = max(1.0 - s * s, vec3f(0.0)); let e4 = e * e * e * e; let e16 = e4 * e4 * e4 * e4; l = F * c * e16 * e16 * 0.55;
  }
  return vec4f(grade(l, st) * i.kind.z * st.view.y, hide * i.kind.z * st.view.y);
}
