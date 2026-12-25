#!/bin/bash
# scan.sh INST (NUM=1: only the photo check's numbers, nothing read): the piece's pages photographed with faults 0 to 20 (lab/photo/faults.py, on a desk, in color), put through the app's own scanner (lab/wtscan), read by INST, compared with the true score
# -> out/TAG.N.txt as faults.sh; N.0: the same without the sharpening (only where the page was sharpened); -1: the scan itself
S=/tmp/claude-0/s/336006528899/scratchpad; cd $S/ab; export O=$OLDPWD/out S I=$1 X=$(jq -r --arg t $TAG '.[]|select((.folder|gsub("/";"_"))==$t)|.xml_score' $S/ab/perfs.json) TAG
python3 scanjp2.py $TAG /tmp/raw.pdf || exit 1
readit() { local n=$1 R k; R=/tmp/r/$n; mkdir -p $R; node $(realpath $S/photo/live/clean.mjs) /tmp/ph$n.pdf $R/$TAG.pdf > $R/clean.txt 2>&1; cd $S/ab
  for k in 1 2; do ls $R/*.mxl > /dev/null 2>&1 || AUD_BIN=$S/$I/bin/Audiveris timeout 1500 ../audiveris.sh $R -constant org.audiveris.omr.sheet.ProcessingSwitches.indentations=false $R/$TAG.pdf > $R/log.txt 2>&1; done
  ls $R/*.mxl > /dev/null 2>&1 || { echo "$TAG $n NO MUSIC, exit above; the log's last lines:"; grep -aE "ERROR|Exception|Timeout|Killed|OutOfMemory|SIG|fatal" $R/log.txt | sort | uniq -c | sort -rn | head -8; tail -15 $R/log.txt; } | cut -c1-300
  (ls $R/*.mxl | wc -l; node omrcmp.mjs ../asap/$X $R/$TAG.mxl) >> $O/$TAG.$n.txt 2>&1; echo "$TAG $n $(tr '\n' ' ' < $O/$TAG.$n.txt | cut -c1-300)"; rm -f /tmp/ph$n.pdf; }
one() { local n=$1 D; cd $S/photo; if [ $n = -1 ]; then cp /tmp/raw.pdf /tmp/ph$n.pdf; echo '{"n": -1}' > $O/$TAG.$n.txt; node photonum.mjs /tmp/ph$n.pdf $S/wtscan/engine/photocheck.js >> $O/$TAG.$n.txt; [ -n "$NUM" ] || readit $n; return; fi
  D=/tmp/d$n/; mkdir -p $D; python3 faults.py /tmp/raw.pdf $D $n > $O/$TAG.$n.txt || return 1; cp $O/$TAG.$n.txt $O/$TAG.$n.0.txt; node scanit.mjs $D /tmp/ph$n.pdf >> $O/$TAG.$n.txt || return 1; [ -z "$NUM" ] || { rm -rf $D; return; }
  node scanit.mjs $D /tmp/ph$n.0.pdf 9 >> $O/$TAG.$n.0.txt; if cmp -s /tmp/ph$n.pdf /tmp/ph$n.0.pdf; then rm $O/$TAG.$n.0.txt /tmp/ph$n.0.pdf; else readit $n.0; fi; readit $n; rm -rf $D; }
export -f one readit; one -1; [ -n "$NUM" ] || ls /tmp/r/-1/*.mxl > /dev/null || { tail -5 /tmp/r/-1/log.txt; exit 1; } # (the scan itself can't be read: something is missing here, stop)
echo ${NS:-0 1 2 6 8 9 13 15 16 17 18 19 20 3 7 10 14 4 5 11 12} | tr ' ' '\n' | xargs -P 3 -I{} bash -c 'one {}'; ls $O/*.txt > /dev/null
