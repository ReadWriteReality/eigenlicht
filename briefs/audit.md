# Brief: the second opinion

You are the auditor. Eight people built a film whose whole claim is: *no light leaves anything but a pixel, and the picture is its own lamp.* You check that claim with tools none of them used. You are not here to be nice. If a number is bad, say so; a bad number honestly printed is worth more to the page than a good one nobody checked.

Read first, in this order: `CONTRACT.md` (the idea, the datum, the light API), `src/params.js`, `src/wgsl/reduce.wgsl` (how a picture becomes 12 x 15 lamps), `src/engine.js`, `tools/node.mjs`, `/home/claude/proto/loop_cycles.py` (an early Blender scene of the same hand; it decodes the original geometry, not ours), `bake/decode.py`, `bake/transport.py`.

You own `audit/` and `trace/audit.md`. You change nothing else.

## A. Is our light the light a path tracer finds?
1. With `tools/node.mjs` start the engine with modules `skin, jewel, lace` at 432 x 540, hand time 0, run 30 turns (closed loop), then read the lamp (`E.readLamp()`), and save the picture `E.pic0` as linear floats (float16 read-back) together with the lamp's 180 radiances, gain and `mul`.
2. Build the same scene in Blender (bpy is installed, `python3`, Cycles on the CPU): our own geometry of key 0, the pane at z = 75 mm as the only emitter, facing the hand, emission = the 12 x 15 tents (bilinear between node centres, flat beyond the outermost ones, exactly as `hat()` in reduce.wgsl), no world light, nothing else. The materials as the bake used them (`bake/transport.c`, `bake/sss.c`): same albedos, thread as a scattering sheet with the lace pictures as coverage, skin with diffusion. Specular on skin, nails, gold and pearl is ours alone and approximate; say so and judge it apart.
3. Render from the eye. Compare in linear light at 108 x 135 (box filtered): one global scale per colour allowed, print it (it should be near 1; say if it is not and find out why). Then: correlation, mean relative error over the brightest half, the same for skin only and for cloth only, a false-colour difference picture. Also compare one more pose: hand time 5.
4. Make ONE picture for the reader, 1296 px wide or so, two panels side by side at the same exposure and tone curve (ours left, Cycles right), no text in it: `audit/pair.webp`, under 180 kB. The panels must be labelled in the caption, not in the picture.

## B. Is the picture the eigenvector?
The loop is a power iteration. Check it against linear algebra that knows nothing about loops: light the hand by each of the 180 tents alone (`E.setLamp`, `closed` 0, `rate` 0 so that nothing changes the lamp), look, reduce the picture to 180 tents with your own code; that is one column. After 180 looks you have the matrix M (180 x 180, one per colour). `numpy.linalg.eig`. Compare its leading eigenvector with the lamp the loop settled on (both scaled to sum 1): mean absolute difference in % per colour. Print the ratio of the second to the first eigenvalue per colour and compare it with the shrink factor the loop shows (`tools/any.mjs` measured about .70 per pass). Check every entry of M is >= 0 (count and size of the negative ones: the light table is squeezed to rank 32, so small negative numbers can appear). The specular part of the shading reflects the picture, not the tents: turn it off or account for it, and say which.

## C. Does it leak?
Set the lamp to zero, key off: every pixel of `skin, jewel, lace` must be exactly 0. Then find the darkest thing that could still be a cheat: grep the shaders of `src/wgsl` for constants added to light (ambient, floor, fill, rim). List every hit with file and line and your verdict.

## How
- All rendering through `tools/slot.sh` (two cores, many people). Scripts in `audit/`. Raw data in `audit/data/` (gitignored is fine). No downloads.
- Keep `trace/audit.md` as you go: what you did, what came out wrong first, the numbers, how to repeat them.
- Look at every picture you make at full size before you believe it.

## Your last message (read by the integrator, not the user)
Numbers of A, B, C in one table with how each was measured; a paragraph of at most 90 words I can print on the notes page, plain English, first person, no adjectives, no claims beyond the numbers; the biggest difference between ours and Cycles and where it comes from; anything that is wrong and should be fixed before release, with file and line; what you could not check.
