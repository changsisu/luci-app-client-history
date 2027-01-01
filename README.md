# Client History for GL.iNet SDK4 and OpenWrt

Client History 0.9.7 records wired and Wi-Fi activity locally. It targets the GL.iNet Mudi 7 with 23.05.4 and standard OpenWrt 25.12. The package preserves existing sessions and adds a separate local alias table. Live router validation is pending.

## Dashboard

Open **Applications → Client History** on compatible GL.iNet SDK4 firmware or **Status → Client History** in LuCI. Refresh the browser after upgrading. Both versions share the same dashboard logic and use the host platform's existing authenticated RPC interface.

* **Overview** shows current online devices, distinct devices in the selected dates, average online time per observed device, and accumulated device hours. Time is clipped to the selected dates. Two devices present for one hour contribute two device hours.
* **Activity by hour** counts distinct MAC addresses for each weekday and hour in router time, including sessions spanning midnight. Select a square or calendar date to inspect the matching devices. Point observations in Imports are excluded. The overview totals still describe the whole filtered range.
* **Filters** support today, 7 days, 30 days, a calendar month or up to 31 days in router time. Search by name, address, vendor or group. Overview uses each matching connection in the period. Devices uses the latest recorded connection and reports time for the selected dates.
* **Sorting** starts with Status descending (online, idle, offline, unknown), then Time online descending. Each sort field breaks ties from the previous field. Choose an existing field to swap priorities. Add sort appends another column. Use × to remove a column and Reset sort to restore the defaults. Favourites can be sorted explicitly. Exact ties use MAC address.
* **Devices** lists all known devices regardless of the date range. Select a name for its identifiers, recent activity timeline, and full retained session history in batches of 200. This history includes sessions outside the dashboard range. A randomized MAC appears as a separate device.
* **Local aliases** support up to 64 printable characters. Changes require write access. An alias applies to that MAC across the app, takes priority over GL.iNet names and never edits DHCP or the vendor database. Clearing it restores the imported name or hostname. The next checkpoint saves changes to persistent storage, except in RAM mode.
* **CSV** exports all matching rows from the selected result set, including rows beyond the displayed page. Timestamps are Unix seconds. A warning appears when a monthly query reaches the 20,001-row cap. Select a smaller range for complete results.
* **Settings** shows collector and storage health and controls retention. The dashboard refreshes every 30 seconds while visible, pausing while edits are in progress.

## Device profiles and monitoring

Choose a device name to edit its alias, choose an icon, assign a group or mark it as a favourite. Profiles use the router's existing storage policy and survive upgrades with the history database. More filters includes group, favourites and devices first known in the last 24 hours. Use **Customize dashboard** and **Hide** to set visible and collapsed panels. These preferences stay in browser storage where available.

The Time online view shows cumulative observed time. Overlaps for one MAC count once. Select a bar in the overview to filter devices, or in device details to view a day's timeline in router time. Peak simultaneous counts distinct devices from the filtered sessions. A single sighting counts toward peak but contributes zero duration. Unobserved time is not proof of disconnection.

Uptime comes from /proc/uptime. Estimated coverage compares successful polling intervals with elapsed time since the collector started tracking this boot. A long gap earns at most one normal poll interval. Coverage is stored in RAM and does not measure whether every interface was available.

### Offline manufacturer database

