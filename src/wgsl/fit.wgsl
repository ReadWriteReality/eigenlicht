// fit.wgsl: a smaller copy of a picture, every source texel counted (box of 6 x 6 bilinear taps).
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let d = vec2f(abs(dpdx(uv.x)), abs(dpdy(uv.y))); var s = vec4f(0.0);
  for (var y = 0; y < 6; y++) { for (var x = 0; x < 6; x++) { s += textureSampleLevel(src, lin, uv + ((vec2f(f32(x), f32(y)) + 0.5) / 6.0 - 0.5) * d, 0.0); } }
  return s / 36.0;
}
