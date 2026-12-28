// Router-local time, independent of the timezone on the browser.
function routerClock(zone) {
  let formatter;
  try { formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',
    minute:'2-digit',second:'2-digit',hourCycle:'h23'
  }); } catch (_) { return routerClock('UTC'); }
  function stamp(t) {
    if (t==null || !Number.isFinite(+t)) return '—';
    const p={};
    for(const v of formatter.formatToParts(new Date(t*1000))) p[v.type]=v.value;
    return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute+':'+p.second;
  }
  const cache=new Map();
  // Find the first instant on this date, including short and long DST days.
  function start(day) {
    if(cache.has(day)) return cache.get(day);
    const guess=Date.parse(day+'T00:00:00Z')/1000;
    let lo=guess-86400,hi=guess+86400;
    while(lo<hi) {
      const mid=Math.floor((lo+hi)/2);
      if(stamp(mid).slice(0,10)<day) lo=mid+1; else hi=mid;
    }
    cache.set(day,lo);
    return lo;
  }
  return {zone,stamp,start};
}
function shift(day,n) {
  return new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
}
function network(iface) {
  const s=String(iface||'').toLowerCase().replace(/\s/g,'');
  if(/^(wired|eth|lan|cable)/.test(s)) return 'Ethernet';
  const band=s.match(/(?:^|[^0-9.])(2\.4|2|5|6)g(?:hz)?(?:$|[^a-z])/);
  if(band) return (band[1]==='2'?'2.4':band[1])+' GHz';
  return /^(wl|ap|ath|phy|ra|wi-fi|wifi)/.test(s)?'Other Wi-Fi':'Unknown';
}
function matches(row,device,f) {
  const text=[row.name,row.mac,row.ip,row.iface,device.hostname,device.vendor_alias,device.local_alias].join(' ').toLowerCase();
  const link=network(row.iface);
  return text.includes(f.q.trim().toLowerCase()) &&
    (!f.mac || row.mac.toLowerCase().replace(/[:-]/g,'').includes(f.mac.toLowerCase().replace(/[:-]/g,''))) &&
    (!f.ip || String(row.ip||'').includes(f.ip)) &&
    (!f.state || f.state===device.state) &&
    (!f.link || (f.link==='Wi-Fi' ? !['Ethernet','Unknown'].includes(link) : link===f.link));
}
function calendar(clock,from,to) {
  const days=[],slots=[];
  for(let day=from;day<=to;day=shift(day,1)) {
    const a=clock.start(day),b=clock.start(shift(day,1));
    const weekday=(new Date(day+'T00:00:00Z').getUTCDay()+6)%7;
    days.push({day,a,b,weekday});
    for(let t=a;t<b;) {
      const stamp=clock.stamp(t);
      const hour=+stamp.slice(11,13), end=Math.min(b,t+3600-60*Number(stamp.slice(14,16)));
      slots.push({day,a:t,b:end,key:weekday*24+hour});
      t=end;
    }
  }
  return {days,slots,a:clock.start(from),b:clock.start(shift(to,1))};
}
function analyze(rows,cal,selection) {
  const grid=Array.from({length:168},()=>new Set());
  const dates=new Map(cal.days.map(d=>[d.day,new Set()]));
  const clients=new Map(),selected=[];
  let seconds=0;
  for(const r of rows) {
    const a=Math.max(r.start,cal.a), b=Math.min(r.last_seen,cal.b);
    if(r.start>=cal.b || r.last_seen<cal.a || b<a) continue;
    let lo=0,hi=cal.slots.length;
    while(lo<hi) {
      const mid=(lo+hi)>>1;
      if(cal.slots[mid].b<=a) lo=mid+1; else hi=mid;
    }
    let hit=selection==null;
    for(let i=lo;i<cal.slots.length && cal.slots[i].a<=b;i++) {
      const s=cal.slots[i];
      grid[s.key].add(r.mac);
      dates.get(s.day).add(r.mac);
      if(selection===s.key || selection===s.day) hit=true;
    }
    if(hit) selected.push(r);
    seconds+=b-a;
    let d=clients.get(r.mac);
    if(!d) {d={mac:r.mac,seconds:0,count:0};clients.set(r.mac,d);}
    d.seconds+=b-a; d.count++;
  }
  return {grid:grid.map(s=>s.size),dates,seconds,clients,selected};
}
function hexName(s) {
  const clean=s.trim();
  if(Array.from(clean).length>64 || /[\x00-\x1f\x7f]/.test(clean)) throw Error('Use up to 64 printable characters.');
  return Array.from(new TextEncoder().encode(clean),n=>n.toString(16).padStart(2,'0')).join('');
}
function csvCell(v) {
  let s=String(v==null?'':v);
  if(/^\s*[=+@-]|^[\t\r\n]/.test(s)) s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
