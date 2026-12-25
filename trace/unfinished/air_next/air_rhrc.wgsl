// air_rhrc.wgsl: every point of a square lights every other point, through whatever stands between them. No noise, no samples: N^2 x N^2 pairs in 4 log2 N steps.
// Reciprocal Holographic Radiance Cascades. The method is Orion Reed's (orionreed.github.io/radiance/reciprocal-hrc), built on Holographic Radiance Cascades
// (Freeman, Sannikov, Margel, arXiv:2505.02041). This is a port of rhrc-ts (MIT, (c) 2026 rhrc-ts contributors): same discretisation, same packing, checked against it.
//
//   Take every straight line through the square, and on it every pair of points:   E = sum  glow(s) * getsThrough(s, t) * glow(t).
//   The light arriving at a pixel is dE / d(its own glow). So: add E up along ever longer rays (up), then run the same sum backwards (down). Light from p to q = light from q to p, exactly.
//
//   halves   what half a pixel does to a ray: how much light it adds, how much it lets through
//   up       rays 2, 4, 8 .. N/2 columns long, each joined from two half as long
//   down     what arrives at the two ends of each ray, from its parent and its sibling
//   gather   what arrives at each pixel; its mean over all directions is the picture, its first moment says where the light is going
//   All of it once with rays running mostly along x (orient 0), once mostly along y (orient 1).
override N: i32 = 512;
override TENT: i32 = 0;           // 0: an even rise takes the straight path (rhrc-ts default). 1: three paths, as rhrc-ts 'tent': no spokes at 1/2, 1/4, 1/8 round a small lamp. 2: rise 0 bends as well: no spokes along the axes either
override SPLIT: bool = false;     // both orientations in one dispatch (workgroup z), each in its own half of every buffer: fewer dispatches, twice the memory
const HC = array<f32, 2>(0.480216935, 0.6791293);      // half the chord of a one-column ray of slope 0, of slope 1
const BIG: f32 = 65504.0;
struct Job { level: i32, count: i32, orient: i32, top: i32, sky: vec4f }      // sky: light coming in from outside the square, the same from everywhere (0 in the piece, 1 in the furnace test)
// way: how strongly the lamps shine towards right, right-down, down, .. (eight directions, y down; in between: straight lines). All 1 = the same all round. ball: xy centre in texels, z = 1 / radius^2: the result fades as exp(-r^2 z). w: factor on the result
struct Way { e: array<vec4f, 2>, ball: vec4f }
@group(0) @binding(0) var<uniform> job: Job;
@group(0) @binding(14) var<uniform> way: Way;
@group(0) @binding(1) var scene: texture_2d<f32>;                        // rgb = radiance S, a = opacity per texel length (>= 1: opaque)
@group(0) @binding(2) var<storage, read> cones: array<f32>;              // how much of all directions a ray of (level, rise) stands for
@group(0) @binding(3) var<storage, read_write> halvesOut: array<vec2u>;
@group(0) @binding(4) var<storage, read> halves: array<vec2u>;           // rgb, optical depth
@group(0) @binding(5) var<storage, read> keepIn: array<vec2u>;           // what the way down needs of a ray: first halves (F, T), second halves (B, T)
@group(0) @binding(6) var<storage, read> spareIn: array<vec2u>;          // the other end, needed only by the next step up
@group(0) @binding(7) var<storage, read_write> keepOut: array<vec2u>;
@group(0) @binding(8) var<storage, read_write> spareOut: array<vec2u>;
@group(0) @binding(9) var<storage, read> adjIn: array<u32>;              // 3 words per ray: g.rgb h.rgb, times (2 level + 1) to stay clear of the smallest f16
@group(0) @binding(10) var<storage, read_write> adjOut: array<u32>;
@group(0) @binding(11) var<storage, read_write> acc: array<vec4u>;       // orientation 0's share of each pixel, waiting for orientation 1
@group(0) @binding(12) var outTex: texture_storage_2d<rgba16float, write>;
@group(0) @binding(13) var fluxTex: texture_storage_2d<rgba16float, write>;

// of a one-column ray: the way its light goes forward, and back (x), (y)
fn ways(rise: i32) -> vec2f { let i = select(2 - rise, (rise + 8) & 7, orient == 0); let j = (i + 4) & 7; return vec2f(way.e[i >> 2][i & 3], way.e[j >> 2][j & 3]); }
struct Ray { F: vec3f, B: vec3f, T: f32 }       // light leaving the far end, light leaving the near end, share that gets through
struct Adj { g: vec3f, h: vec3f }               // light arriving at the far end (going back), at the near end (going forward)
struct Half { rad: vec3f, T: f32 }
struct At { block: i32, rise: i32, row: i32 }
var<private> orient: i32;

