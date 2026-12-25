// lens_aim.wgsl: two questions put to the picture itself.
//   focus: how far away is the nearest thing round this point?          -> aim[0] = distance (mm along the view axis), how much was found
//   pixel: which square near this point is the brightest white?         -> aim[1] = its middle in squares, its score; aim[2] = its light
struct Ask { at: vec2f, radius: f32, fallback: f32 }                      // focus: at = uv, radius in frame heights. pixel: at = uv, radius in squares, 0 = exactly the square under the point
@group(0) @binding(0) var<uniform> ask: Ask;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var aux: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> aim: array<vec4f>;
@group(0) @binding(4) var<storage, read> lamp: array<vec4f>;
fn look(i: i32, sz: vec2f) -> vec4f {                                    // x: weight, y: distance. 32 x 32 looks, denser towards the point
  let g = (vec2f(f32(i % 32), f32(i / 32)) + 0.5) / 16.0 - 1.0; let p = ask.at * sz + g * abs(g) * ask.radius * sz.y * 1.6;
  if (any(p < vec2f(0.0)) || any(p >= sz)) { return vec4f(0.0); }
  let a = textureLoad(scene, vec2i(p), 0).a; if (a < 0.5) { return vec4f(0.0); }
  return vec4f(a * exp(-2.0 * dot(g * g, g * g)), textureLoad(aux, vec2i(p), 0).x / a, 0.0, 0.0);
}
@compute @workgroup_size(1) fn focus() {
  let sz = vec2f(textureDimensions(scene)); var near = 1e9; for (var i = 0; i < 1024; i++) { let l = look(i, sz); if (l.x > 0.0) { near = min(near, l.y); } }
  var s = vec2f(0.0); for (var i = 0; i < 1024; i++) { let l = look(i, sz); if (l.x > 0.0) { let w = l.x * exp((near - l.y) * 0.16); s += vec2f(l.y, 1.0) * w; } }       // a soft minimum: it moves without jumping
  aim[0] = select(vec4f(ask.fallback, 0.0, 0.0, 0.0), vec4f(s.x / s.y, s.y, 0.0, 0.0), s.y > 1e-3);
}
@compute @workgroup_size(1) fn pixel() {
  let sz = vec2i(textureDimensions(scene)); let c = clamp(vec2i(ask.at * vec2f(sz)), vec2i(0), sz - 1); let r = i32(ask.radius); var best = vec4f(vec2f(c) + 0.5, -1.0, 0.0);
  let g = 1.0 / max(lamp[180].rgb, vec3f(1e-9));
  for (var y = -r; y <= r; y++) { for (var x = -r; x <= r; x++) {
    let p = c + vec2i(x, y); let d2 = f32(x * x + y * y); if (any(p < vec2i(0)) || any(p >= sz) || d2 > f32(r * r)) { continue; }
    let v = max(textureLoad(scene, p, 0).rgb, vec3f(0.0)) * g; let low = min(v.r, min(v.g, v.b)); let s = low * low / max(max(v.r, max(v.g, v.b)), 1e-6) * (1.0 - 0.3 * d2 / max(f32(r * r), 1.0));     // bright and white: all three lamps must burn. The gold beside the pearl is hotter, but two thirds of it is red
    if (s > best.z) { best = vec4f(vec2f(p) + 0.5, s, 0.0); }
  } }
  aim[1] = best; aim[2] = textureLoad(scene, vec2i(best.xy), 0);
}
