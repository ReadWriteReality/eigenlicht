// jewel.wgsl: gold and pearl. A small ray tracer: from every point of the ring one ray goes where the mirror sends it and meets one of four things:
// the pane (its picture, five times as bright as it looks), the hand (eight capsules; what they send back is read off the picture, which shows them), the ring itself, or nothing.
// Material ideas after goldShade / pearlShade of the MIT-licensed lace-glove scene (Copyright (c) 2026 Maxim Esipov); their studio lights are gone, the picture is the only lamp.
import { Cam, Scene, PI, sat, octDecode, octEncode, vnoise, ggx, vis, fresnel, Surf, surf } from "./lib/core.wgsl";
import { keyVisible } from "./skin_shadow.wgsl";
import { PC, PS, pearlRadius, pearlLift } from "./jewel_shape.wgsl";
struct Ring { m: mat4x4f, boxLo: vec4f, boxSize: vec4f, eyeZ: f32, glint: f32, solid: f32, dbg: f32, caps: array<vec4f, 16> }
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(3) var picture: texture_2d<f32>;
@group(0) @binding(4) var lin: sampler;
@group(0) @binding(5) var keyShadow: texture_depth_2d;
@group(0) @binding(6) var cmp: sampler_comparison;
@group(1) @binding(0) var<uniform> ring: Ring;
@group(1) @binding(1) var vol: texture_3d<f32>;              // distance to the gold (r) and to the pearl (g), local mm
@group(1) @binding(2) var relief: texture_2d<f32>;           // the pearl's normal over its direction
@group(1) @binding(4) var<storage, read> glow: array<vec4f>;    // the pearl's light: twelve colours, mixed per vertex
@group(1) @binding(5) var<storage, read> metal: array<vec4f>;   // the gold: place, packed normal
@group(1) @binding(3) var sharp: sampler;                    // anisotropic: a curved mirror squeezes the picture one way more than the other
const GOLD = vec3f(1.0, 0.64, 0.24);                        // 18 carat
const LUSTRE = 0.078; const HALO = 0.036; const SHEEN = 0.085;      // what the layers of nacre send back: nearly a mirror, a soft one, satin; the clear face on top adds 0.053. The rest goes in and comes out as the body
const SHARP = 0.40;                                         // how much of the one pixel's light leaves the body near where it entered (random walks: a quarter within 1 mm, half within 3 mm)
// gold is shaded once per sample, not once per pixel: its bars are a millimetre thick and mirror a whole room across that
struct G { @builtin(position) clip: vec4f, @location(0) @interpolate(perspective, sample) p: vec3f, @location(1) @interpolate(perspective, sample) n: vec3f, @location(2) @interpolate(perspective, sample) l: vec3f }
struct V { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) @interpolate(perspective, centroid) l: vec3f, @location(3) @interpolate(perspective, centroid) body: vec3f, @location(4) @interpolate(perspective, centroid) lift: f32 }
fn turn(d: vec3f) -> vec3f { return (ring.m * vec4f(d, 0.0)).xyz; }                                                 // ring -> room
fn back(d: vec3f) -> vec3f { return vec3f(dot(ring.m[0].xyz, d), dot(ring.m[1].xyz, d), dot(ring.m[2].xyz, d)); }    // room -> ring

// ---- vertices
@vertex fn vs_gold(@builtin(vertex_index) i: u32) -> G {
  var o: G; let w = metal[i]; o.l = w.xyz; o.p = (ring.m * vec4f(o.l, 1.0)).xyz; o.n = turn(octDecode(unpack2x16snorm(bitcast<u32>(w.w)))); o.clip = cam.vp * vec4f(o.p, 1.0); return o;
}
@vertex fn vs_pearl(@location(0) dir: vec4f, @location(1) u0: vec4f, @location(2) u1: vec4f, @location(3) u2: vec4f) -> V {
  var o: V; let d = normalize(dir.xyz); let s = pearlRadius(d); o.l = PC + PS * d * s.r; o.p = (ring.m * vec4f(o.l, 1.0)).xyz; o.n = turn(normalize((d - (s.g - d * dot(d, s.g)) / s.r) / PS)); o.clip = cam.vp * vec4f(o.p, 1.0);
  var e = vec3f(0.0); for (var i = 0u; i < 4u; i++) { e += u0[i] * glow[i].rgb + u1[i] * glow[4u + i].rgb + u2[i] * glow[8u + i].rgb; } o.body = max(e, vec3f(0.0)); o.lift = max(pearlLift(d), 0.0) + 0.06; return o;
}

