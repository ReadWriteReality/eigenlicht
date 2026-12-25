// skin_cast_ring.wgsl: gold and pearl as the one lit pixel sees them. Depth only.
import { Scene } from "./lib/core.wgsl";
import { keyClip } from "./skin_shadow.wgsl";
struct C { m: mat4x4f, lo: vec4f, size: vec4f }
@group(0) @binding(0) var<uniform> sc: Scene;
@group(1) @binding(0) var<uniform> c: C;
@vertex fn vs_main(@location(0) position: vec4f) -> @builtin(position) vec4f { return keyClip((c.m * vec4f(c.lo.xyz + position.xyz * c.size.xyz, 1.0)).xyz, sc); }
@fragment fn fs_main() {}
