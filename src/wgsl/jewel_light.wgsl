// jewel_light.wgsl: the light of the pearl, the short side of the product. 180 tents in, twelve colours out; a vertex mixes those with twelve small numbers of its own.
// The matrix behind it: (random walks through nacre, mean free path 0.6 mm) x (the scene's own path tracer, four bounces). So the glow on the dark side is light that went in on the lit side.
import { Scene } from "./lib/core.wgsl";
struct At { k0: u32, k1: u32, f: f32, pad: f32, scale: array<vec4f, 3> }
@group(0) @binding(0) var<uniform> at: At;
@group(0) @binding(1) var<storage, read> basis: array<u32>;       // [key][rank][tent], three snorm8
@group(0) @binding(2) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> mix_: array<vec4f>;
@group(0) @binding(4) var<uniform> sc: Scene;
fn tent(p: vec2f, n: vec2f) -> f32 { let q = clamp(p, vec2f(0.0), vec2f(11.0, 14.0)); let w = max(vec2f(1.0) - abs(q - n), vec2f(0.0)); return w.x * w.y; }
@compute @workgroup_size(12)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let r = id.x; if (r >= 12u) { return; } var s = vec3f(0.0);
  // the one lit pixel is in the lamp only with the share the hand takes from its bake (keyCol.w). Nacre softens it far more than skin does: here it counts for 0.6, the sharp rest is added per fragment
  let at_ = (sc.key.xy / sc.pane.xy * vec2f(0.5, -0.5) + 0.5) * vec2f(12.0, 15.0) - 0.5; let one = sc.keyCol.rgb * sc.key.w * max(0.60 - sc.keyCol.w, 0.0) * 3.14159265 * 36.0 / (sc.pane.x * sc.pane.x);
  for (var b = 0u; b < 180u; b++) { s += mix(unpack4x8snorm(basis[(at.k0 * 12u + r) * 180u + b]).xyz, unpack4x8snorm(basis[(at.k1 * 12u + r) * 180u + b]).xyz, at.f) * (lamp[b].rgb + one * tent(at_, vec2f(f32(b % 12u), f32(b / 12u)))); }
  mix_[r] = vec4f(s * at.scale[r >> 2u][r & 3u], 0.0);
}
