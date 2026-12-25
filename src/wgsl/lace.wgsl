// lace.wgsl: glove, folds of spare net, wrist band, ruffle. One fragment shader for all cloth.
// A thread reflects about 65 % of the light and lets 35 % through (the numbers of the light bake), so every point has two lamps: the light on the side we see and the light on the other.
import { Cam, Scene, Vtx, PI, sat, lum, octDecode, unpackVtx, unpackLit, relief, flatVtx, unfold, unfoldAt, Surf } from "./lib/core.wgsl";
import { THREAD, LIFT, Field, spline, runs, grain2, spun, wool, onward, limb, comes, BAND, RUFFLE, FOLD } from "./lace_yarn.wgsl";
import { keyVisible } from "./skin_shadow.wgsl";
struct Mat {
  uvLo: vec2f, uvSize: vec2f, size: vec2f, mm: vec2f,                    // size: texels of the map. mm: millimetres of cloth per unit of uv
  kind: f32, wide: f32, flatZ: f32, proud: f32,                           // 0 back piece, 1 palm piece, 2 fold, 3 ruffle, 4 band. wide: mip level with texels of ~0.9 mm. flatZ: depth under the lamp face when it lies flat. proud: how far cords stand out
  row: u32, back: u32, base: u32, flesh: u32, flat_: vec4f                  // rows of `lit` for the two sides, first vertex, the 2 x 2 of uv -> pane
}
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> vtx: array<vec4u>;
@group(0) @binding(3) var<storage, read> lit: array<vec4u>;
@group(0) @binding(4) var lin: sampler;
@group(0) @binding(5) var keyShadow: texture_depth_2d;
@group(0) @binding(6) var cmp: sampler_comparison;
@group(0) @binding(7) var fluence: texture_2d<f32>;
@group(1) @binding(0) var<uniform> mat: Mat;
@group(1) @binding(1) var laceMap: texture_2d<f32>;
@group(1) @binding(2) var aniso: sampler;
@group(1) @binding(3) var<storage, read> order: array<u32>;
@group(1) @binding(4) var texels: sampler;                                  // plain linear: for textureGather
@group(1) @binding(5) var<storage, read> fleshOf: array<u32>;       // which point of the skin lies under a point of the glove
@group(1) @binding(6) var<storage, read> under: array<vec4u>;       // the light that comes out of the skin there (skin_flesh.wgsl)
struct V {
  @builtin(position) clip: vec4f, @location(0) @interpolate(perspective, centroid) p: vec3f, @location(1) @interpolate(perspective, centroid) n: vec3f, @location(2) @interpolate(perspective, centroid) t: vec3f, @location(3) @interpolate(perspective, centroid) uv: vec2f,
  @location(4) @interpolate(perspective, centroid) e0: vec3f, @location(5) @interpolate(perspective, centroid) d0: vec3f, @location(6) @interpolate(perspective, centroid) e1: vec3f, @location(7) @interpolate(perspective, centroid) d1: vec3f, @location(8) @interpolate(perspective, centroid) st: vec2f      // light on the outer (0) and inner (1) side. st: how far it has left the glass, how much of it is there
}
fn lights(v: V, i: u32, w: f32) -> V { var o = v; let a = unpackLit(lit[mat.row + i]); let b = unpackLit(lit[mat.back + i]); o.e0 = a.e * w; o.d0 = a.d * w; o.e1 = b.e * w; o.d1 = b.d * w; return o; }
fn arcZ(y: f32, m: f32) -> f32 { return -14.0 * sin(PI * unfoldAt(y, m)) * (0.4 + 0.6 * sat((y + 85.0) / 210.0)); }                  // the last term of unfold(), needed for its slope
@vertex fn vs_main(@location(0) vid: u32, @location(1) uv: vec2f, @location(2) tan: vec2f, @location(3) flat_: vec2f) -> V {
  var o: V; let q = unpackVtx(vtx[vid]); let r = vid - mat.base; o.uv = mat.uvLo + uv * mat.uvSize; o.p = q.pos; o.n = q.nrm; o.t = octDecode(tan); o.st = vec2f(1.0); var w = 1.0;
  if (sc.morph < 1.0) {
    if (mat.kind < 1.5) {                                                 // the two pattern pieces: normal and thread direction of the half-unfolded sheet, from the slope of unfold()
      let f = flatVtx(flat_, sc.pane, sc.pane.z - mat.flatZ); let e = unfoldAt(f.y, sc.morph); let h = 2.0;
      let g = (q.pos - f) * (unfoldAt(f.y + h, sc.morph) - unfoldAt(f.y - h, sc.morph)) / (2.0 * h) + vec3f(0.0, 0.0, (arcZ(f.y + h, sc.morph) - arcZ(f.y - h, sc.morph)) / (2.0 * h));
      let fu = vec3f(mat.flat_.x, mat.flat_.z, 0.0); let fv = vec3f(-mat.flat_.y, -mat.flat_.w, 0.0);
      let u = mix(fu, o.t, e) + fu.y * g; let v = mix(fv, cross(q.nrm, o.t), e) + fv.y * g; let n = cross(u, v);
      o.n = normalize(n + q.nrm * 0.02); o.t = normalize(u); o.p = unfold(f, q.pos, sc.morph); o.st.x = e; w = smoothstep(0.0, 0.6, e);
    } else if (mat.kind < 2.5) {                                          // spare net rises out of the palm
      let g = comes(sc.morph, FOLD.x, FOLD.y); let j = r % 18u; let a = unpackVtx(vtx[vid - j]).pos; let b = unpackVtx(vtx[vid - j + 17u]).pos; o.p = mix(mix(a, b, f32(j) / 17.0), q.pos, g); o.st.y = sat(g * 3.0);
    } else {                                                              // the elastic is first a thread round the wrist, then a band
      let g = comes(sc.morph, BAND.x, BAND.y); o.p = mix(unpackVtx(vtx[mat.base + 5u * 841u + r % 841u]).pos, q.pos, g); o.uv.y = mix(0.5, o.uv.y, g); o.st.y = sat(g * 8.0);
    }
  }
  o = lights(o, r, w);
  if (mat.flesh > 0u) {                                                 // the bake knows no light that wanders through flesh. Where the cloth is dense (the fingertips) it would stay black over a glowing finger
    let l = under[fleshOf[r]]; let thru = unpack2x16float(l.w); o.e1 = max(o.e1, vec3f(0.79, 0.475, 0.355) * (vec3f(unpack2x16float(l.x), unpack2x16float(l.y).x) + vec3f(thru, 0.0)) * w);
  }
  o.clip = cam.vp * vec4f(o.p, 1.0); return o;
}
// the ruffle: a strip of 1200 x 31 quads, drawn as 1200 small patches from far to near (order). It has no vertex data of its own, only its place in the grid
const NC: u32 = 1201u; const NR: u32 = 32u; const PW: u32 = 8u; const PH: u32 = 4u; const PC: u32 = 150u;
fn ruf(r: u32, c: u32) -> Vtx { return unpackVtx(vtx[mat.base + r * NC + c]); }
@vertex fn vs_ruffle(@builtin(vertex_index) k: u32, @builtin(instance_index) q: u32) -> V {
  var o: V; let id = order[q]; let c = min((id % PC) * PW + k % (PW + 1u), NC - 1u); let row = min((id / PC) * PH + k / (PW + 1u), NR - 1u);
  let g = comes(sc.morph, RUFFLE.x, RUFFLE.y); let at = max(f32(row) - (1.0 - g) * 31.0, 0.0); let r = min(u32(at), NR - 2u); let f = at - f32(r);      // it is pulled out from under the band, hem first
  let a = ruf(r, c); let b = ruf(r + 1u, c); let cl = select(c - 1u, NC - 2u, c == 0u); let cr = select(c + 1u, 1u, c == NC - 1u);
  o.p = mix(a.pos, b.pos, f); o.n = -normalize(mix(a.nrm, b.nrm, f)); o.t = normalize(mix(ruf(r, cr).pos - ruf(r, cl).pos, ruf(r + 1u, cr).pos - ruf(r + 1u, cl).pos, f));      // stored normals look inwards
  o.uv = mat.uvLo + mat.uvSize * vec2f(f32(c) / f32(NC - 1u), f32(row) / f32(NR - 1u)); o.st = vec2f(1.0, sat(g * 4.0)); o = lights(o, (r + u32(f + 0.5)) * NC + c, 1.0);
  o.clip = cam.vp * vec4f(o.p, 1.0); let hid = 2.5 * (1.0 - smoothstep(1.5, 4.0, at)); if (hid > 0.0) { let z = cam.vp * vec4f(o.p + normalize(o.p - cam.eye) * hid, 1.0); o.clip.z = z.z / z.w * o.clip.w; }      // gathers under the band never poke through it
  return o;
}
fn map(uv: vec2f, lod: f32) -> vec2f { return textureSampleLevel(laceMap, aniso, uv, lod).rg; }
@fragment fn fs_main(i: V) -> Surf {
  let eye = cam.eye - i.p; let v = normalize(eye); let n0 = normalize(i.n); let side = select(-1.0, 1.0, dot(n0, v) >= 0.0); let N = n0 * side; let ndv = abs(dot(n0, v));
  let T = normalize(i.t - n0 * dot(i.t, n0)); let B = cross(n0, T); let tmm = mat.mm.x / mat.size.x;                              // tmm: millimetres per texel
  // ---- how large is this pixel on the cloth? The two axes of its footprint, in texels
  let gx = dpdx(i.uv); let gy = dpdy(i.uv); let jx = gx * mat.size; let jy = gy * mat.size; let ja = dot(jx, jx); let jb = dot(jy, jy); let jc = dot(jx, jy);
  let js = sqrt(0.25 * (ja - jb) * (ja - jb) + jc * jc); let major = sqrt(0.5 * (ja + jb) + js); let minor = sqrt(max(0.5 * (ja + jb) - js, 1e-6)); let pmm = minor * tmm;
  let c0 = textureSample(laceMap, aniso, i.uv).rg; let w = map(i.uv, max(mat.wide, log2(max(major, 1e-3)) + 1.0));                          // the thread, and the cloth round it (a net cell or more)
  let near_ = 1.0 - smoothstep(0.45, 0.85, minor);
  var cv = c0.r; var hv = c0.g; var sr: vec2f; var sg: vec2f; var yarn = 0.0; var body = c0.r; var uv = i.uv;
  if (near_ > 0.0) {
    // close: the map is coarser than the pixels. Rebuild a smooth surface from 4 x 4 texels and spin fibres on it
    let lift = clamp((c0.g - 0.25) * LIFT * mat.proud, 0.0, 0.4); uv += vec2f(dot(v, T), dot(v, B)) * side * lift / max(ndv, 0.35) / mat.mm;       // raised threads hide what lies behind them
    let x = uv * mat.size - 0.5; let k = floor(x); let f = x - k; let o = k / mat.size; let q = 2.0 / mat.size;
    let R = spline(textureGather(0, laceMap, texels, o), textureGather(0, laceMap, texels, o + vec2f(q.x, 0.0)), textureGather(0, laceMap, texels, o + vec2f(0.0, q.y)), textureGather(0, laceMap, texels, o + q), f);
    let G = spline(textureGather(1, laceMap, texels, o), textureGather(1, laceMap, texels, o + vec2f(q.x, 0.0)), textureGather(1, laceMap, texels, o + vec2f(0.0, q.y)), textureGather(1, laceMap, texels, o + q), f);
    let mm = uv * mat.mm; let a = runs(Field(R.v + G.v, R.g + G.g, R.h + G.h), 1.5) + 0.42;                                    // the fibres lie at an angle to the yarn: it is twisted
    yarn = spun(mm, a, vec2f(2.2, 9.0)) * 0.62 * smoothstep(0.075, 0.040, pmm) + spun(mm + 31.0, a, vec2f(4.5, 21.0)) * 0.50 * smoothstep(0.034, 0.016, pmm);
    let fuzz = (grain2(mm * 7.0) - 0.5) * 0.16 * smoothstep(0.10, 0.05, pmm) + (grain2(mm * 17.0 + 5.0) - 0.5) * 0.22 * smoothstep(0.045, 0.02, pmm);
    let edge = R.v - 0.18 * (R.h.x + R.h.y) + fuzz + yarn * 0.08; let s = max(0.13, 0.30 * minor);
    body = mix(c0.r, edge, near_); cv = mix(c0.r, smoothstep(0.5 - s, 0.5 + s, edge), near_); hv = mix(c0.g, G.v, near_); sr = R.g; sg = G.g;
  } else {
    let s = max(1.0, 0.5 * minor); let q = s / mat.size; let l = textureSampleGrad(laceMap, aniso, uv - vec2f(q.x, 0.0), gx, gy).rg; let r = textureSampleGrad(laceMap, aniso, uv + vec2f(q.x, 0.0), gx, gy).rg;
    let u = textureSampleGrad(laceMap, aniso, uv - vec2f(0.0, q.y), gx, gy).rg; let d = textureSampleGrad(laceMap, aniso, uv + vec2f(0.0, q.y), gx, gy).rg;
    sr = vec2f(r.x - l.x, d.x - u.x) / (2.0 * s); sg = vec2f(r.y - l.y, d.y - u.y) / (2.0 * s);
  }
  // ---- what is it: open net, woven petal or corded outline
  let cord = smoothstep(0.64, 0.80, hv); let mid = mix(hv, w.g, 0.5); let petal = smoothstep(0.335, 0.42, mid) * (1.0 - cord) * step(mat.kind, 3.5); let thick = smoothstep(0.30, 0.85, hv);
  // ---- cover. Petals are rows of thread with air between them; from afar the net is a veil and must not beat against the pixels
  let cell = 0.80 / max(pmm, 1e-4); cv = mix(w.r, cv, max(smoothstep(1.7, 3.1, cell), thick));
  let rows = smoothstep(4.5, 11.0, 0.36 / max(pmm, 1e-4)); cv = mix(cv, sat(w.r * mix(1.0, 0.84, rows) + (body - w.r) * mix(1.0, 2.4, rows)), petal);                 // rows are .36 mm apart: they open when they are wide enough to be seen
  let rope = smoothstep(0.885, 0.935, hv) * step(mat.kind, 2.5); var wavy = vec2f(0.0); var lump = 0.5;                                               // the seam: a roll of crumpled net
  if (rope > 0.01) { let q = uv * mat.mm; let o = max(0.04, pmm * 0.5); lump = wool(q, pmm); wavy = vec2f(wool(q + vec2f(o, 0.0), pmm) - lump, wool(q + vec2f(0.0, o), pmm) - lump) / o * 0.17 * rope; cv *= 1.0 - rope * 0.45 * smoothstep(0.44, 0.24, lump); }
  let here = smoothstep(0.03, 0.14, w.r); let path = min(1.0 / max(ndv, 0.09), 9.0) - 1.0;                                      // seen edge-on, rows of thread line up and close the holes
  let shut = (1.0 - pow(1.0 - sat(w.r * 0.58), path * mix(0.35, 1.25, smoothstep(0.42, 0.12, ndv)))) * here;
  let cover = 1.0 - (1.0 - cv) * (1.0 - shut * mix(0.75, 1.0, grain2(uv * mat.mm * 1.7))); let alpha = cover * i.st.y;
  if (alpha < 0.004) { discard; }
  // ---- shape: cords stand proud on the outer side only, but a thread is round from both
  let proud = LIFT * mat.proud * select(0.35, 1.0, side > 0.0); let slope = (sg * proud + sr * 0.15) / tmm + wavy; let n = normalize(N - T * slope.x - B * slope.y);
  let R = mix(0.57, 0.74, thick); let Th = mix(0.41, 0.23, thick); let crest = clamp((hv - w.g) * 1.1 + (cv - w.r) * 0.10, -0.30, mix(0.05, 0.20, near_)) * (1.0 - rope) + rope * (lump - 0.52) * 0.8;
  let eS = select(i.e1, i.e0, side > 0.0); let dS = select(i.d1, i.d0, side > 0.0); let eO = select(i.e0, i.e1, side > 0.0); let dO = select(i.d0, i.d1, side > 0.0);
  let fS = sat(length(dS) / max(lum(eS), 1e-6)); let fO = sat(length(dO) / max(lum(eO), 1e-6)); let lS = normalize(dS + N * 1e-5); let lO = normalize(dO - N * 1e-5);
  // light of the screen. A tall neighbour stands in its way: one look towards the middle of the light
  let ts = vec2f(dot(lS, T), dot(lS, B)); let up = map(uv + ts / max(dot(lS, N), 0.30) * 0.17 / mat.mm, max(log2(max(minor, 1e-3)), 0.7)).g;
  let round_ = mix(0.65, 0.35, near_); let dim = mix(1.0, limb(N, lS, v), fS * round_) * (1.0 - 0.55 * fS * smoothstep(0.08, 0.42, up - hv) * select(0.4, 1.0, side > 0.0));
  var c = eS * R * relief(N, n, eS, dS) * dim * (1.0 + crest) + eO * Th * mix(1.0, onward(-dot(lO, v)), fO);
  // the one lit pixel, for every fragment, on both sides
  if (sc.key.w > 0.0) {
    let l = vec3f(sc.key.xy, sc.pane.z) - i.p; let r2 = dot(l, l) + sc.key.z * sc.key.z; let d = l / sqrt(r2); let s = dot(N, d);
    let e = sc.keyCol.rgb * (max(d.z, 0.0) / r2 * sc.key.w * keyVisible(i.p, n0, sc, keyShadow, cmp));
    let h = vec2f(dot(d, T), dot(d, B)); let hl = max(length(h), 1e-3); let rise = max(s, 0.02) / hl; let reach = clamp(0.30 / rise, 0.15, 1.6); var sh = 0.0;      // rise: how steeply the light climbs. reach: how far the shadow of a cord falls
    if (s > 0.0 && sc.inGlass <= 0.0) { for (var k = 0; k < 3; k++) { let q = reach * (0.16 + 0.42 * f32(k)); let g = map(uv + h / hl * q / mat.mm, max(log2(max(minor, q * 0.35 / tmm)), 0.0)).g; sh = max(sh, smoothstep(0.02, 0.11, (g - hv) * LIFT * mat.proud - q * rise)); } }
    c += e * (R * max(dot(n, d), 0.0) * mix(1.0, limb(N, d, v), round_) * smoothstep(-0.12, 0.10, s) * (1.0 - 0.85 * sh * select(0.3, 1.0, side > 0.0)) + Th * max(-s, 0.0) * onward(-dot(d, v)));
  }
  // light that runs inside the glass, while the cloth still lies on it: it comes from the side, from the one pixel, thread after thread. What a thread catches is what arrives on the lamp's side of it
  if (sc.inGlass > 0.0) {
    let z = sc.pane.z - i.p.z; let to = sc.key.xy - i.p.xy; let l = vec3f(to / max(length(to), 0.05), 0.0); let q = (i.p.xy + l.xy * max(sc.win.z * 0.006, 0.08) - sc.win.xy) / sc.win.z;
    let on = sc.inGlass * exp(-max(z - 0.4, 0.0) * 1.6) * smoothstep(1.0, 0.97, max(abs(q.x), abs(q.y)));                     // the piece that touches the glass gets more of it than the piece behind
    if (on > 1e-4) { let k = dot(n, l); let up_ = abs(n.z); let face = max((k * 0.95 + up_ * 0.26 + 0.05) / 1.05, 0.0);
      c += textureSampleLevel(fluence, lin, q * vec2f(0.5, -0.5) + 0.5, 0.0).rgb * on * (face * sqrt(face) * 1.2 + 0.07 + 0.22 * max(-k, 0.0) * up_) * (1.0 + crest * 1.5) * mix(0.8, 1.15, thick); }
  }
  c *= THREAD * (1.0 + yarn * 0.34 * near_) * mix(1.0, 0.94 + 0.12 * grain2(uv * mat.mm * 0.9 + 3.0), here);
  let far = dot(i.p - cam.eye, cam.fwd); return Surf(vec4f(c, alpha), vec4f(far * smoothstep(0.0, 0.12, alpha), 0.0, 0.0, alpha));
}
