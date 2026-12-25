#!/bin/bash
# iso.sh [iso.mjs options]: render framings through the slot queue, print only what matters
cd "$(dirname "$0")/.." && ./tools/slot.sh node tools/iso.mjs "$@" 2>&1 | grep -v -i -E "^warning: max|vgpu: notice"
