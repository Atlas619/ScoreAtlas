#!/bin/bash
# hunt.sh INST SERVER BOOK FROM TO [Audiveris settings]: pages of an old public book cleaned and read, only to find pages the reader loses -> out/BOOK-FROM.log, .mxl
set -e; S=/tmp/claude-0/s/336006528899/scratchpad; O=$PWD/out; V=$(readlink -f $2); I=$1; B=$3; F=$4; T=$5; shift 5; cd $S; f=scans/books/$B/$B.pdf; mkdir -p ${f%/*}; N=$(jq -r --arg b $B '[.[]|select(.book==$b)][0].file|@uri' ab/scans.json)
curl -fsSL --retry 4 --retry-delay 10 --max-time 300 -o $f https://archive.org/download/$B/$N
python3 - $f /tmp/h.raw.pdf $F $T <<'P'
import sys
from pypdf import PdfReader,PdfWriter
r=PdfReader(sys.argv[1]); w=PdfWriter()
for i in range(int(sys.argv[3])-1,min(int(sys.argv[4]),len(r.pages))): w.add_page(r.pages[i])
w.write(sys.argv[2])
P
node $V/clean.mjs /tmp/h.raw.pdf /tmp/$B-$F.pdf > $O/clean.json; AUD_BIN=$S/$I/bin/Audiveris ./audiveris.sh $O "$@" /tmp/$B-$F.pdf > $O/$B-$F.log 2>&1 || echo "ended with $?" >> $O/$B-$F.log; rm -f $O/*.omr $O/$B-$F-*T*.log; grep -c "Error in performing\|Timeout" $O/$B-$F.log || true
