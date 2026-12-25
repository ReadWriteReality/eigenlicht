# lens: light becomes the numbers a screen shows, and the ending

Files: `src/modules/lens.js`, `src/wgsl/lens*.wgsl`. Private tools, kept because they made the difference: `trace/lens/`
(`dump.mjs` light of a framing as raw halves · `bench.mjs` the lens alone on that light, 2 s a run instead of minutes in the queue · `truth.mjs` a real thin lens ·
`dof_truth.py` · `continuity.py` · `measure.py` · `film_stills.mjs` single moments of the real film · `install.sh`).

**Lesson 1, before anything else.** `src/modules/lens.js` is in everybody's render the moment it exists. Develop on a copy, install shader and module in one step.
I broke that rule once for ten minutes (new WGSL struct, old JS). `install.sh` exists because of it.

## Tone

Measured first (`trace/lens/lib.py`): hand median .15 display-linear, 99 % below 1.02, gold up to 5.7. So 1.0 has to sit well below white, and nothing between .05 and .5 needs help.
Six curves side by side on the same crops (`curves.py`, shot `lens_tone_compare`):

- v0 and every per-channel curve: gold turns lemon, bright skin turns yellow. That is what "clipping red first" does.
- one-line filmic curve (Lottes): 1.0 lands at .55. Lace goes grey. Dead.
- brightness only, colour kept: skin right, gold right, but the hottest gold is flat paint. **Kept, plus** a drift to white that starts late (12 % at 1.0, 43 % at 2.8).
- a pure red/green/blue lamp must not go white with it: the drift is scaled by how white the light already is.
- `candle()`: the pearl's glint came out with as much green as red (1.60 1.58 1.21): yellow. Near-whites give some green back. Pearl goes from greenish grey to pearl; saturated light untouched.

**Black.** The lit air lifted 64 % of the frame to codes 1..3: on a #000 page the canvas showed as a rectangle. A film toe, `x / (x + .0012)`, swallows exactly that: border now 75..94 % #000, rest code 1.
The air near the hand stays. Dither is uniform blue noise in three planes (computed at load, spectrum: nothing below 1/8 of Nyquist), added so that 0 stays 0 and the mean is exact.
Vignette: tried in the head, not needed, the light does it. Tight glow of the optics (`tight`): at these brightnesses it only softens threads. Built, default off.

## Depth of field

32 looks at half size, then a 3 x 3 fill. Yardstick: 64 renders from 64 points of the pupil, averaged (`truth.mjs`, shots `lens_dof_truth_v1/v2.png`: truth, mine, difference x 3).
Error after the curve: pinhole .0352, mine .0135, same total light (.1428/.1428). Soft edges are within .002 of the truth across their whole width. Most of the rest is gold, whose reflections really do move across a pupil.

1. Dark contour round every soft edge. Named: inside bright, outside half as bright, a step. Probed the textures: the fill averaged the outside layer with the zeros inside the hand. Fix: compose first, fill after.
2. Left edges brighter than right ones: a fixed spiral is lopsided. Fix: turn it per pixel (interleaved gradient noise) and average exactly the 3 x 3 pixels that balance out.
3. Black specks: pinholes in the net, faint light, no coverage, taken for "glow without matter".
4. Falsely sharp shards along loose lace: a thread that half covers a far finger gives a distance between the two, and *between* is where the focus lies. Fix: mix how soft front and back are, not where they are.
5. Crumbs along the net (shot `lens_lace_max_crumbs.png`): not mine. `lace.js` blends the distance with MAX, the contract says premixed by coverage. The lens now takes whichever reading agrees with the solid thing next to it. The one-line fix in lace is still better.

## The dive

**v1, `lens_dive_v1_heat.png`.** Idea: a flat square is three lamps completely diffused inside the pixel's walls; run the heat equation backwards. Mathematically lovely, energy exact, and it looks like a cheap rainbow:
diffusion between three lamps *has* to pass through yellow and cyan. End frames: flat test chart on grey mud.

**v2, `lens_dive_v2_milkglass.png`.** Milk glass: part of the light arrives scattered, part straight from the lamp; nearer means more straight. Colours blush through instead of mixing, and the sum is still the square.
This gave the moment the whole dive hangs on: **each of the three numbers stands exactly where its lamp then lights up.** Still wrong: glow far too strong, gaps grey.

**v3, `lens_dive_v3_rows.png`.** The scattered light draws back into rows, white all the way (kept wide sideways, otherwise the rainbow is back), and goes out.
The light round the last pixel is exact: in a flat world the light at a point is the angle under which it sees each lamp, minus what the nearer lamps hide. Same law as the solver of the opening. First version had a seam down the middle
(`lens_flatland_seam.png`): above the green lamp green is the nearest one, not red. The lamps got a body (brighter in the middle, mean 1), so film saturation makes them hot inside like the ones of the opening shot.

**Numbers.** 5 x 7 pixel type was the brief's fallback; mocked six faces on real squares. Latin Modern, the face mathematics is printed in: a page of a table, not a debugger. Outlines (3.4 kB of Bezier curves) are in the module, their distance field is computed when the dive is first needed.
Dive into the dark and it says 0.001 0.001 0.000. Keep that.

**Which pixel.** Brightest is gold (4.6 3.5 1.3): the last three lamps would be red, orange-ish, nearly out. Score = least channel squared over largest: finds the white glint of the pearl.

**Is it true?** `continuity.py`: mean of the square we end on, dive 6 to 13, display-linear: 1.56..1.62 / 1.54..1.60 / 1.18..1.22. It is one colour from square to number to lamps, within 2 %.

## What I could not do

One distance per pixel: loose lace in front of a far finger at a wide aperture is slightly ragged at 400 %. Reflections in gold and pearl blur as if painted on.
