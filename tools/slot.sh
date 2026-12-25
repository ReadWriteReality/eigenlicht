#!/bin/bash
# slot.sh <command...>: two cores, many authors. First come, first served: one waits at the door for a free slot, the rest queue behind him.
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json
exec 7>/tmp/eigen_door 8>/tmp/eigen_slot_a 9>/tmp/eigen_slot_b
flock 7
while true; do if flock -n 8; then exec 9>&-; break; elif flock -n 9; then exec 8>&-; break; fi; sleep 0.15; done
flock -u 7; exec 7>&-
LP_NUM_THREADS=${LP_NUM_THREADS:-2} exec "$@"
