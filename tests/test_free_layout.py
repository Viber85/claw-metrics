import copy
import json
from pathlib import Path
import unittest
import claw_modular
import main

class FreeLayoutTests(unittest.TestCase):
    def setUp(self):
        self.layout=json.loads(Path('experiments/modular/two-rows.json').read_text())
    def test_roundtrip(self):
        d=self.layout
        d['root']['free']=True
        d['root']['children'][0].update(freeX=-22,freeY=91)
        d['root']['children'][1].update(freeX=500,freeY=220,free=True)
        result=claw_modular.validate_layout(d)
        self.assertEqual(claw_modular.load_layout(json.dumps(result)),result)
        self.assertEqual(main.normalize({'modular_layout':d})['modular_layout'],result)
        self.assertTrue(claw_modular.encode_native(result).startswith('CLAW_MODULAR_V8\n'))
        self.assertEqual(result['root']['children'][0]['freeY'],91)
    def test_legacy_and_invalid(self):
        self.assertTrue(claw_modular.encode_native(self.layout).startswith('CLAW_MODULAR_V6\n'))
        for value in [-2001,2001,True,float('inf'),'x']:
            d=copy.deepcopy(self.layout)
            d['root']['children'][0]['freeX']=value
            with self.assertRaises(ValueError):claw_modular.validate_layout(d)
        d=copy.deepcopy(self.layout);d['root']['free']='yes'
        with self.assertRaises(ValueError):claw_modular.validate_layout(d)

    def test_precision_scale_transport(self):
        d=copy.deepcopy(self.layout)
        d['root']['free']=True
        d['root']['scale']=300
        d['root']['children'][0].update(freeX=120,freeY=80,scale=150)
        actual=claw_modular.validate_layout(d)
        self.assertEqual(actual['root']['scale'],300)
        self.assertEqual(main.normalize({'modular_layout':actual})['modular_layout'],actual)
        self.assertTrue(claw_modular.encode_native(actual).startswith('CLAW_MODULAR_V8\n'))
        d['root']['scale']=301
        with self.assertRaises(ValueError):claw_modular.validate_layout(d)

    def test_position_lock_is_persisted_without_renderer_change(self):
        d=copy.deepcopy(self.layout)
        d['root']['free']=True
        d['root']['children'][0].update(freeX=22,freeY=91)
        before=claw_modular.encode_native(claw_modular.validate_layout(d))
        d['root']['children'][0]['positionLocked']=True
        result=claw_modular.validate_layout(d)
        self.assertTrue(result['root']['children'][0]['positionLocked'])
        self.assertEqual(main.normalize({'modular_layout':result})['modular_layout'],result)
        self.assertEqual(claw_modular.load_layout(json.dumps(result)),result)
        self.assertEqual(claw_modular.encode_native(result),before)
        d['root']['children'][0]['positionLocked']='true'
        with self.assertRaises(ValueError):claw_modular.validate_layout(d)

    def test_resolution_metadata_and_legacy_default(self):
        old=copy.deepcopy(self.layout)
        self.assertNotIn('autoScale',claw_modular.validate_layout(old))
        self.assertTrue(claw_modular.encode_native(old).startswith('CLAW_MODULAR_V6\n'))
        for enabled in (True,False):
            doc={**old,'referenceWidth':1280,'referenceHeight':800,'autoScale':enabled}
            validated=claw_modular.validate_layout(doc)
            self.assertEqual(main.normalize({'modular_layout':doc})['modular_layout'],validated)
            self.assertEqual(claw_modular.load_layout(json.dumps(validated)),validated)
            self.assertEqual(claw_modular.encode_native(validated).splitlines()[3],f'{int(enabled)} 1280 800')
            self.assertTrue(claw_modular.encode_native(validated).startswith('CLAW_MODULAR_V14\n'))
        for bad in ({'autoScale':1},{'referenceWidth':1280},{'referenceHeight':800},{'referenceWidth':1280.1,'referenceHeight':800},{'referenceWidth':319,'referenceHeight':800}):
            with self.assertRaises(ValueError):claw_modular.validate_layout({**old,**bad})
