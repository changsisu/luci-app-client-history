const assert=require('node:assert/strict');
const fs=require('node:fs');
const {routerClock,calendar,shift,analyze,network,matches,hexName,csvCell}=
  new Function(fs.readFileSync('ui/metrics.js','utf8')+
  '\nreturn {routerClock,calendar,shift,analyze,network,matches,hexName,csvCell};')();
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
