#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
src=src/af/footsalhub/app/WebViewCompatibility.java
floor=$(sed -nE 's/.*MIN_CHROMIUM = ([0-9]+);/\1/p' "$src")
[[ -n "$floor" ]]
grep -Fq "target: \"chrome$floor\"" ../Front-end/vite.config.js
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
javac -encoding UTF-8 -d "$tmp" "$src" tests/WebViewCompatibilityTest.java
java -cp "$tmp" af.footsalhub.app.WebViewCompatibilityTest
