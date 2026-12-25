#!/bin/bash
# look.sh [snap] args: render through the queue, from the frozen tree if the first word is 'snap'
D=/home/claude/eigen; if [ "$1" = snap ]; then D=/tmp/pane/snap; shift; cp /home/claude/eigen/bake/pane_look.mjs $D/bake/look_copy.mjs; F=bake/look_copy.mjs; else F=bake/pane_look.mjs; fi
cd $D && /home/claude/eigen/tools/slot.sh node $F "$@" 2>&1 | grep -v -i -E "^warning: max|vgpu: notice"
