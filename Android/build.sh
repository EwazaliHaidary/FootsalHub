#!/usr/bin/env bash
set -euo pipefail
caller_dir="$PWD"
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
# Interpret paths supplied by the caller before switching to Android/.
keystore="${FH_TEST_KEYSTORE:-$out/test-signing.jks}"
previous="${FH_PREVIOUS_APK:-}"
[[ "$keystore" == /* ]] || keystore="$caller_dir/$keystore"
[[ -z "$previous" || "$previous" == /* ]] || previous="$caller_dir/$previous"
if [[ ! -f "$keystore" && ( -n "${FH_TEST_KEYSTORE:-}" || -n "$previous" ) ]]; then
  echo 'An existing test signing key is required; refusing to create a replacement.' >&2
  exit 2
fi
if [[ -n "$previous" && ! -f "$previous" ]]; then
  echo 'FH_PREVIOUS_APK must point to the previous APK of the same variant.' >&2
  exit 2
fi

mkdir -p "$out" "$tmp/classes" "$tmp/dex"
printf 'package af.footsalhub.app; final class AppConfig { static final String ORIGIN = "%s"; static final boolean DEMO = %s; }\n' \
  "$origin" "$([[ "$demo" == 1 ]] && echo true || echo false)" > "$tmp/AppConfig.java"
(cd ../Front-end && VITE_FH_DEMO="$demo" npm run build -- --mode android --outDir "$tmp/assets")
if [[ "$demo" == 1 ]]; then cp demo/ledger.sql "$tmp/assets/demo-ledger.sql"; fi
"$tools/aapt2" compile --dir res -o "$tmp/resources.zip"
manifest_package="af.footsalhub.app"
manifest_label="فوتسال هاب"
if [[ "$variant" == demo ]]; then
  manifest_package="af.footsalhub.offlinedemo"
  manifest_label="فوتسال هاب آفلاین آزمایشی"
elif [[ "$variant" == connect ]]; then
  manifest_package="af.footsalhub.connect"
  manifest_label="فوتسال هاب متصل"
fi
sed "s/android:label=\"فوتسال هاب\"/android:label=\"$manifest_label\"/" AndroidManifest.xml > "$tmp/AndroidManifest.xml"
if [[ "$demo" == 1 ]]; then
  sed -i '/android.permission.INTERNET/d; s/android:versionCode="6" android:versionName="0.4.2"/android:versionCode="10" android:versionName="0.5.3"/' "$tmp/AndroidManifest.xml"
fi
"$tools/aapt2" link --rename-manifest-package "$manifest_package" -I "$jar" --manifest "$tmp/AndroidManifest.xml" -A "$tmp/assets" -o "$tmp/app.apk" "$tmp/resources.zip"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$jar" -d "$tmp/classes" "$tmp/AppConfig.java" src/af/footsalhub/app/*.java
"$tools/d8" --lib "$jar" --min-api 26 --output "$tmp/dex" "$tmp"/classes/af/footsalhub/app/*.class
(cd "$tmp/dex" && zip -q -j "$tmp/app.apk" classes.dex)
"$tools/zipalign" -p -f 4 "$tmp/app.apk" "$tmp/aligned.apk"
if [[ ! -f "$keystore" ]]; then
  keytool -genkeypair -keystore "$keystore" -alias footsal-test -storepass android -keypass android \
    -dname "CN=FootsalHub Test Only" -keyalg RSA -keysize 2048 -validity 3650 >/dev/null
fi
candidate="$tmp/signed.apk"
"$tools/apksigner" sign --ks "$keystore" --ks-pass pass:android --key-pass pass:android --out "$candidate" "$tmp/aligned.apk"
"$tools/apksigner" verify "$candidate"

if [[ -n "$previous" ]]; then
  package_and_code() {
    "$tools/aapt2" dump badging "$1" | sed -n "s/^package: name='\([^']*\)' versionCode='\([0-9][0-9]*\)'.*/\1 \2/p"
  }
  signer_digest() {
    "$tools/apksigner" verify --print-certs "$1" | sed -n 's/^Signer #[0-9][0-9]* certificate SHA-256 digest: //p'
  }
  prev_meta="$(package_and_code "$previous")"
  next_meta="$(package_and_code "$candidate")"
  read -r prev_package prev_code <<< "$prev_meta"
  read -r next_package next_code <<< "$next_meta"
  if [[ -z "$prev_package" || "$prev_package" != "$next_package" ]]; then
    echo 'Previous and candidate APKs have different or missing package IDs.' >&2
    exit 2
  fi
  if [[ ! "$prev_code" =~ ^[0-9]+$ || ! "$next_code" =~ ^[0-9]+$ ]] || (( next_code <= prev_code )); then
    echo 'The candidate APK versionCode must be greater than the previous APK versionCode.' >&2
    exit 2
  fi
  prev_signer="$(signer_digest "$previous")"
  next_signer="$(signer_digest "$candidate")"
  if [[ -z "$prev_signer" || "$prev_signer" != "$next_signer" ]]; then
    echo 'APK signing certificates differ; not publishing a candidate update.' >&2
    exit 2
  fi
  printf 'Upgrade metadata matches: %s (%s -> %s)\n' "$next_package" "$prev_code" "$next_code"
fi

target="$out/FootsalHub-$variant.apk"
mv "$candidate" "$target"
printf 'APK: %s\n' "$target"
