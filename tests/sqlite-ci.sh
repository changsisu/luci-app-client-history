#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fsSL --retry 3 https://www.sqlite.org/2026/sqlite-tools-linux-x64-3530100.zip -o "$work/tools.zip"
echo "fcd5e9da0f8852087025e3cc8175c2fc64a1ae7ec600fa422b8c4dda2e692a1d  $work/tools.zip" | sha256sum -c -
unzip -q "$work/tools.zip" sqlite3 -d "$work"
export PATH="$work:$PATH"
[[ $(sqlite3 --version) == '3.53.1 '* ]]
sh tests/storage.sh
python3 tests/service.py