// ---- where a mirrored ray ends
struct Ray { p: vec3f, r: vec3f, px: vec3f, py: vec3f, rx: vec3f, ry: vec3f }                                       // with its differentials: how it moves from one screen pixel to the next
// what the eye sees at the point q: the picture is also the record of what the hand sends back
fn seen(q: vec3f, lod: f32) -> vec3f { let k = (ring.eyeZ - sc.pane.z) / (ring.eyeZ - q.z); return textureSampleLevel(picture, lin, vec2f(q.x, -q.y) * k / (2.0 * sc.pane.xy) + 0.5, lod).rgb; }
// the pane, seen by a lobe of half width a (rad). Outside it there is nothing, so the reflection has an edge
fn paneLight(o: Ray, a: f32) -> vec3f {
  let rz = max(o.r.z, 0.03); let t = (sc.pane.z - o.p.z) / rz; let q = o.p + o.r * t; let s = a * t / sqrt(rz);
  let dx = o.px + o.rx * t; let dy = o.py + o.ry * t; let ex = dx.xy - o.r.xy * (dx.z / rz); let ey = dy.xy - o.r.xy * (dy.z / rz);      // mm on the pane per pixel of the screen
  let w = sqrt(vec2f(ex.x * ex.x + ey.x * ey.x, ex.y * ex.y + ey.y * ey.y) + s * s) + 0.05;
  let on = smoothstep(vec2f(-1.0), vec2f(1.0), (sc.pane.xy - abs(q.xy)) / w); let k = on.x * on.y * smoothstep(0.0, 0.06, o.r.z); if (k <= 0.0) { return vec3f(0.0); }
  let size = vec2f(2.0, -2.0) * sc.pane.xy; let uv = q.xy / size + 0.5; var c: vec3f;
  let lx = length(ex); let ly = length(ey);
  if (s < 0.6 * max(lx, ly)) { c = textureSampleGrad(picture, sharp, uv, ex * sqrt(1.0 + s * s / max(lx * lx, 1e-6)) / size, ey * sqrt(1.0 + s * s / max(ly * ly, 1e-6)) / size).rgb; }
  else { let f = f32(textureDimensions(picture).x) / (2.0 * sc.pane.x); c = textureSampleLevel(picture, lin, uv, max(log2(sqrt(s * s + 0.12 * (lx * lx + ly * ly)) * f * 2.0), 0.0)).rgb; }
  return c * lamp[181].rgb * k * sc.picOn;
}
struct Hand { keep: f32, q: vec3f, n: vec3f }
// the hand as eight capsules. keep: how much of the lobe gets past them
fn hand(p: vec3f, r: vec3f, w0: f32, w1: f32) -> Hand {
  var h = Hand(1.0, vec3f(0.0), vec3f(0.0, 0.0, 1.0)); var near = 1e5;
  for (var i = 0; i < 8; i++) { let a = ring.caps[2 * i]; let b = ring.caps[2 * i + 1]; let ba = b.xyz - a.xyz; let ap = p - a.xyz; let bl = dot(ba, r); let bb = dot(ba, ba);
    let s = clamp((dot(ap, ba) - bl * dot(ap, r)) / max(bb - bl * bl, 1e-3), 0.0, 1.0); let c = a.xyz + ba * s; let t = dot(c - p, r); if (t <= 0.0) { continue; }
    let x = p + r * t - c; let d = length(x); let rad = mix(a.w, b.w, s); let w = w0 + w1 * t; let k = 1.0 - smoothstep(rad - w, rad + w, d); if (k <= 0.0) { continue; }
    h.keep *= 1.0 - k; let e = sqrt(max(rad * rad - d * d, 0.0)); if (t - e < near) { near = t - e; h.n = normalize(x - r * e); h.q = c + h.n * rad; } }
  return h;
}
// light from the hand towards the ring: it left the pane, met skin or lace, and the picture shows how much of it came back. Turned away from the pane it fades: there it gets only what the room bounces.
// What the eye cannot see because the ring stands before it, the pane cannot light either
fn handLight(h: Hand, lod: f32) -> vec3f {
  let q = h.q - vec3f(h.n.xy, 0.0) * 2.2; let c = (ring.m * vec4f(PC, 1.0)).xyz; let d = length((q.xy * (ring.eyeZ - c.z) / (ring.eyeZ - q.z) - c.xy) / vec2f(8.0, 9.5));
  let away = 1.0 - smoothstep(-0.50, 0.30, h.n.z);                                                                                   // light that reaches the far side of a finger has been through it: red
  return seen(q, lod) * mix(vec3f(1.0), vec3f(1.20, 0.72, 0.50), away) * smoothstep(-1.0, 0.30, h.n.z) * (1.0 - h.keep) * mix(1.0, smoothstep(0.75, 1.25, d), smoothstep(0.0, 6.0, c.z - q.z));
}
fn rayFrom(p: vec3f, n: vec3f, v: vec3f, r: vec3f) -> Ray {
  let px = dpdx(p); let py = dpdy(p); let nx = dpdx(n); let ny = dpdy(n); let dist = length(cam.eye - p); let c = dot(v, n);
  let ex = (px - v * dot(v, px)) / dist; let ey = (py - v * dot(v, py)) / dist;                                      // how the view direction turns
  return Ray(p, r, px, py, ex - 2.0 * (dot(ex, n) - dot(v, nx)) * n + 2.0 * c * nx, ey - 2.0 * (dot(ey, n) - dot(v, ny)) * n + 2.0 * c * ny);
}
// the one lit pixel in a mirror whose lobe is a (rad) wide: a disc of radius key.z, widened by the lobe and by how much the mirror turns within one screen pixel. Per unit of keyCol
fn keyLobe(p: vec3f, n: vec3f, v: vec3f, a: f32, turnPx: f32) -> f32 {
  let k = vec3f(sc.key.xy, sc.pane.z) - p; let r2 = dot(k, k); let d = k / sqrt(r2); let nl = dot(n, d); if (nl <= 0.0) { return 0.0; }
  let al = sqrt(0.81 * a * a + 0.021 * turnPx * turnPx + sc.key.z * sc.key.z / (4.0 * r2)); return min(ggx(dot(n, normalize(d + v)), al), 4e5) * vis(max(dot(n, v), 0.02), nl, al) * PI * nl * max(d.z, 0.0) / r2 * sc.key.w;
}
// ---- through the ring itself
struct Hit { t: f32, d: f32, kind: f32, open: f32 }
fn field(l: vec3f) -> vec2f { return textureSampleLevel(vol, lin, (l - ring.boxLo.xyz) / ring.boxSize.xyz, 0.0).xy; }           // distance to gold, to pearl
// open: how much of the lobe (a rad wide) slips past, 0 = none. t, d, kind: where it is held up most, how near, by what: 1 gold, 2 pearl
fn march(l: vec3f, r: vec3f, a: f32, pearlToo: f32) -> Hit {
  var t = 0.12; var h = Hit(0.0, 0.0, 0.0, 1.0);
  for (var i = 0; i < 7; i++) { let q = l + r * t; if (any(abs(q - ring.boxLo.xyz - 0.5 * ring.boxSize.xyz) > 0.5 * ring.boxSize.xyz)) { break; }
    let s = field(q); let other = s.y + (1.0 - pearlToo) * 99.0; let d = min(s.x, other); let o = sat((d - 0.05) / (a * t + 0.04));
    if (o < h.open) { h = Hit(t, d, select(1.0, 2.0, other < s.x), o); } if (o <= 0.0) { break; } t += max(d, 0.09); }
  return h;
}
// what the gold at l (ring) = w (room) sends back along -r: the pane, once more mirrored, now in gold
fn metalAt(l: vec3f, w: vec3f, r: vec3f, d: f32) -> vec3f {
  let e = 0.3; let g = normalize(vec3f(field(l + vec3f(e, 0.0, 0.0)).x, field(l + vec3f(0.0, e, 0.0)).x, field(l + vec3f(0.0, 0.0, e)).x) - d + 1e-5); let r2 = reflect(r, turn(g));
  let z = vec3f(0.0); return paneLight(Ray(w, r2, z, z, z, z), 0.16) * GOLD * smoothstep(0.1, 0.9, field(l + back(r2) * 1.6).x);
}
// while the ring arrives (jewel.js: arrival) its reflections come first and its substance after. Premultiplied; once it is there both are 1
fn show(mirror: vec3f, body: vec3f, p: vec3f) -> Surf { var o = surf(mirror * ring.glint + body * ring.solid, ring.solid, p, cam.eye, cam.fwd, 0.0); o.aux = vec4f(o.aux.xyz * ring.solid, ring.solid); return o; }
// ---- pearl
@fragment fn fs_pearl(i: V) -> Surf {
  let v = normalize(cam.eye - i.p); let d = normalize((i.l - PC) / PS); let dd = max(length(dpdx(d)), length(dpdy(d))) * f32(textureDimensions(relief).x) * 0.6;
  let tx = textureSampleLevel(relief, lin, octEncode(d) * 0.5 + 0.5, max(log2(max(dd, 1e-3)), 0.0)); var n = turn(normalize(tx.xyz)); let gn = normalize(i.n);
  n = normalize(n + v * max(0.04 - dot(n, v), 0.0)); let nv = dot(n, v); let r = reflect(-v, n); let o = rayFrom(i.p, n, v, r);
  let turnPx = sqrt(dot(o.rx, o.rx) + dot(o.ry, o.ry)); let h = hand(i.p, r, 0.05, 0.03 + turnPx); let L = back(r);
  // nacre: some four hundred layers of about 0.45 microns. The light they send back is rose where it goes in straight and green where it slants; the thickness wanders a little
  let ct = sqrt(1.0 - (1.0 - nv * nv) / 2.56); let nm = 446.0 * (1.0 + 0.10 * (vnoise(i.l * 0.42 + 4.0) - 0.5) + 0.05 * (vnoise(i.l * 1.1) - 0.5));
  let film = 1.0 + 0.20 * cos(6.2831853 * 2.0 * 1.6 * nm * ct / vec3f(610.0, 550.0, 465.0));
  let f = fresnel(vec3f(0.053), nv).x; let all = (LUSTRE + HALO + SHEEN) * film;
  var m = Hit(0.0, 0.0, 0.0, 1.0); let l0 = i.l + back(gn) * 0.08; if (field(i.l).x < 2.6) { m = march(l0, L, 0.10, 0.0); }              // near a prong: does it stand in this ray?
  var c = vec3f(0.0); if (m.open > 0.0) { c = (paneLight(o, 0.006) * (f + LUSTRE * film) + paneLight(o, 0.05) * HALO * film + paneLight(o, 0.22) * SHEEN * film) * h.keep + handLight(h, 1.5) * (f + all); }
  if (m.open < 1.0) { c = mix(metalAt(l0 + L * m.t, i.p + r * m.t, r, m.d) * (f + all), c, m.open); }
  var body = i.body * (1.0 - all) * mix(vec3f(1.0), film, 0.70) * (1.0 + 0.13 * (vnoise(i.l * 0.75 + 2.0) - 0.5) + 0.07 * (vnoise(i.l * vec3f(1.6, 3.4, 1.6) + 9.0) - 0.5));      // growth is never quite even
  if (sc.key.w > 0.0) { let s = keyVisible(i.p + gn * i.lift, gn, sc, keyShadow, cmp); let k = vec3f(sc.key.xy, sc.pane.z) - i.p; let r2 = dot(k, k); let q = k / sqrt(r2);
    let sharp = SHARP * smoothstep(-0.10, 1.0, dot(gn, q)) * max(q.z, 0.0) / r2 * sc.key.w;                         // the share of the body's light that comes out near where it went in. The rest is in i.body, softened by its way through the nacre
    c += sc.keyCol.rgb * s * (keyLobe(i.p, n, v, 0.006, turnPx) * (f + LUSTRE * film) + keyLobe(i.p, n, v, 0.05, turnPx) * HALO * film + keyLobe(i.p, n, v, 0.22, turnPx) * SHEEN * film); body += sc.keyCol.rgb * s * sharp * vec3f(0.84, 0.75, 0.61) * (1.0 - all); }
  if (ring.dbg > 0.5) { body = vec3f(0.0); if (ring.dbg < 1.5) { c = paneLight(o, 0.003) * h.keep * 0.2; } else if (ring.dbg < 2.5) { c = i.body; } else if (ring.dbg < 3.5) { c = (n * 0.5 + 0.5) * lamp[180].rgb; } else if (ring.dbg < 4.5) { c = handLight(h, 1.5); } }
  return show(c, body, i.p);
}
// ---- gold
// wear: hairlines, most of them round the finger, some a little across. Each is a groove that tips the mirror sideways. x: slow unevenness of the polish, y: tilt of the line here, z: how much of the place is line
fn hair(a: f32, s: f32, thin: f32) -> f32 { let n = vnoise(vec3f(a, s, 0.5)); return (1.0 - smoothstep(0.0, thin, abs(n - 0.5))) * smoothstep(0.50, 0.72, vnoise(vec3f(a * 0.7 + 9.0, s * 0.31, 3.7))); }      // where a noise crosses one half it draws a line
fn wear(l: vec3f, px: f32) -> vec3f {
  let a = atan2(l.x, l.z + 1.2) * 9.75; let s = l.y * 0.85 + length(vec2f(l.x, l.z + 1.2)) * 0.62; let near_ = sat(1.6 - px * 14.0);
  let t = 0.05 + px * 1.5; let lines = max(hair(a * 0.13, s * 5.0, t), max(hair(a * 0.10 + 20.0, (s + a * 0.10) * 3.1, t * 0.7), hair(a * 0.16 + 40.0, (s - a * 0.21) * 2.3, t * 0.5)));
  return vec3f((vnoise(vec3f(a * 0.5, s * 1.7, 1.0)) - 0.5) * 0.035 + (vnoise(vec3f(a * 0.25, s * 9.0, 7.0)) - 0.5) * 0.012 * near_, (vnoise(vec3f(a * 0.35, s * 3.0, 11.0)) - 0.5) * 1.2, mix(0.075, lines * 0.8, near_));
}
@fragment fn fs_gold(i: G) -> Surf {
  let v = normalize(cam.eye - i.p); let n0 = normalize(i.n); let across = turn(vec3f(0.0, 1.0, 0.0)); let side = across - n0 * dot(across, n0); let wr = wear(i.l, max(length(dpdx(i.l)), length(dpdy(i.l))));
  var n = normalize(n0 + side * wr.x); n = normalize(n + v * max(0.03 - dot(n, v), 0.0)); let nv = dot(n, v); let r = reflect(-v, n); let o = rayFrom(i.p, n, v, r);
  let turnPx = sqrt(dot(o.rx, o.rx) + dot(o.ry, o.ry)); let f = fresnel(GOLD, nv); let a = 0.02;
  let l0 = i.l + back(n) * 0.10; let m = march(l0, back(r), 0.05, 1.0); let h = hand(i.p, r, 0.05, 0.05 + turnPx);
  var c = vec3f(0.0); if (m.open > 0.0) { c = paneLight(o, a) * h.keep + handLight(h, 2.0); }
  if (m.open < 1.0) { var q: vec3f; if (m.kind > 1.5) { q = seen(i.p + r * m.t, 1.0); } else { q = metalAt(l0 + back(r) * m.t, i.p + r * m.t, r, m.d); } c = mix(q, c, m.open); }
  let z = vec3f(0.0); let rs = reflect(-v, normalize(n0 + side * wr.y)); c = mix(c, paneLight(Ray(i.p, rs, z, z, z, z), 0.10) * mix(1.0, m.open, 0.5), min(wr.z * 0.34, 0.34));
  c *= f;
  if (sc.key.w > 0.0) { c += sc.keyCol.rgb * keyVisible(i.p, n, sc, keyShadow, cmp) * (keyLobe(i.p, n, v, a, turnPx) * 0.88 + keyLobe(i.p, n, v, 0.16, turnPx) * 0.12) * f; }
  if (ring.dbg > 0.5) { if (ring.dbg > 2.5 && ring.dbg < 3.5) { c = (n * 0.5 + 0.5) * lamp[180].rgb; } else if (ring.dbg > 5.5) { c = vec3f(1.0 - h.keep, h.n.z * 0.5 + 0.5, max(nv, 0.0)) * lamp[180].rgb; } else if (ring.dbg > 4.5) { c = vec3f(select(0.0, 1.0, m.kind > 0.5 && m.kind < 1.5), select(0.0, 1.0, m.kind > 1.5), m.open) * lamp[180].rgb; } }
  return show(c, vec3f(0.0), i.p);
}
