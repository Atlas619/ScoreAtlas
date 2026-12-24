# voterule.py: vote rules tried on the followers' own tracks (TRACK=1), in seconds.  pub DIR...: public (folders of a GitHub run: PIECE/f1-b.raw.trk); own NAME OUT: writes onef/r/OUT for judge7.sh, again.py screen and flash7.py
# a rule: R = dict(n=followers used, k=votes a far page needs, t=[seconds a far page must hold with 1, 2, 3, 4, 5 votes], near=the same for a place on this page or the next)
import json,sys,os,glob
S='/tmp/claude-0/s/336006528899/scratchpad/'
def run(rows,R):
    """rows: (t, [(bar, state, page)...], flipped page or 0) every 0.1 s -> [(bar or -1, page, state)]"""
    lead=0; P=last=None; out=[]; pend=None; T=R['t']; NT=R.get('near',[0]*5); use=R.get('use')
    for t,F,fl in rows:
        if use: F=[F[i] for i in use]
        if P is None: P=F[0][2]
        if last and F[0][2]!=P and all(f[2]==F[0][2] for f in F) and sum(f[2]!=g[2] for f,g in zip(F,last))>=len(F)-1 and len(F)>1: P=F[0][2]; pend=None # all at once: the pianist turned the page
        last=F
        b=[f[0] if f[1]==2 else -1 for f in F]
        v=[0 if x<0 else sum(y>=0 and abs(y-x)<=1 for y in b) for x in b]; m=max(v)
        far=lambda i: abs(F[i][2]-P)>1
        # the place with the most votes, the one in charge first
        want=lead if (m<2 or v[lead]==m) else v.index(m)
        if m==1 and v[lead]==0 and R.get('lone'):  # nobody agrees with anybody and the one in charge isn't sure: one that is sure (lone='far': only when it is far away)
            i=v.index(1)
            if R['lone']=='any' or far(i): want=i
        if want!=lead or far(want):
            key=(b[want] if b[want]>=0 else F[want][0])
            if pend is None or abs(pend[1]-key)>4+ (t-pend[0])*3: pend=(t,key)
            need=(T if far(want) else NT)[max(v[want],1)-1]
            if t-pend[0]>=need-1e-6: lead=want; P=F[lead][2]; pend=None
            elif far(lead):  # meanwhile: one that is still on the page showing or the next
                c=[i for i in range(len(F)) if not far(i)]
                if c: lead=max(c,key=lambda i:(v[i],-i))
        else: pend=None
        if not far(lead): P=F[lead][2]
        out.append((F[lead][0] if not far(lead) else -1, P, F[lead][1] if not far(lead) else 0))
    return out
def old(rows,R):
    """today's vote (engine/voters.js): at once"""
    lead=0; P=None; out=[]
    for t,F,fl in rows:
        if P is None: P=F[0][2]
        b=[f[0] if f[1]==2 else -1 for f in F]; v=[0 if x<0 else sum(y>=0 and abs(y-x)<=1 for y in b) for x in b]; m=max(v)
        if not(m<2 or v[lead]==m): lead=v.index(m)
        P=F[lead][2]; out.append((F[lead][0],P,F[lead][1]))
    return out
def one(rows,R): return [(F[0][0],F[0][2],F[0][1]) for t,F,fl in rows]
def flashes(t,p):
    runs=[]
    for a,b in zip(t,p):
        if not runs or runs[-1][1]!=b: runs.append([a,b])
    return sum(abs(B[1]-A[1])>1 and C[0]-B[0]<8 and abs(C[1]-A[1])<=1 for A,B,C in zip(runs,runs[1:],runs[2:]))
RULES={'one':(one,{}),'vote at once':(old,{})}
def add(name,**R): RULES[name]=(run,R)
add('built',t=[5,3,1,.5,0])
for l in ('far','any'):
    for a in (3,5,8): add(f'lone {l} {a}',t=[a,3,1,.5,0],lone=l)
add('lone any 5 near 1',t=[5,3,1,.5,0],lone='any',near=[1,0,0,0,0])
def rows_pub(f):
    r=[json.loads(l) for l in open(f) if l.strip()]; out=[]
    for seg,now,since,truth,tp,tq,vp,tk in r: out.append((now,[tuple(tk[i:i+3]) for i in range(0,len(tk),3)],0))
    return r,out
def flips_pub(r,fl):  # with flips the pianist turns to the page of each new stretch: all followers' pages follow by themselves
    return r
if __name__=='__main__':
    if sys.argv[1]=='pub':
        Fs=sorted(sum((glob.glob(d+'/*/*.trk') for d in sys.argv[2:]),[])); res={}
        for f in Fs:
            piece,lab=f.split('/')[-2],os.path.basename(f)[0]; r,rows=rows_pub(f)
            for n,(fn,R) in RULES.items():
                o=fn(rows,R); N=ok=wr=pg=0
                for x,(bar,p,st) in zip(r,o):
                    if x[0]<0 or x[3]<0: continue
                    N+=1; g=bar if st==2 else -1; ok+=g>=0 and abs(g-x[3])<=1; wr+=g>=0 and abs(g-x[3])>1; pg+=p in (x[4],x[5])
                if N: res.setdefault((lab,n),{}).setdefault(piece,[]).append((100*ok/N,100*wr/N,100*pg/N,600*flashes([y[0] for y in rows],[y[1] for y in o])/(rows[-1][0]-rows[0][0])))
        for lab in 'fn':
            base=None
            for n in RULES:
                if (lab,n) not in res: continue
                P=res[lab,n]; m=[sum(sum(a[i] for a in v)/len(v) for v in P.values())/len(P) for i in range(4)]; base=base or m
                print(lab,f'{n:20s} {len(P)} pieces  right {m[0]:.2f} wrong {m[1]:.2f} page {m[2]:.2f} flashes {m[3]:.1f}   {m[0]-base[0]:+.2f} {m[1]-base[1]:+.2f} {m[2]-base[2]:+.2f}')
    else:
        name,out,rule=sys.argv[2:5]; fn,R=RULES[rule]; mp=json.load(open(f'{S}own2/{name}/map.json'))['map']; os.makedirs(f'{S}onef/r/{out}',exist_ok=True)
        for s in ('ts9','ts8','ts6','T2','ts5','ts11'):
            f=f'{S}onef/r/{name}/{s}.raw.json'
            if not os.path.exists(f): continue
            j=json.load(open(f)); rows=[(t,[tuple(k[i:i+3]) for i in range(0,len(k),3)],0) for t,k in zip(j['t'],j['tk'])]; o=fn(rows,R)
            j.update(bar=[mp[b] if 0<=b<len(mp) else b for b,_,_ in o],page=[p for _,p,_ in o],st=[x for _,_,x in o]); del j['tk']
            for q in ('.json','.raw.json'): json.dump(j,open(f'{S}onef/r/{out}/{s}{q}','w'))
