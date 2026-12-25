// pane_glow.wgsl: the light that cannot get out. What the ground bevels send out at 96 places along each of the four edges.
// A ray caught between the two faces runs along the sheet and crosses the layer of lamps once every 8 mm / slope. Each crossing adds the picture's light at that place.
// So the light at an edge is the picture, added up along lines running inwards: 7 directions, 9 distances growing by 1.8, 3 slopes, each step weakened by the glass and the lamps it crossed.
import { Scene, PI } from "./lib/core.wgsl";
import { SIGMA, FILL, STAMP, layerUv, trapped } from "./pane_lib.wgsl";
const N = 96u;
@group(0) @binding(0) var<uniform> sc: Scene;
@group(0) @binding(1) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(2) var picture: texture_2d<f32>;
@group(1) @binding(0) var mirrored: sampler;                       // an edge met at a slant turns everything back: beyond it lies the same picture, mirrored
@group(1) @binding(1) var<storage, read_write> glow: array<vec4f>;
// light carried by the rays of three slopes that come from direction dir: the picture along that line, w = where the glass ends, spread = how wide a cone one line stands for
struct Got { c: mat3x3f, near: f32 }
fn gather(p: vec2f, dir: vec2f, w: f32, spread: f32) -> Got {
  let meets = SLOPE / 8.0; let px = f32(textureDimensions(picture).x) / (2.0 * sc.pane.x); let faint = dot(lamp[180].rgb, vec3f(0.333)) * 0.02;
  var through = vec3f(1.0); var r = 1.6; var o: Got; o.near = 400.0;
  for (var j = 0; j < 9; j++) {                                    // 1.6 mm .. 176 mm, together the 238 mm of the sheet
    let step = r * 0.6; let on = 1.0 - smoothstep(w - step, w, r); let mm = max(step, r * spread); let left = exp(-meets * (step * on * FILL)); let got = through * (vec3f(1.0) - left) / FILL;
    let light = textureSampleLevel(picture, mirrored, layerUv(p + dir * r, sc.pane), log2(max(mm * px, 1.0))).rgb * exp(-SIGMA * r);
    if (on > 0.0 && max(light.r, light.g) > faint) { o.near = min(o.near, r - 0.7 * mm); }                  // nothing before this distance: the edge may skip these crossings
    o.c[0] += light * got.x; o.c[1] += light * got.y; o.c[2] += light * got.z; through *= left; r *= 1.8;
  }
  return o;
}
const SLOPE = vec3f(0.14, 0.445, 0.87);                           // 8, 24 and 41 degrees: the middles of three equal parts of what is caught
@compute @workgroup_size(16)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x > 4u * N) { return; } var sum = vec3f(0.0); var near = 400.0;
  let flux = sc.keyCol.rgb * PI / max(lamp[181].rgb, vec3f(1e-3)) * sc.key.w;      // the one lit pixel is inside the glass too
  if (id.x == 4u * N) {                                          // the sandblasted stamp on the front face: whatever is caught in the glass and passes under it, from all sides. Half of it gets out
    for (var a = 0; a < 14; a++) {
      let t = (f32(a) + 0.5) / 14.0 * 2.0 * PI; let dir = vec2f(cos(t), sin(t)); let w = min((sc.pane.x - sign(dir.x) * STAMP.x) / max(abs(dir.x), 1e-3), (sc.pane.y - sign(dir.y) * STAMP.y) / max(abs(dir.y), 1e-3));
      sum += gather(STAMP.xy, dir, w, 0.45).c * vec3f(0.138, 0.372, 0.495);
    }
    let l = length(sc.key.xy - STAMP.xy); sum = sum * (0.2845 * 2.0 / 14.0 * 0.5) * sc.picOn + flux / l * exp(-SIGMA * l) * dot(vec3f(0.138, 0.372, 0.495), SLOPE / 8.0) * 0.2845 / PI * 0.5;
    // and the lit hand, 67 mm behind the front face, shines on it through the glass: its light there is the picture's, spread by cos^4 / h^2. Three rings hold 40, 31 and 16 % of it
    var hand = vec3f(0.0); for (var a = 0; a < 10; a++) { let t = f32(a) * 0.2 * PI; let dir = vec2f(cos(t), sin(t)); for (var j = 0; j < 3; j++) { let q = STAMP.xy + dir * select(select(135.0, 80.0, j == 1), 36.0, j == 0);
      if (all(abs(q) < sc.pane.xy)) { hand += textureSampleLevel(picture, mirrored, layerUv(q, sc.pane), 5.5).rgb * select(select(0.155, 0.308, j == 1), 0.403, j == 0); } } }
    glow[id.x] = vec4f(sum * trapped(lamp[181].rgb) + hand * 0.1 * 0.4, 0.0); return;
  }
  let e = id.x / N; let s = (f32(id.x % N) + 0.5) / f32(N) * 2.0 - 1.0; let sgn = select(1.0, -1.0, (e & 1u) == 0u);
  let along = select(vec2f(1.0, 0.0), vec2f(0.0, 1.0), e < 2u); let out = select(vec2f(0.0, sgn), vec2f(sgn, 0.0), e < 2u);      // 0: left, 1: right, 2: bottom, 3: top
  let p = along * s * sc.pane.xy + out * sc.pane.xy; let depth = 2.0 * dot(abs(out), sc.pane.xy); let share = vec3f(0.98, 0.835, 0.57) * (2.0 * 0.2845 * 2.0 / 7.0 / PI);
  for (var a = 0; a < 7; a++) { let sn = (f32(a) + 0.5) / 7.0 * 2.0 - 1.0; let cs = sqrt(1.0 - sn * sn); let g = gather(p, -out * cs + along * sn, depth / cs, 0.2857); sum += g.c * share; near = min(near, g.near); }
  let q = sc.key.xy - p; let l = max(length(q), 2.0); let cosine = max(dot(-out, q) / l, 0.0);
  sum = sum * sc.picOn + flux * cosine / l * dot(share * 3.5, SLOPE / 8.0) * exp(-SIGMA * l);
  glow[id.x] = vec4f(sum * trapped(lamp[181].rgb) * 0.35, max(near, 0.0));       // a ground bevel at 45 degrees catches 0.7 of what the edge does and sends half of it out, half back in. Cycles agrees within 15 % (trace/pane.md)
}
