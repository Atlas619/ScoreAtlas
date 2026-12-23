#!/bin/bash
# eng.sh READING LOGS NAME[:VAR=VALUE,...] ...: the piece followed with each engine lab/NAME/engine (clefs and learned bars on), three tempo seeds, with (f) and without (n) page flips -> out/{f,n}{1,2,...}-SEED.{tmp,raw}
O=$PWD/out; cd lab/ab; L0=/tmp/claude-0/s/336006528899/scratchpad; R=$1; export OWNDIR=../nadd2/$2 LBMOD=../nadd2/lb3/engine/learnbars.js CLEFPUB=1 NOTEMPO=1 TTRY=1 TAGREE=1; shift 2; V=("$@"); export R
e() { local n=${1%%:*}; echo "ENGINE=$L0/$n/engine FMENG=$L0/$n/engine/score.js $([[ $1 = *:* ]] && echo ${1#*:} | tr ',' ' ')"; }
g() { L=$1; shift; env RAWLOG=$O/$L.raw "$@" node follow.one.mjs omr/$R --tags $TAG --mode practice --selftempo --notes notes/midin --lat 0.6 > $O/$L.tmp 2> $O/$L.err || { cat $O/$L.err; return 1; }; }
g f0-b BARPUB=0 $(e ${V[0]}) || exit 1
python3 - $O <<'P'
import json,sys
L=open(sys.argv[1]+'/f0-b.tmp').read().splitlines(); j=[json.loads(l) for l in L if l.startswith('{"tag')][0]; run=L[0]+'\n' # (the first line says which reading the tempo was learned with)
for q,d in (('b',0),('p',.01),('m',-.01),('u',.02),('v',-.02),('x',.04),('y',-.04)): open(f'/tmp/rt-{q}.jsonl','w').write(run+(json.dumps({'tag':j['tag'],'selftempo':{'ratio':round(j['selftempo']['ratio']+d,3)}}) if j.get('selftempo') else '')+'\n')
P
export -f g; export O; for q in ${SEEDS:-b p m}; do for i in "${!V[@]}"; do for f in f n; do echo "$f$((i+1))-$q BARPUB=1 RATIOFROM=/tmp/rt-$q.jsonl$([ $f = n ] && echo ' NOFLIP=1') $(e ${V[$i]})"; done; done; done | sed 's, *$,,' | xargs -P 4 -L 1 bash -c 'g "$0" "$@"'
