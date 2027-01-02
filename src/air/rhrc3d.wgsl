// rhrc3d.wgsl: every voxel of a cube lights every other voxel, through whatever stands between them. The flat solver of air_rhrc.wgsl, run on slices of the room.
//
//   Stand a pile of flat, upright slices side by side: together they fill the room, and each is a flat world the 2D solver can light. Turn the pile a little and do it again.
//   Half a turn later every straight line has been inside a slice. Two things make the sum right:
//   - A slice is not cut out of the room, it is a relabelling of it (tables3d.js): column x', height y of slice q is voxel (x', y, q + shift[x']). All N slices of one direction use each voxel once.
//     A slice runs out of the room at one side and comes back in at the other. Between those two columns stands a shut door.
//   - Rays are weighed with the cosine of their climb. The flat solver's own weights would count steep light too often. (In the cones, tables3d.js.)
//
//   halve    what half a cell does to a ray, and the door behind the cell      down     what arrives at the two ends of each ray
//   up       rays 2, 4, 8 .. N/2 columns long, joined from two half as long    gather   what arrives at each voxel, added up over directions
//   resolve  the sum as two 3D textures
//   halve .. gather: per direction, once with rays running mostly along the ground (orient 0), once mostly along the height (orient 1). workgroup z = slice.
// The method is Orion Reed's Reciprocal HRC, on Holographic Radiance Cascades (Freeman, Sannikov, Margel, arXiv:2505.02041), after rhrc-ts (MIT, (c) 2026 rhrc-ts contributors).
override N: i32 = 64;                   // a power of two
override TR: u32 = 64;                  // gather works on tiles of TR rows x TC columns; TR x TC = 256, TR <= N
override TC: u32 = 4;
const BIG: f32 = 65504.0;
const OPEN = vec4f(0.0, 0.0, 0.0, 1.0);
struct Step { level: i32, count: i32, orient: i32, top: i32 }
struct Turn { axis: i32, first: i32, table: i32, id: i32, half: vec4f, slope: f32 }     // one direction (and which of its slices are in this batch). half: half chords, orient 0 slope 0, 1, orient 1 slope 0, 1
struct Mix { sky: vec4f, share: f32, firstTurn: i32 }                                    // sky: light from outside the room, the same from everywhere. share: how much of the new light replaces the old
@group(0) @binding(0) var<uniform> job: Step;
@group(0) @binding(1) var<uniform> turn: Turn;
@group(0) @binding(2) var<uniform> blend: Mix;
@group(1) @binding(0) var scene: texture_3d<f32>;                        // rgb = radiance S (any sign), a = opacity per voxel length (>= 1: solid)
@group(1) @binding(1) var<storage, read> tables: array<f32>;             // per direction: cones for orient 0, cones for orient 1, shifts
@group(1) @binding(2) var<storage, read_write> cellsOut: array<vec4u>;
@group(1) @binding(3) var<storage, read> cells: array<vec4u>;            // rgb a ray gains in half a cell, optical depth | the door between this place on the ground and the next: what it shows, what it lets through
@group(1) @binding(4) var<storage, read> keepIn: array<vec2u>;           // what the way down needs of a ray: first halves (F, T), second halves (B, T)
@group(1) @binding(5) var<storage, read> spareIn: array<vec2u>;          // the other end, needed only by the next step up
@group(1) @binding(6) var<storage, read_write> keepOut: array<vec2u>;
@group(1) @binding(7) var<storage, read_write> spareOut: array<vec2u>;
@group(1) @binding(8) var<storage, read> adjIn: array<u32>;              // 3 words per ray: g.rgb h.rgb, times (2 level + 1) to stay clear of the smallest f16
@group(1) @binding(9) var<storage, read_write> adjOut: array<u32>;
@group(1) @binding(10) var<storage, read_write> light: array<f32>;       // 6 per voxel: mean radiance rgb, first moment xyz
@group(1) @binding(11) var lightTex: texture_storage_3d<rgba16float, write>;
@group(1) @binding(12) var flowTex: texture_storage_3d<rgba16float, write>;

