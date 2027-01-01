const assert=require('node:assert/strict');
const fs=require('node:fs');
const {routerClock,calendar,shift,analyze,network,matches,hexName,csvCell,deviceGroups,totalSeconds,activity,duration,manufacturer,billingCycles,byteLabel,trafficTotals}=
  new Function(fs.readFileSync('ui/metrics.js','utf8')+
  '\nreturn {routerClock,calendar,shift,analyze,network,matches,hexName,csvCell,deviceGroups,totalSeconds,activity,duration,manufacturer,billingCycles,byteLabel,trafficTotals};')();
const c=routerClock('Asia/Singapore');
assert.equal(c.stamp(1798434000),'2026-12-28 13:00:00');
const ny=routerClock('America/New_York');
assert.equal(calendar(ny,'2026-03-08','2026-03-08').slots.length,23);
assert.equal(calendar(ny,'2026-11-01','2026-11-01').slots.length,25);
const cal=calendar(c,'2026-12-28','2026-12-29');
const t=cal.a;
const rows=[
 {mac:'a',start:t-100,last_seen:t+100},
 {mac:'a',start:t+200,last_seen:t+300},
 {mac:'b',start:t+86390,last_seen:t+86405},
 {mac:'b',start:t+172800,last_seen:t+172900}];
const stats=analyze(rows,cal,0);
assert.equal(stats.grid.length,168);
assert.equal(stats.grid[0],1);
assert.equal(stats.grid[23],1);
assert.equal(stats.grid[24],1);
assert.equal(stats.selected.length,2);
assert.equal(stats.dates.get('2026-12-28').size,2);
assert.equal(stats.seconds,215);
assert.equal(analyze(rows,cal,'2026-12-29').selected.length,1);
assert.equal(network('Wired / lan1'),'Ethernet');
assert.equal(network('phy0-ap0 / 2.4GHz'),'2.4 GHz');
assert.equal(network('5G'),'5 GHz');
assert.equal(network('wlan2 / 6GHz'),'6 GHz');
const f={q:'printer',mac:'aabb',ip:'10.',link:'Wi-Fi',state:'idle'};
const r={mac:'AA:BB:CC:DD:EE:FF',ip:'10.1.2.3',iface:'wlan0 / 5GHz'};
assert.ok(matches(r,{hostname:'Printer',state:'idle'},f));
assert.ok(!matches(r,{hostname:'Printer',state:'online'},f));
assert.ok(!matches(r,{hostname:'Printer',state:'idle'},{...f,link:'Ethernet'}));
assert.equal(hexName(" Jo's 手机 "),Buffer.from("Jo's 手机").toString('hex'));
assert.throws(()=>hexName('x'.repeat(65)));
assert.equal(csvCell('=1'),'"\'=1"');
console.log('PASS: router time, DST, midnight, distinct devices, duration, filters, aliases and CSV');

const periods=[{mac:'a',start:1,last_seen:30},{mac:'a',start:20,last_seen:40},
  {mac:'a',start:70,last_seen:95},{mac:'b',start:20,last_seen:45}];
const window73={a:10,b:90,slots:[{a:20,b:80,key:4}]};
const grouped73=deviceGroups(periods,window73,null);
assert.equal(grouped73.length,2);
assert.equal(grouped73[0].seconds,50);
assert.equal(grouped73[0].rows.length,3);
assert.equal(deviceGroups(periods,window73,4)[0].seconds,30);
const active74=deviceGroups([...periods.slice(0,2),{mac:'a',start:70,last_seen:75,state:'online'}],window73,null)[0];
assert.equal(totalSeconds(active74,78,true),38);
assert.equal(totalSeconds(active74,100,true),50);
assert.equal(totalSeconds(active74,78,false),35);
assert.equal(totalSeconds(grouped73[0],100,true),50);
console.log('PASS: live duration, overlap, gaps, selection bounds and stale data');
const data80=activity(periods,{a:10,b:90,days:[{a:10,b:35},{a:35,b:90}]});
assert.equal(data80.peak,2);
assert.equal(data80.at,20);
assert.deepEqual(data80.days.map(d=>d.seconds),[40,35]);
assert.equal(duration(3632),'1h 32s');
assert.equal(duration(0),'0s');
assert.equal(manufacturer({mac:'02:00:00:00:00:00',manufacturer:'Test'}),'Private / local MAC');

assert.deepEqual(billingCycles('2028-03-01',31),[['2028-02-29','2028-03-01'],['2028-01-31','2028-02-28']]);
assert.deepEqual(billingCycles('2027-01-01',15),[['2026-12-15','2027-01-01'],['2026-11-15','2026-12-14']]);
assert.deepEqual(billingCycles('2027-03-31',31)[1],['2027-02-28','2027-03-30']);
assert.equal(byteLabel(null),'—');assert.equal(byteLabel(0),'0 B');
const totals=trafficTotals([{client:'a',date:'d',rx:1,tx:2},{client:'a',date:'d',rx:3,tx:4},{client:'CELL',date:'d',rx:15,tx:20}]);
assert.equal(totals.data,10);assert.equal(totals.mobile,35);
console.log('PASS: short months, year rollover, traffic aggregation and cellular isolation');
