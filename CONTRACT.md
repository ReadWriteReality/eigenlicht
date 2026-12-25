# EIGENLICHT: the contract

*Eigenlicht*, German, "own light": the faint light an eye sees in total darkness. Here it is also literal. The picture on the
screen is an eigenvector: it is lit by nothing but itself.

You are one of several authors building **one** real-time piece in WebGPU (library: `vgpu`). Read this whole file before
writing a line. It is binding. If the prose and the code disagree, tell the integrator: one of them is wrong and it may be mine.

---

## 1 · What it is

A dark room with no lamp in it. A sheet of glass stands in the dark. Behind it, a hand in a white lace glove. The sheet of
glass is *your screen*, and its pixels are the only lamps in the room.

Light one pixel. Its light falls on the lace. What the screen's eye sees of that, the screen shows. What the screen shows,
lights the hand again. Four turns later there is a photograph. Forty turns later it has stopped changing, and it is **the
same photograph whichever pixel you began with**. Nobody drew it, nobody lit it. It is what is left when the arithmetic agrees
with itself: the dominant eigenvector of "light it, look at it, show it".

The piece is a two-minute film that runs live and loops, and then a toy. Its beats:

1. **One pixel.** Black. A single pixel. We go close, and white turns out to be three lamps side by side: red, green, blue. They
   stand in the glass among the threads of a lace glove lying flat. Light runs through the glass, thread by thread, and every thread
   throws a fringed, three-coloured shadow. (Flatland. The solver is Reciprocal HRC: every point to every point, 512² × 512² pairs.)
2. **One more number.** We pull back: the glove lies flat like a sewing pattern. Then depth is added. It fills, curls, becomes a hand.
3. **The rule.** Whatever the screen lights, the screen shows. Pass 1, 2, 3 … the hand arrives out of its own light. It moves.
4. **The side.** The camera walks round. The photograph collapses into a thin sheet of light, and there, behind it, is the hand it was
   lighting all along. Lit air, shafts between the fingers, glowing glass edges. From behind: lace against the lamp.
5. **The pearl.** The picture is in the pearl too.
6. **Closer.** A digital zoom, not a move. The hand becomes squares, one square, three lamps. Black. One pixel. It begins again.

Feeling: a private, slightly dangerous tenderness. Candle-warm light, huge black. **Reference vocabulary:** Georges de La Tour's candle
paintings, Caravaggio's hands, flatbed-scanner photography, Roger Deakins at night, the macro work of a jewellery photographer, frost on a window
with a streetlamp behind it. NOT: neon, sci-fi HUD, particles, "AI hand touches human finger", glitch effects, lens-flare spectacle.

### The one rule that makes the piece true

**All light leaves a pixel.** There is no ambient, no fill, no rim, no key light, no environment map, no fake sky. If your surface is too dark
somewhere, that is because no pixel's light reaches it, and the dark is correct. If you find yourself adding a constant to make something
visible, stop: the missing thing is transport (a bounce, a scatter, a reflection of the picture), and that you may add, if you can say in one
sentence which pixel it came from. Beauty by honesty. We publish the maths next to the picture and an independent path tracer (Blender Cycles) checks
it, so a cheat would be found, by us, in public.

---

## 2 · Coordinates and datum (src/params.js)

**Millimetres. One frame of reference for everyone.** Origin = middle of the hand, **+x right, +y up, +z towards the viewer**.

- **EYE**: at (0, 0, 750.7), looks down −z, 20° vertical field of view, 4:5. This camera makes *the picture*. It never moves.
- **PANE**: glass at z = 75 (lamp face, towards the hand) to z = 79 (front face, towards the eye), half width `D.hw` = 95.31, half height `D.hh` = 119.14.
  A picture pixel IS the point of the pane where the eye's ray through that pixel crosses z = 75. Picture uv (0,0) = top left = (−hw, +hh).
- **HAND**: x −170..102, y −326..107, z −90..57. So at least 18 mm of air between hand and glass. The arm leaves the frame at the bottom left.
- **VIEW**: whatever camera the visitor looks through. `null` = the EYE itself. When the view is elsewhere, a second small render through the EYE keeps feeding the pane.
- **FLAT GLOVE** (beat 1–2): the two pattern pieces lie ON the lamp face (z ≈ 74.4). Vertex attribute `flat_` (geometry extra `'flat'`, decode with `flatVtx`) is each vertex's place on the pane, seams closed; `flatPos(uv, …)` is the same as an affine map, right away from the seams. `morph` 0 = flat, 1 = worn, and `unfold()` in `core.wgsl` is the path between, shared by cloth and skin so they never part.

