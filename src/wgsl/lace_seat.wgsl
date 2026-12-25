// lace_seat.wgsl: once, at the start. Every loose fibre looks along its mesh edge for the nearest thread and takes root there, not in a hole.
@group(0) @binding(0) var<storage, read_write> fib: array<vec4u>;
@group(0) @binding(1) var m0: texture_2d<f32>;                          // back piece, palm piece, ruffle, band
@group(0) @binding(2) var m1: texture_2d<f32>;
@group(0) @binding(3) var m2: texture_2d<f32>;
@group(0) @binding(4) var m3: texture_2d<f32>;
@group(0) @binding(5) var rep: sampler;
@compute @workgroup_size(64)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let i = 2u * id.x; if (i + 1u >= arrayLength(&fib)) { return; }
  let a = fib[i]; let b = fib[i + 1u]; let ua = unpack2x16unorm(a.z); let ub = unpack2x16unorm(a.w); let kind = b.w & 7u; var s = unpack4x8unorm(b.z); var best = -1.0; let t0 = s.x; let k = select(vec2f(1.0), vec2f(4.0, 1.0), kind == 2u) * select(vec2f(1.0), vec2f(5.0, 1.0), kind == 3u);
  for (var j = 0; j < 20; j++) {
    let t = fract(t0 + f32(j) / 20.0); let uv = mix(ua, ub, t) * k; var q: vec4f;
    switch kind { case 0u: { q = textureSampleLevel(m0, rep, uv, 0.0); } case 1u: { q = textureSampleLevel(m1, rep, uv, 0.0); } case 2u: { q = textureSampleLevel(m2, rep, uv, 0.0); } default: { q = textureSampleLevel(m3, rep, uv, 0.0); } }
    let v = q.r * (0.55 + q.g) * (1.0 - 0.45 * f32(j) / 20.0);           // thread, rather a thick one, rather near
    if (v > best) { best = v; s.x = t; s.w = q.r; }
  }
  fib[i + 1u] = vec4u(b.xy, pack4x8unorm(s), b.w);
}
