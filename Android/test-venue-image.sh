#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
javac -encoding UTF-8 -d "$tmp" src/af/footsalhub/app/VenueImagePolicy.java tests/VenueImagePolicyTest.java
java -cp "$tmp" af.footsalhub.app.VenueImagePolicyTest
