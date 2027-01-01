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
  const text=[row.name,row.mac,row.ip,row.iface,device.hostname,device.vendor_alias,device.local_alias,device.category,device.manufacturer].join(' ').toLowerCase();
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

// Merge only overlapping observed intervals. Keep the source rows for drill-down.
function deviceGroups(rows,cal,selection) {
  const groups=new Map();
  const windows=selection==null?[cal]:cal.slots.filter(s=>s.day===selection||s.key===selection);
  for(const r of rows) {
    let g=groups.get(r.mac);
    if(!g){
      g={mac:r.mac,rows:[],seconds:0,first:Infinity,last:-Infinity,latest:r};
      groups.set(r.mac,g);
    }
    if(r.last_seen>g.latest.last_seen)g.latest=r;
    g.rows.push(r);
  }
  for(const g of groups.values()){
    g.liveEnd=g.latest.last_seen;
    g.rows.sort((a,b)=>b.start-a.start);
    for(const w of windows){
      if(g.latest.ended==null && g.latest.state==='online' &&
         g.latest.last_seen>=w.a && g.latest.last_seen<w.b)g.liveEnd=w.b;
      let cursor=w.a;
      for(let i=g.rows.length-1;i>=0;i--){
        const r=g.rows[i],a=Math.max(w.a,r.start),b=Math.min(w.b,r.last_seen);
        if(b<a||a>=w.b)continue;
        g.first=Math.min(g.first,a);g.last=Math.max(g.last,b);
        g.seconds+=Math.max(0,b-Math.max(a,cursor));
        cursor=Math.max(cursor,b);
      }
    }
  }
  return [...groups.values()].sort((a,b)=>b.last-a.last);
}

// Only extrapolate the open tail of the latest interval, within the selected window.
function totalSeconds(group,now,fresh) {
  return group.seconds+(fresh?Math.max(0,Math.min(now,group.liveEnd)-group.latest.last_seen):0);
}

function duration(seconds){
  const n=Math.max(0,Math.floor(seconds)),h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60;
  return [h?h+'h':'',m?m+'m':'',s||!n?s+'s':''].filter(Boolean).join(' ');
}
function manufacturer(d){
  if(parseInt(d.mac.slice(0,2),16)&2)return 'Private / local MAC';
  return d.manufacturer||'Unlisted';
}
// Combine observations per MAC before counting concurrent clients or daily time.
function activity(rows,cal){
  const days=cal.days.map(day=>({...day,seconds:0,segments:[]}));
  const intervals=new Map(),events=[];
  for(const r of rows){
    const a=Math.max(cal.a,r.start),b=Math.min(cal.b,r.last_seen);
    if(b<a||a>=cal.b)continue;
    if(!intervals.has(r.mac))intervals.set(r.mac,[]);
    intervals.get(r.mac).push([a,b]);
  }
  for(const list of intervals.values()){
    const merged=[];
    for(const [a,b] of list.sort((x,y)=>x[0]-y[0])){
      const prev=merged[merged.length-1];
      if(prev&&prev[1]>=a)prev[1]=Math.max(prev[1],b);
      else merged.push([a,b]);
    }
    for(const [a,b] of merged){
      events.push([a,1],[Math.max(a+1,b),-1]);
      for(const day of days){
        if(day.a>b)break;
        if(day.b<=a)continue;
        const start=Math.max(a,day.a),end=Math.min(b,day.b);
        day.seconds+=end-start;
        if(intervals.size===1)day.segments.push([start,end]);
      }
    }
  }
  let count=0,peak=0,at=0;
  for(const [time,delta] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
    count+=delta;
    if(count>peak){peak=count;at=time;}
  }
  return {days,peak,at};
}

// Clamp each boundary independently, so a February cycle never shifts March.
function billingCycles(today,day){
  const [year,month]=today.split('-').map(Number);
  const boundary=offset=>{
    const last=new Date(Date.UTC(year,month+offset,0)).getUTCDate();
    return new Date(Date.UTC(year,month-1+offset,Math.min(day,last))).toISOString().slice(0,10);
  };
  const index=boundary(0)>today?-1:0;
  return [[boundary(index),today],[boundary(index-1),shift(boundary(index),-1)]];
}
function byteLabel(n){
  if(n==null)return '—';
  const units=['B','KB','MB','GB','TB','PB'];
  let i=0;
  while(n>=1000&&i<units.length-1){n/=1000;i++;}
  return Number(n.toFixed(i?2:0))+' '+units[i];
}
function trafficTotals(records){
  const clients=new Map(),days=new Map(),cell=new Map(),sources=new Set();
  function add(map,key,r){
    const item=map.get(key)||{rx:0,tx:0,data:0};
    item.rx+=r.rx;item.tx+=r.tx;item.data=item.rx+item.tx;
    map.set(key,item);
  }
  for(const r of records){
    if(r.client==='CELL'){add(cell,r.date,r);continue;}
    add(clients,r.client,r);add(days,r.date,r);sources.add(r.source);
  }
  const sum=(map,key)=>map.size?[...map.values()].reduce((n,item)=>n+item[key],0):null;
  const top=map=>[...map.entries()].sort((a,b)=>b[1].data-a[1].data)[0];
  return {clients,days,cell,sources,rx:sum(days,'rx'),tx:sum(days,'tx'),data:sum(days,'data'),
    mobile:sum(cell,'data'),peak:top(days),leader:top(clients)};
}
