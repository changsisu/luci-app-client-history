#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/root"
tar xOf dist/*.ipk ./data.tar.gz | tar xzf - -C "$work/root"
gzip -d "$work/root/usr/lib/client-history/gl-view.js.gz"
curl -fsSL --retry 3 https://cdn.jsdelivr.net/npm/vue@2.7.16/dist/vue.runtime.min.js -o "$work/vue.js"
echo "c403020f02111ef6dde6088c72e4baf584adb5b408a562bef1413e1f53e0b899  $work/vue.js" | sha256sum -c -
python3 -m venv "$work/venv"
"$work/venv/bin/pip" install -q playwright==1.55.0
"$work/venv/bin/python" tests/browser.py "$work/root" "$work/vue.js"
