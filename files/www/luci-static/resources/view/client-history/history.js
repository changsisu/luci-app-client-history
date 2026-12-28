'use strict';
'require view';
'require rpc';
'require poll';
var api = function(method,params){return rpc.declare({object:'client-history',method:method,params:params||[],nobatch:true});};
var history=api('history',['start','end']), observations=api('observations',['start','end']), devices=api('devices'), settings=api('settings'), save=api('set_settings',['retention']);
function node(tag,attrs,children){return E(tag,attrs||{},children||[]);}
function table(headers,rows){return node('table',{'class':'table'},[node('tr',{'class':'tr table-titles'},headers.map(function(h){return node('th',{},[h]);}))].concat(rows.map(function(r){return node('tr',{'class':'tr'},r.map(function(v){return node('td',{},[v instanceof HTMLElement?v:String(v==null?'—':v)]);}));})));}
function button(label,fn){return node('button',{'class':'btn',type:'button',click:fn},[label]);}
function download(name,contents,type){var u=URL.createObjectURL(new Blob([contents],{type:type})),a=node('a',{href:u,download:name}); document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u);},1000);}
function csv(v){v=String(v==null?'':v);if(/^[\s]*[=+@-]|^[\t\r\n]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';}
function dayAdd(s,n){var d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function duration(n){n=Math.max(0,n);return Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m '+Math.floor(n%60)+'s';}
function gib(n){return n==null?'—':(Number(n)/1073741824).toFixed(3);}
return view.extend({
 load:function(){return Promise.all([devices(),settings()]);},
 render:function(initial){
 var d=initial[0]||{}, cfg=(initial[1].rows||[])[0]||{interval:15,retention:365}, h={},o={}, zone=d.timezone||'UTC';
 try{new Intl.DateTimeFormat('en',{timeZone:zone});}catch(e){zone='UTC';}
 var boundaryCache={};
 var fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 function parts(t){var p={};fmt.formatToParts(new Date(t*1000)).forEach(function(x){p[x.type]=x.value;});return p;}
 function dateKey(t){var p=parts(t);return p.year+'-'+p.month+'-'+p.day;}
 function stamp(t){if(!t)return '—';var p=parts(t);return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute+':'+p.second;}
 function boundary(s){if(boundaryCache[s]!=null)return boundaryCache[s];var target=Date.parse(s+'T00:00:00Z')/1000,t=target;for(var i=0;i<4;i++){var p=parts(t),local=Date.parse(p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'Z')/1000;t+=target-local;}boundaryCache[s]=t;return t;}
 var today=dateKey(d.now||Date.now()/1000),selected=today,month=today.slice(0,7), busy=false, pending=false, tab='day', filtered=[], imported=[];
 var status=node('p'),summary=node('p'),cal=node('div'),details=node('div'),known=node('div'),settingsBox=node('div'),message=node('p'),monthInput=node('input',{type:'month',value:month}),dayInput=node('input',{type:'date',value:selected}),search=node('input',{type:'search',placeholder:'Name, MAC, IP'});
 var root=node('div');
 function range(){var first=month+'-01',last=dayAdd(first,32).slice(0,7)+'-01';return [first,last];}
 function matches(r){return [r.name,r.mac,r.ip,r.iface].join(' ').toLowerCase().indexOf(search.value.toLowerCase())>=0;}
 function rowsOn(s){var a=boundary(s),b=boundary(dayAdd(s,1));return (h.rows||[]).filter(function(r){return r.start<b&&r.last_seen>=a&&matches(r);});}
 function obsOn(s){var a=boundary(s),b=boundary(dayAdd(s,1));return (o.rows||[]).filter(function(r){return r.seen>=a&&r.seen<b&&matches(r);});}
 function label(r){return r.name||r.mac;}
 function redraw(){
  var health=d.health||{},now=d.now||Date.now()/1000, stale=!d.last_poll||now-d.last_poll>3*(health.poll||15), errors=[d.error,h.error,o.error].filter(Boolean);
  status.textContent=errors.length?errors.join(' · '):'Last successful poll: '+stamp(d.last_poll)+(stale?' (stale)':'')+' · '+zone+' · '+(d.backend||'Detecting');
  if(health.storage) status.textContent+=' · Collector '+health.collector+' · Imports '+health.imports+' · '+health.storage+' '+health.persistence+' · '+health.used_kb+' KiB / '+health.max_mb+' MiB · '+health.free_kb+' KiB free'+(health.recovered?' · Recovered from backup':'');
  diagnostics.textContent=health.storage?'Poll '+health.poll+'s · Grace '+health.grace+'s · '+(health.storage==='ram'?'RAM only':'Checkpoint '+health.checkpoint+' min · Last sync '+stamp(health.last_sync))+' · Configure in /etc/config/client_history':'Waiting for collector health';
  var online=(d.rows||[]).filter(function(r){return r.online===1;}).length;
  summary.textContent=(stale?'Online status uncertain':online+' reported online')+' · '+(d.rows||[]).length+' known devices';
  var bounds=range(), first=bounds[0], end=bounds[1], offset=(new Date(first+'T00:00:00Z').getUTCDay()+6)%7;
  var grid=node('div',{style:'display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:8px 0;'});
  ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach(function(x){grid.appendChild(node('strong',{style:'text-align:center'},[x]));});
  for(var k=0;k<offset;k++)grid.appendChild(node('span'));
  for(var s=first;s<end;s=dayAdd(s,1)) (function(s){var n=new Set(rowsOn(s).map(function(r){return r.mac;})).size,m=new Set(obsOn(s).map(function(r){return r.mac;})).size;grid.appendChild(node('button',{type:'button','class':'btn',style:'min-height:54px;padding:3px;white-space:normal;'+(s===selected?'outline:2px solid #3991d0;':''),click:function(){selected=s;dayInput.value=s;redraw();}},[node('strong',{},[String(+s.slice(-2))]),node('div',{style:'font-size:11px'},[n?n+' live':'—']),node('div',{style:'font-size:11px'},[m?m+' imported':''])]));})(s);
  cal.replaceChildren(grid,node('p',{},['Live = recorded sessions; imported = historical timestamps or log events. A blank day is not proof of no connections.']));
  filtered=rowsOn(selected);imported=obsOn(selected);var a=boundary(selected),b=boundary(dayAdd(selected,1));
  var grouped={};filtered.forEach(function(r){(grouped[r.mac]||(grouped[r.mac]=[])).push(r);});
  var timeline=Object.keys(grouped).map(function(mac){var rs=grouped[mac], total=0,track=node('div',{style:'position:relative;height:16px;background:rgba(128,128,128,.15);min-width:100px;'});rs.forEach(function(r){var x=Math.max(a,r.start),y=Math.min(b,r.last_seen);total+=Math.max(0,y-x);track.appendChild(node('span',{title:stamp(x)+' – '+stamp(y),style:'position:absolute;height:100%;background:#268b67;left:'+((x-a)/(b-a)*100)+'%;width:'+Math.max(.3,(y-x)/(b-a)*100)+'%;'}));});return [label(rs[0]),track,duration(total)];});
  details.replaceChildren(node('h3',{},[selected+' · '+Object.keys(grouped).length+' recorded clients · '+imported.length+' imported observations']),node('p',{},['Timeline shows observed session spans, not exact association durations. Wired activity is estimated from LAN traffic. Local midnight to midnight.']),table(['Device','00:00 → 24:00','Observed duration'],timeline),table(['Device','MAC / IP','Interface','First observed','Last confirmed','State'],filtered.map(function(r){return [label(r),r.mac+' / '+(r.ip||'—'),r.iface,stamp(r.start),stamp(r.last_seen),r.ended==null?(stale?'Collector stale':r.state||'Unknown'):r.reason];})),node('h3',{},['Historical observations']),node('p',{},['GL.iNet native timestamp meaning is unverified. Hostapd log events may be incomplete; they are not reconstructed sessions. RX/TX are cumulative native counters, not daily usage.']),table(['Device','MAC / IP','Timestamp','Source','RX GiB','TX GiB'],imported.map(function(r){return [label(r),r.mac+' / '+(r.ip||'—'),stamp(r.seen),r.source,gib(r.rx),gib(r.tx)];})),node('p',{},[(h.rows||[]).length>=20001||(o.rows||[]).length>=20001?'Warning: month exceeds query limit; records may be incomplete.':'']));
  known.replaceChildren(table(['Device','MAC','IP','Interface','State','First recorded','Last recorded','Native timestamp'],(d.rows||[]).filter(matches).map(function(r){return [label(r),r.mac,r.ip,r.iface,stale?'Unknown':r.state||'Unknown',stamp(r.first_observed),stamp(r.last_observed),stamp(r.native_time)];})));
 }
 function refresh(){if(busy){pending=true;return Promise.resolve();}busy=true;var bounds=range(),m=month;return Promise.all([history(boundary(bounds[0]),boundary(bounds[1])),observations(boundary(bounds[0]),boundary(bounds[1])),devices()]).then(function(r){if(m===month){h=r[0]||{};o=r[1]||{};d=r[2]||{};redraw();}}).catch(function(e){status.textContent='Refresh failed: '+e.message;}).finally(function(){busy=false;if(pending){pending=false;refresh();}});}
 function choose(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return;selected=s;if(month!==s.slice(0,7)){h={};o={};}month=s.slice(0,7);monthInput.value=month;dayInput.value=s;refresh();}
 monthInput.addEventListener('change',function(){if(monthInput.value)choose(monthInput.value+'-01');});dayInput.addEventListener('change',function(){choose(dayInput.value);});search.addEventListener('input',redraw);
 function select(vals,current){return node('select',{},vals.map(function(v){return node('option',{value:v,selected:v===current?'selected':null},[String(v)]);}));}
 var diagnostics=node('p'), retention=select([30,90,365,730],cfg.retention);
 settingsBox.append(node('p',{},['Retention (days): ',retention,' ',button('Save settings',function(){save(+retention.value).then(function(r){if(!r.ok)throw Error(r.error||'Save failed');cfg.retention=+retention.value;message.textContent='Saved.';}).catch(function(e){message.textContent=e.message;});})]),node('p',{},['Reducing retention permanently deletes older sessions and observations on the next successful poll.']),diagnostics,message);
 function exportDay(){var fields=['type','name','mac','ip','iface','start','last_seen','ended','state','reason','seen','source','rx','tx'];var r=filtered.map(function(x){return Object.assign({type:'recorded'},x);}).concat(imported.map(function(x){return Object.assign({type:'imported'},x);}));download('client-history-'+selected+'.csv',fields.join(',')+'\n'+r.map(function(x){return fields.map(function(k){return csv(['start','last_seen','ended','seen'].indexOf(k)>=0 && x[k]!=null ? stamp(x[k]) : x[k]);}).join(',');}).join('\n'),'text/csv');}
 var panels={day:node('div',{},[monthInput,' ',dayInput,' ',search,' ',button('Export day CSV',exportDay),' ',button('Refresh',refresh),cal,details]),devices:known,settings:settingsBox};
 function show(t){tab=t;Object.keys(panels).forEach(function(k){panels[k].style.display=k===t?'':'none';});}
 root.append(node('h2',{},['Client History v0.6.0']),status,summary,node('div',{},[button('Calendar / sessions',function(){show('day');}),' ',button('Known devices',function(){show('devices');}),' ',button('Settings',function(){show('settings');})]),panels.day,panels.devices,panels.settings);
 show('day');refresh();poll.add(refresh);return root;
 },handleSaveApply:null,handleSave:null,handleReset:null
});
