// thread_lib.wgsl: what every shader of the macro stage shares. The stage is flat: millimetres on the pane, x right, y up. No bindings here.
import { PI, sat, lum } from "./lib/core.wgsl";
export struct Stage {
  win: vec4f,        // the square of the pane that is lit and shown: centre x, y, half (mm); w: mm per pixel of the target that is being drawn
  lamp: vec4f,       // the one pixel: centre x, y, spacing of its three bars (mm), w: how far it is switched on
  view: vec4f,       // width / height of the target, weight of the stage, 1 / (light at 0.45 of the half height, nothing in the way), power of the grade
  body: vec4f,       // what a mm of thread swallows, what a mm of glass swallows, light the haze sends to us, scene units of "1"
  part: vec4f,       // weight of drawn strands, of the map of the back piece, of the palm piece, perspective of the cloth
  time: vec4f,       // seconds, radiance of the lamp in the solver, spacing of the bars in the solver, radiance of the lamp in the picture
  tone: vec4f,       // x: where the grade stops rising
}
export const THREAD = vec3f(0.93, 0.90, 0.86);
export fn hash11(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
export fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
export fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
export fn noise2(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y); }
// ---- where things are
export fn place(p: vec2f, st: Stage) -> vec4f { let q = (p - st.win.xy) / st.win.z; return vec4f(q.x / st.view.x, q.y, 0.0, 1.0); }
export fn lightUv(p: vec2f, st: Stage) -> vec2f { return (p - st.win.xy) / st.win.z * vec2f(0.5, -0.5) + 0.5; }
// ---- light: four bilinear reads, a cubic B-spline, so that no texel of the solver ever shows
export fn smoothLight(t: texture_2d<f32>, s: sampler, uv: vec2f) -> vec3f {
  let n = vec2f(textureDimensions(t)); let p = uv * n - 0.5; let i = floor(p); let f = p - i; let g = 1.0 - f;
  let w0 = g * g * g / 6.0; let w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0; let w3 = f * f * f / 6.0; let w2 = 1.0 - w0 - w1 - w3;
  let a = w0 + w1; let b = w2 + w3; let u = (i - 0.5 + w1 / a) / n; let v = (i + 1.5 + w3 / b) / n;
  return max(((textureSampleLevel(t, s, u, 0.0) * a.x + textureSampleLevel(t, s, vec2f(v.x, u.y), 0.0) * b.x) * a.y + (textureSampleLevel(t, s, vec2f(u.x, v.y), 0.0) * a.x + textureSampleLevel(t, s, v, 0.0) * b.x) * b.y).rgb, vec3f(0.0));
}
// the three lamps stand side by side, so red, green and blue reach a point from slightly different places: unit vectors towards them, one column per colour
export struct Aim { x: vec3f, y: vec3f, r: vec3f }
export fn aim(p: vec2f, st: Stage) -> Aim { let dx = vec3f(-st.lamp.z, 0.0, st.lamp.z) + (st.lamp.x - p.x); let dy = vec3f(st.lamp.y - p.y); let r = sqrt(dx * dx + dy * dy) + 1e-5; return Aim(dx / r, dy / r, r); }
// ---- the grade: a hundred to one of light has to fit on a screen without losing its colour. x = 1 is the light a free lamp throws at 0.45 of the half height.
export fn grade(l: vec3f, st: Stage) -> vec3f {
  let x = max(l, vec3f(0.0)) * st.view.z; let m = max(x.r, max(x.g, x.b)) + 1e-7;
  var y = pow(m, st.view.w); y /= sqrt(1.0 + y * y / (st.tone.x * st.tone.x)); return x * (y / m) * st.body.w;
}
// ---- a thread is n plies wound round each other, each ply a bundle of filaments, seen from above. All in mm. d: across, px: mm per pixel
export struct Yarn { cover: f32, n: vec2f, up: f32, f: vec3f, line: f32, h: f32, fine: f32 }      // cover; normal along, across / towards us; direction of the filament (along, across, up); its brightness; height; 1 = single filaments are resolved
/** one ply. e: distance from its axis, across: that direction (unit, in the thread's own frame: along, across), z: height of the axis, r: radius, rise: slope of the axis towards us,
 *  turn: phase of its filaments, lay: turns per mm, nf: filaments across, grain: seed, place along the thread, how unruly the filaments are.
 *  swap: a filament has two names, one for each end of the wall (so that it is as bright as the one it becomes in the next wall): their difference, and how far along we are */