fn side(len: u32) -> i32 { return select(0, orient * i32(len / 2u), SPLIT); }
fn pk(v: vec2f) -> u32 { return pack2x16float(clamp(v, vec2f(-BIG), vec2f(BIG))); }
fn pack4(v: vec3f, w: f32) -> vec2u { return vec2u(pk(v.xy), pk(vec2f(v.z, w))); }
fn unpack4(w: vec2u) -> vec4f { return vec4f(unpack2x16float(w.x), unpack2x16float(w.y)); }
// a / m and a % m by a float reciprocal and one correction, exact below 2^24: whole-number division is slow
fn divmod(a: i32, m: i32) -> vec2i { var q = i32(f32(a) / f32(m)); var r = a - q * m; if (r < 0) { q -= 1; r += m; } if (r >= m) { q += 1; r -= m; } return vec2i(q, r); }
// a level keeps, per block and rise, the N + level start rows whose rays touch the square; rows are stored modulo that number
fn rayAt(L: i32, i: i32) -> At {
  let a = divmod(i, N + L); let b = divmod(a.x, 2 * L + 1); let rise = b.y - L;
  return At(b.x, rise, select(a.y, a.y - N - L, rise >= 0 && a.y >= N));
}
fn index(L: i32, block: i32, rise: i32, row: i32) -> i32 { return (block * (2 * L + 1) + rise + L) * (N + L) + select(row, row + N + L, row < 0); }
fn touches(rise: i32, row: i32) -> bool { return min(row, row + rise) <= N - 1 && max(row, row + rise) >= 0; }      // if not, the ray runs through empty space
fn pixelOf(c: i32, r: i32) -> vec2i { return select(vec2i(r, c), vec2i(c, r), orient == 0); }
fn cone(L: i32, rise: i32) -> f32 { return cones[2 * L - 2 + i32(countTrailingZeros(u32(L))) + rise + L]; }
// weight of the path that builds a ray of L columns and this rise from halves whose rises differ by bend
fn weight(L: i32, rise: i32, bend: i32) -> f32 {
  let r = abs(rise); if (r > L) { return 0.0; } if ((bend & 1) != 0) { return 0.5; }
  let t = TENT > 0 && r >= select(2, 0, TENT == 2) && r <= L - 2; if (bend == 0) { return select(1.0, 0.75, t); } return select(0.0, 0.125, t);
}
fn join(x: Ray, y: Ray) -> Ray { return Ray(y.F + y.T * x.F, x.B + x.T * y.B, x.T * y.T); }
fn extinction(a: f32) -> f32 { if (a < 0.01) { return a * (1.0 + a * (0.5 + a * (1.0 / 3.0 + a * 0.25))); } return -log(1.0 - a); }
fn phi1(x: f32) -> f32 { if (x < 0.01) { return 1.0 - x * (0.5 - x * (1.0 / 6.0 - x / 24.0)); } return (1.0 - exp(-x)) / x; }
fn psi(x: f32) -> f32 { if (x < 0.01) { return x * (0.5 - x * (1.0 / 6.0 - x / 24.0)); } return 1.0 - phi1(x); }
fn lum3(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }

fn halfAt(c: i32, k: i32, r: i32) -> Half {
  if (r < 0 || r >= N) { return Half(vec3f(0.0), 1.0); }
  let v = unpack4(halves[side(arrayLength(&halves)) + (k * N + c) * N + r]); return Half(v.xyz, exp(-v.w));
}
fn leafRay(c: i32, rise: i32, row: i32) -> Ray { let k = abs(rise); let p = halfAt(c, k, row); let q = halfAt(c, k, row + rise); let e = ways(rise); return join(Ray(p.rad * e.x, p.rad * e.y, p.T), Ray(q.rad * e.x, q.rad * e.y, q.T)); }

@compute @workgroup_size(256)
fn halve(@builtin(global_invocation_id) id: vec3u) {
  orient = job.orient + i32(id.z); let i = i32(id.x); if (i >= job.count) { return; }
  let r = i % N; let c = (i / N) % N; let k = i / (N * N); let o = side(arrayLength(&halvesOut)) + i; let m = max(textureLoad(scene, pixelOf(c, r), 0), vec4f(0.0));
  if (m.a >= 1.0) { halvesOut[o] = pack4(m.rgb, BIG); return; }
  let x = extinction(m.a) * HC[k]; halvesOut[o] = pack4(m.rgb * (x * phi1(x)), x);
}

