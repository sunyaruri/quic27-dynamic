"""Persistent simulator topology and Compose generation for the web panel.

Extra simulator nodes are inserted before the existing sim/sim-1 nodes.  Every
node has two Docker interfaces and an ns-3 point-to-point link, so packets on
that lane traverse each configured simulator in order.
"""

from copy import deepcopy
from functools import lru_cache
from pathlib import Path
import json
import re
import shlex

import yaml


LANES = {
    "wifi": {"base": "sim", "left": "leftnet0", "right": "rightnet0",
             "client_subnet": "193.167.0.0/24", "server_subnet": "193.167.100.0/24",
             "server_ip": "193.167.100.100", "base_left_ip": "193.167.0.2",
             "base_right_ip": "193.167.100.2", "slot": 0},
    "cellular": {"base": "sim-1", "left": "leftnet1", "right": "rightnet1",
                 "client_subnet": "193.167.4.0/24", "server_subnet": "193.167.6.0/24",
                 "server_ip": "193.167.6.100", "base_left_ip": "193.167.4.2",
                 "base_right_ip": "193.167.6.2", "slot": 16},
}
MAX_EXTRA_PER_LANE = 6
MAX_LABEL = 40
NODE_ID = re.compile(r"sim-node-[1-9][0-9]*\Z")
ARG = re.compile(r"--[a-z][a-z0-9_-]*(?:=[a-zA-Z0-9_.,/%:+-]+)?\Z")


def scenario_types(root: Path) -> list[dict]:
    """Only advertise scenario programs that both simulator images can build."""
    first = root / "sim" / "scenarios"
    second = root / "sim-1" / "scenarios"
    names = sorted(
        path.name for path in first.iterdir()
        if path.is_dir() and (path / f"{path.name}.cc").is_file()
        and (second / path.name / f"{path.name}.cc").is_file()
    )
    return [{"id": name, "source_path": f"sim/scenarios/{name}/{name}.cc",
             "source_path_cellular": f"sim-1/scenarios/{name}/{name}.cc"} for name in names]


def default_topology() -> dict:
    return {"nodes": [
        {"id": "sim", "lane": "wifi", "command": "simple-p2p --delay=1ms --bandwidth=10Mbps --queue=2"},
        {"id": "sim-1", "lane": "cellular", "command": "simple-p2p --delay=1ms --bandwidth=50Mbps --queue=2"},
    ], "enable_4g": True}


def validate_topology(data: dict, root: Path) -> dict:
    if not isinstance(data, dict) or not isinstance(data.get("nodes"), list):
        raise ValueError("Topology must contain a nodes list")
    allowed = {item["id"] for item in scenario_types(root)}
    nodes = data["nodes"]
    ids = [node.get("id") for node in nodes if isinstance(node, dict)]
    if len(ids) != len(nodes) or len(ids) != len(set(ids)):
        raise ValueError("Node IDs must be unique")
    if ids.count("sim") != 1 or ids.count("sim-1") != 1:
        raise ValueError("Both base simulators are required")
    result = []
    counts = {lane: 0 for lane in LANES}
    for node in nodes:
        node_id, lane, command = node.get("id"), node.get("lane"), node.get("command")
        if lane not in LANES or not isinstance(command, str) or len(command) > 512:
            raise ValueError("Invalid node lane or command")
        if node_id in ("sim", "sim-1"):
            if node_id != LANES[lane]["base"]:
                raise ValueError("Base simulator is in the wrong lane")
        elif not isinstance(node_id, str) or not NODE_ID.fullmatch(node_id):
            raise ValueError("Invalid simulator node ID")
        else:
            counts[lane] += 1
            if counts[lane] > MAX_EXTRA_PER_LANE:
                raise ValueError(f"At most {MAX_EXTRA_PER_LANE} extra nodes per lane")
        try:
            parts = shlex.split(command)
        except ValueError as exc:
            raise ValueError("Invalid scenario command") from exc
        if not parts or parts[0] not in allowed or any(not ARG.fullmatch(arg) for arg in parts[1:]):
            raise ValueError(f"Invalid scenario command for {node_id}")
        source = (root / "sim" / "scenarios" / parts[0] / f"{parts[0]}.cc").read_text()
        source_cellular = (root / "sim-1" / "scenarios" / parts[0] / f"{parts[0]}.cc").read_text()
        arguments = set(re.findall(r'cmd\.AddValue\("([^"]+)"', source))
        arguments &= set(re.findall(r'cmd\.AddValue\("([^"]+)"', source_cellular))
        if any(arg[2:].split("=", 1)[0] not in arguments for arg in parts[1:]):
            raise ValueError(f"Unknown scenario parameter for {node_id}")
        label = node.get("label", "")
        if not isinstance(label, str) or len(label) > MAX_LABEL or not label.isprintable():
            raise ValueError(f"Invalid label for {node_id}")
        entry = {"id": node_id, "lane": lane, "command": command}
        if label.strip():
            entry["label"] = label.strip()
        result.append(entry)
    enable_4g = data.get("enable_4g", True)
    if not isinstance(enable_4g, bool):
        raise ValueError("enable_4g must be true or false")
    return {"nodes": result, "enable_4g": enable_4g}


@lru_cache(maxsize=16)
def _load_cached(path: str, root: str, modified: int, size: int) -> dict:
    return validate_topology(json.loads(Path(path).read_text()), Path(root))


def load_topology(path: Path, root: Path) -> dict:
    if not path.exists():
        return default_topology()
    stat = path.stat()
    return deepcopy(_load_cached(str(path), str(root), stat.st_mtime_ns, stat.st_size))


