#!/bin/bash
# pingpong.sh — live view of the client<->gateway exchange during a run.
#
# CLIENT --PING #seq--> SERVER, and SERVER --PONG #seq--> back (receipt confirmed).
# Run this in a SECOND terminal while the testbed is up (containers `client` + `server`),
# e.g. start ./test-agriculture-dualpath.sh in one terminal and ./pingpong.sh in another.
#
# Usage:  ./pingpong.sh            # follow live
#         ./pingpong.sh --all      # include history from the start of the current containers
set -u
C='\033[0;36m'; G='\033[0;32m'; Y='\033[1;33m'; NC='\033[0m'
TAIL="--tail 0"; [ "${1:-}" = "--all" ] && TAIL="--tail 1000"

if ! docker ps --format '{{.Names}}' | grep -qx client || ! docker ps --format '{{.Names}}' | grep -qx server; then
  echo "client/server containers not running — start a test first (./test-agriculture-dualpath.sh)"; exit 1
fi

echo -e "${Y}ping-pong: CLIENT ──PING #seq──▶ SERVER ──PONG #seq──▶ (Ctrl-C to stop)${NC}"
echo "------------------------------------------------------------------------"

# CLIENT side: each record send -> a PING (left, sent on WiFi or 4G)
( docker logs -f $TAIL client 2>&1 \
  | grep --line-buffered "PING seq=" \
  | sed -u -E "s/.*PING seq=([0-9]+).*dist=([0-9]+).*rssi=(-?[0-9]+).*path=([A-Za-z0-9]+).*/$(printf "$C")CLIENT ──PING #\1──▶              $(printf "$NC")(d=\2m rssi=\3 via \4)/" ) &
P1=$!

# SERVER side: each received record -> a PONG (right, with the path it arrived on)
( docker logs -f $TAIL server 2>&1 \
  | grep --line-buffered -oE '"seq":[0-9]+,"distance":[0-9.]+,"rssi":[-0-9.]+,"rssi_label":"[a-z0-9]+","path":[0-9]' \
  | sed -u -E "s/\"seq\":([0-9]+).*\"path\":([0-9]).*/$(printf "$G")            ◀──PONG #\1   SERVER got it (path \2)$(printf "$NC")/" ) &
P2=$!

trap "kill $P1 $P2 2>/dev/null" INT TERM
wait
