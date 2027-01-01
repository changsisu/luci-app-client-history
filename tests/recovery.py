"""Exercise real router transfer, policy and recovery paths without a router."""
from pathlib import Path
import tempfile,subprocess,os,json,sqlite3,base64,shutil
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    lib=root/'lib'
    shutil.copytree('files/usr/lib/client-history',lib)
    (root/'run').mkdir()
    (root/'flash').mkdir()
    for name in ['storage','manage']:
        p=lib/name
        p.write_text(p.read_text().replace('/usr/lib/client-history',str(lib)).replace('/tmp/client-history',tmp+'/run').replace('/etc/client-history',tmp+'/flash').replace('ucode "',os.environ.get('UCODE','ucode')+' "'))
    db=root/'run/live.db'
    con=sqlite3.connect(db)
    con.executescript((lib/'schema.sql').read_text())
    con.executescript("""INSERT INTO devices VALUES('AA:BB:CC:DD:EE:FF','O''Brien','','',0,1);
    INSERT INTO sessions VALUES(1,'AA:BB:CC:DD:EE:FF',1,2,2,'test');
    INSERT INTO local_aliases VALUES('AA:BB:CC:DD:EE:FF','Desk');""")
    shutil.copy(db,root/'flash/history.db')
    def run(op,arg='',error=False):
        r=subprocess.check_output(['sh',lib/'manage',op,arg],text=True)
        j=json.loads(r)
        assert ('error' in j)==error,(op,j)
        return j
    assert run('inspect')['integrity']==1
    assert run("drives")["limit"]==8
    run("storage","ram,,1025,2048",True)
    run('policy','battery,30,30,120,30,off')
    run('policy','battery,1,30,120,30,off',True)
    run('billing','31,wwan0')
    run('billing','32,wwan0',True)
    con.executescript("INSERT INTO traffic VALUES('CELL',1800000000,'Cellular wwan0',12000000000,123);")
    bundle=run('prepare')
    blob=b''.join(base64.b64decode(run('get',bundle['ticket']+','+str(i))['data']) for i in range(0,bundle['bytes'],12288))
    def upload(data,bad=False):
        t=run('begin')['ticket']
        for i in range(0,len(data),150):
            run('put',f'{t},{i},'+base64.b64encode(data[i:i+150]).decode())
        return run('preview',t,bad)
    upload(blob[:-1],True)
    assert blob.splitlines()[0].endswith(b' 0.9.7')
    assert upload(blob.replace(b' 0.9.7\n',b' 0.9.0\n',1))['version']=='0.9.0'
    assert upload(blob.replace(b' 0.9.7\n',b' 0.9.1\n',1))['version']=='0.9.1'
    assert upload(blob.replace(b' 0.9.7\n',b' 0.9.2\n',1))['version']=='0.9.2'
    assert upload(blob.replace(b' 0.9.7\n',b' 0.9.3\n',1))['version']=='0.9.3'
    assert upload(blob.replace(b' 0.9.7\n',b' 0.9.4\n',1))['version']=='0.9.4'
    assert upload(blob.replace(b' 0.9.7\n',b' 0.9.5\n',1))['version']=='0.9.5'
    assert upload(blob.replace(b' 0.9.7\n',b' 0.9.6\n',1))['version']=='0.9.6'
    ticket=upload(blob)['ticket']
    con.executescript("DELETE FROM local_aliases;")
    run('restore','wrong,full',True)
    run('restore',ticket+',full')
    assert con.execute('SELECT start_day,cell FROM billing').fetchone()==(31,'wwan0')
    assert con.execute('SELECT rx FROM traffic').fetchone()==(12000000000,)
    assert con.execute('SELECT alias FROM local_aliases').fetchone()==('Desk',)
    run('undo')
    assert not con.execute('SELECT * FROM local_aliases').fetchall()
    run('compact')
    print('PASS: staged backup, corruption, policy, restore, rollback and compaction')
    # Age a sizeable history and ensure repeated maintenance never doubles totals.
    con.execute("UPDATE settings SET retention=730")
    import time
    epoch=int(time.time())-400*86400
    con.executemany("INSERT INTO sessions(mac,start,last_seen,ended) VALUES('AA:BB:CC:DD:EE:FF',?,?,?)",
                    [(epoch+i,epoch+i+10,epoch+i+10) for i in range(4000)])
    con.executescript((lib/'archive.sql').read_text()*2)
    assert con.execute("SELECT sum(count),min(length(period)) FROM archive").fetchone()==(4000,7)
    assert con.execute("SELECT count(*) FROM sessions").fetchone()==(0,)
    assert run('archive')['rows']
    print('PASS: daily and monthly retention, large history and idempotent rollup')