HIGH/MED/LOW confidence is noted per row in `params.js`. HIGH rows do not move.

## 3 · How light is computed (read `src/engine.js`, it is short)

One turn: `pose` (the hand's vertices = mean + 8 numbers × 8 modes) → `weights` (lamp × the bake's basis) → `glow` (per vertex side: 32 numbers · 32 numbers = the light on
it) → render → `reduce` (the picture, averaged over 12 × 15 tents and divided by an 8-norm per colour, is the next lamp).

- `lit[row]` holds, per vertex **side**: `e` = radiance a perfectly white surface would send out there (irradiance / π), rgb, already with shadows, lace, three to four bounces and
  scattering under the skin. And `d` = first moment (vector) of the *direct* light, for relief: use `relief(n0, n, e, d)`. **Multiply `e` by your albedo and you have
  the diffuse light. Do not add AO, do not add bounce: they are in it.** Skin's `e` is already diffused under the skin. It was path traced offline, 12 poses, interpolated.
- `lamp[180]` = exposure gain per colour, `lamp[181].rgb` = factor from *picture radiance* to *pane radiance* (the pane burns about 5× brighter than the picture looks).
- **Anything shiny reflects the picture**: `hitPane(p, r, sc.pane)` → uv → `textureSampleLevel(picture, lin, uv, lod) * lamp[181].rgb * on * sc.picOn`. The picture is its own environment map.
- **The one lit pixel** (`sc.key` = x, y, radius, on; `sc.keyCol.rgb` = radiance × area / π): a point lamp on the pane, lit directly per fragment with `cosθ_surface · d.z / r²`
  (see `keyLight` in skin.wgsl), hard shadows. Shadow map: `keyShadow` (integrator renders `skin.casters` into it if you provide `casters`; module `skin` owns how it is rendered).
- Light running inside the glass / in the air: texture `fluence` (rgba16float, N×N), written by the air module. `sc.win` says which square of the pane (macro) or that it is the screen.

## 4 · Module signature

```js
export default async function name(E) {          // E = engine. E.V = vgpu functions, E.gpu, E.R buffers, E.S samplers, E.maps textures, E.shader(name) -> src/wgsl/name.wgsl
  return { name: 'name',
    update(t, s, cam) {},                        // t = ABSOLUTE seconds, s = E.state (signals), cam = view camera numbers
    compute(pass, s) {}, pre(frame, s) {},       // before the surfaces are drawn
    opaque(pass, view, cam) {}, cloth(pass, view, cam) {}, late(pass, view, cam) {},   // view = 'eye' | 'view'; do d.set({ cam }) before pass.draw(d)
    post(frame, s) {},                           // after the picture exists
  };
}
```

`E.bind(draw, sh)` connects every shared binding your shader declares by name: `cam sc vtx lit lamp picture lin keyShadow cmp fluence`. Your own bindings go in group 1.
Every surface fragment returns `Surf` (`core.wgsl`: colour + aux). Two calls at the same `t` and state must give the same picture: no `Math.random()`, no wall clock.
vgpu docs are offline: `npx vgpu docs cat getting-started.md`, `npx vgpu docs find <symbol>`, `npx vgpu check src/wgsl/x.wgsl`.

### Signals (`E.state`), the shared bus

`time · morph · skinOn · glassOn · key[4] · keyCol[4] · picOn · closed · seed · rate · keep · exposure` (core) · `win[cx,cy,half mm] · onPane · inGlass · haze · macro · sub` (flatland stage) ·
`dive · diveAt · fade · grain · focus · aperture` (lens). Set by the film/toy, read by you. Need another? Name it in your handoff and default it locally.

## 5 · Ownership, drawn at the seam

