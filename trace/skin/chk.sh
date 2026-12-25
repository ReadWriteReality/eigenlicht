#!/bin/bash
# chk.sh name...: vgpu check, only the verdict
cd /home/claude/eigen; for f in "$@"; do if o=$(npx vgpu check src/wgsl/$f.wgsl 2>&1); then echo "ok  $f"; else echo "BAD $f"; echo "$o" | grep -v '"wgsl":' | head -40; fi; done
