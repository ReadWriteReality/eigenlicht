// reduce.wgsl: the picture becomes the lamp. Each of 12 x 15 tents averages the part of the picture it covers; the exposure is a p-norm per colour.
// lamp[0..179] radiance of the tents (what the hand is lit by). lamp[180] exposure gain. lamp[181] picture -> pane radiance. lamp[182] change per pass (rgb), distance to the kept picture.
// lamp[200..379] the kept picture's lamp, to compare with. lamp[380..559] the lamp a pass is heading for: a pass takes ONE look (grab), then the light glides there. So a pass is a pass, however long it takes to show.
const GX = 12; const GY = 15; const N = 180;
struct Loop { rate: f32, closed: f32, seed: f32, keep: f32, grab: f32, p0: f32, p1: f32, p2: f32, white: vec4f, key: vec4f, keyHat: vec4f, pane: vec4f }
@group(0) @binding(0) var picture: texture_2d<f32>;     // a small copy of what the eye sees (mip of it), linear light
@group(0) @binding(1) var seedTex: texture_2d<f32>;     // anything drawn on the glass: strokes, an equation
@group(0) @binding(2) var<uniform> lp: Loop;
@group(0) @binding(3) var<storage, read_write> lamp: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> tmp: array<vec4f>;
fn hat(p: vec2f, n: vec2f, last: vec2f) -> f32 {         // tents, flat beyond the outermost nodes
  var w = vec2f(1.0) - abs(p - n);
  if ((p.x < n.x && n.x == 0.0) || (p.x > n.x && n.x == last.x)) { w.x = 1.0; } if ((p.y < n.y && n.y == 0.0) || (p.y > n.y && n.y == last.y)) { w.y = 1.0; }
  w = max(w, vec2f(0.0)); return w.x * w.y;
}
@compute @workgroup_size(4)
fn blocks(@builtin(global_invocation_id) id: vec3u) {
  let b = i32(id.x); if (b >= N) { return; }
  let node = vec2f(f32(b % GX), f32(b / GX)); let last = vec2f(f32(GX - 1), f32(GY - 1));
  let sz = vec2f(textureDimensions(picture)); let c = sz / vec2f(f32(GX), f32(GY));
  let lo = max(vec2i(floor((node - 0.5) * c)), vec2i(0)); let hi = min(vec2i(ceil((node + 1.5) * c)), vec2i(sz));
  let most = max(lamp[180].rgb * 16.0, vec3f(0.05));      // the picture is the lamp: one broken pixel, a thousand times too bright, must not seize the exposure
  var s = vec4f(0.0); var pn = vec3f(0.0); var seed = vec3f(0.0); let ss = vec2f(textureDimensions(seedTex));
  for (var y = lo.y; y < hi.y; y++) { for (var x = lo.x; x < hi.x; x++) {
    let q = (vec2f(f32(x), f32(y)) + 0.5); let g = q / c - 0.5; let w = hat(g, node, last); let v = clamp(textureLoad(picture, vec2i(x, y), 0).rgb, vec3f(0.0), most);
    s += vec4f(v * w, w); seed += w * textureLoad(seedTex, vec2i(q / sz * ss), 0).rgb;
    if (all(floor(q / c) == node)) { let v2 = v * v; let v4 = v2 * v2; pn += v4 * v4; }
  } }
  tmp[b] = vec4f(s.rgb / s.w, 0.0); tmp[b + N] = vec4f(pn, c.x * c.y); tmp[b + 2 * N] = vec4f(seed / s.w, 0.0);
}
@compute @workgroup_size(1)
fn close() {
  var pn = vec4f(0.0); for (var b = 0; b < N; b++) { pn += tmp[b + N]; }
  let gain = max(pow(pn.rgb / pn.w * 60.0, vec3f(0.125)), vec3f(1e-9));       // 8-norm, scaled so that about the brightest sixtieth of the frame sits at 1
  let mul = lp.white.rgb * lp.white.w / gain;
  var ch = vec3f(0.0); var tot = vec3f(1e-9); var dr = 0.0; var rt = 1e-9;
  for (var b = 0; b < N; b++) {
    let node = vec2f(f32(b % GX), f32(b / GX)); let last = vec2f(f32(GX - 1), f32(GY - 1));
    let kp = (lp.key.xy / lp.pane.xy * vec2f(0.5, -0.5) + 0.5) * vec2f(f32(GX), f32(GY)) - 0.5;
    let want = tmp[b].rgb * mul * lp.closed + tmp[b + 2 * N].rgb * lp.seed + lp.keyHat.rgb * hat(kp, node, last);
    if (lp.grab > 0.5) { lamp[380 + b] = vec4f(want, 0.0); }
    let old = lamp[b].rgb; let now = mix(old, lamp[380 + b].rgb, lp.rate);
    ch += abs(want - old); tot += abs(old); lamp[b] = vec4f(now, 0.0);
    if (lp.keep > 0.5) { lamp[200 + b] = vec4f(now, 0.0); }
    let r = lamp[200 + b].rgb; dr += dot(abs(now - r), vec3f(1.0)); rt += dot(r, vec3f(1.0));
  }
  lamp[180] = vec4f(gain, 0.0); lamp[181] = vec4f(mul, 0.0); lamp[182] = vec4f(ch / tot, dr / rt);
}
