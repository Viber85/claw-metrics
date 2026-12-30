#include "claw_modular_transport.h"
#include <cassert>
#include <fstream>
#include <iterator>
#include <iostream>

using namespace claw_modular;
std::string read(const char* path) {
    std::ifstream file(path);
    return std::string((std::istreambuf_iterator<char>(file)), {});
}
void rejected(std::string bytes) {
    bool invalid=false;
    try{decode(bytes);}catch(const std::invalid_argument&){invalid=true;}
    assert(invalid);
}
void replace_last(std::string& data,const std::string& before,const std::string& after){
    const auto at=data.rfind(before);
    assert(at!=std::string::npos);
    data.replace(at,before.size(),after);
}
int main(int argc,char** argv){
    assert(argc==3||argc==4);
    const auto prior=read(argv[1]),bytes=read(argv[2]);
    assert(prior.find("CLAW_MODULAR_V9\n")==0&&bytes.find("CLAW_MODULAR_V10\n")==0);
    const auto v9=decode(prior),v10=decode(bytes);
    assert(v9.nodes.size()==2&&v10.nodes.size()==4);
    assert(v9.nodes[1].indicator.shape==IndicatorShape::Ring);
    assert(v10.nodes[1].indicator.shape==IndicatorShape::Ring);
    assert(v10.nodes[2].indicator.shape==IndicatorShape::Segmented&&v10.nodes[2].indicator.segment_count==12&&v10.nodes[2].indicator.segment_gap==3);
    assert(v10.nodes[3].indicator.shape==IndicatorShape::RadialSegments&&v10.nodes[3].indicator.segment_count==24&&v10.nodes[3].indicator.segment_gap==2.5);
    for(const char* bad:{"1 2.5\n","33 2.5\n","24.0 2.5\n","24 -1\n","24 25\n","24 nan\n","24\n"}){
        auto malformed=bytes;replace_last(malformed,"24 2.5\n",bad);rejected(malformed);
    }
    auto downgrade=bytes;replace_last(downgrade,"CLAW_MODULAR_V10","CLAW_MODULAR_V9");rejected(downgrade);
    auto unknown=bytes;replace_last(unknown,"CLAW_MODULAR_V10","CLAW_MODULAR_V12");rejected(unknown);
    if(argc==4){
        const auto v11=read(argv[3]);const auto skew=decode(v11);
        assert(v11.find("CLAW_MODULAR_V11\n")==0&&skew.nodes.size()==5);
        assert(skew.appearance[1].background_skew==-20&&skew.nodes[1].group);
        assert(skew.nodes[4].indicator.shape==IndicatorShape::RadialSegments&&skew.nodes[4].indicator.segment_count==24);
        for(const char* bad:{"-21","21","nan","-inf"}){
            auto malformed=v11;replace_last(malformed," -20 ",std::string(" ")+bad+" ");rejected(malformed);
        }
        auto downgrade=v11;replace_last(downgrade,"CLAW_MODULAR_V11","CLAW_MODULAR_V10");rejected(downgrade);
    }
    std::cout<<"PASS V9 backwards-compatible, V10 mixed shape and segment fields, malformed values rejected\n";
}
