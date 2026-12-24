#!/bin/bash
# mac.sh REF: what the lab's Linux can't: the iPad app compiled and started in the iPad simulator, the live website and web app in the simulator's Safari, the app's browser tests in Safari's engine -> out/
W=$PWD; O=$W/out; J=$W/jobs/mac; mkdir -p $O; T() { perl -e 'alarm shift; exec @ARGV' "$@"; } # (macOS has no "timeout")
git clone -q --filter=blob:none https://github.com/GodIsGood-code/ScoreAtlas $HOME/app; cd $HOME/app; git checkout -q "$1"; git log --oneline -1; xcodebuild -version; xcrun simctl list devices available | grep -E "iPad|iPhone|--" > $O/devices.txt; cat $O/devices.txt
# 1. the app: compiled for the simulator, unsigned
( cd native/ios/App; T 1500 xcodebuild -project App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath $HOME/dd CODE_SIGNING_ALLOWED=NO build ) > $O/xcodebuild.log 2>&1; echo "build: $?" | tee $O/summary.txt
grep -E "error:|warning: .*(TranskunPlugin|TesterUpload|SceneDelegate|AppDelegate)|BUILD" $O/xcodebuild.log | sort -u | head -40 | tee -a $O/summary.txt
pick() { grep -E "$1" $O/devices.txt | grep -oE "[0-9A-F]{8}-[0-9A-F-]{27}" | tail -1; }; PAD=$(pick "iPad Pro 11|iPad Air 11"); PHONE=$(pick "iPhone 1[67] \(|iPhone 1[678] ")
for u in $PAD $PHONE; do xcrun simctl boot $u; T 400 xcrun simctl bootstatus $u -b > /dev/null; xcrun simctl status_bar $u override --time 9:41 --batteryState charged --batteryLevel 100; done
A=$(find $HOME/dd -name "*.app" -path "*iphonesimulator*" -maxdepth 6 | head -1); ID=$(/usr/libexec/PlistBuddy -c "Print CFBundleIdentifier" "$A/Info.plist"); echo "app: $A $ID" | tee -a $O/summary.txt
see() { xcrun simctl io $1 screenshot $O/$2.png > /dev/null 2>&1; }
if [ -n "$ID" ]; then for k in pad:$PAD phone:$PHONE; do n=${k%%:*}; u=${k#*:}; xcrun simctl install $u "$A" && xcrun simctl privacy $u grant microphone $ID; xcrun simctl ui $u appearance light
  xcrun simctl launch $u $ID | tee -a $O/summary.txt; sleep 20; see $u $n-native; xcrun simctl ui $u appearance dark; sleep 4; see $u $n-native-dark; xcrun simctl ui $u appearance light
  xcrun simctl spawn $u log show --last 1m --style compact --predicate "process == 'App'" 2>/dev/null | grep -iE "error|fault|exception|⚡" | head -40 > $O/$n-native.log; xcrun simctl terminate $u $ID; done; fi
# 2. Safari itself
sudo safaridriver --enable; safaridriver -p 4444 > $O/safaridriver.log 2>&1 & sleep 3; for k in pad:$PAD phone:$PHONE; do T 240 node $J/safari.mjs ${k#*:} ${k%%:*} $O 2>&1 | tee -a $O/summary.txt; done
# 3. the browser tests in Safari's engine (what needs a fake microphone can't run there)
npm i -g --silent playwright@1.63.0 axe-core@4.10.3; T 900 npx -y playwright@1.63.0 install webkit > /dev/null 2>&1; export NODE_PATH=$(npm root -g) AXE=$(npm root -g)/axe-core/axe.min.js
for t in ${TESTS:-site-demo a11y pager mark-edit mark-transform mark-dock mark-hold pages-locked long-text extras barnumbers-app open-race run-tests}; do [ -f tests/$t.cjs ] || continue; NODE_OPTIONS="-r $J/webkit.cjs" T 420 node tests/$t.cjs > $O/wk-$t.log 2>&1; echo "webkit $t: $? $(grep -ciE '^ *(FAIL|not ok|x )' $O/wk-$t.log) failed; $(tail -1 $O/wk-$t.log | cut -c1-120)" | tee -a $O/summary.txt; done
true
