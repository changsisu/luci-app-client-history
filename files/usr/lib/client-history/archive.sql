-- Attribute each completed session to its last observed local date.
BEGIN IMMEDIATE;
CREATE TEMP TABLE aged AS SELECT mac,date(last_seen,'unixepoch','localtime') period,
 sum(max(0,last_seen-start)) seconds,count(*) n FROM sessions
 WHERE ended IS NOT NULL AND ended<CAST(strftime('%s','now') AS INTEGER)-(SELECT detail*86400 FROM policy WHERE detail>0)
 GROUP BY 1,2;
INSERT INTO archive SELECT * FROM aged WHERE true
 ON CONFLICT(mac,period) DO UPDATE SET seconds=seconds+excluded.seconds,count=count+excluded.count;
DELETE FROM sessions WHERE ended IS NOT NULL AND ended<CAST(strftime('%s','now') AS INTEGER)-(SELECT detail*86400 FROM policy WHERE detail>0);
DELETE FROM observations WHERE seen<CAST(strftime('%s','now') AS INTEGER)-(SELECT detail*86400 FROM policy WHERE detail>0);
DELETE FROM wifi_events WHERE seen<CAST(strftime('%s','now') AS INTEGER)-(SELECT detail*86400 FROM policy WHERE detail>0);
INSERT INTO archive SELECT mac,substr(period,1,7),sum(seconds),sum(count) FROM archive
 WHERE length(period)=10 AND period<date('now','localtime','-365 days') GROUP BY 1,2
 ON CONFLICT(mac,period) DO UPDATE SET seconds=seconds+excluded.seconds,count=count+excluded.count;
DELETE FROM archive WHERE length(period)=10 AND period<date('now','localtime','-365 days');
DELETE FROM archive WHERE period<substr(date('now','localtime','-'||(SELECT retention FROM settings)||' days'),1,length(period));
DROP TABLE aged;
COMMIT;
