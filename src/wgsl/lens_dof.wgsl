// lens_dof.wgsl: a thin lens at half resolution. Everything is measured as c = the radius (half-size pixels) of the disc a point becomes, with its sign: < 0 nearer than the focus, > 0 behind it.
// c grows with distance, so it also says who is in front. Black air has no distance: it counts as empty, lets every soft edge fade into it, and never darkens anything sharp.
//   shrink -> tile -> reach -> gather (32 looks) -> fill (3 x 3: closes the gaps between the 32)
struct Dof { focus: f32, open: f32, most: f32, same: f32, near: f32, pad: vec3f }                 // focus <= 0: ask aim. open: c at infinity. most: largest c. same: how far apart in c two things may be and still count as one surface. near: about how far away the hand is
@group(0) @binding(0) var<uniform> q: Dof;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var aux: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> aim: array<vec4f>;
@group(0) @binding(4) var small: texture_2d<f32>;                          // rgb light, a = c
@group(0) @binding(5) var tiles: texture_2d<f32>;
@group(0) @binding(6) var raw: texture_2d<f32>;
const NONE = 1000.0; const TILE = 8; const PI = 3.14159265;
fn coc(z: f32) -> f32 { let f = select(q.focus, aim[0].x, q.focus <= 0.0); return clamp(q.open * (1.0 - f / max(z, 1.0)), -q.most, q.most); }
@fragment fn shrink(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = vec2i(at.xy) * 2; let e = vec2i(textureDimensions(scene)) - 1; var c = vec3f(0.0); var k = 0.0; var x = vec2f(0.0);
  for (var i = 0; i < 4; i++) { let o = min(p + vec2i(i & 1, i >> 1), e); let s = textureLoad(scene, o, 0); c += s.rgb; k += s.a; if (s.a > x.y) { x = vec2f(textureLoad(aux, o, 0).x, s.a); } }
  let bright = max(c.r, max(c.g, c.b)) > 0.05 + 8.0 * k; if (k <= 0.6) { return vec4f(c * 0.25, select(NONE, 0.0, bright)); }      // light without matter (glow) stays where it is
  // look round for solid things: how near the nearest, how far the farthest
  var lo = 1e9; var hi = 0.0;
  for (var i = 0; i < 8; i++) { let t = 0.7854 * f32(i) + 0.4; let o = clamp(p + vec2i(round(vec2f(cos(t), sin(t)) * select(8.0, 3.0, (i & 1) == 1))), vec2i(0), e); let a = textureLoad(scene, o, 0).a; if (a > 0.98) { let d = textureLoad(aux, o, 0).x / a; lo = min(lo, d); hi = max(hi, d); } }
  var z = x.x / x.y;
  if (x.y < 0.97) {                                                          // sheer cloth. Its distance is premixed by coverage (the contract) or not (a MAX blend): take whichever agrees with what stands beside it
    let r = select(q.near, clamp(z, lo, hi), hi > 0.0); let r2 = select(q.near, clamp(x.x, lo, hi), hi > 0.0); if (abs(x.x - r2) < abs(z - r)) { z = x.x; } }
  if (hi <= 0.0) { return vec4f(c * 0.25, coc(z)); } lo = min(lo, z); hi = max(hi, z);
  // a thread before a far thing gives a distance somewhere between the two, and somewhere between lies the focus. So mix how soft front and back are, not where they are
  let f = coc(lo); let b = coc(hi); if (b - f < 3.0 * q.same) { return vec4f(c * 0.25, coc(z)); }
  let t = (z - lo) / (hi - lo); return vec4f(c * 0.25, mix(abs(f), abs(b), t * t) * select(1.0, -1.0, t < 0.8 && f < 0.0));   // cloth that covers a fifth of a pixel already belongs to the front
}
@fragment fn tile(@builtin(position) at: vec4f) -> @location(0) vec4f {                                // the largest disc in each tile
  let p = vec2i(at.xy) * TILE; let e = vec2i(textureDimensions(small)) - 1; var m = 0.0;
  for (var y = 0; y < TILE; y++) { for (var x = 0; x < TILE; x++) { let c = textureLoad(small, min(p + vec2i(x, y), e), 0).a; m = max(m, select(abs(c), 0.0, c > 900.0)); } }
  return vec4f(m, 0.0, 0.0, 1.0);
}
@fragment fn reach(@builtin(position) at: vec4f) -> @location(0) vec4f {                               // the largest disc that can touch this tile from round about
  let p = vec2i(at.xy); let e = vec2i(textureDimensions(tiles)) - 1; var m = 0.0;
  for (var y = -3; y <= 3; y++) { for (var x = -3; x <= 3; x++) { let o = p + vec2i(x, y); if (any(o < vec2i(0)) || any(o > e)) { continue; }
    let c = textureLoad(tiles, o, 0).x; let gap = length(max(vec2f(abs(vec2i(x, y))) - 1.0, vec2f(0.0))) * f32(TILE); if (c > gap) { m = max(m, c); } } }
  return vec4f(m, 0.0, 0.0, 1.0);
}
const TURN = mat2x2f(-0.7373688, 0.6754903, -0.6754903, -0.7373688);        // the golden angle
fn soft(r: f32) -> f32 { return smoothstep(0.3, 1.0, r); }                  // how much of the sharp picture a disc of this size replaces
fn start(p: vec2f) -> vec2f { let a = 6.2831853 * fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); return vec2f(cos(a), sin(a)); }      // every pixel looks along other spokes; any 3 x 3 of them together look everywhere
// rgb = blurred light, a = how much of the sharp picture it hides
@fragment fn gather(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = vec2i(at.xy); let e = vec2i(textureDimensions(small)) - 1; let me = textureLoad(small, p, 0); let empty = me.a > 900.0; let r = abs(me.a); let wide = textureLoad(tiles, p / TILE, 0).x;
  if (wide < 0.3) { return vec4f(0.0); }
  var own = me.rgb; var d = start(at.xy);
  if (!empty && r > 0.3) {                                                   // my own surface, seen through my own disc. What is behind me counts, black counts, what is nearer and sharp does not
    var s = vec4f(me.rgb, 1.0) * 0.6;
    for (var k = 0; k < 16; k++) { d = TURN * d; let j = textureLoad(small, clamp(p + vec2i(round(d * r * sqrt((f32(k) + 0.5) / 16.0))), vec2i(0), e), 0);
      s += vec4f(j.rgb, 1.0) * select(smoothstep(-2.0 * q.same, -q.same, j.a - me.a), 1.0, j.a > 900.0); }
    own = s.rgb / s.a;
  }
  var n = vec4f(0.0); var ks = 0.0;                                          // everything nearer than me whose disc reaches me
  for (var k = 0; k < 16; k++) { d = TURN * d; let u = (f32(k) + 0.5) / 16.0; let l = wide * pow(u, 0.7); let j = textureLoad(small, clamp(p + vec2i(round(d * l)), vec2i(0), e), 0);
    if (j.a > 900.0) { continue; } let rj = max(abs(j.a), 0.5); let front = select(smoothstep(-q.same, -2.0 * q.same, j.a - me.a), 1.0, empty);
    let share = 1.4 * pow(u, 0.4) * wide * wide / (16.0 * rj * rj);          // light of the patch this look stands for, spread over its disc: (area of the patch) / (area of the disc)
    let w = share * front * clamp(rj - l + 0.5, 0.0, 1.0); n += vec4f(j.rgb, 1.0) * w; ks += w * soft(abs(j.a)); }
  let hide = ks / max(n.a, 1e-4); n /= max(n.a, 1.0);
  if (empty) { return vec4f(n.rgb, hide * smoothstep(0.0, 0.04, n.a)); }     // black air remembers how soft the edge is that fades into it
  let k = soft(r); return vec4f(n.rgb + (1.0 - n.a) * k * own, n.a + (1.0 - n.a) * k);
}
@fragment fn fill(@builtin(position) at: vec4f) -> @location(0) vec4f {       // the 3 x 3 pixels whose looks together make an even star of 288
  let p = vec2i(at.xy); let e = vec2i(textureDimensions(small)) - 1; let c = textureLoad(small, p, 0).a; let wide = textureLoad(tiles, p / TILE, 0).x; let empty = c > 900.0;
  if (wide < 0.3) { return vec4f(0.0); }
  var s = vec4f(0.0); var w = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let o = clamp(p + vec2i(x, y), vec2i(0), e); let j = textureLoad(small, o, 0).a; let far = j > 900.0;
    let v = select(select(1.0 - smoothstep(q.same, 2.0 * q.same, abs(j - c)), smoothstep(1.0, 2.0, min(abs(j), abs(c))), far != empty), 1.0, far && empty);      // an edge is smoothed only if the thing is itself that soft
    s += textureLoad(raw, o, 0) * v; w += v; } }
  return s / w;
}
