#!/bin/bash
# piece.sh INST SERVER SET [Audiveris settings]: one piece from the page to the numbers: read (jobs/read.sh), the app's logs of its learning recordings (spans.sh), the check of
# this material (check.mjs: anything wrong and the piece isn't followed), then followed (grid.sh; ENGL="NAME ...": eng.sh with these engines)
set -e; I=$1; V=$2; R=$3; shift 3
bash jobs/read.sh $I $V "$@"; mkdir -p lab/ab/omr/$R lab/nadd2/pubown5; cp out/$TAG.mxl out/$TAG.made.json out/$TAG.log lab/ab/omr/$R/
if [ -f lab/nadd2/pub/$TAG.json ]; then bash jobs/spans.sh out; cp out/$TAG.?.json lab/nadd2/pubown5/; sha1sum < out/$TAG.mxl | cut -c1-10 > lab/nadd2/pubown5/$TAG.from; fi
(cd lab; TAGS=$TAG node ab/check.mjs --readings $R --logs nadd2/pubown5) | tee out/check.txt; [ ${PIPESTATUS[0]} = 0 ]
if [ -n "$ENGL" ]; then bash jobs/eng.sh $R pubown5 $ENGL; else READING=$R bash jobs/grid.sh; fi
