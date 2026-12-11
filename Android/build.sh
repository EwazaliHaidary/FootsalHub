#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?`ANDROID_HOME` must point to the Android SDK}"
tools="$ANDROID_HOME/build-tools/35.0.0"
jar="$ANDROID_HOME/platforms/android-35/android.jar"
[[ -f "$jar" && -x "$tools/aapt2" ]] || { echo "Install platforms;android-35 and build-tools;35.0.0"; exit 2; }
out="$PWD/build"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
demo=0
variant="test"
if [[ "${1:-}" == "--demo" ]]; then
  origin="https://footsalhub-demo.invalid"
  demo=1
  variant="demo"
elif [[ "${1:-}" == "--connect" ]]; then
  origin=""
  variant="connect"
else
  origin="${1:-}"
  [[ "$origin" =~ ^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]+)?$ ]] || {
    echo 'Pass --demo, --connect, or an HTTPS origin such as https://your-domain.example (no trailing slash).'; exit 2;
  }
fi
mkdir -p "$out" "$tmp/classes" "$tmp/dex"
printf 'package af.footsalhub.app; final class AppConfig { static final String ORIGIN = "%s"; static final boolean DEMO = %s; }\n' \
  "$origin" "$([[ "$demo" == 1 ]] && echo true || echo false)" > "$tmp/AppConfig.java"
(cd ../Front-end && VITE_FH_DEMO="$demo" npm run build -- --mode android --outDir "$tmp/assets")
"$tools/aapt2" compile --dir res -o "$tmp/resources.zip"
manifest_package="af.footsalhub.app"
manifest_label="فوتسال هاب"
if [[ "$variant" == demo ]]; then
  manifest_package="af.footsalhub.demo"
  manifest_label="فوتسال هاب نمایشی"
elif [[ "$variant" == connect ]]; then
  manifest_package="af.footsalhub.connect"
  manifest_label="فوتسال هاب متصل"
fi
sed "s/android:label=\"فوتسال هاب\"/android:label=\"$manifest_label\"/" AndroidManifest.xml > "$tmp/AndroidManifest.xml"
"$tools/aapt2" link --rename-manifest-package "$manifest_package" -I "$jar" --manifest "$tmp/AndroidManifest.xml" -A "$tmp/assets" -o "$tmp/app.apk" "$tmp/resources.zip"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$jar" -d "$tmp/classes" "$tmp/AppConfig.java" src/af/footsalhub/app/*.java
"$tools/d8" --lib "$jar" --min-api 26 --output "$tmp/dex" "$tmp"/classes/af/footsalhub/app/*.class
(cd "$tmp/dex" && zip -q -j "$tmp/app.apk" classes.dex)
"$tools/zipalign" -p -f 4 "$tmp/app.apk" "$tmp/aligned.apk"
keystore="${FH_TEST_KEYSTORE:-$out/test-signing.jks}"
if [[ ! -f "$keystore" ]]; then
  keytool -genkeypair -keystore "$keystore" -alias footsal-test -storepass android -keypass android \
    -dname "CN=FootsalHub Test Only" -keyalg RSA -keysize 2048 -validity 3650 >/dev/null
fi
target="$out/FootsalHub-$variant.apk"
"$tools/apksigner" sign --ks "$keystore" --ks-pass pass:android --key-pass pass:android --out "$target" "$tmp/aligned.apk"
"$tools/apksigner" verify "$target"
printf 'APK: %s\n' "$target"
