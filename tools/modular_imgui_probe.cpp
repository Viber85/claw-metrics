// Actual ImGui draw-list fixture, not Vulkan injection or real sensor data.
#include "claw_modular_imgui.h"
#include "claw_modular_transport.h"
#include "modular_fixture.h"
#include <cassert>
#include <fstream>
#include <iostream>
using namespace claw_modular;
int main(int argc,char**argv){
 if(argc!=7&&argc!=8)return 2;
 const int width=std::stoi(argv[2]),height=std::stoi(argv[3]);
 ImGui::CreateContext();auto& io=ImGui::GetIO();io.IniFilename=nullptr;io.BackendFlags|=ImGuiBackendFlags_RendererHasVtxOffset;io.DisplaySize=ImVec2(width,height);io.DeltaTime=1.f/60;
 ImFont* font=io.Fonts->AddFontFromFileTTF(argv[1],24);assert(font);
 ImFont* large=io.Fonts->AddFontFromFileTTF(argv[1],48);assert(large);
 std::vector<ImFont*> fps_faces={font,large};
 const std::string regular_path=argv[1];const auto suffix=regular_path.rfind("Regular.ttf");
 if(suffix!=std::string::npos)for(const auto weight:{"Light.ttf","SemiBold.ttf","Bold.ttf"}){
  auto* face=io.Fonts->AddFontFromFileTTF((regular_path.substr(0,suffix)+weight).c_str(),24);assert(face);fps_faces.push_back(face);
 }
 io.FontDefault=font;io.Fonts->Build();unsigned char* atlas;int aw,ah;io.Fonts->GetTexDataAsAlpha8(&atlas,&aw,&ah);
 std::ofstream pgm(std::string(argv[4])+"-atlas.pgm",std::ios::binary);pgm<<"P5\n"<<aw<<" "<<ah<<"\n255\n";pgm.write((char*)atlas,aw*ah);pgm.close();
 std::ifstream layout_file(argv[5]);
 std::string bytes((std::istreambuf_iterator<char>(layout_file)),{});
 auto document=decode(bytes);auto nodes=document.nodes;std::map<std::string,Text> values;
 for(const auto& n:nodes)if(!n.group&&n.token!="graph"&&!is_icon(n.token)&&!is_indicator(n.token))values[n.token]={reading(n.token),n.token=="fps.value"?large:font,color(n.token)};
 for(const auto& n:nodes)if(!n.group&&is_indicator(n.token)){
    const auto source=indicator_source(n.token);
    values[source]={reading(source),font,color(source)};
 }
 std::vector<Style> styles(nodes.size());styles[0].fill=IM_COL32(16,24,38,240);styles[0].outline=IM_COL32(107,126,153,150);styles[0].rounding=argc==8&&std::string(argv[7])=="pill"?1000:10;
 for(size_t i=0;i<nodes.size();++i){
  const auto& appearance=document.appearance[i];
  auto packed=[](const std::string& hex,float opacity)->ImU32{
   if(hex.empty())return 0;
   const unsigned rgb=std::stoul(hex,nullptr,16);
   return IM_COL32((rgb>>16)&255,(rgb>>8)&255,rgb&255,static_cast<unsigned>(std::round(opacity*255/100)));
  };
  if(!appearance.background.empty())styles[i].fill=packed(appearance.background,appearance.opacity);
  styles[i].text=packed(appearance.color,100);
  styles[i].separator_opacity=appearance.separator_opacity;
  styles[i].background_skew=appearance.background_skew;
  if(i)styles[i].rounding=appearance.corner_radius>=0?appearance.corner_radius:(appearance.outline?6:0);
  if(appearance.outline){styles[i].outline=packed(appearance.outline_color,appearance.outline_opacity);styles[i].outline_width=appearance.outline_width;styles[i].rounding=i?6:styles[i].rounding;}
 }
 values["fps.value"].slot="";
 values["battery.time"].slot="88:88";
 const bool charging=argc==8&&std::string(argv[7])=="charging";
 if(charging){values["battery.time"].value="";values["battery.time"].plugged=true;}
 const bool superscript=argc==8&&(std::string(argv[7])=="1"||charging);
 auto frame=prepare(nodes,styles,values,{8,9,8,10,12,11,8,9,7,8,9,8},0,{float(width),float(height)},document.anchor,document.x,document.y,24,superscript);
 if(nodes[1].self_align==SelfAlign::End){auto default_nodes=nodes;default_nodes[1].self_align=SelfAlign::Auto;
  auto baseline=prepare(default_nodes,styles,values,frame.graph,0,{float(width),float(height)},document.anchor,document.x,document.y,24,superscript);
  assert(frame.geometry.boxes[1].y>baseline.geometry.boxes[1].y+1);}
 // Production resolution transform reuses authored measurements. It may
 // exceed authored limits at larger output resolutions without mutating
 // the saved nodes or changing relative proportions.
 for(const Size actual: {Size{1280,800},Size{1920,1200},Size{1920,1080}}){
  const float factor=resolution_scale(actual,{1280,800});
  const auto original=prepare(nodes,styles,values,frame.graph,0,{actual.w/factor,actual.h/factor},document.anchor,document.x,document.y,24,superscript);
  auto scaled=original;scale_frame(scaled,factor,actual);
  assert(scaled.screen.w==actual.w&&scaled.screen.h==actual.h);
  for(size_t i=0;i<scaled.nodes.size();++i){
   const auto& a=original.geometry.boxes[i];const auto& b=scaled.geometry.boxes[i];
   assert(std::abs(a.x*factor-b.x)<.001f&&std::abs(a.y*factor-b.y)<.001f&&std::abs(a.w*factor-b.w)<.001f&&std::abs(a.h*factor-b.h)<.001f);
   assert(std::abs(scaled.nodes[i].width-nodes[i].width*factor)<.001f);
   assert(std::abs(scaled.styles[i].outline_width-styles[i].outline_width*factor)<.001f);
  }
  assert(scaled.font_size==24*factor);
  assert(resolution_scale(actual,{1280,800},false)==1);
 }
 frame.graph_style=std::stoi(argv[6]);
 assert(!frame.geometry.outside);
 if(document.anchor==Anchor::CenterLeft||document.anchor==Anchor::CenterRight){
  const auto& b=frame.geometry.boxes[0];
  assert(std::abs(b.y+b.h/2-height/2.f-document.y)<.001f);
  assert(std::abs(b.x-(document.anchor==Anchor::CenterLeft?document.x:width-b.w-document.x))<.001f);
  const auto larger=prepare(nodes,styles,frame.readings,frame.graph,0,{float(width),float(height)},document.anchor,document.x,document.y,28,superscript);
  const auto& changed=larger.geometry.boxes[0];
  assert(std::abs(changed.y+changed.h/2-height/2.f-document.y)<.001f);
 }

 auto lower_readings=frame.readings;lower_readings["fps.value"].value="99";
 // Compare changing readings with the same unit mode to isolate width stability.
 auto lower=prepare(nodes,styles,lower_readings,frame.graph,0,{float(width),float(height)},document.anchor,document.x,document.y,24,superscript);
 assert(std::abs(lower.geometry.boxes[0].w-frame.geometry.boxes[0].w)<.001f);
 // The unit must be measured at its actual reduced size and raised position.
 assert(unit_parts("cpu.temp","54°C").first=="54");
 assert(unit_parts("cpu.clock","3500 MHz").second=="MHz");
 assert(unit_parts("ram.value","12.6 GiB").second=="GiB");
 assert(unit_parts("fps.ms","11.9 ms").second=="ms");
 assert(unit_parts("cpu.temp","--").second.empty());
 Text temperature;temperature.value="54°C";temperature.font=font;
 auto normal=reading_size(temperature,"cpu.temp",24,false,temperature.value);
 auto raised=reading_size(temperature,"cpu.temp",24,true,temperature.value);
 assert(raised.w<normal.w&&raised.h>normal.h);
 // Every unit uses a gap in full-size pixels, including power strings with
 // a space after the number and memory/frequency strings before the suffix.
 for(bool raised_units:{false,true})for(float size:{18.f,32.f}){
  for(const auto& reading:std::vector<std::pair<std::string,std::string>>{
      {"cpu.power","8.6 W"},{"gpu.power","12.4 W"},{"battery.power","DRAW 27 W"},
      {"tdp.value","TDP 28 W"},{"ram.value","12.6 GiB"},{"vram.value","7.4 GiB"},
      {"cpu.clock","3500 MHz"},{"fps.ms","11.9 ms"},{"cpu.temp","54°C"}}){
   const auto parts=unit_parts(reading.first,reading.second);
   assert(!parts.second.empty()&&parts.first.back()!=' '&&parts.second.front()!=' ');
   Text t;t.value=reading.second;t.font=font;
   const auto extent=reading_size(t,reading.first,size,raised_units,t.value);
   const float main_width=font->CalcTextSizeA(size,1e10f,0,parts.first.c_str()).x;
   const float unit_width=font->CalcTextSizeA(size*(raised_units?.7f:1.f),1e10f,0,parts.second.c_str()).x;
   assert(std::abs(extent.w-main_width-unit_width-size*.14f)<.001f);
  }
 }
 // Separate CPU/GPU containers in either direction without changing their
 // internal spacing; these are the same parent gaps edited by the builder.
 for(Axis axis:{Axis::Row,Axis::Column}){
  Node root;root.id="spacing-root";root.axis=axis;root.padding=70;root.children={1,4};
  Node cpu;cpu.id="cpu-group";cpu.children={2,3};cpu.gap=6;cpu.padding=60;
  Node gpu;gpu.id="gpu-group";gpu.children={5,6};gpu.gap=9;gpu.padding=50;
  Node a;a.id="cpu-reading-1";a.group=false;a.token="cpu.power";
  Node b=a;b.id="cpu-reading-2";
  Node c=a;c.id="gpu-reading-1";c.token="gpu.power";
  Node d=c;d.id="gpu-reading-2";
  std::vector<Node> groups={root,cpu,a,b,gpu,c,d};
  auto spacing_readings=frame.readings;spacing_readings["cpu.power"]={"8.6 W",font};spacing_readings["gpu.power"]={"12.4 W",font};
  auto sample=[&](float gap){groups[0].gap=gap;return prepare(groups,std::vector<Style>(7),spacing_readings,{},0,{float(width),float(height)},Anchor::TopLeft,10,10,24,superscript);};
  const auto tight=sample(0);
  for(float gap:{0.f,1.f,240.f}){const auto wide=sample(gap);
  const auto& first=wide.geometry.boxes[1];const auto& second=wide.geometry.boxes[4];
  assert(std::abs((axis==Axis::Row?second.x-first.x-first.w:second.y-first.y-first.h)-gap)<.001f);
  assert(std::abs(first.w-tight.geometry.boxes[1].w)<.001f&&std::abs(first.h-tight.geometry.boxes[1].h)<.001f);
  assert(wide.nodes[1].gap==6&&wide.nodes[4].gap==9);
  assert(std::abs(wide.geometry.boxes[2].x-first.x)<.001f);
  assert(std::abs(wide.geometry.boxes[2].y-first.y)<.001f);
  }
 }
 auto elevated=prepare(nodes,styles,frame.readings,frame.graph,0,{float(width),float(height)},document.anchor,document.x,document.y,24,true);
 assert(elevated.unit_superscript);
 for(size_t i=0;i<nodes.size();++i){const auto& b=frame.geometry.boxes[i];assert(b.visible&&b.w>0&&b.h>0);}
 if(nodes[0].axis==Axis::Column&&nodes.size()>2&&nodes[1].axis==Axis::Row&&nodes.back().token=="graph"){
  const auto& row=frame.geometry.boxes[1];const auto& graph=frame.geometry.boxes.back();
  assert(graph.y>=row.y+row.h-0.1f);
  assert(std::abs(graph.x-row.x)<1.0f);
 }
 // Readings are owned by the prepared frame; mutation of the caller's map
 // cannot change what is measured/drawn mid-frame.
 values.clear();
 bool rejected=false;
 try {prepare(nodes,styles,values,{},0,{float(width),float(height)},Anchor::TopCenter,0,20,24);}
 catch(const std::invalid_argument&){rejected=true;}
 assert(rejected); // No partial frame is returned if a source/font is missing.
 auto invalid_styles=styles;invalid_styles[0].rounding=-1;rejected=false;
 try {prepare(nodes,invalid_styles,frame.readings,{},0,{float(width),float(height)},Anchor::TopCenter,0,20,24);}
 catch(const std::invalid_argument&){rejected=true;}
 assert(rejected);
 ImGui::NewFrame();
 // Test the production paint path: only group background and border vertices change.
 {
  Node root;root.id="skew-root";root.children={1};
  Node group;group.id="skew-group";group.children={2};group.overlay_padding_x=12;group.overlay_padding_y=8;
  Node reading;reading.id="skew-fps";reading.group=false;reading.token="fps.value";
  std::vector<Style> panel(3);panel[1].fill=IM_COL32(16,24,38,190);panel[1].outline=IM_COL32(40,160,220,220);panel[1].rounding=8;panel[1].outline_width=3;panel[2].text=IM_COL32(255,255,255,255);
  auto render=[&](float angle){
    panel[1].background_skew=angle;auto result=prepare({root,group,reading},panel,{{"fps.value",{"84",font}}},{},0,{float(width),float(height)},Anchor::TopLeft,40,40,24,false);
    ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(result,&ink);
    std::vector<ImDrawVert> vertices(ink.VtxBuffer.begin(),ink.VtxBuffer.end());
    return std::make_pair(result.geometry.boxes,vertices);
  };
  const auto baseline=render(0);
  for(float angle:{-20.f,12.f,20.f}){
    const auto sample=render(angle);const auto& a=baseline.first[1];const auto& b=sample.first[1];
    assert(a.x==b.x&&a.y==b.y&&a.w==b.w&&a.h==b.h);
    assert(baseline.second.size()==sample.second.size());
    const float center=a.y+a.h*.5f;int decorations=0,letters=0,changed=0;
    for(size_t j=0;j<baseline.second.size();++j){
      const auto& original=baseline.second[j];const auto& actual=sample.second[j];
      assert(original.col==actual.col&&original.pos.y==actual.pos.y&&original.uv.x==actual.uv.x&&original.uv.y==actual.uv.y);
      if((original.col&0xffffff)==0xffffff){assert(original.pos.x==actual.pos.x);++letters;}
      else {const float expected=original.pos.x+std::tan(angle*3.14159265358979323846f/180.f)*(original.pos.y-center);assert(std::abs(actual.pos.x-expected)<.001f);++decorations;if(std::abs(original.pos.x-actual.pos.x)>.01f)++changed;}
    }
    assert(decorations&&letters&&changed);
  }
 }
 // Test independent gauge rendering using actual draw-list vertices.
 for(const auto shape:{IndicatorShape::Horizontal,IndicatorShape::Vertical,IndicatorShape::Ring,IndicatorShape::Semicircle,IndicatorShape::Segmented,IndicatorShape::RadialSegments}){
    Node root;root.id="indicator-probe-root";root.children={1};
    Node gauge;gauge.id="indicator-probe";gauge.group=false;gauge.token="indicator.gpu.load";gauge.width=96;gauge.height=48;gauge.indicator.shape=shape;
    gauge.indicator.segment_count=12;gauge.indicator.segment_gap=3;gauge.indicator.thickness=8;gauge.indicator.track_color="303237";gauge.indicator.track_opacity=100;
    gauge.indicator.thresholds={{70,"00FF00"},{90,"FF0000"}};
    std::vector<Style> indicator_styles(2);indicator_styles[1].text=IM_COL32(0,255,255,255);
    auto render_indicator=[&](const std::string& value){
        auto sample=prepare({root,gauge},indicator_styles,{{"gpu.load",{value,font}}},{},0,{float(width),float(height)},Anchor::TopLeft,10,10,24,false);
        assert(sample.geometry.boxes[1].w==96&&sample.geometry.boxes[1].h==48);
        ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(sample,&ink);
        int green=0,red=0,cyan=0,track=0;
        for(const auto& vertex:ink.VtxBuffer){
            const auto rgb=vertex.col&0xffffff;
            if(rgb==(IM_COL32(0,255,0,255)&0xffffff))++green;
            if(rgb==(IM_COL32(255,0,0,255)&0xffffff))++red;
            if(rgb==(IM_COL32(0,255,255,255)&0xffffff))++cyan;
            if(rgb==(IM_COL32(48,50,55,255)&0xffffff))++track;
        }
        assert(track>0);
        return std::array<int,3>{green,red,cyan};
    };
    auto unavailable=render_indicator("--"),zero=render_indicator("0%"),green=render_indicator("72%"),red=render_indicator("95%");
    assert(unavailable[0]==0&&unavailable[1]==0&&unavailable[2]>0); // dashes
    assert(zero[0]==0&&zero[1]==0&&zero[2]==0);
    assert(green[0]>0&&green[1]==0&&green[2]==0);
    assert(red[0]==0&&red[1]>0&&red[2]==0);
    if(is_segmented(shape)){
        const auto quarter=render_indicator("25%"),half=render_indicator("50%"),full=render_indicator("100%");
        assert(quarter[2]>0&&half[2]>quarter[2]&&full[1]>red[1]);
    }

    gauge.indicator.gradient_colors={"FF0000","00FF00","0000FF"};
    gauge.indicator.thresholds.clear();
    auto gradient_counts=[&](const std::string& value){
        auto sample=prepare({root,gauge},indicator_styles,{{"gpu.load",{value,font}}},{},0,{float(width),float(height)},Anchor::TopLeft,10,10,24,false);
        ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(sample,&ink);
        std::array<int,3> counts{};
        for(const auto& v:ink.VtxBuffer){
            if(!(v.col>>24))continue;
            int rgb[]={int(v.col&255),int((v.col>>8)&255),int((v.col>>16)&255)};
            for(int c=0;c<3;++c)if(rgb[c]>115&&rgb[c]>rgb[(c+1)%3]+20&&rgb[c]>rgb[(c+2)%3]+20)++counts[c];
            assert(std::isfinite(v.pos.x)&&std::isfinite(v.pos.y));
        }
        return counts;
    };
    const auto full=gradient_counts("100%"),half=gradient_counts("40%"),missing=gradient_counts("--");
    assert(full[0]>0&&full[1]>0&&full[2]>0);
    assert(half[0]>0&&half[1]>0&&half[2]==0);
    assert(missing[0]==0&&missing[1]==0&&missing[2]==0);
    gauge.indicator.gradient_reverse=true;
    const auto reverse=gradient_counts("40%");
    assert(reverse[2]>0&&reverse[1]>0&&reverse[0]==0);
    gauge.indicator.thresholds={{30,"00FF00"}};
    const auto override=gradient_counts("40%");
    assert(override[0]==0&&override[1]>0&&override[2]==0);
    gauge.width=1;gauge.height=1;gauge.indicator.thresholds.clear();gradient_counts("75%");
 }
 double measured=0;
 assert(indicator_value("cpu.temp","122°F",measured)&&std::abs(measured-50)<.001);
 assert(indicator_value("battery.power","Total Draw 12.5 W",measured)&&std::abs(measured-12.5)<.001);
 assert(indicator_value("ram.value","12.6 GiB",measured)&&std::abs(measured-12.6)<.001);
 assert(!indicator_value("cpu.temp","0°C",measured)&&!indicator_value("gpu.load","--",measured)&&!indicator_value("gpu.load","101%",measured));
 // Three instances of one token: local Light/Bold overrides and inherited
 // Semibold must control both measurement and the actual glyph UVs drawn.
 if(fps_faces.size()==5){
  FontFaces faces={nullptr,fps_faces[2],font,fps_faces[3],fps_faces[4]};
  Node root;root.id="weighted";root.font_weight=3;root.children={1,2,3};
  Node a;a.id="light";a.group=false;a.token="cpu.load";a.font_weight=1;
  Node b=a;b.id="bold";b.font_weight=4;Node c=a;c.id="inherited";c.font_weight=0;
  Text text;text.font=font;text.value="88";
  auto sample=prepare({root,a,b,c},std::vector<Style>(4),{{"cpu.load",text}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24,false,faces);
  ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(sample,&ink);
  assert(ink.VtxBuffer.Size==24);
  const int weights[]={1,4,3};
  for(int i=0;i<3;++i){const auto* face=faces[weights[i]];const auto* glyph=face->FindGlyph('8');
   assert(sample.node_readings[i+1].font==face);
   assert(std::abs(sample.geometry.boxes[i+1].w-face->CalcTextSizeA(24,1e10f,0,"88").x)<.001f);
   assert(ink.VtxBuffer[i*8].uv.x==glyph->U0&&ink.VtxBuffer[i*8].uv.y==glyph->V0);
  }
 }
 // Real glyph vertices: every text metric uses the same main-text origin.
 // This checks the bug with top, center and bottom alignment, units on/off.
 for(bool raised:{false,true})for(auto align:{Align::Start,Align::Center,Align::End}){
  const std::vector<std::pair<std::string,std::string>> all={
   {"fps.label","88"},{"cpu.label","88"},{"gpu.label","88"},{"ram.label","88"},{"vram.label","88"},{"battery.label","88"},
   {"fps.average","88"},{"fps.low1","88"},{"fps.ms","88 ms"},
   {"cpu.load","88%"},{"cpu.temp","88°C"},{"cpu.clock","88 MHz"},{"cpu.power","88 W"},
   {"gpu.load","88%"},{"gpu.temp","88°C"},{"gpu.clock","88 MHz"},{"gpu.power","88 W"},{"gpu.junction","88°C"},{"gpu.fan","88 RPM"},{"gpu.voltage","88 mV"},
   {"ram.value","88 GiB"},{"ram.game","88 GiB"},{"ram.swap","88 GiB"},{"vram.value","88 GiB"},{"vram.temp","88°C"},{"vram.clock","88 MHz"},
   {"battery.value","88%"},{"battery.time","88:88"},{"battery.power","88 W"},{"tdp.value","88 W"},{"time.value","88:88"}};
  float first_y=0;
  for(size_t i=0;i<all.size();++i){
   Node root;root.id="all-metrics";root.children={1};root.align=align;
   Node node;node.id="text";node.group=false;node.token=all[i].first;
   Text value;value.font=font;value.value=all[i].second;
   auto sample=prepare({root,node},std::vector<Style>(2),{{node.token,value}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24,raised);
   ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(sample,&ink);
   assert(ink.VtxBuffer.Size>=4);const float y=ink.VtxBuffer[0].pos.y;
   if(i==0)first_y=y;assert(std::abs(y-first_y)<.01f);
  }
 }
 // No implicit oversized reading slot: reserve only current-length digits.
 for(const auto& sample:std::vector<std::pair<std::string,std::pair<std::string,std::string>>>{
     {"cpu.temp",{"54°C","888°C"}},{"gpu.temp",{"52°C","888°C"}},
     {"ram.value",{"12.6 GiB","888.8 GiB"}},{"cpu.load",{"36%","100%"}}}){
  Node root;root.id="tight-root";root.children={1};
  Node metric;metric.id="tight-reading";metric.group=false;metric.token=sample.first;
  Text value;value.font=font;value.value=sample.second.first;value.slot=sample.second.second;
  auto measured=prepare({root,metric},std::vector<Style>(2),{{metric.token,value}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24);
  auto eights=value.value;
  for(char& digit:eights)if(digit>='0'&&digit<='9')digit='8';
  auto zeroes=eights;for(char& digit:zeroes)if(digit=='8')digit='0';
  const float expected=std::max({reading_size(value,metric.token,24,false,value.value).w,
    reading_size(value,metric.token,24,false,eights).w,
    reading_size(value,metric.token,24,false,zeroes).w});
  assert(std::abs(measured.geometry.boxes[1].w-expected)<.02f);
  assert(measured.geometry.boxes[1].w+1<reading_size(value,metric.token,24,false,value.slot).w);
 }
 // Charge transitions keep the reserved time width and draw a vector plug.
 for(bool raised:{false,true}){
  Node root;root.id="charging";root.children={1};Node timer;timer.id="time";timer.group=false;timer.token="battery.time";
  Text value;value.font=font;value.value="02:15";value.slot="88:88";
  auto discharge=prepare({root,timer},std::vector<Style>(2),{{timer.token,value}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24,raised);
  value.value="";value.plugged=true;
  auto charge=prepare({root,timer},std::vector<Style>(2),{{timer.token,value}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24,raised);
  assert(std::abs(charge.geometry.boxes[0].w-discharge.geometry.boxes[0].w)<.001f);
  assert(std::abs(charge.geometry.boxes[0].h-discharge.geometry.boxes[0].h)<.001f);
  ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(charge,&ink);assert(ink.VtxBuffer.Size>20);
 }
 // In a rectangular 48x24 icon box a 90 degree turn exchanges
 // path width and height, but centering and stroke remain unscaled.
 {
  auto bounds=[&](int angle,bool flip_x,bool flip_y){
    ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();
    paint_metric_icon(&ink,plug_icon(),ImVec2(20,30),{48,24},IM_COL32_WHITE,1,angle,flip_x,flip_y);
    float l=10000,t=10000,r=-10000,b=-10000;
    for(const auto& v:ink.VtxBuffer){l=std::min(l,v.pos.x);t=std::min(t,v.pos.y);r=std::max(r,v.pos.x);b=std::max(b,v.pos.y);}
    assert(l>=31&&r<=57&&t>=29&&b<=55);
    return Size{r-l,b-t};
  };
  auto normal=bounds(0,false,false),turned=bounds(90,true,false);
  assert(normal.h>normal.w+3&&turned.w>turned.h+3);
  assert(std::abs(normal.h-turned.w)<.01f&&std::abs(normal.w-turned.h)<.01f);
 }
 // Rounded backgrounds must become real capsules on both axes.
 for(bool vertical:{false,true}){
  Node root;root.id="pill";root.overlay_padding_x=vertical?30:120;root.overlay_padding_y=vertical?120:30;
  Style style;style.fill=IM_COL32(40,80,120,255);style.rounding=1000;
  auto pill=prepare({root},{style},{},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24);
  ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(pill,&ink);assert(ink.VtxBuffer.Size>20);
  const auto& box=pill.geometry.boxes[0];const float r=std::min(box.w,box.h)/2;
  for(const auto& v:ink.VtxBuffer){
   const float cx=std::max(box.x+r,std::min(box.x+box.w-r,v.pos.x));const float cy=std::max(box.y+r,std::min(box.y+box.h-r,v.pos.y));
   assert(std::hypot(v.pos.x-cx,v.pos.y-cy)<=r+1.5f);
  }
 }
 // Per-element insets move actual text ink; outlines retain independent alpha.
 {
  Node root;root.id="element-insets";root.children={1};Node metric;metric.id="reading";metric.group=false;metric.token="cpu.load";
  Text text;text.font=font;text.value="88%";
  auto sample=[&](float px,float py){metric.overlay_padding_x=px;metric.overlay_padding_y=py;return prepare({root,metric},std::vector<Style>(2),{{metric.token,text}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24);};
  auto plain=sample(0,0),padded=sample(11,5);
  assert(std::abs(padded.geometry.boxes[1].w-plain.geometry.boxes[1].w-22)<.001f);assert(std::abs(padded.geometry.boxes[1].h-plain.geometry.boxes[1].h-10)<.001f);
  auto origin=[&](const Frame& f){ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(f,&ink);assert(ink.VtxBuffer.Size>=4);return ink.VtxBuffer[0].pos;};
  const auto a=origin(plain),b=origin(padded);assert(std::abs(b.x-a.x-11)<.01f&&std::abs(b.y-a.y-5)<.01f);
 }
 for(float stroke:{0.f,1.f,4.f,12.f})for(unsigned alpha:{0u,89u,255u}){
  Node root;root.id="outline-root";root.children={1};Node group;group.id="outlined";group.overlay_padding_x=50;group.overlay_padding_y=30;
  std::vector<Style> styles(2);styles[1].outline=IM_COL32(255,170,34,alpha);styles[1].outline_width=stroke;styles[1].rounding=6;
  auto frame=prepare({root,group},styles,{},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24);
  ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(frame,&ink);
  if(stroke==0||alpha==0){assert(ink.VtxBuffer.Size==0);continue;}
  assert(ink.VtxBuffer.Size>0);unsigned max_alpha=0;
  for(const auto& v:ink.VtxBuffer){assert((v.col&~IM_COL32_A_MASK)==(styles[1].outline&~IM_COL32_A_MASK));max_alpha=std::max(max_alpha,unsigned(v.col>>IM_COL32_A_SHIFT));}
  assert(max_alpha==alpha);
 }
 // Tight FPS: no third-digit reservation or full-em/superscript line padding.
 for(ImFont* face:fps_faces)for(float scale:{1.f,2.01f})for(bool raised:{false,true})for(const std::string number:{"11","84","99","100","378"}){
  Node root;root.id="fps-tight";root.children={1};Node value;value.id="fps-value";value.group=false;value.token="fps.value";value.scale=scale;
  Text reading;reading.font=face;reading.value=number;reading.slot="888"; // Obsolete reservation must not affect FPS.
  auto tight=prepare({root,value},std::vector<Style>(2),{{value.token,reading}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24,raised);
  const auto box=tight.geometry.boxes[1];const auto bounds=fps_ink(face,24*scale);
  assert(std::abs(box.w-(float(number.size()-1)*bounds.advance+bounds.right-bounds.left))<.01f);
  assert(std::abs(box.h-(bounds.bottom-bounds.top))<.01f);assert(box.h<24*scale);
  auto plain=reading;plain.value=number.size()==2?"88":"888";
  const auto stable=prepare({root,value},std::vector<Style>(2),{{value.token,plain}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24,raised);
  assert(std::abs(stable.geometry.boxes[1].w-box.w)<.01f);
  ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(tight,&ink);assert(ink.VtxBuffer.Size>=8);
  float top=1e9,bottom=-1e9;
  for(const auto& v:ink.VtxBuffer){top=std::min(top,v.pos.y);bottom=std::max(bottom,v.pos.y);assert(v.pos.x>=box.x-1.1f&&v.pos.x<=box.x+box.w+1.1f);}
  assert(top>=box.y-1.1f&&bottom<=box.y+box.h+1.1f);
  value.overlay_padding_x=7;value.overlay_padding_y=5;
  const auto padded=prepare({root,value},std::vector<Style>(2),{{value.token,reading}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24,raised);
  assert(std::abs(padded.geometry.boxes[1].w-box.w-14)<.01f);assert(std::abs(padded.geometry.boxes[1].h-box.h-10)<.01f);
 }
 // Old converted Free Layout coordinates have two-digit readings. The
 // reserved third digit and 100% loads must not push into sibling labels or
 // cause the outer sibling group to overlap; actual ink retains its height.
 {
  Node hud;hud.id="old-overlay";hud.children={1,4};hud.gap=4;
  Node fps_group;fps_group.id="old-fps-group";fps_group.children={2,3};fps_group.gap=4;
  Node fps;fps.id="old-fps";fps.token="fps.value";fps.group=false;fps.scale=2;
  Node label=fps;label.id="old-fps-label";label.token="fps.label";label.scale=1;
  Node gpu;gpu.id="old-gpu-group";gpu.children={5,6};gpu.gap=4;
  Node load=label;load.id="old-load";load.token="gpu.load";
  Node cpu=label;cpu.id="old-next";cpu.token="cpu.label";
  std::vector<Node> old={hud,fps_group,fps,label,gpu,load,cpu};
  std::vector<Style> local_styles(old.size());
  std::map<std::string,Text> sample_values={{"fps.value",{"84",font}},{"fps.label",{"FPS",font}},{"gpu.load",{"72%",font}},{"cpu.label",{"CPU",font}}};
  sample_values["gpu.load"].slot="100%";
  auto legacy=prepare(old,local_styles,sample_values,{},0,{1280,800},Anchor::TopLeft,10,10,24);
  for(size_t i:{0u,1u,4u}){
      old[i].free=true;
      for(auto child:old[i].children){old[child].free_x=std::round(legacy.geometry.boxes[child].x-legacy.geometry.boxes[i].x);old[child].free_y=std::round(legacy.geometry.boxes[child].y-legacy.geometry.boxes[i].y);}
  }
  const auto baseline=prepare(old,local_styles,sample_values,{},0,{1280,800},Anchor::TopLeft,10,10,24);
  for(const std::string fps_value:{"117","999","7","84"}){
      auto dynamic=sample_values;dynamic["fps.value"].value=fps_value;dynamic["gpu.load"].value="100%";
      auto reserved=prepare(old,local_styles,dynamic,{},0,{1280,800},Anchor::TopLeft,10,10,24);
      for(size_t i=0;i<old.size();++i){const auto& a=baseline.geometry.boxes[i];const auto& b=reserved.geometry.boxes[i];assert(std::abs(a.x-b.x)<.001f&&std::abs(a.y-b.y)<.001f&&std::abs(a.w-b.w)<.001f&&std::abs(a.h-b.h)<.001f);}
      for(auto pair:{std::pair<size_t,size_t>{1,4},{2,3},{5,6}}){const auto& a=reserved.geometry.boxes[pair.first];const auto& b=reserved.geometry.boxes[pair.second];assert(a.x+a.w<=b.x+.001f);}
      assert(std::abs(reserved.geometry.boxes[2].h-fps_extent(dynamic["fps.value"],48,fps_value).h)<.001f);
      ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();paint(reserved,&ink);assert(ink.VtxBuffer.Size>0);
  }
  old[3].free_x=2;const auto intentional=prepare(old,local_styles,sample_values,{},0,{1280,800},Anchor::TopLeft,10,10,24);
  assert(std::abs(intentional.geometry.boxes[3].x-intentional.geometry.boxes[1].x-2)<.001f);
  std::cout<<"PASS reserved free FPS 84/117/999/7, GPU 100%, adaptive old sibling positions and intentional overlap\n";
 }
 // Verify actual graph primitives: every style honors its node override,
 // and clearing it returns to the shared plugin color.
 for(int kind=0;kind<6;++kind)for(ImU32 override_color:{ImU32(0),IM_COL32(255,0,255,255),IM_COL32(255,255,0,255)}){
  Node root;root.id="graph-color-root";root.children={1,2};
  Node graph;graph.id="custom-graph";graph.token="graph";graph.group=false;graph.width=200;graph.height=50;
  Node other=graph;other.id="global-graph";
  std::vector<Style> appearance(3);appearance[1].text=override_color;
  auto sample=prepare({root,graph,other},appearance,{}, {8,14,9,5,11},0,{float(width),float(height)},Anchor::TopLeft,20,30,24);
  sample.graph_style=kind;sample.graph_color=IM_COL32(0,255,255,255);
  ImDrawList list(ImGui::GetDrawListSharedData());list._ResetForNewFrame();list.PushClipRectFullScreen();paint(sample,&list);
  assert(list.VtxBuffer.Size>0);bool custom=false,global=false;
  const auto split=(sample.geometry.boxes[1].x+sample.geometry.boxes[1].w+sample.geometry.boxes[2].x)/2;
  for(const auto& vertex:list.VtxBuffer){
   const auto expected=vertex.pos.x<split?(override_color?override_color:sample.graph_color):sample.graph_color;
   assert((vertex.col&~IM_COL32_A_MASK)==(expected&~IM_COL32_A_MASK));
   custom|=vertex.pos.x<split;global|=vertex.pos.x>=split;
  }
  assert(custom&&global);
 }
 // Independent TDP nodes are measured and painted as separate native readings.
 {
  Node tdpRoot;tdpRoot.id="split-tdp";tdpRoot.children={1,2};tdpRoot.axis=Axis::Row;
  Node label;label.id="split-tdp-label";label.group=false;label.token="tdp.label";
  Node number;number.id="split-tdp-number";number.group=false;number.token="tdp.reading";
  Text title;title.font=font;title.value="TDP";title.color=IM_COL32(252,177,60,255);
  Text reading;reading.font=font;reading.value="28 W";reading.slot="88 W";reading.color=IM_COL32(210,229,255,255);
  auto split=prepare({tdpRoot,label,number},std::vector<Style>(3),
    {{"tdp.label",title},{"tdp.reading",reading}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24);
  assert(split.geometry.boxes[2].x>split.geometry.boxes[1].x+1);
  assert(split.node_readings[1].value=="TDP"&&split.node_readings[2].value=="28 W");
  assert(split.node_readings[1].color!=split.node_readings[2].color);
  assert(unit_parts("tdp.reading","28 W").second=="W");
 }
 ImDrawList units(ImGui::GetDrawListSharedData());units._ResetForNewFrame();units.PushClipRectFullScreen();
 paint(elevated,&units);assert(units.VtxBuffer.Size>0);
 // Real glyph vertices must move with column start/center/end when a
 // sibling creates genuinely available width. One tight reading alone cannot
 // align within phantom space previously reserved for "100%".
 auto draw_alignment=[&](Align align,SelfAlign item_alignment=SelfAlign::Auto){
  Node root;root.id="alignment";root.axis=Axis::Column;root.align=align;root.children={1,2};
  Node child;child.id="reading";child.group=false;child.token="cpu.load";child.self_align=item_alignment;
  Node graph;graph.id="wide-graph";graph.group=false;graph.token="graph";graph.width=160;graph.height=16;
  Text value;value.value="2%";value.slot="100%";value.font=font;
  // No graph samples are drawn; the measured glyphs come from the reading.
  auto sample=prepare({root,child,graph},std::vector<Style>(3),{{"cpu.load",value}},{},0,{float(width),float(height)},Anchor::TopLeft,20,30,24);
  ImDrawList list(ImGui::GetDrawListSharedData());list._ResetForNewFrame();list.PushClipRectFullScreen();
  const int before=list.VtxBuffer.Size;paint(sample,&list);assert(list.VtxBuffer.Size>before);
  float first=std::numeric_limits<float>::max();
  for(int i=before;i<list.VtxBuffer.Size;++i)first=std::min(first,list.VtxBuffer[i].pos.x);
  return first;
 };
 const float left=draw_alignment(Align::Start),center=draw_alignment(Align::Center),right=draw_alignment(Align::End);
 assert(left+1<center&&center+1<right);
 assert(std::abs(draw_alignment(Align::Center,SelfAlign::Start)-left)<1);
 for(size_t i=0;i<nodes.size();++i)if(const auto* icon=find_icon(nodes[i].token)){
    assert(!frame.node_readings[i].font);
    const auto& b=frame.geometry.boxes[i];
    assert(std::abs(b.w-horizontal_insets(nodes[i])-nodes[i].width)<.01f);
    assert(std::abs(b.h-vertical_insets(nodes[i])-nodes[i].height)<.01f);
    ImDrawList ink(ImGui::GetDrawListSharedData());ink._ResetForNewFrame();ink.PushClipRectFullScreen();
    const auto color=IM_COL32(0xAB,0xCD,0xEF,255);
    paint_metric_icon(&ink,*icon,ImVec2(b.x,b.y),{nodes[i].width,nodes[i].height},color,1,nodes[i].icon_rotation,nodes[i].icon_flip_x,nodes[i].icon_flip_y);
    assert(ink.VtxBuffer.Size>10);
    for(const auto& v:ink.VtxBuffer){
      assert((v.col&0xffffff)==(color&0xffffff));
      assert(v.pos.x>=b.x-1&&v.pos.x<=b.x+b.w+1&&v.pos.y>=b.y-1&&v.pos.y<=b.y+b.h+1);
    }
 }
 paint(frame,ImGui::GetBackgroundDrawList());ImGui::Render();
 auto* data=ImGui::GetDrawData();assert(data->TotalVtxCount>0);
 std::ofstream out(std::string(argv[4])+".json");out<<"{\"width\":"<<width<<",\"height\":"<<height<<",\"lists\":[";
 for(int list=0;list<data->CmdListsCount;++list){if(list)out<<",";auto* d=data->CmdLists[list];out<<"{\"v\":[";
  for(int i=0;i<d->VtxBuffer.Size;++i){if(i)out<<",";const auto& v=d->VtxBuffer[i];out<<"["<<v.pos.x<<","<<v.pos.y<<","<<v.uv.x<<","<<v.uv.y<<","<<v.col<<"]";}
  out<<"],\"idx\":[";for(int i=0;i<d->IdxBuffer.Size;++i){if(i)out<<",";out<<d->IdxBuffer[i];}
  out<<"],\"cmd\":[";for(int i=0;i<d->CmdBuffer.Size;++i){if(i)out<<",";const auto& c=d->CmdBuffer[i];out<<"["<<c.IdxOffset<<","<<c.ElemCount<<","<<c.ClipRect.x<<","<<c.ClipRect.y<<","<<c.ClipRect.z<<","<<c.ClipRect.w<<","<<c.VtxOffset<<"]";}
  out<<"]}";}
 out<<"]}";std::cout<<"PASS "<<width<<"x"<<height<<" nodes="<<nodes.size()<<" vertices="<<data->TotalVtxCount<<"\n";
 ImGui::DestroyContext();
}
