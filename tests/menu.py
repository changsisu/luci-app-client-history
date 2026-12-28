"""Exercise the packaged hook in an isolated mock router tree."""
from pathlib import Path
import sys, subprocess, tempfile, json, gzip
D = Path(sys.argv[1]).resolve() / 'usr/lib/client-history'
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    hook = (D/'gl-menu').read_text().replace('/usr/lib/client-history',str(D))
    for path in ['/usr/lib/oui-httpd','/usr/share/oui','/www/views','/etc/']:
        hook = hook.replace(path, tmp+path)
    def run(action, success=True):
        result = subprocess.run(['sh','-s','--',action],input=hook,text=True)
        assert (result.returncode == 0) == success
    run('install')
    assert not list(root.iterdir())
    rpc=root/'usr/lib/oui-httpd/rpc/clienthistory'
    rpc.parent.mkdir(parents=True)
    menu=root/'usr/share/oui/menu.d/zz-clienthistory.json'
    view=root/'www/views/gl-sdk4-ui-clienthistory.common.js.gz'
    menu.parent.mkdir(parents=True)
    view.parent.mkdir(parents=True)
    (view.parent/'gl-sdk4-ui-home.common.js.gz').touch()
    run('install')
    assert not menu.exists()
    (root/'etc').mkdir()
    (root/'etc/glversion').touch()
    run('install')
    run('install')
    assert json.loads(menu.read_text())['parent']=='applications'
    source=gzip.decompress(view.read_bytes())
    assert b'iframe' not in source and b'/cgi-bin' not in source and b'$rpcRequest' in source
    assert rpc.read_bytes()==(D/'gl-rpc.lua').read_bytes()
    run('remove')
    assert not menu.exists() and not view.exists() and not rpc.exists()
    menu.write_text('existing')
    run('install',False)
    run('remove')
    assert menu.read_text()=='existing' and not view.exists() and not rpc.exists()
    print('PASS: GL menu detection, registration, removal and collision handling')
