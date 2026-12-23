#!/bin/sh
# Finished frames are skipped on re-run, so this resumes after an interruption.
$PY scenes.py 4 0 60 1 100 20 > $WORK/f4.log 2>&1
for s in 1 2 3; do $PY scenes.py $s 0 60 1 80 16 > $WORK/f$s.log 2>&1 || echo "shot $s FAILED" >> $WORK/done.log; done
echo ALL >> $WORK/done.log
