#!/bin/bash
/home/claude/eigen/tools/slot.sh node /home/claude/skinlab/look.mjs "$@" 2>&1 | grep -v -i -E "^warning: max|vgpu: notice"
