"""Packet counters of a simulator container, read from the host.

/proc/<pid>/net/dev shows the interfaces of the container's network namespace, so the panel can
read them without a docker exec per status poll. eth0 faces the client, eth1 faces the server.
Self-check: python net_counters.py
"""

from pathlib import Path
from typing import Dict, Optional


def parse_net_dev(text: str) -> Dict[str, int]:
    """Received packets per interface from a /proc/net/dev table."""
    counts = {}
    for line in text.splitlines()[2:]:
        name, _, data = line.partition(":")
        fields = data.split()
        if len(fields) >= 2:
            counts[name.strip()] = int(fields[1])
    return counts


def sim_packets(pid: int) -> Optional[Dict[str, int]]:
    """Packets that entered a simulator from each side, or None if unreadable."""
    try:
        counts = parse_net_dev(Path(f"/proc/{pid}/net/dev").read_text())
    except (OSError, ValueError):
        return None
    if "eth0" not in counts or "eth1" not in counts:
        return None
    return {"to_server": counts["eth0"], "to_client": counts["eth1"]}


if __name__ == "__main__":
    sample = (
        "Inter-|   Receive                                                |  Transmit\n"
        " face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets\n"
        "    lo:       0       0    0    0    0     0          0         0        0       0\n"
        "  eth0:  912345    4321    0    0    0     0          0         0   887766    4300\n"
        "  eth1:  887000    4299    0    0    0     0          0         0   912000    4321\n"
    )
    assert parse_net_dev(sample) == {"lo": 0, "eth0": 4321, "eth1": 4299}
    assert sim_packets(-1) is None
    print("net_counters self-check OK")