def save_topology(path: Path, data: dict, root: Path) -> dict:
    topology = validate_topology(data, root)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(topology, indent=2) + "\n")
    temporary.replace(path)
    _load_cached.cache_clear()
    return topology


def _environment(service: dict) -> dict:
    values = service.get("environment", {})
    if isinstance(values, list):
        values = dict(item.split("=", 1) for item in values)
    service["environment"] = values
    return values


def build_compose(root: Path, topology: dict) -> dict:
    """Build one complete Compose model; static networks remain unchanged."""
    topology = validate_topology(topology, root)
    compose = yaml.safe_load((root / "docker-compose.yml").read_text())
    services = compose["services"]
    client, server = services["client"], services["server"]
    client_env, server_env = _environment(client), _environment(server)
    client_env["ENABLE_4G"] = "true" if topology["enable_4g"] else "false"

    for lane, spec in LANES.items():
        extras = [node for node in topology["nodes"] if node["lane"] == lane and node["id"] != spec["base"]]
        base_node = next(node for node in topology["nodes"] if node["id"] == spec["base"])
        base = services[spec["base"]]
        base_env = _environment(base)
        base_env["SCENARIO"] = base_node["command"]
        base_env["SIM_LEFT_IP"] = spec["base_left_ip"]
        base_env["SIM_RIGHT_IP"] = spec["base_right_ip"]
        base_env["SIM_SERVER_SUBNET"] = spec["server_subnet"]

        if extras:
            networks = [f"web-{lane}-{index}" for index in range(len(extras))]
            subnets = [f"10.250.{spec['slot'] + index}.0/24" for index in range(len(extras))]
            client_ip = f"10.250.{spec['slot']}.100"
            first_gateway = f"10.250.{spec['slot']}.2"
            client_subnet = subnets[0]
            client["networks"].pop(spec["left"])
            client["networks"][networks[0]] = {"ipv4_address": client_ip}
            for index, network in enumerate(networks):
                compose["networks"][network] = {
                    "driver": "bridge",
                    "driver_opts": {"com.docker.network.bridge.enable_ip_masquerade": "false"},
                    "ipam": {"config": [{"subnet": subnets[index]}]},
                }
            for index, node in enumerate(extras):
                left_net = networks[index]
                right_net = networks[index + 1] if index + 1 < len(extras) else spec["left"]
                left_ip = f"10.250.{spec['slot'] + index}.2"
                right_ip = (f"10.250.{spec['slot'] + index + 1}.3"
                            if index + 1 < len(extras) else spec["base_left_ip"].rsplit(".", 1)[0] + ".3")
                next_ip = (f"10.250.{spec['slot'] + index + 1}.2"
                           if index + 1 < len(extras) else spec["base_left_ip"])
                previous_ip = (f"10.250.{spec['slot'] + index}.3" if index else "")
                service = deepcopy(base)
                service["container_name"] = node["id"]
                service["hostname"] = node["id"]
                service["volumes"] = [f"./logs/{node['id']}:/logs"]
                service["networks"] = {
                    left_net: {"ipv4_address": left_ip, "interface_name": "eth0"},
                    right_net: {"ipv4_address": right_ip, "interface_name": "eth1"},
                }
                service["environment"] = {
                    "SCENARIO": node["command"], "SIM_LEFT_IP": left_ip,
                    "SIM_RIGHT_IP": right_ip, "SIM_CLIENT_SUBNET": client_subnet,
                    "SIM_SERVER_SUBNET": spec["server_subnet"],
                    "SIM_CLIENT_IP": client_ip, "SIM_SERVER_IP": spec["server_ip"],
                    "SIM_PREV_IP": previous_ip, "SIM_NEXT_IP": next_ip,
                }
                services[node["id"]] = service
                client.setdefault("depends_on", []).append(node["id"])
                server.setdefault("depends_on", []).append(node["id"])
            base_env["SIM_PREV_IP"] = spec["base_left_ip"].rsplit(".", 1)[0] + ".3"
        else:
            client_ip = spec["client_subnet"].split("/")[0].rsplit(".", 1)[0] + ".100"
            first_gateway = spec["base_left_ip"]
            client_subnet = spec["client_subnet"]
            base_env["SIM_PREV_IP"] = ""

        base_env["SIM_NEXT_IP"] = ""
        base_env["SIM_CLIENT_SUBNET"] = client_subnet
        base_env["SIM_CLIENT_IP"] = client_ip
        base_env["SIM_SERVER_IP"] = spec["server_ip"]
        upper = "WIFI" if lane == "wifi" else "CELL"
        client_env[f"CLIENT_{upper}_IP"] = client_ip
        client_env[f"{upper}_FIRST_SIM_IP"] = first_gateway
        client_env[f"{upper}_CLIENT_SUBNET"] = client_subnet
        server_env[f"{upper}_CLIENT_SUBNET"] = client_subnet
        if lane == "cellular":
            client_env["LOCAL_4G_IP"] = client_ip
        suffix = "a" if lane == "wifi" else "b"
        server["extra_hosts"] = [
            (entry.split(":", 1)[0] + ":" + client_ip)
            if entry.startswith((f"client4{suffix}:", f"client46{suffix}:")) and entry.count(":") == 1
            else entry for entry in server.get("extra_hosts", [])
            if not entry.startswith((f"client6{suffix}:",)) and not (entry.startswith(f"client46{suffix}:") and entry.count(":") > 1)
        ]
    return compose


def write_compose(path: Path, root: Path, topology: dict) -> None:
    compose = build_compose(root, topology)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(yaml.safe_dump(compose, sort_keys=False))
    temporary.replace(path)