fn child(L: i32, block: i32, rise: i32, row: i32) -> Ray {
  if (!touches(rise, row)) { return Ray(vec3f(0.0), vec3f(0.0), 1.0); }
  if (L == 1) { return leafRay(block, rise, row); }
  let i = index(L, block, rise, row); let k = unpack4(keepIn[side(arrayLength(&keepIn)) + i]); let s = unpack4(spareIn[side(arrayLength(&spareIn)) + i]).xyz;
  if ((block & 1) == 0) { return Ray(k.xyz, s, k.w); } return Ray(s, k.xyz, k.w);
}
@compute @workgroup_size(256)
fn up(@builtin(global_invocation_id) id: vec3u) {
  orient = job.orient + i32(id.z); let i = i32(id.x); if (i >= job.count) { return; }
  let L = job.level; let at = rayAt(L, i); if (!touches(at.rise, at.row)) { return; }       // never read
  let odd = (at.rise & 1) != 0; let reach = select(select(0, 2, TENT > 0), 1, odd);               // an odd rise cannot be split evenly: the mean of both ways
  var F = vec3f(0.0); var B = vec3f(0.0); var T = 0.0;
  for (var b = -reach; b <= reach; b += 2) {
    let w = weight(L, at.rise, b); if (w == 0.0) { continue; }
    let a = (at.rise - b) / 2; let r = join(child(L / 2, 2 * at.block, a, at.row), child(L / 2, 2 * at.block + 1, at.rise - a, at.row + a)); F += w * r.F; B += w * r.B; T += w * r.T;
  }
  let first = (at.block & 1) == 0; keepOut[side(arrayLength(&keepOut)) + i] = pack4(select(B, F, first), T);
  if (job.top == 0) { spareOut[side(arrayLength(&spareOut)) + i] = pack4(select(F, B, first), 0.0); }
}

fn loadAdj(L: i32, i: i32) -> Adj {
  let o = side(arrayLength(&adjIn)) + 3 * i; let a = unpack2x16float(adjIn[o]); let b = unpack2x16float(adjIn[o + 1]); let c = unpack2x16float(adjIn[o + 2]); let s = 1.0 / f32(2 * L + 1);
  return Adj(vec3f(a, b.x) * s, vec3f(b.y, c) * s);
}
fn parent(L: i32, block: i32, rise: i32, row: i32) -> Adj {      // a ray that misses the square (a bent one can have such a parent) receives only the sky
  if (job.top == 1 || (TENT == 2 && !touches(rise, row))) { let s = cone(L, rise) * job.sky.rgb; return Adj(s, s); } return loadAdj(L, index(L, block, rise, row));
}
fn sibling(L: i32, block: i32, rise: i32, row: i32) -> vec4f { if (!touches(rise, row)) { return vec4f(0.0, 0.0, 0.0, 1.0); } return unpack4(keepIn[side(arrayLength(&keepIn)) + index(L, block, rise, row)]); }
@compute @workgroup_size(256)
fn down(@builtin(global_invocation_id) id: vec3u) {
  orient = job.orient + i32(id.z); let i = i32(id.x); if (i >= job.count) { return; }
  let L = job.level; let P = 2 * L; let at = rayAt(L, i); let a = at.rise; if (!touches(a, at.row)) { return; }
  let reach = select(1, 2, TENT > 0); var g = vec3f(0.0); var h = vec3f(0.0);
  if ((at.block & 1) == 0) {                       // a first half: the second begins where this one ends
    for (var b = -reach; b <= reach; b++) { let R = 2 * a + b; let w = weight(P, R, b); if (w == 0.0) { continue; }
      let y = sibling(L, at.block + 1, R - a, at.row + a); let m = parent(P, at.block / 2, R, at.row); g += w * (cone(P, R) * y.xyz + y.w * m.g); h += w * m.h; }
  } else {                                         // a second half: the parent begins where the first half does
    for (var b = -reach; b <= reach; b++) { let R = 2 * a + b; let w = weight(P, R, b); if (w == 0.0) { continue; }
      let s = at.row - (R - a); let x = sibling(L, at.block - 1, R - a, s); let m = parent(P, at.block / 2, R, s); g += w * m.g; h += w * (cone(P, R) * x.xyz + x.w * m.h); }
  }
  let o = side(arrayLength(&adjOut)) + 3 * i; let k = f32(2 * L + 1); g *= k; h *= k; adjOut[o] = pk(g.xy); adjOut[o + 1] = pk(vec2f(g.z, h.x)); adjOut[o + 2] = pk(h.yz);
}

