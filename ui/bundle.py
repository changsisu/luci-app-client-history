"""Inline shared client code into native SDK4 and LuCI modules in the staging tree."""
import json,sys
from pathlib import Path
base=Path(__file__).resolve().parent
root=Path(sys.argv[1])
common='const historyCSS='+json.dumps((base/'style.css').read_text())+';\n'
version=next(x.split()[1].rsplit('-',1)[0] for x in (base.parent/'control').read_text().splitlines() if x.startswith('Version:'))
common+='const historyVersion='+json.dumps(version)+';\n'
common+='\n'.join((base/f).read_text() for f in ('metrics.js','dashboard.js'))
for path in ('usr/lib/client-history/gl-view.js','www/luci-static/resources/view/client-history/history.js'):
    target=root/path
    text=target.read_text()
    assert text.count('/* CLIENT_HISTORY_UI */')==1
    target.write_text(text.replace('/* CLIENT_HISTORY_UI */',common))

# Index the bundled IEEE MA-L snapshot on the builder, never on the router.
import gzip,sqlite3
path=root/'usr/lib/client-history/oui.db'
path.unlink(missing_ok=True)
with gzip.open(base/'oui.tsv.gz','rt',encoding='utf8') as f,sqlite3.connect(path) as db:
    db.execute('CREATE TABLE vendor(prefix TEXT PRIMARY KEY,company TEXT) WITHOUT ROWID')
    db.executemany('INSERT INTO vendor VALUES(?,?)',(line.rstrip('\n').split('\t',1) for line in f))
    assert db.execute('SELECT count(*) FROM vendor').fetchone()[0]>40000
db.close()
