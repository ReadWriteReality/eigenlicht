// air_lib.wgsl: how the lit air gets into the picture. Pure functions, no bindings.
//
// ==== FOR THE LENS AUTHOR ===================================================================================================================================
//   import { airLight } from "./air_lib.wgsl";
//   c += airLight(fluence, lin, uv, size, s.a, aux.x, ln.veil) * ln.haze;        // scene units, before gain and tone; after the blur (the air is everywhere)
//     uv      0..1 over the view picture (what you sample `scene` with);  size = E.viewT.size
//     s.a     the scene's alpha at that pixel: how much matter there is;   aux.x = first channel of E.viewT.colors[1] at that pixel, as it is (distance x alpha)
//     ln.veil = E.air.veil        two numbers, new every frame: where along the line of sight the lit air is, and how deep
//     ln.haze = E.state.onPane ? 0 : E.state.haze        (on the pane, in the macro stage, the same texture holds the light inside the glass, not the air)
//   Four bilinear reads of `fluence` (cubic B-spline: no texel ever shows). fluence.rgb IS the radiance of the lit air for haze 1, no coefficient needed. It only adds.
//   Why alpha and distance: a hand hides the air behind it. That is what makes it a dark shape in front of glowing air, and it has to be cut at the sharpness of the picture, not of the 512 grid.
// ============================================================================================================================================================
export fn airUv(uv: vec2f, size: vec2f) -> vec2f { return (uv - 0.5) * size / max(size.x, size.y) + 0.5; }
export fn airCubic(t: texture_2d<f32>, s: sampler, uv: vec2f) -> vec4f {
  let n = vec2f(textureDimensions(t)); let p = uv * n - 0.5; let i = floor(p); let f = p - i; let g = 1.0 - f;
  let w0 = g * g * g / 6.0; let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0; let w3 = f * f * f / 6.0; let w2 = 1.0 - w0 - w1 - w3;
  let a = w0 + w1; let b = w2 + w3; let u = (i - 0.5 + w1 / a) / n; let v = (i + 1.5 + w3 / b) / n;      // the four texel pairs, each read once between its two texels
  return (textureSampleLevel(t, s, u, 0.0) * a.x + textureSampleLevel(t, s, vec2f(v.x, u.y), 0.0) * b.x) * a.y + (textureSampleLevel(t, s, vec2f(u.x, v.y), 0.0) * a.x + textureSampleLevel(t, s, v, 0.0) * b.x) * b.y;
}
/** share of the lit air that lies in front of a surface at this distance. veil: x = distance at which half of it is in front, y = 1 / depth of the lit air */
export fn airInFront(dist: f32, veil: vec2f) -> f32 { let t = (dist - veil.x) * veil.y; return 0.5 + 0.5 * t / sqrt(1.0 + t * t); }
export fn airLight(t: texture_2d<f32>, s: sampler, uv: vec2f, size: vec2f, cover: f32, distTimesCover: f32, veil: vec2f) -> vec3f {
  let a = clamp(cover, 0.0, 1.0); return max(airCubic(t, s, airUv(uv, size)).rgb, vec3f(0.0)) * (1.0 - a + a * airInFront(distTimesCover / max(cover, 1e-3), veil));
}
