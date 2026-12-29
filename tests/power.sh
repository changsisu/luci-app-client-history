#!/bin/sh
set -eu
. files/usr/lib/client-history/power
SUPPLIES=$(mktemp -d)
trap 'rm -rf "$SUPPLIES"' EXIT
PROFILE=auto BASE_GRACE=90 EMPTY=0 NOW=601 IDLE=120
power_plan
[ "$POWER:$POLL:$FLUSH" = balanced:15:15 ]
b=$SUPPLIES/BAT0
mkdir "$b"
echo Battery > "$b/type"
echo Discharging > "$b/status"
echo 20 > "$b/capacity"
power_plan
[ "$POWER:$POLL:$FLUSH" = battery:30:30 ]
echo 19 > "$b/capacity"
power_plan
[ "$POWER:$POLL" = low:60 ]
EMPTY=301
power_plan
[ "$POLL:$GRACE" = 120:120 ]
EMPTY=0
echo Charging > "$b/status"
power_plan
[ "$POWER" = balanced ]
PROFILE=performance
power_plan
[ "$POLL:$FLUSH" = 10:5 ]
echo 'PASS: telemetry fallback, battery, low power, idle and charging'
