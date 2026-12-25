https://github.com/user-attachments/assets/f8f021a8-119f-47be-acb8-bbb834e2a938

<p align="center">
  <a href="https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="media/title_tall_still.webp">
      <source media="(prefers-reduced-motion: reduce)" srcset="media/title_still.webp">
      <source media="(max-width: 600px)" type="image/avif" srcset="media/title_tall.avif">
      <source type="image/avif" srcset="media/title.avif">
      <img src="media/title.webp" width="100%" alt="Eigenlicht. The word has two i's and there is only one pixel, so it walks from one to the other. Its red, green and blue lamps light the letters and throw coloured shadows between them.">
    </picture>
  </a>
</p>

<p align="center">A two-minute real-time film and toy. One pixel lights a hand in a lace glove; the screen shows what it lights, and that picture becomes the next lamp, until a photograph has made itself.</p>

<p align="center">
  <b><a href="https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG">See it live</a></b>
  &nbsp;·&nbsp;
  <a href="film.mp4?raw=true">Download the film</a>
  &nbsp;·&nbsp;
  <a href="#run-it">Run it</a>
</p>

<p align="center">
  <a href="https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="media/walk_tall_still.webp">
      <source media="(prefers-reduced-motion: reduce)" srcset="media/walk_still.webp">
      <source media="(max-width: 600px)" type="image/avif" srcset="media/walk_tall.avif">
      <source type="image/avif" srcset="media/walk.avif">
      <img src="media/walk.webp" width="100%" alt="The camera walks once round a sheet of glass in a black room. From the front the glass shows a photograph of a hand in a lace glove. From the side the photograph folds into a line, and behind it stands the hand it was lighting. From behind, the hand is a silhouette against its own picture. Subtitles: This is the picture. That is what it lights. There is no other lamp in the room.">
    </picture>
  </a>
</p>

*Eigenlicht*, “own light”, is a nineteenth-century German word for the faint light people report seeing in total darkness. Here it is meant literally: the glass is your screen, its pixels are the only lamps in the room, and the picture on it is lit by nothing but itself.

## One pixel

<p align="center">
  <a href="https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="media/one_tall_still.webp">
      <source media="(prefers-reduced-motion: reduce)" srcset="media/one_still.webp">
      <source media="(max-width: 600px)" type="image/avif" srcset="media/one_tall.avif">
      <source type="image/avif" srcset="media/one.avif">
      <img src="media/one.webp" width="100%" alt="One take. A white dot in the dark turns out to be a red, a green and a blue lamp standing among the twisted threads of a lace net. The camera pulls back until a whole glove lies flat in red and blue light. Then the glove fills, curls and becomes a hand. Subtitles: One pixel. White is three lamps, standing close together. Every point of the glass lights every other point. A glove, lying flat. Give each point one more number.">
    </picture>
  </a>
</p>

