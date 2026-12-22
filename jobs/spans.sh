#!/bin/bash
# spans.sh READINGS: what the app itself would log for the piece's learning recordings -> out/TAG.K.json
set -e; O=$PWD/out; mkdir -p /tmp/omr; cp $1/$TAG.mxl /tmp/omr/; cd lab; for p in 0 1 2 3; do OMR=/tmp/omr OWNDIR=$O node nadd2/pubspans.mjs $p 4 & done; wait; ls $O/$TAG.*.json
