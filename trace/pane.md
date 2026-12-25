# pane: a sheet of glass standing in nothing

*Files: `src/modules/pane.js`, `src/wgsl/pane.wgsl` (faces and edges), `pane_lib.wgsl` (the glass as numbers), `pane_glow.wgsl` (compute: the light caught in the sheet), `pane_air.wgsl` (the pane as lamp of the lit air),
`bake/pane_check.py` (the same slab in Blender Cycles), `bake/pane_exact.py` (the same light without a renderer), `bake/pane_look.mjs` (my camera: any framing, any film second), `bake/pane_stamp.mjs` (the etched equation). Shots: `trace/shots/pane_*.webp`.*

## What it is made of

190.62 x 238.28 x 4 mm of float glass, n = 1.52, 432 x 540 lamps on its back face (pitch **0.4412 mm**, three bars each at a quarter pitch), 0.4 mm ground bevels. Nothing glows because it was told to:

- **Front face.** The view ray is refracted, goes down 4 mm and reads the picture there. The raster stands 0.2 % closer together than the ideal picture (x 1.00205), and then refraction cancels exactly from the EYE's place (error < 0.006 mm everywhere).
- **Lamp face.** The same picture times `lamp[181].rgb`.
- **Edges.** For n > sqrt 2 a ray that enters through an edge can never leave through a face. It zigzags and crosses the layer of lamps every 8 mm / slope; each crossing adds the picture's light. So an edge shows the picture, again and
  again, folded into 4 mm. `fs_edge` walks the crossings one by one (6 exact, the rest as one sample). You can see the ring's gold in it.
- **Bevels, stamp.** 57 % (= 1 - 1/n^2) of what a lamp sends into glass cannot get out through the faces. A compute pass gathers that light at 96 places along each edge and at the stamp (7 or 14 directions x 9 distances x 3 slopes).
- **Seen from behind** the glass is a mirror. The lit hand is rendered once more, small (324 x 405), from the camera's twin on the other side of the pane, and looked up once.

## Cycles, and what it corrected

| what | first try | truth | now |
| --- | --- | --- | --- |
| brightness of the near edge at -62 deg | lit lamps opaque to caught rays: a dull olive bar | Cycles: bright slanted bands | each crossing adds, 80 % passes. Profile along the edge within a few % of the exact tracer (`bake/pane_exact.py`, same model, itself within 10 % of Cycles) |
| structure in it | samples at a non-integer stride: blurred and shifted (`pane_02`) | crisp | starts at the exact crossing before the first light, tail merged (`pane_03`) |
| ground bevels | E/pi: 2.8 x too bright | 0.0091 0.0143 0.0120 (light x mm) | 0.35 E/pi = 0.0091 0.0122 0.0107 |
| the table of light along the edges | 8 distances reached 131 of 238 mm: top and bottom 20-30 % low | `bake/pane_exact.py` | 9 distances: 2-11 % off at seven places |

**Trap in Blender:** `Filter Glossy` (default 1.0) silently roughens every polished surface after a diffuse bounce. Caught light leaked out and the bevels came out 20 x too dark, which looked like an error in my table. A brute-force integral in numpy sided with the table; that is how the setting was found. Set `cycles.blur_glossy = 0` for anything with total reflection.

## The one number that was chosen

`LEAK = 0.3`: the share of the lamps' *bright* side that is in touch with the glass and stays in it. 0 is only what the picture side sends in; then everything above still holds and the edges are three times dimmer. Everything else (n, absorption, 20 % of the layer taken by
dies, half a ground surface's light going back) is a property of a thing one could buy. The absorption is that of a good clear float, (4.8, 2.3, 3.0) / m: ordinary float (8.0, 3.8, 5.0) looked like mint next to the candle colours (`pane_11`).

## The first three degrees

From the EYE's place the picture and the hand behind it are the same rays: whoever stands there cannot tell a window from a photograph. Drawing both would show the hand twice as bright. So there the pane draws nothing at all (`coincide` = 1), and within 2.6 degrees it becomes the picture:
sharp lace turns into 432 x 540 lamps, then the real hand comes out from behind its photograph (`pane_16_parting`). `glassOn` may therefore be 1 at any time before the walk. With the trick switched off (`quality.coincide = 0`) the pane reproduces the hero
within 0.2 px and 1 % of the light: the picture really is there.