White is a red, a green and a blue lamp, side by side. Their light runs through the glass, thread by thread, and every point lights every other point. On a grid of 512 × 512 that is 68,719,476,736 pairs, solved again for every frame, without noise, by [Reciprocal HRC](https://orionreed.github.io/radiance/reciprocal-hrc/). Red floods one side and blue the other because the three lamps stand in each other's way. The title above is lit by the same solver.

Then every point of the flat glove gets one more number, its depth, and it becomes a hand.

## The rule

<p align="center">
  <a href="https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="media/rule_tall_still.webp">
      <source media="(prefers-reduced-motion: reduce)" srcset="media/rule_still.webp">
      <source media="(max-width: 600px)" type="image/avif" srcset="media/rule_tall.avif">
      <source type="image/avif" srcset="media/rule.avif">
      <img src="media/rule.webp" width="100%" alt="The same hand several times, each lit by a different single pixel: from the left, from above, from below. Pass by pass the pictures grow alike, from 95 % different at the start to 0.013 % after thirty passes. Subtitles: Different first pixels. Whatever the screen lights, the screen shows. One photograph.">
    </picture>
  </a>
</p>

Whatever the screen lights, the screen shows. Whatever it shows, lights. Each pass multiplies the picture by the same matrix $A$, which stands for “light the hand and look at it”:

```math
I_{k+1} = \frac{A\,I_k}{\lVert A\,I_k \rVert} \qquad\longrightarrow\qquad A\,I = \lambda\,I
```

What is left in the end is the one picture that comes back as itself, the matrix's dominant eigenvector. It does not depend on the first pixel. The numbers under the pictures are measured: the share of the light that still differs between the two that are least alike.

## Closer

<p align="center">
  <a href="https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG">
    <picture>
      <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="media/closer_tall_still.webp">
      <source media="(prefers-reduced-motion: reduce)" srcset="media/closer_still.webp">
      <source media="(max-width: 600px)" type="image/avif" srcset="media/closer_tall.avif">
      <source type="image/avif" srcset="media/closer.avif">
      <img src="media/closer.webp" width="100%" alt="The photograph of the hand is enlarged towards the pearl on its ring until it is squares, then three numbers in every square, then rows of red, green and blue lamps. They go out one by one until a single pixel is left, and then that one too. Subtitles: Closer. There is no hand in here.">
    </picture>
  </a>
</p>

The picture that lights the hand is 432 × 540 pixels, three numbers each, and every number is a lamp. That is where the film ends, and where it begins.

## A second opinion

<p align="center"><img src="pair.webp" width="640" alt="The same hand in a lace glove twice, side by side, hard to tell apart"></p>

Left: Eigenlicht. Right: Blender's path tracer with the same lamp and nothing scaled to make the two agree. The whole picture carries 4 to 7 % more light here, and the two correlate at .98 to .99. With every pixel dark, the brightest number in the picture is exactly 0. How it was checked and what is simplified is under Notes on the [live page](https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG); all the numbers are in [SOURCE.md](SOURCE.md#numbers).

## Run it

It is a static page with nothing to install or build. It loads its data over HTTP, so serve the folder instead of opening `index.html` from disk:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. It runs live in a browser with WebGPU (Safari 26, Chrome or Edge); any other browser plays the recording, `film.mp4`.

## What is here

| Path | What it holds |
| --- | --- |
| `index.html` | The page, its styles and the notes |
| `app.js` | All the code, as an unminified bundle. The vgpu library comes first; the piece itself starts at the line `// src/params.js`, and a comment like that marks where each original file begins |
| `data/shaders.json` | 40 WGSL shaders with their comments, each as text under `wgsl` |
| `data/geo.json` | The meshes and the hand's movement |
| `data/light.json` | The light table: 237,044 rows of 32 numbers |
| `data/flat.json` | The glove laid flat |
| `data/thread.json` | The net and yarn of the opening |
| `data/*.webp` | Lace and skin textures |
| `data/score.mp3` | The film's sound |
| `film.mp4` | The recording, with sound: 130 seconds, 720 × 1280 |
| `poster.webp`, `pair.webp` | A still, and the comparison with Blender shown in the notes |
| `media/` | The moving pictures on this page |

The source is here as well. The page is built from `src/` and `page/`; `tools/` builds it, renders it without a browser and records the film; `bake/` made the files in `data/`. The pictures above come out of the same engine, a frame at a time (`tools/readme.mjs`). How it came about, wrong turns included, is in `trace/` and [POSTMORTEM.md](POSTMORTEM.md). [SOURCE.md](SOURCE.md) has the build steps and the rest of the map.

## Credits and licence

The hand, its glove pattern and its movement are Maxim Esipov's [lace-glove-webgpu](https://github.com/Qwinty/lace-glove-webgpu). The flat light solver is a port of [rhrc-ts](https://github.com/donpark/rhrc-ts), after [Orion Reed's method](https://orionreed.github.io/radiance/reciprocal-hrc/). It runs on [vgpu](https://vgpu.sh). Their licences are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Eigenlicht itself is under the [MIT License](LICENSE).