The bundled ui/oui.tsv.gz snapshot contains 40,773 globally administered unicast prefixes from the [IEEE MA-L register](https://standards-oui.ieee.org/oui/oui.csv), retrieved 29 December 2026. Source SHA-256 was 8141fb95199bba704a9d444ce4e770fb7e28c168c066f10fb6b9dae5468987e6. Only assignment and organization name are retained. The build indexes these in a separate read-only SQLite file (about 1.6 MiB installed). No MAC address leaves the router for lookup. The registrant may be the network adapter vendor. Locally administered addresses and unlisted prefixes receive no manufacturer guess.

## Data usage and billing cycles

Open **Settings → Billing cycle and traffic**. The start day defaults to 1 and accepts 1–31. A day beyond the end of a month falls on that month's last day. Current cycle runs through today. Previous cycle uses the complete prior interval. Dates follow router time. Changing the cycle regroups existing daily totals without clearing them.

**Daily usage** defaults to **Time + data**. Each day has one bar. Height shows time online and colors show the download and upload shares of that day’s traffic. Gray indicates time with zero or unmeasured traffic. The label distinguishes 0 B from a missing reading (—). Download (↓) and upload (↑) amounts appear below the daily total without hovering. Select a date to filter devices even when traffic measurements are missing. Other views include Time online, Data usage (stacked download and upload), Download, Upload and a separate Cellular WAN graph. Data summaries show measured totals, average per measured day, highest day and top client. Choose a client traffic bar to show devices with positive traffic for that metric on that date. Device details include the same four client metrics. Tables and CSV include download, upload and combined data. Values use decimal units and CSV uses bytes. Sorting still defaults to status and time online.

* The dashboard skips the traffic request until a reading exists. Each refresh checks again. Recorded traffic remains visible when all devices are offline.
* A dash means no measurement. Zero means a pair of readings showed no increase. Client traffic is aggregated by MAC and local date. Connection filters select devices and their entire daily traffic across connections. Hourly selections cannot show daily bytes as hourly measurements.
* The collector tries GL.iNet cumulative counters, optional nlbwmon (the nlbw CLI with timeout), then access point station counters. Wi-Fi includes local traffic and reports AP transmit as client download. Wired clients need a GL counter or nlbwmon. Counters and hardware offload vary by firmware. Different sources may cover different traffic and combined client totals are estimates.
* Cellular WAN counts the selected Linux interface separately from device filters. Auto selects a single wwanN, rmnetN, rmnet_dataN or mhi_hwipN interface. With multiple or unsupported names, enter the modem data interface manually or use off. Usage is an interface estimate and may differ from carrier accounting.
* Usage starts after two comparable samples. Existing time history cannot be converted into bytes. Sampling shares discovery polls at roughly one minute, or two minutes on battery. A counter reset, source change, cold start or gap over five minutes starts a fresh baseline. Brief connections may be missed. A sample spanning midnight is divided proportionally.
* Only daily aggregates and billing settings persist through checkpoints and portable backups. The raw baseline stays in RAM. Daily bytes follow the selected retention period. Use a full backup before flashing firmware. The new schema requires 0.9.3 or newer. Older backups can be restored but have no traffic data.

## Session continuity

Overview shows one row per MAC address. Time online counts overlapping intervals once and excludes gaps. A heatmap cell or day narrows the table to that selection. Last seen and Status describe the latest observations even for historical selections. Hover over Last seen for the router timestamp. Live totals advance between fresh polls within the selected interval. Overview CSV contains one row per matching device. Open a device and choose Export sessions CSV to download individual records overlapping the selected dates. The timeline and retained history remain available in device details.

Current duration uses Wi-Fi association age when reported by the router, otherwise the current observed session. It ticks between refreshes and stops on stale data. Association time can predate monitoring and resets on roaming. It does not backfill history.

After an upgrade or collector restart, an open session can resume on the same boot if the same MAC is seen again within 180 seconds, with a compatible connection and no evidence of a new same-AP association. Short gaps inside resumed sessions count as continuous. IP changes and Wi-Fi roaming keep the session. A cold database restore, router reboot or longer monitoring gap splits it. The service logs unclean restarts without assuming why the process stopped.

## Builds and releases

[GitHub Actions](https://github.com/changsisu/luci-app-client-history/actions/workflows/build.yml) tests branches and pull requests and uploads an artifact with the IPK, APK, probe and checksums. [Releases](https://github.com/changsisu/luci-app-client-history/releases) are published only after successful builds and checksum verification. A normal branch push or blank manual dispatch does not publish.

To release a new version, set the Version line in `control` to e.g. `0.9.7-1`, update the changelog, commit and push the changes, then tag that commit.

```sh
git tag -a v0.9.7 -m "Client History 0.9.7"
git push origin v0.9.7
```

Use a fresh vMAJOR.MINOR.PATCH matching the upstream part of Version. The workflow rejects mismatches and malformed v-tags. Alternatively, run the workflow manually on main and enter a new matching publish_tag. Only the release job gets contents write permission. No separate token is needed. Packages are unsigned.

For a local build run `bash build.sh` on x86-64 Linux with Bash, GNU tar, zstd, curl, Node.js, the sqlite3 CLI, Python 3 with SQLite, diff and coreutils. The build verifies a pinned [OpenWrt 25.12.0 ImageBuilder](https://downloads.openwrt.org/releases/25.12.0/targets/x86/64/) before using its host apk mkpkg and fakeroot. Set IMAGEBUILDER_ARCHIVE to reuse a local copy. The x86-64 tools run on the builder. The packages contain scripts and static files only, so they use noarch for APK and all for IPK. Revisit this if adding native code. Set the version in control using upstream-release format.

## Check the router first

Run `cat /etc/openwrt_release`, `command -v apk` and `command -v opkg`. Use the matching package manager and the router's configured feeds. Check free space with `df -h /etc`. The app requires rpcd, ucode and the SQLite CLI. On vendor firmware check that sqlite3-cli is available under that package name. The GL.iNet IPK works without LuCI. The APK also declares luci-base, iw and rpcd-mod-iwinfo.

Before installing, copy the probe archive to /tmp on the router and run as root with an associated test client.

```sh
cd /tmp
mkdir -p ch-probe
tar xzf client-history-probe-0.9.7.tar.gz -C ch-probe
sh ch-probe/probe.sh
```

Confirm the backend and online count. With sqlite3 installed, expect integrity ok. The probe uses temporary storage and may print device names and IPs. Keep its output private. It does not test the service, native GL database import or LuCI.

## Discovery

Every poll checks the actual GL client list. A missing service, malformed MAC or invalid online flag falls back to standard AP discovery using iw or hostapd ubus objects. The collector tries hostapd and then iwinfo for each AP. If an AP cannot be read the snapshot fails without closing sessions. The LuCI status line shows the active backend. GL native import still depends on /etc/oui-tertf/client.db and its vendor schema.

Wired detection runs independently. It reads the forwarding table for the logical lan bridge (default br-lan), maps learned MACs to Ethernet ports, excludes local addresses and radio ports, and merges by MAC. Existing online GL or Wi-Fi records take priority. Forwarding entries older than 60 seconds require a reachable neighbor. A direct Ethernet LAN uses reachable IPv4 and IPv6 neighbors. ARP cache entries and DHCP leases supply address and name hints only. A change of interface or reported band starts a new session. Session IP and interface are stored separately from the latest device details. Older sessions show an unknown interface when no historical data exists.

Wired presence is an estimate. A bridge can retain idle MACs until they age out or miss silent devices. Managed switches and downstream APs can expose several clients on one Ethernet port. Hardware offload, additional VLANs, vendor interface names and nonstandard LAN layouts can limit coverage. An observed device is online. Absence under continuing coverage is idle during the configured grace period, then offline. Loss of coverage marks an open session unknown and closes it as coverage lost after an hour. A failed poll never directly marks devices offline. A gap over three minutes splits sessions. Hostapd logs supply historical observations independently of live discovery. No active scans are sent.

## Install one package

Verify the downloaded files with `sha256sum -c SHA256SUMS` in the extracted artifact directory. Copy the matching package to /tmp. Back up any existing history off the router first. Installation enables the service and restarts rpcd, which can interrupt LuCI. Use SSH.

For GL.iNet 23.05.4 with opkg run

```sh
opkg update
opkg install /tmp/luci-app-client-history_0.9.7-1_all.ipk
```

For OpenWrt 25.12 with apk run

```sh
apk update
apk add --allow-untrusted /tmp/luci-app-client-history-0.9.7-r1.apk
```

The APK is unsigned. Only use that flag for a local build you trust. If dependencies are missing, resolve them from matching firmware feeds before continuing.

Wait at least 15 seconds. Check `/etc/init.d/client-history status`, `ubus call client-history settings` and `logread -e client-history`. Visit **Applications → Client History** on GL.iNet or **Status → Client History** in LuCI. Connect and disconnect a test device, allowing at least two polls after each change. For Ethernet, generate traffic and allow time for the forwarding table to age after disconnection. Check that the session closes and history survives a reboot.

## GL.iNet Applications menu

On a live GL installation, the installer looks for GL firmware markers, SDK4 views, the OUI menu directory and the OUI RPC directory. Refresh the admin panel after upgrading and open **Applications → Client History**. The Vue 2 component uses the current panel’s session through its built-in RPC helper. It does not embed LuCI, request a password, store a session ID or install a public web endpoint. It inherits panel typography, text colors and available theme variables with a fallback accent. Exact colors depend on firmware.

The build bundles the shared JavaScript and styles from ui/ into both platform adapters. Install the built packages so that the adapters include the shared dashboard.

The GL dispatcher authorizes calls to the clienthistory object. The Lua module requires SDK4’s cjson and io.popen support. It exposes only the eight Client History operations through the shared local handler. There is no extra session or change to vendor ACLs. Standard OpenWrt has no active OUI integration and uses the LuCI menu and rpcd ACL. If LuCI is installed on GL, the original LuCI interface remains available there too.

Test after installation by reloading the GL dashboard, viewing history and changing retention. Sign out and verify the dashboard requires login again. If registration was skipped, check /usr/lib/oui-httpd/rpc, /usr/share/oui/menu.d and /www/views. Run `/usr/lib/client-history/gl-menu remove` over SSH to remove matching app-owned SDK4 files and `/usr/lib/client-history/gl-menu install` to register again. Existing conflicting files are preserved. SDK4 compatibility and session behavior must be confirmed on the actual Mudi 7.

## Storage and recovery

Back up your current database off the router before upgrading. Check available memory and disk space. The collector keeps one SQLite working copy in /tmp/client-history/live.db. Each checkpoint reconciles changed records to the selected database in one transaction. Normal shutdown also attempts a flush. A power outage can lose the entire interval since the last successful sync, including new connections. Storage warnings mean this interval can grow. Do not remove USB media while the collector is running.

Edit /etc/config/client_history using UCI and restart the service. Example for a ten-minute checkpoint and two-minute disconnect grace period:

```sh
uci set client_history.main.checkpoint='10'
uci set client_history.main.grace='120'
uci commit client_history
/etc/init.d/client-history restart
```

| Option | Default | Range or behavior |
| --- | --- | --- |
| poll | 15 | 5–60 seconds |
| grace | 90 | 0–3600 seconds after first missed poll |
| checkpoint | 5 | 5–60 minutes |
| max_mb | 8 | 1–1024 MiB per database, limited by available RAM and storage |
| reserve_kb | 2048 | 512–65536 KiB minimum free space plus room for journaling |
| storage | internal | internal, usb or ram |
| mount | /mnt/sda1 | Exact mounted filesystem below /mnt, used only in usb mode |

Internal storage uses /etc/client-history/history.db. USB uses the client-history directory below the selected mount. A missing mount pauses persistence. A cold start without USB collects into temporary RAM. Export those records before reconnecting and restarting the service. The old disk history takes priority. RAM mode is volatile. Each mode has separate history. To move an existing history, stop the service first and copy the verified persistent database into an empty destination before switching. Changing mode preserves a prior RAM copy in /tmp until reboot. The internal database is included in sysupgrade backups. Uninstallation leaves persistent history in place.

The service validates the database at startup. A pre-upgrade backup and periodic rotation keep up to two verified generations alongside history.db. Allow room for the active database, two backups, staging and journal files. If the primary fails verification, recovery tries previous.db then older.db and quarantines the damaged file. Without a verified backup the service stops. Investigate recovery and free space before deleting any files. The size limit never silently discards history. Increase the configured limit before upgrading a larger database. Low space, size limits and import errors appear in the dashboard. For diagnostics run `cat /tmp/client-history/health` and `logread -e client-history`.

## Tests

CI runs browser tests against the packaged SDK4 and LuCI adapters with simulated RPC data, including filtering, aliases, mobile layout, exports and session errors. Unit tests cover timezones, daylight saving transitions, cross-midnight sessions and heatmap counts. CI runs collector fixtures against two pinned ucode revisions. SQLite tests exercise schema upgrades, RAM buffering, unchanged checkpoints, disconnect grace, roaming, backup rotation, corruption recovery, limits and missing mounts. A daemon test uses mock router I/O with the real SQLite CLI, RPC queries and shutdown flush. Node and Lua tests cover SDK4 requests, session errors and input validation. Package tests extract and compare both payloads and check APK metadata and SDK4 menu hooks. These checks cannot establish live radio behavior, firmware login compatibility or actual flash endurance.

## Upgrade and recovery checklist for 0.9.7

1. On either dashboard open **Backup & recovery**. Check database integrity, storage status, free space and the reported system backup list. The package registers both the internal database and UCI configuration with keep.d. A positive result checks the current sysupgrade list only. Vendor updaters and resets can discard both. Check that your firmware has room for the backup.
2. Choose **Prepare for upgrade**. This checkpoints persistent history and downloads a compressed logical snapshot. RAM mode only downloads. If a checkpoint fails, use Download backup. Save the file outside the router and verify it using Verify and preview before flashing. Do not restore during this check. Back up router settings separately.
3. Enable Keep Settings where supported. Reinstall the compatible IPK or APK after flashing if needed. The installer registers the GL menu on supported SDK4 installations. Check devices, last poll, storage and aliases before deciding whether to restore.
4. Upload a trusted backup, preview it, choose the records to replace and confirm. Restoring history closes imported open sessions at last sighting. Undo swaps with one verified pre-restore copy. Internal storage paths, UCI limits, credentials and firmware are excluded from portable backups. The configuration scope includes retention, polling, power and scheduling policy. If the service cannot start, preserve all database files and resolve the storage fault before using the dashboard.

Files contain private client information. Downloads use a SHA-256 checksum on the compressed payload. A checksum detects corruption but cannot authenticate the sender. HTTPS enables optional AES-GCM encryption in the browser. Keep the password separately. USB rotations are unencrypted on the same drive and cannot protect against drive failure. Browser transfer is limited to 32 MiB compressed and staging to 64 MiB expanded or less depending on free RAM. Keep large databases separately with SQLite's online backup facility. Uploads never supply executable SQL. A fresh schema and fixed tables are used for validation.

Automatic mode on new installs uses 15 s polling and 15 min checkpoints, 30 s and 30 min on discharge, and 60 s and 30 min below 20%. Unsupported telemetry uses balanced settings. Existing installations without a power setting retain custom UCI timing. Saving a dashboard policy overrides UCI timing. Performance uses 10 s and 5 min. Idle backoff starts after five empty minutes and can delay discovery. Battery savings depend on the router. No radio or modem settings change. A power loss can lose all activity since the last successful checkpoint.

USB moves require a mounted directory directly under /mnt. Use only trusted storage. The service checks mount identity during operation and uses a volume UUID when block info supplies it. Export first and restart after remounting. The migration wizard skips nonempty destinations. A USB schedule uses seven daily slots or four weekly slots. Scheduling and summaries are deferred in automatic low battery mode. Summary retention is opt-in and irreversible. It assigns closed sessions to their local end date, then groups days older than a year by month within retention. The dashboard only charts detailed sessions. Export summaries separately for the latest 1,001 totals. Time-to-limit is a linear estimate after at least an hour of positive growth.
