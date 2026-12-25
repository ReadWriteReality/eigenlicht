// jewel_sdf.wgsl: how far every point in the box round the ring is from the gold and from the pearl, once, at the start. With it gold can see gold.
import { goldDistance, pearlDistance } from "./jewel_shape.wgsl";
struct B { lo: vec4f, size: vec4f, n: vec4f }
@group(0) @binding(0) var<uniform> box: B;
@group(0) @binding(1) var vol: texture_storage_3d<rgba16float, write>;
@compute @workgroup_size(4, 4, 4)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec3u(box.n.xyz); if (any(id >= n)) { return; }
  let p = box.lo.xyz + (vec3f(id) + 0.5) / box.n.xyz * box.size.xyz; textureStore(vol, vec3i(id), vec4f(goldDistance(p), pearlDistance(p), 0.0, 0.0));
}
