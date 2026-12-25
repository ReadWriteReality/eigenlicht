# jewel: gold, pearl, the picture in the pearl

Private framings: `film` = the film's own push-in (eye 70,38,300 → 44.5,26,34, fov 7.5), `macro` (17 mm high), `pearl`, `left/right/back/below/shank`, `pixfilm/pixnear` (one pixel).
Scripts that made the numbers: `trace/jewel/*.py, walk.c`. Shots: `trace/shots/jewel_*`.

## Cycle 0: look at v0 and at the truth
v0 (`jewel_01`, left): pearl lit by one blurred mirror lookup, so black holes wherever the normal turns away; gold two flat yellow patches in thick black outlines.
Before writing a shader I put the converged picture on the pane in Cycles and made the pearl a perfect mirror. Two things nobody had said: the pane is mirrored only on the pearl's **left flank**
(the pearl's axis points 54° away from the lamp), and the **little finger stands in front of the left half of the picture**. The pearl never sees the whole hand; it sees its right half past a finger.

## Cycle 1: a very small ray tracer
One mirrored ray per pixel. It can end in four things: the pane (picture mip or anisotropic, footprint from ray differentials, so curvature × distance), the hand (8 capsules from `M.focus`, already animated),
the ring itself, nothing. What the hand sends back is read off the picture: the picture *is* the record of the hand's radiance. v1 already matched Cycles in where every bright shape sits.
