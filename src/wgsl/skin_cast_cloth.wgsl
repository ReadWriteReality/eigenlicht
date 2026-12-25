// skin_cast_cloth.wgsl: ruffle and wrist band as the one lit pixel sees them: cloth with holes. A texel is thread or air, with the odds of the coverage map;
// where the pattern is coarser than a texel its shadow is the pattern, where it is finer the lookup averages it to the right grey. They arrive the way lace.wgsl lets them arrive.
import { Scene, unpackVtx } from "./lib/core.wgsl";
import { comes, BAND, RUFFLE } from "./lace_yarn.wgsl";
import { keyClip } from "./skin_shadow.wgsl";
struct C { uvLo: vec2f, uvSize: vec2f, base: u32, cols: u32, rows: u32, kind: u32 }                      // kind: 0 ruffle, 1 band. Both are grids of rows x cols points
@group(0) @binding(0) var<uniform> sc: Scene;
@group(0) @binding(1) var<storage, read> vtx: array<vec4u>;
@group(1) @binding(0) var<uniform> c: C;
@group(1) @binding(1) var laceMap: texture_2d<f32>;
@group(1) @binding(2) var rep: sampler;
struct V { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
fn at(r: u32, k: u32) -> vec3f { return unpackVtx(vtx[c.base + r * c.cols + k]).pos; }
@vertex fn vs_main(@location(0) vid: u32, @location(1) uv: vec2f) -> V {
  var p = unpackVtx(vtx[vid]).pos; let i = vid - c.base; let r = i / c.cols; let k = i % c.cols;
  if (sc.morph < 1.0) {
    if (c.kind == 1u) { p = mix(at(c.rows / 2u, k), p, comes(sc.morph, BAND.x, BAND.y)); }
    else { let y = max(f32(r) - (1.0 - comes(sc.morph, RUFFLE.x, RUFFLE.y)) * f32(c.rows - 1u), 0.0); let j = min(u32(y), c.rows - 2u); p = mix(at(j, k), at(j + 1u, k), y - f32(j)); }
  }
  return V(keyClip(p, sc), c.uvLo + uv * c.uvSize);
}
@fragment fn fs_main(i: V) { let q = floor(i.clip.xy); if (textureSample(laceMap, rep, i.uv).r < 0.03 + 0.94 * fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715))))) { discard; } }      // interleaved gradient noise: neighbours never agree
