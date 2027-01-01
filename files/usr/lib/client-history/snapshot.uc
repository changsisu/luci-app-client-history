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
let sources = {}, bands = {};
function add(mac, iface, ip, via) {
 let m = uc(mac), l = leases[m];
 if (clients[m] && clients[m].online) return;
 sources[m] = via || 'ap';
 if (bands[iface]) iface += ' / ' + bands[iface];
 clients[m] = {online:true, name:l && l[3] != '*' ? l[3] : '',
  ip:ip || (l ? l[2] : ''), iface:iface, online_time:0};
}
function vendor() {
 let v = c.call('gl-clients','list',{});
 if (type(v) != 'object' || type(v.clients) != 'object') return false;
 for (let m in v.clients)
  if (!match(m,macPattern) || type(v.clients[m]) != 'object' || type(v.clients[m].online) != 'bool') return false;
 for (let m in v.clients) {
  let d = v.clients[m];
  clients[uc(m)] = d;
  sources[uc(m)] = 'gl';
 }
 return true;
}
let uptime = {}, stationBytes = {};
function stationAge(mac, seconds) {
 if (type(seconds)=='int' && seconds>=0 && seconds<315360000)
  uptime[uc(mac)] = seconds;
}
function stationTimes(iface) {
 if (!match(iface,/^[a-zA-Z0-9_.-]+$/)) return;
 let p = popen('iw dev '+iface+' station dump 2>/dev/null');
 if (!p) return;
 let output = p.read('all') || '';
 if (p.close()!=0) return;
 let mac;
 for (let line in split(output,'\n')) {
  let header = match(line,/^Station +([0-9A-Fa-f:]+)/);
  if (header) {
   mac=uc(header[1]);
   if (match(mac,macPattern)) stationBytes[mac]={iface:iface};
  }
  let bytes=match(line,/^\s*(rx|tx) bytes:\s*([0-9]+)/);
  if (mac && bytes && stationBytes[mac]) stationBytes[mac][bytes[1]]=bytes[2];
  let age = match(line,/^\s*connected time:\s*([0-9]+)\s+seconds/);
  if (mac && age && match(mac,macPattern)) stationAge(mac,int(age[1]));
 }
}
function stations(iface) {
 let h = c.call('hostapd.' + iface, 'get_clients', {});
 if (type(h) == 'object' && type(h.clients) == 'object') {
  for (let m in h.clients) {
   let d = h.clients[m];
   if (!match(m,macPattern) || type(d.assoc) != 'bool' || type(d.authorized) != 'bool') exit(1);
   if (d.assoc && d.authorized) { add(m,iface); stationAge(m,d.connected_time); }
  }
  return;
 }
 let a = c.call('iwinfo','assoclist',{device:iface});
 if (type(a) != 'object' || type(a.results) != 'array') exit(1);
 for (let d in a.results) {
  if (type(d.mac) != 'string' || !match(d.mac,macPattern) || type(d.authorized) != 'bool') exit(1);
  if (d.authorized) { add(d.mac,iface); stationAge(d.mac,d.connected_time); }
 }
}
let gl = vendor();
for (let i=2; i<length(ARGV); i++) {
 let parts = split(ARGV[i], ':');
 wireless[parts[0]] = true;
 bands[parts[0]] = parts[1];
 if (!gl) stations(parts[0]);
 stationTimes(parts[0]);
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
 // Neighbor state can confirm recent traffic, not the physical port.
 let neighbors = {}, addresses = {}, readable = false;
 for (let family in ['-4','-6']) {
  let p = popen('ip '+family+' neigh show dev '+dev+' 2>/dev/null');
  if (!p) continue;
  let lines = p.read('all') || '';
  if (p.close() != 0) continue;
  readable = true;
  for (let line in split(lines,'\n')) {
   let a = match(line,/^([0-9A-Fa-f:.]+) +.*lladdr +([0-9A-Fa-f:]+) +.*REACHABLE$/);
   if (!a || !match(a[2],macPattern)) continue;
   let m = uc(a[2]);
   neighbors[m] = neighbors[m] || a[1];
  }
 }
 for (let line in split(readfile('/proc/net/arp') || '', '\n')) {
  let a = match(line,/^([0-9.]+) +\S+ +0x2 +([0-9A-Fa-f:]+) +\S+ +(\S+)/);
  if (a && a[3]==dev && match(a[2],macPattern)) addresses[uc(a[2])]=a[1];
 }
 if (!stat(sys+dev+'/bridge')) {
  if (!lan || !lan.up || !ethernet(dev) || !readable) return false;
  for (let m in neighbors) add(m,'Wired / '+dev,neighbors[m],'lan');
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
   // Linux bridge age is in USER_HZ ticks, native byte order.
   let age = 0;
   for (let k=0;k<4;k++) age = age*256 + ord(data,j+8+(bigEndian?k:3-k));
   if (mac != '00:00:00:00:00:00' && (age <= 6000 || neighbors[mac]))
    add(mac,'Wired / '+port,neighbors[mac] || addresses[mac],'lan');
  }
 }
 let ok = !f.error();
 f.close();
 if (!ok) exit(1);
 return true;
}
let bigEndian = ord(readfile('/proc/self/exe', 6) || '000000', 5) == 2;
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
let startup = getenv('CH_START') || 'normal';
let grace = int(ARGV[0]);
if (!(grace >= 0 && grace <= 3600)) grace = 90;
print('BEGIN IMMEDIATE;\nCREATE TEMP TABLE seen(mac TEXT PRIMARY KEY,iface TEXT,ip TEXT,source TEXT);\n');
print('DELETE FROM association;\n');
if (startup=='cold')
 print("UPDATE sessions SET ended=last_seen,reason='router reboot or cold restore' WHERE ended IS NULL;\n");
