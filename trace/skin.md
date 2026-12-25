# skin: trace

What the module is: `src/modules/skin.js`, `src/wgsl/skin.wgsl` (hand under lace, bare arm), `skin_nail.wgsl`, `skin_hair.wgsl`, `skin_flesh.wgsl` (compute: light under and through the skin), `skin_body.wgsl` (where the flesh is while the
glove unfolds), `skin_lib.wgsl` (how flesh answers light), `skin_shadow.wgsl` (the octahedral shadow map and its lookups), `shadow.wgsl`, `skin_cast_ring.wgsl`, `skin_cast_cloth.wgsl` (casters).
Skin is a sum of three terms, and each can be shown alone with the signal `skinParts` = [under, mirror, through, 1]: light that came out of the skin again, the picture mirrored in the oil, light that came through from the other side (`shots/skin_12_three_terms.webp`, `skin_13_through_alone.png`).

Method: a small harness of my own (same engine, more framings, strips of states in one process, a mode that hides the lace after the lamp has settled). Symptom first, then one hypothesis, then one render. About 40 renders of 1 to 8 framings.

## 1 · Shadows of one pixel
- The pixel sees a half-space from 18 mm. Paraboloid: eight times fewer texels in the middle, where the hand is. **Octahedron unfolded on a square**: divide by |x|+|y|+depth instead of depth. In each quarter that is a plain perspective picture, so the rasteriser is exact, no curved edges, no seam. 1024² gives 0.07 mm per texel at 50 mm.
- No acne from the first frame (`skin_01_first_shadows_sheet.png`): every tap asks about the point of the **receiver's own plane** in its direction, not about the receiver's distance. Constant bias 0.1 mm is then enough and shadows touch what throws them.
- Penumbra: 4 depth loads find the blocker, kernel = R (1/z_blocker - 1/z). Skin asks with three kernels at once (red 1 mm, green 0.4, blue 0.2) and the three sub-lamps stand `sub_` apart.
- The ruffle was meant to be left out. Then: draw it into the same map, thread or air per texel with the odds of its coverage map. It throws its flowers on the forearm. Ordered 4x4 threshold beat with the net (comb pattern on the arm); interleaved gradient noise does not.
- Light through flesh costs nothing here: the depth of the blocker is the way through the finger. First version averaged all four looks: a red line along every *cast* shadow edge (half the looks saw past). Now only blocked looks count.

## 2 · "Scratches" all over the skin
`skin_02_smeared_micro_map.png`: streaks in square patches. Not the light: `maps.micro` itself. `chain()` halves at level 0 when first = 0, so three quarters of the map are clamped edge texels. I built the map myself until the engine was mended; now it is `maps.micro` again.

## 3 · Streaks on the forearm in `side`
Hypotheses: noise of the bake, or quantised normals. Neither. `skin_03_streaks_dec_ts_raw.png`, left to right: light.json decoded, bake before compression, raw path tracing. Contour lines exist only on the left: **8-bit rounding of the 32 coefficients**; far down the arm they live in +-1..3 steps. Square-root companding would cut the error in the dark by four at the same
size (measured on key 0: linear 0.00163, root 0.00041, unrounded 0.00030, light there 0.0034). The integrator then gave every row its own scale, which is better still. On my side, against what is left (rounding in the first version, now the grain of the path tracing): two passes of a bilateral average over 8 short random walks on the mesh; neighbours that differ less than 1 % of white are averaged, real shadow edges stay (`skin_04_streaks_smoothed.png`).

## 4 · NaN that would not leave
`skin_05_nan_feedback.png`: after a `pixel` view the next view was black except at its edges. 0/0 in my edge test when lamp and light are both zero, one NaN in the picture, and the picture is its own lamp: the coarsest mip is NaN, everything shiny reflects it, forever. A loop has no way to forget. Fixed at the source and guarded where the picture is read.

## 5 · Grey arm
Numbers, not moods: arm 1 : 0.70 : 0.53, light alone would give 1 : 0.60 : 0.42. The mirror term, its smallest mips 50 mm wide, leaked the bright hand onto the arm. Blur one level less, wide lobe 0.35, albedo a little deeper (0.79, 0.475, 0.355). Now lit skin sits at 1 : 0.65 : 0.50, the contract's number.

## 6 · Lace on skin
Zero-mean detail: transmission at the shifted uv over its mean at 2.6 mm. The gap is live: glove vertex minus skin vertex, both posed (they share vertex order), so the shift is exact, not a guess. First version counted the flowers twice (k = 0.8, mean over 3.4 mm: henna); a third of the light goes through the yarn, so k = 0.65. Without lace on top: `skin_07_bare_hand_lace_shadow.png`.

## 7 · Red
The bake stops at 11 mm. Eight lines per vertex run through the mesh at load (0.5 s in JS), each remembers where it comes out and how much would arrive. One exponential was too honest to be seen and also wrong: red hardens on its way, what is left after a centimetre goes on. 0.45 exp(-s/3.2) + 0.32 exp(-s/8): 6 % at 14 mm, the upper end of what pale flesh does at 650-700 nm.
Per-vertex noise: average over neighbours, 72 lines each. Green over 5 mm was counted against the bake's cut and came out yellow (`skin_12`, right): starts at 4.5 mm now.

## 8 · Growing
`skin_09_growing_first.png`: flesh swells from its own middle inside the cloth, wrist first. Wrong at first: spikes at fingertips (their "thickness" along the normal is the length of the finger: min-filter it), black holes in the lace (nails with alpha 0 still wrote depth), a black triangle (collapsed vertices of casters stretch across the map: discard instead). The arm tapered with the hand and tore
(`skin_10a_torn_wrist.png`): it does not grow any more, it comes as light, from the edge of the frame (`skin_10b`). In the film: `skin_14_flesh_in_film.png`.

## 9 · Black fingertips from the side
Not the nails, although it looks like polish. Their normals and winding are right (checked against the skin under them); the thumb, index and middle nails simply face away from the pane. What is black is the dense fuzz of the *glove* on every fingertip: the bake knows no light that comes out of the flesh under it. Belongs to lace; the light it needs is in `E.skin.under`.

## Known limits
- Indirect light of a single pixel in deep shadow is one tent of the bake: a little coloured noise there, with any lamp near the frame's corner.
- The glove itself throws no shadow on *other* fingers beyond the skin inside it (its overhang is under 1 mm).
- The anatomy (thickness, neighbours, lines through the flesh) is measured on the mean pose.
