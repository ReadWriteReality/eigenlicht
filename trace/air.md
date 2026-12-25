# air: light in a flat world

*Files: `src/air/solver.js`, `src/air/tables.js`, `src/wgsl/air_rhrc.wgsl` (the solver), `src/modules/air.js`, `src/wgsl/air_scene.wgsl`, `air_matter.wgsl`, `air_lib.wgsl` (the lit air), `src/air/test.mjs`, `src/air/look.mjs`, `src/air/haze_ref.py` (the checks).*

## 1 · The solver

Reciprocal Holographic Radiance Cascades: Orion Reed's method, ported from `rhrc-ts` (MIT), as one WGSL module with four entry points (`halve up down gather`) and vgpu compute passes. N x N texels, every texel lights every other
one through whatever stands between them: at 512 that is 6.9 · 10^10 pairs in 36 dispatches, with no random number anywhere. Added to the port:

- **flux**: the first moment of the light at each texel, for free in the gather (the six leaf directions are at hand there). It says where the light is *going*, which is what relief on a thread needs.
- **bend rule 2** (`tent: 2`). See dead ends below. Rays of rise 0 may bend too, and the cone table is built from each ray's *true mean length* instead of the closed formula, so that a uniform sky stays exactly uniform.
- both bend rules on the same buffers; both orientations in one dispatch as an option (`split`).

### Numbers (`node src/air/test.mjs`, software Vulkan)

| check | N | result |
| --- | --- | --- |
| GPU (f16) against rhrc-ts CPU (f64), 3 random scenes of lamps, walls, thread, haze | 64 | mean relative error **7.0e-4** |
| the same | 128 | **1.1e-3** |
| the same, bend rule 1 (rhrc-ts "tent") | 128 | 1.1e-3 |
| the same, both orientations per dispatch | 128 | 1.1e-3 |
| GPU (f16) against the C port (f32) | 256 | **1.5e-3** |
| against rays traced by brute force (720 directions x 4 points per texel) | 64 | **1.9 %** (bend rule 2: 4.4 %, it is softer) |
| reciprocity, p → q against q → p, random pairs through thread, walls, haze | 128 | mean difference **2.0e-4**, worst 8.6e-4 |
| the same, bend rule 2 | 128 | 2.9e-4, worst 7.7e-4 |
| white furnace: everything has radiance 1, 1 comes in from outside | 128 | **0.9995 .. 1.0000** with random matter, 1.00000 in empty space, both bend rules |
| small round lamp, radius 0.4 texel: measured / (S R / pi r) at r = 12, 30, 60, 100 | 256 | 1.014, 1.011, 1.011, 1.010 |
| its flux: first moment along the true direction (1 = perfect) | 256 | 0.985 .. 0.988 |

The error grows with N because lavapipe *truncates* when it packs f16 (the furnace shows it: never above 1, down to 0.9995); a GPU that rounds should do better.

## 2 · Dead ends and what the picture showed

1. **Hair round a small lamp.** `shots/air_spokes_plain.webp`: measured light divided by S R / (pi r), one lamp in empty air. Plain R-HRC draws fine hair (+-2.5 % for a tiny lamp, but thin and regular, so the eye finds it at once).
   rhrc-ts's "tent" removes it except eight thin rays at 0 and 45 degrees. The ones along the axes come from the rule that a ray of rise 0 may not bend, because it would leave the rows between its ends.
   Lifting the rule (guard: a parent ray that misses the square receives only the sky) removed them and **broke the furnace: 1.038**. Cause: a bent ray of rise 0 is longer than the formula `chord0 + (chord1 - chord0) |slope|` believes.
   Fixed by computing every top ray's mean length with the same recursion that builds it. Furnace 1.00000 again. What is left is a faint diagonal; a lamp spread over four texels hides it.
2. **A lamp smaller than a texel** loses light in itself when it is given the opacity it needs to carry its energy (-21 %). Now its optical depth is shared out over at most four texels by bilinear weights, with a small correction: right to 1-2 % at any position, and no popping as it drifts.
