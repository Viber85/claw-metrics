"""Advanced graph presentation survives normalization and native fallback."""
import copy
import json
from pathlib import Path
import unittest
import claw_modular
import main

ROOT = Path(__file__).resolve().parents[1]
GRADIENT = dict(type='linear', colors=[dict(position=0,color='#FF0000'),dict(position=100,color='#0000FF')],
    opacity=[dict(position=0,opacity=100),dict(position=100,opacity=25)],angle=0,scale=100,offsetX=0,offsetY=0,
    reverse=False,repeat=False,interpolation='linear',dither=False)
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

    def test_independent_graph_paint_roundtrip(self):
        for token in ('graph','graph.framegen'):
            self.graph['token']=token
            before=claw_modular.encode_native(self.layout)
            self.graph.update(graphStrokeGradient=copy.deepcopy(GRADIENT),
                graphFillGradient={**copy.deepcopy(GRADIENT),'type':'radial'},graphFillColor='#12ABCD')
            valid=claw_modular.validate_layout(self.layout)
            paint=graph_node(valid)
            self.assertEqual(paint['graphStrokeGradient'],GRADIENT)
            self.assertEqual(paint['graphFillGradient']['type'],'radial')
            self.assertEqual(paint['graphFillColor'],'#12ABCD')
            self.assertEqual(claw_modular.load_layout(json.dumps(valid)),valid)
            self.assertEqual(claw_modular.encode_native(valid),before)
            normalized=main.normalize({'modular_enabled':True,'modular_layout':valid,'style_presets':{'1':{'modular_layout':valid}}})
            self.assertEqual(graph_node(normalized['modular_layout'])['graphStrokeGradient'],GRADIENT)
            self.assertEqual(graph_node(normalized['style_presets']['1']['modular_layout'])['graphFillGradient']['type'],'radial')
            for field in ('graphStrokeGradient','graphFillGradient','graphFillColor'):
                del self.graph[field]

    def test_graph_paint_rejects_bad_target_and_spec(self):
        for field,value,bad in [('graphStrokeGradient',GRADIENT,{**GRADIENT,'scale':0}),
                ('graphFillGradient',GRADIENT,{**GRADIENT,'opacity':[]}),
                ('graphFillColor','#FFFFFF','javascript:evil')]:
            self.graph[field]=bad
            with self.subTest(field=field),self.assertRaises(ValueError):
                claw_modular.validate_layout(self.layout)
            self.graph[field]=value
            self.graph['token']='fps.value'
            with self.subTest(field=field),self.assertRaises(ValueError):
                claw_modular.validate_layout(self.layout)
            self.graph['token']='graph'
            del self.graph[field]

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
