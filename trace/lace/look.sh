#!/bin/bash
cd /home/claude/eigen && ./tools/slot.sh node /tmp/lace/look.mjs "$@" 2>&1 | grep -v -i -E "^warning: max|vgpu: notice"
