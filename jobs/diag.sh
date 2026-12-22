#!/bin/bash
# diag.sh READING LOGS: what is still missing: the piece followed by claude/next with every judged moment kept (MOMLOG), from its reading (s: clefs and learned bars on) and from the true score on the same pages
# at its own tempo (t), with (f) and without (n) page flips, three tempo seeds -> out/{s,t}{f,n}-SEED.{tmp,mom,raw}
O=$PWD/out; cd lab/ab; export OWNDIR=../nadd2/$2 LBMOD=../nadd2/lb3/engine/learnbars.js NOTEMPO=1 TTRY=1 TAGREE=1 ENGINE=/tmp/claude-0/s/336006528899/scratchpad/wtnext/engine FMENG=/tmp/claude-0/s/336006528899/scratchpad/wtnext/engine/score.js
g() { L=$1; SC=$2; shift 2; env RAWLOG=$O/$L.raw "$@" node follow.one.mjs $SC --tags $TAG --mode practice --selftempo --notes notes/midin --lat 0.6 > $O/$L.tmp 2> $O/$L.err || { cat $O/$L.err; return 1; }; }
g s0 omr/$1 CLEFPUB=1 BARPUB=0 & g t0 truth:omr/$1 X=1 & wait
for w in s t; do python3 - $O $w <<'P'
import json,sys
O,w=sys.argv[1:]; L=open(f'{O}/{w}0.tmp').read().splitlines(); j=[json.loads(l) for l in L if l.startswith('{"tag')][0]; run=L[0]+'\n'
for q,d in (('b',0),('p',.01),('m',-.01)): open(f'/tmp/rt-{w}{q}.jsonl','w').write(run+(json.dumps({'tag':j['tag'],'selftempo':{'ratio':round(j['selftempo']['ratio']+d,3)}}) if j.get('selftempo') else '')+'\n')
P
done; [ -s /tmp/rt-tm.jsonl ] || exit 1
export -f g; export O; for q in b p m; do for f in f n; do NF=$([ $f = n ] && echo ' NOFLIP=1')
echo "s$f-$q omr/$1 CLEFPUB=1 BARPUB=1 RATIOFROM=/tmp/rt-s$q.jsonl MOMLOG=$O/s$f-$q.mom$NF"; echo "t$f-$q truth:omr/$1 RATIOFROM=/tmp/rt-t$q.jsonl MOMLOG=$O/t$f-$q.mom$NF"; done; done | xargs -P 4 -L 1 bash -c 'g "$0" "$@"'