struct Ray { F: vec3f, B: vec3f, T: f32 }       // light leaving the far end, light leaving the near end, share that gets through
struct Adj { g: vec3f, h: vec3f }               // light arriving at the far end (going back), at the near end (going forward)
struct Cell { rad: vec3f, T: f32, door: vec4f }
struct At { block: i32, rise: i32, row: i32 }
var<private> S: i32;                            // slice within the batch

fn pk(v: vec2f) -> u32 { return pack2x16float(clamp(v, vec2f(-BIG), vec2f(BIG))); }
fn pack4(v: vec3f, w: f32) -> vec2u { return vec2u(pk(v.xy), pk(vec2f(v.z, w))); }
fn unpack4(w: vec2u) -> vec4f { return vec4f(unpack2x16float(w.x), unpack2x16float(w.y)); }
// a / m and a % m by a float reciprocal and one correction, exact below 2^24: whole-number division is slow
fn divmod(a: i32, m: i32) -> vec2i { var q = i32(f32(a) / f32(m)); var r = a - q * m; if (r < 0) { q -= 1; r += m; } if (r >= m) { q += 1; r -= m; } return vec2i(q, r); }
fn rays(L: i32) -> i32 { return (N / L) * (2 * L + 1) * (N + L); }
// a level keeps, per block and rise, the N + level start rows whose rays touch the slice; rows are stored modulo that number
fn rayAt(L: i32, i: i32) -> At {
  let a = divmod(i, N + L); let b = divmod(a.x, 2 * L + 1); let rise = b.y - L;
  return At(b.x, rise, select(a.y, a.y - N - L, rise >= 0 && a.y >= N));
}
fn index(L: i32, block: i32, rise: i32, row: i32) -> i32 { return S * rays(L) + (block * (2 * L + 1) + rise + L) * (N + L) + select(row, row + N + L, row < 0); }
fn touches(rise: i32, row: i32) -> bool { return min(row, row + rise) <= N - 1 && max(row, row + rise) >= 0; }      // if not, the ray runs through empty space
fn cone(L: i32, rise: i32) -> f32 { return tables[turn.table + job.orient * (4 * N - 1 + i32(countTrailingZeros(u32(N)))) + 2 * L - 2 + i32(countTrailingZeros(u32(L))) + rise + L]; }
fn shift(x: i32) -> i32 { return i32(tables[turn.table + 2 * (4 * N - 1 + i32(countTrailingZeros(u32(N)))) + x]); }
fn voxel(x: i32, y: i32, z: i32) -> vec3i { let w = z & (N - 1); return select(vec3i(w, y, x), vec3i(x, y, w), turn.axis == 0); }      // along the track, up, across it
fn look(x: i32, y: i32, z: i32) -> vec4f { let m = textureLoad(scene, voxel(x, y, z), 0); return vec4f(m.rgb, max(m.a, 0.0)); }
fn join(x: Ray, y: Ray) -> Ray { return Ray(y.F + y.T * x.F, x.B + x.T * y.B, x.T * y.T); }
fn extinction(a: f32) -> f32 { if (a < 0.01) { return a * (1.0 + a * (0.5 + a * (1.0 / 3.0 + a * 0.25))); } return -log(1.0 - a); }
fn phi1(x: f32) -> f32 { if (x < 0.01) { return 1.0 - x * (0.5 - x * (1.0 / 6.0 - x / 24.0)); } return (1.0 - exp(-x)) / x; }
fn psi(x: f32) -> f32 { if (x < 0.01) { return x * (0.5 - x * (1.0 / 6.0 - x / 24.0)); } return 1.0 - phi1(x); }
fn lum3(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }

