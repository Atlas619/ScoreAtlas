# scancut.py TAG OUT.pdf: the piece's pages out of an old printed edition (scans.json: book on archive.org, printed before 1929, pages; keep: only this top part of the last page, another movement starts below)
import json,sys,os,hashlib,subprocess,urllib.parse
from pypdf import PdfReader,PdfWriter
from pypdf.generic import RectangleObject
t,out=sys.argv[1:]; d=os.path.dirname(os.path.abspath(__file__)); j=json.load(open(d+'/scans.json'))[t]; f=f"{d}/../scans/books/{j['book']}/{j['book']}.pdf"
if not os.path.exists(f): os.makedirs(os.path.dirname(f),exist_ok=True); subprocess.run(['curl','-fsSL','--retry','6','--retry-all-errors','--retry-delay','10','--max-time','300','-o',f,f"https://archive.org/download/{j['book']}/{urllib.parse.quote(j['file'])}"],check=True)
assert hashlib.sha1(open(f,'rb').read()).hexdigest()==j['sha1'],'another file than the lab had'
r=PdfReader(f); w=PdfWriter(); a,z=j['pages']
for i in range(a-1,z): w.add_page(r.pages[i])
if 'keep' in j:
    p=w.pages[-1]; m=p.mediabox; b=RectangleObject((m.left,m.top-(m.top-m.bottom)*j['keep'],m.right,m.top)); p.mediabox=b; p.cropbox=b
w.write(out)
