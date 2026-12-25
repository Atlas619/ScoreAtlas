#!/bin/bash
# faults.sh INST CLEAN FROM TO: the piece's pages photographed with faults FROM to TO (lab/photo/faults.py), cleaned by lab/photo/CLEAN/clean.mjs, read by INST, compared with the true score -> out/TAG.N.txt (JSON of the fault, the check's numbers per page, then omrcmp's lines); FROM -1: also the scan itself
S=/tmp/claude-0/s/336006528899/scratchpad; cd $S/ab; export O=$OLDPWD/out S I=$1 C=$2 X=$(jq -r --arg t $TAG '.[]|select((.folder|gsub("/";"_"))==$t)|.xml_score' $S/ab/perfs.json) TAG
python3 scanjp2.py $TAG /tmp/raw.pdf || exit 1
one() { n=$1; R=/tmp/r/$n; mkdir -p $R; cd $S/photo; if [ $n = -1 ]; then cp /tmp/raw.pdf /tmp/ph$n.pdf; echo '{"n": -1}' > $O/$TAG.$n.txt; else python3 faults.py /tmp/raw.pdf /tmp/ph$n.pdf $n > $O/$TAG.$n.txt || return 1; fi; node photonum.mjs /tmp/ph$n.pdf >> $O/$TAG.$n.txt; node $(realpath $C/clean.mjs) /tmp/ph$n.pdf $R/$TAG.pdf > $R/clean.txt 2>&1; cd $S/ab
  for k in 1 2; do ls $R/*.mxl > /dev/null 2>&1 || AUD_BIN=$S/$I/bin/Audiveris timeout 1500 ../audiveris.sh $R -constant org.audiveris.omr.sheet.ProcessingSwitches.indentations=false $R/$TAG.pdf > $R/log.txt 2>&1; done
  (ls $R/*.mxl | wc -l; node omrcmp.mjs ../asap/$X $R/$TAG.mxl) >> $O/$TAG.$n.txt 2>&1; echo "$TAG $n $(tr '\n' ' ' < $O/$TAG.$n.txt | cut -c1-300)"; rm -f /tmp/ph$n.pdf; }
export -f one; one $3; ls /tmp/r/$3/*.mxl > /dev/null || { tail -5 /tmp/r/$3/log.txt; exit 1; } # (the first one can't be read: something is missing here, stop)
seq $(($3 + 1)) $4 | xargs -P 3 -I{} bash -c 'one {}'; ls $O/*.txt > /dev/null
