-- Loaded by the existing SDK4 OUI dispatcher. No public HTTP endpoints
-- or unauthenticated ACLs. Only fixed methods, numbers and validated hexadecimal identifiers.
local json = require "cjson"
local M = {}
local function query(method, payload)
    local cmd = "printf '%s' '" .. payload .. "' | /usr/libexec/rpcd/client-history call " .. method
    local pipe = io.popen(cmd, "r")
    if not pipe then return {error="Collector unavailable"} end
    local raw = pipe:read("*a")
    pipe:close()
    local ok, result = pcall(json.decode, raw)
    if not ok or type(result) ~= "table" then return {error="Invalid collector reply"} end
    return result
end

local function epoch(v)
    return type(v) == "number" and v >= 0 and v <= 9999999999 and math.floor(v) == v
end
local function range(method, args)
    if type(args) ~= "table" or not epoch(args.start) or not epoch(args["end"]) or
        args.start >= args["end"] or args["end"] - args.start > 32*86400 then
        return {error="Select one month at a time"}
    end
    return query(method, string.format('{"start":%.0f,"end":%.0f}', args.start, args["end"]))
end
function M.devices() return query("devices", "{}") end
function M.settings() return query("settings", "{}") end
function M.traffic(args) return range("traffic",args) end
function M.history(args) return range("history", args) end
function M.observations(args) return range("observations", args) end
function M.set_settings(args)
    local n = type(args) == "table" and args.retention
    if n ~= 30 and n ~= 90 and n ~= 365 and n ~= 730 then
        return {error="Invalid retention"}
    end
    return query("set_settings", string.format('{"retention":%d}', n))
end
local function valid_mac(a)
    return type(a) == "table" and type(a.mac) == "string" and
        a.mac:match("^%x%x:%x%x:%x%x:%x%x:%x%x:%x%x$")
end
function M.set_alias(a)
    if not valid_mac(a) or type(a.alias_hex) ~= "string" or #a.alias_hex > 512 or
       #a.alias_hex % 2 ~= 0 or a.alias_hex:find("[^%x]") then
        return {error="Invalid alias or MAC"}
    end
    return query("set_alias", string.format('{"mac":"%s","alias_hex":"%s"}',a.mac,a.alias_hex))
end
function M.set_profile(a)
    if not valid_mac(a) or type(a.alias_hex) ~= "string" or #a.alias_hex>512 or
       #a.alias_hex%2~=0 or a.alias_hex:find("[^%x]") or type(a.icon)~="string" or
       not a.icon:match("^[a-z]+$") or #a.icon>16 or (a.favourite~=0 and a.favourite~=1) then
        return {error="Invalid device profile"}
    end
    return query("set_profile",string.format('{"mac":"%s","alias_hex":"%s","icon":"%s","favourite":%d}',a.mac,a.alias_hex,a.icon,a.favourite))
end
function M.device_history(a)
    if not valid_mac(a) or not epoch(a.before) then return {error="Invalid history cursor"} end
    return query("device_history", string.format('{"mac":"%s","before":%.0f}',a.mac,a.before))
end
function M.manage(a)
    if type(a)~="table" or type(a.op)~="string" or not a.op:match("^[a-z]+$") or #a.op>16 or
       type(a.arg)~="string" or #a.arg>16500 or a.arg:find("[^a-zA-Z0-9+,=/._%-]") then
        return {error="Invalid management request"}
    end
    return query("manage",string.format('{"op":"%s","arg":"%s"}',a.op,a.arg))
end
return M
