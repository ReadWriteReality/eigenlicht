// thread_net.wgsl: hexagonal net, one quad per wall, sharp at any magnification.
// A wall is two threads twisted round each other. At a knot three walls meet, and each thread passes from one wall into the next: so a wall ends at the lines that halve the angles to its neighbours,
// and on those lines its two threads meet the neighbours' threads.
import { PI, sat } from "./lib/core.wgsl";
import { Stage, Yarn, THREAD, place, lightUv, aim, grade, ply, over, onThread, hash21 } from "./thread_lib.wgsl";
@group(0) @binding(0) var fluence: texture_2d<f32>;
@group(0) @binding(1) var lin: sampler;
@group(1) @binding(0) var<uniform> st: Stage;
@group(1) @binding(1) var<storage, read> walls: array<vec4f>;                 // two per wall: A.xy, B.xy | cotangent of half the angle to the neighbour: at A left, right, at B left, right
struct V { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) sd: vec2f, @location(2) @interpolate(flat) id: u32 }
const R0: f32 = 0.0525;                                                       // half width of a wall (mm)
@vertex fn vs_main(@builtin(vertex_index) k: u32, @builtin(instance_index) id: u32) -> V {
  let w = walls[2u * id]; let t = w.zw - w.xy; let l = length(t); let u = t / l; let n = vec2f(-u.y, u.x); let m = R0 * 1.5 + st.win.w * 1.5;
  let c = vec2f(select(-1.0, 1.0, ((0x32u >> k) & 1u) == 1u), select(-1.0, 1.0, ((0x2Cu >> k) & 1u) == 1u));                                             // 0 1 2 | 1 3 2 as a list of corners
  let s = select(-m, l + m, c.x > 0.0); let d = c.y * m; let p = w.xy + u * s + n * d; var o: V; o.clip = place(p, st); o.p = p; o.sd = vec2f(s, d); o.id = id; return o;
}
struct Wall { y: Yarn, u: vec2f, edge: f32 }
fn wall(sd: vec2f, id: u32) -> Wall {
  let w = walls[2u * id]; let cot = walls[2u * id + 1u]; let t = w.zw - w.xy; let l = length(t); let px = st.win.w; let s = sd.x; let d = sd.y; var o: Wall; o.u = t / l;
  let ca = select(cot.y, cot.x, d > 0.0); let cb = select(cot.w, cot.z, d > 0.0);
  if (s < abs(d) * ca || l - s < abs(d) * cb || s < -R0 * 1.4 || l - s < -R0 * 1.4) { o.y.cover = 0.0; return o; }                                   // the neighbour's side of the knot
  let ra0 = R0 * (0.90 + 0.22 * hash21(w.xy * 7.13)); let rb0 = R0 * (0.90 + 0.22 * hash21(w.zw * 7.13));                                              // thickness belongs to the knot, so that three walls agree on it
  let v0 = sat(s / l); let R = mix(ra0, rb0, v0 * v0 * (3.0 - 2.0 * v0)); let a = 0.50 * R; let rp = 0.55 * R; let rc = 1.0 * R; let own = hash21(w.xy + w.zw * 1.7);
  let m = a + rc; let ea = clamp(max(1.25 * R, m * max(max(cot.x, cot.y), 0.0)), 0.0, 0.42 * l); let eb = clamp(max(1.25 * R, m * max(max(cot.z, cot.w), 0.0)), 0.0, 0.42 * l); let sb = l - eb; let run = max(sb - ea, 1e-3);
  let v = sat((s - ea) / run); let turns = clamp(round(run / 0.118 + (own - 0.5) * 0.7), 1.0, 5.0); let ph = PI * turns * v; let cs = cos(ph); let sn = sin(ph);
  let dv = select(0.0, PI * turns / run, v > 0.0 && v < 1.0); let odd = select(1.0, -1.0, (i32(turns) & 1) == 1); let ends = smoothstep(0.0, 0.10, s) * smoothstep(0.0, 0.10, l - s); var y: array<Yarn, 2>;
  for (var k = 0; k < 2; k++) {
    let sg = select(-1.0, 1.0, k == 0); let qa = max(select(cot.y, cot.x, sg > 0.0), 0.0); let sB = sg * odd; let qb = max(select(cot.w, cot.z, sB > 0.0), 0.0);
    // from the knot the thread comes round on a circle of radius rc, then the twist begins. It crosses into the next wall at s0 and s1: there its filaments are in phase with the neighbour's
    let ca_ = min(m * qa, ea); let cb_ = min(m * qb, eb); let s0 = ca_ - rc * atan(qa); let s1 = l - cb_ + rc * atan(qb); let whole = max(1.0, round((s1 - s0) * 11.0)); let lay = whole / (s1 - s0);
    let sl = -sg * a * sn * dv; let kk = 1.0 / sqrt(1.0 + sl * sl); var e = (d - sg * a * cs) * kk; var ac = vec2f(-sl * kk, kk); var at = s;
    if (s < ca_) { let g = vec2f(ca_ - s, sg * m - d); let D = length(g); e = sg * (rc - D); ac = g / D * sg; at = ca_ - rc * atan2(g.x, g.y * sg); }
    if (l - s < cb_) { let g = vec2f(l - cb_ - s, sB * m - d); let D = length(g); e = sB * (rc - D); ac = g / D * sB; at = l - cb_ + rc * atan2(-g.x, g.y * sB); }
    y[k] = ply(e, ac, sg * 0.5 * R * sn, rp, sg * 0.5 * R * cs * dv, (at - s0) * lay, lay, 5.0, px, vec3f(own + f32(k) * 0.37, s, ends), vec2f(whole, smoothstep(0.2, 0.8, v0)));
  }
  o.y = over(y[0], y[1]); o.y.h /= R; return o;
}
@fragment fn fs_main(i: V) -> @location(0) vec4f { return look(i); }
fn look(i: V) -> vec4f {
  let w = wall(i.sd, i.id); let c = w.y.cover * st.part.x; if (c < 0.004) { discard; }
  let n2 = vec2f(-w.u.y, w.u.x); let n = vec3f(w.u * w.y.n.x + n2 * w.y.n.y, w.y.up); let f = vec3f(w.u * w.y.f.x + n2 * w.y.f.y, w.y.f.z);
  let a = aim(i.p, st); let F = max(textureSampleLevel(fluence, lin, lightUv(i.p + vec2f(a.x.g, a.y.g) * R0 * 1.7, st), 0.0).rgb, vec3f(0.0)); let G = max(textureSampleLevel(fluence, lin, lightUv(i.p, st), 0.0).rgb, vec3f(0.0));
  let l = onThread(n, f, F, a, 0.9, w.y.fine) * w.y.line * mix(0.50, 1.0, sat(w.y.h * 0.9 + 0.1)) + G * st.body.z * 0.35;
  return vec4f(grade(l, st), c * st.view.y);
}
// what the solver sees of it: optical depth
@fragment fn fs_scene(i: V) -> @location(0) vec4f {
  let w = walls[2u * i.id]; let cot = walls[2u * i.id + 1u]; let l = length(w.zw - w.xy); let d = abs(i.sd.y); let ca = select(cot.y, cot.x, i.sd.y > 0.0); let cb = select(cot.w, cot.z, i.sd.y > 0.0);
  if (i.sd.x < d * ca || l - i.sd.x < d * cb) { discard; }
  let px = st.win.w; let r = R0 * 0.98; let c = sat((r - d) / px + 0.5) * min(1.0, 2.0 * r / px); return vec4f(0.0, 0.0, 0.0, (1.0 - exp(-st.body.x * px * c)) * st.part.x);
}
