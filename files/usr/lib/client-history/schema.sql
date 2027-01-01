CREATE TABLE IF NOT EXISTS devices(mac TEXT PRIMARY KEY,name TEXT,ip TEXT,iface TEXT,native_time INTEGER,known_since INTEGER);
CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY,mac TEXT NOT NULL,start INTEGER NOT NULL,last_seen INTEGER NOT NULL,ended INTEGER,reason TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS one_open ON sessions(mac) WHERE ended IS NULL;
CREATE INDEX IF NOT EXISTS session_dates ON sessions(start,last_seen);
CREATE TABLE IF NOT EXISTS observations(mac TEXT NOT NULL,seen INTEGER NOT NULL,name TEXT,ip TEXT,iface TEXT,rx INTEGER,tx INTEGER,PRIMARY KEY(mac,seen));
CREATE INDEX IF NOT EXISTS observation_dates ON observations(seen);
CREATE TABLE IF NOT EXISTS aliases(mac TEXT PRIMARY KEY,alias TEXT);
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),interval INTEGER NOT NULL DEFAULT 15,retention INTEGER NOT NULL DEFAULT 365);
INSERT OR IGNORE INTO settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS wifi_events(mac TEXT NOT NULL,seen INTEGER NOT NULL,iface TEXT NOT NULL,event TEXT NOT NULL,PRIMARY KEY(mac,seen,iface,event));
CREATE INDEX IF NOT EXISTS wifi_event_dates ON wifi_events(seen);
CREATE TABLE IF NOT EXISTS session_detail(
 sid INTEGER PRIMARY KEY, iface TEXT, ip TEXT, source TEXT, state TEXT, missing INTEGER
);
CREATE TRIGGER IF NOT EXISTS expire_detail AFTER DELETE ON sessions
 BEGIN DELETE FROM session_detail WHERE sid=OLD.id; END;
CREATE INDEX IF NOT EXISTS session_mac ON sessions(mac,start);
CREATE TABLE IF NOT EXISTS local_aliases(mac TEXT PRIMARY KEY,alias TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS session_changes(
 sid INTEGER NOT NULL, seen INTEGER NOT NULL, previous TEXT, current TEXT,
 PRIMARY KEY(sid,seen)
);
CREATE TRIGGER IF NOT EXISTS expire_changes AFTER DELETE ON sessions
 BEGIN DELETE FROM session_changes WHERE sid=OLD.id; END;
-- Live station data is refreshed per poll and excluded from flash checkpoints.
CREATE TABLE IF NOT EXISTS association(mac TEXT PRIMARY KEY,since INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS profiles(mac TEXT PRIMARY KEY, icon TEXT NOT NULL, category TEXT NOT NULL, favourite INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS policy(
 id INTEGER PRIMARY KEY CHECK(id=1),
 power TEXT NOT NULL CHECK(power IN ('auto','performance','balanced','battery','custom')),
 poll INTEGER NOT NULL CHECK(poll BETWEEN 5 AND 60),
 flush INTEGER NOT NULL CHECK(flush BETWEEN 5 AND 60),
 idle INTEGER NOT NULL CHECK(idle BETWEEN 0 AND 120),
 detail INTEGER NOT NULL CHECK(detail IN (0,30,90)),
 schedule TEXT NOT NULL CHECK(schedule IN ('off','daily','weekly'))
);
CREATE TABLE IF NOT EXISTS archive(mac TEXT NOT NULL,period TEXT NOT NULL,seconds INTEGER NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(mac,period));
CREATE TABLE IF NOT EXISTS traffic(
 client TEXT NOT NULL,day INTEGER NOT NULL,source TEXT NOT NULL,
 rx INTEGER NOT NULL CHECK(rx>=0),tx INTEGER NOT NULL CHECK(tx>=0),PRIMARY KEY(client,day,source)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS traffic_day ON traffic(day);
CREATE TABLE IF NOT EXISTS billing(id INTEGER PRIMARY KEY CHECK(id=1),start_day INTEGER NOT NULL CHECK(start_day BETWEEN 1 AND 31),cell TEXT NOT NULL CHECK(length(cell) BETWEEN 1 AND 15 AND cell NOT GLOB '*[^a-zA-Z0-9_.-]*'));
INSERT OR IGNORE INTO billing VALUES(1,1,'auto');
-- Not checkpointed or exported. The first poll after a cold start is a baseline.
CREATE TABLE IF NOT EXISTS meter_base(client TEXT PRIMARY KEY,source TEXT,rx INTEGER,tx INTEGER,gen INTEGER,seen INTEGER,day INTEGER);
PRAGMA user_version=10;
