"""Run with python3 tests/collector.py and ucode + fs on PATH."""
import json, sqlite3, tempfile, subprocess, os
from pathlib import Path
D = Path(__file__).resolve().parents[1]/'files/usr/lib/client-history'
work = tempfile.TemporaryDirectory()
root = Path(work.name)
db = sqlite3.connect(root/'test.db')
db.executescript((D/'schema.sql').read_text())
t = 1800000000
wifi = '02:AA:BB:CC:DD:11'
eth = '02:AA:BB:CC:DD:22'
ap = {'clients':{wifi:{'assoc': True, 'authorized': True}}}
for port, num in [('lan1',1), ('wlan0',2)]:
    path = root/'br-lan/brif'/port
    path.mkdir(parents=True)
    (path/'port_no').write_text(hex(num))
    (root/port).mkdir()
    (root/port/'type').write_text('1')
(root/'wlan0/phy80211').mkdir()
(root/'br-lan/bridge').mkdir()
fdb = root/'br-lan/brforward'
def record(mac, port, local=0):
    return bytes.fromhex(mac.replace(':','')) + bytes([port,local])+bytes(8)
fdb.write_bytes(record(eth,1)+record(wifi,2)+record('02:11:11:11:11:11',1,1))
(root/'leases').write_text("0 "+eth+" 192.168.8.2 Sam's-PC *\n0 02:11:22:33:44:55 192.168.8.5 absent *\n")
def collect(now,last,gl=None,radio=ap,fail=False,extra=None,band='',neighbors='',startup='normal',dump=''):
    calls={'gl-clients':gl, 'hostapd.wlan0':radio}
    calls.update(extra or {})
    script=(D/'snapshot.uc').read_text().split('\n',1)[1]
    script=script.replace('/sys/class/net/',str(root)+'/').replace('/tmp/dhcp.leases',str(root/'leases')).replace('time()',str(now))
    script=script.replace("let neighbors = {},", "let neighbors = "+json.dumps(neighbors or {})+",").replace("popen('ip '+family+' neigh show dev '+dev+' 2>/dev/null')","null")
    script=script.replace("popen('iw dev '+iface+' station dump 2>/dev/null')","({read:()=>"+json.dumps(dump)+",close:()=>0})")
    src=root/'fixture.uc'
    src.write_text("let replies="+json.dumps(calls)+"; let connect=()=>({call:(a,b,c)=>replies[a]});\n"+script)
    args=[os.environ.get('UCODE','ucode'),str(src),'90',str(last)]
    if radio is not None: args.append('wlan0:'+band)
    res=subprocess.run(args,env=dict(os.environ,CH_START=startup),capture_output=True,text=True)
    if res.stderr: raise RuntimeError(res.stderr)
    assert res.returncode == int(fail), (res.returncode,res.stdout)
    if fail: return
    db.executescript(res.stdout+'\nDROP TABLE seen;')
    return res.stdout.splitlines()[0]
def rows(query): return db.execute(query).fetchall()
assert 'Wi-Fi + Ethernet' in collect(t,0,{'clients':{wifi:{'online':1}}})
assert rows('select iface,name from devices order by mac')==[('wlan0',''),('Wired / lan1',"Sam's-PC")]

for dt in range(15,300,15):
    collect(t+dt,t+dt-15)
    assert rows('SELECT count(*) FROM sessions')==[(2,)]
collect(t+300,t+285)
assert rows('select last_seen from sessions')==[(t+300,)]*2
collect(t+315,t+300,radio={},fail=True)
assert 'GL.iNet' in collect(t+330,t+300,{'clients':{wifi:{'online':True,'iface':'5GHz'}}})
assert rows('select count(*) from sessions')==[(3,)]
assert rows('select iface from session_detail where sid=1')==[('wlan0',)]
collect(t+345,t+330,band='6GHz')
assert rows("select count(*) from sessions where reason='interface changed'")==[(2,)]
fdb.write_bytes(b'')
collect(t+360,t+345,radio=None)
assert sorted(rows("select state from session_detail join sessions on id=sid where ended is null"))==[('idle',),('unknown',)]
collect(t+450,t+360,radio=None)
assert rows("select ended from sessions where mac='02:AA:BB:CC:DD:22'")==[(t+345,)]
stale=record(eth,1)[:8]+(9000).to_bytes(4,'little')+bytes(4)
fdb.write_bytes(stale)
collect(t+465,t+450,radio=None)
assert rows("select count(*) from sessions where mac='02:AA:BB:CC:DD:22'")==[(1,)]
collect(t+480,t+465,radio=None,neighbors={eth:'fe80::1234'})
assert rows("select ip from session_detail order by sid desc limit 1")==[('fe80::1234',)]
fdb.write_bytes(record(eth,1))
collect(t+720,t+480)
assert rows("select count(*) from sessions where reason='observation gap'")==[(2,)]
assert 'Wi-Fi' in collect(t+735,t+720,radio={},extra={'iwinfo':{'results':[{'mac':wifi,'authorized':True}]}})
fdb.write_bytes(b'bad')
collect(t+750,t+735,fail=True)
assert rows('pragma integrity_check')==[('ok',)]
print('PASS: vendor fallback, FDB age, IPv6, roaming, grace, loss of coverage, gaps')

