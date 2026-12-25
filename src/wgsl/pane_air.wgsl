// pane_air.wgsl: the pane as the lamp of the lit air. Drawn into the air solver's square picture of the scene: rgb = radiance an opaque emitter would have, a = opacity per texel.
import { Cam, Scene } from "./lib/core.wgsl";
import { layerUv } from "./pane_lib.wgsl";
struct A { texel: f32, back: f32, weight: f32, pad: f32 }           // size of a texel in ndc; how many texels the dark side is shifted towards the eye (0 = this is the lamp); how much of it there is at this angle
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(3) var picture: texture_2d<f32>;
@group(1) @binding(0) var<uniform> air: A;
@group(1) @binding(1) var mirrored: sampler;
struct V { @builtin(position) clip: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) wide: f32 }
fn place(p: vec3f) -> vec4f { let c = cam.vp * vec4f(p, 1.0); return vec4f(c.xy * cam.res / max(cam.res.x, cam.res.y), c.zw); }
@vertex fn vs_main(@builtin(vertex_index) i: u32) -> V {
  let n = i % 6u; let k = vec2f(select(-1.0, 1.0, n == 1u || n == 2u || n == 4u), select(-1.0, 1.0, n == 2u || n == 4u || n == 5u));
  let z = sc.pane.z; var o: V; o.q = k * sc.pane.xy; let a = place(vec3f(-sc.pane.x, o.q.y, z)); let b = place(vec3f(sc.pane.x, o.q.y, z)); let me = place(vec3f(o.q, z));
  let f = vec2f(cam.right.z, cam.up.z); let eyeSide = f / max(length(f), 1e-4);                                             // where the eye's side of the glass lies on the screen
  // how many texels a line running across the outline towards the eye's side meets: its area over its extent along the other way. Taken in the middle of the pane, so that every corner agrees
  let l = place(vec3f(-sc.pane.x, 0.0, z)); let r = place(vec3f(sc.pane.x, 0.0, z)); let u = place(vec3f(0.0, -sc.pane.y, z)); let t = place(vec3f(0.0, sc.pane.y, z));
  let X = (r.xy / r.w - l.xy / l.w) / air.texel; let Y = (t.xy / t.w - u.xy / u.w) / air.texel; let other = vec2f(-eyeSide.y, eyeSide.x);
  let least = 1.5; o.wide = max(abs(X.x * Y.y - X.y * Y.x) / max(abs(dot(X, other)) + abs(dot(Y, other)), 1e-3), least);
  let d = b.xy / b.w - a.xy / a.w; let s = dot(d, eyeSide) / air.texel; let sg = select(-1.0, 1.0, s >= 0.0); var back = eyeSide * air.back; back = select(back, vec2f(0.0), abs(back) < vec2f(0.75));
  if (air.back != 0.0) { let c = place(vec3f(0.0, 0.0, z)); back -= other * sign(dot(me.xy / me.w - c.xy / c.w, other)); }      // its ends stay a texel inside the lamp's
  let grow = (eyeSide * (sg * max(least - abs(s), 0.0) * 0.5 * k.x) + back) * air.texel;
  o.clip = vec4f(me.xy + grow * me.w, 0.5 * me.w, me.w); return o;
}
@fragment fn fs_main(i: V) -> @location(0) vec4f {
  let gx = dpdx(i.q); let gy = dpdy(i.q); if (air.back != 0.0) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let w = abs(gx) + abs(gy); var c = vec3f(0.0); let level = log2(max(max(w.y, w.x / 8.0) * f32(textureDimensions(picture).x) / (2.0 * sc.pane.x), 1.0));
  for (var j = 0; j < 8; j++) { let x = clamp(i.q.x + w.x * ((f32(j) + 0.5) / 8.0 - 0.5), -sc.pane.x, sc.pane.x); c += textureSampleLevel(picture, mirrored, layerUv(vec2f(x, i.q.y), sc.pane), level).rgb; }
  return vec4f(c / 8.0 * lamp[181].rgb * sc.picOn * sc.glassOn, min(1.5 / i.wide, 1.0) * air.weight);
}
