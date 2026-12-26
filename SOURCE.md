# The source

Everything the published files were built from, and how it came about. The files at the top of this repository (`index.html`, `app.js`, `data/shaders.json`) are the output of this build.

## Build it

```sh
npm ci
mkdir -p page/files && cp film.mp4 pair.webp poster.webp page/files/
npm run build           # src + page + data -> dist/
node tools/serve.mjs 8123
```

Then open <http://localhost:8123>. With the versions in `package-lock.json`, `dist/` comes out byte for byte the same as the published files.

## Look at it without a browser

Software Vulkan is enough.

```sh
./tools/iso.sh --views hero,side,behind,ring --out look       # framings: tools/views.mjs
node tools/film.mjs --h 540 --stills 11,24,40.5,97.5,111.8    # moments of the film -> film/
node tools/film.mjs --h 900 --from 0 --to 130 --part 6        # the whole film in slices; goes on where it stopped
```

The recorder draws the words in Old Standard TT, which has to be installed in the system (`@fontsource/old-standard-tt` brings it along).

## Let Blender run the loop

Blender's path tracer starts from one lit patch in a corner, follows the rule by itself, and should end at the same photograph. Needs `npm ci` and Python 3.13, and about four minutes on two CPU cores.

```sh
pip install bpy==5.3.1 opencv-python-headless
python audit/own_loop.py                  # writes audit/own_loop_0.png; exit code 1 if the two end up too far apart
python audit/own_loop.py --pose 7         # another moment of the hand, one that lies between two baked ones
python audit/own_loop.py --fault near     # a planted fault, the screen 5 mm too near: this one has to fail
```

It does not notice a screen 5 mm too far, or skin that gives back 10 % less light. The head of the file says what it can see.

## Make the README's pictures

The page's own engine, seen wide and frame by frame. About an hour on two CPU cores.

```sh
node tools/readme_title.mjs                          # the word and one pixel, solved at 97 places
node tools/readme.mjs rule --w 528 --h 660           # four first pixels, thirty passes each
node tools/readme.mjs walk
node tools/readme.mjs closer
node tools/readme.mjs open --to 228 --air 1024       # the opening: a finer grid for the light in the glass than the page's 512
node tools/readme.mjs open --from 228
for s in title walk one rule closer; do python3 tools/readme_cut.py $s; done      # crops, words, AVIF and WebP -> media/
```

## Where things are

| Path | What it holds |
| --- | --- |
| `CONTRACT.md` | What everybody agreed on before anybody built: the idea, millimetres, the light API, who owns what |
| `src/engine.js` | One turn: move, multiply light by matrix, look, let what was seen be the next light |
| `src/film.js`, `src/clock.js` | The film as a function of time |
| `src/wgsl/reduce.wgsl` | The picture becomes the lamp. The whole idea is in this file |
| `src/modules/` | skin, jewel, lace, thread (the opening), pane, air (R-HRC), lens (tone, focus, the dive), sound |
| `page/` | The page and its notes, before they are joined into `index.html` |
| `data/score.js` | The room's own matrix for the sound, bundled into `app.js` |
| `bake/` | What made `data/`: light transport by path tracing (C), diffusion in skin, squeezing to rank 32, tracing the net and the yarn back out of the published lace map |
| `tools/` | Build, server, renders without a browser, the film recorder, tests, the score, the README's pictures (`readme*`) |
| `audit/` | The second opinion: the same lamp in Blender Cycles, Blender running the loop by itself (`own_loop.py`), the loop against `numpy.linalg.eig`. `audit/proto/` is the first proof of the idea, and the Blender scene the audit reuses |
| `trace/` | How each part came about, written by whoever built it, with the pictures that were wrong and the scripts they made for themselves |
| `POSTMORTEM.md` | How the whole thing went |

## Paths

Building and serving work anywhere. Many of the other scripts were only ever run on one machine and still have its paths in them (`/home/claude/...`, Chrome, Playwright, the unpacked assets of lace-glove-webgpu). They are kept as they were.

## Numbers

| | |
| --- | --- |
| Eight random first pixels, average difference of the lamps after 10 / 20 / 30 passes | 4.1 % / 0.16 % / 0.004 % |
| Shrink factor per pass, the second eigenvalue over the first | .72 |
| Lamp of the loop against numpy's eigenvector of the measured 180 x 180 matrix, red / green / blue | 3.8 / 2.5 / 1.4 % apart |
| Our picture against Cycles, same lamp, nothing scaled: total light | +6.5 / +4.3 / +5.0 % |
| Correlation; mean difference in the brighter half and the darker half | .98 to .99; 9 to 10 %, 15 to 21 % |
| Blender running the loop by itself: the lamp it settles on against ours, red / green / blue | 3.8 / 4.4 / 4.6 % apart |
| Correlation of the two photographs | .97 to .98 |
| Picture with no lamp | exactly 0 |
| R-HRC, p to q against q to p; against rhrc-ts; against brute force | 0.02 %; 0.07 %; 1.9 % |

Not measured: speed on any real graphics card, Safari, iPhone. Everything here was rendered in software.
