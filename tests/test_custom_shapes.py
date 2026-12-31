import copy
import json
import unittest
from pathlib import Path
import claw_modular
from experiments.modular import schema

class CustomShapes(unittest.TestCase):
    def setUp(self):
        self.layout=json.loads(Path('assets/modular/horizontal.json').read_text())
        self.base=copy.deepcopy(self.layout['root']['children'][0]['children'][0])
        self.base.update(kind='metric',children=[],id='custom-test',name='Custom',token='custom.shape',width=210,height=80,opacity=100,rotation=-25)
        self.base['shape']={'kind':'path','fill':'gradient','endColor':'#293677','angle':45,'radius':0,'slant':16,'closed':True,'nodes':[{'x':0,'y':0,'mode':'corner'},{'x':1000,'y':0,'mode':'smooth','incoming':{'x':750,'y':0},'outgoing':{'x':1000,'y':250}},{'x':0,'y':1000,'mode':'corner'}]}
        self.layout['root']['children']=[self.base]
    def test_roundtrip_and_native_safe(self):
        validated=claw_modular.validate_layout(self.layout)
        self.assertEqual(validated,schema.validate_layout(self.layout))
        self.assertEqual(validated,claw_modular.load_layout(json.dumps(validated)))
        native=claw_modular.encode_native(validated)
        self.assertIn(' separator ',native)
        self.assertNotIn('custom.shape',native)
        self.assertEqual(native,schema.encode_native(validated))
    def test_text_roundtrip(self):
        self.base.pop('shape')
        self.base.update(token='custom.text',fontFamily='tomorrow',fontStyle='italic',customText={'content':'<script>😀','size':17,'spacing':2,'alignment':'right','opacity':70})
        self.assertEqual(claw_modular.validate_layout(self.layout)['root']['children'][0]['customText'],self.base['customText'])
        self.assertNotIn('<script>',claw_modular.encode_native(self.layout))
    def test_invalid_nodes(self):
        for nodes in ([], self.base['shape']['nodes']*30, [{'x':-1,'y':0,'mode':'corner'}]*3, [{'x':0,'y':0,'mode':'bad'}]*3):
            bad=copy.deepcopy(self.layout)
            bad['root']['children'][0]['shape']['nodes']=nodes
            with self.assertRaises(ValueError):claw_modular.validate_layout(bad)