@compute @workgroup_size(256)
fn halve(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.x); if (i >= job.count) { return; } S = i32(id.z);
  let r = i % N; let c = (i / N) % N; let k = i / (N * N); let x = select(r, c, job.orient == 0); let y = select(c, r, job.orient == 0);
  let z = turn.first + S + shift(x); let m = look(x, y, z);
  var door = OPEN;
  if (x < N - 1) {
    let z2 = turn.first + S + shift(x + 1);
    if ((z & -N) != (z2 & -N)) { door = vec4f(blend.sky.rgb, 0.0); }                    // the slice leaves the room here and enters it again on the other side
    else if (z != z2) {                                                                 // it steps sideways, past two voxels that meet at an edge: if both are solid, nothing gets through
      let a = look(x + 1, y, z); let b = look(x, y, z2); let shut = clamp(2.0 * min(a.a, b.a) - 1.0, 0.0, 1.0); door = vec4f(0.5 * shut * (a.rgb + b.rgb), 1.0 - shut);
    }
  }
  var rad = m.rgb; var tau = BIG; if (m.a < 1.0) { tau = extinction(m.a) * turn.half[2 * job.orient + k]; rad *= tau * phi1(tau); }
  cellsOut[S * 2 * N * N + i] = vec4u(pack4(rad, tau), pack4(door.rgb, door.a));
}
fn cellAt(c: i32, k: i32, r: i32) -> Cell {
  if (r < 0 || r >= N) { return Cell(vec3f(0.0), 1.0, OPEN); }
  let v = cells[((S * 2 + k) * N + c) * N + r]; let a = unpack4(v.xy); return Cell(a.xyz, exp(-a.w), unpack4(v.zw));
}
// a ray of one column: half a cell p, half a cell q. Along the ground the door stands behind q; along the height rows are places on the ground, and it stands between p and q if the ray changes rows
struct Leafs { p: Cell, q: Cell, mid: vec4f, end: vec4f }
fn leafAt(c: i32, rise: i32, row: i32) -> Leafs {
  let k = abs(rise); let p = cellAt(c, k, row); let q = cellAt(c, k, row + rise); if (job.orient == 0) { return Leafs(p, q, OPEN, q.door); }
  return Leafs(p, q, select(select(OPEN, q.door, rise < 0), p.door, rise > 0), OPEN);
}
fn leafRay(c: i32, rise: i32, row: i32) -> Ray {
  let l = leafAt(c, rise, row);
  return Ray(l.end.rgb + l.end.a * (l.q.rad + l.q.T * (l.mid.rgb + l.mid.a * l.p.rad)), l.p.rad + l.p.T * (l.mid.rgb + l.mid.a * (l.q.rad + l.q.T * l.end.rgb)), l.p.T * l.mid.a * l.q.T * l.end.a);
}

fn child(L: i32, block: i32, rise: i32, row: i32) -> Ray {
  if (!touches(rise, row)) { return Ray(vec3f(0.0), vec3f(0.0), 1.0); }
  if (L == 1) { return leafRay(block, rise, row); }
  let i = index(L, block, rise, row); let k = unpack4(keepIn[i]); let s = unpack4(spareIn[i]).xyz;
  if ((block & 1) == 0) { return Ray(k.xyz, s, k.w); } return Ray(s, k.xyz, k.w);
}
@compute @workgroup_size(256)
fn up(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.x); if (i >= job.count) { return; } S = i32(id.z);
  let L = job.level; let at = rayAt(L, i); if (!touches(at.rise, at.row)) { return; }       // never read
  let odd = at.rise & 1; var a = (at.rise - odd) / 2;                                        // an odd rise cannot be split evenly: the mean of both ways
  var r = join(child(L / 2, 2 * at.block, a, at.row), child(L / 2, 2 * at.block + 1, at.rise - a, at.row + a));
  if (odd != 0) { a += 1; let o = join(child(L / 2, 2 * at.block, a, at.row), child(L / 2, 2 * at.block + 1, at.rise - a, at.row + a)); r = Ray(0.5 * (r.F + o.F), 0.5 * (r.B + o.B), 0.5 * (r.T + o.T)); }
  let first = (at.block & 1) == 0; let o = S * job.count + i; keepOut[o] = pack4(select(r.B, r.F, first), r.T);
  if (job.top == 0) { spareOut[o] = pack4(select(r.F, r.B, first), 0.0); }
}

