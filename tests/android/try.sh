#!/bin/sh
# for now: what the decoder says of its pictures, from the command line and in an app
there=/data/local/tmp/flag
cp lib/video.flg build/video.keep
for size in "1920 1080" "130 134" "640 480"; do
    set -- $size
    sed -e "s/\"width\", 1920)/\"width\", $1)/; s/\"height\", 1080)/\"height\", $2)/" \
        -e 's/^        func AMediaFormat_new() -> \*byte/&\n        func AMediaFormat_toString(format: *byte) -> cstr\n        func AMediaCodec_getName(codec: *byte, name: *cstr) -> i32\n        func AMediaCodec_getOutputFormat(codec: *byte) -> *byte/' \
        -e 's/^        defer _ = AMediaFormat_delete(format)$/&\n        called: cstr\n        _ = AMediaCodec_getName(s.codec, ptr(called))\n        print(view(called), " picture ", info.time, " size ", info.size, " offset ", info.offset, " buffer: ", view(AMediaFormat_toString(format)))\n        print("   codec: ", view(AMediaFormat_toString(AMediaCodec_getOutputFormat(s.codec))))/' build/video.keep > lib/video.flg
    echo "== $size, command line"
    build/flagc tests/video_steps.flg -target ${1:+$TARGET} -o build/video_try && adb push build/video_try $there/ > /dev/null 2>&1
    adb shell "logcat -c; cd $there; chmod 755 video_try; ./video_try 2>&1 | cut -c1-900 | head -${LINES_SHOWN:-14}"
    [ "$1" = 1920 ] && adb shell "logcat -d -v brief | grep -iE 'codec|c2|media' | cut -c1-300 | head -60"
    echo "== $size, app"
    sh tests/android/apps.sh build/flagc tests/video_steps.flg | cut -c1-900 | head -${LINES_SHOWN:-14}
done
cp build/video.keep lib/video.flg
