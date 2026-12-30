"""Standalone indicators must enable their real telemetry source, not a fake group."""
import copy
import json
from pathlib import Path
import unittest
import main

ROOT = Path(__file__).resolve().parents[1]


class IndicatorSourceFlags(unittest.TestCase):
    def test_standalone_cpu_temp_indicator_enables_hidden_cpu_source(self):
        doc = json.loads((ROOT / "assets/modular/two-rows.json").read_text())
        node = copy.deepcopy(doc["root"]["children"][0]["children"][0])
        node.update(id="indicator-only", kind="metric", token="indicator.cpu.temp",
                    children=[], width=96, height=16, visible=True,
                    indicator={"shape":"horizontal","min":0,"max":100,"thickness":8,
                               "rounded":True,"fillOpacity":100,"trackOpacity":80,
                               "trackColor":"#50545C","thresholds":[]})
        doc["root"]["children"] = [node]
        raw = {"enabled":True, "modular_enabled":True, "modular_layout":doc,
               "cpu":False, "metrics":{"cpu_temp":False}}
        original = copy.deepcopy(raw)
        config = main.mango_config(raw, native_spacing=True)
        self.assertIn("cpu_stats=1\n",config)
        self.assertIn("cpu_temp=1\n",config)
        self.assertEqual(raw,original)
        node["visible"] = False
        config = main.mango_config(raw, native_spacing=True)
        self.assertIn("cpu_stats=0\n",config)
        self.assertIn("cpu_temp=0\n",config)
