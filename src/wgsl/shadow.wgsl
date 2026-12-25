// shadow.wgsl: what the one lit pixel sees of skin and nails. Depth only, on the octahedral map of skin_shadow.wgsl, with the same moving flesh as skin.wgsl.
import { Scene, unpackVtx } from "./lib/core.wgsl";
import { flesh, forearm, downArm } from "./skin_body.wgsl";
import { keyClip } from "./skin_shadow.wgsl";
struct C { restLo: vec4f, restSize: vec4f, kind: f32, a: f32, b: f32, c: f32 }                    // kind: 0, 1 gloved skin, 2 bare arm, 3 nail
@group(0) @binding(0) var<uniform> sc: Scene;
@group(0) @binding(1) var<storage, read> vtx: array<vec4u>;
@group(1) @binding(0) var<uniform> c: C;
override GROW: bool = false;                                                                      // while the glove unfolds: flesh that is not there yet throws no shadow
struct V { @builtin(position) clip: vec4f, @location(0) ripe: f32 }
@vertex fn vs_main(@location(0) ids: vec2u, @location(1) flat_: vec2f, @location(2) rest: vec4f) -> V {
  let a = unpackVtx(vtx[ids.x]); let core = rest.w * 25.0; var q: vec4f;
  if (c.kind > 1.5 && c.kind < 2.5) { q = forearm(a.pos, unpackVtx(vtx[ids.y]).pos, flat_, downArm(c.restLo.xyz + rest.xyz * c.restSize.xyz), sc); q.w = 1.0; } else { q = flesh(a.pos, a.nrm, flat_, core, sc); }
  return V(keyClip(q.xyz, sc), q.w);
}
@fragment fn fs_main(i: V) { if (GROW) { if (i.ripe < 0.05) { discard; } } }
