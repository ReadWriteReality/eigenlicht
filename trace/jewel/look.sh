#!/bin/bash
cd /home/claude/jw/box && ./tools/slot.sh node tools/look.mjs "$@" 2>&1 | grep -v -i -E "^warning: max|vgpu: notice"
