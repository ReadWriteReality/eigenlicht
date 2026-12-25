// maps.wgsl: a grey picture (coverage above, height below) becomes a two-channel map; the same shader halves it down the mip chain.
struct M { first: f32, pad: f32 }
@group(0) @binding(0) var<uniform> m: M;
@group(0) @binding(1) var src: texture_2d<f32>;
@fragment fn fs_main(@builtin(position) c: vec4f) -> @location(0) vec4f {
  let i = vec2i(c.xy);
  if (m.first > 1.5) { return textureLoad(src, i, 0); }
  if (m.first > 0.5) { let h = i32(textureDimensions(src).y) / 2; return vec4f(textureLoad(src, i, 0).r, textureLoad(src, i + vec2i(0, h), 0).r, 0.0, 1.0); }
  let j = i * 2; let e = vec2i(textureDimensions(src)) - 1;
  return (textureLoad(src, min(j, e), 0) + textureLoad(src, min(j + vec2i(1, 0), e), 0) + textureLoad(src, min(j + vec2i(0, 1), e), 0) + textureLoad(src, min(j + vec2i(1, 1), e), 0)) * 0.25;
}
