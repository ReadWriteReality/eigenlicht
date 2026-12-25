// lens_dive.wgsl: the ending. A photograph is enlarged until it is numbers, and the numbers are lamps.
//   photograph -> soft -> steps -> squares -> three numbers in each square -> behind each number a lamp -> three lamps -> one pixel, alone
// Nothing is invented on the way. A square IS one pixel of the picture that lights the hand (432 x 540). Milk glass explains the rest: part of the light reaches us scattered, evenly over the
// square, and part comes straight from the lamps. The nearer we are, the larger the straight part. Whatever the parts, together they are the colour of the square.
import { display, tone, srgb, toP3, develop, enlarge } from "./lens_lib.wgsl";
import { airLight, airUv, AIR } from "./air_lib.wgsl";
struct Dive {
  res: vec2f, src: vec2f, fit: vec2f, jump: vec2f, exposure: f32, fade: f32, grain: f32, haze: f32, p3: f32, raw: f32,
  inv: f32, pull: f32,                    // 1 / zoom; how far the place we dive to still is from the middle of the frame
  grid: vec2f, px: f32, steps: f32,       // squares in the picture; size of one on the screen (pixels); how hard their edges are (1 = none, just soft)
  coarse: f32, straight: f32, rim: f32, glow: f32,     // photograph -> squares; the share of light that comes straight from the lamps; softness of a lamp's rim (in squares); light that stays in the glass
  digits: f32, alone: f32, em: f32, halo: f32,         // numbers; the neighbours go out; size of the type in squares; light in the glass round the last pixel
  milk: vec2f, gather: f32, full: f32,    // the scattered light draws back to its lamp: how far it still reaches across (kept wide, so that it stays white) and up; how much of it has left the even square. full: how round the light of a lamp has become
}
@group(0) @binding(0) var<uniform> dv: Dive;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var lin: sampler;
@group(0) @binding(3) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(4) var plate: texture_2d<f32>;
@group(0) @binding(5) var fluence: texture_2d<f32>;
@group(0) @binding(6) var squares: texture_2d<f32>;
@group(0) @binding(7) var<storage, read> aim: array<vec4f>;
@group(0) @binding(8) var glyphs: texture_2d<f32>;
const FILL = 0.12;                        // share of a square that one lamp covers: 0.2 x 0.6 (its pitch is 1/3: 0.6 x 1.8 of it). So it burns 1 / 0.12 times brighter than the square looks
fn air(uv: vec2f) -> vec3f { if (dv.haze <= 0.0) { return vec3f(0.0); } return max(textureSampleLevel(fluence, lin, airUv(uv, dv.src), 0.0).rgb, vec3f(0.0)) * AIR * dv.haze; }
fn hash(p: vec2i) -> f32 { var h = (u32(p.x) * 0x8da6b343u) ^ (u32(p.y) * 0xd8163841u); h = (h ^ (h >> 15u)) * 0x2c1b3c6du; h = (h ^ (h >> 12u)) * 0x297a2d39u; return f32((h ^ (h >> 15u)) >> 8u) / 16777216.0; }
// when a square goes out. The one in the middle never does; the eight round it one after another, the one on the right last; those further away before them, from the rim inwards
fn lit(i: vec2i) -> f32 {
  if (dv.alone <= 0.0) { return 1.0; } let d = i - vec2i(floor(aim[1].xy)); if (all(d == vec2i(0))) { return 1.0; }
  var t = 0.0; if (max(abs(d.x), abs(d.y)) == 1) { let order = array<f32, 9>(6.0, 2.0, 0.0, 3.0, 9.0, 7.0, 1.0, 5.0, 4.0); t = 0.2 + 0.1 * order[(d.y + 1) * 3 + d.x + 1]; }
  else { let far = length(vec2f(d)) * dv.px / length(dv.res) * 2.0; t = clamp(0.12 * (1.0 - far) + 0.08 * hash(d), 0.0, 0.2); }
  let x = clamp((dv.alone - t) / 0.09, 0.0, 1.0); return (1.0 - x) * (1.0 - x);
}
fn square(i: vec2i) -> vec3f { if (any(i < vec2i(0)) || any(i >= vec2i(dv.grid))) { return vec3f(0.0); } return (max(textureLoad(squares, i, 0).rgb, vec3f(0.0)) + air((vec2f(i) + 0.5) / dv.grid)) * lit(i); }
fn enlarged(uv: vec2f) -> vec3f {         // the photograph, soft at first; then the squares come out of the softness, their edges getting harder
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec3f(0.0); }
  let g = uv * dv.grid; let i = floor(g - 0.5) + 0.5; let f = clamp((g - i - 0.5) * dv.steps + 0.5, vec2f(0.0), vec2f(1.0));
  var c = textureSampleLevel(squares, lin, (i + f) / dv.grid, 0.0).rgb;
  if (dv.coarse < 1.0) { c = mix(enlarge(scene, lin, uv, dv.src).rgb, c, dv.coarse); }
  return max(c, vec3f(0.0)) + airLight(fluence, lin, uv, dv.src) * dv.haze;
}
// how much of the light of a lamp, w to either side of its middle, arrives at x: a slit seen a little out of focus. Its integral is 1 whatever the softness
fn slit(x: vec3f, w: f32, rim: f32) -> vec3f { return (tanh((x + w) / rim) - tanh((x - w) / rim)) * 0.25 / w; }
// a lamp burns brightest in its middle; seen whole it is as bright as ever (the mean of this over the lamp is 1). Across and up separately, their product is the lamp
fn body(x: vec3f, w: f32) -> vec3f { let u = min(x * x / (w * w), vec3f(1.0)); return mix(vec3f(1.0), 1.5 * (vec3f(1.0) - u), dv.full); }
// light in the glass. In a flat world the light at a point is the angle under which it sees each lamp, over a full turn: nothing else. (The film opens with the same law, solved among threads.)
fn wedge(q: vec2f, cx: f32) -> vec2f {                                   // from, to: the angles at which a lamp begins and ends, seen from q, measured from the direction to the middle of the pixel
  let c = vec2f(cx, 0.0) - q; let m = -q; let mid = atan2(m.x * c.y - m.y * c.x, dot(m, c)); var lo = 0.0; var hi = 0.0;
  for (var k = 0; k < 4; k++) { let v = c + vec2f(select(-0.078, 0.078, (k & 1) == 1), select(-0.278, 0.278, k > 1)); let a = atan2(c.x * v.y - c.y * v.x, dot(c, v)); lo = min(lo, a); hi = max(hi, a); }
  return vec2f(mid + lo, mid + hi);
}
fn both(a: vec2f, b: vec2f) -> f32 { return max(min(a.y, b.y) - max(a.x, b.x), 0.0); }
fn trio(q: vec2f) -> vec3f {                                             // red, green, blue of one pixel as they stand in each other's way: from the left only red is seen, from the right only blue
  let left = q.x < 0.0; let side = wedge(q, select(1.0, -1.0, left) / 3.0); let mid = wedge(q, 0.0); let far = wedge(q, select(-1.0, 1.0, left) / 3.0);
  let hid = both(side, mid); let first = abs(q.x) > 0.166667;            // which of the two nearer ones stands in front
  let s = side.y - side.x - select(hid, 0.0, first); let g = mid.y - mid.x - select(0.0, hid, first);
  let f = max(far.y - far.x - both(far, side) - both(far, mid) + both(vec2f(max(far.x, side.x), min(far.y, side.y)), mid), 0.0);
  return select(vec3f(f, g, s), vec3f(s, g, f), left) * 0.159155;
}
fn some(q: vec2f) -> f32 { let w = abs(q.y) * 0.1 + abs(q.x) * 0.3; return atan(w / max(dot(q, q), 0.02)) * 0.31831; }      // the same for one lamp further away, nothing in between
fn number(p: vec2f, v: f32) -> f32 {      // p in ems from the middle of the number, y down. d.ddd, from ten on dd.dd
  let big = v >= 9.9995; let n = u32(clamp(select(v * 1000.0, v * 100.0, big) + 0.5, 0.0, 9999.0)); let dot_ = select(1, 2, big);
  let x = p.x + 1.139; if (x < 0.0 || x > 2.278 || abs(p.y) > 0.42) { return 0.0; }
  var x0 = 0.0; var ch = 10u; var k = 0; let xp = f32(dot_) * 0.5;
  if (x < xp) { k = i32(x * 2.0); x0 = f32(k) * 0.5; } else if (x < xp + 0.278) { k = -1; x0 = xp; } else { k = min(i32((x - 0.278) * 2.0), 3); x0 = f32(k) * 0.5 + 0.278; }
  if (k >= 0) { var m = n; for (var j = k; j < 3; j++) { m /= 10u; } ch = m % 10u; }
  let t = vec2f(x - x0, 0.333 - p.y) * 72.0 + 3.0;                                                                         // texels from the lower left of the glyph's cell
  if (t.x < 0.0 || t.x > 42.0) { return 0.0; } let sd = textureSampleLevel(glyphs, lin, vec2f((f32(ch) * 42.0 + clamp(t.x, 0.5, 41.5)) / 462.0, 1.0 - clamp(t.y, 0.5, 59.5) / 60.0), 0.0).r;
  return clamp(0.5 + (sd - 0.5) * 6.0 / 72.0 * dv.em * dv.px, 0.0, 1.0);
}
@fragment fn fs_main(@builtin(position) at: vec4f, @location(0) uv0: vec2f) -> @location(0) vec4f {
  let u = (uv0 - 0.5) * dv.fit + 0.5; let to = aim[1].xy / dv.grid;                                                         // where we are going: the middle of one pixel
  let uv = to + (u - 0.5) * dv.inv - (to - 0.5) * dv.pull; let gain = lamp[180].rgb; var c = vec3f(0.0); let g = uv * dv.grid; let i = vec2i(floor(g)); let p = g - floor(g);
  if (dv.straight <= 0.0) { c = enlarged(uv); if (dv.alone > 0.0) { c *= lit(i); } }
  else {
    var s = vec3f(0.0); var m = vec3f(0.0); var a = vec3f(0.0); let hub = g - aim[1].xy; let home = vec2i(floor(aim[1].xy));
    var ax: array<vec3f, 3>; var bx: array<vec3f, 3>; for (var x = 0; x < 3; x++) { let px = p.x + 0.5 - f32(x) - vec3f(-1.0, 0.0, 1.0) / 3.0; ax[x] = slit(px, 0.1, dv.rim) * body(px, 0.1); bx[x] = slit(px, 0.1, dv.milk.x); }      // across: for this square and the two beside it
    for (var y = -1; y <= 1; y++) { let py = vec3f(p.y - 0.5 - f32(y)); let v = slit(py, 0.3, dv.rim).x * body(py, 0.3).x; let vm = slit(py, 0.3, dv.milk.y).x;
      for (var x = -1; x <= 1; x++) { let j = i + vec2i(x, y); let e = square(j); if (all(e <= vec3f(0.0))) { continue; }
        s += e * ax[x + 1] * v; m += e * bx[x + 1] * vm;
        if (any(j != home)) { let q = p - vec2f(f32(x), f32(y)) - 0.5; a += e * vec3f(some(q + vec2f(1.0 / 3.0, 0.0)), some(q), some(q - vec2f(1.0 / 3.0, 0.0))) * exp(-1.6 * length(q)); } } }
    let rx = abs(hub.x - vec3f(-1.0, 0.0, 1.0) / 3.0) - 0.1; let out = smoothstep(-0.02, 0.0, max(min(rx.x, min(rx.y, rx.z)), abs(hub.y) - 0.3));      // the law holds between the lamps, not in them
    a = a * dv.glow + square(home) * trio(hub) * exp(-2.6 * length(hub)) * dv.halo * out;
    c = mix(mix(square(i), m, dv.gather), s, dv.straight) + a / FILL * dv.straight;
  }
  var d = display(c, gain, dv.exposure); if (any(abs(u - 0.5) > vec2f(0.5))) { d = vec3f(0.0); }
  if (dv.raw > 0.5) { return vec4f(d * dv.fade, 1.0); }
  var t = tone(d * dv.fade);
  if (dv.digits > 0.0 && dv.px > 60.0) {                                                                                     // three numbers, each standing where its lamp will be
    let w = display(square(i), gain, dv.exposure); let k = min(i32(p.x * 3.0), 2); let a = number(vec2f(p.x - (f32(k) * 2.0 + 1.0) / 6.0, p.y - 0.5) / dv.em, w[k]) * dv.digits;
    let l = dot(t, vec3f(0.2126, 0.7152, 0.0722)); let ink = select(t + vec3f(1.0, 0.86, 0.72) * (0.03 + 1.1 * l) * dv.fade, t * 0.34, l > 0.13); t = mix(t, ink, a);
  }
  let e = srgb(select(t, toP3(t), dv.p3 > 0.5));
  return vec4f(develop(e, textureLoad(plate, (vec2i(at.xy) + vec2i(dv.jump)) & vec2i(127), 0), dv.grain), 1.0);
}
