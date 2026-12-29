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

## Settle in six looks

The loop keeps only its latest look. `src/settle.js` keeps the last six and mixes them, and the light is where the loop alone would have it after about sixteen. When the hand jumps with its light still on, four were enough in the one jump tried, from 0 s to 5 s. The dark lamp the engine starts with is as good a start as any. One lit patch in a far corner is not: six looks can leave the lamp 3 % off, eight under 1 %.

The stills of `tools/iso.mjs` use it: eight turns for a new pose instead of fourteen, and closer to the settled picture. The page does not, so `dist/` comes out the same.

```js
import { settle } from '../src/settle.js';
await settle(E, set);      // six looks, then the mixture is the lamp
E.turn(set);               // draws the settled picture
```

```sh
node tools/fewer_looks.mjs               # against 45 looks: two moments of the hand, six first patches; about six minutes on two CPU cores; exit code 1 if a lamp ends up too far off
node tools/fewer_looks.mjs --looks 3     # too few: this one has to fail
python3 audit/fewer_looks.py             # numpy mixes the same lamps
```

## Where things are

| Path | What it holds |
| --- | --- |
| `CONTRACT.md` | What everybody agreed on before anybody built: the idea, millimetres, the light API, who owns what |
| `src/engine.js` | One turn: move, multiply light by matrix, look, let what was seen be the next light |
| `src/film.js`, `src/clock.js` | The film as a function of time |
| `src/wgsl/reduce.wgsl` | The picture becomes the lamp. The whole idea is in this file |
| `src/settle.js` | The settled light after six looks. For the stills of `tools/iso.mjs`, not for the page |
| `src/modules/` | skin, jewel, lace, thread (the opening), pane, air (R-HRC), lens (tone, focus, the dive), sound |
| `page/` | The page and its notes, before they are joined into `index.html` |
| `data/score.js` | The room's own matrix for the sound, bundled into `app.js` |
| `bake/` | What made `data/`: light transport by path tracing (C), diffusion in skin, squeezing to rank 32, tracing the net and the yarn back out of the published lace map |
| `tools/` | Build, server, renders without a browser, the film recorder, tests, the score, the README's pictures (`readme*`) |
| `audit/` | The second opinion: the same lamp in Blender Cycles, the loop against `numpy.linalg.eig`. `audit/proto/` is the first proof of the idea, and the Blender scene the audit reuses |
| `trace/` | How each part came about, written by whoever built it, with the pictures that were wrong and the scripts they made for themselves |
| `POSTMORTEM.md` | How the whole thing went |

## Paths

Building and serving work anywhere. Many of the other scripts were only ever run on one machine and still have its paths in them (`/home/claude/...`, Chrome, Playwright, the unpacked assets of lace-glove-webgpu). They are kept as they were.

## Numbers

| | |
| --- | --- |
| Eight random first pixels, average difference of the lamps after 10 / 20 / 30 passes | 4.1 % / 0.16 % / 0.004 % |
| Shrink factor per pass, the second eigenvalue over the first | .72 |
| After six looks, the loop alone, worst of two moments and six first patches: lamp off by, picture off by | 6.7 %, 11.0 % |
| After six looks, mixed | 0.25 %, 0.40 % |
| After sixteen looks, the loop alone | 0.31 %, 0.46 % |
| A still of a new pose (`hero`): turns; pixels off by 3 steps of 255 or more | 8; none. With the loop alone 14; 5.1 % |
| Lamp of the loop against numpy's eigenvector of the measured 180 x 180 matrix, red / green / blue | 3.8 / 2.5 / 1.4 % apart |
| Our picture against Cycles, same lamp, nothing scaled: total light | +6.5 / +4.3 / +5.0 % |
| Correlation; mean difference in the brighter half and the darker half | .98 to .99; 9 to 10 %, 15 to 21 % |
| Picture with no lamp | exactly 0 |
| R-HRC, p to q against q to p; against rhrc-ts; against brute force | 0.02 %; 0.07 %; 1.9 % |

Not measured: speed on any real graphics card, Safari, iPhone. Everything here was rendered in software.