A burning lamp is opaque, a dark one is clear (alpha = 1 - exp(-40 x display light)). Additive only, the picture and the hand behind it were a double exposure and could not be told apart.

## Dead ends, in order

1. **Mirror by marching the eye's depth picture** (7 steps, 22 mm): a stack of echoes (`pane_01_behind_echoes`). A height field seen from the front is not a hand. A second camera is, and it costs one texture sample instead of nine.
2. **Lit pixels opaque to caught light.** See the table. The edges looked like plastic.
3. **Lamps visible down to 2.4 screen pixels**: colour plaid (`pane_07_moire`), three pixels per lamp beat with the screen. Now they appear from 3.6 pixels and are full at 8, and the filter is 1.5 pixels wide.
4. **Halation from one blurred mip**: blocky contours and fog between the fingers (`pane_06`, right third, x 8). Five taps on a ring 11 mm out (total reflection throws light at least 7 mm), and 0.006 instead of 0.016.
5. **Exactly edge-on was a flat sage bar** (`pane_10`). A polished edge is almost black from there: nothing crosses the lamps. Half of the finish is ground (35 % left the fold muddy, `pane_15`), and the wheel leaves lines along it.
6. **The air hook's opacity was up to 30 x too low near edge-on.** I measured the outline's width with a vector that also held the perspective spread along the pane. Now: area over cross extent, and the pane's total is the same at every angle (278, 275, 264, 273, 301 from -62 to -142 degrees).
7. **Far edge flickered 10 %** in slow camera moves: analytic line coverage times MSAA coverage counts the rim twice. The line's colour is now the mean over the covered part. 2-3 % left.

8. **The picture on the glass looked cheaply soft** beside the sharp hand at 1080 px and above. Catmull-Rom in five taps where a lamp is larger than a pixel.
9. **One lit pixel was a round white dot.** Now it is three bars like every other pixel. With `picOn` 0 and one pixel burning, its light alone draws the outline of the glass and lights the stamp (`pane_13`).

## Samples

Per fragment, at most: clear 1 (+1 in the stamp's rectangle), front 11 (+1), lamp side 7 (+1), edges 11. Compute: 385 places x 63 or 126. Extra passes: the mirror, 324 x 405, only while the camera is behind the glass. Downloads: 1.1 kB (the stencil, inside the module).

## The walk, judged (`pane_09`, `pane_14`, `pane_18`)

| azimuth | what happens |
| --- | --- |
| 0 .. -2.6 | a window turns into a picture |
| -4 .. -20 | the hand comes out from behind its photograph; the equation in the corner can be read |
| **-36** | both whole, side by side, one of them made of light |
| -62 | the picture stands on glass, the hand in the room |
| **-76** | the photograph is a ribbon |
| -84 .. -86 | a line. Least light of the whole walk |
| **-94 .. -100** | the line opens from the other side, four times as bright as the picture |
| **-108 .. -120** | three hands: the hand, the hand of light, the hand in the mirror |
| **-172 .. -188** | black lace against the lamp. The equation has turned round |

Facing the lamp a camera stops down: exposure 0.92 -> 0.6 between -90 and -128 brings the lace of the light back; 0.38 loses the real hand.

## The fold, measured (65 % polished; the final half and half is a little brighter at the bottom of the V)

Light of the pane at mid-height (mm x display white) through the plane: -76: 4.9, -80: 3.6, -84: 2.0, -85.4: 1.4, **-86.2: 1.1**, -86.6: 1.9, -87.6: 4.5, -90: 13, -93: 21. One clean V, no step where the drawing order turns round (camera at z = 77).

## The stamp

Hardened glass has a sandblasted mark in a corner. This one says A I = lambda I, 22 mm wide, lower right seen from the eye. It is lit by the light caught in the glass (0.017 0.027 0.026 of white, by brute force) and by the hand behind it (0.005); together 0.022 0.032 0.032, the table gives 0.024 0.032 0.032.
Off: `E.quality.stamp = false`.
