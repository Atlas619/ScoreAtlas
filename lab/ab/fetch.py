import json, subprocess, os, sys, pretty_midi, numpy as np, remotezip
URL="https://storage.googleapis.com/magentadata/datasets/maestro/v3.0.0/maestro-v3.0.0.zip"
P=json.load(open("perfs.json")); P=[p for p in P if p["folder"].replace("/","_") in sys.argv[1:]] or P
def get(z,name,out):
    with z.open('maestro-v3.0.0/'+name) as f, open(out,'wb') as g:
        while True:
            b=f.read(1<<22)
            if not b: break
            g.write(b)
with remotezip.RemoteZip(URL) as z:
  for p in P:
    tag=p['folder'].replace('/','_')
    out=f'audio/{tag}.wav'
    if os.path.exists(out): continue
    get(z,p['wav'].replace('.wav','.midi'),'tmp.midi')
    m=pretty_midi.PrettyMIDI('tmp.midi'); a=pretty_midi.PrettyMIDI('../asap/'+p['midi_performance'])
    na=np.array(sorted((n.start,n.pitch) for i in a.instruments for n in i.notes))[:30]
    nm=np.array(sorted((n.start,n.pitch) for i in m.instruments for n in i.notes))
    # offset: maestro time = asap time + off; try candidates from matching first asap note's pitch
    best=None
    for r in range(3): # (one recording lacks the first note: the second and third are tried too)
      for t,pi in nm:
        if pi!=na[r][1]: continue
        off=t-na[r][0]; sc=0
        for ta,pa in na:
            j=np.searchsorted(nm[:,0],ta+off-0.02)
            if j<len(nm) and abs(nm[j][0]-(ta+off))<0.02 and nm[j][1]==pa: sc+=1
            elif j+1<len(nm) and abs(nm[j+1][0]-(ta+off))<0.02 and nm[j+1][1]==pa: sc+=1
        if best is None or sc>best[0]: best=(sc,off)
        if sc>=28: break
      if best and best[0]>=28: break
    sc,off=best
    if sc<20: sys.exit(f'{tag}: the notes and the sound do not match ({sc} of 30)')
    end=max(n.end for i in a.instruments for n in i.notes)+2
    get(z,p['wav'],'tmp.wav')
    ss=max(0,off); pad=max(0,-off)
    flt=f'adelay={int(pad*1000)}' if pad>0 else 'anull'
    subprocess.run(['ffmpeg','-loglevel','error','-y','-ss',f'{ss:.4f}','-t',f'{end:.3f}','-i','tmp.wav','-af',flt,'-ac','1','-ar','22050',out],check=True)
    os.remove('tmp.wav')
    print(tag, 'offset', round(off,3), 'match', sc, flush=True)
