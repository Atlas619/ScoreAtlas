#!/bin/bash
# speed.sh URL ...: how long a visitor in the US waits: the trip to the server (curl, 5 times) and the page in a browser (3 times) -> out/speed.txt
export NODE_PATH=$(npm root -g); for u in "$@"; do for i in 1 2 3 4 5; do curl -s -o /dev/null -w "$u connect %{time_connect} tls %{time_appconnect} first %{time_starttransfer} all %{time_total}\n" "$u"; done
for i in 1 2 3; do node jobs/speed.cjs "$u" 2>&1 | head -1; done; done | tee out/speed.txt
