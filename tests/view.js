const assert=require('node:assert/strict');
const component=require('../files/usr/lib/client-history/gl-view.js');
const vm=Object.assign(component.data(),component.methods);
const now=Date.UTC(2026,11,27,18)/1000;
const replies={
  devices:{now,last_poll:now-2,backend:'OpenWrt',timezone:'Asia/Singapore',rows:[{name:'Lab',mac:'AB',online:1}]},
  settings:{rows:[{retention:365}]},
  history:{rows:[{mac:'AB',start:now-120,last_seen:now}]},
  observations:{rows:{}},set_settings:{ok:true}
};
global.window={confirm:()=>true,$rpcRequest:async(kind,[sid,name,fn,args])=>{
  assert.equal(kind,'call');assert.equal(sid,'sid');assert.equal(name,'clienthistory');
  if(fn==='history') assert.equal(args.start,Date.UTC(2026,10,30,16)/1000);
  if(fn==='set_settings')assert.equal(args.retention,90);
  return replies[fn];
}};
(async()=>{
  await vm.refresh();
  assert.equal(vm.problem,'');assert.equal(vm.day,'2026-12-28');
  assert.equal(vm.sessions.length,1);assert.equal(vm.events.length,0);
  vm.choice=90;await vm.save();assert.equal(vm.retention,90);
  const h=(tag,data,children)=>({tag,data,children});
  for (const tab of ['History','Devices','Settings']){
    vm.tab=tab;
    assert.ok(JSON.stringify(component.render.call(vm,h)).includes('Client History'));
  }
  window.$rpcRequest=async()=>{throw Error('Session expired')};
  await vm.refresh();assert.ok(vm.problem);assert.equal(vm.devices.length,0);
  console.log('PASS: SDK4 session calls, router timezone, views, settings and expiry');
})().catch(e=>{console.error(e);process.exitCode=1});
