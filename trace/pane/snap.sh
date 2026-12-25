#!/bin/bash
# freeze the others' work at this moment, data and all; my own files stay live (symlinks)
S=/tmp/pane/snap; R=/home/claude/eigen; rm -rf $S; mkdir -p $S/shots $S/bake $S/work; cp -r $R/src $R/tools $R/data $S/; ln -s $R/node_modules $S/node_modules; cp $R/package.json $S/
cp /tmp/pane/lamp0.f32 $S/work/lamp_0.00.f32
for f in modules/pane.js wgsl/pane.wgsl wgsl/pane_lib.wgsl wgsl/pane_glow.wgsl wgsl/pane_air.wgsl; do ln -sf $R/src/$f $S/src/$f; done; du -sh $S | cut -f1