// the last step down, done here instead of being stored: it would be the largest buffer of all
fn leafAdjoint(c: i32, a: i32, row: i32) -> Adj {
  var g = vec3f(0.0); var h = vec3f(0.0); let block = c / 2;
  let reach = select(1, 2, TENT == 2);
  for (var b = -reach; b <= reach; b++) { let R = 2 * a + b; let w = weight(2, R, b); if (w == 0.0) { continue; }
    if ((c & 1) == 0) { let y = leafRay(c + 1, R - a, row + a); let m = parent(2, block, R, row); g += w * (cone(2, R) * y.B + y.T * m.g); h += w * m.h; }
    else { let s = row - (R - a); let x = leafRay(c - 1, R - a, s); let m = parent(2, block, R, s); g += w * m.g; h += w * (cone(2, R) * x.F + x.T * m.h); } }
  return Adj(g, h);
}
// what the two pixels of a one-column ray receive. w: luminance going forward minus luminance going back
struct Leaf { first: vec4f, second: vec4f }
fn leaf(c: i32, a: i32, row: i32) -> Leaf {
  let m = leafAdjoint(c, a, row); let k = abs(a); let cn = cone(1, a); let p = halfAt(c, k, row); let q = halfAt(c, k, row + a); let e = ways(a);
  let back = cn * e.y * q.rad + q.T * m.g; let fwd = cn * e.x * p.rad + p.T * m.h; return Leaf(vec4f(back + m.h, lum3(m.h - back)), vec4f(m.g + fwd, lum3(fwd - m.g)));
}
const TR: i32 = 64; const TC: i32 = 4;                       // a tile: 64 rows, 4 columns. Each thread builds the three leaves that start at its pixel, and hands on what they bring to the pixel where they end
var<workgroup> fromBelow: array<vec4f, 256>;
var<workgroup> fromAbove: array<vec4f, 256>;
@compute @workgroup_size(64, 4)
fn gather(@builtin(workgroup_id) wid: vec3u, @builtin(local_invocation_id) lid: vec3u) {
  orient = job.orient; let lr = i32(lid.x); let lc = i32(lid.y); let r = i32(wid.x) * TR + lr; let c = i32(wid.y) * TC + lc; let t = lc * TR + lr;
  let rising = leaf(c, 1, r); let level = leaf(c, 0, r); let falling = leaf(c, -1, r);
  if (lr + 1 < TR) { fromBelow[t + 1] = rising.second; } if (lr > 0) { fromAbove[t - 1] = falling.second; }
  if (lr == 0) { fromBelow[t] = leaf(c, 1, r - 1).second; } if (lr == TR - 1) { fromAbove[t] = leaf(c, -1, r + 1).second; }
  workgroupBarrier();
  let p = pixelOf(c, r); let o = p.y * N + p.x; let m = max(textureLoad(scene, p, 0), vec4f(0.0)); let up_ = fromBelow[t]; let dn = fromAbove[t];
  var phi = vec3f(0.0); var fl = vec2f(0.0);                  // fluence; first moment (along columns, along rows)
  if (m.a >= 1.0) { phi = 3.14159265 * m.rgb; }               // an opaque pixel shows itself
  else {
    let s = extinction(m.a); let x0 = s * HC[0]; let x1 = s * HC[1]; let D0 = HC[0] * phi1(x0); let D1 = HC[1] * phi1(x1);
    let own = 2.0 * (cone(1, 0) * HC[0] * psi(x0) * dot(ways(0), vec2f(1.0)) + cone(1, 1) * HC[1] * psi(x1) * dot(ways(1) + ways(-1), vec2f(1.0)));
    let l = level.first + level.second; let u = rising.first + up_; let d = falling.first + dn;
    phi = l.rgb * D0 + (u.rgb + d.rgb) * D1 + own * m.rgb;
    let e0 = 0.5 * D0 / HC[0]; let e1 = 0.5 * D1 / HC[1]; fl = vec2f(l.w * e0 + (u.w + d.w) * e1, (u.w - d.w) * e1);
  }
  let f = select(fl.yx, fl, job.orient == 0);                 // now x right, y down, like the rows of the picture
  if (job.orient == 0) { acc[o] = vec4u(bitcast<vec3u>(phi), pack2x16float(clamp(f, vec2f(-BIG), vec2f(BIG)))); return; }
  let d = vec2f(p) + 0.5 - way.ball.xy; let k = exp(-dot(d, d) * way.ball.z) * way.ball.w / 6.28318531; let q = acc[o]; let out = (bitcast<vec3f>(q.xyz) + phi) * k; let fx = (unpack2x16float(q.w) + f) * k;
  textureStore(outTex, p, vec4f(min(out, vec3f(BIG)), m.a)); textureStore(fluxTex, p, vec4f(clamp(fx, vec2f(-BIG), vec2f(BIG)), min(lum3(out), BIG), m.a));
}
