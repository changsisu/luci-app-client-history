// Stream a logical backup. Only generated SQL with fixed table names and typed
// scalar literals reaches SQLite. Uploaded databases and SQL are never opened.
import { open } from 'fs';
let op=ARGV[0], path=ARGV[1];
if (op=='get') {
 let f=open(path,'r');
 if (!f || !f.seek(int(ARGV[2]))) exit(1);
 print(b64enc(f.read(12288)));
 exit(0);
}
if (op=='put') {
 let data=b64dec(ARGV[2]), f=open(path,'a');
 if (!data || !f || f.write(data)!=length(data)) exit(1);
 exit(0);
}
let tables={
 devices:'mac name ip iface #native_time #known_since',
 sessions:'#id mac #start #last_seen #ended reason',
 session_detail:'#sid iface ip source state #missing',
 session_changes:'#sid #seen previous current',
 observations:'mac #seen name ip iface #rx #tx',
 wifi_events:'mac #seen iface event',
 aliases:'mac alias', archive:'mac period #seconds #count',
 profiles:'mac icon category #favourite', local_aliases:'mac alias',
 traffic:'client #day source #rx #tx', billing:'#id #start_day cell',
 settings:'#id #interval #retention', policy:'#id power #poll #flush #idle #detail schedule'
};
let f=open(path,'r'), line, table, cols, done=false;
if (!f) exit(1);
print('BEGIN;\nDELETE FROM settings;\n');
while ((line=f.read('line'))!=null) {
 if (length(line)>16384 || done) exit(1);
 line=trim(line);
 if (line=='!end') { done=true; continue; }
 if (substr(line,0,1)=='!') {
  table=substr(line,1);
  if (type(tables[table])!='string' || !match(table,/^[a-z_]+$/)) exit(1);
  cols=split(tables[table],' ');
  continue;
 }
 if (!cols) exit(1);
 if (substr(line,0,1)=="[") line=substr(line,1);
 if (substr(line,-1)!="]" && substr(line,-1)!=",") exit(1);
 let r=json(substr(line,0,length(line)-1));
 if (type(r)!='object' || length(keys(r))!=length(cols)) exit(1);
 let values=[];
 for (let col in cols) {
  let numeric=substr(col,0,1)=='#', key=numeric?substr(col,1):col;
  if (!(key in r)) exit(1);
  let v=r[key];
  if (v==null) push(values,'NULL');
  else if (numeric) {
   if (type(v)!='int' || v<0 || (key!='rx' && key!='tx' && v>9999999999)) exit(1);
   push(values,''+v);
  }
  else {
   if (type(v)!="string" || length(v)>1024 || match(v,/[[:cntrl:]]/)) exit(1);
   if ((key=='mac' || (key=='client' && v!='CELL')) && !match(v,/^[0-9a-fA-F]{2}(:[0-9a-fA-F]{2}){5}$/)) exit(1);
   push(values,"CAST(X'"+hexenc(v)+"' AS TEXT)");
  }
 }
 print(table=='billing'?'INSERT OR REPLACE INTO ':'INSERT INTO ',table,' VALUES(',join(',',values),');\n');
}
if (!done) exit(1);
print("COMMIT;\nSELECT 'verified';\n");
