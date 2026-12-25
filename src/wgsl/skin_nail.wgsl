// skin_nail.wgsl: five plates of horn. Each lies on the flesh of its fingertip, goes where that goes, and shows it through.
// The pattern of moon, bed and free edge follows lace-glove-webgpu (MIT, (c) 2026 Maxim Esipov).
import { Cam, Scene, sat, lum, unpackVtx, unpackLit, vnoise, Surf, surf } from "./lib/core.wgsl";
import { flesh } from "./skin_body.wgsl";
import { gauss, sheen, fres, glint, relief3, through } from "./skin_lib.wgsl";
import { keyVisible } from "./skin_shadow.wgsl";
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> vtx: array<vec4u>;
@group(0) @binding(3) var<storage, read> lit: array<vec4u>;
@group(0) @binding(4) var<storage, read> lamp: array<vec4f>;
@group(0) @binding(5) var picture: texture_2d<f32>;
@group(0) @binding(6) var lin: sampler;
@group(0) @binding(7) var keyShadow: texture_depth_2d;
@group(0) @binding(8) var cmp: sampler_comparison;
struct Mat { uvLo: vec2f, uvSize: vec2f, mm: f32, texel: f32, a: f32, b: f32 }                            // where the lace over the nail lies on its map
@group(1) @binding(0) var<uniform> mat: Mat;
@group(1) @binding(1) var laceMap: texture_2d<f32>;
@group(1) @binding(3) var rep: sampler;
@group(1) @binding(4) var<storage, read> under: array<vec4u>;
struct V { @builtin(position) clip: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) @interpolate(perspective, centroid) e: vec3f, @location(3) @interpolate(perspective, centroid) d: vec3f, @location(4) uv: vec3f, @location(5) @interpolate(perspective, centroid) f: vec3f, @location(6) @interpolate(perspective, centroid) t: vec4f }      // f, t: light in the flesh below, and through it. t.zw: lace map
@vertex fn vs_main(@location(0) ids: vec2u, @location(1) uv: vec2f, @location(2) flat_: vec2f, @location(3) rest: vec4f, @location(4) nail: vec2f) -> V {
  var o: V; let a = unpackVtx(vtx[ids.x]); let l = unpackLit(lit[ids.x]); let u = under[ids.y]; o.e = l.e; o.d = l.d; o.n = a.nrm; o.f = vec3f(unpack2x16float(u.x), unpack2x16float(u.y).x); o.t = vec4f(unpack2x16float(u.w), mat.uvLo + nail * mat.uvSize);
  let q = flesh(a.pos, a.nrm, flat_, rest.w * 25.0, sc); o.p = q.xyz; o.uv = vec3f(uv.x * 2.0 - 1.0, uv.y, smoothstep(0.80, 1.0, q.w)); o.clip = cam.vp * vec4f(o.p, 1.0); return o;
}
@fragment fn fs_main(i: V, @builtin(front_facing) ff: bool) -> Surf {
  let v = normalize(cam.eye - i.p); let side = select(-1.0, 1.0, ff); let n0 = normalize(i.n); let e = abs(i.uv.x); let s = i.uv.y; let e2 = pow(e, 2.3); let base = 0.21 * e2; let rim = 1.0 - 0.26 * e2 - s;
  let ridge = vnoise(vec3f(i.uv.x * 22.0, s * 0.8, 3.0)) - 0.5; let wave = vnoise(vec3f(i.uv.x * 2.2, s * 2.6, 9.0)) - 0.5; let ax = normalize(dpdx(i.p) * dpdy(i.uv.x) - dpdy(i.p) * dpdx(i.uv.x) + n0 * 1e-6);
  // colour: a rosy bed, the pale moon at its root, the line of blood under the edge, the free edge that has no flesh below
  let smile = s - (0.885 - 0.105 * e * e) - 0.012 * ridge; let tip = smoothstep(-0.014, 0.014, smile);
  var alb = vec3f(0.80, 0.53, 0.46) * mix(0.86, 1.03, smoothstep(0.95, 0.25, e)); alb = mix(alb, vec3f(0.86, 0.70, 0.64), 0.45 * smoothstep(0.030, -0.030, s - base - 0.135 * (1.0 - e * e))); alb = mix(alb, vec3f(0.80, 0.42, 0.37), 0.40 * gauss(smile + 0.028, 0.024));
  alb = mix(alb, vec3f(0.86, 0.80, 0.72), 0.9 * tip); alb *= (1.0 - vec3f(0.30, 0.42, 0.42) * smoothstep(0.90, 0.99, e) * smoothstep(0.10, 0.2, rim)) * (1.0 - vec3f(0.24, 0.34, 0.33) * smoothstep(0.050, 0.0, s - base)) * (1.0 + 0.04 * ridge);
  // light: on the plate, and out of the flesh under it. Seen from below, the free edge only has what comes through
  let n = normalize((n0 + ax * (ridge * 0.05 + wave * 0.10)) * side); let on = select(i.f * 0.35, i.e * 0.82 + i.f * 0.18 * (1.0 - tip), ff); let fw = max(length(dpdx(i.t.zw)), length(dpdy(i.t.zw))) * mat.mm; let cov = textureSampleLevel(laceMap, rep, i.t.zw, log2(max(max(0.30, fw) * mat.texel, 1.0))).r; let mean = textureSampleLevel(laceMap, rep, i.t.zw, log2(max(2.6, 2.0 * fw) * mat.texel)).r; let veil = (1.0 - 0.65 * cov) / (1.0 - 0.65 * mean);
  var c = alb * (on * select(vec3f(1.0), relief3(n0, n, i.e, i.d) * veil, ff) + vec3f(i.t.xy, 0.0) * mix(1.0, 1.5, tip));
  let r = reflect(-v, n); let nv = max(dot(n, v), 0.0);
  if (sc.picOn > 0.0) { let L = sheen(i.p, r, 0.035, sc, picture, lin) * 0.75 + sheen(i.p, r, 0.16, sc, picture, lin) * 0.25; c += L * lamp[181].rgb * sc.picOn * fres(0.047, nv, 0.10) * sat(lum(i.e) / max(lum(L * lamp[181].rgb) * 0.10, 1e-5)) * (1.0 - 0.65 * cov); }
  if (sc.key.w > 0.0) { let k = vec3f(sc.key.xy, sc.pane.z) - i.p; let r2 = dot(k, k) + sc.key.z * sc.key.z; let d = k / sqrt(r2); let K = sc.keyCol.rgb * sc.key.w * max(d.z, 0.0) / r2 * keyVisible(i.p, n0, sc, keyShadow, cmp) * (1.0 - 0.80 * cov); c += K * (alb * max(dot(n, d), 0.0) + glint(n, v, d, 0.012, 0.05, 0.047)); }
  let a = max(smoothstep(-0.01, 0.055, s - base) * smoothstep(1.0, 0.91, e), smoothstep(0.20, 0.13, rim) * smoothstep(0.72, 0.84, s)) * i.uv.z; if (a < 0.01) { discard; }
  return surf(max(c, vec3f(0.0)), a, i.p, cam.eye, cam.fwd, 1.0);
}