else if ((startup=='resume' && !last) || last>now || (last && now-last>180))
 print("UPDATE sessions SET ended=last_seen,reason='observation gap' WHERE ended IS NULL;\n");
for (let row in rows) {
 let m=q(row[0]), d=row[1], t=type(d.online_time)=='int' && d.online_time>0 && d.online_time<=now ? d.online_time : 0;
 print("INSERT INTO devices VALUES(",m,",",q(d.name),",",q(d.ip),",",q(d.iface),",",t,",",now,") ON CONFLICT(mac) DO UPDATE SET name=coalesce(nullif(excluded.name,''),devices.name),ip=coalesce(nullif(excluded.ip,''),devices.ip),iface=coalesce(nullif(excluded.iface,''),devices.iface),native_time=excluded.native_time;\n");
 if (d.online && uptime[row[0]] != null && now-uptime[row[0]]>=1704067200)
  print('INSERT INTO association VALUES(',m,',',now-uptime[row[0]],');\n');
 if (d.online) print('INSERT INTO seen VALUES(',m,',',q(d.iface),',',q(d.ip),',',q(sources[row[0]]),');\n');
}
let coverage = gl ? '1' : "(source='lan' AND "+(hasWire?1:0)+") OR (source='ap' AND "+(hasAP?1:0)+")";
if (startup=='resume')
 print("UPDATE sessions SET ended=last_seen,reason='collector restarted' WHERE ended IS NULL AND (last_seen<",now-180," OR last_seen>",now," OR mac NOT IN (SELECT mac FROM seen));\n");
