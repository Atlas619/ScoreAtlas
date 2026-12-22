#!/bin/bash
# spans.sh READINGS: what the app itself would log for the piece's learning recordings -> out/TAG.K.json
O=$PWD/out; cd lab; mkdir -p /tmp/omr; cp $1/$TAG.mxl /tmp/omr/; for p in 0 1 2 3; do OMR=/tmp/omr OWNDIR=$O node nadd2/pubspans.mjs $p 4 & done; wait
