// air_look.wgsl: private test picture for the air module (not used by the piece): the view, the lit air, or both, through a plain curve.
import { airLight } from "./air_lib.wgsl";
struct L { size: vec2f, view: f32, haze: f32, gain: f32, exposure: f32, pad: vec2f }
@group(0) @binding(0) var<uniform> ln: L;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var fluence: texture_2d<f32>;
@group(0) @binding(3) var lin: sampler;
@group(0) @binding(4) var<storage, read> lamp: array<vec4f>;
fn curve(x: vec3f) -> vec3f { let a = vec3f(0.72); let hi = a + (1.0 - a) * (1.0 - exp(-(x - a) / (1.0 - a))); return select(hi, x, x < a); }
@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  var c = airLight(fluence, lin, uv, ln.size) * ln.haze; if (ln.view < 0.5) { c += max(textureSampleLevel(scene, lin, uv, 0.0).rgb, vec3f(0.0)); }
  if (ln.view > 1.5) { return vec4f(c, 1.0); }                                              // raw radiance, for measuring
  c = curve(c / lamp[180].rgb * vec3f(1.0, 0.86, 0.72) * ln.exposure * ln.gain); return vec4f(select(1.055 * pow(max(c, vec3f(1e-6)), vec3f(1.0 / 2.4)) - 0.055, 12.92 * c, c < vec3f(0.0031308)), 1.0);
}
