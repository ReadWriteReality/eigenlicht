// glow.wgsl: the long side of the product. Each vertex side holds 32 small numbers; 32 multiplications later it knows the light on it.
@group(0) @binding(0) var<storage, read> coef: array<vec4u>;       // 32 x i8 per row
@group(0) @binding(1) var<storage, read> w: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> lit: array<vec4u>;
@group(0) @binding(3) var<uniform> n: vec4u;
@group(0) @binding(4) var<storage, read> scale: array<f32>;       // one per row
@compute @workgroup_size(128)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x + id.y * 8192u * 128u; if (v >= n.x) { return; }
  let c0 = coef[2u * v]; let c1 = coef[2u * v + 1u];
  var a = vec4f(0.0); var b = vec2f(0.0);
  for (var i = 0u; i < 8u; i++) { let s = unpack4x8snorm(select(c0[i & 3u], c1[i & 3u], i > 3u));
    for (var j = 0u; j < 4u; j++) { let k = 2u * (4u * i + j); a += s[j] * w[k]; b += s[j] * w[k + 1u].xy; } }
  a *= scale[v]; b *= scale[v]; a = vec4f(max(a.rgb, vec3f(0.0)), a.w);
  a.g = max(a.g, 1.06 * a.b); a.r = max(a.r, 1.12 * a.g);      // squeezing leaves nearly dark rows with colours that no bounce has: every lamp here is warm (1 : .86 : .72), skin and thread send back more red than blue
  lit[v] = vec4u(pack2x16float(a.rg), pack2x16float(vec2f(a.b, a.w)), pack2x16float(b), 0u);
}
