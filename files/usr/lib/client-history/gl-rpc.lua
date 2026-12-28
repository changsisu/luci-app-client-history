-- Loaded by the existing SDK4 OUI dispatcher. No public HTTP endpoints
-- or unauthenticated ACLs. Only fixed methods and validated integers.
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
function M.history(args) return range("history", args) end
function M.observations(args) return range("observations", args) end
function M.set_settings(args)
    local n = type(args) == "table" and args.retention
    if n ~= 30 and n ~= 90 and n ~= 365 and n ~= 730 then
        return {error="Invalid retention"}
    end
    return query("set_settings", string.format('{"retention":%d}', n))
end
return M
