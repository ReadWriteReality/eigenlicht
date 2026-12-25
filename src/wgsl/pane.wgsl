// pane.wgsl: the sheet of glass. Six faces, three kinds:
//   front  towards the eye: the picture, one glass thickness down, on clear glass      fs_front (light, added) after fs_clear (what the glass takes away from what is behind it)
//   lamps  towards the hand: the same lamps from their bright side                      fs_lamps
//   edges  a ray that enters here can never leave through a face (n > sqrt 2): it zigzags inside and meets the picture again and again    fs_edge
import { Cam, Scene, PI, sat, lum, vnoise, Surf, surf } from "./lib/core.wgsl";
import { IOR, SIGMA, ARRIS, GRID, FILL, STAMP, PaneU, crossings, trapped, layerUv, mmToUv, turnedBack, solid, band, bars, seen } from "./pane_lib.wgsl";
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(3) var picture: texture_2d<f32>;
@group(0) @binding(4) var lin: sampler;
@group(1) @binding(0) var<uniform> pn: PaneU;
@group(1) @binding(1) var mirrored: sampler;
@group(1) @binding(2) var<storage, read> glow: array<vec4f>;           // light inside the glass at 96 places along each edge (pane_glow.wgsl)
@group(1) @binding(3) var reflected: texture_2d<f32>;                  // the hand as the camera's twin behind the mirror sees it
@group(1) @binding(4) var stencil: texture_2d<f32>;                    // the equation, 1 where the sand has bitten
struct V { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) @interpolate(flat) n: vec3f }
@vertex fn vs_main(@location(0) position: vec3f, @location(1) normal: vec3f) -> V { var o: V; o.p = position; o.n = normal; o.clip = cam.vp * vec4f(position, 1.0); return o; }

