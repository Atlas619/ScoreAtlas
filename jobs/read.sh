#!/bin/bash
# read.sh INST SERVER [Audiveris settings]: the piece's page made to look scanned, cleaned as SERVER/clean.mjs does, read by INST (4 cores: one reading) -> out/TAG.mxl, .log, beameval.json (its beams against the true ones)
set -e; S=/tmp/claude-0/s/336006528899/scratchpad; cd $S/ab; O=$OLDPWD/out; I=$1; V=$(readlink -f $2); shift 2; s=$(date +%s)
python3 degrade2.py mu6/$TAG.pdf /tmp/$TAG.raw.pdf L$TAG 1 > /dev/null; node $V/clean.mjs /tmp/$TAG.raw.pdf /tmp/$TAG.pdf > /dev/null; sha1sum /tmp/$TAG.raw.pdf /tmp/$TAG.pdf > $O/$TAG.pages
n=0; while [ $n -lt 2 ] && ! ls $O/$TAG*.mxl > /dev/null 2>&1; do n=$((n+1)); AUD_BIN=$S/$I/bin/Audiveris ../audiveris.sh $O -save "$@" /tmp/$TAG.pdf > $O/$TAG.log 2>&1 || { cp $O/$TAG.log $O/$TAG.crash$n.txt; rm -f $O/$TAG.omr; }; done
jq -n --arg reader "$I" --arg what "$(cat $S/$I/what)" --arg look "$(sha1sum degrade2.py | cut -c1-10)" --arg jar "$(cat $S/$I/app/lib/audiveris*.jar $S/$I/app/lib/app*.jar 2>/dev/null | sha1sum | cut -c1-10)" --arg clean "$(sha1sum $V/clean.mjs | cut -c1-10)" --arg args "$*" --argjson tries $n --argjson pages "$(pdfinfo /tmp/$TAG.pdf | awk '/^Pages/{print $2}')" --arg page "$(sha1sum mu6/$TAG.pdf | cut -c1-10)" '$ARGS.named' > $O/$TAG.made.json
python3 $S/otta/beameval.py $O v > $O/$TAG.beams; rm -f $O/$TAG.omr $O/$TAG-*T*.log; echo "$TAG $(( $(date +%s)-s ))s" | tee $O/$TAG.took; [ -f $O/$TAG.mxl ]
