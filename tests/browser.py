"""Smoke test both compiled interfaces with simulated platform RPCs."""
import csv, os, shutil, sys
from pathlib import Path
root=Path(sys.argv[1])
vue=sys.argv[2]
chrome=os.getenv("CHROME_BIN") or shutil.which('google-chrome') or shutil.which('chromium')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=chrome,args=['--no-sandbox','--disable-dev-shm-usage'])
 for platform in ['GL','LuCI']:
  page=b.new_page(viewport={'width':1080,'height':1070})
  errors=[]
  page.on('pageerror',lambda error:errors.append(str(error)))
  page.set_default_timeout(8000)
  page.set_content('<style>body{font:14px Arial;color:#414c59;background:#f3f6f9;--gl-primary-color:#087f85}</style><div id="app"></div>')
  page.evaluate("""()=>{
  window.module={exports:{}};
  const now=1798434000;
  const devs=['Office laptop','Studio tablet','Living room TV','Printer','Kitchen speaker','Test phone'].map((name,i)=>({name,known_since:now-20,hostname:name,mac:'02:00:11:33:44:5'+i,iface:['Wired / lan1','wlan0 / 5GHz','wlan1 / 2.4GHz','Wired / lan2','wlan0 / 5GHz','wlan2 / 6GHz'][i],ip:'192.168.8.'+(20+i),associated_since:i===0?now-125:null,current_start:i<4?now-60:null,online:i<4?1:0,state:i<4?'online':'offline',first_observed:now-1000000,last_observed:now-5}));
  devs[5].favourite=1;devs[5].last_observed=now-3600;
  const sessions=[];
  for(let i=0;i<70;i++){let start=now-8000-i*7400; sessions.push({...devs[(i*7)%6],id:80-i,start,last_seen:start+(i%5+1)*1200,ended:start+6000,reason:'Disconnected'});}
  Object.assign(sessions[0],{start:now-15,last_seen:now,ended:null,reason:null,moves:'1798433990 wlan1 → wlan0'});
  let billingDay=15;
  window.mock=async (f,a)=>{
    if(window.fail)throw Error('expired');
    if(f==='traffic'){
      const day=now-13*3600;
      return {rows:[{client:devs[0].mac,day,source:'nlbwmon',rx:1000000,tx:500000},
        {client:devs[1].mac,day:day-86400,source:'Wi-Fi wlan0',rx:0,tx:2000000},
        {client:'CELL',day,source:'Cellular wwan0',rx:20000000,tx:1000000}].filter(r=>r.day>=a.start&&r.day<a.end)};
    }
    if(f==='manage'&&a.op==='billing'){billingDay=Number(a.arg.split(',')[0]);return {ok:true};}
    if(f==='manage')return a.op==='inspect'?{power:'auto',poll:15,flush:15,idle:120,detail:0,schedule:'off',preserved:1,integrity:1,backup:1,reclaim:0,summaries:0}:{ok:true};
    if(f==='set_profile'){const d=devs.find(d=>d.mac===a.mac);d.icon=a.icon;d.favourite=a.favourite;d.category=decodeURIComponent(a.alias_hex.replace(/../g,h=>'%'+h));return {ok:true};}
    if(f==='set_alias'){const d=devs.find(d=>d.mac===a.mac);d.local_alias=decodeURIComponent(a.alias_hex.replace(/../g,h=>'%'+h));d.name=d.local_alias||d.hostname;return {ok:true};}
    if(f==='device_history') return {rows:sessions.filter(r=>r.mac===a.mac)};
    if(f==='history')return {rows:sessions.filter(r=>r.last_seen>=a.start&&r.start<a.end)};
    return {devices:{now,timezone:'Asia/Singapore',health:{uptime:5000,elapsed:100,monitored:90,collector:'ok',imports:'ok',storage:'internal',persistence:'ok',poll:15,used_kb:432,max_mb:8,free_kb:54135,checkpoint:5,grace:90},last_poll:now-5,backend:'GL.iNet + Ethernet',rows:devs},observations:{rows:[]},settings:{rows:[{retention:365,start_day:billingDay,cell:"auto"}]},set_settings:{ok:true}}[f]};
  window.$rpcRequest=async(k,[s,n,f,a])=>{if(s!=='sid'||n!=='clienthistory')throw Error();return mock(f,a)};
  }""")
  if platform=='GL':
   page.add_script_tag(path=vue)
   page.add_script_tag(path=root/"usr/lib/client-history/gl-view.js")
   page.evaluate('()=>{window.vm=new Vue(module.exports).$mount("#app")}')
  else:
   js=(root/'www/luci-static/resources/view/client-history/history.js').read_text()
   page.evaluate("""js=>{const view={extend:o=>o},rpc={declare:({method,params})=>(...args)=>mock(method,Object.fromEntries(params.map((k,i)=>[k,args[i]])))};
    let v=new Function('view','rpc',js)(view,rpc);document.body.append(v.render())}""",js)
  def click(name):page.get_by_role('button',name=name,exact=True).first.click()
  page.locator('.tile').first.wait_for()
  assert page.locator('.tile').count()==168
  assert page.locator('.usage-bar').count()==7
  assert '90.0%' in page.locator('.fields').first.inner_text()
  assert page.get_by_text('New',exact=True).count()==6
  search=page.get_by_role('searchbox')
  for width in [370,1080]:
   page.set_viewport_size({'width':width,'height':1070})
   amounts=page.locator('.combined .usage-bar').last.locator('.day-transfer')
   amounts.scroll_into_view_if_needed()
   assert amounts.is_visible() and amounts.evaluate('el=>el.scrollWidth<=el.clientWidth')
   assert amounts.locator('.legend-rx').inner_text()=='↓ 1 MB'
   assert amounts.locator('.legend-tx').inner_text()=='↑ 500 KB'
   search.fill('Office laptop')
   assert page.locator('.summary-row').count()==1
   assert search.evaluate('el=>el===document.activeElement')
   assert page.locator('.groups').bounding_box()['y'] < page.locator('.metrics').first.bounding_box()['y']
   search.fill('no match xyz')
   assert not page.locator('.summary-row').count()
   search.fill('')
   assert page.locator('.groups').bounding_box()['y'] > page.locator('.metrics').first.bounding_box()['y']
  click('Current cycle')
  assert page.get_by_label('Start date').input_value()=='2026-12-15'
  click('Previous cycle')
  assert page.get_by_label('Start date').input_value()=='2026-11-15'
  assert page.get_by_label('End date').input_value()=='2026-12-14'
  click('7 days')
  metric=page.get_by_label('Daily usage metric')
  assert metric.input_value()=='combined'
  day=page.locator('.usage-bar').last
  assert page.locator('.combined .bar-fill').count()==7
  assert day.locator('.bar-fill').count()==1
  assert page.locator('.combined .time-only').count()
  assert day.get_attribute('title') is None
  assert 'Download 1 MB' in day.get_attribute('aria-label') and 'Upload 500 KB' in day.get_attribute('aria-label')
  assert day.locator('.bytes-rx').bounding_box()['height'] > day.locator('.bytes-tx').bounding_box()['height']
  assert day.locator('.bytes-rx').count() and day.locator('.bytes-tx').count()
  assert 'Time online' in day.get_attribute('aria-label') and '1.5 MB' in day.inner_text()
  assert page.locator('.usage-bar').first.is_enabled()
  day.click()
  assert page.locator('.summary-row').count()>1
  click('2026-12-28 ×')
  metric.select_option('data')
  assert page.locator('.usage-totals').get_by_text('3.5 MB',exact=True).count()
  assert page.locator('.usage-bar').last.locator('.bytes-rx').count()
  assert page.locator('.usage-bar').last.locator('.bytes-tx').count()
  page.locator('.usage-bar').last.click()
  assert page.locator('.summary-row').count()==1
  click('2026-12-28 ×')
  metric.select_option('cell')
  assert page.get_by_text('Cellular WAN · 21 MB',exact=False).count()
  metric.select_option('rx')
  assert page.locator('.usage-bar').last.inner_text().startswith('1 MB')
  metric.select_option('tx')
  assert page.locator('.usage-bar').last.inner_text().startswith('500 KB')
  metric.select_option('seconds')
  page.get_by_label('Sort devices by').select_option('data')
  assert page.locator('.summary-row').first.get_by_text('Studio tablet').count()
  click('Reset sort')
  click('Hide Hourly heatmap')
  assert not page.locator('.tile').count()
  click('Show Hourly heatmap')
  click('Customize dashboard')
  page.get_by_role('checkbox',name='Daily usage').uncheck()
  assert not page.locator('.usage-bar').count()
  click('Restore defaults')
  click('Done')
  assert page.locator('tbody tr').count()==6
  assert page.locator('h2 .tag').inner_text().startswith('v')
  assert not page.get_by_text('Wi-Fi association',exact=True).count()
  assert page.locator('.summary-row').first.locator('td').count()==9
  assert not page.get_by_role('button',name='Sessions',exact=True).count()
  assert not page.get_by_label('Session view').count()
  assert page.get_by_text('Average online time',exact=True).count()
  assert page.get_by_text('1 h ago',exact=True).count()
  assert page.locator('.groups th').all_text_contents()==['Device','Connection','IP address','Time online','Download','Upload','Total data','Last seen','Status']
  sort=page.get_by_label('Sort devices by')
  second=page.get_by_label('Sort priority 2')
  assert sort.input_value()=='status' and second.input_value()=='duration'
  states=page.locator('.summary-row td:last-child')
  assert states.all_text_contents()==['online']*4+['offline']*2
  click('Status descending, reverse order')
  assert states.all_text_contents()==['offline']*2+['online']*4
  click('Reset sort')
  second.select_option('device')
  assert page.locator('.summary-row').first.get_by_text('Living room TV').count()
  click('Device ascending, reverse order')
  assert page.locator('.summary-row').first.get_by_text('Studio tablet').count()
  click('+ Add sort')
  assert page.get_by_label('Sort priority 3').input_value()=='duration'
  click('Remove Time online sort')
  sort.select_option('device')
  assert second.input_value()=='status'
  click('Reset sort')
  live=page.locator('.summary-row').filter(has_text='Office laptop').locator('.total-time')
  before=live.inner_text()
  page.wait_for_function('v=>Array.from(document.querySelectorAll(".summary-row")).some(r=>r.innerText.includes("Office laptop") && r.querySelector(".total-time").innerText!==v)',arg=before)
  assert page.evaluate("Array.from(document.querySelectorAll('.summary-row td')).every(c=>c.scrollWidth<=c.clientWidth+1)")
  assert not page.get_by_text('Disconnected',exact=True).count()
  assert page.locator('td .status-online').count() and page.locator('td .status-offline').count()
  assert page.locator('td [title="wlan0 / 5GHz"]').first.inner_text()=='5 GHz'
  assert page.locator('td [title="Wired / lan1"]').first.inner_text()=='Ethernet · LAN 1'
  if os.getenv('PREVIEW'): page.screenshot(path=platform+'-dashboard.png')
  page.locator('.tile').first.click()
  assert page.get_by_role('button',name='Mon 00:00 ×').count()==1
  click('Mon 00:00 ×')
  page.get_by_label('Calendar month').fill('2026-11')
  assert page.get_by_label('Start date').input_value()=='2026-11-01'
  click('7 days')
  click('More filters')
  page.get_by_label('MAC contains').fill('02:00:11:33:44:50')
  page.get_by_label('Connection').select_option('Ethernet')
  click('Devices')
  assert page.locator('tbody tr').count()==1
  click('Office laptop')
  page.get_by_text('Wi-Fi association',exact=True).wait_for()
  assert page.locator('.segments').count()
  page.get_by_label('Device icon').select_option('laptop')
  page.get_by_label('Group',exact=True).fill('Work')
  page.get_by_label('Favourite',exact=True).check()
  click('Save profile')
  page.get_by_text('Device profile saved.',exact=True).wait_for()
  assert page.get_by_label('Favourite',exact=True).is_checked()
  page.get_by_label('Local alias',exact=True).fill("Jo's 手机")
  click('Save alias')
  page.get_by_text('Alias saved.',exact=True).wait_for()
  assert page.get_by_role('heading',name="Jo's 手机").count()==1
  click('Clear alias')
  page.get_by_text('Local alias cleared.',exact=True).wait_for()
  click('‹ Back to Devices')
  click('Reset')
  click('Overview')
  with page.expect_download() as d:click('Export CSV')
  with open(d.value.path()) as f:
   totals=list(csv.DictReader(f))
   assert sum(int(r['total_bytes'] or 0) for r in totals)==3500000
   assert len(totals)==6 and sum(int(r['sessions']) for r in totals)==70
   assert all(int(r['duration_seconds'])>0 for r in totals)
   assert [r['state'] for r in totals]==['online']*4+['offline']*2
   for state in ['online','offline']:
    seconds=[int(r['duration_seconds']) for r in totals if r['state']==state]
    assert seconds==sorted(seconds,reverse=True)
  click('Office laptop')
  page.get_by_text('All retained sessions').wait_for()
  assert 'wlan1 → wlan0' in page.locator('tbody').inner_text()
  with page.expect_download() as raw:click('Export sessions CSV')
  with open(raw.value.path()) as f:
   records=list(csv.DictReader(f))
   assert len(records)==12 and 'start' in records[0]
   assert {r['mac'] for r in records}=={'02:00:11:33:44:50'}
  print(platform,d.value.suggested_filename,raw.value.suggested_filename)
  click('Backup & recovery')
  page.get_by_text('Database and configuration listed').wait_for()
  page.get_by_label('Power mode').select_option('custom')
  click('Save policy')
  page.get_by_text('Saved. Power changes',exact=False).wait_for()
  click('Settings')
  page.get_by_label('Cycle start day').select_option('31')
  click('Save billing cycle')
  page.get_by_text('Billing cycle saved.').wait_for()
  page.get_by_label('Keep history for (days)').select_option('730')
  click('Apply')
  page.get_by_text('Retention saved.').wait_for()
  page.set_viewport_size({'width':370,'height':760})
  page.evaluate("()=>document.body.style.background='#171f29'")
  click('Overview')
  if os.getenv('PREVIEW'): page.screenshot(path=platform+'-mobile.png')
  assert page.evaluate('document.documentElement.scrollWidth')<=370
  assert page.locator('.groups').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1')
  assert page.locator('.summary-row').count()==6
  page.get_by_label('Sort priority 2').select_option('ip')
  assert page.locator('.summary-row').first.get_by_text('Office laptop').count()
  assert page.evaluate('document.documentElement.scrollWidth')<=370
  metric.select_option("combined")
  page.evaluate('''()=>{
    const original=window.mock;
    window.trafficCalls=0;
    window.scenario='fresh';
    window.mock=async(f,a)=>{
      if(f==='traffic'){
        window.trafficCalls++;
        if(window.scenario!=='recorded')throw Error('traffic request failed');
      }
      const reply=await original(f,a);
      if(f==='settings')reply.rows[0].has_traffic=+['recorded','error'].includes(window.scenario);
      if(f==='devices'||f==='history'){
        reply.rows=window.scenario==='fresh'?[]:reply.rows.slice(0,1).map(r=>({...r,online:0,state:'offline',current_start:null,ended:r.last_seen}));
      }
      return reply;
    };
  }''')
  click('Refresh')
  assert page.locator('.summary-row').count()==0
  assert not page.locator('.notice').count()
  page.evaluate("()=>window.scenario='offline'")
  click('Refresh')
  assert page.locator('.summary-row').count()==1
  assert not page.locator('.notice').count()
  assert page.evaluate('window.trafficCalls')==0
  page.evaluate("()=>window.scenario='recorded'")
  click('Refresh')
  assert page.locator('.day-transfer').count()
  page.evaluate("()=>window.scenario='error'")
  click('Refresh')
  page.get_by_text('Could not load traffic records',exact=False).wait_for()
  page.evaluate('()=>window.fail=true')
  click('Refresh')
  page.get_by_text('Unable to load',exact=False).wait_for()
  assert not page.locator('tbody').count()
  assert not errors,errors
  page.close()
 b.close()
