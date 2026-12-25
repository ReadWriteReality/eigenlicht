// jewel_metal.wgsl: once, at the start. The shared gold mesh, each triangle cut in four, is pulled onto the formula of the ring and takes its normals from there (rounded over some 0.3 mm, as polishing does).
import { octEncode } from "./lib/core.wgsl";
import { goldDistance } from "./jewel_shape.wgsl";
@group(0) @binding(0) var<storage, read_write> metal: array<vec4f>;      // in: place. out: place, normal packed in w
fn slope(p: vec3f, h: f32) -> vec3f { let e = vec2f(h, 0.0); return vec3f(goldDistance(p + e.xyy) - goldDistance(p - e.xyy), goldDistance(p + e.yxy) - goldDistance(p - e.yxy), goldDistance(p + e.yyx) - goldDistance(p - e.yyx)); }
@compute @workgroup_size(64)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&metal)) { return; } var p = metal[id.x].xyz;
  p -= normalize(slope(p, 0.05)) * clamp(goldDistance(p), -0.12, 0.12);
  metal[id.x] = vec4f(p, bitcast<f32>(pack2x16snorm(octEncode(normalize(slope(p, 0.10) + slope(p, 0.22))))));
}
