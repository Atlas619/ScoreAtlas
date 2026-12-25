#!/bin/bash
# mac.sh PART REF [...]: what the lab's Linux can't, on GitHub's Macs -> out/
#   native REF [OLD]      the app compiled for iPad and iPhone (as the owner's Xcode does it once iPhone is added) (unsigned) and started in the iPad and iPhone simulators, looked at over two minutes, with its own messages; OLD: the same app with another version's web part, to compare
#   safari KIND           the live website and web app in the simulator's real Safari (KIND pad or phone)
#   tests REF NAME ...    the app's browser tests in Safari's engine (what needs a fake microphone can't run there)
#   jpeg REF             scans drawn by PDF.js with and without the browser's picture decoder: Safari's engine, then the real Safari of the iPad and iPhone simulators
#   notes REF ...         the iPad's note listener by itself (main or a branch), against PyTorch's notes (tkwin/ref.py in the lab)
W=$PWD; O=$W/out; J=$W/jobs/mac; mkdir -p $O; T() { perl -e 'alarm shift; exec @ARGV' "$@"; } # (macOS has no "timeout")
say() { echo "$(date +%T) $*" | tee -a $O/summary.txt; }; part=$1; ref=$2; shift
app() { git clone -q --filter=blob:none https://github.com/Atlas619/ScoreAtlas $HOME/app; cd $HOME/app; git checkout -q "$1"; say "$(git log --oneline -1)"; }
pick() { xcrun simctl list devices available | grep -E "$1" | grep -oE "[0-9A-F]{8}-[0-9A-F-]{27}" | tail -1; }
boot() { [ $1 = pad ] && u=$(pick "iPad Pro 11|iPad Air 11") || u=$(pick "iPhone 1[678] \(|iPhone 1[678] "); xcrun simctl boot $u; T 600 xcrun simctl bootstatus $u -b > /dev/null; sleep 20; xcrun simctl status_bar $u override --time 9:41 --batteryState charged --batteryLevel 100; say "$1 $u ready"; }
see() { xcrun simctl io $u screenshot $O/$1.png > /dev/null 2>&1; }
case $part in
native) app $ref
  ( cd native/ios/App; T 2400 xcodebuild -project App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath $HOME/dd CODE_SIGNING_ALLOWED=NO ARCHS=arm64 'TARGETED_DEVICE_FAMILY=1,2' build ) > $O/xcodebuild.log 2>&1; say "build: $?"
  grep -E "error:|warning: .*\.swift|^\*\* BUILD" $O/xcodebuild.log | sort -u | cut -c1-300 | head -30 | tee -a $O/summary.txt
  A=$(find $HOME/dd/Build/Products -name "App.app" -maxdepth 3 | head -1); ID=$(/usr/libexec/PlistBuddy -c "Print CFBundleIdentifier" "$A/Info.plist")
  for k in pad phone; do boot $k; for v in new ${2:+old}; do B=$A; [ $v = old ] && { B=$HOME/old/App.app; [ -d $B ] || { mkdir -p $HOME/old; cp -R $A $B; rm -rf $B/public; git archive $2 native/ios/App/App/public | tar x -C $HOME/old; mv $HOME/old/native/ios/App/App/public $B/public; }; }
    xcrun simctl uninstall $u $ID; xcrun simctl install $u "$B"; xcrun simctl privacy $u grant microphone $ID; xcrun simctl ui $u appearance light
    (xcrun simctl launch --console-pty $u $ID > $O/$k-$v.log 2>&1 &); say "$k $v started"; a=0; for s in 10 30 60 120; do sleep $((s-a)); a=$s; see $k-$v-$s; done
    xcrun simctl ui $u appearance dark; sleep 6; see $k-$v-dark; xcrun simctl terminate $u $ID; sleep 4; see $k-$v-home-dark; (xcrun simctl launch $u $ID > /dev/null 2>&1 &); for s in 1 2 3 4 5 6; do see $k-$v-begin-$s; done; xcrun simctl terminate $u $ID; xcrun simctl ui $u appearance light; sleep 4; see $k-$v-home; done; xcrun simctl shutdown $u; done ;;
