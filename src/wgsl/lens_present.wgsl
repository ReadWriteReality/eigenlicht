// lens_present.wgsl: the finished picture. Ten reads: the scene, four for the glow of the glass in the lens, four for the lit air, one of the noise plate. Four more when the lens is open, four more when the picture has to be enlarged.
import { display, tone, srgb, toP3, develop, enlarge } from "./lens_lib.wgsl";
import { airLight } from "./air_lib.wgsl";
struct Lens { res: vec2f, src: vec2f, fit: vec2f, jump: vec2f, exposure: f32, fade: f32, grain: f32, haze: f32, p3: f32, raw: f32, open: f32, most: f32, focus: f32, same: f32, tight: f32, warm: f32 }      // warm: the camera behind the glass sets its white by the lamp, not by the picture (the lamp is bluer: it has to make up for what skin swallows)
@group(0) @binding(0) var<uniform> ln: Lens;
@group(0) @binding(1) var scene: texture_2d<f32>;
@group(0) @binding(2) var lin: sampler;
@group(0) @binding(3) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(4) var plate: texture_2d<f32>;
@group(0) @binding(5) var fluence: texture_2d<f32>;
@group(0) @binding(6) var aux: texture_2d<f32>;
@group(0) @binding(7) var small: texture_2d<f32>;       // half size: a = c, the disc of each point (see lens_dof.wgsl)
@group(0) @binding(8) var blur: texture_2d<f32>;        // half size: blurred light, a = how much of the sharp picture it hides
@group(0) @binding(9) var<storage, read> aim: array<vec4f>;
fn soft(uv: vec2f, s: vec4f) -> vec4f {                 // the blur that belongs to this very pixel: across an edge, take the half-size pixel lying on the same thing
  if (s.a > 0.03 && s.a < 0.97) { let n = vec2f(textureDimensions(blur)); return textureLoad(blur, clamp(vec2i(uv * n), vec2i(0), vec2i(n) - 1), 0); }      // sheer: lens_dof has thought about it already
  let z = textureSampleLevel(aux, lin, uv, 0.0).x / max(s.a, 1e-4); let f = select(ln.focus, aim[0].x, ln.focus <= 0.0); let me = select(1000.0, clamp(ln.open * (1.0 - f / max(z, 1.0)), -ln.most, ln.most), s.a > 0.5);
  let sz = vec2f(textureDimensions(small)); let g = uv * sz - 0.5; let i = vec2i(floor(g)); let e = vec2i(sz) - 1; var best = 1e9; var worst = 0.0; var at = vec2i(0);
  let c = textureGather(3, small, lin, (vec2f(i) + 1.0) / sz); let o = array<vec2i, 4>(vec2i(0, 1), vec2i(1, 1), vec2i(1, 0), vec2i(0, 0));
  for (var k = 0; k < 4; k++) { let d = abs(c[k] - me); if (d < best) { best = d; at = o[k]; } worst = max(worst, d); }
  if (worst - best > ln.same) { return textureLoad(blur, clamp(i + at, vec2i(0), e), 0); }
  return textureSampleLevel(blur, lin, uv, 0.0);
}
fn pick(uv: vec2f) -> vec4f { if (ln.res.y <= ln.src.y * ln.fit.y * 1.02) { return textureSampleLevel(scene, lin, uv, 0.0); } return enlarge(scene, lin, uv, ln.src); }
@fragment fn fs_main(@builtin(position) at: vec4f, @location(0) uv0: vec2f) -> @location(0) vec4f {
  let uv = (uv0 - 0.5) * ln.fit + 0.5; let inside = all(abs(uv - 0.5) <= vec2f(0.5));
  let s = pick(uv); var c = s.rgb;
  if (ln.open > 0.0) { let b = soft(uv, s); c = c * (1.0 - b.a) + b.rgb; }
  if (ln.tight > 0.0) {                                  // no lens is perfect: a little of every point lands a pixel or two away. Bright threads and gold feel hot by it
    let o = ln.src.y / 900.0 / ln.src; let g = textureSampleLevel(scene, lin, uv + o * vec2f(1.0, 0.45), 0.0).rgb + textureSampleLevel(scene, lin, uv + o * vec2f(-0.45, 1.0), 0.0).rgb + textureSampleLevel(scene, lin, uv - o * vec2f(1.0, 0.45), 0.0).rgb + textureSampleLevel(scene, lin, uv - o * vec2f(-0.45, 1.0), 0.0).rgb;
    c = mix(c, g * 0.25, ln.tight); }
  c += airLight(fluence, lin, uv, ln.src) * ln.haze * (1.0 - 0.94 * ln.warm * clamp(s.a, 0.0, 1.0));      // from behind, the air on our side of the hand stands in its shadow
  if (ln.raw > 1.5) { return vec4f(c, 1.0); }           // the print the dive enlarges: still light, not yet graded
  let d = select(vec3f(0.0), display(c, lamp[180].rgb, ln.exposure) * mix(vec3f(1.0), vec3f(1.22, 0.97, 0.76), ln.warm) * ln.fade, inside);
  if (ln.raw > 0.5) { return vec4f(d, 1.0); }
  let t = tone(d); let v = srgb(select(t, toP3(t), ln.p3 > 0.5));
  return vec4f(develop(v, textureLoad(plate, (vec2i(at.xy) + vec2i(ln.jump)) & vec2i(127), 0), ln.grain), 1.0);
}
