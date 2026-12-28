module.exports = (function () {
  'use strict';
  // SDK4 replaces the literal sid placeholder and applies its session handling.
  async function call(method, args) {
    if (typeof window.$rpcRequest !== 'function') throw Error('SDK4 RPC unavailable');
    const result = await window.$rpcRequest('call', ['sid', 'clienthistory', method, args || {}]);
    if (!result || result.error || typeof result !== 'object') throw Error('Request rejected');
    return result;
  }
  function rows(reply) { return Array.isArray(reply.rows) ? reply.rows : []; }
  function shift(day, n) {
    return new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  }
  function clock(zone) {
    const fmt = new Intl.DateTimeFormat('en-GB', {timeZone:zone,year:'numeric',month:'2-digit',
      day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    function stamp(t) {
      if (!t) return '—';
      const p = {};
      fmt.formatToParts(new Date(t*1000)).forEach(x => { p[x.type]=x.value; });
      return p.year+'-'+p.month+'-'+p.day+' '+p.hour+':'+p.minute+':'+p.second;
    }
    const midnights = {};
    function midnight(day) {
      if (day in midnights) return midnights[day];
      const target = Date.parse(day+'T00:00:00Z')/1000;
      let t=target;
      for (let i=0;i<4;i++) t+=target-Date.parse(stamp(t).replace(' ','T')+'Z')/1000;
      return midnights[day]=t;
    }
    return {stamp,midnight};
  }
  function csv(v) {
    let s=String(v==null?'':v);
    if (/^\s*[=+@-]|^[\t\r\n]/.test(s)) s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  }
  const css = `
  .ch5{--accent:var(--gl-primary-color,var(--el-color-primary,var(--primary-color,#079da9)));--line:rgba(133,150,162,.26);font:inherit;color:inherit;max-width:1200px;margin:auto;padding:16px;line-height:1.55}
  .ch5 *{box-sizing:border-box}.ch5 .bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .ch5 .spread{justify-content:space-between}.ch5 h2,.ch5 h3{font-weight:500;color:inherit;margin:0}
  .ch5 h2{font-size:21px}.ch5 h3{font-size:16px}.ch5 .muted{opacity:.76;font-size:13px}
  .ch5 .panel{border:1px solid var(--line);border-radius:8px;margin-top:16px;padding:18px;background:var(--gl-card-bg-color,var(--el-bg-color,rgba(140,160,175,.045)))}
  .ch5 .metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .ch5 .metrics strong{display:block;font-size:26px;font-weight:500;line-height:1.3}
  .ch5 button,.ch5 input,.ch5 select{color:inherit;background:transparent;border:1px solid var(--line);border-radius:5px;padding:7px 12px;font:inherit;max-width:100%;min-height:34px}
  .ch5 select option{color:CanvasText;background:Canvas}.ch5 button{cursor:pointer}.ch5 button:hover,.ch5 input:focus{border-color:var(--accent)}
  .ch5 button:disabled{opacity:.5;cursor:default}.ch5 button.chmain{background:var(--accent);color:#fff;border-color:var(--accent)}
  .ch5 .tabs{margin:18px 0 14px;border-bottom:1px solid var(--line)}
  .ch5 .tabs button{border:0;border-radius:0;border-bottom:3px solid transparent;padding:9px 8px}
  .ch5 .tabs button.active{border-color:var(--accent);color:var(--accent);font-weight:600}
  .ch5 .scroll{overflow:auto;max-height:520px;margin:10px 0}.ch5 table{border-collapse:collapse;width:100%;font-size:13px;color:inherit}
  .ch5 th,.ch5 td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
  .ch5 th,.ch5 tr:hover{background:rgba(130,150,160,.09)}.ch5 .ok{color:var(--accent);font-weight:600}
  .ch5 .cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin:12px 0;text-align:center}
  .ch5 .cal button{padding:5px 0}.ch5 .cal small{display:block;font-size:11px}
  .ch5 .track{width:165px;height:10px;position:relative;background:var(--line);border-radius:4px;overflow:hidden}
  .ch5 .track span{position:absolute;height:100%;background:var(--accent)}
  .ch5 .warn{border-left:3px solid #e59a34;padding:8px 12px;margin-top:12px;background:rgba(229,154,52,.09)}
  @media(max-width:620px){.ch5{padding:8px}.ch5 .panel{padding:10px}.ch5 .metrics{gap:5px}.ch5 .metrics strong{font-size:21px}.ch5 .tabs{gap:3px}.ch5 .tabs button{padding:8px 5px}.ch5 .cal{gap:3px}}
  `;
  return {
    name:'clienthistory',
    data() { return {devices:[],sessions:[],events:[],info:{},zone:'UTC',day:'',loaded:'',
      tab:'History',filter:'',busy:false,saving:false,problem:'',notice:'',retention:0,choice:0}; },
    mounted() {
      this.refresh();
      this._timer=setInterval(()=>{if(!document.hidden) this.refresh();},30000);
    },
    beforeDestroy() { clearInterval(this._timer); this._gone=true; },
    methods:{
      async refresh() {
        if (this.busy) {this._again=true;return;}
        this.busy=true;
        try {
          const d=await call('devices');
          if (!d.now) throw Error('No status');
          try {clock(d.timezone||'UTC');this.zone=d.timezone||'UTC';} catch(e) {this.zone='UTC';}
          const c=clock(this.zone);
          if (!this.day) this.day=c.stamp(d.now).slice(0,10);
          this.devices=rows(d); this.info=d;
          if (!this.retention) {
            const cfg=rows(await call('settings'))[0];
            if (cfg) this.retention=this.choice=cfg.retention;
          }
          const month=this.day.slice(0,7), first=month+'-01';
          const range={start:c.midnight(first),end:c.midnight(shift(first,32).slice(0,7)+'-01')};
          if (this.loaded!==month || this.tab==='History') {
            const [a,b]=await Promise.all([call('history',range),call('observations',range)]);
            if (this.day.slice(0,7)===month) {
              this.sessions=rows(a);this.events=rows(b);this.loaded=month;
            }
          }
          this.problem='';
        } catch(e) {
          this.problem='Could not refresh Client History. Check your GL.iNet session and the collector, then retry.';
          this.retention=this.choice=0;this.notice='';this.info={};this.sessions=[];this.devices=[];this.events=[];this.loaded='';
        } finally {
          this.busy=false;
          if (this._again && !this._gone) {this._again=false;this.refresh();}
        }
      },
      async save() {
        if (this.choice<this.retention && !window.confirm('Older sessions and observations will be deleted on the next poll. Continue?')) return;
        this.saving=true;
        const value=this.choice;
        try {
          const r=await call('set_settings',{retention:value});
          if(!r.ok) throw Error('Save failed');
          this.retention=value;this.notice='Retention saved.';
        } catch(e) {this.notice='Could not save. Check your admin session.';}
        finally {this.saving=false;}
      },
      download(records) {
        const keys=['type','name','mac','ip','iface','start','last_seen','ended','state','reason','seen','source','rx','tx'];
        const text=[keys.join(',')].concat(records.map(r=>keys.map(k=>csv(r[k])).join(','))).join('\r\n');
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
        a.download='client-history-'+this.day+'.csv';document.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      }
    },
    render(h) {
      const el=(tag,cls,kids)=>h(tag,{class:cls},kids);
      const btn=(s,fn,cls='',disabled=false)=>h('button',{class:cls,attrs:{type:'button',disabled},on:{click:fn}},[s]);
      const bar=kids=>el('div','bar spread',kids), note=s=>el('p','muted',[s]);
      const table=(headers,items)=>items.length?el('div','scroll',[h('table',[
        h('thead',[h('tr',headers.map(s=>h('th',[s])))]),
        h('tbody',items.slice(0,500).map(row=>h('tr',row.map(v=>h('td',[v==null||v===''?'—':StringOrNode(v)]))))),
      ]),items.length>500?note('First 500 rows shown. Narrow the search to see more.'):null]):note(this.busy?'Loading…':'No matching records.');
      function StringOrNode(v) {return typeof v==='object'?v:String(v);}
      const c=clock(this.zone), stamp=c.stamp, d=this.info;
      const health=d.health||{};
      const stale=!d.last_poll||d.now-d.last_poll>3*(health.poll||15);
      const state=r=>stale?'Unknown':(r.state||(r.online?'online':'offline'));
      const storage=health.storage?[health.storage,health.used_kb+' KiB / '+health.max_mb+' MiB',health.free_kb+' KiB free',
        'Collector '+health.collector,'Imports '+health.imports,'Storage '+health.persistence].join(' · '):'Waiting for collector health';
      const alert=health.storage && (health.collector!=='ok'||health.imports!=='ok'||health.recovered||!['ok','volatile'].includes(health.persistence));
      const match=r=>[r.name,r.mac,r.ip,r.iface].join(' ').toLowerCase().includes(this.filter.trim().toLowerCase());
      const count=this.devices.filter(x=>x.online).length;
      const metric=(label,value,cls)=>el('div','panel',[el('strong',cls,[String(value)]),el('span','muted',[label])]);
      const content=[
        h('style',[css]),bar([h('h2',['Client History']),btn(this.busy?'Refreshing…':'Refresh',()=>this.refresh(),'',this.busy)]),
        note([d.backend||'Detecting backend',this.zone,'Last poll '+stamp(d.last_poll)].join(' · ')),
        this.problem?el('div','warn',[this.problem]):stale&&!this.busy?el('div','warn',['Collector status is stale. Online counts are unavailable.']):null,
        el('div','metrics',[metric('Online',stale?'—':count,'ok'),metric('Offline',stale?'—':this.devices.filter(x=>state(x)==='offline').length),metric('Known devices',d.now?this.devices.length:'—')]),
        el('div',alert?'warn':'muted',[storage+(health.recovered?' · Recovered from backup':'')]),
        note(['idle','unknown'].map(k=>this.devices.filter(x=>state(x).toLowerCase()===k).length+' '+k).join(' · ')),
        el('div','bar tabs',['History','Devices','Settings'].map(t=>btn(t,()=>{this.tab=t;if(t==='History')this.refresh();},t===this.tab?'active':'')))
      ];
      const search=h('input',{attrs:{type:'search',placeholder:'Name, MAC or IP','aria-label':'Search clients'},domProps:{value:this.filter},on:{input:e=>{this.filter=e.target.value;}}});
      if(this.tab==='Devices'){
        content.push(search,table(['Name','MAC','IP address','Interface','Status','First observed','Last seen','Native timestamp'],
          this.devices.filter(match).map(r=>[r.name,r.mac,r.ip,r.iface,el('span',state(r)==='online'?'ok':'',[state(r)]),stamp(r.first_observed),stamp(r.last_observed),stamp(r.native_time)])));
      } else if(this.tab==='Settings'){
        content.push(el('div','panel',[h('h3',['History retention']),note('Older sessions and imported observations are removed on the next successful poll.'),
          el('div','bar',[h('select',{attrs:{'aria-label':'Retention',disabled:this.saving||!this.retention},on:{change:e=>{this.choice=+e.target.value;this.notice='';}}},
          [30,90,365,730].map(n=>h('option',{domProps:{value:n,selected:n===this.choice}},[n+' days']))),
          btn(this.saving?'Saving…':'Apply',()=>this.save(),'chmain',this.saving||!this.retention||this.choice===this.retention)]),
          note(this.notice),note(storage),note('Poll '+(health.poll||15)+'s · Grace '+(health.grace||0)+'s · '+(health.storage==='ram'?'RAM only':('Checkpoint every '+(health.checkpoint||5)+' min · Last sync '+stamp(health.last_sync)))),
          note('Configure collection and storage in /etc/config/client_history.')]));
      } else if(this.day) {
        const first=this.day.slice(0,7)+'-01', end=shift(first,32).slice(0,7)+'-01';
        const choose=day=>{if(!day||day<'1970-01-02'||day>'2285-12-31')return;this.day=day;if(this.loaded!==day.slice(0,7))this.refresh();};
        const current=this.loaded===this.day.slice(0,7);
        const sessions=current?this.sessions.filter(match):[], events=current?this.events.filter(match):[];
        const days=['Mo','Tu','We','Th','Fr','Sa','Su'].map(s=>el('span','muted',[s]));
        for(let i=0;i<(new Date(first+'T00:00:00Z').getUTCDay()+6)%7;i++)days.push(h('span'));
        let list=[],obs=[],a,b;
        for(let day=first;day<end;day=shift(day,1)){
          const start=c.midnight(day),stop=c.midnight(shift(day,1));
          const live=sessions.filter(r=>r.start<stop&&r.last_seen>=start);
          const historical=events.filter(r=>r.seen>=start&&r.seen<stop);
          const n=new Set(live.concat(historical).map(r=>r.mac)).size;
          if(day===this.day){list=live;obs=historical;a=start;b=stop;}
          days.push(h('button',{class:day===this.day?'chmain':'',attrs:{type:'button','aria-label':day+', '+n+' devices'},on:{click:()=>choose(day)}},
            [String(+day.slice(-2)),h('small',[n?String(n):'—'])]));
        }
        content.push(bar([el('div','bar',[btn('‹',()=>choose(shift(first,-1))),h('strong',[first.slice(0,7)]),btn('›',()=>choose(end)),btn('Today',()=>choose(stamp(d.now||Date.now()/1000).slice(0,10)))]),search]),
          el('div','cal',days),note('Daily counts include distinct devices from sessions and imported records.'),
          bar([h('h3',[this.day+' · '+list.length+' sessions']),btn('Export CSV',()=>this.download(list.map(x=>({...x,type:'session'})).concat(obs.map(x=>({...x,type:'import'})))),'chmain',!list.length&&!obs.length)]));
        if(this.sessions.length>=20001||this.events.length>=20001)content.push(el('div','warn',['Monthly query limit reached. Results may be incomplete.']));
        content.push(table(['Device','IP address','Interface','00:00 – 24:00','First seen','Last seen','Status'],list.map(r=>{
          const x=Math.max(a,r.start),y=Math.min(b,r.last_seen);
          return [r.name?h('div',[r.name,el('div','muted',[r.mac])]):r.mac,r.ip,r.iface,el('div','track',[h('span',{style:{left:100*(x-a)/(b-a)+'%',width:Math.max(1,100*(y-x)/(b-a))+'%'}})]),
            stamp(r.start),stamp(r.last_seen),r.ended==null?(stale?'Unknown':r.state||'Online'):r.reason];
        })),note('Wired presence is estimated from LAN traffic.'),
        h('h3',['Imported observations']),table(['Device','MAC','IP address','Interface','Time','Source','RX bytes','TX bytes'],obs.map(r=>[r.name,r.mac,r.ip,r.iface,stamp(r.seen),r.source,r.rx,r.tx])));
      }
      return el('section','ch5',content);
    }
  };
})();
