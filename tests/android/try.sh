#!/bin/sh
# for now: runs the decoder before and after the change many times, four at once
there=/data/local/tmp/flag
build/flagc tests/video_steps.flg -target android-x86_64 -o build/video_new
cp lib/video.flg build/video.keep
git fetch -q --depth 1 origin 1ec3340ecaf4f70288e5539b88e1256e2cdd763a && git show 1ec3340ecaf4f70288e5539b88e1256e2cdd763a:lib/video.flg > lib/video.flg
build/flagc tests/video_steps.flg -target android-x86_64 -o build/video_old
cp build/video.keep lib/video.flg
adb push build/video_new build/video_old $there/
for which in old new old new; do
    echo "== $which"
    adb shell "cd $there; chmod 755 video_$which; for j in 1 2 3 4; do (for i in 1 2 3 4 5 6; do ./video_$which 2>&1; echo \"ended \$?\"; done) & done | sort | uniq -c; wait"
done