// A new association on the same AP after the last sighting confirms a reconnect.
print("UPDATE sessions SET ended=last_seen,reason='new association' WHERE ended IS NULL AND id IN (SELECT s.id FROM sessions s JOIN session_detail x ON s.id=x.sid JOIN seen v ON v.mac=s.mac JOIN association a ON a.mac=s.mac WHERE x.iface=v.iface AND a.since>s.last_seen+2);\n");
let changed = " FROM sessions s JOIN session_detail x ON x.sid=s.id JOIN seen v ON s.mac=v.mac WHERE s.ended IS NULL AND v.iface<>x.iface AND v.iface<>'' AND x.iface<>''";
let wifi = "((x.source='ap' AND v.source='ap') OR (x.source='gl' AND v.source='gl' AND (lower(x.iface) GLOB '*ghz*' OR lower(x.iface) GLOB 'wl*' OR lower(x.iface) GLOB 'phy*' OR lower(x.iface) GLOB 'wifi*') AND (lower(v.iface) GLOB '*ghz*' OR lower(v.iface) GLOB 'wl*' OR lower(v.iface) GLOB 'phy*' OR lower(v.iface) GLOB 'wifi*')))";
print("INSERT OR REPLACE INTO session_changes SELECT s.id,",now,",x.iface,v.iface",changed," AND ",wifi,";\n");
print("UPDATE sessions SET ended=last_seen,reason='interface changed' WHERE id IN (SELECT s.id",changed," AND NOT (",wifi,"));\n");
print("INSERT OR IGNORE INTO sessions(mac,start,last_seen) SELECT mac,",now,",",now," FROM seen;\n");
print("UPDATE sessions SET last_seen=",now," WHERE ended IS NULL AND mac IN (SELECT mac FROM seen);\n");
print("INSERT OR REPLACE INTO session_detail SELECT s.id,coalesce(nullif(v.iface,''),x.iface,''),coalesce(nullif(v.ip,''),x.ip,''),v.source,'online',NULL FROM sessions s JOIN seen v ON s.mac=v.mac LEFT JOIN session_detail x ON x.sid=s.id WHERE s.ended IS NULL;\n");
print("UPDATE session_detail SET state=CASE WHEN ",coverage," THEN 'idle' ELSE 'unknown' END,missing=CASE WHEN ",coverage," THEN coalesce(missing,",now,") ELSE NULL END WHERE sid IN (SELECT id FROM sessions WHERE ended IS NULL AND mac NOT IN (SELECT mac FROM seen));\n");
print("UPDATE sessions SET ended=last_seen,reason='disconnect grace elapsed' WHERE ended IS NULL AND id IN (SELECT sid FROM session_detail WHERE state='idle' AND missing<=",now-grace,");\n");
print("UPDATE sessions SET ended=last_seen,reason='coverage lost' WHERE ended IS NULL AND last_seen<",now-3600," AND id IN (SELECT sid FROM session_detail WHERE state='unknown');\n");
// Sample cumulative counters only. Keep the previous reading in tmpfs.
function counter(v) {
 if (type(v)=='string' && match(v,/^[0-9]{1,18}$/)) v=int(v,10);
 return type(v)=='int' && v>=0 ? v : null;
}
function meter() {
 let samples={};
 function put(mac,source,down,up,generation) {
  down=counter(down); up=counter(up);
  if (samples[mac] || down==null || up==null) return;
  samples[mac]=[source,down,up,generation||0];
 }
 if (gl) for (let m,d in clients) {
  if (!d.online) continue;
  put(m,'GL.iNet',d.total_rx,d.total_tx,0);
  put(m,'GL.iNet',d.download_bytes,d.upload_bytes,0);
  put(m,'GL.iNet',d.rx_bytes,d.tx_bytes,0);
  put(m,'GL.iNet',d.rx,d.tx,0);
 }
 if (getenv('CH_NLBW')=='1') {
  let p=popen('timeout 4 nlbw -c csv -g mac -o mac -q 2>/dev/null');
  if (p) {
   let data=p.read('all')||'';
   if (p.close()==0) for(let line in split(data,'\n')) {
    let f=match(line,/^([A-Fa-f0-9:]{17})[\t ,]+[0-9]+[\t ,]+([0-9]+)[\t ,]+[0-9]+[\t ,]+([0-9]+)[\t ,]+[0-9]+/);
    if (f && match(f[1],macPattern) && f[1]!='00:00:00:00:00:00')
     put(uc(f[1]),'nlbwmon',f[2],f[3],0);
   }
  }
 }
 for (let m,w in stationBytes) {
  if (clients[m] && clients[m].online)
   put(m,'Wi-Fi '+w.iface,w.tx,w.rx,uptime[m]!=null ? now-uptime[m] : 0);
 }
 let cell=getenv('CH_CELL')||'auto';
 if (cell=='auto') {
  let paths=[];
  for (let path in glob(sys+'*')) {
   let dev=pop(split(path,'/'));
   if (match(dev,/^(wwan|rmnet_data|rmnet|mhi_hwip)[0-9]+$/)) push(paths,dev);
  }
  cell=length(paths)==1?paths[0]:'off';
 }
 if (cell!='off' && match(cell,/^[A-Za-z0-9_][a-zA-Z0-9_.-]{0,14}$/)) {
  let dir=sys+cell+'/';
  put('CELL','Cellular '+cell,trim(readfile(dir+'statistics/rx_bytes')||''),trim(readfile(dir+'statistics/tx_bytes')||''),int(readfile(dir+'ifindex')||'0'));
 }
 let date=localtime(now);
 let day=timelocal({year:date.year,mon:date.mon,mday:date.mday,hour:0,min:0,sec:0,isdst:-1});
 if (!day || day>now) return;
 print('CREATE TEMP TABLE readings(client TEXT PRIMARY KEY,source TEXT,rx INTEGER,tx INTEGER,gen INTEGER);\n');
 for(let m,v in samples)
  print('INSERT INTO readings VALUES(',q(m),',',q(v[0]),',',v[1],',',v[2],',',v[3],');\n');
 // Ignore stale, reset or switched counters. Divide a midnight interval
 // proportionally, assigning the rounding remainder to the earlier day.
 print("DELETE FROM readings WHERE client!='CELL' AND client NOT IN (SELECT mac FROM devices);\n");
 print("CREATE TEMP TABLE increments AS SELECT r.client,r.source,c.day AS prior,c.seen,r.rx-c.rx AS down,r.tx-c.tx AS up FROM readings r JOIN meter_base c USING(client,source) WHERE c.seen<",now," AND c.seen>=",now-300," AND c.day<=",day," AND r.rx>=c.rx AND r.tx>=c.tx AND (r.gen=c.gen OR (r.source LIKE 'Wi-Fi %' AND abs(r.gen-c.gen)<=2));\n");
 let frac='(1.0*('+now+'-'+day+')/('+now+'-seen))';
 for(let prior in [true,false]) {
  let values=[];
  for(let key in ['down','up']) {
   let part='CAST('+key+'*'+frac+' AS INTEGER)';
   push(values,prior?key+'-'+part:'CASE WHEN prior='+day+' THEN '+key+' ELSE '+part+' END');
  }
  print("INSERT INTO traffic SELECT client,",prior?'prior':day,",source,",join(',',values)," FROM increments WHERE ",prior?'prior<'+day:'1'," AND (down+up>0 OR client='CELL' OR client IN (SELECT mac FROM seen)) ON CONFLICT(client,day,source) DO UPDATE SET rx=rx+excluded.rx,tx=tx+excluded.tx WHERE excluded.rx+excluded.tx>0;\n");
 }
 print('DELETE FROM meter_base; INSERT INTO meter_base SELECT *,',now,',',day,' FROM readings; DROP TABLE readings; DROP TABLE increments;\n');
 print("DELETE FROM traffic WHERE day<",day,"-(SELECT retention*86400 FROM settings WHERE id=1);\n");
}
if (getenv('CH_METER')=='1') meter();
print('DELETE FROM wifi_events WHERE seen<',now,'-(SELECT retention*86400 FROM settings WHERE id=1);\n');
print('DELETE FROM sessions WHERE NOT EXISTS(SELECT 1 FROM policy WHERE detail>0) AND ended IS NOT NULL AND ended<',now,'-(SELECT retention*86400 FROM settings WHERE id=1);\nDELETE FROM observations WHERE seen<',now,'-(SELECT retention*86400 FROM settings WHERE id=1);\nCOMMIT;\n');
