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
    def test_shape_styles_roundtrip_and_bounds(self):
        self.base['skew']=-45
        self.base['shape'].update(cornerRadius=24,lineCap='butt')
        valid=claw_modular.validate_layout(self.layout)
        self.assertEqual(valid,schema.validate_layout(self.layout))
        node=valid['root']['children'][0]
        self.assertEqual(node['skew'],-45)
        self.assertEqual(node['shape']['cornerRadius'],24)
        self.assertEqual(node['shape']['lineCap'],'butt')
        for field,value in (('skew',46),('skew',True),('cornerRadius',501),('lineCap','square')):
            bad=copy.deepcopy(self.layout)
            node=bad['root']['children'][0]
            target=node if field=='skew' else node['shape']
            target[field]=value
            for validate in (claw_modular.validate_layout,schema.validate_layout):
                with self.assertRaises(ValueError):validate(bad)
    def test_text_roundtrip(self):
        self.base.pop('shape')
        self.base.update(token='custom.text',skew=20,fontFamily='tomorrow',fontStyle='italic',customText={'content':'<script>😀','size':17,'spacing':2,'alignment':'right','opacity':70})
        self.assertEqual(claw_modular.validate_layout(self.layout)['root']['children'][0]['customText'],self.base['customText'])
        self.assertEqual(claw_modular.validate_layout(self.layout)['root']['children'][0]['skew'],20)
        self.assertNotIn('<script>',claw_modular.encode_native(self.layout))
    def test_gradient_specs_validation_and_legacy_native(self):
        gradient={'type':'diamond','colors':[{'position':0,'color':'#123ABC','midpoint':32},{'position':42,'color':'#fffFFF'},{'position':100,'color':'#ABCDEF'}],
                  'opacity':[{'position':0,'opacity':0},{'position':100,'opacity':90}],'angle':33.5,'scale':125,'aspect':125,'offsetX':-12,'offsetY':20,
                  'reverse':False,'repeat':True,'interpolation':'smooth','dither':True}
        legacy=claw_modular.encode_native(self.layout)
        self.base['fillGradient']=copy.deepcopy(gradient)
        self.base['strokeGradient']=copy.deepcopy(gradient)
        value=claw_modular.validate_layout(self.layout)
        self.assertEqual(value,schema.validate_layout(self.layout))
        self.assertEqual(value['root']['children'][0]['fillGradient'],gradient)
        self.assertEqual(value,claw_modular.load_layout(json.dumps(value)))
        self.assertEqual(claw_modular.encode_native(value),legacy)
        for key,bad in [('scale',0),('aspect',24),('aspect',401),('aspect',True),('angle',361),('colors',[{'position':0,'color':'url(evil)'},{'position':100,'color':'#012345'}]),('opacity',[{'position':20,'opacity':110}]),('reverse',1),('type','unknown')]:
            invalid=copy.deepcopy(self.layout)
            invalid['root']['children'][0]['fillGradient'][key]=bad
            for validate in (claw_modular.validate_layout,schema.validate_layout):
                with self.assertRaises(ValueError): validate(invalid)
        invalid=copy.deepcopy(self.layout)
        invalid['root']['children'][0]['token']='fps.value'
        with self.assertRaises(ValueError):claw_modular.validate_layout(invalid)

    def test_invalid_nodes(self):
        for nodes in ([], self.base['shape']['nodes']*30, [{'x':-1,'y':0,'mode':'corner'}]*3, [{'x':0,'y':0,'mode':'bad'}]*3):
            bad=copy.deepcopy(self.layout)
            bad['root']['children'][0]['shape']['nodes']=nodes
            with self.assertRaises(ValueError):claw_modular.validate_layout(bad)