safari) boot $ref; sudo safaridriver --enable; xcrun simctl openurl $u https://atlas619.com/; sleep 40; see $ref-first; (safaridriver -p 4444 > $O/safaridriver.log 2>&1 &); sleep 3
  T 1500 node $J/safari.mjs $u $ref $O 2>&1 | tee -a $O/summary.txt ;;
tests) app $ref; shift; npm i -g --silent playwright@1.63.0 axe-core@4.10.3; T 900 npx -y playwright@1.63.0 install webkit > /dev/null 2>&1; export NODE_PATH=$(npm root -g) AXE=$(npm root -g)/axe-core/axe.min.js
  mkdir -p tests/output; cp -R $W/testsound/* tests/output/; cp $J/bars.cjs tests/; [[ " $* " = *" bar"* ]] && brew install -q tesseract > /dev/null 2>&1; for t in "$@"; do OUT_DIR=$O NODE_OPTIONS="-r $J/webkit.cjs" T 600 node tests/$t.cjs > $O/wk-$t.log 2>&1; say "webkit $t: $? $(grep -ciE '^ *(FAIL|not ok|x )' $O/wk-$t.log) failed; $(tail -1 $O/wk-$t.log | cut -c1-120)"; done ;;
jpeg) npm i -g --silent playwright@1.63.0; T 900 npx -y playwright@1.63.0 install webkit > /dev/null 2>&1; export NODE_PATH=$(npm root -g); app $ref; (cd $W/jobs/brk; REPO=$HOME/app/ NODE_OPTIONS="-r $J/webkit.cjs" T 600 node probe.cjs jpeg blank 2>&1 | tee -a $O/summary.txt)
  for k in pad phone; do boot $k; sudo safaridriver --enable; (safaridriver -p 4444 > $O/safaridriver-$k.log 2>&1 & echo $! > $O/pid); sleep 3; T 900 node $J/jpeg.mjs $u $W/jobs/brk/jpeg.js 2>&1 | tee -a $O/summary.txt; kill $(cat $O/pid); sleep 3; done ;;
notes) app $ref; P=native/plugins/transkun/Sources/TranskunPlugin; afconvert -f WAVE -d LEI16 $W/testsound/listen.flac $HOME/l.wav
  python3 -c "import wave,sys;w=wave.open(sys.argv[1]);assert (w.getframerate(),w.getnchannels())==(44100,1);open(sys.argv[2],'wb').write(w.readframes(w.getnframes()))" $HOME/l.wav $HOME/l.s16
  # HISS=1: a minute of hiss as quiet as a silent room (1.07 steps of 16 bit) instead of the piano: no notes are in it
  [ -z "$HISS" ] || python3 -c "import random,struct,sys;random.seed(3);open(sys.argv[1],'wb').write(b''.join(struct.pack('<h',round(random.gauss(0,1.07))) for _ in range(62*44100)))" $HOME/l.s16
  for v in "$@"; do n=${v//\//-}; D=$HOME/n-$n; cp -R $J/notes $D; for f in TranskunEngine.swift Resources/transkun-front.bin; do git show origin/$v:$P/$f > $D/Sources/notes/$(basename $f); done; git archive origin/$v $P/Resources/transkun.mlpackage | tar x -C $D; mv $D/$P/Resources/transkun.mlpackage $D/Sources/notes/
    (cd $D && T 1500 swift build -c release > $O/notes-$n.build.log 2>&1; T 900 .build/release/notes $HOME/l.s16 8 60 2 > $O/notes-$n.jsonl 2>> $O/notes-$n.build.log); say "$v: $(head -1 $O/notes-$n.jsonl) $(wc -l < $O/notes-$n.jsonl) lines"; done ;;
esac; true
