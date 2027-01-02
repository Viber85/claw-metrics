#pragma once
#include "claw_modular_layout.h"
#include <atomic>
#include <cstdint>
#include <locale>
#include <memory>
#include <mutex>
#include <sstream>

namespace claw_modular {
struct Appearance {
    std::string color,background; // Six-digit RGB, empty means inherited/transparent.
    float opacity=100,corner_radius=-1,separator_opacity=100,background_skew=0;
    bool outline=false;
    float outline_width=1,outline_opacity=100;
    std::string outline_color="8FB8D9";
};
struct Document {
    std::vector<Node> nodes;
    std::vector<Appearance> appearance;
    Anchor anchor=Anchor::TopLeft;
    float x=0,y=0;
    bool auto_scale=true;
    Size reference{1920,1200};
};
inline bool valid_color(const std::string& value){
    if(value=="-")return true;
    if(value.size()!=6)return false;
    for(char c:value)if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')||(c>='A'&&c<='F')))return false;
    return true;
}
inline std::string decode_id(const std::string& value){
    if(value=="-")return "";
    if(value.size()>800||value.size()%2)throw std::invalid_argument("Invalid ID encoding");
    std::string out;
    for(size_t i=0;i<value.size();i+=2){
        unsigned byte=0;
        for(size_t j=0;j<2;++j){char c=value[i+j];int d=c>='0'&&c<='9'?c-'0':c>='a'&&c<='f'?c-'a'+10:-1;
            if(d<0)throw std::invalid_argument("Invalid ID encoding");
            byte=byte*16+d;}
        out+=static_cast<char>(byte);
    }
    return out;
}
inline Document decode(const std::string& bytes){
    if(bytes.size()>1024*1024)throw std::invalid_argument("Native layout exceeds 1 MiB");
    std::istringstream input(bytes);input.imbue(std::locale::classic());
    std::string magic;int anchor=0,count=0;Document doc;
    const std::string prefix="CLAW_MODULAR_V";
    if(!(input>>magic>>anchor>>doc.x>>doc.y>>count)||(magic!=prefix+"16"&&magic!=prefix+"15"&&magic!=prefix+"14"&&magic!=prefix+"13"&&magic!=prefix+"12"&&magic!=prefix+"11"&&magic!=prefix+"10"&&(magic.size()!=prefix.size()+1||magic.compare(0,prefix.size(),prefix)!=0||magic.back()<'1'||magic.back()>'9'))||
       anchor<0||anchor>7||count<1||count>96)
        throw std::invalid_argument("Invalid transport header");
    const int version=magic==prefix+"16"?16:magic==prefix+"15"?15:magic==prefix+"14"?14:magic==prefix+"13"?13:magic==prefix+"12"?12:magic==prefix+"11"?11:magic==prefix+"10"?10:magic.back()-'0';
    doc.anchor=static_cast<Anchor>(anchor);doc.nodes.resize(count);doc.appearance.resize(count);
    if(version>=3&&!(input>>doc.nodes[0].overlay_padding_x>>doc.nodes[0].overlay_padding_y))
        throw std::invalid_argument("Invalid overlay padding");
    if(version>=14){
        int enabled=0,width=0,height=0;
        if(!(input>>enabled>>width>>height)||enabled<0||enabled>1||width<320||width>32768||height<200||height>32768)
            throw std::invalid_argument("Invalid design resolution");
        doc.auto_scale=enabled!=0;doc.reference={float(width),float(height)};
    }
    const std::string tokens=" fps.label fps.value fps.ms fps.average fps.low1 fps.game fps.generated fps.output cpu.label cpu.load cpu.temp cpu.clock cpu.power gpu.label gpu.load gpu.temp gpu.clock gpu.power gpu.junction gpu.fan gpu.voltage ram.label ram.value ram.game ram.swap vram.label vram.value vram.temp vram.clock battery.label battery.value battery.time battery.power time.value tdp.value tdp.label tdp.reading graph graph.framegen separator ";
    for(int i=0;i<count;++i){
        auto& n=doc.nodes[i];auto& style=doc.appearance[i];std::string id;int group,visible,axis,align,self_align=0,outline,children;
        if(!(input>>id>>n.token>>group>>visible>>axis>>align)||
           (version>=2&&!(input>>self_align))||
           !(input>>n.gap>>n.padding>>n.scale>>n.width>>n.height>>style.color>>style.background>>style.opacity>>outline>>children)||
           group<0||group>1||visible<0||visible>1||axis<0||axis>1||align<0||align>2||outline<0||outline>1||children<0||children>96||
           self_align<0||self_align>3||
           !range(style.opacity,0,100)||!valid_color(style.color)||!valid_color(style.background)||(tokens.find(" "+n.token+" ")==std::string::npos&&!is_icon(n.token)&&!(version>=9&&is_indicator(n.token))))
            throw std::invalid_argument("Invalid transport record");
        n.id=decode_id(id);n.group=group;n.visible=visible;n.axis=static_cast<Axis>(axis);n.align=static_cast<Align>(align);n.self_align=static_cast<SelfAlign>(self_align);style.outline=outline;
        if(version>=4){
            float px=0,py=0;
            if(!(input>>px>>py>>style.outline_width>>style.outline_color>>style.outline_opacity)||
               !range(px,0,160)||!range(py,0,160)||!range(style.outline_width,0,12)||!range(style.outline_opacity,0,100)||
               !valid_color(style.outline_color)||(i==0&&(px!=0||py!=0)))throw std::invalid_argument("Invalid group appearance");
            if(i>0){n.overlay_padding_x=px;n.overlay_padding_y=py;}
            if(style.outline_color=="-")style.outline_color="8FB8D9";
        }
        if(version>=5){
            if(!(input>>style.corner_radius>>n.font_weight)||(style.corner_radius!=-1&&!range(style.corner_radius,0,1000))||n.font_weight<0||n.font_weight>4)
                throw std::invalid_argument("Invalid radius or font weight");
        }
        if(version>=6&&(!(input>>style.separator_opacity)||!range(style.separator_opacity,0,100)))
            throw std::invalid_argument("Invalid separator opacity");
        if(version>=7){
            if(!(input>>n.padding_left>>n.padding_right>>n.padding_top>>n.padding_bottom>>n.min_width)||
               !range(n.padding_left,0,160)||!range(n.padding_right,0,160)||
               !range(n.padding_top,0,160)||!range(n.padding_bottom,0,160)||!range(n.min_width,0,240)||
               (n.min_width>0&&(n.group||is_graph(n.token)||is_icon(n.token)||is_indicator(n.token)||n.token=="separator"||n.token=="tdp.value")))
                throw std::invalid_argument("Invalid metric width or edge padding");
        }
        if(version>=8){
            int free;
            if(!(input>>free>>n.free_x>>n.free_y)||free<0||free>1||(free&&!n.group)||
                !range(n.free_x,-2000,2000)||!range(n.free_y,-2000,2000))
                throw std::invalid_argument("Invalid free placement");
            n.free=free!=0;
        }
        if(version>=11&&(!(input>>style.background_skew)||!range(style.background_skew,-20,20)||((i==0||!n.group)&&style.background_skew!=0)))
            throw std::invalid_argument("Invalid group background skew");
        if(version>=12&&(!(input>>n.font_family)||n.font_family<0||n.font_family>font_family_count||(n.font_family&&(n.group||is_graph(n.token)||is_icon(n.token)||is_indicator(n.token)||n.token=="separator"))))
            throw std::invalid_argument("Invalid metric font family");
        if(version>=13&&(!(input>>n.font_style)||n.font_style<0||n.font_style>2||(n.font_style&&(n.group||is_graph(n.token)||is_icon(n.token)||is_indicator(n.token)||n.token=="separator"))))
            throw std::invalid_argument("Invalid metric font style");
        if(version>=15){
            int flip_x=0,flip_y=0;
            if(!(input>>n.icon_rotation>>flip_x>>flip_y)||(n.icon_rotation!=0&&n.icon_rotation!=90&&n.icon_rotation!=180&&n.icon_rotation!=270)||
               flip_x<0||flip_x>1||flip_y<0||flip_y>1||((n.icon_rotation||flip_x||flip_y)&&(n.group||(!is_icon(n.token)&&n.token!="battery.time"))))
                throw std::invalid_argument("Invalid icon orientation");
            n.icon_flip_x=flip_x!=0;n.icon_flip_y=flip_y!=0;
        }
        if(is_indicator(n.token)){
            auto& gauge=n.indicator;int shape=0,rounded=0,count=0;
            if(n.group||version<9||!(input>>shape>>gauge.low>>gauge.high>>gauge.thickness>>rounded>>gauge.fill_opacity>>gauge.track_opacity>>gauge.track_color>>count)||
               shape<0||shape>(version>=10?5:3)||rounded<0||rounded>1||count<0||count>2)throw std::invalid_argument("Invalid indicator record");
            gauge.shape=static_cast<IndicatorShape>(shape);gauge.rounded=rounded!=0;
            for(int j=0;j<count;++j){double value;std::string color;if(!(input>>value>>color))throw std::invalid_argument("Invalid indicator threshold");gauge.thresholds.emplace_back(value,std::move(color));}
            if(is_segmented(gauge.shape)){
                std::string segments;
                if(!(input>>segments>>gauge.segment_gap)||segments.empty()||segments.size()>2||segments.find_first_not_of("0123456789")!=std::string::npos)
                    throw std::invalid_argument("Invalid segmented indicator record");
                gauge.segment_count=0;for(char digit:segments)gauge.segment_count=gauge.segment_count*10+(digit-'0');
            }
            if(version>=16){int count=0,reverse=0;if(!(input>>count>>reverse)||(count!=0&&count!=2&&count!=3)||reverse<0||reverse>1)throw std::invalid_argument("Invalid gradient record");gauge.gradient_reverse=reverse!=0;for(int j=0;j<count;++j){std::string color;if(!(input>>color))throw std::invalid_argument("Invalid gradient color");gauge.gradient_colors.push_back(std::move(color));}}
            if(!valid_indicator(gauge))throw std::invalid_argument("Invalid indicator settings");
        }
        if(version<6&&n.token=="separator")n.axis=Axis::Row;
        if(style.color=="-")style.color.clear();
        if(style.background=="-")style.background.clear();
        for(int j=0;j<children;++j){int child;if(!(input>>child)||child<0||child>=count)throw std::invalid_argument("Invalid child index");n.children.push_back(static_cast<size_t>(child));}
    }
    std::string trailing;if(input>>trailing)throw std::invalid_argument("Trailing layout data");
    // Structural/geometry validation runs before publishing, including hidden nodes.
    layout(doc.nodes,0,{1280,800},doc.anchor,doc.x,doc.y,24,[](const std::string&,float font){return Size{font,font};});
    return doc;
}
class Exchange {
    std::mutex mutex;
    std::shared_ptr<const Document> pending;
    std::uint64_t generation=0,consumed=0;
public:
    // Call from the loader. A rejected document never acquires the publication lock.
    void publish(const std::string& bytes){
        auto next=std::make_shared<const Document>(decode(bytes));
        std::lock_guard<std::mutex> guard(mutex);pending=std::move(next);++generation;
    }
    // Call only at a renderer frame boundary. Existing frames retain their snapshot.
    std::shared_ptr<const Document> take(){
        std::lock_guard<std::mutex> guard(mutex);
        if(consumed==generation)return {};
        consumed=generation;return pending;
    }
};
} // namespace claw_modular
