#!/bin/bash
# setup.sh: the lab's folders where its tools expect them, and what this job needs (NEED: read, sound, learn; TAG: the piece)
set -e; W=$PWD; try() { local i; for i in 1 2 3; do timeout ${T:-150} "$@" && return; echo "::warning::again ($i): $*"; done; return 1; } # a download now and then hangs for good
 S=/tmp/claude-0/s/336006528899/scratchpad
sudo mkdir -p ${S%/*} /home/user /opt/node22/include; sudo ln -sfn $W/lab $S; sudo ln -sfn $W/app /home/user/scoreatlas; sudo ln -sfn $(dirname $(dirname $(which node)))/include/node /opt/node22/include/node
if [[ $NEED = app* ]]; then # the app's own tests: the branch named after "app", with Chromium as the lab has it
  try git clone -q --depth 1 -b "${NEED#app }" https://github.com/GodIsGood-code/ScoreAtlas $HOME/app; mkdir -p out; try sudo apt-get update -qq; try sudo apt-get install -y -qq --no-install-recommends ffmpeg poppler-utils tesseract-ocr tesseract-ocr-eng > /dev/null
  try pip install -q "setuptools<81" numpy==2.5.3 pillow==13.0.0 pretty_midi==0.2.11.post0 mido==1.3.3; try npm i -g --silent playwright@1.63.0 axe-core@4.10.3; T=300 try playwright install --with-deps chromium > /dev/null; cp -r testsound $HOME/app/tests/output; find $HOME/app/tests/output -name '*.flac' | while read f; do ffmpeg -nostdin -loglevel error -y -i "$f" -bitexact -c:a pcm_s16le "${f%.flac}.wav"; done; git -C $HOME/app log -1 --format="%H %s" | tee out/tested.txt; exit; fi
mkdir -p out lab/asap lab/ab/audio lab/nadd2/tmpw; F=$(jq -r --arg t $TAG '.[] | select((.folder | gsub("/"; "_")) == $t) | .folder' lab/ab/perfs.json)
P=""; [[ $NEED = *read* ]] && P="openjdk-25-jre-headless poppler-utils fontconfig fonts-dejavu-core fonts-dejavu-mono fonts-freefont-ttf fonts-liberation fonts-liberation2 tesseract-ocr"; [[ $NEED = *learn* ]] && P="$P fluidsynth fluid-soundfont-gm"; [[ $NEED = *sound*  || $NEED = *learn* ]] && P="$P ffmpeg"
echo "set man-db/auto-update false" | sudo debconf-communicate > /dev/null; try sudo apt-get update -qq; try sudo apt-get install -y -qq --no-install-recommends $P > /dev/null
try pip install -q "setuptools<81" numpy==2.5.3 pillow==13.0.0 opencv-python-headless==5.1.0.95 scipy==1.18.1 pretty_midi==0.2.11.post0 mido==1.3.3 remotezip==0.12.6
git clone -q --filter=blob:none --no-checkout https://github.com/fosfrancesco/asap-dataset lab/asap; git -C lab/asap sparse-checkout set --no-cone "/$F/"; try git -C lab/asap checkout -q afc815c75c42e83a79c03feb6da8a35e77d4c6b8
if [[ $NEED = *read* ]]; then mkdir -p lab/tessdata; for l in eng ita; do curl -fsSL --retry 3 --max-time 120 -o lab/tessdata/$l.traineddata https://raw.githubusercontent.com/tesseract-ocr/tessdata/4.1.0/$l.traineddata; done; (cd lab; sha1sum -c tessdata.sha1); fi
if [[ $NEED = *sound* ]]; then (cd lab/ab; [ -f audio/$TAG.wav ] || python3 fetch.py $TAG; grep " audio/$TAG.wav" audio.sha1 | sha1sum -c) || echo "::warning::$TAG: not the lab's own copy of the sound, bit for bit"; fi
bash lab/fast/mk.sh /home/user/scoreatlas/engine /tmp/eng-check > /dev/null 2>&1 || { echo "FASTENG=0" >> $GITHUB_ENV; echo "no AVX-512 here: the plain engine (the same results, slower)" > out/machine.txt; }
{ grep -m1 "model name" /proc/cpuinfo; nproc; ffmpeg -version 2>/dev/null | head -1; java -version 2>&1 | head -1; } >> out/machine.txt; cat out/machine.txt
