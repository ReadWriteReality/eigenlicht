// skin_flesh.wgsl: light under the skin, once per turn, for every vertex.
// calm: the bake tells the light of a vertex in 32 bytes, which is a little rough in the dark. Skin has no such steps: light walks a millimetre or more under it.
//       So neighbours that differ by no more than the bake's own error are averaged; a real shadow edge differs by more and stays.
//       And the light that comes from the other side: eight lines run from every point of the hand through the flesh to where they come out. What falls on the skin
//       there arrives here, weakened by the way (through() in skin_lib.wgsl): a finger lets two or three percent of the red pass, nothing of green and blue.
// glow: the same average again. Now every point has listened to seventy lines.
import { unpackLit, Lit } from "./lib/core.wgsl";
struct U { count: u32, first: u32, step: f32, thin: f32 }                           // first: first vertex of the hand. step: size of the bake's error, as a share of white. thin: strength of the light from the other side (1)
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> lit: array<vec4u>;
@group(0) @binding(2) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(3) var<storage, read> near: array<u32>;                          // eight neighbours of every vertex
@group(0) @binding(4) var<storage, read> thru: array<u32>;                          // eight far sides of every vertex of the hand: index | red weight << 16 | green weight << 24, square roots
@group(0) @binding(5) var<storage, read_write> mid: array<vec4u>;
@group(0) @binding(6) var<storage, read_write> under: array<vec4u>;                 // e.r e.g | e.b d.x | d.y d.z | light from the other side r g
fn like(a: Lit, b: Lit) -> f32 { let q = abs(a.e - b.e) / (u.step * lamp[180].rgb + 0.08 * max(a.e, b.e) + 1e-7); let m = max(q.x, max(q.y, q.z)); let m2 = m * m; return 1.0 / (1.0 + m2 * m2); }
fn store(l: Lit, t: vec2f) -> vec4u { return vec4u(pack2x16float(l.e.rg), pack2x16float(vec2f(l.e.b, l.d.x)), pack2x16float(l.d.yz), pack2x16float(t)); }
@compute @workgroup_size(128)
fn calm(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x; if (v >= u.count) { return; }
  let a = unpackLit(lit[v]); var s = a; var w = 1.0; var t = vec2f(0.0);
  for (var i = 0u; i < 8u; i++) { let b = unpackLit(lit[near[8u * v + i]]); let k = like(a, b); s.e += b.e * k; s.d += b.d * k; w += k; }
  if (v >= u.first) { for (var i = 0u; i < 8u; i++) { let q = thru[8u * (v - u.first) + i]; let k = vec2f(f32((q >> 16u) & 255u), f32(q >> 24u)) / 255.0; t += k * k * unpackLit(lit[u.first + (q & 65535u)]).e.rg; } }
  mid[v] = store(Lit(s.e / w, s.d / w), t * u.thin * 0.125);
}
@compute @workgroup_size(128)
fn glow(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x; if (v >= u.count) { return; }
  let a = unpackLit(mid[v]); var s = a; var w = 1.0; var t = unpack2x16float(mid[v].w);
  for (var i = 0u; i < 8u; i++) { let q = mid[near[8u * v + i]]; let b = unpackLit(q); let k = like(a, b); s.e += b.e * k; s.d += b.d * k; w += k; t += unpack2x16float(q.w); }      // what comes through has no edges at all: seventy lines each
  under[v] = store(Lit(s.e / w, s.d / w), t / 9.0);
}
