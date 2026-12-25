// air_lamp.wgsl: the pane as the air sees it: 108 x 135 small lamps (blocks of the picture), and the one lit pixel, each put down at its place on the screen with its exact energy.
//
// Why this is the lit air. A lamp element (radiance L, area dA, normal n) in haze that scatters `sigma` per mm lights the air on a line of sight that passes it at distance rho on the screen by
//     sigma / 4 pi * L dA * E(phi) / rho,     E(phi) = 4 pi * integral over psi of  max(0, a cos psi + b sin psi) * phase(-sin psi),     a = n . (direction on the screen),  b = n . (line of sight)
// (substitute s = rho tan psi along the line). For haze that scatters evenly that is  E = a + sqrt(a a + b b).  1 / rho is the law of light in a FLAT world. So the lit air of a room is, exactly,
// the light in the plane of the screen, if every lamp there shines by the pattern E. E is the same for all lamps of the pane: eight numbers per frame (src/modules/air.js). The solver does the rest: shadows.
struct Lamp { fit: vec2f, n: f32, sigma: f32, scale: f32, on: f32, spread: f32, pad: f32, key: vec4f, keyE: vec4f }      // scale: mm per texel per mm of distance. key: x y z of the lit pixel, on. keyE: its radiance x area
import { Cam, Scene } from "./lib/core.wgsl";
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(3) var picture: texture_2d<f32>;
@group(1) @binding(0) var<uniform> lp: Lamp;
const GX = 108u; const GY = 135u;
struct V { @builtin(position) clip: vec4f, @location(0) d: vec2f, @location(1) @interpolate(flat) e: vec3f }
fn place(p: vec3f) -> vec3f { let c = cam.vp * vec4f(p, 1.0); return vec3f((c.xy * lp.fit / c.w * vec2f(0.5, -0.5) + 0.5) * lp.n, c.w); }      // texels, and the distance along the line of sight
@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> V {
  let k = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0))[v];
  var o: V; var e = vec3f(0.0); var t = vec3f(0.0); var r = vec2f(lp.spread); let step = 2.0 * sc.pane.xy / vec2f(f32(GX), f32(GY));
  if (i < GX * GY) {
    let g = vec2f(f32(i % GX), f32(i / GX)) + 0.5; let p = vec3f((g * step - sc.pane.xy) * vec2f(1.0, -1.0), sc.pane.z); t = place(p); let a = place(p + vec3f(step.x, 0.0, 0.0)).xy - t.xy; let b = place(p + vec3f(0.0, step.y, 0.0)).xy - t.xy;
    r = max(vec2f(1.0), abs(a) + abs(b)); e = max(textureLoad(picture, vec2i(g), 2).rgb, vec3f(0.0)) * lamp[181].rgb * lp.on * step.x * step.y;
  } else { t = place(lp.key.xyz); e = lp.keyE.rgb * lp.key.w; }
  o.e = e * lp.sigma / (2.0 * lp.scale * t.z * r.x * r.y); let dead = t.z <= 1.0 || max(e.r, max(e.g, e.b)) <= 0.0;      // per texel of path; a tent of half width r holds r.x r.y texels
  let reach = r + 1.0; o.d = k * reach / r; let q = (t.xy + k * reach) / lp.n * 2.0 - 1.0; o.clip = select(vec4f(q.x, -q.y, 0.5, 1.0), vec4f(9.0, 9.0, 9.0, 1.0), dead); return o;
}
@fragment fn fs_main(i: V) -> @location(0) vec4f { let w = max(vec2f(1.0) - abs(i.d), vec2f(0.0)); return vec4f(i.e * w.x * w.y, 0.0); }
