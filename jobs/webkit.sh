#!/bin/bash
# webkit.sh PART REF ...: Safari's engine on GitHub's Linux computers (there are always some free; Macs often not) -> out/
#   tests REF NAME ...   the app's browser tests (what needs a fake microphone can't run there)
#   brk REF CMD ...      the attack tools of jobs/brk ("monkey 3 120"), each command one argument
#   site CMD ...         the attack tools on the live website
W=$PWD; O=$W/out; J=$W/jobs/mac; mkdir -p $O; part=$1; shift; say() { echo "$(date +%T) $*" | tee -a $O/summary.txt; }
if [ $part != site ]; then git clone -q --filter=blob:none https://github.com/Atlas619/ScoreAtlas $HOME/app; cd $HOME/app; git checkout -q "$1"; say "$(git log --oneline -1)"; shift; fi
npm i -g --silent playwright@1.63.0 axe-core@4.10.3; export NODE_PATH=$(npm root -g) AXE=$(npm root -g)/axe-core/axe.min.js REPO=$HOME/app/
for i in 1 2 3; do sudo env "PATH=$PATH" timeout -k 5 420 playwright install-deps webkit > $O/deps.log 2>&1 && break; say "again ($i)"; done; timeout 600 playwright install webkit > /dev/null 2>&1
sudo timeout -k 5 300 apt-get install -y -qq poppler-utils tesseract-ocr ffmpeg gstreamer1.0-plugins-good pulseaudio > /dev/null 2>&1; pulseaudio --start --exit-idle-time=-1 2> /dev/null; pactl load-module module-null-sink > /dev/null 2>&1; # (sound needs somewhere to go, or the audio clock stands still)
 [ $part = site ] || { cp -r $W/testsound tests/output; for f in $(find tests/output -name '*.flac'); do ffmpeg -nostdin -loglevel error -y -i $f -bitexact -c:a pcm_s16le ${f%.flac}.wav; done; }; export NODE_OPTIONS="-r $J/webkit.cjs" OUT_DIR=$O; run() { local n=$1; shift; timeout -k 5 900 "$@" > $O/$n.log 2>&1; say "== $n: exit $?"; grep -vE "^(PASS|ok)\b" $O/$n.log | head -40 | cut -c1-400 | tee -a $O/summary.txt; say "   $(grep -cE "^(PASS|ok)\b" $O/$n.log) passed"; }
case $part in
tests) for t in "$@"; do run $t node tests/$t.cjs; done ;;
brk) cd $W/jobs/brk; for c in "$@"; do run "${c// /-}" node ${c%% *}.cjs $([[ $c = *" "* ]] && echo ${c#* }); done; mkdir -p $O/pics; cp *.png $O/pics/ 2> /dev/null ;;
site) cd $W/jobs/brk; export URL=https://atlas619.com/; for c in "$@"; do run "${c// /-}" node ${c%% *}.cjs $([[ $c = *" "* ]] && echo ${c#* }); done; mkdir -p $O/pics; cp *.png $O/pics/ 2> /dev/null ;;
esac; true
