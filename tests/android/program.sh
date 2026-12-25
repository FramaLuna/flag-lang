#!/bin/sh
# program.sh build/tests/name: runs a test on the phone or emulator that adb sees, in a folder with what the tests read
# program.sh: makes that folder
there=/data/local/tmp/flag
if [ $# = 0 ]; then
    adb shell "rm -rf $there; mkdir -p $there/build/tests"
    said=$(adb push tests lib src docs examples $there/ 2>&1) || echo "$said"
    exit
fi
name=build/tests/${1##*/}
said=$(adb push "$1" $there/build/tests/ 2>&1) || echo "$said"
adb shell "cd $there && chmod 755 $name && $name 2>&1; rm -f $name"
