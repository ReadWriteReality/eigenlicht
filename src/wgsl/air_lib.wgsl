// air_lib.wgsl: how the lit air gets into the picture. Pure functions, no bindings.
//
// ==== FOR THE LENS AUTHOR ===================================================================================================================================
//   import { airLight } from "./air_lib.wgsl";
//   c += airLight(fluence, lin, uv, size) * ln.haze;        // scene units, before gain and tone. uv: 0..1 over the view picture (what you sample `scene` with), size: E.viewT.size
//   ln.haze = E.state.onPane ? 0 : E.state.haze             // on the pane (macro stage) the same texture holds the light inside the glass, not the air
//   Four bilinear reads: a cubic B-spline, so that no texel of the 512 (256) grid ever shows. It only adds. Do not scale it by hand: the one physical number (how thick the haze is) is AIR below.
//   In depth of field: add it after the blur, the air is everywhere.
// ============================================================================================================================================================
//
// What it is: thin haze scatters a share SIGMA per mm of the light that passes. Along a line of sight that adds up to  SIGMA / 4 pi * (integral of the light through each point of the line).
// For a small lamp that integral falls off as 1 / distance on the screen, which is exactly the law of light in a flat world. So one flat solution in the plane of the screen is the lit air (shadows: approximately, see trace/air.md).
export const SIGMA: f32 = 0.0003;           // scattered per mm. 0.0003 = light goes 3.3 m before it is scattered: a room somebody smoked in yesterday
export const DEPTH: f32 = 190.62;           // mm of lit air along the line of sight that one unit of flat light stands for = the width of the pane
export const AIR: f32 = 0.0571860;          // SIGMA * DEPTH
export fn airUv(uv: vec2f, size: vec2f) -> vec2f { return (uv - 0.5) * size / max(size.x, size.y) + 0.5; }
export fn airCubic(t: texture_2d<f32>, s: sampler, uv: vec2f) -> vec4f {
  let n = vec2f(textureDimensions(t)); let p = uv * n - 0.5; let i = floor(p); let f = p - i; let g = 1.0 - f;
  let w0 = g * g * g / 6.0; let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0; let w3 = f * f * f / 6.0; let w2 = 1.0 - w0 - w1 - w3;
  let a = w0 + w1; let b = w2 + w3; let u = (i - 0.5 + w1 / a) / n; let v = (i + 1.5 + w3 / b) / n;      // the four texel pairs, each read once between its two texels
  return (textureSampleLevel(t, s, u, 0.0) * a.x + textureSampleLevel(t, s, vec2f(v.x, u.y), 0.0) * b.x) * a.y + (textureSampleLevel(t, s, vec2f(u.x, v.y), 0.0) * a.x + textureSampleLevel(t, s, v, 0.0) * b.x) * b.y;
}
export fn airLight(t: texture_2d<f32>, s: sampler, uv: vec2f, size: vec2f) -> vec3f { return max(airCubic(t, s, airUv(uv, size)).rgb, vec3f(0.0)) * AIR; }
// a round lamp smaller than about a texel, in the solver's scene: what it adds to the texel centred at p. at: its centre in texels, z: optical depth it is given. Returns (radiance, optical depth here)
// w is the share of the lamp in this texel; see lampTexels() in src/air/solver.js
export fn airLampTexel(p: vec2f, at: vec2f, spread: f32) -> f32 { let d = max(vec2f(1.0) - abs(p - at) / spread, vec2f(0.0)) / spread; return d.x * d.y; }