fdb.write_bytes(b'')
db.execute('delete from sessions')
q="select start,last_seen from sessions where ended is null"
collect(t,0,band='5GHz',dump='Station '+wifi+' (on wlan0)\n connected time: 120 seconds')
assert rows('select since from association')==[(t-120,)]
collect(t+180,t,band='5GHz',startup='resume')
assert rows(q)==[(t,t+180)]
collect(t+195,t+180,band='2.4GHz')
assert rows(q)==[(t,t+195)]
assert rows('select previous,current from session_changes')==[('wlan0 / 5GHz','wlan0 / 2.4GHz')]
collect(t+210,t+195,band='2.4GHz',radio={'clients':{wifi:{'assoc':True,'authorized':True,'connected_time':3}}})
assert rows(q)==[(t+210,t+210)]
collect(t+225,t+210,band='2.4GHz',startup='cold')
assert rows(q)==[(t+225,t+225)]
collect(t+406,t+225,band='2.4GHz',startup='resume')
assert rows(q)==[(t+406,t+406)]
collect(t+420,t+406,radio={'clients':{}},startup='resume')
assert not rows(q)
assert rows('select reason from sessions order by id')==[('new association',),('router reboot or cold restore',),('observation gap',),('collector restarted',)]
print('PASS: resume, association age, roaming, reboot, monitoring gaps and absent clients')

# Traffic is independent of session duration. Use the same fixtures for both runtimes.
os.environ.update(CH_METER='1',CH_CELL='auto',TZ='UTC')
db.executescript('DELETE FROM traffic; DELETE FROM meter_base;')
mid=(t//86400+1)*86400
cell=root/'wwan0/statistics'
cell.mkdir(parents=True)
(cell.parent/'ifindex').write_text('8')
def sample(at,rx,tx,wan,gl=None):
    (cell/'rx_bytes').write_text(str(wan))
    (cell/'tx_bytes').write_text(str(wan*2))
    collect(at,at-60,gl=gl,dump=f'Station {wifi} (on wlan0)\n rx bytes: {rx}\n tx bytes: {tx}\n')
sample(mid-30,100,200,1000)
assert not rows('SELECT * FROM traffic')
sample(mid+30,300,600,1300)
assert rows("SELECT rx,tx FROM traffic WHERE client='CELL' ORDER BY day")==[(150,300)]*2,rows('SELECT * FROM traffic')
assert rows("SELECT rx,tx FROM traffic WHERE source='Wi-Fi wlan0' ORDER BY day")==[(200,100)]*2
sample(mid+90,1,2,0)
sample(mid+150,11,22,10)
assert rows("SELECT sum(rx),sum(tx) FROM traffic WHERE client!='CELL'")==[(420,210)]
for i in range(2):
    sample(mid+210+i*60,500,600,20,{'clients':{wifi:{'online':True,'total_rx':str(2000+100*i),'total_tx':300+i,'rx':20,'tx':5}}})
assert rows("SELECT rx,tx FROM traffic WHERE source='GL.iNet'")==[(100,1)]
os.environ.update(CH_NLBW='1',PATH=str(root)+':'+os.environ['PATH'])
(root/'nlbw').write_text('#!/bin/sh\ncat '+str(root/'nlbw.csv')+'\n')
(root/'nlbw').chmod(0o755)
for i in range(2):
    (root/'nlbw.csv').write_text(f'mac conns rx_bytes rx_pkts tx_bytes tx_pkts\n{wifi} 1 {1000+i} 20 {200+2*i} 4\n')
    sample(mid+330+i*60,500,600,30)
assert rows("SELECT rx,tx FROM traffic WHERE source='nlbwmon'")==[(1,2)]
print('PASS: midnight, cellular, reset, GL, Wi-Fi, nlbwmon and source changes')
