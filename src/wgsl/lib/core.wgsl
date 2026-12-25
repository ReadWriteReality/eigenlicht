// core.wgsl: what every shader shares. Structures, unpacking, light. No bindings here.
export const PI: f32 = 3.14159265;
export struct Cam { vp: mat4x4f, eye: vec3f, fovy: f32, fwd: vec3f, focus: f32, right: vec3f, aperture: f32, up: vec3f, aspect: f32, res: vec2f, near: f32, isEye: f32 }
export struct Scene {
  time: f32, morph: f32, skinOn: f32, glassOn: f32,        // morph: 0 = the glove lies flat in the glass, 1 = worn
  pane: vec4f,                                              // half width, half height, z of the lamp face, thickness
  key: vec4f,                                               // the one lit pixel: x, y on the pane, radius (mm), on (0..1)
  keyCol: vec4f,                                            // its radiance times area / pi, rgb. w: how much indirect light it gets from the bake
  flatD: vec4f, flatDt: vec4f, flatP: vec4f, flatPt: vec4f, // uv -> pane for the two flat pieces: 2x2 rows; offset, size in mm
  picOn: f32, exposure: f32, closed: f32, spare: f32,       // picOn: how much of the pane's light is the picture
  tendons: vec4f,
  win: vec4f,                                               // the square of the pane the air solver covers: centre x, y (mm), half size (mm), 1 = it lies ON the pane (macro), 0 = it is the screen
  inGlass: f32, haze: f32, macro_: f32, sub_: f32,          // inGlass: how much light running inside the glass the flat lace catches. haze: strength of the lit air. macro_: weight of the macro stage. sub_: spacing of the three sub-lamps (mm)
}
export fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
export fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
export fn octDecode(e0: vec2f) -> vec3f {
  var n = vec3f(e0, 1.0 - abs(e0.x) - abs(e0.y)); let t = max(-n.z, 0.0);
  n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n);
}
export fn octEncode(n0: vec3f) -> vec2f {
  let n = n0 / (abs(n0.x) + abs(n0.y) + abs(n0.z)); let s = select(vec2f(-1.0), vec2f(1.0), n.xy >= vec2f(0.0));
  return select(n.xy, (vec2f(1.0) - abs(n.yx)) * s, n.z < 0.0);
}
export struct Vtx { pos: vec3f, nrm: vec3f }
export fn unpackVtx(w: vec4u) -> Vtx { return Vtx(vec3f(bitcast<f32>(w.x), bitcast<f32>(w.y), bitcast<f32>(w.z)), octDecode(unpack2x16snorm(w.w))); }
// light on one side of a vertex: e = radiance a white surface would send out (E/pi), d = first moment of the direct light
export struct Lit { e: vec3f, d: vec3f }
export fn unpackLit(w: vec4u) -> Lit { let a = unpack2x16float(w.x); let b = unpack2x16float(w.y); let c = unpack2x16float(w.z); return Lit(vec3f(a, b.x), vec3f(b.y, c)); }
export fn hash31(p: vec3f) -> f32 { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.x + q.y) * q.z); }
export fn vnoise(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  let a = mix(mix(hash31(i), hash31(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(hash31(i + vec3f(0.0, 1.0, 0.0)), hash31(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y);
  let b = mix(mix(hash31(i + vec3f(0.0, 0.0, 1.0)), hash31(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(hash31(i + vec3f(0.0, 1.0, 1.0)), hash31(i + vec3f(1.0, 1.0, 1.0)), u.x), u.y);
  return mix(a, b, u.z);
}
// relief: how a tilted normal n changes diffuse light whose first moment is d (n0 = the smooth normal the bake used)
export fn relief(n0: vec3f, n: vec3f, e: vec3f, d: vec3f) -> f32 {
  let l = length(d); let dir = d / max(l, 1e-6); let focus = sat(l / max(lum(e), 1e-6));      // 1 = one lamp, 0 = light from everywhere
  let a = max(dot(n0, dir), 0.0) + 0.35; let b = max(dot(n, dir), 0.0) + 0.35; return mix(1.0, b / a, focus);
}
export fn ggx(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-7); }
export fn vis(nv: f32, nl: f32, a: f32) -> f32 { let k = a * 0.5; return 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) + 1e-6); }
export fn fresnel(f0: vec3f, c: f32) -> vec3f { return f0 + (vec3f(1.0) - f0) * pow(1.0 - sat(c), 5.0); }
// where a ray from p along d meets the lamp face of the pane: uv of the picture (0,0 top left), distance, 1 if it does
export struct PaneHit { uv: vec2f, t: f32, on: f32 }
export fn hitPane(p: vec3f, d: vec3f, pane: vec4f) -> PaneHit {
  if (d.z < 1e-3) { return PaneHit(vec2f(0.0), 1e6, 0.0); }
  let t = (pane.z - p.z) / d.z; let q = p + d * t; let uv = vec2f(q.x / pane.x, -q.y / pane.y) * 0.5 + 0.5;
  let e = smoothstep(vec2f(-0.02), vec2f(0.02), uv) * smoothstep(vec2f(-0.02), vec2f(0.02), vec2f(1.0) - uv); return PaneHit(uv, t, e.x * e.y * step(0.0, t));
}
// flat place of a mesh vertex: vertex attribute flat_ (geometry extra 'flat', seams closed) -> millimetres on the pane
export fn flatVtx(f: vec2f, pane: vec4f, z: f32) -> vec3f { return vec3f((f * 2.0 - 1.0) * pane.xy, z); }
// the same as an affine map uv -> millimetres. Right away from the seams (within ~18 mm of a seam the pieces are bent to meet each other)
export fn flatPos(uv: vec2f, m: vec4f, t: vec4f, z: f32) -> vec3f { let q = vec2f(uv.x, -uv.y) * t.z; return vec3f(dot(m.xy, q) + t.x, dot(m.zw, q) + t.y, z); }
// every surface writes two things: light (premultiplication is left to the blend state) and aux = (distance along the view axis in mm, skin mask)
export struct Surf { @location(0) color: vec4f, @location(1) aux: vec4f }
export fn surf(c: vec3f, a: f32, p: vec3f, eye: vec3f, fwd: vec3f, skin: f32) -> Surf { return Surf(vec4f(c, a), vec4f(dot(p - eye, fwd), skin, 0.0, a)); }
// from the flat pattern to the worn glove. The same path for cloth and for the skin under it, so they never part. m = sc.morph. The wrist goes first, the fingertips last, and it all backs away from the glass.
export fn unfold(flat_: vec3f, worn: vec3f, m: f32) -> vec3f {
  if (m >= 1.0) { return worn; }
  let s = sat((flat_.y + 85.0) / 210.0); let e = unfoldAt(flat_.y, m); let arc = sin(PI * e); return mix(flat_, worn, e) + vec3f(0.0, 0.0, -14.0 * arc * (0.4 + 0.6 * s));
}
export fn unfoldAt(y: f32, m: f32) -> f32 { let s = sat((y + 85.0) / 210.0); let q = sat(m * 1.55 - 0.55 * s); return q * q * q * (q * (q * 6.0 - 15.0) + 10.0); }
// the lens shows scene / gain * white * exposure. A stage that wants to decide its own brightness writes unexpose(display-linear colour).
export fn unexpose(c: vec3f, gain: vec3f, exposure: f32) -> vec3f { return c * gain / vec3f(1.0, 0.86, 0.72) / max(exposure, 1e-3); }
