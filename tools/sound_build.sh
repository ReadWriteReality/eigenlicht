#!/bin/bash
# sound_build.sh [--room]: the whole score again, from what the film and the engine do now. About four minutes on two cores.
#   run it when film.js, clock.js or the lamp's path in thread.js have changed. --room also measures the picture's matrix again (180 looks, two more minutes): when skin or lace have changed much
set -euo pipefail; cd "$(dirname "$0")/.."; S=./tools/slot.sh
if [ "${1:-}" = "--room" ]; then $S node tools/sound_room.mjs; python3 tools/sound_pack.py; fi
$S node tools/sound_film.mjs
$S python3 tools/sound_render.py            # work/score.wav (all of it, for a video), data/score.mp3 (without the first tone, which the page plays itself)
python3 tools/sound_pack.py                 # data/score.js
python3 tools/sound_look.py                 # work/sound/look/score.png and the table of beats
