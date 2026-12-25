# Eigenlicht

A two-minute real-time film and toy. One pixel lights a hand in a lace glove; the screen shows what it lights, and that picture becomes the next lamp, until a photograph has made itself.

<img src="poster.webp" width="320" alt="A hand in a lace glove, dimly lit, beside a sheet of glass that shows the same hand brightly">

[See it live](https://claude.ai/artifact/SG7sbV4YQdMKhrab8ohSsG). The Notes button on the page explains how it works, how it was checked and what is simplified.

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
| `film.mp4` | The recording: 130 seconds, 720 × 1280 |
| `poster.webp`, `pair.webp` | A still, and the comparison with Blender shown in the notes |

The source is here as well. The page is built from `src/` and `page/`; `tools/` builds it, renders it without a browser and records the film; `bake/` made the files in `data/`. How it came about, wrong turns included, is in `trace/` and [POSTMORTEM.md](POSTMORTEM.md). [SOURCE.md](SOURCE.md) has the build steps and the rest of the map.

## Credits and licence

The hand, its glove pattern and its movement are Maxim Esipov's [lace-glove-webgpu](https://github.com/Qwinty/lace-glove-webgpu). The flat light solver is a port of [rhrc-ts](https://github.com/donpark/rhrc-ts), after [Orion Reed's method](https://orionreed.github.io/radiance/reciprocal-hrc/). It runs on [vgpu](https://vgpu.sh). Their licences are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Eigenlicht itself is under the [MIT License](LICENSE).
