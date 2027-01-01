#!/bin/sh
set -eu
base=$(mktemp -d)
trap 'rm -rf "$base"' EXIT
LIB=$PWD/files/usr/lib/client-history
mkdir "$base/config"
sed -e "s|^LIB=.*|LIB=$LIB|" -e "s|^RUN=.*|RUN=$base/tmp|" -e "s|^INTERNAL=.*|INTERNAL=$base/flash|" "$LIB/storage" > "$base/lib"
uci() { return 1; }
logger() { :; }
. "$base/lib"
# Simulate a 0.5 installation with a closed session.
mkdir "$DIR"
sed '/CREATE TABLE IF NOT EXISTS session_detail/,$d' "$LIB/schema.sql" | sqlite3 "$DISK"
sqlite3 "$DISK" "INSERT INTO sessions VALUES(1,'A',1,2,2,'old');"
prepare upgrade
valid "$DIR/previous.db"
prepare start
# A successful CLI exit alone does not confirm that SQLite consumed stdin.
if ( sqlite3() { cat >/dev/null; echo 2048; }; write_db <<'SQL'
SELECT 1;
SQL
); then exit 1; fi
write_db <<'SQL'
BEGIN IMMEDIATE;
INSERT INTO devices VALUES('A','test','','lan1',0,1);
COMMIT;
SQL
[ "$(sqlite3 "$DB" 'SELECT count(*) FROM devices')" = 1 ]
write_db "INSERT INTO sessions VALUES(2,'A',4,5,NULL,NULL); INSERT INTO session_detail VALUES(2,'lan1','192.168.8.10','lan','online',NULL);"
[ "$(sqlite3 "$DISK" 'SELECT count(*) FROM sessions')" = 1 ]
write_db "INSERT INTO traffic VALUES('CELL',1800000000,'Cellular wwan0',3000000000,8); INSERT INTO meter_base VALUES('CELL','Cellular wwan0',3000000000,8,1,1800000010,1800000000); UPDATE billing SET start_day=31;"
checkpoint
[ "$(sqlite3 "$DISK" 'SELECT rx FROM traffic;')" = 3000000000 ]
[ "$(sqlite3 "$DISK" 'SELECT count(*) FROM meter_base;')" = 0 ]
[ "$(sqlite3 "$DISK" 'SELECT start_day FROM billing;')" = 31 ]
[ "$(sqlite3 "$DISK" 'SELECT count(*) FROM sessions')" = 2 ]
before=$(sha256sum "$DISK")
checkpoint
[ "$before" = "$(sha256sum "$DISK")" ]
write_db "UPDATE sessions SET ended=last_seen WHERE id=2; INSERT INTO sessions VALUES(3,'A',6,7,NULL,NULL); DELETE FROM sessions WHERE id=1;"
checkpoint
[ "$(sqlite3 "$DISK" 'SELECT group_concat(id) FROM (SELECT id FROM sessions ORDER BY id)')" = 2,3 ]
rotate
rotate
valid "$DIR/older.db"
echo invalid > "$DISK"
echo invalid > "$DIR/previous.db"
rm -f "$DB"
prepare start
[ -f "$RUN/recovery" ] && valid "$DISK"
[ "$(sqlite3 "$DB" 'SELECT max(id) FROM sessions')" = 3 ]
[ "$(cat "$DIR"/damaged-*.db)" = invalid ]
if ( LIMIT=30; write_db "INSERT INTO aliases VALUES('fail',zeroblob(900000));" 2>/dev/null ); then exit 1; fi
if ( free_kb() { echo 1; }; checkpoint ); then exit 1; fi
( MODE=usb; MOUNT=/mnt/no-such-device; DIR=$MOUNT/client-history; DISK=$DIR/history.db; RUN=$base/usb; DB=$RUN/live.db; prepare start; test -f "$RUN/detached"; if checkpoint; then exit 1; fi )
( MODE=ram; DIR=$RUN; prepare start; checkpoint; [ "$(sqlite3 "$DB" 'SELECT count(*) FROM sessions')" = 0 ] )
echo 'PASS: upgrade, buffered changes, no-op sync, session replacement, recovery, limits, USB and RAM'
