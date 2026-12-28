# Client History for GL.iNet SDK4 and OpenWrt

Track wired and Wi-Fi clients locally with a calendar, session timelines and CSV export. Version 0.5.0-1 targets GL.iNet 23.05.4 with opkg and OpenWrt 25.12 with apk. It preserves the 0.3.0 SQLite schema. Hardware validation is pending.

## GitHub Actions

[Build Client History](https://github.com/changsisu/luci-app-client-history/actions/workflows/build.yml) runs on every push. Open **Actions → Build Client History → the run → Artifacts**. The single artifact contains both packages, the probe and SHA256SUMS. Pull requests and manual dispatch also run the checks. No secrets or release publishing are required.

For a local build run `bash build.sh` on x86-64 Linux with Bash, GNU tar, zstd, curl, Node.js, Python 3 with SQLite, diff and coreutils. The build verifies a pinned [OpenWrt 25.12.0 ImageBuilder](https://downloads.openwrt.org/releases/25.12.0/targets/x86/64/) before using its host apk mkpkg and fakeroot. Set IMAGEBUILDER_ARCHIVE to reuse a local copy. The x86-64 tools run on the builder. The packages contain scripts and static files only, so they use noarch for APK and all for IPK. Revisit this if adding native code. Set the version in control using upstream-release format.

## Check the router first

Run `cat /etc/openwrt_release`, `command -v apk` and `command -v opkg`. Use the matching package manager and the router's configured feeds. Check free space with `df -h /etc`. The app requires rpcd, ucode and the SQLite CLI. On vendor firmware check that sqlite3-cli is available under that package name. The GL.iNet IPK works without LuCI. The APK also declares luci-base, iw and rpcd-mod-iwinfo.

Before installing, copy the probe archive to /tmp on the router and run as root with an associated test client.

```sh
cd /tmp
mkdir -p ch-probe
tar xzf client-history-probe-0.5.0.tar.gz -C ch-probe
sh ch-probe/probe.sh
```

Confirm the backend and online count. With sqlite3 installed, expect integrity ok. The probe uses temporary storage and may print device names and IPs. Keep its output private. It does not test the service, native GL database import or LuCI.

## Discovery

Every poll checks the actual GL client list. A missing service, malformed MAC or invalid online flag falls back to standard AP discovery using iw or hostapd ubus objects. The collector tries hostapd and then iwinfo for each AP. If an AP cannot be read the snapshot fails without closing sessions. The LuCI status line shows the active backend. GL native import still depends on /etc/oui-tertf/client.db and its vendor schema.

Wired detection runs independently. It reads the forwarding table for the logical lan bridge (default br-lan), maps learned MACs to Ethernet ports, excludes local addresses and radio ports, and merges by MAC. Existing online GL or Wi-Fi records take priority. A direct Ethernet LAN uses reachable IPv4 neighbors from ip. DHCP leases supply labels and addresses only. The interface column shows the most recently known interface for a device across its sessions.

Wired presence is an estimate. A bridge can retain idle MACs until they age out or miss silent devices. Managed switches and downstream APs can expose several clients on one Ethernet port. Hardware offload, additional VLANs, vendor interface names and nonstandard LAN layouts can limit coverage. A missing source may leave an open session unconfirmed until coverage returns. No active scans are sent.

## Install one package

Verify the downloaded files with `sha256sum -c SHA256SUMS` in the extracted artifact directory. Copy the matching package to /tmp. Back up any existing history off the router first. Installation enables the service and restarts rpcd, which can interrupt LuCI. Use SSH.

For GL.iNet 23.05.4 with opkg run

```sh
opkg update
opkg install /tmp/luci-app-client-history_0.5.0-1_all.ipk
```

For OpenWrt 25.12 with apk run

```sh
apk update
apk add --allow-untrusted /tmp/luci-app-client-history-0.5.0-r1.apk
```

The APK is unsigned. Only use that flag for a local build you trust. If dependencies are missing, resolve them from matching firmware feeds before continuing.

Wait at least 15 seconds. Check `/etc/init.d/client-history status`, `ubus call client-history settings` and `logread -e client-history`. Visit **Applications → Client History** on GL.iNet or **Status → Client History** in LuCI. Connect and disconnect a test device, allowing at least two polls after each change. For Ethernet, generate traffic and allow time for the forwarding table to age after disconnection. Check that the session closes and history survives a reboot.

## GL.iNet Applications menu

On a live GL installation, the installer looks for GL firmware markers, SDK4 views, the OUI menu directory and the OUI RPC directory. Refresh the admin panel after upgrading and open **Applications → Client History**. The Vue 2 component uses the current panel’s session through its built-in RPC helper. It does not embed LuCI, request a password, store a session ID or install a public web endpoint. It inherits panel typography, text colors and available theme variables with a fallback accent. Exact colors depend on firmware.

The native view provides monthly history in the router’s time zone, daily session timelines, imported observations, device search, CSV export and retention settings. It refreshes every 30 seconds while visible. Each table displays up to 500 matches. CSV includes all filtered records returned for that day, with timestamps in Unix seconds. The monthly query limit still applies.

The GL dispatcher authorizes calls to the clienthistory object. The Lua module requires SDK4’s cjson and io.popen support. It exposes only the five Client History operations through the shared local handler. There is no extra session or change to vendor ACLs. Standard OpenWrt has no active OUI integration and uses the LuCI menu and rpcd ACL. If LuCI is installed on GL, the original LuCI interface remains available there too.

Test after installation by reloading the GL dashboard, viewing history and changing retention. Sign out and verify the dashboard requires login again. If registration was skipped, check /usr/lib/oui-httpd/rpc, /usr/share/oui/menu.d and /www/views. Run `/usr/lib/client-history/gl-menu remove` over SSH to remove matching app-owned SDK4 files and `/usr/lib/client-history/gl-menu install` to register again. Existing conflicting files are preserved. SDK4 compatibility and session behavior must be confirmed on the actual Mudi 7.

## Storage and validation limits

The daemon polls every 15 seconds and groups active session checkpoints at five-minute boundaries. New sessions and observed disconnects are committed immediately. The previous successful poll time is held in RAM to close sessions. An unexpected restart may lose up to about five minutes of recent last-seen detail under normal polling. Imports, settings, retention, and device changes may still generate writes. /etc/client-history/history.db is persistent and listed for sysupgrade. Monitor flash writes and free space. Retention defaults to 365 days and does not purge the devices or aliases tables or old pre-upgrade backups. Package removal leaves history on the router.

CI checks shell and JS syntax, JSON parsing, repeated schema creation, defaults, SQLite integrity, package extraction APK metadata and simulated GL menu installation/removal. Node tests check SDK4 requests, date handling, rendering, saving and session errors. The workflow installs Lua 5.1 to test RPC dispatch and input validation with mocks. If ucode with its fs module is available on the build host, the build also runs tests/collector.py. Run it separately with `UCODE=/path/to/ucode python3 tests/collector.py`. These fixtures simulate ubus, sysfs and DHCP replies and execute generated SQL in SQLite. It does not run ucode on a router, resolve vendor feeds or test a live upgrade. Test both devices before deploying broadly.
