# air3d: light in a room, from flat solvers

*Files: `src/air/solver3d.js`, `src/air/tables3d.js`, `src/air/rhrc3d.wgsl` (the solver, plain WebGPU, no library), `src/air/reference3d.js`, `src/air/test3d.mjs` (the checks), `src/air/room3d/` (a live room: `python3 -m http.server 8123` in the repo, then `localhost:8123/src/air/room3d/`).
Nothing the film uses was changed, and `tools/build.mjs` does not pick any of this up.*

## 1 · How it works

Fill the room with flat, upright slices, side by side. Each is a flat world, and `air_rhrc.wgsl` knows how to light a flat world. Turn the pile a little, do it again, and add up. After half a turn every straight line in the room has been inside a slice. Two things make the sum right:

- **A slice is a relabelling, not a cut.** For a direction on the ground with slope t (|t| <= 1), column x', height y of slice q is voxel (x', y, q + round(t (x' - middle))). The N slices of one direction use every voxel exactly once. Nothing is resampled, so nothing blurs, and p → q stays q → p.
  A slice that leaves the room on one side comes back in on the other; between those two columns stands a shut door.
- **Steep rays count less.** All upright slices share the vertical, so lines crowd together there. Each ray is weighed with the cosine of its climb, in the cone tables. Without it, light from the side counts 36 % too little (2 / pi), and light from straight above far too much.

Per direction and orientation: `halve`, `up` x 5, `down` x 5, `gather` at 64^3. Workgroup z is the slice, so one dispatch does all 64 at once. Then one `resolve` writes two 3D textures: mean radiance, and which way it is going.

**How long is a ray?** Every ray is made of steps one column wide, flat or slanted, so its length comes out as a straight line in the slope where it should be sqrt(1 + s^2). The pair in Orion Reed's playground, 0.96043387 and 1.3582586, keeps the worst direction as small as it can be: 4.0 %.
That is an old rule, "alpha max plus beta min". It is also 1.3 % too long on average, and every small lamp came out that much too bright. `chords(A, B)` in `tables3d.js` is right on average over the sphere instead: both true lengths times 2 / (1 + P / sin P), P the angle between the two steps.
It costs nothing. The worst direction goes from 5.9 % to 7.8 %, whole rooms do not notice. In a flat world the same idea gives 0.9481 and 1.3408, which are Verwer's weights for distance maps (1991).

## 2 · Numbers (`node src/air/test3d.mjs --big`, software Vulkan)

Against 8192 straight rays per voxel, in a room with a ceiling lamp, a pillar, a table, a screen and haze. Mean difference, in the open / in voxels that touch something solid:

| directions | 32^3 | 64^3 |
| --- | --- | --- |
| 8 | 9.5 % / 4.6 % | 7.9 % / 4.0 % |
| 16 | 5.7 % / 3.7 % | 3.9 % / 2.6 % |
| 32 | 4.3 % / 3.3 % | **2.5 % / 2.2 %** |
| 64 | 4.3 % / 4.1 % | 2.2 % / 2.4 % |

| check | N | result |
| --- | --- | --- |
| GPU (f16) against the same sum in f64 on the CPU, random lamps, walls, cloth, haze | 32 | **5.2e-4** |
| 8 directions turned 8 times against 64 at once | 64 | **0.00 %** apart |
| p → q against q → p, 14 random pairs through walls, cloth, haze | 32 | mean **2.4e-4**, worst 8.5e-4 |
| everything has radiance 1, 1 comes in from outside | 32 | **0.9995 .. 1.0000**, flow <= 0.0001 |
| small lamp x inverse square, at 8 to 32 voxels | 64 | **1.001 .. 1.005** (1.015 .. 1.018 with the playground's rule) |
| the same, by climb 0-30, 30-60, 60-90 degrees | 64 | 1.006, 0.985, 1.024 |
| wall one voxel thin whose voxels meet only at edges, slope 1 and 0.6 | 64 | **0.000 %** gets behind it |
| solve(p - m) against solve(p) - solve(m): negative lamps | 32 | 1.8e-4 |

## 3 · Cost

| | 32^3 | 64^3 | 128^3 |
| --- | --- | --- | --- |
| memory, with its own textures | 8 MB | 66 MB | 215 MB (32 slices at a time) |
| dispatches, 16 directions | 321 | 385 | 1793 |
| one direction, lavapipe on 2 cores | 42 ms | 410 ms | |
| one direction, M4 Pro, **estimated** | 0.2 ms | 2 ms | |

**No real GPU has run this yet.** The estimate scales lavapipe's times for the flat solver (590 ms at 512, 2436 ms at 1024) to what rhrc-ts publishes for an M4 Pro (3.0 and 13.7 ms). The button *Measure this GPU* in the room gives the real number.

For VR: the light lives in the room, not in the picture. One solve serves both eyes, and it may run at half the display's rate.

## 4 · Dead ends and what the picture showed

1. **Turning the slices for real.** The first version cut turned slices out of the volume with bilinear reads and put the result back the same way. In the open it was fine (1.3 % at 128^3). Beside walls it was 10 % off, because a wall read between two voxels is half a wall.
   Rescaling the glow of half-covered voxels hid that, and quietly broke reciprocity. Relabelling voxels ended the whole class of problems, and is about six times faster.
2. **Relabelling alone leaks.** Where a slice steps sideways it passes between two voxels that touch only at an edge. A diagonal wall one voxel thin let 23 to 38 % through. Now every such step has a door, as shut as those two voxels are both solid.
3. **Fewer than about 32 directions draw curtains.** A small lamp is seen by a voxel only if a direction happens to meet it. `trace/shots/air3d_turn.webp`, left: 8 directions. Middle: the same 8, turned a little every frame. Right: the same at 32^3.
   rhrc-ts's "tent", which removes the hair round lamps in 2D, does nothing here: the gaps are between slices, not inside them.
4. **The fan that stood still.** The solver took the next fan only while it kept its own running mean. The room passes its own `share`, so it got the same 8 directions for ever: broad bands on the walls that looked like a property of the method. The test now asks for it.
5. **Shimmer.** With new light counting 40 %, the turning shows while the lantern walks: 4.5 levels of 255 from frame to frame (95th percentile, 8 directions at 32^3). At 20 % it is 2.2, and the light trails by about five frames.
   At rest the share shrinks towards 1/64. A fixed 1/8 never settles: a sixth of the turning stays visible.
6. **Half a floor.** At 32^3 a floor two units thick can fall half into each of two voxels. Two half-open voxels let light through a floor. Walls and floors are now solid from 45 % coverage up.
7. **A dead GPU looks fast.** After a graphics process has died, `onSubmittedWorkDone` returns at once and the page proudly showed 60 frames a second of nothing. The room now treats that as lost, tries the small grid first, and does not offer a setting it expects to take longer than 1.2 s a frame.

## 5 · Limits

- One bounce per solve: light that has to go round three corners arrives three frames later.
- A wall lit from one side glows on both, unless it is two voxels thick.
- Compiled pipelines are shared per device and size, so changing directions is free. Changing the grid compiles again.
- Not tried: both orientations in one dispatch (fewer barriers), a grid that is not a cube.
