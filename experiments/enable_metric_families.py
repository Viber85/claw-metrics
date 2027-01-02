#!/usr/bin/env python3
"""Load only layout-selected font families into the native atlas."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
def change(file,old,new):
    p=root/file;s=p.read_text()
    if s.count(old)!=1: raise RuntimeError(f"{file}: expected one marker: {old!r}")
    p.write_text(s.replace(old,new,1))
marker="   OVERLAY_PARAM_CUSTOM(claw_color_map)               "+chr(92)
change("overlay_params.h", marker, marker+chr(10)+"   OVERLAY_PARAM_CUSTOM(claw_metric_font_files)       "+chr(92))
change("overlay_params.h", "   std::string claw_weight_map, claw_color_map;", "   std::string claw_weight_map, claw_color_map, claw_metric_font_files;")
change("overlay_params.cpp", "#define parse_claw_color_map(s) parse_str(s)", "#define parse_claw_color_map(s) parse_str(s)\n#define parse_claw_metric_font_files(s) parse_str(s)")
change("overlay_params.cpp", "                                 params->font_file_text,", "                                 params->font_file_text,\n                                 params->claw_metric_font_files,")
change("font.cpp", "#include <cstdint>", "#include <cstdint>\n#include <array>\n#include <sstream>\n#include <map>")
change("font.cpp", "ImFont* claw_metric_semibold = nullptr;", "ImFont* claw_metric_semibold = nullptr;\nstd::array<std::array<ImFont*,5>,29> claw_metric_families{};")
change("font.cpp", "   claw_metric_semibold = nullptr;", "   claw_metric_semibold = nullptr;\n   claw_metric_families={};")
change("font.cpp", "   font_atlas->Build();\n}", r"""   // The plugin emits only verified bundled paths for families in use.
   // De-duplicate repeated paths and bound atlas growth to 108 text faces.
   std::istringstream metric_files(params.claw_metric_font_files);
   std::string key,path;
   std::map<std::string,ImFont*> loaded;
   for(int i=0;i<108&&std::getline(metric_files,key,'|')&&std::getline(metric_files,path,'|');++i){
      if(key.empty()||key.size()>3||key.find_first_not_of("0123456789")!=std::string::npos)continue;
      int id=std::stoi(key),family=id/5,weight=id%5;
      if(family<1||family>28||weight<1||weight>4||path.empty()||!file_exists(path))continue;
      auto known=loaded.find(path);
      ImFont* face=known!=loaded.end()?known->second:font_atlas->AddFontFromFileTTF(path.c_str(),font_size,nullptr,default_range);
      if(face){loaded[path]=face;claw_metric_families[family][weight]=face;}
   }
   font_atlas->Build();
}""")
