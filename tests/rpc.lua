local captured = {}
package.preload.cjson = function() return {decode=function(s) assert(s=='test') return {ok=true} end} end
local old = io.popen
io.popen = function(cmd)
    table.insert(captured,cmd)
    return {read=function() return 'test' end,close=function() end}
end
local m=dofile('files/usr/lib/client-history/gl-rpc.lua')
assert(m.devices().ok and m.settings().ok)
assert(m.history({start=123,["end"]=456}).ok)
assert(m.observations({start=123,["end"]=456}).ok)
assert(m.set_settings({retention=365}).ok)
assert(captured[5]:find('{"retention":365}',1,true))
assert(captured[3]:find('{"start":123,"end":456}',1,true))
assert(m.history({start=456,["end"]=123}).error)
assert(m.history({start=0,["end"]=86400*33}).error)
assert(m.observations({start=1.2,["end"]=9}).error)
assert(m.set_settings({retention='30'}).error)
assert(m.set_settings({retention=7}).error)
assert(#captured==5)
local mac = '02:00:00:00:00:AA'
assert(m.set_alias({mac=mac,alias_hex='41'}).ok)
assert(m.set_alias({mac=mac,alias_hex=''}).ok)
assert(m.device_history({mac=mac,before=0}).ok)
assert(m.set_alias({mac=mac,alias_hex='GG'}).error)
assert(m.set_alias({mac='ab',alias_hex='41'}).error)
assert(m.device_history({mac=mac,before=-1}).error)
assert(#captured==8)
assert(m.set_profile({mac=mac,alias_hex='4142',icon='phone',favourite=1}).ok)
assert(m.set_profile({mac=mac,alias_hex='4142',icon="bad'",favourite=0}).error)
assert(m.manage({op="inspect",arg=""}).ok)
assert(m.manage({op="put",arg="bad'"}).error)
assert(m.traffic({start=1,["end"]=86400}).ok)
assert(m.traffic({start=1,["end"]=9999999}).error)
io.popen=old
print('PASS: SDK4 RPC method routing and input checks')
