#!/bin/sh
# Compiles Screen.java into the lib/android.dex that lib/window.flg embeds.
#   tools/android/compile.sh path/to/android.jar path/to/r8.jar [javac, or java -jar ecj.jar]
set -e
jar=$(realpath "$1")
r8=$(realpath "$2")
shift 2
cd "$(dirname "$0")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
${*:-javac} -nowarn -source 8 -target 8 -classpath "$jar" -d "$out" Screen.java
java -cp "$r8" com.android.tools.r8.D8 --release --min-api 29 --lib "$jar" --output "$out" "$out"/flag/*.class
mv "$out/classes.dex" ../../lib/android.dex
