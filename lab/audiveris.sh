#!/bin/bash
# usage: audiveris.sh OUTDIR file.pdf [extra args]
S=/tmp/claude-0/s/336006528899/scratchpad
out=$1; shift
export TESSDATA_PREFIX=$S/tessdata JAVA_HOME=/usr/lib/jvm/java-25-openjdk-amd64
export JAVA_OPTS="-Xmx3g -Djava.awt.headless=true"
exec ${AUD_BIN:-$S/aud/app/build/install/app/bin/Audiveris} -batch -export -output "$out" "$@"
