#!/bin/bash
cd /home/claude/eigen && node /tmp/thread/chk.mjs $(ls src/wgsl/thread_*.wgsl | xargs -n1 basename | sed 's/.wgsl//' | grep -v lib) 2>/dev/null | grep ERROR && exit 1
./tools/slot.sh node bake/thread_lab.mjs "$@" 2>&1 | grep -v -i -E "^warning: max|vgpu: notice" | cut -c1-700 | tail -40
