# the true beams of a page of a MuseScore PDF: [(x1,y1,x2,y2,h)] in 300 dpi pixels (middle line from left to right, thickness)
import re,subprocess,tempfile,os
def true_beams(pdf,page):
    d=tempfile.mkdtemp(); f=d+'/p.svg'; subprocess.run(['pdftocairo','-svg','-f',str(page),'-l',str(page),pdf,f],check=True); s=open(f,encoding='utf8').read(); os.remove(f); os.rmdir(d); K=300/72; out=[]
    for m in re.finditer(r'<path ([^>]*)/>',s):
        a=m.group(1); dm=re.search(r' ?d="([^"]*)"',a); 
        if not dm or 'fill="none"' in a: continue
        t=dm.group(1)
        if 'C' in t: continue
        P=[(float(x),float(y)) for x,y in re.findall(r'[ML] (-?[\d.]+) (-?[\d.]+)',t)]; tr=re.search(r'transform="matrix\(([^)]*)\)"',a)
        if tr: A,B,C,D,E,F=map(float,re.split(r'[ ,]+',tr.group(1))); P=[(A*x+C*y+E,B*x+D*y+F) for x,y in P]
        if len(P)==5 and P[0]==P[4]: P=P[:4]
        if len(P)!=4: continue
        P=sorted((x*K,y*K) for x,y in P); L,R=sorted(P[:2],key=lambda q:q[1]),sorted(P[2:],key=lambda q:q[1])
        if abs(L[0][0]-L[1][0])>1.5 or abs(R[0][0]-R[1][0])>1.5: continue
        h=(L[1][1]-L[0][1]+R[1][1]-R[0][1])/2; w=R[0][0]-L[0][0]
        if w<10 or not 5<h<25: continue
        out.append((L[0][0],(L[0][1]+L[1][1])/2,R[0][0],(R[0][1]+R[1][1])/2,h))
    return out
if __name__=='__main__':
    import sys,collections
    B=true_beams(sys.argv[1],int(sys.argv[2])); print(len(B),collections.Counter(round(b[4],1) for b in B).most_common(5)); print([tuple(round(v) for v in b) for b in B[:12]])
