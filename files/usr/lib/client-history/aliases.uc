import { cursor } from 'uci';
function q(v) { return "'" + replace(type(v) == 'string' ? v : '', /'/g, "''") + "'"; }
let c = cursor();
if (!c.load('gl-client')) exit(1);
print('BEGIN IMMEDIATE;\nCREATE TEMP TABLE current_aliases(mac TEXT PRIMARY KEY,alias TEXT);\n');
c.foreach('gl-client','client', s => {
 if (type(s.mac)=='string' && match(s.mac,/^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}$/) && type(s.alias)=='string' && length(s.alias))
  print('INSERT OR REPLACE INTO current_aliases VALUES(',q(uc(s.mac)),',',q(s.alias),');\n');
});
print('INSERT OR REPLACE INTO aliases SELECT mac,alias FROM current_aliases WHERE NOT EXISTS (SELECT 1 FROM aliases a WHERE a.mac=current_aliases.mac AND a.alias=current_aliases.alias);\nDELETE FROM aliases WHERE mac NOT IN (SELECT mac FROM current_aliases);\nCOMMIT;\n');
