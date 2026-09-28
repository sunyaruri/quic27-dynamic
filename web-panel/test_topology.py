"""Checks the generated network chain before Docker receives it."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from topology import build_compose, default_topology, load_topology, save_topology, scenario_types, validate_topology


ROOT = Path(__file__).resolve().parent.parent


class TopologyTests(unittest.TestCase):
    def test_scenario_paths_point_to_both_source_trees(self):
        for item in scenario_types(ROOT):
            self.assertTrue((ROOT / item["source_path"]).is_file())
            self.assertTrue((ROOT / item["source_path_cellular"]).is_file())

    def test_extra_nodes_form_a_real_network_chain(self):
        data = default_topology()
        data["nodes"] += [
            {"id": "sim-node-1", "lane": "wifi", "command": "simple-p2p --delay=2ms --bandwidth=10Mbps --queue=2"},
            {"id": "sim-node-2", "lane": "wifi", "command": "drop-rate --rate_to_client=1 --rate_to_server=1"},
            {"id": "sim-node-3", "lane": "cellular", "command": "simple-p2p --delay=3ms --bandwidth=10Mbps --queue=2"},
        ]
        compose = build_compose(ROOT, data)
        services = compose["services"]
        self.assertEqual(set(services["client"]["networks"]), {"web-wifi-0", "web-cellular-0"})
        self.assertEqual(set(services["sim-node-1"]["networks"]), {"web-wifi-0", "web-wifi-1"})
        self.assertEqual(set(services["sim-node-2"]["networks"]), {"web-wifi-1", "leftnet0"})
        self.assertEqual(set(services["sim"]["networks"]), {"leftnet0", "rightnet0"})
        self.assertEqual(services["sim-node-1"]["environment"]["SIM_NEXT_IP"], "10.250.1.2")
        self.assertEqual(services["sim-node-2"]["environment"]["SIM_PREV_IP"], "10.250.1.3")
        self.assertEqual(services["sim"]["environment"]["SIM_PREV_IP"], "193.167.0.3")
        self.assertEqual(services["client"]["environment"]["WIFI_FIRST_SIM_IP"], "10.250.0.2")
        self.assertEqual(services["client"]["environment"]["ENABLE_4G"], "true")
        self.assertEqual(services["server"]["environment"]["WIFI_CLIENT_SUBNET"], "10.250.0.0/24")
        self.assertFalse(any("enable_ipv6" in net for net in compose["networks"].values()))

    def test_invalid_command_is_rejected_before_shell(self):
        data = default_topology()
        data["nodes"][0]["command"] = "simple-p2p --delay=1ms;touch /tmp/unsafe"
        with self.assertRaises(ValueError):
            validate_topology(data, ROOT)

    def test_saved_topology_is_used_on_next_load(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "topology.json"
            data = default_topology()
            data["nodes"].append({"id": "sim-node-1", "lane": "wifi", "command": "simple-p2p --delay=3ms --bandwidth=10Mbps --queue=2"})
            save_topology(path, data, ROOT)
            self.assertEqual(load_topology(path, ROOT), data)
            data["nodes"][-1]["command"] = "simple-p2p --delay=4ms --bandwidth=10Mbps --queue=2"
            save_topology(path, data, ROOT)
            self.assertEqual(load_topology(path, ROOT), data)


    def test_node_label_is_kept_trimmed_and_optional(self):
        data = default_topology()
        data["nodes"][0]["label"] = "  WiFi sawah  "
        data["nodes"][1]["label"] = "   "
        nodes = validate_topology(data, ROOT)["nodes"]
        self.assertEqual(nodes[0]["label"], "WiFi sawah")
        self.assertNotIn("label", nodes[1])

    def test_bad_node_label_is_rejected(self):
        for label in ("x" * 41, "tower\nbaru", 7):
            data = default_topology()
            data["nodes"][0]["label"] = label
            with self.assertRaises(ValueError):
                validate_topology(data, ROOT)

    def test_enable_4g_is_explicit_and_independent_of_extra_nodes(self):
        data = default_topology()
        self.assertEqual(build_compose(ROOT, data)["services"]["client"]["environment"]["ENABLE_4G"], "true")
        data["enable_4g"] = False
        data["nodes"].append({"id": "sim-node-1", "lane": "cellular", "command": "simple-p2p --delay=3ms --bandwidth=10Mbps --queue=2"})
        self.assertEqual(build_compose(ROOT, data)["services"]["client"]["environment"]["ENABLE_4G"], "false")

    def test_enable_4g_defaults_on_and_must_be_boolean(self):
        data = default_topology()
        del data["enable_4g"]
        self.assertIs(validate_topology(data, ROOT)["enable_4g"], True)
        data["enable_4g"] = "false"
        with self.assertRaises(ValueError):
            validate_topology(data, ROOT)


if __name__ == "__main__":
    unittest.main()
