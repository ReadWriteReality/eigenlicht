// air_scene.wgsl: the flat world the solver is given: at every texel, what glows there and what stands in the way.
// Three media share a texel, their optical depths add: matter (the hand; grey glass that swallows `kappa` per mm, because a finger stands in only part of the depth of the lit air),
// the lamps of the pane seen from this side (written by the pane module), and the one lit pixel.
import { airLampTexel } from "./air_lib.wgsl";
struct Mix { fit: vec2f, n: f32, taps: f32, kappa: f32, mm: f32, front: f32, picOn: f32, through: f32, depth: f32, dark: f32, spread: f32, reach: f32, pad0: f32, pad1: f32, pad2: f32, key: vec4f, keyS: vec4f }
// fit: the view inside the square. mm: millimetres per texel at the hand. front: 1 = seen from where the eye is, every pixel of the picture is a lamp in front of us. through: how much of the pane's light behind it passes the hand
// reach: mm after which 1/e of a beam is left: the haze hangs round the hand, it does not fill the room, so its glow has no endless skirt
// key: the lit pixel, xy in texels, z optical depth, w on. keyS: its radiance. spread: texels it is spread over
@group(0) @binding(0) var<uniform> mx: Mix;
@group(0) @binding(1) var seen: texture_2d<f32>;                 // colour (premultiplied) and cover of the matter: the view itself, or air_matter.wgsl
@group(0) @binding(2) var lamps: texture_2d<f32>;                // the pane: radiance, opacity per texel
@group(0) @binding(3) var lin: sampler;
@group(0) @binding(4) var<storage, read> lamp: array<vec4f>;
@fragment fn fs_main(@builtin(position) at: vec4f, @location(0) uv: vec2f) -> @location(0) vec4f {
  var m = vec4f(0.0); let w = 1.0 / (mx.n * mx.fit);                                // one texel, in the view's uv
  let q = (uv - 0.5) / mx.fit + 0.5;
  if (all(abs(q - 0.5) < 0.5 + w)) { let k = i32(mx.taps); for (var j = 0; j < k; j++) { for (var i = 0; i < k; i++) { let p = q + ((vec2f(f32(i), f32(j)) + 0.5) / mx.taps - 0.5) * w; if (all(abs(p - 0.5) <= vec2f(0.5))) { m += max(textureSampleLevel(seen, lin, p, 0.0), vec4f(0.0)); } } } m /= mx.taps * mx.taps; }
  // glow: light given off per texel of path. Matter gives off its own radiance; from the front, each pixel of the picture is also a lamp towards us (x 1) and towards the hand (x lamp[181], the part that passes)
  let give = 0.5 * mx.mm / mx.depth; var glow = m.rgb * give * (vec3f(1.0) + mx.front * mx.picOn * (vec3f(1.0) + mx.through * lamp[181].rgb));
  var tau = (min(m.a, 1.0) * mx.kappa + 1.0 / mx.reach) * mx.mm;
  let l = textureLoad(lamps, vec2i(at.xy), 0);
  if (l.a > 0.0) { if (l.a > 0.999 && max(l.r, max(l.g, l.b)) <= 0.0) { tau += mx.dark; } else { let t = -log(1.0 - min(l.a, 0.995)); tau += t; glow += t * l.rgb; } }
  if (mx.key.w > 0.0) { let t = mx.key.z * airLampTexel(at.xy, mx.key.xy, mx.spread) * mx.spread * mx.spread; tau += t; glow += t * mx.keyS.rgb; }
  tau = max(tau, 1e-6); return vec4f(glow / tau, min(1.0 - exp(-tau), 0.995));
}
