#!/bin/bash
# app.sh TEST ...: the app's own tests by name, one at a time (tests/all.mjs runs a failed one once more) -> out/tests.log
O=$PWD/out; cd $HOME/app; set -o pipefail; for t in "$@"; do AXE=$(npm root -g)/axe-core/axe.min.js node tests/all.mjs $t --jobs 1 2>&1 | tee -a $O/tests.log || bad=1; done; [ -z "$bad" ]
