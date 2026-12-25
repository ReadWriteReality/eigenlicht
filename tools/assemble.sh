#!/bin/bash
# assemble.sh: the slices, the score, one film. Twice: for the page (under 31 MB) and for keeping
set -euo pipefail; cd "$(dirname "$0")/.."; ls film/part_*.mp4 | sort | sed "s#^film/#file '#; s#\$#'#" > film/list.txt; cat film/list.txt | wc -l
ffmpeg -y -loglevel error -f concat -safe 0 -i film/list.txt -i work/score.wav -map 0:v -map 1:a -c:v libx264 -preset slow -crf "${CRF:-17}" -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -tune grain -c:a aac -b:a 256k -movflags +faststart -t 130 film/eigenlicht.mp4
ls -la film/eigenlicht.mp4; ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of csv=p=0 film/eigenlicht.mp4
