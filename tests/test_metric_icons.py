import copy
import importlib.util
import json
from pathlib import Path
import unittest
import claw_modular
import main

class MetricIconsTests(unittest.TestCase):
    def test_all_icons_roundtrip_and_bounds(self):
        geometry=json.loads(Path('src/modular/metric-icons.json').read_text())
        self.assertEqual(set(geometry),claw_modular.ICON_TOKENS)
        doc=json.loads(Path('experiments/modular/two-rows.json').read_text())
        metric=copy.deepcopy(doc['root']['children'][0]['children'][0])
        doc['root']['children']=[]
        for i,token in enumerate(geometry):
            n=copy.deepcopy(metric);n.update(id=str(i),kind='metric',children=[],token=token,width=22,height=22,color='#ABCDEF',freeX=5*i,freeY=10)
            doc['root']['children'].append(n)
        doc['root']['free']=True
        validated=claw_modular.validate_layout(doc)
        self.assertEqual(main.normalize({'modular_layout':doc})['modular_layout'],validated)
        self.assertEqual(claw_modular.load_layout(json.dumps(validated)),validated)
        self.assertTrue(claw_modular.encode_native(doc).startswith('CLAW_MODULAR_V8\n'))
        spec=importlib.util.spec_from_file_location('devschema',Path('experiments/modular/schema.py'))
        mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
        self.assertEqual(mod.validate_layout(doc),validated)
        for key,value in [('width',7),('height',7),('width',241),('height',241),('token','icon.fake')]:
            invalid=copy.deepcopy(doc);invalid['root']['children'][0][key]=value
            with self.assertRaises(ValueError):claw_modular.validate_layout(invalid)
