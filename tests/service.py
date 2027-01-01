"""Run the packaged daemon and its real SQLite/RPC handlers against mock router I/O."""
import json, os, subprocess, tempfile, time, sqlite3, shutil
from pathlib import Path
with tempfile.TemporaryDirectory() as temp:
    root=Path(temp)
    lib=root/'lib'
    run=root/'run'
    flash=root/'flash'
    shutil.copytree('files/usr/lib/client-history',lib)
    def patch(text):
        return (text.replace('/usr/lib/client-history',str(lib))
                .replace('/tmp/client-history',str(run))
                .replace('/etc/client-history',str(flash)))
    def save(p,text):
        p.write_text(patch(text))
        p.chmod(0o755)
    with sqlite3.connect(lib/'oui.db') as vendors:
        vendors.execute("CREATE TABLE vendor(prefix TEXT PRIMARY KEY,company TEXT)")
        vendors.execute("INSERT INTO vendor VALUES('00000C','Cisco')")
    save(lib/'storage',(lib/'storage').read_text())
    for name,source in [('daemon','files/usr/sbin/client-historyd'),('rpc','files/usr/libexec/rpcd/client-history')]:
        save(root/name,Path(source).read_text())
    save(root/'uci','#!/bin/sh\nexit 1\n')
    save(root/'logger','#!/bin/sh\nexit 0\n')
    save(root/'jsonfilter',"""#!/usr/bin/env python3
import json,sys
print(json.load(sys.stdin).get(sys.argv[-1][2:],''))
""")
    save(lib/'import-logs','#!/bin/sh\nexit 0\n')
    save(lib/'snapshot',"""#!/bin/sh
cat <<SQL
-- backend OpenWrt Wi-Fi + Ethernet
BEGIN IMMEDIATE;
INSERT OR IGNORE INTO devices VALUES('02:00:00:00:00:AA','Desk','192.168.8.44','lan1',0,1);
INSERT INTO sessions VALUES(1,'02:00:00:00:00:AA',1,2,NULL,NULL);
INSERT INTO session_detail VALUES(1,'lan1','192.168.8.44','lan','online',NULL);
COMMIT;
SQL
""")
    env=dict(os.environ,PATH=temp+':'+os.environ['PATH'])
    def call(method, **args):
        r=subprocess.run([root/'rpc','call',method],env=env,input=json.dumps(args),text=True,capture_output=True,check=True)
        return json.loads(r.stdout)
    proc=subprocess.Popen([root/'daemon'],env=env,start_new_session=True)
    try:
        for _ in range(100):
            if (run/'health').exists() or proc.poll() is not None:break
            time.sleep(.05)
        result=call('devices')
        assert result['backend']=='OpenWrt Wi-Fi + Ethernet',result
        assert result['health']['persistence']=='ok',result
        assert result['rows'][0]['state']=='online'
        assert call('history',start=1,end=10)['rows'][0]['iface']=='lan1'
        assert call('observations',start=1,end=10)['rows']==[]
        mac='02:00:00:00:00:AA'
        with sqlite3.connect(run/'live.db') as con:
            con.execute('INSERT INTO aliases VALUES(?,?)',(mac,'Vendor name'))
        assert result['health']['uptime']>=0 and result['health']['elapsed']>=0
        with sqlite3.connect(run/'live.db') as con:
            con.execute("INSERT INTO devices VALUES('00:00:0C:12:34:56','Z','','',0,1)")
        assert any(r['manufacturer']=='Cisco' for r in call('devices')['rows'])
        profile=dict(mac=mac,alias_hex="IoT".encode().hex(),icon='camera',favourite=1)
        assert call('set_profile',**profile)['ok']
        assert call('devices')['rows'][0]['category']=='IoT'
        for key,value in [('icon',"x'"),('favourite',3),('alias_hex','ff')]:
            assert call('set_profile',**{**profile,key:value})['error']
        label="Jo's 手机"
        assert call('set_alias',mac=mac,alias_hex=label.encode().hex())['ok']
        assert call('devices')['rows'][0]['local_alias']==label
        assert call('history',start=1,end=10)['rows'][0]['name']==label
        assert call('device_history',mac=mac,before=0)['rows'][0]['name']==label
        assert call('device_history',mac=mac,before=1)['rows']==[]
        assert call('set_alias',mac=mac,alias_hex='')['ok']
        assert call('devices')['rows'][0]['name']=='Vendor name'
        for bad in ['0','zz','00','0a','ff','eda080','61'*65]:
            assert call('set_alias',mac=mac,alias_hex=bad)['error']
        assert call('set_alias',mac='unknown',alias_hex='61')['error']
        assert call('set_alias',mac=mac,alias_hex='41')['ok']
        assert call('set_settings',retention=9)['error']
        assert call('set_settings',retention=90)['ok']
        assert call('settings')['rows'][0]['retention']==90
        assert call('settings')['rows'][0]['start_day']==1
        assert call('traffic',start=1,end=10)['rows']==[]
        assert call('settings')['rows'][0]['has_traffic']==0
        with sqlite3.connect(run/'live.db') as con:
            con.execute("INSERT INTO traffic VALUES('CELL',1,'Cellular wwan0',0,0)")
        assert call('settings')['rows'][0]['has_traffic']==1
        assert call('traffic',start=1,end=10)['rows'][0]['client']=='CELL'
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid,15)
        proc.wait(timeout=10)
    with sqlite3.connect(flash/'history.db') as db:
        assert db.execute('SELECT icon,category,favourite FROM profiles').fetchone()==('camera','IoT',1)
        assert db.execute('SELECT alias FROM local_aliases').fetchone()==('A',)
        assert db.execute('SELECT retention FROM settings').fetchone()==(90,)
    # A package upgrade retains tmpfs. Ensure the next scan sees the prior
    # poll and an open session, then simulate boot by dropping only tmpfs.
    save(lib/'snapshot', '''#!/bin/sh
echo "$CH_START $1" > "$RUN/probe"
cat <<SQL
-- backend OpenWrt Wi-Fi + Ethernet
BEGIN IMMEDIATE;
UPDATE sessions SET last_seen=last_seen+1 WHERE ended IS NULL;
COMMIT;
SQL
'''.replace('$RUN',str(run)))
    for mode in ('resume','cold'):
        if mode=='cold':shutil.rmtree(run)
        else:
            (run/'health').unlink()
            (run/'upgrade').touch()
        proc=subprocess.Popen([root/'daemon'],env=env,start_new_session=True)
        try:
            for _ in range(150):
                if (run/'health').exists() or proc.poll() is not None: break
                time.sleep(.05)
            state,last=(run/'probe').read_text().split()
            assert state==mode and (int(last)>0)==(mode=='resume')
            assert call('devices')['rows'][0]['state']=='online'
        finally:
            if proc.poll() is None:os.killpg(proc.pid,15)
            proc.wait(timeout=10)
    print('PASS: daemon, status, session and observation queries, settings and shutdown flush')
