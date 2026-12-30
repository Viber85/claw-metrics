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
        for key,value in [('width',0),('height',0),('width',241),('height',241),('token','icon.fake')]:
            invalid=copy.deepcopy(doc);invalid['root']['children'][0][key]=value
            with self.assertRaises(ValueError):claw_modular.validate_layout(invalid)

    def test_orientation_transport_and_native_geometry(self):
        import subprocess
        import tempfile
        doc=json.loads(Path('experiments/modular/two-rows.json').read_text())
        node=copy.deepcopy(doc['root']['children'][0]['children'][0])
        node.update(id='oriented',kind='metric',children=[],token='icon.gpu',width=48,height=24,
                    iconRotation=90,iconFlipX=True,iconFlipY=False)
        doc['root']['children']=[node,dict(node,id='other',token='battery.time',iconRotation=270,iconFlipX=False,iconFlipY=True)]
        doc=claw_modular.validate_layout(doc)
        payload=claw_modular.encode_native(doc)
        self.assertTrue(payload.startswith('CLAW_MODULAR_V15\n'))
        for key,value in [('iconRotation',91),('iconRotation',True),('iconFlipX',1),('iconFlipY','true'),('token','fps.value')]:
            invalid=copy.deepcopy(doc);invalid['root']['children'][0][key]=value
            with self.assertRaises(ValueError):claw_modular.validate_layout(invalid)
        spec=importlib.util.spec_from_file_location('devschema',Path('experiments/modular/schema.py'))
        mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
        self.assertEqual(mod.encode_native(doc),payload)
        source=r"""
#include "claw_modular_transport.h"
#include <iostream>
#include <iterator>
#include <cassert>
using namespace claw_modular;
int main(){
 auto doc=decode(std::string((std::istreambuf_iterator<char>(std::cin)),{}));
 assert(doc.nodes[1].icon_rotation==90&&doc.nodes[1].icon_flip_x&&!doc.nodes[1].icon_flip_y);
 assert(doc.nodes[2].icon_rotation==270&&!doc.nodes[2].icon_flip_x&&doc.nodes[2].icon_flip_y);
 const auto& plug=plug_icon();
 assert(plug.paths.size()==5&&plug.paths[0][0].x==8&&plug.paths[0][0].y==3&&plug.paths[4][1].y==22);
 for(int r:{0,90,180,270})for(bool x:{false,true})for(bool y:{false,true})for(auto path:plug.paths)for(auto p:path){
   auto point=orient_icon_point(p,r,x,y);
   assert(point.x>=1&&point.x<=23&&point.y>=1&&point.y<=23);
 }
 auto p=orient_icon_point({8,3},90,true,false);
 assert(p.x==21&&p.y==16);
 p=orient_icon_point({8,3},270,false,true);
 assert(p.x==21&&p.y==16);
}
"""
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/'probe.cpp';src.write_text(source)
            binary=Path(d)/'probe'
            subprocess.run(['g++','-std=c++14','-I','experiments/native',str(src),'-o',str(binary)],check=True)
            subprocess.run([str(binary)],input=payload,text=True,check=True)
