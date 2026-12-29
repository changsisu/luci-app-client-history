#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
test_ref() {
  local ref=$1 dir=$work/$1
  mkdir "$dir"
  curl -fsSL --retry 3 "https://codeload.github.com/jow-/ucode/tar.gz/$ref" -o "$dir/src.tgz"
  echo "$2  $dir/src.tgz" | sha256sum -c -
  tar -xf "$dir/src.tgz" --strip-components=1 -C "$dir"
  cmake -S "$dir" -B "$dir/build" -DCMAKE_BUILD_TYPE=Release
  cmake --build "$dir/build" --target ucode fs_lib -j2
  cat > "$dir/run" <<RUN
#!/bin/sh
export LD_LIBRARY_PATH="$dir/build"
exec "$dir/build/ucode" -L "$dir/build/*.so" "\$@"
RUN
  chmod +x "$dir/run"
  UCODE="$dir/run" python3 tests/collector.py
  UCODE="$dir/run" python3 tests/recovery.py
}
test_ref 1a8a0bcf e0619ff60184ececdaea62f2d0157a3cb515c7e82e4ed61d6e0cddced7ef33de
test_ref b885dd0f 1aac7b54eca2685f45b4640cbd3660f0da131395755ff416d6e0cecbf28801d4
