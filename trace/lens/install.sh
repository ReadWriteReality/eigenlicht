#!/bin/bash
# install.sh: check the working copies in work/lens/wgsl + trace/lens/lens_dev.js, then move everything into place at once (other authors render through this module all the time)
cd "$(dirname "$0")/../.." || exit 1
for f in work/lens/wgsl/lens*.wgsl; do cp "$f" "src/wgsl/.$(basename "$f").new"; done
for f in work/lens/wgsl/lens*.wgsl; do mv "src/wgsl/.$(basename "$f").new" "src/wgsl/$(basename "$f")"; done
cp trace/lens/lens_dev.js src/modules/.lens.new && mv src/modules/.lens.new src/modules/lens.js && echo "installed $(date +%T)"
