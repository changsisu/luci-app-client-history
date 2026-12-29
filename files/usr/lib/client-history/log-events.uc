import { readfile } from 'fs';
function q(v) { return "'" + replace(v, /'/g, "''") + "'"; }
let now = time();
if (now < 1704067200) exit(1);
let months = {Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
let raw = readfile(ARGV[0]);
if (type(raw) != 'string') exit(1);
print('BEGIN IMMEDIATE;\n');
for (let line in split(raw, '\n')) {
 let m = match(line,/^[A-Za-z]{3} ([A-Za-z]{3}) +([0-9]{1,2}) ([0-9]{2}):([0-9]{2}):([0-9]{2}) ([0-9]{4}) daemon\.[a-z]+ hostapd: ([A-Za-z0-9_.-]+): AP-STA-(CONNECTED|DISCONNECTED) ([0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5})( |$)/);
 if (!m || !months[m[1]]) continue;
 let t = timelocal({year:+m[6],mon:months[m[1]],mday:+m[2],hour:+m[3],min:+m[4],sec:+m[5],isdst:-1});
 if (!t || t<1704067200 || t>now) continue;
 print('INSERT OR IGNORE INTO devices(mac,name,ip,iface,native_time,known_since) SELECT ',q(uc(m[9])),',\'\',\'\',',q(m[7]),',0,',t,' WHERE ',t,'>=',now,'-(SELECT min(retention,coalesce((SELECT detail FROM policy WHERE detail>0),retention))*86400 FROM settings WHERE id=1);\n');
 print('INSERT OR IGNORE INTO wifi_events SELECT ',q(uc(m[9])),',',t,',',q(m[7]),',',q(m[8]),' WHERE ',t,'>=',now,'-(SELECT min(retention,coalesce((SELECT detail FROM policy WHERE detail>0),retention))*86400 FROM settings WHERE id=1);\n');
}
print('COMMIT;\n');
