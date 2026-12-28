#!/bin/sh
# Read-only detection, except private temporary files in /tmp.
set -eu
umask 077
D=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
[ -f "$D/schema.sql" ] || D="$D/../files/usr/lib/client-history"
T=$(mktemp -d /tmp/ch-probe.XXXXXX)
trap 'rm -rf "$T"' EXIT HUP INT TERM
sh "$D/snapshot" > "$T/snapshot.sql"
head -n 1 "$T/snapshot.sql"
if ! grep -q '^-- backend GL' "$T/snapshot.sql"; then
 logread > "$T/log"
 ucode "$D/log-events.uc" "$T/log" > "$T/events.sql"
 echo "Historical events detected: $(grep -c 'INSERT OR IGNORE INTO wifi_events' "$T/events.sql" || true)"
fi
grep -q '^COMMIT;' "$T/snapshot.sql"
echo "Reported online: $(grep -c 'INSERT OR IGNORE INTO sessions' "$T/snapshot.sql" || true)"
if command -v sqlite3 >/dev/null; then
 sqlite3 -bail "$T/test.db" < "$D/schema.sql"
 [ ! -f "$T/events.sql" ] || sqlite3 -bail "$T/test.db" < "$T/events.sql"
 sqlite3 -bail "$T/test.db" < "$T/snapshot.sql"
 sqlite3 -readonly -header -column "$T/test.db" 'SELECT name,ip,iface FROM devices;'
 echo "Integrity: $(sqlite3 -readonly "$T/test.db" 'PRAGMA integrity_check;')"
else
 echo 'SQLite CLI not installed; SQL execution skipped.'
fi
echo 'Probe complete. No persistent configuration or database changed.'
