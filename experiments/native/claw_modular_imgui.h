#pragma once
#include "claw_modular_layout.h"
#include "claw_stable_readings.h"
#include "claw_battery_time.h"
#include "claw_framegen_graph.h"
#include "imgui.h"
#include <limits>
#include <array>
#include <map>
#include <cstring>
#include <cstdlib>
#include <cstdio>
#include <sstream>
#include <locale>

namespace claw_modular {
struct Text {
    std::string value;
    ImFont* font=nullptr; // Borrowed from a live atlas; never rebuilt by this adapter.
    ImU32 color=IM_COL32(240,242,245,255);
    std::string slot{};
    // Optional category prefix with an independent font and color. Existing
    // layout nodes remain valid; their explicit color still overrides both.
    std::string prefix{};
    ImFont* prefix_font=nullptr;
    ImU32 prefix_color=IM_COL32(240,242,245,255);
    bool plugged=false; // Vector icon; does not depend on an icon font.
};
struct Style {
    ImU32 fill=0,outline=0,text=0;
    float rounding=0,outline_width=1,separator_opacity=100,background_skew=0;
    ImU32 indicator_track=0;
    std::array<ImU32,2> indicator_threshold_colors{};
};
using FontFaces=std::array<ImFont*,5>; // 0 is automatic.
using FamilyFaces=std::array<FontFaces,font_variant_count+1>; // index 0 inherits global.
struct Frame {
    std::vector<Node> nodes;
    std::vector<Style> styles;
    std::map<std::string,Text> readings;
    std::vector<Text> node_readings;
    std::vector<float> graph;
    claw_framegen::Snapshot framegen;
    Result geometry;
    Size screen;
    size_t root=0;
    float font_size=24,output_scale=1;
    ImU32 graph_color=IM_COL32(48,229,160,255);
    ImU32 separator_color=IM_COL32(240,242,245,255);
    int graph_style=0;
    bool unit_superscript=false;
};
inline std::pair<std::string,std::string> unit_parts(const std::string& token,const std::string& value) {
    const char* suffix=nullptr;
    const bool temperature=token=="cpu.temp"||token=="gpu.temp"||token=="gpu.junction"||token=="vram.temp";
    if(temperature)suffix=value.find("°F")!=std::string::npos?"°F":"°C";
    else if(token=="cpu.clock"||token=="gpu.clock"||token=="vram.clock")suffix=" MHz";
    else if(token=="ram.value"||token=="vram.value"||token=="ram.game"||token=="ram.swap")suffix=" GiB";
    else if(token=="fps.ms")suffix=" ms";
    else if(token=="cpu.power"||token=="gpu.power"||token=="battery.power"||token=="tdp.value"||token=="tdp.reading")suffix="W";
    else if(token=="cpu.load"||token=="gpu.load"||token=="battery.value")suffix="%";
    else if(token=="gpu.voltage")suffix=" mV";
    else if(token=="gpu.fan")suffix=value.find("RPM")!=std::string::npos?" RPM":"% FAN";
    if(!suffix)return {value,{}};
    const size_t length=std::strlen(suffix);
    if(value.size()<=length||value.compare(value.size()-length,length,suffix)!=0)return {value,{}};
    auto main=value.substr(0,value.size()-length);
    if(main.find_first_of("0123456789")==std::string::npos)return {value,{}};
    while(!main.empty()&&main.back()==' ')main.pop_back();
    std::string unit=suffix;while(!unit.empty()&&unit.front()==' ')unit.erase(0,1);
    return {std::move(main),std::move(unit)};
}
inline float unit_gap(float size) { return size*.14f; }
inline float prefix_width(const Text& text,float size){
    return text.prefix.empty()?0:(text.prefix_font?text.prefix_font:text.font)->CalcTextSizeA(size,std::numeric_limits<float>::max(),0,text.prefix.c_str()).x+size*.25f;
}
// Tight FPS ink bounds with fixed digit cells. Reserve actual digit count only.
struct FpsInk {float advance=0,left=0,right=0,top=0,bottom=0;};
inline bool fps_text(const std::string& value){return !value.empty()&&value.find_first_not_of("0123456789-")==std::string::npos;}
inline FpsInk fps_ink(ImFont* font,float size){
 FpsInk ink;const float scale=size/font->FontSize;
 for(char c='0';c<='9';++c)ink.advance=std::max(ink.advance,font->GetCharAdvance(c)*scale);
 ink.left=ink.top=std::numeric_limits<float>::max();ink.right=ink.bottom=std::numeric_limits<float>::lowest();
 for(char c='0';c<='9';++c){const auto* g=font->FindGlyph(c);const float dx=(ink.advance-g->AdvanceX*scale)/2;
  ink.left=std::min(ink.left,g->X0*scale+dx);ink.right=std::max(ink.right,g->X1*scale+dx);
  ink.top=std::min(ink.top,g->Y0*scale);ink.bottom=std::max(ink.bottom,g->Y1*scale);
 }return ink;
}
inline Size fps_extent(const Text& text,float size,const std::string& value){
 const auto ink=fps_ink(text.font,size);return {float(value.size()-1)*ink.advance+ink.right-ink.left,ink.bottom-ink.top};
}
inline void paint_fps(ImDrawList* draw,const Text& text,float size,ImVec2 top,ImU32 color){
 const auto ink=fps_ink(text.font,size);
 for(size_t i=0;i<text.value.size();++i){const char digit[]={text.value[i],0};
  const float dx=(ink.advance-text.font->GetCharAdvance(digit[0])*size/text.font->FontSize)/2;
  draw->AddText(text.font,size,ImVec2(top.x-ink.left+i*ink.advance+dx,top.y-ink.top),color,digit);
 }
}
inline Size reading_size(const Text& text,const std::string& token,float size,bool superscript,const std::string& value) {
    if(token=="fps.value"&&fps_text(value))return fps_extent(text,size,value);
    if(text.plugged&&value.empty())return {size*.8f,size*(superscript?1.18f:1.f)};
    const auto parts=unit_parts(token,value);
    auto extent=text.font->CalcTextSizeA(size,std::numeric_limits<float>::max(),0,parts.first.c_str());
    if(!parts.second.empty()){
        extent.x+=unit_gap(size)+text.font->CalcTextSizeA(size*(superscript?.7f:1.f),std::numeric_limits<float>::max(),0,parts.second.c_str()).x;
    }
    // One shared line box for labels, numbers, missing readings and clocks.
    if(superscript)extent.y+=size*.18f;
    return {prefix_width(text,size)+extent.x,extent.y};
}
inline Frame prepare(std::vector<Node> nodes,std::vector<Style> styles,
                     std::map<std::string,Text> readings, std::vector<float> graph,
                     size_t root,Size screen,Anchor anchor,float x,float y,float font,bool unit_superscript=false,const FontFaces& faces={},bool reserve_widest_digit=false,const FamilyFaces& families={},int base_weight=2,int base_family=1,bool base_italic=false) {
    if(nodes.empty()||nodes.size()>96||root>=nodes.size()||styles.size()!=nodes.size()||graph.size()>30000)throw std::invalid_argument("Invalid drawing snapshot");
    for(const auto& s:styles)if(!range(s.rounding,0,1000)||!range(s.outline_width,0,12)||!range(s.separator_opacity,0,100)||!range(s.background_skew,-20,20))throw std::invalid_argument("Invalid drawing style");
    for(float value:graph)if(!range(value,0,1000000))throw std::invalid_argument("Invalid graph sample");
    Frame frame;frame.nodes=std::move(nodes);frame.styles=std::move(styles);
    frame.readings=std::move(readings);frame.graph=std::move(graph);
    frame.root=root;frame.screen=screen;frame.font_size=font;frame.unit_superscript=unit_superscript;
    // Resolve per-element faces without changing token-wide plugin styles.
    // Copies are per node: duplicate instances of one token can use different fonts.
    frame.node_readings.resize(frame.nodes.size());
    std::vector<bool> resolved(frame.nodes.size(),false);
    std::function<void(size_t,int,int)> resolve=[&](size_t i,int inherited,int depth){
        if(i>=frame.nodes.size()||resolved[i]||depth>8)throw std::invalid_argument("Invalid font tree");
        resolved[i]=true;
        const auto& n=frame.nodes[i];const int weight=n.font_weight?n.font_weight:inherited;
        if(weight<0||weight>4)throw std::invalid_argument("Invalid font weight");
        if(!n.group){
            const auto found=frame.readings.find(n.token);
            if(found!=frame.readings.end()){
                auto text=found->second;
                auto face=[&](ImFont* original){
                    int w=weight;
                    if(!w){
                        w=base_weight;
                        for(int k=1;k<=4;++k)if(faces[k]&&original==faces[k]){w=k;break;}
                    }
                    if(n.font_family||n.font_style){
                        const int f=n.font_family?n.font_family:base_family;
                        const bool italic=f!=1&&(n.font_style?n.font_style==2:base_italic);
                        const int variant=font_variant(f,italic);
                        if(variant>0&&variant<=font_variant_count&&w>0&&w<=4&&families[variant][w])return families[variant][w];
                    }
                    return weight&&faces[weight]?faces[weight]:original;
                };
                text.font=face(text.font);
                if(!text.prefix.empty())text.prefix_font=face(text.prefix_font?text.prefix_font:found->second.font);
                frame.node_readings[i]=std::move(text);
            }
        }
        for(auto child:n.children)resolve(child,weight,depth+1);
    };
    resolve(root,0,0);
    // Structured flow stays tight. A free document reserves common changing
    // values across the entire tree so nested groups do not grow every frame.
    const bool free_layout=std::any_of(frame.nodes.begin(),frame.nodes.end(),[](const Node& n){return n.group&&n.free;});
    auto measure=[&](size_t index,const std::string& token,float size,bool baseline){
        const auto& text=frame.node_readings[index];
        if(!text.font||!text.font->IsLoaded()||text.value.size()>16384)
            throw std::invalid_argument("Missing font or reading");
        const auto value=baseline?free_reading_envelope(token,text.value,true):text.value;
        auto extent=reading_size(text,token,size,unit_superscript,value);
        const auto expand=[&](const std::string& reference){
            auto slot=reading_size(text,token,size,unit_superscript,reference);
            extent.w=std::max(extent.w,slot.w);extent.h=std::max(extent.h,slot.h);
        };
        if(token=="fps.value"){
            if(free_layout&&!baseline)expand("888");
            return extent;
        }
        const bool reserve=reserve_widest_digit||frame.nodes[index].font_family>1||(frame.nodes[index].font_style&&base_family>1);
        auto variants=[&](std::string reference){
            for(char& digit:reference)if(digit>='0'&&digit<='9')digit='8';
            expand(reference);
            auto zeroes=reference;
            for(char& digit:zeroes)if(digit=='8')digit='0';
            expand(zeroes);
            if(reserve){
                char chosen='0';
                for(char digit='1';digit<='9';++digit)
                    if(text.font->GetCharAdvance(digit)>text.font->GetCharAdvance(chosen))chosen=digit;
                for(char& digit:reference)if(digit=='8')digit=chosen;
                expand(reference);
            }
        };
        if(!text.slot.empty())variants(value.empty()?text.slot:value);
        if(free_layout&&!baseline&&stable_reading(token))variants(free_reading_envelope(token,value,false));
        return extent;
    };
    const auto unmeasured=[](const std::string&,float){return Size{};};
    std::vector<Rect> baseline;
    if(free_layout)baseline=layout(frame.nodes,root,screen,anchor,x,y,font,unmeasured,[&](size_t index,const std::string& token,float size){return measure(index,token,size,true);}).boxes;
    frame.geometry=layout(frame.nodes,root,screen,anchor,x,y,font,unmeasured,[&](size_t index,const std::string& token,float size){return measure(index,token,size,false);},free_layout?&baseline:nullptr);
    return frame;
}
// Scale the already-validated/measured frame, not the persisted document.
 // No authored coordinate or graphical size limit applies to this transient
 // physical frame. The uniform factor also preserves aspect/anchor offsets.
inline void scale_frame(Frame& frame,float factor,Size physical){
    frame.screen=physical;frame.output_scale=factor;
    if(factor==1.f)return;
    frame.font_size*=factor;
    for(auto& box:frame.geometry.boxes){box.x*=factor;box.y*=factor;box.w*=factor;box.h*=factor;}
    for(auto& n:frame.nodes){
        n.free_x*=factor;n.free_y*=factor;n.width*=factor;n.height*=factor;
        n.gap*=factor;n.padding*=factor;n.min_width*=factor;
        n.overlay_padding_x*=factor;n.overlay_padding_y*=factor;
        if(n.padding_left>=0)n.padding_left*=factor;
        if(n.padding_right>=0)n.padding_right*=factor;
        if(n.padding_top>=0)n.padding_top*=factor;
        if(n.padding_bottom>=0)n.padding_bottom*=factor;
        n.indicator.thickness*=factor;n.indicator.segment_gap*=factor;
    }
    for(auto& style:frame.styles){style.rounding*=factor;style.outline_width*=factor;}
}
inline float text_offset(Align alignment,float available) {
    return alignment==Align::End?available:alignment==Align::Center?available/2:0;
}
// Device-pixel polyline rendering shares the exact SVG coordinates. 24-unit
// viewBox meets (never stretches) rectangular icon boxes.
inline void paint_metric_icon(ImDrawList* draw,const IconShape& icon,ImVec2 top,Size box,ImU32 color,float output_scale=1,int rotation=0,bool flip_x=false,bool flip_y=false){
    const float size=std::min(box.w,box.h),ratio=size/24.f;
    if(size<=0)return;
    const ImVec2 origin(top.x+(box.w-size)*.5f,top.y+(box.h-size)*.5f);
    const float stroke=std::max(.65f*output_scale,ratio*1.7f);
    for(const auto& path:icon.paths){
        if(path.size()<2||path.size()>32)continue;
        std::array<ImVec2,32> points{};
        for(size_t i=0;i<path.size();++i){
            const auto point=orient_icon_point(path[i],rotation,flip_x,flip_y);
            points[i]=ImVec2(origin.x+point.x*ratio,origin.y+point.y*ratio);
        }
        // Fixed scratch storage and bounded vertex batches; no icon font.
        // ImGui's default polyline joins are mitered and can overshoot the
        // viewBox on sharp turns. Match the SVG's actual round joins/caps.
        for(size_t i=1;i<path.size();++i)draw->AddLine(points[i-1],points[i],color,stroke);
        for(size_t i=0;i<path.size();++i)draw->AddCircleFilled(points[i],stroke*.5f,color,12);
    }
}
inline void paint_plug(ImDrawList* draw,ImVec2 top,float size,ImU32 color,float output_scale=1,int rotation=0,bool flip_x=false,bool flip_y=false){
    paint_metric_icon(draw,plug_icon(),top,{size*.8f,size},color,output_scale,rotation,flip_x,flip_y);
}
// The indicator source is an existing immutable reading, identical to the
// Advanced transport. Reject missing/ambiguous readings rather than assuming zero.
inline bool indicator_value(const std::string& source,std::string text,double& out){
    if(source.empty()||text.empty()||text.size()>128||text.find("--")!=std::string::npos)return false;
    auto trim=[](std::string& value){const auto first=value.find_first_not_of(" ");if(first==std::string::npos){value.clear();return;}value=value.substr(first,value.find_last_not_of(" ")-first+1);};
    trim(text);
    std::string suffix;
    bool fahrenheit=false;
    if(source=="cpu.temp"||source=="gpu.temp"||source=="vram.temp"||source=="gpu.junction"){
        fahrenheit=text.size()>=3&&text.compare(text.size()-3,3,"°F")==0;
        suffix=fahrenheit?"°F":"°C";
    }else if(source=="cpu.load"||source=="gpu.load"||source=="battery.value")suffix="%";
    else if(source=="ram.value"||source=="vram.value")suffix="GiB";
    else if(source=="cpu.clock"||source=="gpu.clock"||source=="vram.clock")suffix="MHz";
    else if(source=="fps.ms")suffix="ms";
    else if(source=="battery.power"||source=="tdp.reading"||source=="cpu.power"||source=="gpu.power")suffix="W";
    if(!suffix.empty()){
        if(text.size()<=suffix.size()||text.compare(text.size()-suffix.size(),suffix.size(),suffix)!=0)return false;
        text.resize(text.size()-suffix.size());trim(text);
    }
    if(source=="battery.power"){const auto split=text.find_last_of(' ');if(split!=std::string::npos)text.erase(0,split+1);}
    // Match the decimal grammar used by the SVG, no exponent/NaN/partial parse.
    size_t i=text.size()&&text[0]=='-'?1:0,start=i;
    while(i<text.size()&&text[i]>='0'&&text[i]<='9')++i;
    if(i==start)return false;
    if(i<text.size()&&text[i]=='.'){start=++i;while(i<text.size()&&text[i]>='0'&&text[i]<='9')++i;if(i==start)return false;}
    if(i!=text.size())return false;
    std::istringstream parser(text);parser.imbue(std::locale::classic());
    double value;if(!(parser>>value)||!std::isfinite(value)||!parser.eof())return false;
    if(fahrenheit)value=(value-32)*5/9;
    if(!std::isfinite(value)||std::abs(value)>1000000)return false;
    if((suffix=="%"&&(value<0||value>100))||
       ((source=="cpu.temp"||source=="gpu.temp"||source=="vram.temp"||source=="gpu.junction")&&(value<=0||value>150))||
       (suffix=="MHz"&&value<=0)||(suffix=="GiB"&&value<0)||(source=="fps.value"&&value<=0)||(source=="fps.ms"&&value<=0)||
       (suffix=="W"&&source!="battery.power"&&value<0))return false;
    out=value;return true;
}
inline ImU32 indicator_rgb(const std::string& hex){
    const auto rgb=std::stoul(hex,nullptr,16);return IM_COL32((rgb>>16)&255,(rgb>>8)&255,rgb&255,255);
}
inline ImU32 indicator_alpha(ImU32 color,float opacity){
    return (color&0xffffff)|(ImU32(std::round((color>>24)*opacity/100.f))<<24);
}
// Render only bounded vector primitives. Geometry matches the SVG path and
// independently resizes its pixel box without stretching curved gauges.
inline void paint_indicator(ImDrawList* draw,const Node& n,const Style& style,const std::map<std::string,Text>& readings,ImVec2 origin,Size box,float output_scale=1){
    const auto& config=n.indicator;
    const auto source=indicator_source(n.token);
    const auto found=readings.find(source);
    double value=0;const bool valid=found!=readings.end()&&indicator_value(source,found->second.value,value);
    const double ratio=valid?std::max(0.,std::min(1.,(value-config.low)/(config.high-config.low))):0.;
    const float fraction=float(ratio);
    const auto base=style.text?style.text:found!=readings.end()?found->second.color:IM_COL32(240,242,245,255);
    auto fill=base;bool gradient=!config.gradient_colors.empty();
    if(valid)for(size_t i=0;i<config.thresholds.size();++i)if(value>=config.thresholds[i].first){fill=style.indicator_threshold_colors[i]?style.indicator_threshold_colors[i]:indicator_rgb(config.thresholds[i].second);gradient=false;}
    fill=indicator_alpha(fill,config.fill_opacity);
    const auto track=indicator_alpha(style.indicator_track?style.indicator_track:indicator_rgb(config.track_color),config.track_opacity);
    const float w=box.w,h=box.h;
    const bool horizontal=config.shape==IndicatorShape::Horizontal,vertical=config.shape==IndicatorShape::Vertical,ring=config.shape==IndicatorShape::Ring;
    const float t=std::min(config.thickness,(horizontal||config.shape==IndicatorShape::Segmented)?h:vertical?w:std::min(w,h)*.8f);
    auto p=[&](float x,float y){return ImVec2(origin.x+x,origin.y+y);};
    auto rect=[&](float x,float y,float rw,float rh,ImU32 ink){
        if(rw<=0||rh<=0||!(ink>>24))return;
        draw->AddRectFilled(p(x,y),p(x+rw,y+rh),ink,config.rounded?std::min(rw,rh)/2:0);
    };
    std::array<ImU32,3> stops{};
    if(gradient)for(size_t i=0;i<config.gradient_colors.size();++i)stops[i]=indicator_rgb(config.gradient_colors[i]);
    auto gradient_rgb=[&](double fraction){
        fraction=std::max(0.,std::min(1.,config.gradient_reverse?1-fraction:fraction));
        const int count=int(config.gradient_colors.size());const double q=fraction*(count-1);
        const int i=std::min(count-2,int(q));const double f=q-i;
        ImU32 color=0;
        for(int shift:{0,8,16})color|=ImU32(std::round(((stops[i]>>shift)&255)*(1-f)+((stops[i+1]>>shift)&255)*f))<<shift;
        return color;
    };
    auto tint=[&](int first,const auto& ratio_of){
        for(int i=first;i<draw->VtxBuffer.Size;++i){auto& v=draw->VtxBuffer[i];v.col=(v.col&0xff000000)|gradient_rgb(ratio_of(v.pos.x-origin.x,v.pos.y-origin.y));}
    };
    // Linear color spans the full box, independently from the occupied region.
    // Split at the midpoint for a three-stop gradient; shared straight edges
    // have no overlap, and only the four exterior corners retain rounding.
    auto gradient_rect=[&](float x,float y,float rw,float rh,bool vert){
        if(!gradient){rect(x,y,rw,rh,fill);return;}
        if(rw<=0||rh<=0||!(fill>>24))return;
        const float radius=config.rounded?std::min(rw,rh)/2:0;
        const float axis0=vert?y:x,axis1=axis0+(vert?rh:rw),mid=(vert?h:w)/2;
        const bool split=config.gradient_colors.size()==3&&axis0<mid&&mid<axis1;
        const auto paint=[&](float a,float b,ImDrawFlags flags){
            const int begin=draw->VtxBuffer.Size;
            draw->AddRectFilled(vert?p(x,a):p(a,y),vert?p(x+rw,b):p(b,y+rh),fill,radius,flags);
            tint(begin,[&](float vx,float vy){return vert?1-vy/h:vx/w;});
        };
        if(!split){paint(axis0,axis1,ImDrawFlags_RoundCornersAll);return;}
        paint(axis0,mid,vert?ImDrawFlags_RoundCornersTop:ImDrawFlags_RoundCornersLeft);
        paint(mid,axis1,vert?ImDrawFlags_RoundCornersBottom:ImDrawFlags_RoundCornersRight);
    };
    constexpr double grad_pi=3.14159265358979323846;
    auto angle_tint=[&](int first,float cx,float cy,double start,double span,double a,double b){
        const double midpoint=(a+b)/2;
        tint(first,[&](float x,float y){
            double angle=std::atan2(y-cy,x-cx);
            while(angle-midpoint>grad_pi)angle-=2*grad_pi;
            while(midpoint-angle>grad_pi)angle+=2*grad_pi;
            return (std::max(a,std::min(b,angle))-start)/span;
        });
    };
    const int first=draw->VtxBuffer.Size;
    draw->PushClipRect(origin,p(w,h),true);
    if(is_segmented(config.shape)){
        const int count=config.segment_count,lit=int(std::floor(ratio*count+.5));
        if(config.shape==IndicatorShape::Segmented){
            const float gap=std::min(config.segment_gap,w/count*.8f),sw=(w-gap*(count-1))/count;
            for(int i=0;i<count;++i){const float x=i*(sw+gap);rect(x,(h-t)/2,sw,t,track);if(i<lit)gradient_rect(x,(h-t)/2,sw,t,false);}
        }else{
            constexpr double pi=3.14159265358979323846;
            const double d=std::min(w,h),angle=2*pi/count,sine=std::sin(angle/2);
            const double thickness=std::min(double(config.thickness),std::min(d*.8,config.rounded?d*sine/(2+sine):d*.8));
            const double radius=(d-thickness)/2,cap=config.rounded?2*std::asin(std::min(1.,thickness/(2*radius))):0.;
            const double gap=std::min(angle*.95,std::min(config.segment_gap/radius,angle*.8)+cap);
            auto segment=[&](int i,ImU32 ink,bool lit=false){
                if(!(ink>>24))return;
                const double a=-pi/2+i*angle+gap/2,b=a+angle-gap;
                const int begin=draw->VtxBuffer.Size;
                const int points=std::max(2,int(std::ceil((b-a)*96/(2*pi))));
                for(int j=0;j<=points;++j){const double z=a+(b-a)*j/points;draw->PathLineTo(p(float(w/2+radius*std::cos(z)),float(h/2+radius*std::sin(z))));}
                draw->PathStroke(ink,ImDrawFlags_None,float(thickness));
                if(config.rounded)for(double z:{a,b})draw->AddCircleFilled(p(float(w/2+radius*std::cos(z)),float(h/2+radius*std::sin(z))),float(thickness/2),ink,12);
                if(lit&&gradient)angle_tint(begin,w/2,h/2,-pi/2,2*pi,a,b);
            };
            for(int i=0;i<count;++i){segment(i,track);if(i<lit)segment(i,fill,true);}
        }
    }else if(horizontal||vertical){
        const float x=horizontal?0:(w-t)/2,y=horizontal?(h-t)/2:0,tw=horizontal?w:t,th=horizontal?t:h;
        rect(x,y,tw,th,track);
        if(fraction>0){const float fw=horizontal?tw*fraction:tw,fh=horizontal?th:th*fraction;gradient_rect(x,horizontal?y:h-fh,fw,fh,vertical);}
    }else{
        const float radius=ring?(std::min(w,h)-t)/2:std::min((w-t)/2,h-t);
        const float cx=w/2,cy=ring?h/2:(h+radius)/2;
        constexpr float pi=3.14159265358979323846f;
        const float start=ring?-pi/2:pi,span=ring?2*pi:pi;
        auto arc=[&](float extent,ImU32 ink){
            if(extent<=0||!(ink>>24))return;
            const auto closed=ring&&extent>=1;
            const int segments=std::max(2,int(std::ceil((ring?96:48)*extent)));
            for(int i=0;i<(closed?segments:segments+1);++i){
                const float a=start+span*extent*i/segments;draw->PathLineTo(p(cx+radius*std::cos(a),cy+radius*std::sin(a)));
            }
            draw->PathStroke(ink,closed?ImDrawFlags_Closed:ImDrawFlags_None,t);
            if(config.rounded&&!closed){
                for(float a:{start,start+span*extent})draw->AddCircleFilled(p(cx+radius*std::cos(a),cy+radius*std::sin(a)),t/2,ink,16);
            }
        };
        arc(1,track);
        if(!gradient)arc(fraction,fill);
        else if(fraction>0&&(fill>>24)){
            const float end=start+span*fraction,mid=start+span/2;
            auto gradient_arc=[&](float a,float b,bool first_cap,bool last_cap){
                const int begin=draw->VtxBuffer.Size;
                const int steps=std::max(2,int(std::ceil((b-a)*96/(2*pi))));
                for(int i=0;i<=steps;++i){const float z=a+(b-a)*i/steps;draw->PathLineTo(p(cx+radius*std::cos(z),cy+radius*std::sin(z)));}
                draw->PathStroke(fill,ImDrawFlags_None,t);
                if(config.rounded&&first_cap)draw->AddCircleFilled(p(cx+radius*std::cos(a),cy+radius*std::sin(a)),t/2,fill,16);
                if(config.rounded&&last_cap)draw->AddCircleFilled(p(cx+radius*std::cos(b),cy+radius*std::sin(b)),t/2,fill,16);
                angle_tint(begin,cx,cy,start,span,a,b);
            };
            const bool closed=ring&&fraction>=1;
            gradient_arc(start,std::min(end,mid),!closed,!closed&&end<=mid);
            if(end>mid)gradient_arc(mid,end,false,!closed);
        }
    }
    if(!valid){
        const float half=std::max(2.f*output_scale,std::min(w*.35f,12.f*output_scale)),distance=half*.25f,stroke=std::max(output_scale,std::min(3.f*output_scale,h*.15f));
        draw->AddLine(p(w/2-half,h/2),p(w/2-distance,h/2),base,stroke);
        draw->AddLine(p(w/2+distance,h/2),p(w/2+half,h/2),base,stroke);
    }
    draw->PopClipRect();
    if(std::getenv("CLAW_METRICS_VERIFY")&&ImGui::GetFrameCount()%60==0)
        std::fprintf(stderr,"CLAW_METRIC_INDICATOR token=%s valid=%d fraction=%.3f color=%08x vertices=%d shape=%d\n",n.token.c_str(),int(valid),fraction,fill,draw->VtxBuffer.Size-first,int(config.shape));
}
inline void paint(const Frame& frame,ImDrawList* draw) {
    if(!draw)throw std::invalid_argument("Missing draw list");
    draw->PushClipRect(ImVec2(0,0),ImVec2(frame.screen.w,frame.screen.h),true);
    std::function<void(size_t,float,Align)> visit=[&](size_t i,float inherited,Align horizontal_alignment){
        const auto& box=frame.geometry.boxes[i];if(!box.visible)return;
        const auto& n=frame.nodes[i];const auto& style=frame.styles[i];
        const float scale=inherited*n.scale;
        const ImVec2 lo(box.x,box.y),hi(box.x+box.w,box.y+box.h);
        const float radius=std::min(style.rounding,std::min(box.w,box.h)*.5f);
        const int background_first=draw->VtxBuffer.Size;
        if(style.fill>>24)draw->AddRectFilled(lo,hi,style.fill,radius);
        if((style.outline>>24)&&style.outline_width>0){
            if(2*style.outline_width>=std::min(box.w,box.h)){
                draw->AddRectFilled(lo,hi,style.outline,radius);
            }else{
            const float inset=style.outline_width/2;
            if(box.w>2*inset&&box.h>2*inset)draw->AddRect(ImVec2(lo.x+inset,lo.y+inset),ImVec2(hi.x-inset,hi.y-inset),style.outline,std::max(0.f,radius-inset),0,style.outline_width);
            }
        }
        // Skew only the group fill and border vertices, before drawing any
        // descendants. Identical center-origin shear to CSS skewX.
        if(n.group&&style.background_skew!=0){
            const float tangent=std::tan(style.background_skew*3.14159265358979323846f/180.f);
            const float center_y=(lo.y+hi.y)*.5f;
            for(int j=background_first;j<draw->VtxBuffer.Size;++j){
                auto& pos=draw->VtxBuffer[j].pos;
                pos.x+=tangent*(pos.y-center_y);
            }
        }
        if(n.group){for(auto child:n.children){
            const auto& item=frame.nodes[child];
            const Align alignment=n.free?Align::Start:n.axis==Axis::Column&&item.self_align!=SelfAlign::Auto?
                item.self_align==SelfAlign::Start?Align::Start:item.self_align==SelfAlign::Center?Align::Center:Align::End:
                n.axis==Axis::Column?n.align:Align::Start;
            visit(child,scale,alignment);
        }return;}
        if(is_indicator(n.token)){
            paint_indicator(draw,n,style,frame.readings,ImVec2(lo.x+inset_left(n),lo.y+inset_top(n)),
                {box.w-horizontal_insets(n),box.h-vertical_insets(n)},frame.output_scale);
            return;
        }
        if(const auto* icon=find_icon(n.token)){
            const auto reading=frame.readings.find(icon->reading);
            const ImU32 inherited=std::string(icon->reading)=="graph"?frame.graph_color:reading!=frame.readings.end()?reading->second.color:IM_COL32(240,242,245,255);
            const auto ink=style.text?style.text:inherited;const int first=draw->VtxBuffer.Size;
            paint_metric_icon(draw,*icon,ImVec2(lo.x+inset_left(n),lo.y+inset_top(n)),
                {box.w-horizontal_insets(n),box.h-vertical_insets(n)},ink,frame.output_scale,n.icon_rotation,n.icon_flip_x,n.icon_flip_y);
            if(std::getenv("CLAW_METRICS_VERIFY")&&ImGui::GetFrameCount()%60==0){
                bool rgb_ok=true;for(int j=first;j<draw->VtxBuffer.Size;++j)rgb_ok&=(draw->VtxBuffer[j].col&0xffffff)==(ink&0xffffff);
                std::fprintf(stderr,"CLAW_METRIC_ICON token=%s color=%08x vertices=%d rgb_ok=%d\n",n.token.c_str(),ink,draw->VtxBuffer.Size-first,rgb_ok?1:0);
            }
            return;
        }
        if(n.token=="separator"){
            const ImU32 rgb=style.text?style.text:frame.separator_color;
            const auto alpha=static_cast<ImU32>(std::round(style.separator_opacity*255.f/100.f));
            const float line_radius=std::min(style.rounding,std::min(n.width,n.height)*.5f);
            draw->AddRectFilled(ImVec2(lo.x+inset_left(n),lo.y+inset_top(n)),
                ImVec2(hi.x-inset_right(n),hi.y-inset_bottom(n)),(rgb&0xffffff)|(alpha<<24),line_radius);
            return;
        }
        if(n.token=="graph.framegen" || n.token=="graph"){
            const bool fg=n.token=="graph.framegen";
            std::vector<float> generated;
            if(fg){
                for(const auto& point:frame.framegen.generated_graph)generated.push_back(point.ms);
            }
            const auto& graph=fg?generated:frame.graph;
            if(graph.size()<2){
                if(fg)claw_framegen::paint_graph(draw,ImVec2(lo.x+inset_left(n),lo.y+inset_top(n)),
                    ImVec2(box.w-horizontal_insets(n),box.h-vertical_insets(n)),frame.framegen,
                    style.text?style.text:frame.graph_color,0,frame.output_scale);
                return;
            }
            if(fg)claw_framegen::log_graph(frame.framegen);
            const auto graph_color=style.text?style.text:frame.graph_color;
            const int graph_first=draw->VtxBuffer.Size;
            // Bound each primitive reservation below 16-bit index limits;
            // larger documents use the backend's per-command VtxOffset support.
            std::vector<float> samples;
            const size_t sample_count=std::min<size_t>(64,graph.size());
            for(size_t k=0;k<sample_count;++k)samples.push_back(graph[k*(graph.size()-1)/(sample_count-1)]);
            float max_value=1;for(float value:samples)max_value=std::max(max_value,value);
            const float width=box.w-horizontal_insets(n),height=box.h-vertical_insets(n);
            const float baseline=hi.y-inset_bottom(n);
            std::vector<ImVec2> points;points.reserve(samples.size()*4);
            auto point=[&](float index,float value){return ImVec2(lo.x+inset_left(n)+width*index/(samples.size()-1),baseline-height*std::max(0.f,std::min(max_value,value))/max_value);};
            if(frame.graph_style>=4){
                for(size_t k=0;k+1<samples.size();++k){
                    const float a=samples[k?k-1:k],b=samples[k],c=samples[k+1],d=samples[std::min(k+2,samples.size()-1)];
                    for(int j=0;j<4;++j){const float t=j/4.f,t2=t*t,t3=t2*t;
                        points.push_back(point(k+t,.5f*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3)));}
                }
                points.push_back(point(samples.size()-1,samples.back()));
            }else for(size_t k=0;k<samples.size();++k)points.push_back(point(k,samples[k]));
            draw->PushClipRect(ImVec2(lo.x+inset_left(n),lo.y+inset_top(n)),ImVec2(hi.x-inset_right(n),hi.y-inset_bottom(n)),true);
            auto alpha=[&](unsigned value){return (graph_color&~IM_COL32_A_MASK)|(ImU32(value*int((graph_color>>IM_COL32_A_SHIFT)&255)/255)<<IM_COL32_A_SHIFT);};
            if(frame.graph_style==2){
                const float bar=std::max(frame.output_scale,width/samples.size()*.72f);
                for(const auto& p:points)draw->AddRectFilled(ImVec2(p.x,p.y),ImVec2(std::min(p.x+bar,hi.x-inset_right(n)),baseline),graph_color);
            }else{
                if(frame.graph_style==1||frame.graph_style==3||frame.graph_style==5){
                    const ImU32 fill=frame.graph_style==1?graph_color:alpha(frame.graph_style==3?56:36);
                    const auto flags=draw->Flags;draw->Flags&=~ImDrawListFlags_AntiAliasedFill;
                    for(size_t k=1;k<points.size();++k)draw->AddQuadFilled(points[k-1],points[k],ImVec2(points[k].x,baseline),ImVec2(points[k-1].x,baseline),fill);
                    draw->Flags=flags;
                }
                if(frame.graph_style==5){
                    auto layer=points;float average=layer.front().y;
                    for(auto& p:layer){average=.85f*average+.15f*p.y;p.y=average;}
                    draw->AddPolyline(layer.data(),int(layer.size()),alpha(110),0,frame.output_scale);
                }
                draw->AddPolyline(points.data(),int(points.size()),graph_color,0,1.5f*frame.output_scale);
            }
            draw->PopClipRect();
            if(std::getenv("CLAW_METRICS_VERIFY")&&ImGui::GetFrameCount()%60==0){
                bool rgb_ok=true;for(int j=graph_first;j<draw->VtxBuffer.Size;++j)rgb_ok&=(draw->VtxBuffer[j].col&~IM_COL32_A_MASK)==(graph_color&~IM_COL32_A_MASK);
                std::fprintf(stderr,"CLAW_MODULAR_GRAPH_COLOR style=%d override=%d expected=%08x vertices=%d rgb_ok=%d\n",frame.graph_style,style.text?1:0,graph_color,draw->VtxBuffer.Size-graph_first,rgb_ok?1:0);
            }
        }else{
            const auto& text=frame.node_readings[i];
            const float size=frame.font_size*scale;
            const auto parts=unit_parts(n.token,text.value);
            const float width=reading_size(text,n.token,size,frame.unit_superscript,text.value).w;
            const float offset=text_offset(horizontal_alignment,std::max(0.f,box.w-horizontal_insets(n)-width));
            const auto color=style.text?style.text:text.color;
            if(n.token=="fps.value"&&fps_text(text.value)){
                paint_fps(draw,text,size,ImVec2(lo.x+inset_left(n)+offset,lo.y+inset_top(n)),color);return;
            }
            const float prefix=prefix_width(text,size);
            const float baseline=lo.y+inset_top(n)+(frame.unit_superscript?size*.18f:0);
            if(text.plugged){
                paint_plug(draw,ImVec2(lo.x+inset_left(n)+offset,baseline),size,color,frame.output_scale,n.icon_rotation,n.icon_flip_x,n.icon_flip_y);
                return;
            }
            const int prefix_first=draw->VtxBuffer.Size;
            if(!text.prefix.empty())draw->AddText(text.prefix_font?text.prefix_font:text.font,size,ImVec2(lo.x+inset_left(n)+offset,baseline),style.text?style.text:text.prefix_color,text.prefix.c_str());
            const int number_first=draw->VtxBuffer.Size;
            draw->AddText(text.font,size,ImVec2(lo.x+inset_left(n)+offset+prefix,baseline),color,parts.first.c_str());
            if(!parts.second.empty()){
                const float main_width=text.font->CalcTextSizeA(size,std::numeric_limits<float>::max(),0,parts.first.c_str()).x;
                draw->AddText(text.font,size*(frame.unit_superscript?.7f:1.f),ImVec2(lo.x+inset_left(n)+offset+prefix+main_width+unit_gap(size),lo.y+inset_top(n)),color,parts.second.c_str());
            }
            if(!text.prefix.empty()&&std::getenv("CLAW_METRICS_VERIFY")&&ImGui::GetFrameCount()%60==0){
                bool label_ok=true,value_ok=true;const auto label_color=style.text?style.text:text.prefix_color;
                for(int j=prefix_first;j<number_first;++j)label_ok&=draw->VtxBuffer[j].col==label_color;
                for(int j=number_first;j<draw->VtxBuffer.Size;++j)value_ok&=draw->VtxBuffer[j].col==color;
                std::fprintf(stderr,"CLAW_TDP_MODULAR raised=%d label_color=%08x value_color=%08x label_ok=%d value_ok=%d separate_fonts=%d label_vertices=%d value_vertices=%d\n",frame.unit_superscript?1:0,label_color,color,label_ok?1:0,value_ok?1:0,text.prefix_font!=text.font?1:0,number_first-prefix_first,draw->VtxBuffer.Size-number_first);
            }
        }
    };
    visit(frame.root,1,Align::Start);
    draw->PopClipRect();
}
} // namespace claw_modular
