// room.wgsl: a cardboard house in section, 64 units a side. Everything is a box, but for a lantern and two doors.
struct Box { lo: vec3f, kind: f32, hi: vec3f, pad: f32, col: vec4f }        // kind 0: its own colour, 1: painted by the room it faces, 2: the front wall, there for the light and not for you
struct Room { lamp: vec4f, glow: vec4f, doors: array<vec4f, 2>, eye: vec4f, view: vec4f, grid: vec4f, cut: vec4f, paint: array<vec4f, 4> }
// lamp: xyz radius   glow: radiance rgb, haze per unit   doors: x y of the hinge line's foot, angle, swing (+1 to the right, -1 to the left)   view: canvas w h, exposure, seed   grid: voxels per side, boxes, bounce, 0   cut: show slices, axis, slope, 0
@group(0) @binding(0) var<uniform> room: Room;
@group(0) @binding(1) var<storage, read> boxes: array<Box>;
@group(0) @binding(2) var lin: sampler;
@group(0) @binding(3) var light: texture_3d<f32>;
@group(0) @binding(4) var flow: texture_3d<f32>;
@group(0) @binding(5) var scene: texture_storage_3d<rgba16float, write>;
const DOOR = vec3f(6.8, 11.2, 1.0);                                          // half its width, height, thickness

fn lit(p: vec3f, n: vec3f) -> vec3f { return airRoom(textureSampleLevel(light, lin, p / 64.0, 0.0), textureSampleLevel(flow, lin, p / 64.0, 0.0), n); }
fn paint(kind: f32, col: vec3f, p: vec3f, n: vec3f) -> vec3f {
  if (kind < 0.5) { return col; } let q = p + n; let r = i32(q.x > 32.0) + 2 * i32(q.y > 32.0);
  if (n.y > 0.5) { let plank = floor(p.z / 4.0); return vec3f(0.44, 0.27, 0.15) * (0.86 + 0.2 * fract(sin(plank * 12.99 + f32(r) * 3.1) * 43758.5)); } if (n.y < -0.5) { return vec3f(0.72, 0.68, 0.62); } return room.paint[r].rgb;
}
/** a point in the door's own frame: x along its width from its middle, y up from its middle, z through it */
fn inDoor(i: i32, p: vec3f) -> vec3f { let d = room.doors[i]; let a = d.z * d.w; let q = p - vec3f(32.0, d.y + 11.5, 26.2); return vec3f(q.z * cos(a) + q.x * sin(a) - DOOR.x, q.y, q.x * cos(a) - q.z * sin(a)); }
fn outOfDoor(i: i32, v: vec3f) -> vec3f { let d = room.doors[i]; let a = d.z * d.w; return vec3f(v.z * cos(a) + v.x * sin(a), v.y, v.x * cos(a) - v.z * sin(a)); }
const WOOD = vec3f(0.60, 0.50, 0.38);

// ---- the house as voxels, glowing with the light that fell on it in the last solve
@compute @workgroup_size(4, 4, 4)
fn fill(@builtin(global_invocation_id) id: vec3u) {
  let N = room.grid.x; let h = 64.0 / N; let c = (vec3f(id) + 0.5) * h; var a = 0.0; var S = vec3f(0.0); var best = 0.0; let off = 1.05 * h;
  for (var i = 0; i < i32(room.grid.y); i++) {
    let b = boxes[i]; let o = clamp((min(b.hi, c + 0.5 * h) - max(b.lo, c - 0.5 * h)) / h, vec3f(0.0), vec3f(1.0)); var v = o.x * o.y * o.z; if (b.kind > 0.5) { v = select(0.0, 1.0, v > 0.45); }        // walls and floors are solid on any grid, also where one falls half into each of two voxels
    if (v <= 0.0) { continue; } a += v; if (v <= best) { continue; } best = v;
    let u = c - b.lo; let w = b.hi - c; let m = min(min(min(u.x, w.x), min(u.y, w.y)), min(u.z, w.z)); var n = vec3f(0.0);          // the face this voxel is closest to
    if (m == w.y) { n.y = 1.0; } else if (m == u.y) { n.y = -1.0; } else if (m == w.x) { n.x = 1.0; } else if (m == u.x) { n.x = -1.0; } else if (m == w.z) { n.z = 1.0; } else { n.z = -1.0; }
    let p = c + n * m; S = paint(b.kind, b.col.rgb, p, n) * lit(p + n * off, n);
  }
  for (var i = 0; i < 2; i++) { let q = inDoor(i, c); let half = vec3f(DOOR.xy, max(DOOR.z, 0.95 * h)); let o = clamp(0.5 + (half - abs(q)) / h, vec3f(0.0), vec3f(1.0)); let v = o.x * o.y * o.z; if (v <= 0.0) { continue; } a += v; if (v <= best) { continue; } best = v;
    let side = select(-1.0, 1.0, q.z > 0.0); let n = outOfDoor(i, vec3f(0.0, 0.0, side)); S = WOOD * lit(c + n * (half.z - abs(q.z) + off), n) * select(0.0, 1.0, DOOR.z > 0.9 * h); }
  S *= room.grid.z; a = min(a, 1.0); if (a > 0.995) { a = 1.0; }
  let g = clamp(0.5 - (distance(c, room.lamp.xyz) - room.lamp.w) / h, 0.0, 1.0); if (g > 0.0) { S = (S * a * (1.0 - g) + room.glow.rgb * g) / max(a * (1.0 - g) + g, 1e-4); a = max(a, g); }
  if (a <= 0.0) { S = vec3f(0.0); } a = max(a, room.glow.w * h); textureStore(scene, id, vec4f(min(S, vec3f(6e4)), a));
}

