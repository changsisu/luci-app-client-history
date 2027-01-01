function mountHistory(root,request) {
  const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const ramp=['rgba(131,155,164,.13)','#b6e5db','#79cebe','#39b3a4','#128a80','#095954'];
  const pad=n=>String(n).padStart(2,'0');
  const span=duration;
  let focusDay='';
  const nominal=x=>x||'—';
  const blank=()=>({q:'',ip:'',mac:'',link:'',state:'',category:'',flag:''});
  const rows=r=>Array.isArray(r.rows)?r.rows:[];
  let received=0,metric='combined',traffic=[],overviewTraffic,cycleDay=1,cellDevice='auto',meters='';
  const defaultOrder=()=>[{key:'status',desc:true},{key:'duration',desc:true}];
  let order=defaultOrder();
  let clock,cal,info={},db=new Map(),sessions=[],events=[],retention=0,health={};
  let from,to,today,selection=null,page=0,tab='Overview',detail=null,aliasDraft='',past=[],cursor=[0];
  let filters=blank(),expanded=false,loading=false,stale=false,disposed=false,notice='',seq=0;
  let rangeKey='',detailSeq=0,editing=false;
  function e(tag,cls,...kids) {
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    for(const child of kids.flat()) if(child!=null && child!==false)n.append(child);
    return n;
  }
  function btn(text,fn,cls='',title='') {
    const b=e('button',cls,text); b.type='button';b.onclick=fn;
    if(title){b.title=title;b.setAttribute('aria-label',title);}
    return b;
  }
  const muted=(...x)=>e('div','muted',...x);
  const row=(...x)=>e('div','row',...x);
  const between=(...x)=>e('div','between',...x);
  const panel=(...x)=>e('div','panel',...x);
  const title=s=>e('h3','',s);
  const label=(s,input)=>e('label','control',s,input);
  function input(type,value,fn,placeholder='') {
    const n=e('input');n.type=type;n.value=value;n.placeholder=placeholder;
    n[type==='date'?'onchange':'oninput']=()=>fn(n.value);
    return n;
  }
  function select(values,value,fn) {
    const n=e('select');
    values.forEach(v=>n.add(new Option(Array.isArray(v)?v[1]:v,Array.isArray(v)?v[0]:v)));
    n.value=String(value);n.onchange=()=>fn(n.value);
    return n;
  }
  const header=e('div'),nav=e('div','tabs'),tools=e('div'),alert=e('div'),body=e('div');
  root.classList.add('ch7');
  root.replaceChildren(e('style','',historyCSS),header,nav,tools,alert,body);
  alert.setAttribute('role','status');
  function theme(){
    let p=root.parentElement;
    while(p){
      const rgb=getComputedStyle(p).backgroundColor.match(/[\d.]+/g);
      if(rgb && (rgb.length<4 || +rgb[3]>.85)){
        root.classList.toggle('dark',(+rgb[0]+2*rgb[1]+Number(rgb[2]))<490);return;
      }
      p=p.parentElement;
    }
    root.classList.toggle('dark',window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  const current=mac=>db.get(mac)||{mac,state:'unknown'};
  const name=r=>current(r.mac).name||r.name||r.mac;
  const stat=(k,v,d)=>e('div','stat',muted(k),e('strong','',String(v)),muted(d));
  const stamp=t=>t?clock.stamp(t):'—';
  function message(text){alert.replaceChildren(...(text?[e('div','notice',text)]:[]));}
  function switchTab(t){
    detail=null;detailSeq++;tab=t;selection=null;page=0;notice='';editing=false;
    controls();draw();
  }
  function controls() {
    nav.replaceChildren(...['Overview','Devices','Imports','Settings','Backup & recovery'].map(t=>
      btn(t,()=>switchTab(t),!detail&&tab===t?'chosen':'')));
    tools.replaceChildren();
    if(detail||tab==='Settings'||tab==='Backup & recovery')return;
    const update=k=>v=>{filters[k]=v;page=0;selection=null;draw();};
    const toolbar=e('div','row filters',
      label('Search',input('search',filters.q,update('q'),'Name, MAC, IP, vendor or group')),
      label('Connection',select([['','All connections'],'Ethernet','Wi-Fi','2.4 GHz','5 GHz','6 GHz','Other Wi-Fi','Unknown'],filters.link,update('link'))),
      label('Current status',select([['','All states'],'online','idle','offline','unknown'],filters.state,update('state'))),
      btn(expanded?'Fewer filters':'More filters',()=>{expanded=!expanded;controls();},expanded?'chosen':''),
      btn('Reset',()=>{filters=blank();selection=null;page=0;expanded=false;setRange(shift(today,-6),today);}));
    tools.append(toolbar);
    if(expanded)tools.append(e('div','row filters gap',
      label('Device filter',select([['','All devices'],['fav','Favourites'],['new','New in 24 hours']],filters.flag,update('flag'))),
      label('Group contains',input('text',filters.category,update('category'),'Group name')),
      label('MAC contains',input('text',filters.mac,update('mac'),'AA:BB:CC')),
      label('IP contains',input('text',filters.ip,update('ip'),'192.168.8.'))));
    const presets=e('div','actions');
    for(const n of [1,7,30]){
      const first=shift(today,1-n);
      presets.append(btn(n===1?'Today':n+' days',()=>setRange(first,today),from===first&&to===today?'chosen':''));
    }
    billingCycles(today,cycleDay).forEach(([a,b],i)=>{
      presets.append(btn(i?'Previous cycle':'Current cycle',()=>setRange(a,b),from===a&&to===b?'chosen':'', ''));
    });
    const month=input('month',from.slice(0,7),()=>{});
    month.setAttribute('aria-label','Calendar month');
    month.max=today.slice(0,7);month.min='2024-01';
    month.onchange=()=>{
      if(!month.value)return;
      const a=month.value+'-01',b=shift(shift(a,32).slice(0,7)+'-01',-1);
      setRange(a,b>today?today:b);
    };
    const start=input('date',from,v=>setRange(v,v&&(v>to||shift(v,30)<to)?v:to)),
      end=input('date',to,v=>setRange(v&&(v<from||v>shift(from,30))?v:from,v));
    start.max=end.max=today;start.min=end.min='2024-01-01';
    const dates=row(month,start,'–',end);
    start.setAttribute('aria-label','Start date');end.setAttribute('aria-label','End date');
    const range=e('div','gap',between(presets,dates));
    if(tab==='Overview'||tab==='Devices')tools.prepend(range);
    else tools.append(range);
  }
  function setRange(a,b) {
    if(!a||!b||a<'2024-01-01'||b>today||a>b||b>shift(a,30)){
      controls();message('Choose 1–31 days ending no later than today.');return;
    }
    from=a;to=b;selection=null;page=0;notice='';controls();draw();refresh();
  }
  function table(head,items,make,limit=40,cards=false) {
    if(!items.length)return e('div','empty','No matching records.');
    const start=Math.min(page,Math.floor((items.length-1)/limit))*limit;
    const tr=(values,tag)=>e('tr','',values.map(v=>e(tag,'',v==null||v===''?'—':v)));
    const box=e('div','wrap',e('table','',e('thead','',tr(head,'th')),
      e('tbody','',items.slice(start,start+limit).map(r=>tr(make(r),'td')))));
    if(cards){
      box.classList.add('groups');
      for(const line of box.querySelector('table').tBodies[0].rows){
        if(line.cells.length===1)continue;
        line.classList.add('summary-row');
        Array.from(line.cells).forEach((cell,i)=>cell.dataset.label=head[i]);
      }
    }
    const result=e('div','',box);
    if(items.length>limit) {
      const prev=btn('Previous',()=>{page--;draw();}),next=btn('Next',()=>{page++;draw();});
      prev.disabled=start===0;next.disabled=start+limit>=items.length;
      result.append(between(muted((start+1)+'–'+Math.min(start+limit,items.length)+' of '+items.length),row(prev,next)));
    }
    return result;
  }
  function exportRows(data,kind) {
    const fields=kind==='totals'?['name','mac','iface','ip','duration_seconds','sessions','state','first_in_range','last_in_range']:['name','mac','ip','iface','state','start','last_seen','ended','reason','seen','source','rx','tx','first_observed','last_observed','moves'];
    if(kind==='totals'||kind==='devices')fields.push('download_bytes','upload_bytes','total_bytes');
    const lines=data.map(r=>fields.map(k=>csvCell(k==='name'?name(r):r[k])).join(','));
    const a=e('a');a.href=URL.createObjectURL(new Blob([[fields.join(',')].concat(lines).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    a.download='client-history-'+kind+'-'+from+'-'+to+'.csv';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  function connection(raw) {
    const kind=network(raw);
    const port=String(raw||'').match(/^(?:wired *\/ *)?(lan|eth)([0-9]+)$/i);
    const text=port?'Ethernet · '+port[1].toUpperCase()+' '+port[2]:
      kind==='Other Wi-Fi'?'Wi-Fi':kind==='Unknown'?nominal(raw):kind;
    const node=e('span','',text);
    if(raw && raw!==text)node.title=raw;
    return node;
  }
  function badge(state) {
    const value=['online','offline','idle'].includes(state)?state:'unknown';
    return e('span','tag status-'+value,value);
  }
  const icons={auto:'',phone:'📱',laptop:'💻',desktop:'🖥️',tablet:'📲',camera:'📷',tv:'📺',speaker:'🔊',printer:'🖨️',router:'📡',iot:'💡',game:'🎮',watch:'⌚'};
  const newDevice=d=>d.known_since>0 && d.known_since<=info.now && info.now-d.known_since<86400;
  function profileEditor(d){
    const icon=select(Object.keys(icons).map(k=>[k,icons[k]+' '+(k==='auto'?'No icon':k)]),d.icon||'auto',()=>{editing=true;});
    const category=input('text',d.category||'',()=>{editing=true;},'Home, work, IoT…');
    const fav=e('input');fav.type='checkbox';fav.checked=!!d.favourite;fav.onchange=()=>{editing=true;};
    return e('div','row filters gap',label('Device icon',icon),label('Group',category),label('Favourite',fav),
      btn('Save profile',async()=>{
        try{
          const reply=await call('set_profile',{mac:d.mac,icon:icon.value,alias_hex:hexName(category.value),favourite:+fav.checked});
          if(!reply.ok)throw Error();
          editing=false;
          if(await refresh())message('Device profile saved.');
        }catch(_){message('Could not save profile. Use a group of up to 64 printable characters and check write access.');}
      },'primary'));
  }
  const optionsKey='client-history-layout-v1';
  let prefs={},customizing=false;
  try{const saved=JSON.parse(localStorage.getItem(optionsKey));if(saved&&typeof saved==='object')prefs=saved;}catch(_){}
  const sections={summary:'Summary',health:'Monitoring',hour:'Hourly heatmap',day:'Daily activity',rank:'Most active devices',usage:'Daily usage'};
  function change(key,value){
    prefs[key]=value;
    try{localStorage.setItem(optionsKey,JSON.stringify(prefs));}catch(_){}
    draw();
  }
  function customization(){
    const box=e('div','between gap',muted('Overview'),btn(customizing?'Done':'Customize dashboard',()=>{customizing=!customizing;draw();},'link'));
    if(customizing){
      const choices=e('div','row choices');
      for(const [k,v] of Object.entries(sections)){
        const cb=e('input');cb.type='checkbox';cb.checked=!prefs[k];cb.onchange=()=>change(k,!cb.checked);
        choices.append(e('label','row',cb,v));
      }
      choices.append(btn('Restore defaults',()=>{prefs={};change('summary',false);},'link'));
      box.append(choices);
    }
    return box;
  }
  function fold(key,content){
    if(prefs[key])return null;
    const closed=prefs[key+'Closed'];
    const toggle=btn(closed?'Show':'Hide',()=>change(key+'Closed',!closed),'link',(closed?'Show ':'Hide ')+sections[key]);
    toggle.setAttribute('aria-expanded',String(!closed));
    if(closed)return panel(between(title(sections[key]),toggle));
    content.prepend(toggle);toggle.classList.add('fold');
    return content;
  }
  function usage(days,individual=false){
    const t=individual?trafficTotals(traffic.filter(r=>r.client===detail)):overviewTraffic;
    const mode=individual&&metric==='cell'?'data':metric;
    const options=[['combined','Time + data'],['seconds','Time online'],['data','Data usage'],['rx','Download'],['tx','Upload']];
    if(!individual)options.push(['cell','Cellular WAN']);
    const picker=select(options,mode,v=>{metric=v;selection=null;page=0;draw();});
    picker.setAttribute('aria-label','Daily usage metric');
    const combined=mode==='combined';
    const chart=e('div',combined?'bars combined':'bars'),time=mode==='seconds',cell=mode==='cell';
    const items=days.map(d=>{
      const amount=(cell?t.cell:t.days).get(d.day);
      const value=time?d.seconds:amount?.[cell||combined?'data':mode];
      return {d,amount,value};
    });
    const max=Math.max(1,...items.map(r=>combined?r.d.seconds:r.value||0));
    for(const {d,amount,value} of items){
      const fill=e('span','bar-fill');
      fill.style.height=100*(combined?d.seconds:value||0)/max+'%';
      if(combined&&!value)fill.classList.add('time-only');
      else if(!time){
        fill.classList.add('stacked');
        if(amount&&value){
          for(const key of ['tx','rx']){
            if(mode==='rx'&&key==='tx'||mode==='tx'&&key==='rx')continue;
            const part=e('span','bytes-'+key);
            part.style.height=100*amount[key]/value+'%';
            fill.append(part);
          }
        }
      }
      const caption=time?(value?duration(value):'—'):byteLabel(value);
      const track=e('div','bar-track',fill);
      const column=e('div','bar-col',muted(caption),track,muted(d.day.slice(5).replace('-','/')));
      const elapsed=duration(d.seconds);
      if(combined){
        const brief=d.seconds>=60?duration(Math.floor(d.seconds/60)*60):elapsed;
        const label=e('div','day-values',e('span','',brief),e('span','day-data',caption));
        column.firstChild.replaceWith(label);
        if(amount){
          track.before(e('div','day-transfer',
            e('span','legend-rx','↓ '+byteLabel(amount.rx)),
            e('span','legend-tx','↑ '+byteLabel(amount.tx))));
        }
      }
      const breakdown=amount?'Total '+byteLabel(amount.data)+' · Download '+byteLabel(amount.rx)+' · Upload '+byteLabel(amount.tx):'No data sample';
      const text=d.day+' · '+(combined||time?'Time online '+elapsed:'')+(combined?' · ':'')+(time?'':breakdown);
      const bar=btn(column,()=>{
        if(individual){focusDay=d.day;draw();}
        else {selection=selection===d.day?null:d.day;page=0;draw();}
      },'usage-bar'+((individual?focusDay:selection)===d.day?' chosen':''),text);
      if(combined)bar.removeAttribute('title');
      bar.disabled=cell||(!combined&&!time&&value==null);
      chart.append(bar);
    }
    const legend=row(combined&&muted('Height shows time online'),e('span','legend-rx','↓ Download'),e('span','legend-tx','↑ Upload'),muted('— No data reading'));
    const summary=time?muted('Tallest bar · '+duration(Math.max(0,...days.map(d=>d.seconds)))):
      cell?muted('Cellular WAN · '+byteLabel(t.mobile)+' · Whole interface, independent of device filters.'):
      e('div','usage-totals',
        stat('Total data',byteLabel(t.data),'Measured devices'),
        stat('Download',byteLabel(t.rx),'Received by clients'),
        stat('Upload',byteLabel(t.tx),'Sent by clients'),
        stat('Daily average',byteLabel(t.days.size?t.data/t.days.size:null),t.days.size+' measured days'),
        stat('Highest usage day',t.peak?.[0]||'—',byteLabel(t.peak?.[1].data)),
        !individual&&stat('Top device',t.leader?name({mac:t.leader[0]}):'—',byteLabel(t.leader?.[1].data)));
    return panel(between(title('Daily usage'),picker),
      time?muted(individual?'Select a date to inspect its timeline.':'Total device time per day · Select a bar to filter devices.'):legend,
      combined&&muted('Colors show the share of traffic in each direction. '+(individual?'Select a day to inspect its timeline.':'Select a day to filter devices.')),
      chart,summary,!time&&!cell&&muted(t.sources.size?'Sources · '+[...t.sources].join(', ')+' · Wi-Fi can include local transfers.':'No measured device traffic in these dates. Tracking requires two compatible readings.'));
  }
  function attachTraffic(groups,records,includeMissing=false){
    const amounts=trafficTotals(records).clients;
    if(includeMissing){
      const known=new Set(groups.map(g=>g.mac));
      for(const mac of amounts.keys())if(!known.has(mac)&&db.has(mac)){
        const d=current(mac);
        groups.push({mac,rows:[],seconds:0,liveEnd:0,latest:{...d,last_seen:0}});
      }
    }
    for(const g of groups)g.bytes=amounts.get(g.mac);
    return groups;
  }
  function byteFields(g){
    return {download_bytes:g.bytes?.rx,upload_bytes:g.bytes?.tx,total_bytes:g.bytes?.data};
  }
  function timeline(days){
    const day=days.find(d=>d.day===focusDay)||days[days.length-1];
    const picker=select(days.map(d=>d.day),day.day,v=>{focusDay=v;draw();});
    picker.setAttribute('aria-label','Timeline date');
    const track=e('div','rail track');
    for(const [a,b] of day.segments){
      const mark=e('span','fill');
      mark.style.left=(100*(a-day.a)/(day.b-day.a))+'%';
      mark.style.width=Math.max(.2,100*(b-a)/(day.b-day.a))+'%';
      mark.title=stamp(a)+' – '+stamp(b);track.append(mark);
    }
    return panel(between(title('Connection timeline'),picker),muted(duration(day.seconds)+' observed · Gaps indicate no recorded activity'),
      e('div','gap',track),between(muted('00:00'),muted('24:00')),
      e('div','segments',day.segments.map(([a,b])=>e('div','between',stamp(a).slice(11)+' – '+(b===day.b?'24:00':stamp(b).slice(11)),duration(b-a)))));
  }
  function deviceLink(r){
    const d=current(r.mac);
    return e('div','device-name',d.favourite?e('span','star','★ '):null,icons[d.icon]||'',db.has(r.mac)?btn(name(r),()=>openDevice(r.mac),'link'):name(r),name(r)!==r.mac?muted(r.mac):null,
      muted([manufacturer(d),d.category].filter(Boolean).join(' · ')),newDevice(d)?e('span','tag','New'):null);
  }
  function runningTime(start,state) {
    if(!start||state!=='online'||stale)return '—';
    const node=e('span','running');
    node.dataset.start=start;
    tick(node);
    return node;
  }
  function tick(node){
    const age=Math.max(0,Math.floor((performance.now()-received)/1000));
    if(info.now+age-info.last_poll>3*(health.poll||15)){node.textContent='—';return;}
    const n=Math.max(0,info.now+age-Number(node.dataset.start));
    node.textContent=span(n);
  }
  function currentTime(d){
    const value=runningTime(d.associated_since||d.current_start,d.state);
    return value==='—'?value:e('div','',value,muted(d.associated_since?'Wi-Fi association':'Observed session'));
  }
  function total(g){
    const now=info.now+Math.floor((performance.now()-received)/1000);
    return totalSeconds(g,now,!stale && current(g.mac).state==='online' &&
      now-info.last_poll<=3*(health.poll||15));
  }
  function renderTotal(node){
    const seconds=total(node.group);
    node.textContent=span(seconds);
  }
  const columns={status:'Status',duration:'Time online',device:'Device',connection:'Connection',ip:'IP address',seen:'Last seen',favourite:'Favourite',data:'Total data',rx:'Download',tx:'Upload'};
  function lastSeen(g){
    const d=current(g.mac);
    return d.last_observed||g.latest.last_seen||0;
  }
  function relativeSeen(g){
    const t=lastSeen(g),age=Math.max(0,info.now-t);
    const value=current(g.mac).state==='online'?'Now':!t?'—':age<60?'Just now':
      age<3600?Math.floor(age/60)+' min ago':age<86400?Math.floor(age/3600)+' h ago':
      age<604800?Math.floor(age/86400)+' d ago':stamp(t).slice(0,10);
    const node=e('span','',value);
    if(t)node.title=stamp(t);
    return node;
  }
  function sortGroups(groups){
    const rank={online:3,idle:2,offline:1,unknown:0};
    const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
    const values=new Map(groups.map(g=>{
      const d=current(g.mac);
      return [g,{rx:g.bytes?.rx,tx:g.bytes?.tx,data:g.bytes?.data,status:rank[d.state]||0,duration:total(g),device:name(g),seen:lastSeen(g),
        connection:connection(g.latest.iface).textContent,ip:g.latest.ip||'',favourite:+!!d.favourite}];
    }));
    return groups.sort((a,b)=>{
      for(const {key,desc} of order){
        const x=values.get(a)[key],y=values.get(b)[key];
        if(x==null||y==null){if(x===y)continue;return x==null?1:-1;}
        const cmp=typeof x==='number'?x-y:collator.compare(x,y);
        if(cmp)return desc?-cmp:cmp;
      }
      return a.mac.localeCompare(b.mac);
    });
  }
  function sortControls(){
    const bar=e('div','row sort-order');
    const redraw=()=>{page=0;draw();};
    const rule=key=>({key,desc:!['device','connection','ip'].includes(key)});
    order.forEach(({key,desc},i)=>{
      const field=select(Object.entries(columns),key,v=>{
        const other=order.findIndex(r=>r.key===v);
        if(other>=0) [order[i],order[other]]=[order[other],order[i]];
        else order[i]=rule(v);
        redraw();
      });
      field.setAttribute('aria-label',i?'Sort priority '+(i+1):'Sort devices by');
      const direction=btn(desc?'↓ Desc':'↑ Asc',()=>{order[i].desc=!desc;redraw();},'',
        columns[key]+(desc?' descending':' ascending')+', reverse order');
      bar.append(row(muted(i?'Then by':'Sort by'),field,direction,
        order.length>1?btn('×',()=>{order.splice(i,1);redraw();},'link','Remove '+columns[key]+' sort'):null));
    });
    const next=Object.keys(columns).find(key=>!order.some(r=>r.key===key));
    if(next)bar.append(btn('+ Add sort',()=>{order.push(rule(next));redraw();},'link'));
    bar.append(btn('Reset sort',()=>{order=defaultOrder();redraw();},'link'));
    return bar;
  }
  function groupTable(groups){
    return table(['Device','Connection','IP address','Time online','Download','Upload','Total data','Last seen','Status'],groups,g=>{
      const duration=e('strong','total-time');
      duration.group=g;
      renderTotal(duration);
      return [deviceLink(g),connection(g.latest.iface),g.latest.ip,duration,byteLabel(g.bytes?.rx),byteLabel(g.bytes?.tx),byteLabel(g.bytes?.data),relativeSeen(g),badge(current(g.mac).state)];
    },40,true);
  }
  function outcome(r){
    if(r.ended==null)return badge(stale?'unknown':r.state||'online');
    const reason={
      'collector restarted':'Collector restarted',
      'router reboot or cold restore':'Router restarted or database restored',
      'observation gap':'Long gap between polls',
      'coverage lost':'Monitoring coverage lost',
      'interface changed':'Connection changed',
      'disconnect grace elapsed':'Absent beyond grace period',
      'new association':'New Wi-Fi association'
    }[r.reason];
    const interrupted=['collector restarted','router reboot or cold restore','observation gap','coverage lost'].includes(r.reason);
    const disconnected=['disconnect grace elapsed','new association'].includes(r.reason);
    return e('div','',e('span','tag '+(interrupted?'status-idle':'status-unknown'),
      interrupted?'Monitoring interrupted':disconnected?'Disconnected':'Completed'),muted(reason||r.reason||''));
  }
  function sessionTable(items) {
    return table(['Started','Last seen','Interface','IP','Duration','Outcome'],items,r=>{
      const times=[stamp(r.start),stamp(r.last_seen)],net=[connection(r.iface),r.ip];
      if(r.moves)net[0]=e('div','',net[0],r.moves.split('\n').map(line=>
        muted(stamp(Number(line.split(' ')[0]))+' · '+line.slice(line.indexOf(' ')+1))));
      const duration=r.ended==null && !stale && r.state==='online'?runningTime(r.start,r.state):span(Math.max(0,r.last_seen-r.start));
      return [...times,...net,duration,outcome(r)];
    });
  }
  function heatmap(stats){
    const grid=e('div','grid',e('span'));
    const peak=Math.max(...stats.grid);
    const tone=n=>ramp[n?Math.ceil(5*n/peak):0];
    const hint=muted('Select an hour to inspect matching devices.');
    for(let i=0;i<24;i++)grid.append(e('span','',pad(i)));
    stats.grid.forEach((n,k)=>{
      if(k%24===0)grid.append(e('span','',weekdays[Math.floor(k/24)]));
      const text=weekdays[Math.floor(k/24)]+' '+pad(k%24)+':00 · '+n+' device'+(n===1?'':'s');
      const cell=btn('',()=>{selection=selection===k?null:k;page=0;draw();},'tile'+(selection===k?' active':''),text);
      cell.style.background=tone(n);
      cell.onmouseenter=cell.onfocus=()=>{hint.textContent=text;};
      grid.append(cell);
    });
    const key=e('div','actions',muted('0'),ramp.map(color=>{const n=e('span','swatch');n.style.background=color;return n;}),muted(String(peak)));
    return panel(between(title('Activity by hour'),key),muted('Distinct devices per weekday and hour · '+clock.zone),
      e('div','wrap',grid),hint);
  }
  function calendarPanel(stats){
    const cells=e('div','calendar',weekdays.map(d=>muted(d)));
    const peak=Math.max(1,...[...stats.dates.values()].map(s=>s.size));
    for(let i=0;i<cal.days[0].weekday;i++)cells.append(e('span'));
    for(const {day} of cal.days){
      const n=stats.dates.get(day).size;
      const b=btn(e('div','',day.slice(5).replace('-','/'),e('b','',String(n))),()=>{
        selection=selection===day?null:day;page=0;draw();
      },selection===day?'primary':n?'chosen':'',day+' · '+n+' devices');
      if(n && selection!==day){
        const level=Math.ceil(5*n/peak);
        b.style.background=ramp[level];
        b.style.color=level>3?'white':'#103538';
      }
      cells.append(b);
    }
    return panel(title('Daily activity'),muted('Unique devices · month/day'),cells);
  }
  function rankings(stats){
    const items=[...stats.clients.values()].sort((a,b)=>b.seconds-a.seconds).slice(0,5);
    const box=panel(title('Most active devices'),muted('Observed time in range'));
    if(!items.length)box.append(e('div','empty','No activity in this range.'));
    for(const r of items) {
      const fill=e('div','fill');fill.style.width=(100*r.seconds/Math.max(1,items[0].seconds))+'%';
      box.append(e('div','rank',between(btn(name(r),()=>openDevice(r.mac),'link'),muted(span(r.seconds))),e('div','rail',fill)));
    }
    return box;
  }
  function draw(){
    if(disposed)return;
    theme();
    const h=health;
    header.replaceChildren(between(e('div','',e('h2','','Client History ',e('span','tag','v'+historyVersion)),
      muted([info.backend||'Detecting',clock?clock.zone:'',info.last_poll?'Last poll '+stamp(info.last_poll):'Awaiting poll'].filter(Boolean).join(' · '))),
      row(e('span',stale?'tag':'live',e('i','dot'),stale?'Stale':'Live'),btn(loading?'Refreshing…':'Refresh',refresh))));
    if(!cal)return;
    const warning=h.storage && (h.collector!=='ok'||h.imports!=='ok'||h.recovered||!['ok','volatile'].includes(h.persistence));
    message(notice || (warning?['Collector '+h.collector,'Imports '+h.imports,'Storage '+h.persistence,h.recovered?'Backup restored':''].filter(Boolean).join(' · '):
      (sessions.length>=20001||events.length>=20001?'Query limit reached. Narrow the date range for complete results.':'')));
    body.replaceChildren();
    if(detail){drawDevice();return;}
    if(tab==='Backup & recovery'){maintenance();return;}
    if(tab==='Settings'){drawSettings();return;}
    const ok=r=>{
      const d=current(r.mac);
      return matches(r,d,filters)&&(!filters.flag||(filters.flag==='fav'?d.favourite:newDevice(d)))&&
        (d.category||'').toLowerCase().includes(filters.category.toLowerCase());
    };
    const devices=[...db.values()].filter(ok);
    if(rangeKey!==from+to){body.append(e('div','empty','Loading activity…'));return;}
    if(tab==='Devices'){
      const byMac=new Map(deviceGroups(sessions,cal,null).map(g=>[g.mac,g]));
      const groups=sortGroups(attachTraffic(devices.map(d=>{
        const g=byMac.get(d.mac);
        return {...(g||{mac:d.mac,seconds:0,liveEnd:0}),latest:{...g?.latest,iface:d.iface,ip:d.ip,last_seen:g?.latest.last_seen||0}};
      }),traffic));
      body.append(panel(between(title('Known devices · '+devices.length),btn('Export CSV',()=>exportRows(groups.map(g=>({...current(g.mac),...byteFields(g)})),'devices'))),
        sortControls(),muted('All known devices · Time online uses the selected dates. Filters use the latest connection.'),groupTable(groups)));
      return;
    }
    if(tab==='Imports'){
      const found=events.filter(ok);
      body.append(panel(between(title('Imported observations · '+found.length),btn('Export CSV',()=>exportRows(found,'imports'))),
        muted('Point observations are excluded from session totals. Native RX and TX are cumulative bytes.'),
        table(['Device','Time','Source','IP','Interface','RX','TX'],found,r=>[deviceLink(r),stamp(r.seen),r.source,r.ip,connection(r.iface),r.rx,r.tx])));
      return;
    }
    const found=sessions.filter(ok);
    const ids=new Set([...devices,...found].map(r=>r.mac));
    const measured=traffic.filter(r=>r.client==='CELL'||ids.has(r.client));
    overviewTraffic=trafficTotals(measured);
    const stats=analyze(found,cal,selection);
    let allGroups;
    if(tab==='Overview'){
      const active=devices.filter(r=>r.state==='online').length;
      const summary=activity(found,cal);
      allGroups=deviceGroups(found,cal,null);
      stats.seconds=0;
      for(const g of allGroups){
        stats.clients.get(g.mac).seconds=g.seconds;
        stats.seconds+=g.seconds;
      }
      body.append(customization());
      if(!prefs.summary)body.append(e('div','metrics',
        stat('Online now',stale?'—':active,devices.length+' known devices'),
        stat('Unique devices',stats.clients.size,'Selected dates'),
        stat('Average online time',allGroups.length?span(stats.seconds/allGroups.length):'—','Per device in range'),
        stat('Device hours',(stats.seconds/3600).toFixed(1),'Sum of observed time')),
        e('div','metrics',
          stat('Peak simultaneous',summary.peak,summary.at?stamp(summary.at):'No activity'),
          stat('New devices',devices.filter(newDevice).length,'First known in 24 hours'),
          stat('Favourites',devices.filter(d=>d.favourite).length,'Starred devices'),
          stat('Groups',new Set(devices.map(d=>d.category).filter(Boolean)).size,'Named groups')));
      const coverage=h.elapsed>0?Math.min(100,100*h.monitored/h.elapsed).toFixed(1)+'%':'—';
      const monitor=panel(title('Monitoring'),e('div','fields',
        e('div','',muted('Router uptime'),h.uptime==null?'—':duration(h.uptime)),
        e('div','',muted('Estimated poll coverage'),coverage),
        e('div','',muted('Time monitored'),h.monitored==null?'—':duration(h.monitored))),
        muted('Successful polling time since monitoring started this boot. Coverage includes periods with no clients.'));
      for(const section of [fold('health',monitor),fold('hour',heatmap(stats)),fold('usage',usage(summary.days))])
        if(section)body.append(section);
      const panels=[fold('day',calendarPanel(stats)),fold('rank',rankings(stats))].filter(Boolean);
      if(panels.length)body.append(panels.length===1?panels[0]:e('div','split',panels));
    }
    const list=stats.selected;
    const picked=typeof selection==='number'?weekdays[Math.floor(selection/24)]+' '+pad(selection%24)+':00':selection;
    const daily=typeof selection==='string';
    const samples=selection==null?measured:daily?measured.filter(r=>r.date===selection):[];
    let devicesInRange=attachTraffic(selection==null?allGroups:deviceGroups(list,cal,selection),samples,selection==null||daily);
    if(daily&&['rx','tx','data'].includes(metric))devicesInRange=devicesInRange.filter(g=>g.bytes?.[metric]>0);
    const groups=sortGroups(devicesInRange);
    const exportCSV=()=>exportRows(groups.map(g=>({
      ...byteFields(g),mac:g.mac,iface:g.latest.iface,ip:g.latest.ip,duration_seconds:total(g),
      sessions:g.rows.length,state:current(g.mac).state,first_in_range:g.first,last_in_range:g.last
    })),'totals');
    const box=panel(between(row(title('Devices · '+groups.length),
      picked?btn(picked+' ×',()=>{selection=null;page=0;draw();},'chosen'):null),
      btn('Export CSV',exportCSV,'primary')),sortControls(),
      typeof selection==='number'?muted('Traffic totals are available by day only.'):muted('Device data covers whole days for matching devices across all connections. — means no measurement.'),
      muted('Time online excludes gaps. Wired activity is estimated. Select a device for its timeline and history.'),groupTable(groups));
    // Keep the search input mounted while typing and put matches before charts.
    if(tab==='Overview' && selection===null && Object.values(filters).some(v=>v.trim())){
      body.prepend(box);
    } else if(tab==='Overview' && selection!==null){
      const split=body.querySelector('.split');
      if(typeof selection==='number')body.insertBefore(box,split);
      else body.append(box);
      box.scrollIntoView({block:'nearest'});
    } else body.append(box);
  }
  async function call(method,args={}) {
    const data=await request(method,args);
    if(!data||typeof data!=='object'||data.error)throw Error('Request failed');
    return data;
  }
  async function openDevice(mac,before=0,back=false) {
    const id=++detailSeq;
    if(detail!==mac){focusDay=typeof selection==='string'?selection:to;aliasDraft=current(mac).local_alias||'';cursor=[0];}
    detail=mac;editing=false;page=0;past=[];notice='';controls();draw();
    try {
      const response=await call('device_history',{mac,before});
      if(id!==detailSeq||disposed)return;
      if(back)cursor.pop();else if(before && cursor[cursor.length-1]!==before)cursor.push(before);
      past=rows(response);draw();
    } catch(_){if(id===detailSeq)message('Could not load device history. Refresh to retry.');}
  }
  async function saveName(value) {
    const mac=detail;
    try {
      const args={mac,alias_hex:hexName(value)};
      const reply=await call('set_alias',args);
      if(!reply.ok)throw Error();
      if(detail!==mac)return;
      aliasDraft=value.trim();editing=false;
      if(await refresh()) message(aliasDraft?'Alias saved.':'Local alias cleared.');
    } catch(_){message('Could not update alias. Use up to 64 printable characters and check write access.');}
  }
  function drawDevice() {
    const d=current(detail);
    const fields=items=>e('div','fields',items.map(([k,v])=>e('div','',muted(k),nominal(v))));
    const text=input('text',aliasDraft,v=>{aliasDraft=v;editing=true;},'Friendly name');
    text.onfocus=()=>{editing=true;};
    text.onblur=()=>{editing=aliasDraft!==(d.local_alias||'');};
    text.onkeydown=ev=>{if(ev.key==='Enter')saveName(text.value);};
    const list=past.slice(0,200);
    const back=btn('Newer',()=>openDevice(detail,cursor[cursor.length-2],true));
    const next=btn('Older',()=>openDevice(detail,list[list.length-1].id));
    back.disabled=cursor.length===1;next.disabled=past.length<=200;
    const range=sessions.filter(r=>r.mac===detail);
    const detailPanel=panel(between(title(name(d)),badge(d.state)),
      fields([['Manufacturer (OUI)',manufacturer(d)],['MAC address',d.mac],['Hostname',d.hostname],['GL.iNet name',d.vendor_alias],['Latest IP',d.ip],
        ['Interface',connection(d.iface)],['Current duration',currentTime(d)],['First recorded',stamp(d.first_observed)],['Last seen',stamp(d.last_observed)],['Native timestamp',stamp(d.native_time)]]),
      e('div','row filters',label('Local alias',text),btn('Save alias',()=>saveName(text.value),'primary'),btn('Clear alias',()=>saveName(''))),
      profileEditor(d),
      muted('Local names take precedence over imported names. Clearing restores the original name.'));
    const daily=activity(range,cal).days;
    body.append(btn('‹ Back to '+tab,()=>switchTab(tab),'link'),detailPanel,
      panel(between(title('Activity · '+from+' – '+to),row(muted(span(daily.reduce((sum,day)=>sum+day.seconds,0))),btn('Export sessions CSV',()=>exportRows(range,'sessions'))))),
      usage(daily,true),timeline(daily),
      panel(between(title('All retained sessions'),row(back,next)),muted('Newest first · Batch '+cursor.length),sessionTable(list)));
  }
  async function maintenance(){
    const area=e('div','maintenance'), status=e('div','notice','Checking database and firmware preservation…');
    status.setAttribute('role','status');
    body.append(status,area);
    const manage=async(op,arg='')=>{
      const res=await request('manage',{op,arg});
      if(!res||res.error)throw Error(res?.error||'Management request failed');
      return res;
    };
    let busy=false;
    function action(name,fn,style=''){
      return btn(name,async()=>{
        if(busy)return;
        busy=true; status.hidden=false; status.textContent='Working…';
        try{status.textContent=await fn()||'Cancelled.';}
        catch(err){status.textContent=err.message||'Request failed. Check admin access.';}
        finally{busy=false;}
      },style);
    }
    const save=(name,data)=>{
      const a=e('a');a.href=URL.createObjectURL(new Blob([data]));a.download='client-history-'+name;
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    };
    const fields=items=>e('div','fields',items.map(([k,v])=>e('div','',muted(k),String(v))));
    let x;
    try{x=await manage('inspect');}
    catch(_){status.textContent='Recovery tools require administrator access and the matching router package.';return;}
    status.hidden=true;
    const h=health;
    const pass=input('password','',()=>{},'Optional password');
    pass.autocomplete='new-password';
    pass.disabled=!window.crypto?.subtle;
    async function protect(bytes,decrypt){
      if(!window.crypto?.subtle||!pass.value)throw Error('Use HTTPS and supply the backup password.');
      const enc=new TextEncoder(), salt=decrypt?bytes.slice(4,20):crypto.getRandomValues(new Uint8Array(16));
      const iv=decrypt?bytes.slice(20,32):crypto.getRandomValues(new Uint8Array(12));
      const key=await crypto.subtle.importKey('raw',enc.encode(pass.value),'PBKDF2',false,['deriveKey']);
      const aes=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      if(decrypt)return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv},aes,bytes.slice(32)));
      return new Blob(['CHE1',salt,iv,await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,bytes)]);
    }
    async function download(op){
      const {ticket,bytes}=await manage(op);
      if(!bytes||bytes>33554432)throw Error('Browser backups are limited to 32 MiB compressed.');
      const out=new Uint8Array(bytes);
      for(let i=0;i<bytes;){
        const part=atob((await manage('get',ticket+','+i)).data);
        if(!part.length)throw Error('Transfer interrupted');
        out.set(Uint8Array.from(part,c=>c.charCodeAt(0)),i);i+=part.length;
        status.textContent='Downloading '+Math.floor(i*100/bytes)+'%';
      }
      save(today+(pass.value?'.ch9.enc':'.ch9'),pass.value?await protect(out,false):out);
      return 'Download requested. Confirm the file is saved off the router before upgrading.';
    }
    const file=e('input');file.type='file';
    const preview=e('div');
    const scope=select([['full','Everything'],['history','Device history'],['profiles','Profiles and local aliases'],['config','Retention and power policy']],'full',()=>{});
    async function upload(){
      preview.replaceChildren();
      const f=file.files[0];
      if(!f||f.size>33554500)throw Error('Choose a backup of up to 32 MiB.');
      let bytes=new Uint8Array(await f.arrayBuffer());
      if(String.fromCharCode(...bytes.slice(0,4))==='CHE1')bytes=await protect(bytes,true);
      const t=(await manage('begin')).ticket;
      for(let i=0;i<bytes.length;i+=9216){
        status.textContent='Uploading '+Math.floor(i*100/bytes.length)+'%';
        await manage('put',[t,i,btoa(String.fromCharCode(...bytes.slice(i,i+9216)))].join(','));
      }
      const r=await manage('preview',t);
      preview.append(fields([['Created',stamp(r.created)],['Firmware',r.firmware],['Version',r.version],['Devices',r.devices],['Sessions',r.sessions],['Profiles',r.profiles]]),
        row(label('Replace',scope),action('Restore selected data',()=>restore('restore',r.ticket+','+scope.value),'primary')));
      return 'Checksum and database verified. Review the selection before restoring.';
    }
    async function restore(op,arg){
      if(!confirm('Replace the selected records? A rollback copy will be created. Restored sessions will be closed at their last observation.'))return;
      await manage(op,arg);retention=0;await refresh();message('Restore completed.');return 'Restored.';
    }
    file.onchange=()=>preview.replaceChildren();
    const power=select([['auto','Automatic'],['balanced','Balanced'],['battery','Battery saver'],['performance','Performance'],['custom','Custom']],x.power,()=>{});
    const number=(v,min,max)=>{const n=input('number',v,()=>{});n.min=min;n.max=max;n.required=true;return n;};
    const poll=number(x.poll,5,60),flush=number(x.flush,5,60),idle=number(x.idle,0,120);
    power.onchange=()=>{poll.disabled=flush.disabled=power.value!=='custom';};power.onchange();
    const detail=select([[0,'Keep full detail'],[30,'30 days'],[90,'90 days']],x.detail,()=>{});
    const schedule=select([['off','Off'],['daily','Daily · 7 slots'],['weekly','Weekly · 4 slots']],x.schedule,()=>{});
    schedule.disabled=h.storage!=='usb';
    const policy=action('Save policy',async()=>{
      if([poll,flush,idle].some(n=>!n.reportValidity()))throw Error('Check interval limits');
      if(+detail.value&&detail.value!=x.detail&&!confirm('Older session details and raw observations will be removed at maintenance. Download a backup first.'))return;
      await manage('policy',[power,poll,flush,idle,detail,schedule].map(n=>n.value).join(','));
      return 'Saved. Power changes take effect at the next poll. Summaries run during maintenance.';
    },'primary');
    const usb=h.storage==='usb';
    const drives=await manage('drives').catch(()=>({}));
    const destinations=[['internal','Internal flash'],['ram','RAM only'],...(drives.drives||[]).map(d=>['usb,'+d,'/mnt/'+d])];
    const target=select(destinations,usb?'usb,'+drives.current:h.storage,()=>{});
    const limit=number(drives.limit||h.max_mb,1,1024),reserve=number(drives.reserve||2048,512,65536);
    const migrate=action('Apply storage settings',async()=>{
      if(!target.value||!limit.reportValidity()||!reserve.reportValidity())throw Error('Check destination and limits');
      if(!confirm('This restarts collection. Save a backup first. RAM-only history will be lost on reboot. Continue?'))return;
      await manage('storage',[target.value.includes(',')?target.value:target.value+',',limit.value,reserve.value].join(','));
      return 'Storage updated. Refresh to check persistence after the next poll.';
    });

    area.append(
      panel(title('Firmware upgrade'),fields([['Live database',x.integrity?'Verified':'Check failed'],['System backup list',x.preserved?'Database and configuration listed':usb?'Retain the USB drive':'Preservation unconfirmed'],['Local fallback',x.backup?'Verified':'Unavailable']]),
        muted('Save a full backup to another device. Enable Keep Settings if supported. After flashing, reinstall the compatible package, check the history and restore if needed. A reset can erase all internal copies.'),
        row(action('Prepare for upgrade',()=>download('prepare'),'primary'),action('Download backup',()=>download('export'))),
        label('Backup password',pass),muted(pass.disabled?'Encryption requires HTTPS. Downloads are unencrypted.':'Leave blank for an unencrypted file. Use the same password to restore.')),
      panel(title('Restore a backup'),muted('Use a trusted .ch9 or .ch9.enc file. Storage paths and router settings stay unchanged.'),
        row(file,action('Verify and preview',upload),x.rollback?action('Undo last restore',()=>restore('undo','')):null),preview),
      panel(title('Power and collection'),fields([['Active profile',h.power||'Pending'],['Battery',h.battery>=0?h.battery+'% · '+h.charging:'No telemetry'],['Polling',h.poll+' s'],['Checkpoint',h.checkpoint+' min']]),
        e('div','row filters',label('Power mode',power),label('Custom poll (s)',poll),label('Custom checkpoint (min)',flush),label('Idle poll (s)',idle)),
        muted('Automatic uses balanced timing when plugged in or telemetry is unavailable. On battery it polls every 30 seconds, or 60 below 20%. Idle polling starts after five empty minutes. Set 0 to disable. Longer intervals can miss brief connections.')),
      panel(title('Storage and retention'),fields([['Storage',h.storage],['Reclaimable',x.reclaim+' KiB'],['Archived totals',x.summaries],['Last checkpoint',stamp(h.last_sync)]]),
        e('div','row filters',label('Keep detailed sessions',detail),label('USB backup rotation',schedule),policy),
        muted('Older sessions become daily totals by end date, then monthly after a year. Archives are separate from overview charts and expire with history retention. USB rotation requires USB storage and writes unencrypted files.'),
        row(action('Compact database',async()=>{await manage('compact');return 'Compaction completed.';}),
          action('Export summaries',async()=>{
            const data=rows(await manage('archive'));
            if(!data.length)return 'No summaries yet.';
            save('archive.csv',['mac,period,seconds,count',...data.map(r=>[r.mac,r.period,r.seconds,r.count].map(csvCell).join(','))].join('\n'));
            return data.length===1001?'First 1,001 summaries exported.':'Summaries exported.';
          }))),
      panel(title('Storage location'),fields([['Limit used',Math.ceil(h.used_kb/(h.max_mb*1024)*100)+'%'],['USB rotation',['No result yet','OK','Failed'][x.scheduled||0]],['Estimated time to limit',h.days_left>=0?h.days_left+' days':'Measuring growth']]),
        e('div','row filters',label('Destination',target),label('Size limit (MiB)',limit),label('Free reserve (KiB)',reserve),migrate),
        muted('Changing location copies history to an empty destination and leaves the old database in place. RAM is volatile. Use a trusted USB drive.')),
      panel(title('Diagnostics'),fields([['Unexpected restarts',h.restarts||0],['Skipped checkpoints',h.skipped||0],['Checkpoint failures',h.failures||0],['Unmonitored since start',Math.max(0,h.elapsed-h.monitored)+' s']]),
        action('Download redacted report',()=>{save('diagnostics.json',JSON.stringify({version:historyVersion,backend:info.backend,health:h,storage:x},null,2));return 'Report excludes client identities and addresses.';})));
  }
  function drawSettings(){
    const h=health;
    const cycle=select(Array.from({length:31},(_,i)=>i+1),cycleDay,()=>{editing=true;});
    const cell=input('text',cellDevice,()=>{editing=true;},'auto, off or wwan0');
    const billing=btn('Save billing cycle',async()=>{
      const dev=cell.value.trim();
      if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,14}$/.test(dev)){message('Enter auto, off or a network device name.');return;}
      try{
        const result=await call('manage',{op:'billing',arg:cycle.value+','+dev});
        if(!result.ok)throw Error();
        cycleDay=Number(cycle.value);cellDevice=dev;editing=false;
        message('Billing cycle saved.');
      }catch(_){message('Could not save billing settings. Check admin access.');}
    },'primary');
    body.append(panel(title('Billing cycle and traffic'),
      e('div','row filters gap',label('Cycle start day',cycle),label('Cellular interface',cell),billing),
      muted('Router time · '+clock.zone+' · Short months use their last day. Current cycle ends today.'),
      muted('Use auto for a single detected mobile interface, off to disable, or enter a Linux interface name such as wwan0.'),
      muted('Detected counters · '+(meters||'Awaiting samples'))));
    const days=select([30,90,365,730],retention,()=>{editing=true;});
    const apply=btn('Apply',async()=>{
      const v=Number(days.value);
      if(v<retention&&!window.confirm('Delete older sessions and observations on the next poll?'))return;
      try {
        if(!(await call('set_settings',{retention:v})).ok)throw Error();
        retention=v;editing=false;message('Retention saved.');
      }catch(_){message('Could not save retention. Check your write access.');}
    },'primary');
    apply.disabled=!retention;
    body.append(panel(title('History retention'),e('div','row filters gap',label('Keep history for (days)',days),apply),
      muted('Reducing retention deletes older sessions and observations.')),
      panel(title('Collector and storage'),e('div','fields',[
        ['Backend',info.backend],['Collector',h.collector],['Imports',h.imports],['Storage',h.storage],
        ['Persistence',h.persistence],['Last checkpoint',stamp(h.last_sync)],['Database',h.used_kb+' KiB / '+h.max_mb+' MiB'],
        ['Free',h.free_kb+' KiB'],['Poll interval',h.poll+' s'],['Grace period',h.grace+' s'],['Checkpoint interval',h.checkpoint+' min']
      ].map(([k,v])=>e('div','',muted(k),nominal(v)))),muted('Configure collection and storage in /etc/config/client_history.')));
  }
  async function refresh() {
    const id=++seq;
    loading=true;
    try {
      const devices=await call('devices');
      if(id!==seq||disposed)return;
      if(!devices.now)throw Error('Missing router time');
      const c=routerClock(devices.timezone||'UTC');
      const lastToday=today;
      today=c.stamp(devices.now).slice(0,10);
      if(!from){from=shift(today,-6);to=today;}
      const dates=calendar(c,from,to);
      const args={start:dates.a,end:dates.b};
      const [a,b,config]=await Promise.all([call('history',args),call('observations',args),call('settings')]);
      if(id!==seq||disposed)return;
      // Offline devices and cellular WAN can still have recorded traffic.
      // Older backends omit this flag, so only skip on an explicit zero.
      const settings=rows(config)[0]||{};
      const usageData=settings.has_traffic===0?{rows:[]}:await call('traffic',args).catch(()=>null);
      if(id!==seq||disposed)return;
      const first=!cal;
      clock=c;cal=dates;rangeKey=from+to;
      received=performance.now();info=devices;health=info.health||{};stale=!info.last_poll||info.now-info.last_poll>3*(health.poll||15);
      db=new Map(rows(info).map(r=>[r.mac,{...r,state:stale?'unknown':r.state||(r.online?'online':'offline')}]));
      sessions=rows(a);events=rows(b);
      const previousDay=cycleDay;
      retention=Number(settings.retention)||0;cycleDay=Number(settings.start_day)||1;
      cellDevice=settings.cell||'auto';meters=settings.meters||'';
      const datesByStart=new Map(cal.days.map(d=>[d.a,d.day]));
      traffic=usageData?rows(usageData).map(r=>({...r,date:datesByStart.get(r.day)||c.stamp(r.day).slice(0,10)})):[];
      notice=!usageData?'Could not load traffic records. Refresh to retry.':traffic.length>=20001?'Traffic query limit reached. Choose a shorter range.':'';
      loading=false;
      if(first||previousDay!==cycleDay||lastToday!==today)controls();
      if(detail) {
        const mac=detail, token=++detailSeq;
        const result=await call('device_history',{mac,before:cursor[cursor.length-1]});
        if(id!==seq||token!==detailSeq||disposed)return;
        past=rows(result);
      }
      draw();
      return true;
    }catch(_){
      if(id!==seq||disposed)return;
      loading=false;stale=true;detail=null;detailSeq++;editing=false;
      db.clear();sessions=[];events=[];traffic=[];past=[];info={};health={};cal=null;retention=0;
      body.replaceChildren();tools.replaceChildren();nav.replaceChildren();
      message('Unable to load Client History. Check the collector and admin session, then refresh.');
      draw();
    }
  }
  header.append(muted('Loading Client History…'));
  refresh();
  const timer=setInterval(()=>{
    if(!root.isConnected){destroy();return;}
    if(tab!=='Backup & recovery'&&!document.hidden&&!editing&&!loading)refresh();
  },30000);
  const ticker=setInterval(()=>{
    if(!root.isConnected){destroy();return;}
    if(!document.hidden){
      body.querySelectorAll('.running').forEach(tick);
      body.querySelectorAll('.total-time').forEach(renderTotal);
    }
  },1000);
  function destroy(){disposed=true;clearInterval(ticker);clearInterval(timer);}
  return destroy;
}
