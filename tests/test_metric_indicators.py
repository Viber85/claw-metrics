"""Layout V9/V10 indicator data is validated identically by plugin and DevLab."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest
import claw_modular

class MetricIndicatorTests(unittest.TestCase):
    def setUp(self):
        self.document=json.loads(Path('experiments/modular/two-rows.json').read_text())
        self.metric=copy.deepcopy(self.document['root']['children'][0]['children'][0])
        self.metric.update(id='gauge',kind='metric',children=[],name='GPU indicator',
            token='indicator.gpu.load',width=96,height=16,indicator={
                'shape':'horizontal','min':0,'max':100,'thickness':8,'rounded':True,
                'fillOpacity':100,'trackOpacity':80,'trackColor':'#50545C',
                'thresholds':[{'value':70,'color':'#FFAA44'},{'value':90,'color':'#FF0000'}]})
        self.document['root']['children']=[self.metric]

    def test_roundtrip_supported_sources_and_shapes(self):
        for token in claw_modular.INDICATOR_TOKENS:
            for shape in claw_modular.INDICATOR_SHAPES:
                self.metric['token']=token
                self.metric['indicator']['shape']=shape
                segmented=shape in claw_modular.SEGMENTED_SHAPES
                if segmented:self.metric['indicator'].update(segmentCount=18,segmentGap=3.5)
                else:
                    self.metric['indicator'].pop('segmentCount',None)
                    self.metric['indicator'].pop('segmentGap',None)
                doc=claw_modular.validate_layout(self.document)
                self.assertEqual(claw_modular.load_layout(json.dumps(doc)),doc)
                self.assertEqual(doc['root']['children'][0]['indicator'],self.metric['indicator'])
                self.assertTrue(claw_modular.encode_native(doc).startswith('CLAW_MODULAR_V10\n' if segmented else 'CLAW_MODULAR_V9\n'))
        spec=importlib.util.spec_from_file_location('devschema',Path('experiments/modular/schema.py'))
        mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
        self.assertEqual(mod.validate_layout(self.document),claw_modular.validate_layout(self.document))
        self.assertEqual(mod.encode_native(self.document),claw_modular.encode_native(self.document))

    def test_gradient_persistence_and_v16(self):
        for shape in claw_modular.INDICATOR_SHAPES:
            self.metric['indicator'].update(shape=shape,gradient={'colors':['#FF0000','#00FF00','#0000FF'],'reverse':True})
            doc=claw_modular.validate_layout(self.document)
            self.assertEqual(claw_modular.load_layout(json.dumps(doc)),doc)
            self.assertEqual(doc['root']['children'][0]['indicator']['gradient'],self.metric['indicator']['gradient'])
            encoded=claw_modular.encode_native(doc)
            self.assertTrue(encoded.startswith('CLAW_MODULAR_V16\n'))
            self.assertTrue(encoded.splitlines()[-1].endswith('3 1 FF0000 00FF00 0000FF'))
            for gradient in (None, {}, {'colors':['#FF0000'],'reverse':False}, {'colors':['#FF0000','#000000'],'reverse':0}, {'colors':['#FF0000',''],'reverse':False}):
                bad=copy.deepcopy(self.document);bad['root']['children'][0]['indicator']['gradient']=gradient
                with self.assertRaises(ValueError):claw_modular.validate_layout(bad)
        spec=importlib.util.spec_from_file_location('devschema',Path('experiments/modular/schema.py'))
        mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
        self.assertEqual(mod.validate_layout(self.document),claw_modular.validate_layout(self.document))
        self.assertEqual(mod.encode_native(self.document),claw_modular.encode_native(self.document))

    def test_segment_defaults_and_bounds(self):
        for shape in claw_modular.SEGMENTED_SHAPES:
            self.metric['indicator']['shape']=shape
            actual=claw_modular.validate_layout(self.document)['root']['children'][0]['indicator']
            self.assertEqual((actual['segmentCount'],actual['segmentGap']),(16,2))
            for key, value in [('segmentCount',1),('segmentCount',33),('segmentCount',10.5),('segmentCount',True),('segmentCount',None),('segmentGap',-1),('segmentGap',25),('segmentGap',None),('segmentGap',float('nan'))]:
                with self.subTest(shape=shape,key=key,value=value):
                    bad=copy.deepcopy(self.document);bad['root']['children'][0]['indicator'][key]=value
                    with self.assertRaises(ValueError):claw_modular.validate_layout(bad)
            # Mixed V10 document: old indicators keep their exact V9 fields.
            older=copy.deepcopy(self.metric);older['id']='old';older['indicator']['shape']='ring'
            mixed=copy.deepcopy(self.document);mixed['root']['children'].append(older)
            output=claw_modular.validate_layout(mixed)
            self.assertNotIn('segmentCount',output['root']['children'][1]['indicator'])
            self.assertTrue(claw_modular.encode_native(output).startswith('CLAW_MODULAR_V10\n'))

    def test_bad_values_are_rejected(self):
        for key,value in [('shape','unknown'),('min',100),('max',0),('max',float('inf')),('rounded',1),
            ('thickness',0),('fillOpacity',101),('trackOpacity',-1),('trackColor',''),
            ('thresholds',[{'value':101,'color':'#FFFFFF'}]),
            ('thresholds',[{'value':80,'color':'#FFFFFF'},{'value':70,'color':'#FFFFFF'}]),
            ('thresholds',[{'value':80,'color':'#FFFFFF'},{'value':80,'color':'#000000'}]),
            ('thresholds',[{'value':70,'color':''}]),
            ('thresholds',[{'value':70,'color':'#123456'}]*3)]:
            with self.subTest(key=key,value=value):
                bad=copy.deepcopy(self.document)
                bad['root']['children'][0]['indicator'][key]=value
                with self.assertRaises(ValueError):claw_modular.validate_layout(bad)
        for key,value in [('token','indicator.invalid'),('width',0),('height',0),('indicator',None)]:
            bad=copy.deepcopy(self.document);bad['root']['children'][0][key]=value
            with self.assertRaises(ValueError):claw_modular.validate_layout(bad)

    def test_non_indicator_does_not_change_transport_or_keep_indicator_fields(self):
        self.metric['token']='cpu.load';self.metric.update(width=180,height=44)
        n=claw_modular.validate_layout(self.document)['root']['children'][0]
        self.assertNotIn('indicator',n)
        self.assertTrue(claw_modular.encode_native(self.document).startswith('CLAW_MODULAR_V6\n'))
