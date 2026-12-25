# scanjp2.py TAG OUT.pdf: like scancut.py, but with the Internet Archive's own page pictures (jp2) instead of its PDF, whose compression (a black-and-white layer over a blurred one) breaks thin strokes.
# Every picture is matched with the PDF's page by its look; stops if one doesn't match. Pieces whose PDF holds plain scans are cut from it as before.
import json,sys,os,io,subprocess,tempfile
import numpy as np; from PIL import Image; Image.MAX_IMAGE_PIXELS=None
t,out=sys.argv[1:]; d=os.path.dirname(os.path.abspath(__file__)); j=json.load(open(d+'/scans.json'))[t]; b=j['book']; W=tempfile.mkdtemp(); ref=W+'/r.pdf'
subprocess.run([sys.executable,d+'/scancut.py',t,ref],check=True)
L=subprocess.run(['pdfimages','-list',ref],capture_output=True,text=True).stdout
if 'smask' not in L: subprocess.run(['cp',ref,out],check=True); print(t,'plain scans, as before'); sys.exit()
a,z=j['pages']; D=f'{d}/../scans/jp2/{b}'; os.makedirs(D,exist_ok=True)
subprocess.run(['pdftoppm','-r','40','-gray',ref,W+'/p'],check=True); R=[Image.open(f'{W}/{f}').convert('L') for f in sorted(os.listdir(W)) if f.endswith('.pgm')]
def leaf(n):
    f=f'{D}/{n:04d}.jp2'
    if not os.path.exists(f):
        r=subprocess.run(['curl','-fsSL','--retry','6','--retry-all-errors','--retry-delay','8','--max-time','240','-o',f+'.t',f'https://archive.org/download/{b}/{b}_jp2.zip/{b}_jp2%2F{b}_{n:04d}.jp2'])
        if r.returncode: raise SystemExit(f'{t}: no picture {n}')
        os.rename(f+'.t',f)
    return Image.open(f).convert('RGB')
def like(im,k):
    r=R[k]; g=im.convert('L')
    if k==len(R)-1 and 'keep' in j: g=g.crop((0,0,g.width,round(g.height*j['keep'])))
    x=np.asarray(r,float); y=np.asarray(g.resize(r.size,Image.BOX),float); return float(np.corrcoef(x.ravel(),y.ravel())[0,1])
s={o:like(leaf(a+o),0) for o in (0,1,-1,2)}; o=max(s,key=s.get)
if s[o]<.8:
    s.update({q:like(leaf(a+q),0) for q in (3,-2,4,5)}); o=max(s,key=s.get)
from pypdf import PdfReader; sizes=[(float(p.mediabox.width),float(p.mediabox.height)) for p in PdfReader(ref).pages]; pages=[]; low=1
for k in range(z-a+1):
    best=max((0,1,-1),key=lambda e: like(leaf(a+k+o+e),k)) if like(leaf(a+k+o),k)<.8 else 0
    o+=best; im=leaf(a+k+o); c=like(im,k); low=min(low,c)
    assert c>.7,f'{t}: page {k+1} matches no picture ({c:.2f})'
    if k==len(R)-1 and 'keep' in j: im=im.crop((0,0,im.width,round(im.height*j['keep'])))
    pages.append((im,im.width/sizes[k][0]*72))
tmp=[]
for i,(im,dpi) in enumerate(pages):
    f=f'{W}/{i:03d}.pdf'; im.save(f,resolution=dpi,quality=92); tmp.append(f)
subprocess.run(['pdfunite',*tmp,out],check=True) if len(tmp)>1 else os.replace(tmp[0],out)
print(t,len(pages),'pages, offset',o,f'worst match {low:.2f}, {pages[0][1]:.0f} dpi, {os.path.getsize(out)/1e6:.1f} MB')
