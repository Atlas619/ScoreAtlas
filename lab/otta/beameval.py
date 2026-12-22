# beameval.py DIR [v]: beams found in DIR/TAG-pN.omr (one page) or DIR/TAG.omr (the whole piece) against the true beams of ab/mu5/TAG.pdf page N: found, missed, invented (hooks counted apart)
import sys,re,glob,zipfile,json,numpy as np; import xml.etree.ElementTree as ET
sys.path.insert(0,'/tmp/claude-0/s/336006528899/scratchpad/otta'); from truebeams import true_beams
S='/tmp/claude-0/s/336006528899/scratchpad/'; D=sys.argv[1]; VERB=len(sys.argv)>2
def pages(f): # (name, piece, page, sheet in the file)
    n=f.split('/')[-1][:-4]; m=re.fullmatch(r'(.*)-p(\d+)',n)
    return [(n,m[1],int(m[2]),1)] if m else [(f'{n}-p{k}',n,k,k) for k in sorted(int(re.search(r'sheet#(\d+)\.xml$',x)[1]) for x in zipfile.ZipFile(f).namelist() if re.search(r'sheet#\d+\.xml$',x))]
def read(f,k):
    z=zipfile.ZipFile(f); r=ET.fromstring(z.read([x for x in z.namelist() if re.search(rf'sheet#{k}\.xml$',x)][0])); o=[]
    for I in r.iter('inters'):
        for e in I:
            if e.tag not in('beam','beam-hook','small-beam'): continue
            m=e.find('median'); p=[(float(q.get('x')),float(q.get('y'))) for q in (m.find('p1'),m.find('p2'))]; o.append((p[0][0],p[0][1],p[1][0],p[1][1],e.tag))
    return o
T=dict(true=0,found=0,inv=0,th=0,fh=0); rows=[]; miss={}
for f,(n,t,p,sh) in ((f,u) for f in sorted(glob.glob(D+'/*.omr')) for u in pages(f)):
    tb=[b for b in true_beams(f'{S}ab/mu5/{t}.pdf',p) if b[4]>=7]; rb=read(f,sh)
    if not tb: continue
    A=np.array([b[:4] for b in tb]); R=np.array([b[:4] for b in rb]) if rb else np.zeros((0,4)); M=np.array([[1,0,0],[0,1,0]],float); tol=70
    if len(R):
        for it in range(6):
            q=np.stack([A[:,0]*M[0,0]+A[:,1]*M[0,1]+M[0,2],A[:,0]*M[1,0]+A[:,1]*M[1,1]+M[1,2],A[:,2]*M[0,0]+A[:,3]*M[0,1]+M[0,2],A[:,2]*M[1,0]+A[:,3]*M[1,1]+M[1,2]],1)
            d=np.abs(q[:,None]-R[None]); ok=(d[...,0]<tol)&(d[...,2]<tol)&(d[...,1]<tol)&(d[...,3]<tol)&(np.abs((q[:,2]-q[:,0])[:,None]-(R[:,2]-R[:,0])[None])<8); c=np.where(ok,d.sum(-1),1e9); i=c.argmin(1); g=c[np.arange(len(q)),i]<1e8
            if g.sum()<4: break
            X=np.concatenate([A[g][:,:2],A[g][:,2:]]); Y=np.concatenate([R[i[g]][:,:2],R[i[g]][:,2:]]); H=np.c_[X,np.ones(len(X))]; w=np.ones(len(X))
            for _ in range(4): W=w[:,None]; M=np.linalg.lstsq(H*W,Y*W,rcond=None)[0].T; e=np.abs(H@M.T-Y).sum(1); w=1/np.maximum(1,e/4)
            tol=max(16,tol*0.6)
        # what is left is local (curved pages): the median error of the 6 nearest matched beams
        good=np.where(g)[0]; ctr=(q[:,:2]+q[:,2:])/2
        for k in range(len(q)):
            if len(good)>=4: nn=good[np.argsort(np.abs(ctr[good]-ctr[k])@np.array([1,2]))[:6]]; dl=np.median(((R[i[nn]]-q[nn])[:,:2]+(R[i[nn]]-q[nn])[:,2:])/2,axis=0); q[k]+=np.r_[dl,dl]
    else: q=A
    hookT=(A[:,2]-A[:,0])<27; used=set(); ms=[]
    for k in np.argsort(-(A[:,2]-A[:,0])):
        best=None
        for j in range(len(R)):
            if j in used: continue
            ym=lambda b,x:b[1]+(b[3]-b[1])*(x-b[0])/max(1,b[2]-b[0]); ov=min(q[k][2],R[j][2])-max(q[k][0],R[j][0])
            if ov<0.75*(q[k][2]-q[k][0]): continue
            if R[j][2]-R[j][0]>1.35*(q[k][2]-q[k][0])+14: continue
            x=(max(q[k][0],R[j][0])+min(q[k][2],R[j][2]))/2; dy=abs(ym(q[k],x)-ym(R[j],x))
            if dy<7.5 and (best is None or dy<best[0]): best=(dy,j)
        if best: used.add(best[1])
        if hookT[k]: T['th']+=1; T['fh']+=bool(best)
        else:
            T['true']+=1; T['found']+=bool(best)
            if not best: ms.append([round(float(v)) for v in q[k]])
    inv=[j for j in range(len(R)) if j not in used and R[j][2]-R[j][0]>30]; T['inv']+=len(inv); nb=int((~hookT).sum()); rows.append((len(ms),n,nb,len(inv),[[round(float(v)) for v in R[j]] for j in inv])); miss[n]=ms
rows.sort(reverse=True)
for r in rows[:40 if VERB else 14]: print(f'{r[1][:40]:40} true {r[2]:4} missed {r[0]:3} invented {r[3]:3}')
print(f"ALL pages {len(rows)}: beams {T['true']} found {100*T['found']/max(1,T['true']):.1f}% missed {T['true']-T['found']} invented {T['inv']}; hooks {T['th']} found {100*T['fh']/max(1,T['th']):.1f}%"); json.dump({'miss':miss,'inv':{r[1]:r[4] for r in rows}},open(D+'/beameval.json','w'))
