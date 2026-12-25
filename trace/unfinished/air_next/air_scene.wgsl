// air_scene.wgsl: the flat world the solver is given: what glows at each texel, and what stands in the way.
//   The lamps of the pane (air_lamp.wgsl) are transparent: light passes a burning pixel sideways. The hand is grey glass that swallows `kappa` per mm: a finger fills only part of the depth of the lit air, light also gets past it in front and behind.
//   The haze itself swallows a little (1 / reach per mm): it hangs round the hand, so its glow has no endless skirt.
struct Mix { fit: vec2f, n: f32, taps: f32, kappa: f32, mm: f32, reach: f32, sigma: f32 }      // fit: the view inside the square. mm: millimetres per texel at the hand
@group(0) @binding(0) var<uniform> mx: Mix;
@group(0) @binding(1) var seen: texture_2d<f32>;                 // colour (premultiplied) and cover of the matter: the view itself, or air_matter.wgsl
@group(0) @binding(2) var lamps: texture_2d<f32>;                // light given off per texel of path
@group(0) @binding(3) var lin: sampler;
@fragment fn fs_main(@builtin(position) at: vec4f, @location(0) uv: vec2f) -> @location(0) vec4f {
  var m = vec4f(0.0); let w = 1.0 / (mx.n * mx.fit); let q = (uv - 0.5) / mx.fit + 0.5;          // the view's uv; w: one texel in it
  if (all(abs(q - 0.5) < 0.5 + w)) { let k = i32(mx.taps); for (var j = 0; j < k; j++) { for (var i = 0; i < k; i++) { let p = q + ((vec2f(f32(i), f32(j)) + 0.5) / mx.taps - 0.5) * w; if (all(abs(p - 0.5) <= vec2f(0.5))) { m += max(textureSampleLevel(seen, lin, p, 0.0), vec4f(0.0)); } } } m /= mx.taps * mx.taps; }
  let glow = textureLoad(lamps, vec2i(at.xy), 0).rgb + m.rgb * 0.5 * mx.sigma * mx.mm;             // the hand gives off its own light too
  let tau = (min(m.a, 1.0) * mx.kappa + 1.0 / mx.reach) * mx.mm; return vec4f(glow / tau, 1.0 - exp(-tau));
}