fn glowAt(edge: u32, s: f32) -> vec4f { let x = sat(s * 0.5 + 0.5) * 96.0 - 0.5; let i = clamp(floor(x), 0.0, 94.0); let o = edge * 96u + u32(i); return vec4f(mix(glow[o].rgb, glow[o + 1u].rgb, sat(x - i)), min(glow[o].w, glow[o + 1u].w)); }   // light, and the distance from the edge at which the picture begins
// ground by hand: the bevel is a little wider here, a little narrower there
fn uneven(s: f32, w: f32) -> f32 { return 1.0 + 0.5 * (vnoise(vec3f(s * 0.21, 3.7, 0.5)) - 0.5) * (1.0 - smoothstep(1.6, 4.0, w)) + 0.3 * (vnoise(vec3f(s * 1.1, 9.1, 2.5)) - 0.5) * (1.0 - smoothstep(0.3, 0.9, w)); }
// the equation in the corner. gx, gy: how far one screen pixel reaches on the glass (mm)
fn etched(q: vec2f, gx: vec2f, gy: vec2f) -> f32 {
  let u = (q - STAMP.xy) / STAMP.zw * vec2f(0.5, -0.5) + 0.5; if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { return 0.0; }
  let k = vec2f(0.5, -0.5) / STAMP.zw; return textureSampleGrad(stencil, mirrored, u, gx * k, gy * k).r * 0.9 * pn.stamp;
}
// the four ground bevels as seen on a plane: q = place on it (mm), w = size of a screen pixel there (mm), wide = how far the band reaches beyond the edge (its mirror image)
fn arrises(q: vec2f, w: vec2f, wide: f32) -> vec4f {
  let a = abs(q); let h = sc.pane.xy; var bx = band(a.x, h.x - ARRIS, h.x + wide, w.x); var by = band(a.y, h.y - ARRIS, h.y + wide, w.y); var c = vec3f(0.0);
  if (wide == 0.0) { let inside = clamp((h - a) / w + 0.5, vec2f(0.2), vec2f(1.0)); bx = min(bx / inside.x, 1.0); by = min(by / inside.y, 1.0); }      // at the rim of the face only part of the pixel is glass, and multisampling already counts how much: here, the mean over that part
  if (bx > 0.0) { c += bx * uneven(q.y, w.y) * glowAt(select(0u, 1u, q.x > 0.0), q.y / h.y).rgb; } if (by > 0.0) { c += by * (1.0 - bx) * uneven(q.x, w.x) * glowAt(select(2u, 3u, q.y > 0.0), q.x / h.x).rgb; }
  return vec4f(c, sat(bx + by));
}
// the picture enlarged without going soft: Catmull-Rom in five taps
fn sharp(uv: vec2f) -> vec3f {
  let n = vec2f(textureDimensions(picture)); let p = uv * n; let c = floor(p - 0.5) + 0.5; let f = p - c; let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f); let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w = w1 + w2; let m = (c + w2 / w) / n; let a = (c - 1.0) / n; let b = (c + 2.0) / n;
  let s = vec4f(textureSampleLevel(picture, mirrored, m, 0.0).rgb, 1.0) * w.x * w.y + vec4f(textureSampleLevel(picture, mirrored, vec2f(m.x, a.y), 0.0).rgb, 1.0) * w.x * w0.y + vec4f(textureSampleLevel(picture, mirrored, vec2f(a.x, m.y), 0.0).rgb, 1.0) * w0.x * w.y
    + vec4f(textureSampleLevel(picture, mirrored, vec2f(b.x, m.y), 0.0).rgb, 1.0) * w3.x * w.y + vec4f(textureSampleLevel(picture, mirrored, vec2f(m.x, b.y), 0.0).rgb, 1.0) * w.x * w3.y;
  return max(s.rgb / s.w, vec3f(0.0));
}
struct Lamps { c: vec3f, pattern: vec3f, dies: f32 }
// the picture at a place of the layer of lamps. Large enough on the screen, it falls apart into squares, and each square into red, green and blue
fn lamps(uv: vec2f, gx: vec2f, gy: vec2f, fine: bool) -> Lamps {
  let g = uv * GRID; let f = (abs(gx) + abs(gy)) * GRID; let k = seen(f); let at = mix(g, floor(g) + 0.5, k) / GRID; let one = vec2f(1.0) / GRID;
  let grown = select(0.0, 1.0 - smoothstep(0.6, 0.95, max(f.x, f.y)), fine); var c = vec3f(0.0);       // 1 = a lamp is clearly larger than a screen pixel
  if (grown < 1.0) { c = textureSampleGrad(picture, mirrored, at, mix(gx, vec2f(one.x, 0.0) * sign(gx.x + 1e-12), k.x), mix(gy, vec2f(0.0, one.y), k.y)).rgb; } if (grown > 0.0) { c = mix(c, sharp(at), grown); }
  let b = f * 1.5; let row = mix(1.0, bars(g.y, 0.5, 0.84, b.y), k.y); let cols = vec3f(bars(g.x, 0.25, 0.215, b.x), bars(g.x, 0.5, 0.215, b.x), bars(g.x, 0.75, 0.215, b.x));
  let pat = mix(vec3f(1.0), cols, k.x) * row; return Lamps(c, pat, dot(pat, vec3f(0.215 * 0.84)));
}
fn spot(q: vec2f, w: vec2f) -> vec3f {        // the one lit pixel on the glass: three bars like every other pixel's, their light spread over the screen pixel where they are smaller than that
  if (sc.key.w <= 0.0) { return vec3f(0.0); } let d = q - sc.key.xy; let u = 2.0 * sc.pane.x / GRID.x; let bw = 0.215 * u; let bh = 0.84 * u; if (any(abs(d) > vec2f(u) + w)) { return vec3f(0.0); }
  let x = vec3f(band(d.x + 0.25 * u, -0.5 * bw, 0.5 * bw, w.x), band(d.x, -0.5 * bw, 0.5 * bw, w.x), band(d.x - 0.25 * u, -0.5 * bw, 0.5 * bw, w.x));
  return sc.keyCol.rgb * PI / (bw * bh) * x * band(d.y, -0.5 * bh, 0.5 * bh, w.y) * sc.key.w;
}
struct Down { q: vec2f, ci: f32, ct: f32 }
fn throughGlass(p: vec3f) -> Down { let v = normalize(p - cam.eye); let t = v.xy / IOR; let ct = sqrt(1.0 - dot(t, t)); return Down(p.xy + t / ct * sc.pane.w, abs(v.z), ct); }

