"""Generate the native geometry header from the original SVG point data."""
import json
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
source=json.loads((ROOT/'src/modular/metric-icons.json').read_text())
out=['// Generated from src/modular/metric-icons.json by tools/generate_metric_icons.py.','#pragma once','#include <string>','#include <vector>','namespace claw_modular {','struct IconPoint { float x,y; };','struct IconShape { const char* token; const char* reading; std::vector<std::vector<IconPoint>> paths; };','inline const IconShape* find_icon(const std::string& token){',' static const std::vector<IconShape> icons={']
for token,icon in source.items():
    assert 1<=len(icon['paths'])<=24 and all(2<=len(path)<=32 and all(len(point)==2 and all(1<=v<=23 for v in point) for point in path) for path in icon['paths'])
    paths='{'+','.join('{'+','.join('{'+','.join((str(float(v))+'f') for v in point)+'}' for point in path)+'}' for path in icon['paths'])+'}'
    out.append('  {'+json.dumps(token)+','+json.dumps(icon['reading'])+','+paths+'},')
out+=[' };',' for(const auto& icon:icons)if(token==icon.token)return &icon;',' return nullptr;','}','inline bool is_icon(const std::string& token){return find_icon(token)!=nullptr;}','}']
plug=json.loads((ROOT/'src/modular/plug-icon.json').read_text())
paths='{'+','.join('{'+','.join('{'+','.join((str(float(v))+'f') for v in point)+'}' for point in path)+'}' for path in plug)+'}'
out[-1:-1]=[
 'inline const IconShape& plug_icon(){static const IconShape plug={"plug","battery.time",'+paths+'};return plug;}',
 'inline IconPoint orient_icon_point(IconPoint p,int rotation,bool flip_x,bool flip_y){',
 ' float x=(p.x-12)*(flip_x?-1:1),y=(p.y-12)*(flip_y?-1:1);',
 ' switch(rotation){case 90:return {12-y,12+x};case 180:return {12-x,12-y};case 270:return {12+y,12-x};default:return {12+x,12+y};}',
 '}']
content='\n'.join(out)+'\n'
path=ROOT/'experiments/native/claw_metric_icons.h'
if '--check' in sys.argv:
    if path.read_text()!=content:raise SystemExit('Metric icon geometry is stale')
else:path.write_text(content)
