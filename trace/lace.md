# lace: what I tried, what the picture showed

**Before writing.** Read the bake: thread is albedo .93/.90/.86, 65 % back, 35 % through. So cloth = `A * (R * light on the side we see + T * light on the other)`, nothing else.
Measured the mesh frames instead of trusting them: `dP/dv . cross(n,t)` is +.98 on glove, fold, band and **-.97 on the ruffle** (its stored normals look inwards, v0 lit its relief upside down in v).
`mean n.z` of the palm piece is **+.23** at t = 0, of the back piece -.21: the palm faces the eye, so in the flat pattern the palm piece must lie nearer the eye. v0 had them inside out, both with normals to the eye.

**Magnified thread.** The maps have 9 texels/mm, close-ups want 15-40 px/mm. Rebuilt a patch on the CPU three ways; cubic B-spline through 4x4 texels (8 `textureGather`) gives value, slope and curvature
at once: thread has a round back at 145 px/mm, no facets. Coverage is preserved at a threshold of .48-.50 (net .303 -> .30, petals .80 -> .83), measured for the 2k and the hq map.

## Cycle 1 (shots lace_*.png)
Cuff and ruffle: large step, picots and scallops read, the band is woven. Glove: worse than v0. (a) petals at .7 of their cover: an engraved line drawing, not white lace. (b) seam: a flat white tape
(height code .91+ -> thickest thread + brightest crest). (c) `lace` at 8 px/mm: rows of the petals (.36 mm = 3 px) sharpened by the near path beat against the pixels: scratches.

## Cycle 2
Petals back to the map's own cover from afar; their rows open only once a row is wider than ~5 px. Seam: procedural crumple (`wool`), lumps and hollows of .3-.6 mm, because the map's height is a smooth hump there.
`ring`, `lace` at 540x675 good. But at 25 px/mm the magnified path printed texel-sized scallops over everything (trace/shots/lace_c2_gather_aniso.webp). CPU prototype was right, so the arithmetic was not it.
**Cause: `textureGather` through a sampler with maxAnisotropy 12 returns garbage on the software driver (lavapipe).** Gathers now use a plain linear sampler. Anyone else using gather here: do the same.

## Cycle 3 (trace/shots/lace_c3_macro.webp)
With that, thread at 25 and 50 px/mm from the 2k map reads as spun cotton.

## Cycles 4-6
* **Pepper in the seams** (hero crop): the crumple noise had an octave finer than the pixel. Every octave now fades out before its period reaches ~2 px (`wool(p, px)`). Rule for all procedural detail here.
* **Loose fibres** in: one 32-byte record per hair, drawn from `vertex_index`, seated on a real thread by a one-time compute pass (20 looks along the mesh edge; before, some stood in holes). First version could not be seen:
  real yarn carries ~40x more fluff per area than 24 000 ribbons do, so a hair thinner than a pixel stands for a tuft of 2.6.
* **The limb was dark.** The bake lights cloth as a flat sheet, whose edge darkens with the cosine. A net is round threads: lit from where we stand it keeps its brightness to the limb, like the full moon.
  `limb()` = lit-cylinder phase function over the sheet's cosine, applied to the direct share only. That one ratio gave the glove its bright sheer outline. No rim light was added.
* **Single black and white pixels** along slivers: with MSAA an attribute is read at the pixel centre even when that lies outside the triangle; light extrapolated to nonsense. All varyings are `centroid` now.
