#!/usr/bin/env bash
# Builds a separate test-only package; install it only in a disposable emulator.
set -euo pipefail
caller="$PWD"
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Point ANDROID_HOME to Android SDK 35}"
tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
key="${FH_TEST_KEYSTORE:-$PWD/build/test-signing.jks}"
[[ "$key" == /* ]] || key="$caller/$key"
[[ -f "$key" ]] || { echo "Use the same test key as the offline Demo APK"; exit 2; }
demo="$PWD/build/FootsalHub-demo.apk"
[[ -f "$demo" && -x "$tools/aapt2" && -f "$platform" ]] || { echo "Build the offline Demo APK with SDK 35 first"; exit 2; }
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/classes" "$tmp/dex"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$platform" -d "$tmp/classes" \
  src/af/footsalhub/app/DemoState.java tests/native/DemoStateInstrumentation.java
"$tools/d8" --lib "$platform" --classpath "$tmp/classes" --min-api 26 --output "$tmp/dex" \
  "$tmp/classes/af/footsalhub/app/DemoStateInstrumentation.class"
"$tools/aapt2" link -I "$platform" --manifest tests/native/AndroidManifest.xml -o "$tmp/checks.apk"
(cd "$tmp/dex" && zip -q -j "$tmp/checks.apk" classes.dex)
"$tools/zipalign" -p -f 4 "$tmp/checks.apk" "$tmp/aligned.apk"
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --key-pass pass:android --out "$tmp/signed.apk" "$tmp/aligned.apk"
cert() {
  "$tools/apksigner" verify --print-certs "$1" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p'
}
expected="$(cert "$demo")"
[[ -n "$expected" && "$expected" == "$(cert "$tmp/signed.apk")" ]] || { echo "Demo and test APK use different certificates"; exit 2; }
mv "$tmp/signed.apk" build/FootsalHub-demo-checks.apk
echo "APK: $PWD/build/FootsalHub-demo-checks.apk"
