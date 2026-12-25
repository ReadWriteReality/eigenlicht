#!/bin/bash
# morph.sh out [more look options]: a strip through the unfolding, one process
out=$1; shift
/home/claude/skinlab/look.sh --views k1 --out $out --size 432x540 --set '{"key":[-30,30,0.35,1]}' --strip '[{"morph":0.35},{"morph":0.6},{"morph":0.85},{"morph":0.45,"skinOn":0.15},{"morph":0.55,"skinOn":0.4},{"morph":0.7,"skinOn":0.6},{"morph":0.85,"skinOn":0.8},{"morph":0.96,"skinOn":0.95}]' "$@"
