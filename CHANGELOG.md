# 0.6.0

* Track per-session interface, Wi-Fi band when reported, and IP. Separate roaming sessions and distinguish idle, unknown, online and offline devices.
* Combine LAN forwarding age, IPv4 and IPv6 neighbor reachability, ARP and lease hints. Retain vendor client detection and hostapd fallback.
* Buffer writes in RAM, checkpoint changed rows, and support configurable polling, grace, internal storage, USB and volatile mode.
* Add size and free-space guards, rotating verified backups, recovery and dashboard health reporting.
* Test both package formats and publish verified artifacts on matching version tags.

Before upgrading, back up history and check the 8 MiB default database cap. Native GL.iNet login and hardware-specific tracking still need live verification.
