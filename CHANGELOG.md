# 0.9.7

- Skip the traffic request on GL.iNet and LuCI when the database has no traffic readings. The dashboard checks again on each refresh.
- Keep recorded device and cellular usage available when all clients are offline. Report genuine traffic request failures separately.
- Test empty history, offline devices, the first traffic reading, request failures and backup compatibility through 0.9.6.

# 0.9.6

- Show download (↓) and upload (↑) amounts directly below each measured daily total in Time + data on GL.iNet and LuCI.
- Keep the single bar and day filter. Remove the overlapping hover tooltip while preserving the detailed accessible label.
- Test visible amounts at mobile and desktop widths and check backup compatibility through 0.9.5.

# 0.9.5

- Show one bar per day in Time + data on GL.iNet and LuCI. Height represents time online and colors show the download and upload shares.
- Show compact duration and data labels with one tooltip for exact time, total data, downloads and uploads.
- Keep day filtering and separate metric views. Distinguish missing traffic readings from measured zero bytes.
- Test the single bar in both dashboards and accept backups from versions 0.9.0 through 0.9.4.

# 0.9.4

- Show time online and data usage together by default on the GL.iNet and LuCI dashboards and in device details.
- Pair a blue time bar with stacked download and upload bars for each day. Time and bytes use independent scales.
- Keep dates selectable when traffic readings are missing. Preserve the separate metric views and cellular WAN graph.
- Test combined chart labels, filtering and compatibility with backups from 0.9.0 through 0.9.3.

# 0.9.3

- Add daily traffic charts, usage summaries, per-device byte totals, sortable columns and CSV fields to GL.iNet and LuCI.
- Add current and previous billing cycles with configurable start day, router-local dates and short-month handling.
- Detect GL.iNet counters, optional nlbwmon and Wi-Fi station counters. Track cellular WAN independently. No quotas or alerts.
- Keep counter baselines in RAM and include daily totals and billing settings in persistent storage and backups. Existing time history is preserved. Usage starts with new samples.
- Bound Image Builder download time and verify the pinned checksum before using either the primary download or the fallback mirror.

# 0.9.2

- Show one row per device on GL.iNet and LuCI. Replace the Sessions tab, view selector, expandable counts and session summary card with device totals, relative last seen and average online time.
- Sort by Status descending and then Time online descending by default. Add, reverse, swap or remove sort fields on Overview and Devices. Favourites no longer override status.
- Keep the timeline, detailed records and per-device CSV download in device details. Existing history is preserved.
- Accept backups from 0.9.0, 0.9.1 and 0.9.2.

# 0.9.1

- On GL.iNet and LuCI, searching or filtering the Overview brings matching devices or sessions directly below the filters. Clearing all filters restores the charts above the list.
- Keep search focus while typing. Test results, empty searches and clearing on desktop and mobile layouts.
- Backups now report version 0.9.1. The restore tool also accepts backups from 0.9.0.

# 0.9.0

- Add Backup & recovery to both GL.iNet and LuCI. Check the firmware backup list, flush persistent storage and download a portable backup before flashing.
- Add compressed logical backups, optional password encryption in secure browser contexts, staged verification, selective restore and rollback. Use only trusted backups.
- Add storage migration to empty destinations, USB rotation, optional daily and monthly summaries, compaction and diagnostics.
- Add automatic, battery, balanced, performance and custom power settings. Automatic uses standard Linux power supply telemetry when available.
- Keep an off-router backup. Firmware may remove the app even with settings preserved. Reinstall the matching package after flashing. Battery behavior and firmware preservation require on-device validation.

# 0.8.0

- Add offline IEEE manufacturer lookup, device icons, groups, favourite pinning and 24-hour new-device labels to LuCI and GL.iNet. Aliases remain editable on the device page.
- Add daily time bars, per-device timelines, peak simultaneous client counts and compact durations.
- Show router uptime and estimated polling coverage. Customize or collapse overview panels per browser.
- Existing databases gain a profiles table. Allow approximately 1.6 MiB extra installed space for the local prefix index.

# 0.7.4

- Show one live total duration per device, counting overlaps once and excluding gaps between sessions. Keep current Wi-Fi association time in device details.
- Move first and last timestamps into expanded history. Use six columns on desktop and labelled cards on smaller screens.
- Sort grouped devices by duration, name, session count or status in either direction.
- Export the selected view as device totals in seconds or individual session records.

# 0.7.3

- Group sessions by device by default in LuCI and GL.iNet. Expand the count for original records or switch to individual sessions. Current status and past outcomes are separate.
- Resume confirmed same-boot sessions across upgrades and collector restarts within 180 seconds. Split on long gaps and cold restores. Record Wi-Fi roaming without restarting the session.
- Show live Wi-Fi association duration where available, with observed session time as fallback. Keep cumulative totals separate.
- Fix the OpenWrt Wi-Fi backend label, show the installed version and log unexpected restarts.
- Add regression tests for grouped totals, restart recovery, reboot, reconnect, roaming and both packaged dashboards.

# 0.7.2

- Both dashboards show seconds for short sessions, friendly Wi-Fi bands and Ethernet ports, and colour-coded status badges. Raw interfaces remain available in tooltips and CSV.
- Skip duplicate service stops during upgrades.
- Include the 0.7.1 database fix for OpenWrt 25.12.2 and test SQLite 3.53.1 in GitHub Actions.

# 0.7.1

- Fix silently skipped collector and import SQL on SQLite 3.53.1. Verify completion before reporting a successful write or checkpoint.

# 0.7.0

* Redesigned the GL.iNet and LuCI dashboards with online and historical totals, daily and hourly activity heatmaps, device rankings and light or dark styling.
* Added a device view with IP and MAC details, observed time, an activity timeline and paginated retained sessions.
* Added editable local aliases that survive GL.iNet imports and can be cleared without changing vendor names.
* Added date, connection, Wi-Fi band, status, MAC and IP filters plus filtered exports.
* Added browser tests for both packaged views, router-time aggregation tests, and alias storage and RPC tests.

Back up the database before upgrading. Refresh the dashboard after installation. Router-specific login and radio behavior require hardware verification.

# 0.6.0

* Track per-session interface, Wi-Fi band when reported, and IP. Separate roaming sessions and distinguish idle, unknown, online and offline devices.
* Combine LAN forwarding age, IPv4 and IPv6 neighbor reachability, ARP and lease hints. Retain vendor client detection and hostapd fallback.
* Buffer writes in RAM, checkpoint changed rows, and support configurable polling, grace, internal storage, USB and volatile mode.
* Add size and free-space guards, rotating verified backups, recovery and dashboard health reporting.
* Test both package formats and publish verified artifacts on matching version tags.

Before upgrading, back up history and check the 8 MiB default database cap. Native GL.iNet login and hardware-specific tracking still need live verification.
