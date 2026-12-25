// air_matter.wgsl: the hand as the air sees it, when somebody walks round it: how much it covers and how much light it gives off. No glass, no gloss. Drawn into the solver's square.
import { Cam, Scene, unpackVtx, unpackLit, flatVtx, unfold } from "./lib/core.wgsl";
struct Mat { uvLo: vec2f, uvSize: vec2f, fit: vec2f, kind: f32, pad: f32, row: u32, back: u32, base: u32, pad2: u32 }     // kind 0: skin, 3: ruffle
@group(0) @binding(0) var<uniform> cam: Cam;
@group(0) @binding(1) var<uniform> sc: Scene;
@group(0) @binding(2) var<storage, read> vtx: array<vec4u>;
@group(0) @binding(3) var<storage, read> lit: array<vec4u>;
@group(1) @binding(0) var<uniform> mat: Mat;
@group(1) @binding(1) var laceMap: texture_2d<f32>;
@group(1) @binding(2) var aniso: sampler;
struct V { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) ef: vec3f, @location(2) eb: vec3f, @location(3) nv: f32 }
@vertex fn vs_main(@location(0) vid: u32, @location(1) uv: vec2f, @location(2) flat_: vec2f) -> V {
  var o: V; let q = unpackVtx(vtx[vid]); let r = vid - mat.base; var p = q.pos; o.uv = mat.uvLo + uv * mat.uvSize; o.ef = unpackLit(lit[mat.row + r]).e; o.eb = unpackLit(lit[mat.back + r]).e;
  if (sc.morph < 1.0 && mat.kind < 0.5) { p = unfold(flatVtx(flat_, sc.pane, sc.pane.z - 0.9), p, sc.morph); }
  o.nv = dot(q.nrm, normalize(cam.eye - p)); let c = cam.vp * vec4f(p, 1.0); o.clip = vec4f(c.xy * mat.fit, c.zw); return o;
}
@fragment fn fs_skin(i: V) -> @location(0) vec4f { return vec4f(vec3f(0.82, 0.60, 0.50) * i.ef * sc.skinOn, sc.skinOn); }
@fragment fn fs_lace(i: V) -> @location(0) vec4f {
  let cov = textureSample(laceMap, aniso, i.uv).r; let nv = max(abs(i.nv), 0.13); let a = 1.0 - (1.0 - cov) * pow(1.0 - cov * 0.35, 1.0 / nv - 1.0);
  return vec4f(vec3f(0.93, 0.90, 0.86) * mix(i.eb, i.ef, select(0.28, 0.80, i.nv > 0.0)), a);
}
