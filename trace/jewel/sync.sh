#!/bin/bash
# copy the project as it stands into the sandbox, keeping jewel files as links to the real ones
cd /home/claude/jw/box && rm -rf src.new && cp -r /home/claude/eigen/src src.new && for f in src.new/modules/jewel.js $(ls src.new/wgsl | grep '^jewel' | sed 's#^#src.new/wgsl/#'); do rm -f $f; ln -s /home/claude/eigen/src/${f#src.new/} $f; done && rm -rf src.old && mv src src.old && mv src.new src && for f in node.mjs iso.mjs slot.sh sheet.py views.mjs; do cp /home/claude/eigen/tools/$f tools/$f; done; echo synced
