# the learning recordings (nadd2/pub order) as sound: fluidsynth, 22.05 kHz mono: python3 pubwav.py TAG K OUT.wav
import json,glob,sys,subprocess,pretty_midi,warnings; warnings.filterwarnings("ignore")
S='/tmp/claude-0/s/336006528899/scratchpad/'; tag,k,out=sys.argv[1],int(sys.argv[2]),sys.argv[3]
p=[x for x in json.load(open(S+'ab/perfs.json')) if x['folder'].replace('/','_')==tag][0]; q=json.load(open(S+'nadd2/pub/'+tag+'.json'))[k]
for f in sorted(glob.glob(S+'asap/'+p['folder']+'/*.mid')):
    if f.endswith('midi_score.mid'): continue
    m=pretty_midi.PrettyMIDI(f); n=sorted((x.start,x.pitch) for i in m.instruments for x in i.notes)
    if len(n)==len(q['notes']) and abs(n[0][0]-q['notes'][0][0])<.002:
        subprocess.run(['fluidsynth','-ni','-g','0.5','-r','22050','-F',out+'.st.wav','/usr/share/sounds/sf2/FluidR3_GM.sf2',f],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',out+'.st.wav','-ac','1','-ar','22050',out],check=True); subprocess.run(['rm',out+'.st.wav']); print('ok',f); sys.exit(0)
print('no match',tag,k); sys.exit(1)
