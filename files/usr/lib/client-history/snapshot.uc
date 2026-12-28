import { connect } from 'ubus';
import { readfile, open, glob, stat, popen } from 'fs';
let c = connect(null, 5);
if (!c) exit(1);
let clients = {}, leases = {}, wireless = {};
let macPattern = /^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}$/;
for (let line in split(readfile('/tmp/dhcp.leases') || '', '\n')) {
 let f = match(line, /^[0-9]+[ \t]+([0-9A-Fa-f:]+)[ \t]+([^ \t]+)[ \t]+([^ \t]+)/);
 if (f) leases[uc(f[1])] = f;
}
function add(mac, iface, ip) {
 let m = uc(mac), l = leases[m];
 if (clients[m] && clients[m].online) return;
 clients[m] = {online:true, name:l && l[3] != '*' ? l[3] : '',
  ip:ip || (l ? l[2] : ''), iface:iface, online_time:0};
}
function vendor() {
 let v = c.call('gl-clients','list',{});
 if (type(v) != 'object' || type(v.clients) != 'object') return false;
 for (let m in v.clients)
  if (!match(m,macPattern) || type(v.clients[m]) != 'object' || type(v.clients[m].online) != 'bool') return false;
 for (let m in v.clients) clients[uc(m)] = v.clients[m];
 return true;
}
function stations(iface) {
 let h = c.call('hostapd.' + iface, 'get_clients', {});
 if (type(h) == 'object' && type(h.clients) == 'object') {
  for (let m in h.clients) {
   let d = h.clients[m];
   if (!match(m,macPattern) || type(d.assoc) != 'bool' || type(d.authorized) != 'bool') exit(1);
   if (d.assoc && d.authorized) add(m,iface);
  }
  return;
 }
 let a = c.call('iwinfo','assoclist',{device:iface});
 if (type(a) != 'object' || type(a.results) != 'array') exit(1);
 for (let d in a.results) {
  if (type(d.mac) != 'string' || !match(d.mac,macPattern) || type(d.authorized) != 'bool') exit(1);
  if (d.authorized) add(d.mac,iface);
 }
}
let gl = vendor();
for (let i=2; i<length(ARGV); i++) {
 wireless[ARGV[i]] = true;
 if (!gl) stations(ARGV[i]);
}
// Read the LAN bridge's Linux __fdb_entry records. The low and high
// port bytes are separate. Ignore local addresses and radio ports.
let sys = '/sys/class/net/';
function ethernet(dev) {
 let path = sys + dev;
 return !wireless[dev] && !stat(path+'/phy80211') && !stat(path+'/wireless') &&
  !match(dev,/^(wlan|wl[0-9]|phy|ath|ra[0-9]|rai|rax|apcli|wwan|tun|tap|vpn|wg|mesh|bat|veth|gre|wan)/) &&
  trim(readfile(path+'/type') || '') == '1';
}
function wired() {
 let lan = c.call('network.interface.lan','status', {});
 let dev = lan && (lan.device || lan.l3_device) || 'br-lan';
 if (type(dev) != "string" || !match(dev,/^[A-Za-z0-9_-]+(\.[0-9]+)?$/)) return false;
 if (!stat(sys+dev+'/bridge')) {
  if (!lan || !lan.up || !ethernet(dev)) return false;
  let neighbors = c.call('network.device','status',{name:dev});
  if (!neighbors || !neighbors.up) return false;
  // Direct Ethernet LAN without a bridge. Only confirmed IPv4 neighbors.
  let p = popen('ip -4 neigh show dev '+dev);
  if (!p) return false;
  let lines = p.read('all') || '';
  if (p.close() != 0) return false;
  for (let line in split(lines,'\n')) {
   let a = match(line,/^([0-9.]+) +.*lladdr +([0-9A-Fa-f:]+) +REACHABLE$/);
   if (a && match(a[2],macPattern)) add(a[2],'Wired / '+dev,a[1]);
  }
  return true;
 }
 let ports = {};
 for (let path in glob(sys+dev+'/brif/*')) {
  let name = pop(split(path,'/'));
  if (!ethernet(name)) continue;
  let id = int(trim(readfile(path+'/port_no') || ''),16);
  if (id > 0) ports[id] = name;
 }
 if (!length(ports)) return false;
 let f = open(sys+dev+'/brforward','r');
 if (!f) exit(1);
 f.error(); // Clear earlier optional sysfs lookup errors.
 let data;
 while ((data = f.read(4096))) {
  if (length(data)%16) exit(1);
  for (let j=0;j<length(data);j+=16) {
   let port = ports[ord(data,j+6)+256*ord(data,j+12)];
   if (!port || ord(data,j+7) || (ord(data,j)&1)) continue;
   let mac = sprintf('%02X:%02X:%02X:%02X:%02X:%02X',ord(data,j),ord(data,j+1),ord(data,j+2),ord(data,j+3),ord(data,j+4),ord(data,j+5));
   if (mac != '00:00:00:00:00:00') add(mac,'Wired / '+port);
  }
 }
 let ok = !f.error();
 f.close();
 if (!ok) exit(1);
 return true;
}
let hasWire = wired();
let hasAP = length(ARGV)>2;
if (!gl && !hasAP && !hasWire) { warn("No usable GL, AP or LAN data source\n"); exit(1); }
let r = {clients:clients};
print('-- backend ',gl?'GL.iNet':hasAP?'OpenWrt Wi-Fi':'OpenWrt',hasWire?' + Ethernet':'','\n');
function q(v) { return "'" + replace(type(v) == 'string' ? v : '', /'/g, "''") + "'"; }
let now = time();
if (now < 1704067200) exit(1);
let rows = [];
for (let mac in r.clients) {
 let d = r.clients[mac];
 if (type(d) != 'object' || type(d.online) != 'bool' || !match(mac,/^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}$/)) exit(1);
 push(rows, [uc(mac),d]);
}
let last = int(ARGV[1]) || 0;
if (last > now) last = 0;
let checkpoint = int(now/300) != int(last/300);
print('BEGIN IMMEDIATE;\nCREATE TEMP TABLE seen(mac TEXT PRIMARY KEY);\n');
if (last && now-last>180)
 print("UPDATE sessions SET last_seen=max(last_seen,",last,"),ended=max(last_seen,",last,"),reason='observation gap' WHERE ended IS NULL;\n");
for (let row in rows) {
 let m=q(row[0]), d=row[1], t=type(d.online_time)=='int' && d.online_time>0 && d.online_time<=now ? d.online_time : 0;
 print('INSERT INTO devices VALUES(',m,',',q(d.name),',',q(d.ip),',',q(d.iface),',',t,',',now,') ON CONFLICT(mac) DO UPDATE SET name=CASE WHEN excluded.name=\'\' THEN devices.name ELSE excluded.name END,ip=CASE WHEN excluded.ip=\'\' THEN devices.ip ELSE excluded.ip END,iface=excluded.iface,native_time=excluded.native_time WHERE (excluded.name<>\'\' AND name IS NOT excluded.name) OR (excluded.ip<>\'\' AND ip IS NOT excluded.ip) OR iface IS NOT excluded.iface OR (',checkpoint?1:0,' AND native_time IS NOT excluded.native_time);\n');
 if (d.online) {
  print('INSERT INTO seen VALUES(',m,');\n');
  print('INSERT OR IGNORE INTO sessions(mac,start,last_seen) VALUES(',m,',',now,',',now,');\n');
 }
}
// A partial fallback must not mark unobservable interfaces offline.
let scope = gl ? '1' : "(iface LIKE 'Wired / %' AND " + (hasWire?1:0) + ") OR (iface NOT LIKE 'Wired / %' AND " + (hasAP?1:0) + ")";
print("UPDATE sessions SET last_seen=max(last_seen,",last,"),ended=max(last_seen,",last,"),reason='not reported online' WHERE ended IS NULL AND mac NOT IN (SELECT mac FROM seen) AND mac IN (SELECT mac FROM devices WHERE ",scope,");\n");
if (checkpoint)
 print('UPDATE sessions SET last_seen=',now,' WHERE ended IS NULL AND mac IN (SELECT mac FROM seen);\n');
print('DELETE FROM wifi_events WHERE seen<',now,'-(SELECT retention*86400 FROM settings WHERE id=1);\n');
print('DELETE FROM sessions WHERE ended IS NOT NULL AND ended<',now,'-(SELECT retention*86400 FROM settings WHERE id=1);\nDELETE FROM observations WHERE seen<',now,'-(SELECT retention*86400 FROM settings WHERE id=1);\nCOMMIT;\n');
