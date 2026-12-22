#!/bin/bash
# numbers.sh: the bar numbers test with everything the number reader saw and said kept -> out/seen/N.png, N.txt
O=$PWD/out/seen; mkdir -p $O; printf '#!/bin/bash\nn=$(date +%%s%%N); cp "$1" %s/$n.png; /usr/bin/tesseract "$@" | tee %s/$n.txt\n' $O $O > /tmp/tess; chmod +x /tmp/tess; cd $HOME/app; NODE_PATH=$(npm root -g) TESSERACT=/tmp/tess node tests/barnumbers-app.cjs | tee $O/result.txt; grep -m1 "model name" /proc/cpuinfo > $O/machine.txt; tesseract --version >> $O/machine.txt 2>&1; true