export fn ply(e: f32, across: vec2f, z: f32, r: f32, rise: f32, turn: f32, lay: f32, nf: f32, px: f32, grain: vec3f, swap: vec2f) -> Yarn {
  let q = clamp(e / r, -1.0, 1.0); let phi = asin(q); var y: Yarn; let up0 = cos(phi); let along = vec2f(across.y, -across.x);
  let w = PI * r / nf / px; y.fine = smoothstep(1.2, 3.2, w);                                 // w: pixels a filament is wide
  // on the unrolled surface filaments are straight lines; they are not equally thick and they do not lie quite still
  let u0 = phi / PI * nf + turn; let u = u0 + 0.16 * sin(u0 * 2.4 + 1.0) * sin(u0 * 3.9) * grain.z + (noise2(vec2f(grain.y * 7.0, grain.x * 9.0)) - 0.5) * 0.9 * grain.z; let i = floor(u); let v = fract(u) - 0.5; let g = mix(hash11(abs(i + 0.5) * 3.17 + 0.7), hash11(abs(i + 0.5 - swap.x) * 3.17 + 0.7), swap.y);
  let rim = 0.10 * (g - 0.5) * r * y.fine; y.cover = smoothstep(r + rim + 0.65 * px, r + rim - 0.65 * px, abs(e)); y.h = z + r * up0 + (0.25 - v * v) * r * 0.25 * y.fine;
  let p2 = phi + v * 1.45 * y.fine; y.n = across * sin(p2); y.up = max(cos(p2), 0.04);
  let streak = mix(1.0, 0.80 + 0.40 * noise2(vec2f(u * 4.0, grain.y * 26.0)), smoothstep(5.0, 14.0, w)); let gap = 1.0 - 0.50 * smoothstep(0.30, 0.5, abs(v)); y.line = mix(1.0, (0.66 + 0.68 * g) * gap * streak, y.fine);
  let t = lay * PI * r / nf; let tn = 1.0 / sqrt(1.0 + t * t); y.f = normalize(vec3f(along * tn + across * t * tn * up0, rise * tn - t * tn * q)); return y;
}
export fn over(a: Yarn, b: Yarn) -> Yarn {                                                    // the higher of two plies hides the other, and shades it where they touch
  let ha = select(-1.0, a.h, a.cover > 0.02); let hb = select(-1.0, b.h, b.cover > 0.02); var y = a; if (hb > ha) { y = b; }
  y.cover = 1.0 - (1.0 - a.cover) * (1.0 - b.cover); return y;
}
/** light on a thread. n: normal (x, y on the pane, z towards us), f: direction of its filaments, F: light that arrives, a: where from */
export fn onThread(n: vec3f, f: vec3f, F: vec3f, a: Aim, gloss: f32, fine: f32) -> vec3f {
  let c = n.x * a.x + n.y * a.y;                                                               // cosine to each lamp, in the plane
  let front = max((c * 0.92 + n.z * 0.30 + 0.08) / 1.08, vec3f(0.0)); let through = 0.07 + 0.22 * max(-c, vec3f(0.0)) * n.z;      // a filament is clear: some light comes out on the far side
  let nh = max((c + n.z) * 0.7071, vec3f(0.0)); let n2 = nh * nh; let n4 = n2 * n2; let n8 = n4 * n4; let bead = n8 * n8 * n8 * n8;                                     // resolved filament: a line of light where it mirrors the lamp towards us
  let th = (f.x * a.x + f.y * a.y) * 0.80 + f.z * 0.60; let s2 = max(1.0 - th * th, vec3f(0.0)); let s4 = s2 * s2; let s8 = s4 * s4; let sheen = s8 * s8 * smoothstep(vec3f(0.0), vec3f(0.6), c);      // unresolved: a bundle of lines
  return F * (THREAD * (front * sqrt(front) * 1.15 + through) + mix(sheen, bead * (0.35 + 0.65 * s4) * 1.8, fine) * gloss);
}
