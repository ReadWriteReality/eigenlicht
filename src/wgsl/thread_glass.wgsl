// thread_glass.wgsl: the sheet of glass itself. fs_back: light on its way through the glass, visible because no glass is perfectly clear. fs_lamp: the three lamps, in front of everything.
// fs_clear and fs_bars draw the same two things for the solver.
import { PI, sat } from "./lib/core.wgsl";
import { Stage, place, lightUv, smoothLight, grade } from "./thread_lib.wgsl";
@group(0) @binding(0) var fluence: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@group(1) @binding(0) var<uniform> st: Stage;
struct V { @builtin(position) clip: vec4f, @location(0) p: vec2f }
@vertex fn vs_full(@builtin(vertex_index) k: u32) -> V { let q = vec2f(f32(k & 1u) * 4.0 - 1.0, f32(k >> 1u) * 4.0 - 1.0); var o: V; o.clip = vec4f(q, 0.0, 1.0); o.p = st.win.xy + q * vec2f(st.view.x, 1.0) * st.win.z; return o; }
@fragment fn fs_back(i: V) -> @location(0) vec4f {
  let F = smoothLight(fluence, lin, lightUv(i.p, st)); return vec4f(grade(F * st.body.z, st), st.view.y);
}
@fragment fn fs_clear(i: V) -> @location(0) vec4f { return vec4f(0.0, 0.0, 0.0, 1.0 - exp(-st.body.y * st.win.w)); }
// ---- the lamps
const RED = vec3f(1.0, 0.060, 0.020); const GREEN = vec3f(0.060, 1.0, 0.100); const BLUE = vec3f(0.040, 0.135, 1.0);
@vertex fn vs_lamp(@builtin(vertex_index) k: u32) -> V {
  let sp = select(st.lamp.z, st.time.z, st.time.x < 0.0); let c = vec2f(select(-1.0, 1.0, ((0x32u >> k) & 1u) == 1u), select(-1.0, 1.0, ((0x2Cu >> k) & 1u) == 1u)); let half_ = vec2f(1.3, 0.9) * sp + select(2.6 * max(sp, 2.0 * st.win.w), 2.0 * st.win.w, st.time.x < 0.0);
  var o: V; o.p = st.lamp.xy + c * half_; o.clip = place(o.p, st); return o;
}
fn bar(q: vec2f, h: vec2f, r: f32) -> f32 { let d = abs(q) - h + r; return length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0) - r; }
@fragment fn fs_bars(i: V) -> @location(0) vec4f {                             // for the solver: rgb = radiance (not multiplied), a = how much of the texel the bar covers
  let sp = st.time.z; let px = st.win.w; let q = i.p - st.lamp.xy; let h = vec2f(0.30, 0.90) * sp; var c = vec3f(0.0);
  for (var k = 0; k < 3; k++) { let d = abs(vec2f(q.x - f32(k - 1) * sp, q.y)); let e = clamp((h - d) / px + 0.5, vec2f(0.0), vec2f(1.0)); c[k] = e.x * e.y; }
  let s = c.x + c.y + c.z; if (s < 0.002) { discard; } return vec4f((RED * c.x + GREEN * c.y + BLUE * c.z) / s * st.time.y * st.lamp.w * st.lamp.z / sp, min(s, 1.0));
}
// for us: white-hot inside, its own colour towards the rim, and a glow in the glass round it. Premultiplied: the glow only adds
@fragment fn fs_lamp(i: V) -> @location(0) vec4f {
  let sp = st.lamp.z; let px = st.win.w; let q = i.p - st.lamp.xy; let big = smoothstep(1.2, 3.5, sp / px); var l = vec3f(0.0); var a = 0.0;
  let edge = max(abs(q.x) / (1.3 * sp + 2.6 * max(sp, 2.0 * px)), abs(q.y) / (0.9 * sp + 2.6 * max(sp, 2.0 * px))); let fall = 1.0 - smoothstep(0.45, 1.0, edge);
  for (var k = 0; k < 3; k++) {
    let d = bar(vec2f(q.x - f32(k - 1) * sp, q.y), vec2f(0.29, 0.90) * sp, 0.16 * sp) / sp; let e = 1.0 / (1.0 + exp(clamp(d / (0.016 + 0.35 * px / sp), -30.0, 30.0)));      // the glass softens the rim a little
    let ix = max(0.29 - abs(q.x / sp - f32(k - 1)), 0.0); let iy = max(0.90 - abs(q.y / sp), 0.0); let hot = 1.0 - exp(-11.0 * ix * iy / (ix + iy + 1e-3)); let h2 = hot * hot;
    var col = RED; var core = vec3f(1.0, 0.50, 0.22); if (k == 1) { col = GREEN; core = vec3f(0.62, 1.0, 0.44); } if (k == 2) { col = BLUE; core = vec3f(0.40, 0.66, 1.0); }
    l += e * mix(col * 1.05, core * 2.6, h2) + (1.0 - e) * col * (0.62 * exp(-max(d, 0.0) * 13.0) + 0.05 * exp(-max(d, 0.0) * 2.6)) * fall; a = max(a, e);
  }
  let r = length(q) / px; let point = vec3f(1.0) * exp(-r * r * 0.9) * 1.6; let out = mix(point, l, big); a = mix(sat(exp(-r * r * 0.9)), a, big);          // from afar: one white point
  return vec4f(out * st.time.w * st.body.w * st.lamp.w * st.view.y, a * st.view.y * st.lamp.w);
}
