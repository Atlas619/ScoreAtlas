# diagsum.py DIR: a diag run (gh/top/jobs/diag.sh, one folder a piece): right/wrong per piece from the reading and from a perfect score, with and without flips, and how the reading's cost splits by time since the restart
import json,os,sys
D=sys.argv[1]; R={}
for c in ('sf','tf','sn','tn'):
    for t in sorted(os.listdir(D)):
        r=[0]*8
        for q in 'bpm':
            p=f'{D}/{t}/{c}-{q}.mom'
            if not os.path.exists(p): continue
            for l in open(p):
                if not l.strip(): continue
                j=json.loads(l); b=0 if j['since']<2 else 1 if j['since']<8 else 2; r[0]+=1; r[1]+=j['ok']; r[2]+=(not j['ok'] and not j['none']); r[5+b]+=not j['ok']
        if r[0]: R[c,t]=[100*x/r[0] for x in r[1:3]]+[100*x/r[0] for x in r[5:8]]
T=sorted({t for _,t in R}); m=lambda c,i: sum(R[c,t][i] for t in T)/len(T)
for t in T: print(t.split('_',1)[1][:40].ljust(41),'  '.join(f"{'flips' if c[1]=='f' else 'none '} {R['s'+c[1],t][0]:.0f}/{R['s'+c[1],t][1]:.0f} -> {R[c,t][0]:.0f}/{R[c,t][1]:.0f}" for c in('tf','tn')))
for f in 'fn': print(len(T),'pieces',{'f':'flips','n':'none'}[f],'reading %.2f/%.2f perfect %.2f/%.2f'%(m('s'+f,0),m('s'+f,1),m('t'+f,0),m('t'+f,1)),' missing 0-2, 2-8, 8+ s: reading %.2f %.2f %.2f perfect %.2f %.2f %.2f'%tuple(m(w+f,i) for w in 'st' for i in (2,3,4)))
