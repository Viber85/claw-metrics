"""Advanced graph presentation survives normalization and native fallback."""
import copy
import json
from pathlib import Path
import unittest
import claw_modular
import main

ROOT = Path(__file__).resolve().parents[1]
PRESENTATION = dict(style='line', thickness=1.5, history=60, smoothing='low', axis='fixed', maxMs=33.3, target=True, targetFps=60)


def graph_node(layout):
    def walk(n):
        if n['token'] in ('graph','graph.framegen') and n['kind']=='metric':
            return n
        for c in n['children']:
            x=walk(c)
            if x:
                return x
    return walk(layout['root'])


class GraphControlsTest(unittest.TestCase):
    def setUp(self):
        self.layout=json.loads((ROOT/'experiments/modular/graph-focus.json').read_text())
        self.graph=graph_node(self.layout)
        self.old=claw_modular.encode_native(self.layout)

    def test_roundtrip(self):
        self.graph['graphPresentation']=copy.deepcopy(PRESENTATION)
        value=claw_modular.validate_layout(self.layout)
        self.assertEqual(graph_node(value)['graphPresentation'], PRESENTATION)
        self.assertEqual(claw_modular.load_layout(json.dumps(value)),value)
        self.assertEqual(claw_modular.encode_native(value), self.old)
        normalized=main.normalize({'modular_enabled':True,'modular_layout':value,'style_presets':{'1':{'modular_layout':value}}})
        self.assertEqual(graph_node(normalized['modular_layout'])['graphPresentation'],PRESENTATION)
        self.assertEqual(graph_node(normalized['style_presets']['1']['modular_layout'])['graphPresentation'],PRESENTATION)
        self.graph['token']='graph.framegen'
        self.assertEqual(graph_node(claw_modular.validate_layout(self.layout))['graphPresentation'],PRESENTATION)

    def test_auto_fg_independent_fps_axis_roundtrip(self):
        self.graph['token']='graph.framegen'
        self.graph['graphPresentation']={**PRESENTATION,'maxFps':120}
        value=claw_modular.validate_layout(self.layout)
        self.assertEqual(graph_node(value)['graphPresentation']['maxFps'],120)
        self.assertEqual(graph_node(value)['graphPresentation']['maxMs'],33.3)
        self.graph['graphPresentation']['maxFps']=0
        with self.assertRaises(ValueError):
            claw_modular.validate_layout(self.layout)

    def test_bad_values_and_non_graph_rejected(self):
        for k,bad in [('style','weird'),('thickness',.4),('thickness',True),('history',42),('history',True),('smoothing','max'),('axis','log'),('maxMs',0),('maxMs',float('inf')),('target',1),('targetFps',61),('targetFps',True)]:
            self.graph['graphPresentation']={**PRESENTATION,k:bad}
            with self.subTest(field=k,value=bad), self.assertRaises(ValueError):
                claw_modular.validate_layout(self.layout)
        self.graph['graphPresentation']=PRESENTATION
        self.graph['token']='fps.value'
        with self.assertRaises(ValueError):
            claw_modular.validate_layout(self.layout)
        self.graph['graphPresentation']=None
        with self.assertRaises(ValueError):
            claw_modular.validate_layout(self.layout)
