// skin.wgsl: the hand under the lace and the bare forearm. (Nails: skin_nail.wgsl. Hairs: skin_hair.wgsl.)
// What the skin is made of: colour and height, worked out from where on the hand a point lies. What lights it: the picture (baked transport, already soft from its way under the skin),
// its mirror image in the thin oil on top, the one lit pixel with its shadows, and whatever comes through the flesh from the other side.
// Folds of the joints, lines of the palm, tendons and veins follow lace-glove-webgpu (MIT, (c) 2026 Maxim Esipov); their light does not.
import { Cam, Scene, PI, sat, lum, octDecode, unpackVtx, vnoise, Surf, surf } from "./lib/core.wgsl";
import { flesh, forearm, shown, downArm, WRIST, ARM } from "./skin_body.wgsl";
import { gauss, bump, softcos, relief3, sheen, fres, glint, through } from "./skin_lib.wgsl";
import { keyUnder } from "./skin_shadow.wgsl";
override GROW: bool = false;                                              // the pipeline used while the glove unfolds: flesh that is not there yet is left out
struct Mat {
  uvLo: vec2f, uvSize: vec2f, restLo: vec4f, restSize: vec4f, infoLo: vec4f, infoSize: vec4f, palmLo: vec4f, palmSize: vec4f, nailLo: vec2f, nailSize: vec2f,
  kind: f32, mm: f32, hand: f32, texel: f32                               // kind: 0 back piece, 1 palm piece, 2 bare arm. mm: millimetres per unit of uv. hand: which way v runs. texel: texels of the lace map per millimetre
}
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> vtx: array<vec4u>;
@group(0) @binding(4) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(5) var picture: texture_2d<f32>;
@group(0) @binding(6) var lin: sampler;
@group(0) @binding(7) var keyShadow: texture_depth_2d;
@group(0) @binding(8) var cmp: sampler_comparison;
@group(1) @binding(0) var<uniform> mat: Mat;
@group(1) @binding(1) var laceMap: texture_2d<f32>;
@group(1) @binding(2) var micro: texture_2d<f32>;
@group(1) @binding(3) var rep: sampler;
@group(1) @binding(4) var<storage, read> under: array<vec4u>;             // skin_flesh.wgsl
@group(1) @binding(5) var<uniform> pose: vec4f;                           // how far the four extensor tendons stand out at this moment
@group(1) @binding(6) var<uniform> parts: vec4f;                          // the three terms of skin, to be shown one by one: light under it, light mirrored on it, light through it. (1, 1, 1) is skin
struct V {
  @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) t: vec3f, @location(3) @interpolate(perspective, centroid) uv: vec4f,          // uv.zw: light from the other side, red and green
  @location(4) @interpolate(perspective, centroid) e: vec3f, @location(5) @interpolate(perspective, centroid) d: vec3f, @location(6) @interpolate(perspective, centroid) tint: vec4f, @location(7) @interpolate(perspective, centroid) gap: vec4f,                                        // tint.w: curvature. gap: from the skin to the cloth over it. gap.w: ripeness
  @location(8) j: vec4f, @location(9) q: vec4f, @location(10) nail: vec4f, @location(11) rest: vec3f
}
fn cloud(p: vec3f) -> f32 { return vnoise(p) * 0.62 + vnoise(p * 2.13 + 7.1) * 0.38 - 0.5; }
@vertex fn vs_main(@location(0) ids: vec2u, @location(1) uv: vec2f, @location(2) flat_: vec2f, @location(3) rest: vec4f, @location(4) info: vec4f, @location(5) palm: vec4f, @location(6) nail: vec2f, @location(7) tan: vec4f) -> V {
  var o: V; let a = unpackVtx(vtx[ids.x]); let b = unpackVtx(vtx[ids.y]); let r = mat.restLo.xyz + rest.xyz * mat.restSize.xyz; let core = rest.w * 25.0; let I = mat.infoLo + info * mat.infoSize; let P = mat.palmLo.xyz + palm.xyz * mat.palmSize.xyz;
  let l = under[ids.x]; let e0 = unpack2x16float(l.x); let e1 = unpack2x16float(l.y); o.e = vec3f(e0, e1.x); o.d = vec3f(e1.y, unpack2x16float(l.z)); o.uv = vec4f(mat.uvLo + uv * mat.uvSize, unpack2x16float(l.w));
  o.n = a.nrm; o.t = octDecode(tan.xy); o.rest = r; o.nail = vec4f(mat.nailLo + nail * mat.nailSize, 0.0, 0.0); o.tint.w = palm.w - 0.5;
  // slow colour: patches of blood, a tan on the back, flushed joints and tips
  let m1 = cloud(r * 0.055); let m2 = cloud(r * 0.21 + 9.0); var c = vec3f(1.0) + vec3f(0.05, -0.13, -0.17) * m1 + vec3f(0.05, -0.11, -0.14) * m2;
  if (mat.kind < 1.5) {
    let q = flesh(a.pos, a.nrm, flat_, core, sc); o.p = q.xyz; o.gap = vec4f(b.pos - a.pos, q.w);
    let tt = I.y; let palmar = smoothstep(1.0, -3.5, I.z); let flush = sat(max(gauss(tt - 1.0, 0.16), max(0.8 * gauss(tt - 2.0, 0.13), 0.7 * gauss(tt, 0.16))) * mix(0.9, 0.5, palmar) + 0.6 * smoothstep(0.02, 0.32, cloud(r * 0.11 + 21.0)));
    c *= mix(vec3f(1.0), vec3f(1.0, 0.70, 0.74), I.x) * mix(vec3f(1.0), vec3f(1.01, 0.86, 0.84), flush * 0.55) * mix(vec3f(0.955, 0.925, 0.90), vec3f(1.0), palmar);
    o.j = I; o.q = vec4f(P, (vnoise(r * 0.45) - 0.5) * 0.045); o.nail.z = (vnoise(r * 0.42) - 0.5) * 1.3; o.nail.w = (vnoise(r * 0.16) - 0.5) * 3.0 + (vnoise(r * 0.6) - 0.5) * 0.8;
  } else {
    // the forearm in its own frame: u runs across it, dn down it from the wrist
    let dn = downArm(r); let q = forearm(a.pos, b.pos, flat_, dn, sc); o.p = q.xyz; o.gap = vec4f(0.0, 0.0, 0.0, q.w);
    let w = r - WRIST; let xa = normalize(vec3f(1.0, 0.0, 0.0) - ARM * ARM.x); let za = normalize(cross(xa, ARM)); let cc = vec2f(dot(w, xa) + 1.0, dot(w, za) - 1.4); let dir = normalize(cc + vec2f(1e-5, 0.0));
    let pd = vec2f(-0.9798, 0.2); let ud = vec2f(pd.y, -pd.x); let u = dot(cc, ud); o.j = vec4f(u, dn, dot(dir, pd), dot(dir, ud));
    o.q = vec4f((vnoise(vec3f(dn * 0.036 + 2.1, u * 0.03, 1.3)) - 0.5) * 6.8 + (vnoise(vec3f(dn * 0.11 + 5.4, u * 0.06, 2.7)) - 0.5) * 2.0, (vnoise(vec3f(dn * 0.042 + 8.7, u * 0.03, 4.1)) - 0.5) * 6.2 + (vnoise(vec3f(dn * 0.12 + 1.9, u * 0.06, 6.3)) - 0.5) * 1.8, 0.55 + 0.45 * smoothstep(0.25, 0.78, vnoise(vec3f(dn * 0.032 + 3.0, u * 0.04, 9.2))), 0.0);
    c *= mix(vec3f(0.95, 0.905, 0.875), vec3f(1.0), smoothstep(-0.5, 0.6, o.j.z));
  }
  o.tint = vec4f(c, o.tint.w); o.clip = cam.vp * vec4f(o.p, 1.0); return o;
}
struct Skin { h: f32, col: vec3f, lines: f32 }                            // height (mm), colour factor, share of fine lines
// folds of the joints, wrinkles over the knuckles, lines of the palm, the soft rim round the nails, tendons and veins of the back of the hand
fn hand(i: V) -> Skin {
  let tt = i.j.y; let sx = i.j.w; let dz = i.j.z; let fine = vnoise(i.rest * 1.7) - 0.5; let palmar = smoothstep(1.0, -3.5, dz); let back = smoothstep(0.5, 4.5, dz);
  let q = tt + i.q.w + fine * 0.014 + 0.00024 * sx * sx;
  let fold = palmar * (0.7 * gauss(q - 0.985, 0.022) + 0.5 * gauss(q - 1.035, 0.018) + 0.6 * gauss(q - 2.0, 0.024) + 0.3 * gauss(q - 2.045, 0.018) + 0.45 * gauss(q - 0.42, 0.022));
  // over a joint the skin lies in an oval of loose folds
  let up = step(1.5, tt); let sy = (tt - 1.0 - up) * (26.0 - 1.5 * up); let size = 1.0 - 0.28 * up; let on = smoothstep(0.35, 0.6, tt); let ov = length(vec2f(sx * 0.27, sy)) * sign(sy);
  let win = exp(-pow(abs(ov) / (4.0 * size), 2.4)) * smoothstep(0.15, 0.7, abs(ov)) * smoothstep(8.0, 4.5, abs(sx)) * back * on; var ruck = 0.0;
  if (win > 0.01) { let osc = 1.0 - abs(2.0 * fract(ov / (1.05 * size) + (i.nail.z + fine * 0.8) * 0.6) - 1.0); ruck = win * smoothstep(0.42, 1.0, osc) * smoothstep(0.18, 0.60, vnoise(vec3f(sx * 0.17, sy * 0.55, 7.0 + floor(tt)))); }
  let hatch = 1.0 - abs(2.0 * vnoise(vec3f(sx * 0.30 + 11.0, sy * 1.25 + dz * 0.25, tt * 3.0)) - 1.0); let lines = on * smoothstep(-4.0, 1.0, dz) * smoothstep(0.62, 1.0, hatch) * smoothstep(2.75, 2.45, tt);
  // round the ball of the thumb, and twice across
  let P = i.q.xyz; let w = i.nail.w; let flat_ = smoothstep(-1.0, -7.0, P.z) * smoothstep(0.45, 0.10, tt);
  let k1 = P.x - ((P.y - 14.0) * (P.y - 14.0) / 2116.0) * 30.0 + w; let k2 = P.y - 60.0 + pow(sat((30.0 - P.x) / 56.0), 1.3) * 24.0 + w; let k3 = P.y - 58.0 - pow(sat((P.x + 40.0) / 52.0), 1.8) * 22.0 + w;
  let pl = flat_ * max(gauss(k1 * 0.8, 0.85) * smoothstep(-4.0, 10.0, P.y) * smoothstep(64.0, 54.0, P.y), max(gauss(k2 * 0.9, 0.75) * smoothstep(-28.0, -16.0, P.x), gauss(k3 * 0.9, 0.80) * smoothstep(14.0, 4.0, P.x)));
  let wide = flat_ * max(gauss(k1 * 0.8, 3.4), max(gauss(k2 * 0.9, 2.8), gauss(k3 * 0.9, 2.8))) * 0.5; let crease = sat(fold + ruck * 0.9 + 0.85 * pl);
  // the plate of the nail lies in a groove, and the skin swells round it
  let e = abs(i.nail.x); let base = 0.21 * pow(min(e, 1.2), 2.3); let y = i.nail.y;
  let groove = max(gauss(e - 1.03, 0.055) * smoothstep(0.02, 0.18, y) * smoothstep(0.80, 0.60, y), gauss(y - base + 0.012, 0.024) * smoothstep(1.1, 0.95, e));
  let roll = max(gauss(e - 1.17, 0.11) * smoothstep(0.0, 0.2, y) * smoothstep(0.85, 0.6, y), gauss(y - base + 0.065, 0.045) * smoothstep(1.2, 0.9, e));
  // extensor tendons fan out from the wrist to the knuckles and rise when a finger stretches
  let bk = smoothstep(1.0, 6.0, P.z) * smoothstep(0.25, -0.05, tt); let e1 = vec2f(13.5, 75.0); let e2 = vec2f(0.5, 82.0); let e3 = vec2f(-10.0, 76.0); let e4 = vec2f(-19.0, 64.5);
  let dl = vec4f((P.x - 11.0) * e1.y - (P.y - 8.0) * e1.x, (P.x - 3.5) * e2.y - (P.y - 5.0) * e2.x, (P.x + 5.0) * e3.y - (P.y - 5.0) * e3.x, (P.x + 12.5) * e4.y - (P.y - 7.0) * e4.x) / vec4f(76.2, 82.0, 76.7, 67.2);
  let tr = exp(-dl * dl / 3.4) * pose; let tend = bk * (tr.x + tr.y + tr.z + tr.w) * smoothstep(4.0, 22.0, P.y) * smoothstep(86.0, 66.0, P.y);
  let vw = w * 3.2 + fine * 1.5; let vein = bk * max(gauss(P.x + 13.0 - 0.10 * P.y + vw, 1.5) * smoothstep(8.0, 20.0, P.y), max(gauss(P.x - 9.5 + 0.12 * (P.y - 40.0) - vw, 1.4) * smoothstep(74.0, 60.0, P.y), 0.8 * gauss(P.y - 46.0 - 0.7 * P.x + vw, 1.3) * smoothstep(-16.0, -10.0, P.x) * smoothstep(12.0, 6.0, P.x)));
  let col = (1.0 - vec3f(0.14, 0.25, 0.27) * crease) * (1.0 - vec3f(0.20, 0.32, 0.33) * groove) * (1.0 - vec3f(0.03, 0.07, 0.08) * lines) * (1.0 - vec3f(0.02, 0.06, 0.07) * wide) * (1.0 - vec3f(0.13, 0.05, 0.02) * vein) * (1.0 + vec3f(0.03, 0.05, 0.045) * tend);
  return Skin(-0.12 * crease - 0.11 * wide - 0.022 * lines + 0.10 * roll - 0.16 * groove + 0.85 * tend + 0.10 * vein, col, lines);
}
// the bare forearm: tendons of the inner wrist, the edge of the ulna, veins
fn fore(i: V) -> Skin {
  let u = i.j.x; let dn = i.j.y; let volar = smoothstep(-0.22, 0.48, i.j.z); let dorsal = smoothstep(0.05, 0.60, -i.j.z); let far = smoothstep(138.0, 28.0, dn);
  let tend = volar * far * (0.70 * gauss(u - 11.2 + 0.022 * (dn - 35.0), 3.6) + 0.72 * gauss(u - 1.5 + 0.014 * (dn - 35.0), 3.3) + 0.62 * gauss(u + 7.2 - 0.012 * (dn - 35.0), 3.5)) - 0.13 * volar * (gauss(u - 6.2, 3.2) + 0.7 * gauss(u + 3.0, 3.0)) * far;
  let bone = 0.12 * gauss(i.j.w - 0.96, 0.50) * smoothstep(160.0, 22.0, dn) + dorsal * far * (0.06 * gauss(u - 7.5, 6.5) + 0.05 * gauss(u + 6.5, 7.0));
  let vm = gauss(u - 3.2 - 0.022 * (dn - 55.0) + i.q.y * 0.62, 1.85) * smoothstep(18.0, 36.0, dn) * smoothstep(165.0, 85.0, dn); let vu = gauss(u - 14.2 + 0.042 * (dn - 38.0) + i.q.x * 0.55, 1.85) * smoothstep(18.0, 36.0, dn) * smoothstep(165.0, 82.0, dn);
  let vr = gauss(u + 8.2 - 0.075 * max(dn - 34.0, 0.0) - i.q.x * 0.52, 1.65) * smoothstep(22.0, 42.0, dn) * smoothstep(120.0, 72.0, dn); let vd = gauss(u + 2.5 - 0.040 * (dn - 48.0) + i.q.x * 0.65, 1.75) * smoothstep(22.0, 45.0, dn) * smoothstep(155.0, 82.0, dn);
  let vein = i.q.z * (volar * max(vm, max(0.88 * vu, 0.72 * vr)) + dorsal * 0.65 * vd);
  return Skin(0.38 * tend + bone + 0.085 * vein, (1.0 - vec3f(0.13, 0.045, 0.02) * vein) * (1.0 + vec3f(0.02, 0.028, 0.026) * sat(tend)), 0.0);
}
@fragment fn fs_main(i: V) -> Surf {
  if (GROW) { if (i.gap.w < 0.01 && mat.kind < 1.5) { discard; } }
  let gloved = mat.kind < 1.5; let eye = cam.eye - i.p; let v = normalize(eye); let n0 = normalize(i.n); let T = normalize(i.t - n0 * dot(i.t, n0)); let B = cross(n0, T) * mat.hand;
  // ---- the thing itself: height, tilt, colour
  let muv = i.uv.xy * mat.mm / 26.0; let m = textureSample(micro, rep, muv).rgb * 2.0 - 1.0; let m2 = textureSample(micro, rep, muv.yx * vec2f(2.7, -2.7) + 0.37).rgb * 2.0 - 1.0;
  var s: Skin; if (gloved) { s = hand(i); } else { s = fore(i); }
  let nb = bump(i.p, n0, s.h); let n = normalize(nb + (T * m.x + B * m.y) * 0.23 + (T * m2.y - B * m2.x) * 0.15);
  let alb = vec3f(0.79, 0.475, 0.355) * i.tint.rgb * s.col * (1.0 + vec3f(0.06, 0.11, 0.13) * m.z + vec3f(0.03, 0.055, 0.065) * m2.z);
  // ---- the lace over it. Its threads lie a little above the skin; their shadow falls where the light comes from. The bake knows how much the cloth takes away in all, not where: so this has mean 1. (fw: millimetres per pixel. What is finer than a pixel must not be sampled.) A third of the light goes through the yarn itself
  var veil = vec3f(1.0); var open = 1.0; let fw = max(length(dpdx(i.uv.xy)), length(dpdy(i.uv.xy))) * mat.mm; let ld = length(i.d); let l = i.d / max(ld, 1e-6);
  if (gloved && sc.picOn > 0.0) {
    let one = sat(ld / max(lum(i.e), 1e-6)); let up = max(dot(i.gap.xyz, n0), 0.15); let off = l * (up / max(dot(l, n0), 0.30)) - i.gap.xyz; let uv = i.uv.xy + vec2f(dot(off, T), dot(off, B)) * smoothstep(0.02, 0.2, dot(l, n0)) / mat.mm;
    let soft = up * sqrt(2.0 - 2.0 * min(one, 0.995)) * 1.5; let mean = textureSampleLevel(laceMap, rep, i.uv.xy, log2(max(2.6, 2.0 * fw) * mat.texel)).r; let a = textureSampleLevel(laceMap, rep, uv, log2(max(max(soft + 0.18, fw) * mat.texel, 1.0))).r; let b = textureSampleLevel(laceMap, rep, uv, log2(max(max(soft + 1.10, fw) * mat.texel, 1.0))).r;
    let k = 0.65; open = 1.0 - k * mean; veil = (1.0 - k * vec3f(mix(b, a, 0.15), mix(b, a, 0.65), a)) / open;
  }
  // ---- the light of the picture, from under the skin and from the other side of it
  var c = alb * (i.e * relief3(n0, n, i.e, i.d) * veil * parts.x + vec3f(i.uv.zw, 0.0) * parts.z);
  // ---- its mirror image in the oil
  let oil = (0.80 + 0.45 * m.z + 0.25 * m2.z) * mix(1.0, 0.75, s.lines); let r = reflect(-v, n); let nv = max(dot(n, v), 0.0);
  if (sc.picOn > 0.0) {
    let wide = sheen(i.p, r, 0.34, sc, picture, lin); let near = sheen(i.p, r, 0.12, sc, picture, lin); let mul = lamp[181].rgb * sc.picOn;
    let seen = sat(lum(i.e) / max(lum(wide * mul) * 0.22, 1e-5));                             // where fingers stand between skin and glass, there is no mirror image either
    c += (near * 0.55 * fres(0.028, nv, 0.30) + wide * 0.35 * fres(0.028, nv, 0.50)) * mul * oil * seen * open * parts.y;
  }
  // ---- the one lit pixel
  if (sc.key.w > 0.0) {
    let k = vec3f(sc.key.xy, sc.pane.z) - i.p; let r2 = dot(k, k) + sc.key.z * sc.key.z; let d = k / sqrt(r2); let K = sc.keyCol.rgb * sc.key.w * max(d.z, 0.0) / r2; let nl = dot(n0, d);
    var T3 = vec3f(1.0);
    if (gloved) {
      let up = max(dot(i.gap.xyz, n0), 0.15); let off = d * (up / max(nl, 0.12)) - i.gap.xyz; let uv = i.uv.xy + vec2f(dot(off, T), dot(off, B)) * smoothstep(0.0, 0.12, nl) / mat.mm;
      let a = textureSampleLevel(laceMap, rep, uv, log2(max(max(0.20, fw) * mat.texel, 1.0))).r; let b = textureSampleLevel(laceMap, rep, uv, log2(max(max(1.10, fw) * mat.texel, 1.0))).r; T3 = 1.0 - 0.92 * vec3f(mix(b, a, 0.15), mix(b, a, 0.65), a) + 0.28 * b;
    }
    let w = clamp(vec3f(1.5, 0.55, 0.25) * (2.0 * max(i.tint.w, 0.0) + 0.03), vec3f(0.02), vec3f(0.45)); let u = keyUnder(i.p, n0, 0.0, sc, keyShadow, cmp); let tilt = dot(n - n0, d) * vec3f(0.62, 0.85, 1.0);
    c += alb * K * (softcos(vec3f(nl) + tilt, w) * u.seen * T3 + through(u.way) * max(-nl, 0.0) * 0.9);
    c += K * glint(n, v, d, 0.09, 0.25, 0.028) * oil * u.seen.g * T3.g;
  }
  return surf(max(c, vec3f(0.0)) * select(i.gap.w, shown(i.gap.w), gloved), 1.0, i.p, cam.eye, cam.fwd, 1.0);
}
