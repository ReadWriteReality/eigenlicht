// thread_lace.wgsl: the two pattern pieces from afar, where a strand is thinner than a pixel: the published map on the flat mesh.
import { PI, sat, flatVtx } from "./lib/core.wgsl";
import { Stage, THREAD, place, lightUv, aim, grade, onThread } from "./thread_lib.wgsl";
struct Mat { uvLo: vec2f, uvSize: vec2f, size: vec2f, mm: f32, mine: f32, ax: vec4f, pane: vec4f }                                          // size of the map in texels, mm per uv, weight (slot of st.part), uv -> pane
@group(0) @binding(0) var fluence: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@group(1) @binding(0) var<uniform> st: Stage;
@group(1) @binding(1) var<uniform> mat: Mat;
@group(1) @binding(2) var laceMap: texture_2d<f32>;
@group(1) @binding(3) var aniso: sampler;
struct V { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) uv: vec2f }
@vertex fn vs_main(@location(0) vid: u32, @location(1) uv: vec2f, @location(2) flat_: vec2f) -> V { var o: V; o.p = flatVtx(flat_, mat.pane, 0.0).xy; o.uv = mat.uvLo + uv * mat.uvSize; o.clip = place(o.p * st.part.w, st); o.clip.x += f32(vid) * 0.0; return o; }
fn weight() -> f32 { return select(st.part.y, st.part.z, mat.mine > 0.5); }
@fragment fn fs_main(i: V) -> @location(0) vec4f {
  let m = textureSample(laceMap, aniso, i.uv).rg; let t = 1.0 / mat.size; let l = textureSample(laceMap, aniso, i.uv - vec2f(t.x, 0.0)).rg; let r = textureSample(laceMap, aniso, i.uv + vec2f(t.x, 0.0)).rg; let u = textureSample(laceMap, aniso, i.uv - vec2f(0.0, t.y)).rg; let d = textureSample(laceMap, aniso, i.uv + vec2f(0.0, t.y)).rg;
  let c = m.r * weight(); if (c < 0.003) { discard; }
  let s = vec2f(r.g - l.g, d.g - u.g) * 1.6 + vec2f(r.r - l.r, d.r - u.r) * 0.35; let g = vec2f(mat.ax.x * s.x - mat.ax.y * s.y, mat.ax.z * s.x - mat.ax.w * s.y); let n = normalize(vec3f(-g, 0.75)); let a = aim(i.p, st);
  let F = max(textureSampleLevel(fluence, lin, lightUv(i.p + vec2f(a.x.g, a.y.g) * st.win.z / 256.0, st), 0.0).rgb, vec3f(0.0)); let G = max(textureSampleLevel(fluence, lin, lightUv(i.p, st), 0.0).rgb, vec3f(0.0));
  let e = onThread(n, vec3f(0.0, 0.0, 1.0), F, a, 0.0, 0.0) + G * st.body.z * 0.35; return vec4f(grade(e, st), c * st.view.y);
}
@fragment fn fs_scene(i: V) -> @location(0) vec4f { let m = textureSample(laceMap, aniso, i.uv).rg; let cloth = smoothstep(0.33, 0.45, m.g); return vec4f(0.0, 0.0, 0.0, (1.0 - exp(-st.body.x * st.win.w * m.r * mix(0.9, 0.5, cloth))) * weight()); }
