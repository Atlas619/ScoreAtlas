#!/bin/bash
# applescan.sh: 114 real iPhone photos of printed music (Greg Clarke, "Sheet Music Scanner test set", CC BY 4.0, fetched from Hugging Face, not kept here) through Apple's own document scanning -> out/NAME.jpg, NAME.plain.jpg, apple.jsonl
O=$PWD/out; mkdir -p $O $HOME/ph; B=https://huggingface.co/datasets/gregology/sheet-music-scanner-eval/resolve/main/photos; sw_vers | tee $O/summary.txt
swiftc -O jobs/mac/applescan/main.swift -o $HOME/applescan 2>&1 | grep -E "error|warning" | head | tee -a $O/summary.txt; [ -x $HOME/applescan ] || exit 1
curl -sfL --retry 5 $B/metadata.jsonl | python3 -c "import json,sys;[print(json.loads(l)['file_name']) for l in sys.stdin]" > names; wc -l names | tee -a $O/summary.txt
xargs -P 6 -I{} curl -sfL --retry 5 $B/{} -o $HOME/ph/{} < names
while read f; do n=${f%.jpg}; echo "$n $($HOME/applescan $HOME/ph/$f $O/$n.plain.jpg $O/$n.jpg 2>> $O/err.txt)"; done < names > $O/apple.txt; grep -c '"found":true' $O/apple.txt | tee -a $O/summary.txt; head -3 $O/apple.txt; head -5 $O/err.txt; true
