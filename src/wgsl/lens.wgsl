// lens.wgsl: the grade alone, for looking at one module without the lens module (tools/node.mjs `save`). Same curve, same colours. The piece itself is developed by lens_present.wgsl and lens_dive.wgsl.
import { hash31 } from "./lib/core.wgsl";
import { display, tone, srgb } from "./lens_lib.wgsl";
struct L { exposure: f32, seed: f32, view: f32, zoom: f32, at: vec2f, res: vec2f }
@group(0) @binding(0) var<uniform> ln: L;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var lin: sampler;
@group(0) @binding(3) var<storage, read> lamp: array<vec4f>;
@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let s = srgb(tone(display(textureSampleLevel(scene, lin, uv, 0.0).rgb, lamp[180].rgb, ln.exposure)));
  return vec4f(floor(s * 255.0 + min(hash31(vec3f(uv * ln.res, ln.seed)), 0.996)) / 255.0, 1.0);
}
