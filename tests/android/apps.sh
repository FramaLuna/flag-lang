#!/bin/sh
# apps.sh flagc test.flg...: runs each test as an app on the phone or emulator that adb sees, and compares what it prints
flagc=$1
shift
out=build/tests/apps
app=org.flag.test
case $(adb shell getprop ro.product.cpu.abi) in x86_64) target=android-x86_64 ;; *) target=android-arm64 ;; esac
fail=0
mkdir -p $out
"$flagc" tests/android/pack.flg -o $out/pack || exit 1
adb shell "input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard"
for test in "$@"; do
    name=$(basename "$test" .flg)
    { # the test also says when its main ends, or one that never starts would pass if it prints nothing
        grep -q '^use window' "$test" || echo "use window # it has what Android calls to start an app"
        sed 's/^func main().*/&\n    defer print("main ended")/' "$test"
    } > $out/$name.flg
    printf '%s\n%s\n' "$test" $(wc -c < $out/$name.flg) | cat - $out/$name.flg > $out/overlay
    (cat "${test%.flg}.out"; echo "main ended") > $out/$name.out
    "$flagc" "$test" -overlay $out/overlay -target $target -shared -o $out/libmain.so && $out/pack $out/libmain.so $out/test.apk && adb install -r $out/test.apk > $out/$name.got || exit 1
    adb shell "log -t flag 'starts $name'; am start -W -n $app/android.app.NativeActivity" > $out/$name.started
    waited=0
    while [ -n "$(adb shell pidof $app)" ] && [ $waited -lt 60 ]; do
        adb shell input tap 200 300 # the finger that a test may wait for
        sleep 1
        waited=$((waited + 1))
    done
    adb shell "am force-stop $app; logcat -d -b main -v raw -s flag" | awk -v start="starts $name" '$0 == start {said = ""; next} {said = said $0 "\n"} END {printf "%s", said}' > $out/$name.got
    if [ $waited -lt 60 ] && cmp -s $out/$name.got $out/$name.out; then
        echo "app $name: passed"
    else
        echo "FAIL app $name, after $waited seconds"
        diff $out/$name.out $out/$name.got | head -20
        fail=1
    fi
done
adb uninstall $app > /dev/null
exit $fail
