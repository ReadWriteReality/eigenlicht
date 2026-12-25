// lace_yarn.wgsl: what a thread is, as arithmetic. No bindings: textures are handed in. Used by lace.wgsl (cloth) and lace_fibre.wgsl (loose fibres).
// The maps hold coverage (r) and height (g). Height is a code: .25 nothing, to .31 net, .47-.60 woven petal, from .84 corded outline, from .91 seam.
import { PI, sat } from "./lib/core.wgsl";
export const THREAD = vec3f(0.93, 0.90, 0.86);                          // the albedo the light bake used
export const LIFT: f32 = 0.55;                                          // code -> millimetres: a cord stands 0.33 mm above the net
// ---- a picture as a smooth surface: uniform cubic B-spline through 4 x 4 texels. Value, slope and curvature come out of the same sixteen numbers,
// so a thread that is one and a half texels wide has a round back at any magnification
export struct Field { v: f32, g: vec2f, h: vec3f }                      // value; d/du, d/dv; uu, vv, uv. All per texel
fn b0(f: f32) -> vec4f { let q = 1.0 - f; return vec4f(q * q * q, (3.0 * f - 6.0) * f * f + 4.0, ((3.0 - 3.0 * f) * f + 3.0) * f + 1.0, f * f * f) / 6.0; }
fn b1(f: f32) -> vec4f { let q = 1.0 - f; return vec4f(-0.5 * q * q, (1.5 * f - 2.0) * f, (1.0 - 1.5 * f) * f + 0.5, 0.5 * f * f); }
fn b2(f: f32) -> vec4f { return vec4f(1.0 - f, 3.0 * f - 2.0, 1.0 - 3.0 * f, f); }
/// a b / c d: four textureGathers, upper left, upper right, lower left, lower right
export fn spline(a: vec4f, b: vec4f, c: vec4f, d: vec4f, f: vec2f) -> Field {
  let m = mat4x4f(vec4f(a.wz, b.wz), vec4f(a.xy, b.xy), vec4f(c.wz, d.wz), vec4f(c.xy, d.xy)); let y0 = b0(f.y); let y1 = b1(f.y);
  let r = b0(f.x) * m; let s = b1(f.x) * m; return Field(dot(r, y0), vec2f(dot(s, y0), dot(r, y1)), vec3f(dot(b2(f.x) * m, y0), dot(r, b2(f.y)), dot(s, y1)));
}
/// which way does the thread run here? Across it the surface falls (slope) or bends down (curvature); along it neither
export fn runs(f: Field, k: f32) -> f32 { let xy = k * f.g.x * f.g.y - f.h.z; let d = k * (f.g.x * f.g.x - f.g.y * f.g.y) - (f.h.x - f.h.y); return 0.5 * atan2(2.0 * xy, d + 1e-6) + 0.5 * PI; }
// ---- noise in the plane of the cloth (millimetres)
fn h21(p: vec2f) -> f32 { var q = fract(p.xyx * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
export fn grain2(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2f(1.0, 0.0)), u.x), mix(h21(i + vec2f(0.0, 1.0)), h21(i + vec2f(1.0, 1.0)), u.x), u.y); }
fn streak(p: vec2f, k: f32, f: vec2f) -> f32 { let a = k * PI / 6.0; let d = vec2f(cos(a), sin(a)); return grain2(vec2f(dot(p, d) * f.x + 13.7 * k, dot(p, vec2f(-d.y, d.x)) * f.y + 7.3 * k)); }
/// the fibres a yarn is spun from: streaks along angle a, -1..1. Six fixed directions, the two nearest are mixed, so the streaks never swirl when a turns
export fn spun(p: vec2f, a: f32, f: vec2f) -> f32 {
  let k = fract(a / PI + 1.0) * 6.0; let i = floor(k); let w = smoothstep(0.15, 0.85, k - i);
  return (mix(streak(p, i % 6.0, f), streak(p, (i + 1.0) % 6.0, f), w) * 2.0 - 1.0) / sqrt(w * w + (1.0 - w) * (1.0 - w));
}
/// a seam is net rolled up and caught by its own fluff: lumps of a sixth to two thirds of a millimetre, about .5. px: millimetres per pixel; lumps smaller than that are left out, not sampled
export fn wool(p: vec2f, px: f32) -> f32 { let w = vec3f(0.42, 0.36, 0.26) * smoothstep(vec3f(1.6), vec3f(3.6), vec3f(0.62, 0.27, 0.13) / px); return 0.5 + dot(w, vec3f(grain2(p * 1.6), grain2(p * 3.7 + 7.0), grain2(p * 7.7 + 3.0)) - 0.5); }
// ---- light through thread
/// light that goes on through a thread is brightest straight on. c = cosine between the way it travelled and the way to the eye. Mean over the far side = 1
export fn onward(c: f32) -> f32 { let q = max(c, 0.0); return 0.5 + q * q; }
/// a net is no flat sheet but round threads, and a round thread turns some of its face to every lamp. Lit from where we stand it does not darken towards its limb, no more than the full moon does.
/// brightness of a lit cylinder seen at the angle between l and v, over the cosine a flat sheet (the bake's) would show
export fn limb(N: vec3f, l: vec3f, v: vec3f) -> f32 { let f = acos(clamp(dot(l, v), -1.0, 1.0)); return clamp(1.12 * (sin(f) + (PI - f) * cos(f)) / PI / max(dot(N, l), 0.22), 0.6, 2.6); }
/// a single fibre, twenty thousandths of a millimetre of clear cellulose, bends most of the light only a little. 4 pi times the phase function
export fn fibrePhase(c: f32) -> f32 { let g = 0.62; return 0.70 + 0.30 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }
// ---- the change from pattern to glove: the wrist is on at about m = 0.7, so what is sewn to it comes after that
export fn comes(m: f32, a: f32, b: f32) -> f32 { let q = sat((m - a) / (b - a)); return q * q * (3.0 - 2.0 * q); }
export const BAND = vec2f(0.60, 0.80); export const RUFFLE = vec2f(0.68, 1.0); export const FOLD = vec2f(0.80, 1.0);
