// copy.wgsl: halve a picture. Used to build the chain of ever smaller copies that rough surfaces reflect.
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f { return textureSampleLevel(src, lin, uv, 0.0); }
