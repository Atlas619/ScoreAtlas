#!/bin/bash
# scan2.sh INST (NS="5 12"): as scan.sh, the slant as a real camera sees it, today's scanner on main (lab/wtscan0) and the new one (lab/wtscan) on the same photos
# scan.sh INST (NUM=1: only the photo check's numbers, nothing read): the piece's pages photographed with faults 0 to 20 (lab/photo/faults.py, on a desk, in color), put through the app's own scanner (lab/wtscan), read by INST, compared with the true score
# -> out/TAG.N.txt as faults.sh; N.0: the same without the sharpening (only where the page was sharpened); -1: the scan itself
S=/tmp/claude-0/s/336006528899/scratchpad; cd $S/ab; export O=$OLDPWD/out S I=$1 X=$(jq -r --arg t $TAG '.[]|select((.folder|gsub("/";"_"))==$t)|.xml_score' $S/ab/perfs.json) TAG
python3 scanjp2.py $TAG /tmp/raw.pdf || exit 1
readit() { local n=$1 R k; R=/tmp/r/$n; mkdir -p $R; node $(realpath $S/photo/live/clean.mjs) /tmp/ph$n.pdf $R/$TAG.pdf > $R/clean.txt 2>&1; cd $S/ab
  for k in 1 2; do ls $R/*.mxl > /dev/null 2>&1 || AUD_BIN=$S/$I/bin/Audiveris timeout 1500 ../audiveris.sh $R -constant org.audiveris.omr.sheet.ProcessingSwitches.indentations=false $R/$TAG.pdf > $R/log.txt 2>&1; done
  (ls $R/*.mxl | wc -l; node omrcmp.mjs ../asap/$X $R/$TAG.mxl) >> $O/$TAG.$n.txt 2>&1; echo "$TAG $n $(tr '\n' ' ' < $O/$TAG.$n.txt | cut -c1-300)"; rm -f /tmp/ph$n.pdf; }
one() { local n=$1 v D=/tmp/d$1/; cd $S/photo; mkdir -p $D; CAMERA=1 python3 faults.py /tmp/raw.pdf $D $n > /tmp/f$n || return 1
  for v in wtscan0 wtscan; do cp /tmp/f$n $O/$TAG.$n.$v.txt; cd $S/photo; rm -f $D/*.ppm; SCANNER=$v node scanit.mjs $D /tmp/ph$n.$v.pdf >> $O/$TAG.$n.$v.txt || return 1; readit $n.$v; done; rm -rf $D; }
export -f one readit; echo ${NS:-5 12 16 17 20} | tr ' ' '\n' | xargs -P 3 -I{} bash -c 'one {}'; ls $O/*.txt > /dev/null
