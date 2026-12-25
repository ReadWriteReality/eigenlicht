// pose.wgsl: the hand's movement. vertex(t) = mean + sum_j w_j(t) mode_j. Eight numbers move seventy thousand points of skin.
import { octEncode } from "./lib/core.wgsl";
struct Pool { base: u32, count: u32, bits: u32, stride: u32, rank: u32, nrank: u32, nofs: u32, pad: u32, lo: vec4f, size: vec4f, w: array<vec4f, 4>, wn: array<vec4f, 4> }
@group(0) @binding(0) var<uniform> pool: Pool;
@group(0) @binding(1) var<storage, read> bits: array<u32>;
@group(0) @binding(2) var<storage, read_write> vtx: array<vec4u>;
fn i16(o: u32, i: u32) -> f32 { return f32(extractBits(bitcast<i32>(bits[o + (i >> 1u)]), (i & 1u) * 16u, 16u)); }
fn i8(o: u32, i: u32) -> f32 { return f32(extractBits(bitcast<i32>(bits[o + (i >> 2u)]), (i & 3u) * 8u, 8u)); }
@compute @workgroup_size(128)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x; if (v >= pool.count) { return; }
  let o = pool.bits + v * pool.stride;
  let a = bits[o]; let b = bits[o + 1u];
  var p = pool.lo.xyz + pool.size.xyz * vec3f(f32(a & 0xffffu), f32(a >> 16u), f32(b & 0xffffu)) / 65535.0;
  for (var j = 0u; j < pool.rank; j++) { let w = pool.w[j >> 2u][j & 3u]; p += w * vec3f(i16(o + 2u, 3u * j), i16(o + 2u, 3u * j + 1u), i16(o + 2u, 3u * j + 2u)); }
  let q = o + pool.nofs;
  var n = vec3f(i8(q, 0u), i8(q, 1u), i8(q, 2u)) / 127.0;
  for (var j = 0u; j < pool.nrank; j++) { let w = pool.wn[j >> 2u][j & 3u]; n += w * vec3f(i8(q, 3u * j + 3u), i8(q, 3u * j + 4u), i8(q, 3u * j + 5u)); }
  vtx[pool.base + v] = vec4u(bitcast<u32>(p.x), bitcast<u32>(p.y), bitcast<u32>(p.z), pack2x16snorm(octEncode(normalize(n))));
}
