#!/bin/bash
# The website's Ode to Joy, the sound of its keys and the notes of the étude, into site/img. Needs LilyPond, poppler, FluidSynth with FluidR3 and ffmpeg;
# for the notes a transcription of site/img/etude.m4a as MIDI (Transkun): tools/site_play/make.sh [etude.mid]
set -e; cd "$(dirname "$0")"; img=../../site/img; tmp=$(mktemp -d)
lilypond -s --pdf -o "$tmp/ode" ode.ly; for p in 1 2; do pdftocairo -svg -f $p -l $p "$tmp/ode.pdf" $img/ode-$p.svg; done
python3 - "$tmp/k.mid" <<'PY'
import struct, sys  # the keys F3 to C5, 2.4 seconds each, one after the other (play.js cuts them out)
vl = lambda n: bytes([n]) if n < 128 else bytes([0x80 | n >> 7, n & 127]) if n < 16384 else bytes([0x80 | n >> 14, 0x80 | n >> 7 & 127, n & 127])
ev, last = b"", 0
def add(t, b):
    global ev, last
    ev += vl(t - last) + b; last = t
add(0, b"\xff\x51\x03\x07\xa1\x20"); add(0, b"\xc0\x00")
for i, n in enumerate(range(53, 73)):
    t = int(i * 2.4 * 960) + 48; add(t, bytes([0x90, n, 88])); add(t + 1824, bytes([0x80, n, 0]))
add(last + 960, b"\xff\x2f\x00")
open(sys.argv[1], "wb").write(b"MThd" + struct.pack(">IHHH", 6, 0, 1, 480) + b"MTrk" + struct.pack(">I", len(ev)) + ev)
PY
fluidsynth -ni -g 0.7 -R 0 -C 0 -r 44100 -F "$tmp/k.wav" "${SF2:-/usr/share/sounds/sf2/FluidR3_GM.sf2}" "$tmp/k.mid" >/dev/null 2>&1
ffmpeg -loglevel error -y -i "$tmp/k.wav" -t 48 -ac 1 -af "highpass=f=60,volume=6,alimiter=limit=0.9" -c:a libmp3lame -b:a 40k -ar 32000 $img/keys.mp3
[ -z "$1" ] || python3 - "$1" $img/etude-notes.json <<'PY'
import json, sys, pretty_midi  # hundredths of a second since the note before, how long, which key
notes = sorted((n.start, n.end, n.pitch) for i in pretty_midi.PrettyMIDI(sys.argv[1]).instruments for n in i.notes); flat, t = [], 0
for a, e, p in notes: c = round(a * 100); flat += [c - t, max(6, min(400, round((e - a) * 100))), p]; t = c
json.dump(flat, open(sys.argv[2], "w"), separators=(",", ":"))
PY
