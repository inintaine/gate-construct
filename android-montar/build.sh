#!/usr/bin/env bash
# Build the standalone Android app using the official Android SDK command-line tools.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_PLATFORM_JAR:?Set ANDROID_PLATFORM_JAR to an Android API 35 android.jar}"
: "${ANDROID_BUILD_TOOLS:?Set ANDROID_BUILD_TOOLS to the Android SDK build-tools 35 directory}"
: "${GATE_KEYSTORE:?Set GATE_KEYSTORE to the path of a signing keystore}"
: "${GATE_KEY_PASSWORD_FILE:?Set GATE_KEY_PASSWORD_FILE to the signing password file}"
alias_name="${GATE_KEY_ALIAS:-gateconstruct}"
mkdir -p output
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
tools="$ANDROID_BUILD_TOOLS"
src=app/src/main
mkdir -p "$tmp/classes" "$tmp/dex"
"$tools/aapt2" compile --dir "$src/res" -o "$tmp/resources.zip"
"$tools/aapt2" link -I "$ANDROID_PLATFORM_JAR" --manifest "$src/AndroidManifest.xml" \
    -A "$src/assets" --min-sdk-version 26 --target-sdk-version 35 \
    -o "$tmp/base.apk" "$tmp/resources.zip"
# Invoke the JDK compiler module directly, so a separate javac launcher isn't required.
mapfile -t sources < <(find "$src/java" -name '*.java' -print)
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options \
    -classpath "$ANDROID_PLATFORM_JAR" -d "$tmp/classes" "${sources[@]}"
mapfile -t classes < <(find "$tmp/classes" -name '*.class' -print)
"$tools/d8" --min-api 26 --lib "$ANDROID_PLATFORM_JAR" --output "$tmp/dex" "${classes[@]}"
(cd "$tmp/dex" && zip -q -X "$tmp/base.apk" classes*.dex)
"$tools/zipalign" -f -p 4 "$tmp/base.apk" "$tmp/aligned.apk"
"$tools/apksigner" sign --ks "$GATE_KEYSTORE" --ks-key-alias "$alias_name" \
    --ks-pass "file:$GATE_KEY_PASSWORD_FILE" \
    --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
    --v4-signing-enabled false --out output/GateConstruct.apk "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs output/GateConstruct.apk
"$tools/zipalign" -c -p 4 output/GateConstruct.apk
"$tools/aapt2" dump badging output/GateConstruct.apk
