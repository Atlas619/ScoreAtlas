#!/bin/bash
# read.sh INST SERVER [java settings]: the piece's page made to look scanned, cleaned as SERVER/clean.mjs does, read by INST (4 cores: one reading) -> out/TAG.mxl, .log
S=/tmp/claude-0/s/336006528899/scratchpad; cd $S/ab; O=$OLDPWD/out; I=$1; V=$2; shift 2; s=$(date +%s)
python3 degrade2.py mu5/$TAG.pdf /tmp/$TAG.raw.pdf L$TAG 1 > /dev/null; node $V/clean.mjs /tmp/$TAG.raw.pdf /tmp/$TAG.pdf > /dev/null; sha1sum /tmp/$TAG.raw.pdf /tmp/$TAG.pdf > $O/$TAG.pages
AUD_BIN=$S/$I/bin/Audiveris ./audiveris.sh $O /tmp/$TAG.pdf "$@" > $O/$TAG.log 2>&1; rm -f $O/$TAG.omr $O/$TAG-*.log; echo "$TAG $(( $(date +%s)-s ))s" | tee $O/$TAG.took; [ -f $O/$TAG.mxl ]