| module | files it may write | owns | does not own |
| --- | --- | --- | --- |
| **skin** | `src/modules/skin.js`, `src/wgsl/skin*.wgsl`, `src/wgsl/shadow.wgsl` | skin under the glove, bare arm, nails, vellus hair, shadow map of the lit pixel, thread shadows ON skin | threads |
| **lace** | `src/modules/lace.js`, `src/wgsl/lace*.wgsl` | glove, fold, band, ruffle, loose fibres, flat→worn morph of cloth, light through cloth from behind | shadows on skin |
| **jewel** | `src/modules/jewel.js`, `src/wgsl/jewel*.wgsl` | gold, pearl, the picture inside the pearl | |
| **pane** | `src/modules/pane.js`, `src/wgsl/pane*.wgsl` | the sheet of glass as an object in space: picture on it, lamp face behind, lit edges, visible pixels up close | the air round it |
| **air** | `src/modules/air.js`, `src/air/*`, `src/wgsl/air*.wgsl` | the R-HRC solver, `fluence`, lit air in front view and from the side | |
| **thread** | `src/modules/thread.js`, `src/wgsl/thread*.wgsl`, `bake/thread*`, `data/thread*` | beat 1: the macro stage, three sub-lamps in the lace, the pull-back to the whole flat glove | the solver |
| **lens** | `src/modules/lens.js`, `src/wgsl/lens*.wgsl` | light → screen numbers: tone, depth of field, lit air composite, grain, the dive into pixels | |
| **sound** | `src/modules/sound.js`, `tools/sound*` | the score | |
| integrator | everything else: `params.js engine.js core.wgsl data.js mat.js tools/*`, this file | | |

**You write only your files.** Others are editing theirs right now. Need something from a shared file? Do it locally in your own file and say so in your handoff.
Never `git add/commit/checkout/stash`; the integrator commits. Never kill processes you did not start.

## 6 · Budget (it must run on a phone)

Target: iPhone-class GPU at about 1170 × 1460, 60 fps, and a workstation at 4K. No timestamps here (software renderer), so budget by counting: surface shaders ≤ ~14 texture samples and no loops
over ~8; no extra full-resolution passes outside lens/air; total new download per module ≤ 1.5 MB; at most 8 storage buffers per stage; no feature that WebGPU core lacks.

## 7 · The loop: this is the job

You cannot see your scene in your head. So:

```bash
cd /home/claude/eigen
./tools/iso.sh --views hero,side,ring,lace --out <yourmodule>       # render framings (goes through a queue: two cores, many authors)
./tools/iso.sh --views ring --out <yourmodule> --size 800x1000      # one framing, larger
./tools/iso.sh --only <yourmodule> --views hero                     # your module alone
./tools/iso.sh --mods skin,jewel,lace --views pixel --set '{"key":[30,40,0.35,1]}'     # which modules, and any signal overridden
```

Views (tools/views.mjs): `hero alive pixel ring lace cuff side edge behind flat half`. PNGs land in `shots/<out>_<view>.png`, a sheet in `shots/sheet_<out>.png`.
Then **open the PNG with the Read tool and look at it**, at full size for judging, the sheet only for finding. Expect the first render to be badly wrong. Do **at least six** render-and-look
cycles. Name the symptom visually first, form one hypothesis, probe it with one render. Measure brightness with numpy, never by eye against black.
Keep renders small (540×675) until you judge detail. Prefix long commands with `./tools/slot.sh`. Rendering is CPU-only and shared: never run more than one render at a time.

Reference for real light: `/home/claude/proto/out/seq1.png`, `sides.png` (Cycles, crude materials, correct light) and the photographs of the original project in
`/home/claude/src/lace-glove-webgpu/refs/` and `docs/` (for materials: skin, thread, gold, pearl. Their light is a window; ours is the picture).

## 8 · Craft

- **It must read with no post at all.** Lens and haze may only add.
- **Compare numbers, not moods.** Skin in light sits near linear (0.55, 0.36, 0.28) × light; thread is the brightest diffuse thing; pearl highlights may clip, nothing else.
- **Dark is a colour here.** Two thirds of every frame is black. Spend detail where light falls off: that edge is where the eye lives.
- **Detail where the camera goes**: hero (5.7 px/mm at 1350 px), ring and lace close-ups (15–25 px/mm), side and behind.
- **No shimmer**: hexagonal net at a distance is a moiré machine. Use mips and anisotropy honestly.

## 9 · Trace

Keep `trace/<yourmodule>.md`: what you tried, what the picture showed, what you changed, dead ends included, with the shot names. Copy telling failures to `trace/shots/`. It is part of the deliverable:
the next builders read it.

## 10 · Handoff

Your final message is read by the integrator, not the user. Under 450 words: what you built; numbers you decided that others could collide with (with confidence); signals you need and their
meaning/default; what you could NOT determine; samples/loops per fragment, bytes added; how many render-and-look cycles you ran and **the last defect you found and fixed** (if you cannot name one,
you did not run the loop); anything in the integrator's files you believe is wrong.