fn parent(L: i32, block: i32, rise: i32, row: i32) -> Adj {
  if (job.top == 1) { let s = cone(L, rise) * blend.sky.rgb; return Adj(s, s); }
  let o = 3 * index(L, block, rise, row); let a = unpack2x16float(adjIn[o]); let b = unpack2x16float(adjIn[o + 1]); let c = unpack2x16float(adjIn[o + 2]); let s = 1.0 / f32(2 * L + 1);
  return Adj(vec3f(a, b.x) * s, vec3f(b.y, c) * s);
}
fn sibling(L: i32, block: i32, rise: i32, row: i32) -> vec4f { if (!touches(rise, row)) { return OPEN; } return unpack4(keepIn[index(L, block, rise, row)]); }
@compute @workgroup_size(256)
fn down(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.x); if (i >= job.count) { return; } S = i32(id.z);
  let L = job.level; let P = 2 * L; let at = rayAt(L, i); let a = at.rise; if (!touches(a, at.row)) { return; }
  var g = vec3f(0.0); var h = vec3f(0.0); let first = (at.block & 1) == 0;
  for (var b = -1; b <= 1; b++) {
    let R = 2 * a + b; if (abs(R) > P) { continue; } let w = select(1.0, 0.5, b != 0); let st = select(at.row - (R - a), at.row, first);         // where the parent starts
    let s = sibling(L, at.block ^ 1, R - a, select(st, at.row + a, first)); let m = parent(P, at.block / 2, R, st); let co = cone(P, R) * s.xyz;
    if (first) { g += w * (co + s.w * m.g); h += w * m.h; } else { g += w * m.g; h += w * (co + s.w * m.h); }
  }
  let o = 3 * (S * job.count + i); let k = f32(2 * L + 1); g *= k; h *= k; adjOut[o] = pk(g.xy); adjOut[o + 1] = pk(vec2f(g.z, h.x)); adjOut[o + 2] = pk(h.yz);
}

