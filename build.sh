#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export LC_ALL=C
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p dist
field() { sed -n "s/^$1: //p" control; }
name=$(field Package)
version=$(field Version)
release=${version##*-}
upstream=${version%-*}
av="$upstream-r$release"
ipk="dist/${name}_${version}_all.ipk"
apk="dist/$name-$av.apk"
# Normalize modes even after a ZIP download or a Windows checkout.
cp -R files "$work/root"
root=$work/root
python3 ui/bundle.py "$root"
find "$root" -type d -exec chmod 755 {} +
find "$root" -type f -exec chmod 644 {} +
chmod 755 "$root"/{etc/init.d/client-history,usr/sbin/client-historyd,usr/libexec/rpcd/client-history,usr/lib/client-history/{snapshot,import-logs,import-native,gl-menu}}
for f in scripts/postinst scripts/postrm scripts/prerm files/usr/lib/client-history/storage files/usr/lib/client-history/sql-batch probe/probe.sh; do sh -n "$f"; done
while IFS= read -r -d "" f; do sh -n "$f"; done < <(find "$root" -type f -perm /111 -print0)
node --check "$root"/www/luci-static/resources/view/client-history/history.js
node --check "$root"/usr/lib/client-history/gl-view.js
node tests/view.js
sh tests/storage.sh
sh tests/power.sh
sh -n files/usr/lib/client-history/manage
python3 tests/service.py
bash tests/tag.sh "v$upstream"
if bash tests/tag.sh v999999.0.0 2>/dev/null || bash tests/tag.sh v1-invalid 2>/dev/null; then exit 1; fi
if command -v lua5.1 >/dev/null; then lua5.1 tests/rpc.lua; elif command -v texlua >/dev/null; then texlua tests/rpc.lua; fi
gzip -n -9 "$root"/usr/lib/client-history/gl-view.js
python3 tests/menu.py "$root"
if [[ -n "${UCODE:-}" ]] || command -v ucode >/dev/null; then python3 tests/collector.py; fi
python3 - "$root" <<'PY'
import json, sqlite3, sys, pathlib
root = pathlib.Path(sys.argv[1])
for f in root.rglob('*.json'):
    json.loads(f.read_text())
db = sqlite3.connect(':memory:')
sql = (root/'usr/lib/client-history/schema.sql').read_text()
db.executescript(sql)
db.executescript(sql)
assert db.execute('pragma integrity_check').fetchone() == ('ok',)
assert db.execute('select * from settings').fetchall() == [(1,15,365)]
PY
mkdir "$work/ctrl"
cp control scripts/conffiles scripts/{postinst,prerm,postrm} "$work/ctrl/"
chmod 755 "$work/ctrl"/{postinst,prerm,postrm}
printf '2.0\n' > "$work/debian-binary"
pack() { tar --owner=0 --group=0 --numeric-owner --sort=name -czf "$@"; }
pack "$work/control.tar.gz" -C "$work/ctrl" .
pack "$work/data.tar.gz" -C "$root" .
pack "$ipk" -C "$work" ./debian-binary ./control.tar.gz ./data.tar.gz
mkdir "$work/check"
tar xOf "$ipk" ./data.tar.gz | tar xzf - -C "$work/check"
diff -r "$root" "$work/check"
# Use the same host tool as OpenWrt's package-pack.mk.
archive=openwrt-imagebuilder-25.12.0-x86-64.Linux-x86_64.tar.zst
digest=9e37b624ee695cd19606ae9f1f4a34bdf5146e352289babe815c32d896035104
verify_archive() { echo "$digest  $source_file" | sha256sum -c -; }
if [[ -n ${IMAGEBUILDER_ARCHIVE:-} ]]; then
  source_file=$IMAGEBUILDER_ARCHIVE
  verify_archive
else
  source_file=$work/imagebuilder.tar.zst
  for base in https://downloads.openwrt.org https://mirrors.cicku.me/openwrt; do
    echo "Downloading OpenWrt Image Builder from $base"
    if curl -fsSL --connect-timeout 15 --max-time 100 --speed-time 30 --speed-limit 32768 \
        "$base/releases/25.12.0/targets/x86/64/$archive" -o "$source_file" && verify_archive; then
      break
    fi
    rm -f "$source_file"
  done
  [[ -f "$source_file" ]] || { echo 'No verified Image Builder available' >&2; exit 1; }
fi
tar -xf "$source_file" -C "$work" --strip-components=1
h=$work/staging_dir/host
deps="$(field Depends | tr -d ',') luci-base iw rpcd-mod-iwinfo"
"$h/bin/fakeroot" -l "$h/lib/libfakeroot.so" -f "$h/bin/faked" \
  "$h/bin/apk" mkpkg \
  -I "name:$name" -I "version:$av" -I arch:noarch -I "depends:$deps" \
  -I "description:$(field Description)" -I "maintainer:$(field Maintainer)" \
  -s post-install:scripts/postinst -s post-upgrade:scripts/postinst \
  -s pre-upgrade:scripts/prerm -s pre-deinstall:scripts/prerm -s post-deinstall:scripts/postrm -F "$root" -o "$apk"
"$h/bin/apk" verify --allow-untrusted "$apk"
"$h/bin/apk" adbdump "$apk" > "$work/meta"
grep -Fx "  arch: noarch" "$work/meta"
grep -Fx "  version: $av" "$work/meta"
grep -Fx "  name: $name" "$work/meta"
if grep -E "(user|group): " "$work/meta" | grep -vE ": root$"; then exit 1; fi
for hook in post-install post-upgrade pre-deinstall post-deinstall; do grep -q "^  $hook:" "$work/meta"; done
for dep in $deps; do grep -Fxq "    - $dep" "$work/meta"; done
mkdir "$work/extracted"
"$h/bin/apk" extract --allow-untrusted --no-chown --destination "$work/extracted" "$apk"
diff -r "$root" "$work/extracted"
tar czf "dist/client-history-probe-$upstream.tar.gz" -C probe probe.sh -C ../files/usr/lib/client-history schema.sql snapshot snapshot.uc log-events.uc
(cd dist && sha256sum "${apk##*/}" "${ipk##*/}" "client-history-probe-$upstream.tar.gz" > SHA256SUMS)
