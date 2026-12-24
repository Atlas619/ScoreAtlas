#!/bin/bash
# given.sh SET ENGINE[:VAR=VALUE,...]: piece.sh without the reading: a reading made before (packed as lab/ab/omr/SET), its learning logs made here, checked, followed (eng.sh)
set -e; R=$1; shift; mkdir -p lab/nadd2/pubown5
if [ -f lab/nadd2/pub/$TAG.json ]; then mkdir -p rd; cp lab/ab/omr/$R/$TAG.mxl rd/; bash jobs/spans.sh rd; cp out/$TAG.?.json lab/nadd2/pubown5/; sha1sum < lab/ab/omr/$R/$TAG.mxl | cut -c1-10 > lab/nadd2/pubown5/$TAG.from; fi
(cd lab; TAGS=$TAG node ab/check.mjs $([ "$PAGESET" = scan ] && echo --pages scans) --readings $R --logs nadd2/pubown5) | tee out/check.txt; [ ${PIPESTATUS[0]} = 0 ]
bash jobs/eng.sh $R pubown5 "$@"