// the last step down, done here instead of being stored: it would be the largest buffer of all
fn leafAdjoint(c: i32, a: i32, row: i32) -> Adj {
  var g = vec3f(0.0); var h = vec3f(0.0); let block = c / 2;
  for (var b = -1; b <= 1; b++) {
    let R = 2 * a + b; if (abs(R) > 2) { continue; } let w = select(1.0, 0.5, b != 0);
    if ((c & 1) == 0) { let y = leafRay(c + 1, R - a, row + a); let m = parent(2, block, R, row); g += w * (cone(2, R) * y.B + y.T * m.g); h += w * m.h; }
    else { let s = row - (R - a); let x = leafRay(c - 1, R - a, s); let m = parent(2, block, R, s); g += w * m.g; h += w * (cone(2, R) * x.F + x.T * m.h); }
  }
  return Adj(g, h);
}
// what the two cells of a one-column ray receive. w: luminance going forward minus luminance going back
struct Leaf { first: vec4f, second: vec4f }
fn leaf(c: i32, a: i32, row: i32) -> Leaf {
  let m = leafAdjoint(c, a, row); let l = leafAt(c, a, row); let cn = cone(1, a);
  let back = cn * l.end.rgb + l.end.a * m.g;                                                          // at q, from beyond
  let back2 = cn * l.mid.rgb + l.mid.a * (cn * l.q.rad + l.q.T * back);                               // at p, from q
  let fwd = cn * l.mid.rgb + l.mid.a * (cn * l.p.rad + l.p.T * m.h);                                  // at q, from p
  return Leaf(vec4f(back2 + m.h, lum3(m.h - back2)), vec4f(back + fwd, lum3(fwd - back)));
}
// a tile: TR rows, TC columns. Each thread builds the three leaves that start at its cell, and hands on what they bring to the cell where they end
var<workgroup> fromBelow: array<vec4f, 256>;
var<workgroup> fromAbove: array<vec4f, 256>;
@compute @workgroup_size(TR, TC)
fn gather(@builtin(workgroup_id) wid: vec3u, @builtin(local_invocation_id) lid: vec3u) {
  S = i32(wid.z); let R = i32(TR); let lr = i32(lid.x); let r = i32(wid.x) * R + lr; let c = i32(wid.y * TC + lid.y); let t = i32(lid.y) * R + lr;
  let rising = leaf(c, 1, r); let level = leaf(c, 0, r); let falling = leaf(c, -1, r);
  if (lr + 1 < R) { fromBelow[t + 1] = rising.second; } if (lr > 0) { fromAbove[t - 1] = falling.second; }
  if (lr == 0) { fromBelow[t] = leaf(c, 1, r - 1).second; } if (lr == R - 1) { fromAbove[t] = leaf(c, -1, r + 1).second; }
  workgroupBarrier();
  let x = select(r, c, job.orient == 0); let y = select(c, r, job.orient == 0); let v = voxel(x, y, turn.first + S + shift(x)); let m = look(x, y, turn.first + S + shift(x));
  let up_ = fromBelow[t]; let dn = fromAbove[t]; var phi = vec3f(0.0); var flow = vec3f(0.0);
  if (m.a < 1.0) {
    let H = vec2f(turn.half[2 * job.orient], turn.half[2 * job.orient + 1]); let s = extinction(m.a); let D0 = H.x * phi1(s * H.x); let D1 = H.y * phi1(s * H.y);
    let own = 4.0 * (cone(1, 0) * H.x * psi(s * H.x) + (cone(1, -1) + cone(1, 1)) * H.y * psi(s * H.y));
    let l = level.first + level.second; let u = rising.first + up_; let d = falling.first + dn; phi = l.rgb * D0 + (u.rgb + d.rgb) * D1 + own * m.rgb;
    let e0 = 0.5 * D0 / H.x; let e1 = 0.5 * D1 / H.y; let f = vec2f(l.w * e0 + (u.w + d.w) * e1, (u.w - d.w) * e1);       // along columns, along rows, in cells
    let g = select(f.yx, f, job.orient == 0); flow = select(vec3f(g.x * turn.slope, g.y, g.x), vec3f(g.x, g.y, g.x * turn.slope), turn.axis == 0);      // one column along the track is (1, slope) on the ground
  }
  let o = 6 * ((v.z * N + v.x) * N + v.y); let old = select(1.0, 1.0 - blend.share, job.orient == 0 && turn.id == blend.firstTurn); let new_ = blend.share;
  light[o] = old * light[o] + new_ * phi.x; light[o + 1] = old * light[o + 1] + new_ * phi.y; light[o + 2] = old * light[o + 2] + new_ * phi.z;
  light[o + 3] = old * light[o + 3] + new_ * flow.x; light[o + 4] = old * light[o + 4] + new_ * flow.y; light[o + 5] = old * light[o + 5] + new_ * flow.z;
}

@compute @workgroup_size(4, 4, 4)
fn resolve(@builtin(global_invocation_id) id: vec3u) {
  let v = vec3i(id); let o = 6 * ((v.z * N + v.x) * N + v.y); let open = select(0.0, 1.0, textureLoad(scene, v, 0).a < 1.0);
  let c = vec3f(light[o], light[o + 1], light[o + 2]) * open; let f = vec3f(light[o + 3], light[o + 4], light[o + 5]) * open;
  textureStore(lightTex, v, vec4f(clamp(c, vec3f(-BIG), vec3f(BIG)), open)); textureStore(flowTex, v, clamp(vec4f(f, lum3(c)), vec4f(-BIG), vec4f(BIG)));
}
