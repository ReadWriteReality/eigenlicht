# thread: the first forty seconds

What the module draws: `s.win`, a square of the pane, first as a flat world for the solver (opacity of every thread, three lamps), then as a picture.

## 1 · The lace had to stop being a picture

The published lace is a 4096 px map, 18 texels to the millimetre. The film goes to where a pixel is a thousandth of a millimetre. First idea (the brief): a sharper tile, 60 to 80 texels/mm.
Tried to run `lace.py` again for a region: impossible, its layout hangs on `work/pose.json`, which was never published (every random number drawn depends on it). So the strands were *recovered* from the map:

- The map's normals (8 bit) are integrated back to a height in millimetres (Poisson equation, one DCT, 3 s). Result: every strand is a clean ridge on a zero ground, drift below 0.002 mm. This was the moment it became possible. (`bake/thread_trace.py`)
- The net needs no tracing. `net()` in lace.py is a formula; with its constants (`PITCH .80, TALL 1.24`, the warp) all 219 320 possible walls land on the map within 0.03 mm, the jitter the machine was given. Least squares over the three walls that meet in a knot takes most of that out. 51 406 walls are there.
- Everything else is traced: ridge points with sub-pixel accuracy (Steger 1998), linked into curves. Wide yarns are told from narrow ones by comparing ridge strength at two blurs (S(3.4)/S(1.15) and S(2.4)/max S(1.15)); a synthetic strand of known radius gives the calibration.
- Dead ends: (a) separating cords by the published height channel alone: it has three levels and holes in it, outlines came out dashed. (b) ratio of the two blurs at one point only: the fine outlines of the pads in the heart of a flower became ropes, because the point lies beside the crest; taking the local maximum of the fine response fixed it. (c) an `np.load` of a zip inside a loop: 60 s for a 1 s job. (d) radii above 127 as int8.

So the whole back piece is 51 406 walls + 37 328 curves (181 556 points), 0.79 MB, and sharp at any magnification. No tile.

## 2 · First light (th0, th1, th2)

- `th0_h12`: solver, three bars, net. Curves decoded wrong (offset of 128 in the second differences): confetti. The light was right at once: red floods one side, blue the other.
- `th1_h4`: curves right; twisted pairs with filaments catch the light on the side of the lamp. No cords at all: radius overflow (see d).
- `th2`: 0.6 to 119 mm. At 0.6 mm one hexagon of twisted yarn with three lamps in it, like a cell with a nucleus. That is the picture the opening has to reach. Wrong: yarn looks like electric cable (too even), knots have mitred seams, bars look like plastic keys, wide shots are dull.
