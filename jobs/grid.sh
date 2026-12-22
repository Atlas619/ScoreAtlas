#!/bin/bash
# grid.sh: the piece followed without (0) and with (1) learned bars, tempo seeds b, p, m, with (f) and without (n) page flips -> out/{f,n}{0,1}-SEED.tmp
O=$PWD/out; cd lab/ab; export OWNDIR=../nadd2/pubown5 LBMOD=../nadd2/lb3/engine/learnbars.js CLEFPUB=1 NOTEMPO=1 TTRY=1 TAGREE=1
g() { L=$1; shift; env "$@" node follow.one.mjs omr/mu5r13 --tags $TAG --mode practice --selftempo --notes notes/midin --lat 0.6 > $O/$L.tmp 2> $O/$L.err || { cat $O/$L.err; return 1; }; }
g f0-b BARPUB=0 || exit 1
python3 - $O <<'P'
import json,sys
j=[json.loads(l) for l in open(sys.argv[1]+'/f0-b.tmp') if l.startswith('{"tag')][0]
for q,d in (('b',0),('p',.01),('m',-.01)): open(f'/tmp/rt-{q}.jsonl','w').write(json.dumps({'tag':j['tag'],'selftempo':{'ratio':round(j['selftempo']['ratio']+d,3)}})+'\n' if j.get('selftempo') else '')
P
export -f g; export O; for q in b p m; do for b in 0 1; do for f in f n; do echo "$f$b-$q BARPUB=$b RATIOFROM=/tmp/rt-$q.jsonl$([ $f = n ] && echo ' NOFLIP=1')"; done; done; done | xargs -P 4 -L 1 bash -c 'g "$0" "$@"'
