#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
temp="$(mktemp -d)"
trap 'rm -rf -- "$temp"' EXIT
javac -encoding UTF-8 -d "$temp" src/af/footsalhub/app/PendingReceipt.java tests/PendingReceiptTest.java
java -cp "$temp" af.footsalhub.app.PendingReceiptTest
