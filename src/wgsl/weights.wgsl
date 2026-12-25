// weights.wgsl: lamp (180 tents x rgb) times the bake's right-hand basis at this instant -> 32 x 6 numbers. The hand's light is a matrix; this is the short side of the product.
const R = 32u; const N = 180u; const K = 12u;
struct T { k0: u32, k1: u32, f: f32, pad: f32 }
@group(0) @binding(0) var<uniform> at: T;
@group(0) @binding(1) var<storage, read> basis: array<vec4f>;     // [key][rank][tent] -> two vec4: (r,g,b,dx) (dy,dz,0,0)
@group(0) @binding(2) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> w: array<vec4f>;
@compute @workgroup_size(8)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let r = id.x; if (r >= R) { return; }
  var a = vec4f(0.0); var b = vec4f(0.0);
  for (var i = 0u; i < N; i++) {
    let o0 = ((at.k0 * R + r) * N + i) * 2u; let o1 = ((at.k1 * R + r) * N + i) * 2u;
    let p = mix(basis[o0], basis[o1], at.f); let q = mix(basis[o0 + 1u], basis[o1 + 1u], at.f); let l = lamp[i].rgb; let y = dot(l, vec3f(0.2126, 0.7152, 0.0722));
    a += vec4f(p.rgb * l, p.w * y); b += vec4f(q.xy * y, 0.0, 0.0);
  }
  w[2u * r] = a; w[2u * r + 1u] = b;
}