// what the glass takes away: multiplied into what was drawn behind it
@fragment fn fs_clear(i: V) -> Surf {
  let d = throughGlass(i.p); let uv = layerUv(d.q, sc.pane); let gx = dpdx(uv); let gy = dpdy(uv); let w = max(abs(dpdx(i.p.xy)) + abs(dpdy(i.p.xy)), vec2f(1e-5));
  let on = (1.0 - pn.coincide) * sc.glassOn; let px = dpdx(i.p.xy); let py = dpdy(i.p.xy); let front = i.n.z > 0.5; if (!front) { return Surf(vec4f(vec3f(1.0 - on), 1.0), vec4f(0.0)); }
  let l = lamps(uv, gx, gy, false); let T = 1.0 - turnedBack(d.ci, d.ct); let a = solid(l.c, lamp[180].rgb) * sc.picOn; let rim = arrises(i.p.xy, w, 0.0).a; let sand = etched(i.p.xy, px, py);
  let t = T * T * exp(-SIGMA * sc.pane.w / d.ct) * (1.0 - FILL / 0.5418 * l.dies) * (1.0 - a) * (1.0 - rim) * (1.0 - sand);
  return Surf(vec4f(mix(vec3f(1.0), t, on), 1.0), vec4f(0.0));
}
// what the front face sends out
@fragment fn fs_front(i: V) -> Surf {
  let d = throughGlass(i.p); let uv = layerUv(d.q, sc.pane); let gx = dpdx(uv); let gy = dpdy(uv); let w = max(abs(dpdx(i.p.xy)) + abs(dpdy(i.p.xy)), vec2f(1e-5)); let wq = max(abs(dpdx(d.q)) + abs(dpdy(d.q)), vec2f(1e-5));
  let on = (1.0 - pn.coincide) * sc.glassOn; let l = lamps(uv, gx, gy, true); let T = (1.0 - turnedBack(d.ci, d.ct)) / 0.9574; let a = solid(l.c, lamp[180].rgb) * sc.picOn;
  let near = arrises(i.p.xy, w, 0.0); let far = arrises(d.q, wq, ARRIS); let sand = etched(i.p.xy, dpdx(i.p.xy), dpdy(i.p.xy));
  // light turned back by the front face lands again 7 mm away or further; the dark lamps there scatter a little of it. A ring of five, 11 mm out
  var veil = vec3f(0.0); for (var j = 0; j < 5; j++) { let a = f32(j) * PI * 0.4 + 0.3; veil += textureSampleLevel(picture, mirrored, uv + mmToUv(vec2f(cos(a), sin(a)) * 11.0, sc.pane), 4.0).rgb; } veil *= 0.006 / 5.0 * sc.picOn;
  let c = (l.c * l.pattern * sc.picOn + spot(d.q, wq) / max(lamp[181].rgb, vec3f(1e-3)) + far.rgb * (1.0 - a) + veil * (1.0 - a)) * T;
  let o = 1.0 - (1.0 - a) * (1.0 - near.a) * (1.0 - sand); return surf((mix(c, glow[384].rgb, sand) * (1.0 - near.a) + near.rgb) * on, o * on, i.p, cam.eye, cam.fwd, 0.0);
}
// the lit hand in the glass, seen from behind: what the camera's twin on the other side sees through the same point of the pane
fn mirror(p: vec3f) -> vec3f { if (pn.mirrorOn <= 0.0) { return vec3f(0.0); } let c = pn.mirror * vec4f(p, 1.0); return textureSampleLevel(reflected, lin, vec2f(c.x, -c.y) / c.w * 0.5 + 0.5, 0.0).rgb * pn.mirrorOn; }
@fragment fn fs_lamps(i: V) -> Surf {
  let uv = layerUv(i.p.xy, sc.pane); let gx = dpdx(uv); let gy = dpdy(uv); let w = max(abs(dpdx(i.p.xy)) + abs(dpdy(i.p.xy)), vec2f(1e-5));
  let d = throughGlass(i.p); let R = turnedBack(d.ci, d.ct); let l = lamps(uv, gx, gy, true); let a = solid(l.c, lamp[180].rgb) * sc.picOn;
  let near = arrises(i.p.xy, w, 0.0); let far = arrises(d.q, w, ARRIS); let sand = etched(d.q, dpdx(i.p.xy), dpdy(i.p.xy));
  let glass = mirror(i.p) * (2.0 * R / (1.0 + R)) + (mix(vec3f(0.0), glow[384].rgb, sand) + far.rgb) * (1.0 - R);
  let c = l.c * lamp[181].rgb * l.pattern * sc.picOn + spot(i.p.xy, w) + glass * (1.0 - a);
  return surf((c * (1.0 - near.a) + near.rgb) * sc.glassOn, 1.0, i.p, cam.eye, cam.fwd, 0.0);
}
// marks of the grinding wheel: lines along the edge, a millimetre to a twentieth apart, each catching the light a little differently. Mean 1; finer than the screen can show, they are left out
fn marks(z: f32, s: f32, k: f32, w: f32) -> f32 {
  var m = 0.0; var f = 1.7; var a = 0.62;
  for (var j = 0; j < 4; j++) { m += (vnoise(vec3f(z * f + 7.0 * k, s * 0.013 * f, k * 3.1 + f32(j) * 5.7)) - 0.5) * a * (1.0 - smoothstep(0.25, 0.7, w * f)); f *= 2.3; a *= 0.9; }
  return max(1.0 + 1.5 * m, 0.08);
}
@fragment fn fs_edge(i: V) -> Surf {
  let v = normalize(i.p - cam.eye); let n = i.n; let ci = max(-dot(v, n), 1e-4); let t = (v + n * ci) / IOR; let ct = sqrt(1.0 - dot(t, t)); let d = t - n * ct; let T = 1.0 - turnedBack(ci, ct);
  let wide = abs(n.x) > 0.5; let s = select(i.p.x, i.p.y, wide); let ws = max(fwidth(s), 1e-4); let z = i.p.z - sc.pane.z; let wz = max(fwidth(z), 1e-4);
  let flat_ = length(d.xy); let dir = d.xy / flat_; let slope = max(abs(d.z) / flat_, 2e-3); let run = 2.0 * select(sc.pane.y / max(abs(dir.y), 1e-3), sc.pane.x / max(abs(dir.x), 1e-3), wide);
  let across = mmToUv(vec2f(-dir.y, dir.x) * max(ws, 0.3), sc.pane);
  // polished: straight on to where the zigzag crosses the lamps, crossing by crossing, beginning where the picture begins. What lies beyond the sixth is one sample
  let e = select(select(2u, 3u, n.y > 0.0), select(0u, 1u, n.x > 0.0), wide); let end = select(sc.pane.x, sc.pane.y, wide); let G = glowAt(e, s / end);
  let step = 2.0 * sc.pane.w / slope; let first = select(2.0 * sc.pane.w - z, z, d.z < 0.0) / slope; let skip = max(floor((G.w - first) / step), 0.0); var c = vec3f(0.0); var open = pow(1.0 - FILL, skip);
  for (var j = 0; j < 7; j++) {
    let r0 = first + step * (skip + f32(j)); let rest = select(1.0, clamp((run - r0) / step, 1.0, 12.0), j == 6); let r = r0 + 0.5 * (rest - 1.0) * step; let on = 1.0 - smoothstep(run - 0.5, run + 0.5, r); let k = crossings(rest);
    c += open * on * k.x * textureSampleGrad(picture, mirrored, layerUv(i.p.xy + dir * r, sc.pane), mmToUv(dir * max(wz / slope, (rest - 1.0) * step), sc.pane), across).rgb * exp(-SIGMA * r); open *= k.y;
  }
  // ground: the wheel ran along the edge, so its marks spread light up and down but not sideways: the row of the picture straight ahead, added up
  var g = vec3f(0.0); open = 1.0; let dr = run / 4.0; let k = crossings(0.035 * dr);
  for (var j = 0; j < 4; j++) { let r = dr * (f32(j) + 0.5); g += open * k.x * textureSampleGrad(picture, mirrored, layerUv(i.p.xy + dir * r, sc.pane), mmToUv(dir * dr, sc.pane), across).rgb * exp(-SIGMA * r); open *= k.y; }
  let rim = sat(band(z, 0.0, ARRIS, wz) + band(z, sc.pane.w - ARRIS, sc.pane.w, wz) + band(abs(s), end - ARRIS, end, ws));
  let body = (c * 0.5 + g * 0.5 * marks(z, s, f32(e), wz)) * T * sc.picOn * trapped(lamp[181].rgb);
  return surf(mix(body, G.rgb, rim) * sc.glassOn * (1.0 - pn.coincide), 1.0, i.p, cam.eye, cam.fwd, 0.0);
}