// ---- the picture: one ray per sample against the boxes, for shape only. All light in it is the solver's
struct Hit { t: f32, n: vec3f, id: i32 }
fn slab(ro: vec3f, inv: vec3f, lo: vec3f, hi: vec3f) -> vec4f { let a = (lo - ro) * inv; let b = (hi - ro) * inv; let s = min(a, b); let e = max(a, b); let t = max(s.x, max(s.y, s.z)); return vec4f(t, min(e.x, min(e.y, e.z)), select(select(2.0, 1.0, s.y >= s.z), 0.0, s.x >= s.y && s.x >= s.z), 0.0); }
fn trace(ro: vec3f, rd: vec3f) -> Hit {
  var h = Hit(1e9, vec3f(0.0), -1); let inv = 1.0 / rd;
  for (var i = 0; i < i32(room.grid.y); i++) { let b = boxes[i]; if (b.kind > 1.5) { continue; } let s = slab(ro, inv, b.lo, b.hi); if (s.x > s.y || s.y < 0.0) { continue; } if (s.x <= 0.0) { return Hit(0.0, vec3f(0.0), -2); }
    if (s.x < h.t) { var n = vec3f(0.0); n[i32(s.z)] = -sign(rd[i32(s.z)]); h = Hit(s.x, n, i); } }
  for (var i = 0; i < 2; i++) { let o = inDoor(i, ro); let d = inDoor(i, ro + rd) - o; let s = slab(o, 1.0 / d, -DOOR, DOOR); if (s.x > s.y || s.x <= 0.0 || s.x >= h.t) { continue; } var n = vec3f(0.0); n[i32(s.z)] = -sign(d[i32(s.z)]); h = Hit(s.x, outOfDoor(i, n), 1000 + i); }
  let q = ro - room.lamp.xyz; let b = dot(q, rd); let c = dot(q, q) - room.lamp.w * room.lamp.w; let k = b * b - c; if (k > 0.0) { let t = -b - sqrt(k); if (t > 0.0 && t < h.t) { h = Hit(t, normalize(q + rd * t), 2000); } }
  return h;
}
fn see(ro: vec3f, rd: vec3f) -> vec4f {                                    // colour, distance
  let h = trace(ro, rd); if (h.id == -2) { return vec4f(0.0075, 0.0056, 0.0042, 0.0) / max(room.view.z, 0.1); } if (h.id < 0) { return vec4f(0.0); }
  let p = ro + rd * h.t; if (h.id == 2000) { let rib = 0.82 + 0.18 * smoothstep(0.0, 0.35, abs(fract((p.y - room.lamp.y) * 1.6) - 0.5)); return vec4f(room.glow.rgb * 0.055 * rib * (0.55 + 0.45 * -dot(h.n, rd)), h.t); }
  let v = 64.0 / room.grid.x; let e = lit(p + h.n * 1.05 * v, h.n); var c = WOOD; if (h.id < 1000) { let b = boxes[h.id]; c = paint(b.kind, b.col.rgb, p, h.n); }
  if (room.cut.x > 0.0) { let g = floor((p - h.n * 0.01) / v); let x = select(g.z, g.x, room.cut.y < 0.5); let z = select(g.x, g.z, room.cut.y < 0.5); let q = z - floor(room.cut.z * (x - 0.5 * (room.grid.x - 1.0)) + 0.5); let w = room.grid.x / 32.0; let on = abs(fract(q / w / 2.0 + 0.001) - 0.0) < 0.5; c = mix(c, select(c * 0.25, c * 1.25, on), room.cut.x); }
  return vec4f(c * e, h.t);
}
struct V { @builtin(position) pos: vec4f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { return V(vec4f(f32(i32(i & 1) * 4 - 1), f32(i32(i >> 1) * 4 - 1), 0.0, 1.0)); }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let s = room.view.xy; let one = 67.0 / min(s.x, s.y); let aa = i32(room.eye.w); var c = vec3f(0.0); var t = 0.0; var rd = vec3f(0.0);
  for (var j = 0; j < aa * aa; j++) {                                      // the front of the house stays put on the glass, whatever the eye does
    let o = (vec2f(f32(j % aa), f32(j / aa)) + 0.5) / f32(aa) - 0.5; let g = (v.pos.xy + o - 0.5 * s) * one; let q = vec3f(32.0 + g.x, 32.0 - g.y, 62.0); rd = normalize(q - room.eye.xyz);
    if (max(abs(g.x), abs(g.y)) > 32.0) { continue; } let r = see(q, rd); c += r.rgb / f32(aa * aa); t = max(t, r.w);
  }
  let g = (v.pos.xy - 0.5 * s) * one; let q = vec3f(32.0 + g.x, 32.0 - g.y, 62.0); let noise = fract(52.9829189 * fract(dot(v.pos.xy + 5.588238 * room.view.w, vec2f(0.06711056, 0.00583715))));
  if (t > 0.0) { let n = 14.0; var f = vec3f(0.0); for (var i = 0.0; i < n; i += 1.0) { let l = textureSampleLevel(light, lin, (q + rd * t * (i + noise) / n) / 64.0, 0.0); f += l.rgb / max(l.a, 0.25); } c += f * room.glow.w * t / n; }
  c = 1.0 - exp(-pow(max(c, vec3f(0.0)) * room.view.z, vec3f(0.8))); c = select(1.055 * pow(max(c, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055, 12.92 * c, c <= vec3f(0.0031308)); return vec4f(c + (noise - 0.5) / 255.0, 1.0);
}
