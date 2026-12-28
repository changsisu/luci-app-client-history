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
