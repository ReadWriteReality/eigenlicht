// skin_body.wgsl: where the flesh is while the glove unfolds. Shared by skin, nails, hairs and their shadows, so that they never part.
// The cloth goes from the flat pattern to the worn glove along unfold(). The flesh inside it grows from its own middle outwards: every point starts half a
// finger's thickness further in and swells to its place once the cloth round it has left the glass. The front runs from the arm to the fingertips.
import { Scene, sat, unfold, unfoldAt, flatVtx } from "./lib/core.wgsl";
export const WRIST: vec3f = vec3f(-18.352, -50.757, 2.215);                       // middle of the wrist in the rest pose, mm
export const ARM: vec3f = vec3f(0.3980, 0.8978, 0.1884);                          // direction of the forearm there, towards the hand
fn front(along: f32, sc: Scene) -> f32 { return smoothstep(0.0, 0.30, sc.skinOn * 1.30 - along); }              // along: 0 where the arm enters the frame, 1 at the fingertips
fn ripe(y: f32, sc: Scene) -> f32 { return front(0.35 + 0.65 * sat((y + 85.0) / 210.0), sc) * smoothstep(0.30, 0.92, unfoldAt(y, sc.morph)); }      // y on the flat pattern, mm. 0: no flesh here yet, 1: all of it
export fn shown(g: f32) -> f32 { return smoothstep(0.02, 0.70, g); }              // young flesh is thin and still dark
// worn = place in the finished pose, n = its normal, core = half the thickness of the flesh there. Returns the place now, and how ripe it is
export fn flesh(worn: vec3f, n: vec3f, flat_: vec2f, core: f32, sc: Scene) -> vec4f {
  if (sc.morph >= 1.0 && sc.skinOn >= 1.0) { return vec4f(worn, 1.0); }
  let f = flatVtx(flat_, sc.pane, sc.pane.z - 0.9); let g = ripe(f.y, sc); return vec4f(unfold(f, worn - n * core * (1.0 - g), sc.morph), g);
}
// the forearm ends at the wrist, and the wrist moves while the cloth unfolds: its last centimetres go with the seam point s they belong to. It comes as light, from the edge of the frame,
// and stays dark towards the wrist until the hand is there to go on with. Returns the place, and how much of its light there is
export fn forearm(worn: vec3f, s: vec3f, flat_: vec2f, down: f32, sc: Scene) -> vec4f {
  if (sc.morph >= 1.0 && sc.skinOn >= 1.0) { return vec4f(worn, 1.0); }
  let f = flatVtx(flat_, sc.pane, sc.pane.z - 0.9); let k = smoothstep(48.0, 0.0, down); let go = unfold(f, s, sc.morph) - s;
  return vec4f(worn + go * k * k * min(1.0, 4.0 / max(length(go), 1e-3)), mix(front(0.35 * sat(1.0 - down / 95.0), sc), shown(ripe(f.y, sc)), k));
}
export fn downArm(rest: vec3f) -> f32 { return -dot(rest - WRIST, ARM); }
