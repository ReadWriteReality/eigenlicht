cd /home/claude/eigen
BEVEL=diffuse ./tools/slot.sh python3 bake/pane_check.py /tmp/pane t_mix -62 7 900 9 0.407 0.763 200 60 75
ROUGH=0.35 ./tools/slot.sh python3 bake/pane_check.py /tmp/pane t_satin -62 7 900 9 0.407 0.763 200 60 75
BEVEL=diffuse ./tools/slot.sh python3 bake/pane_check.py /tmp/pane r_mix -62 7 900 9 0.726 0.1 200 60 75
