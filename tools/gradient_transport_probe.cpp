#include "claw_modular_transport.h"
#include <cassert>
#include <fstream>
#include <iterator>
using namespace claw_modular;

int main(int argc,char** argv){
    assert(argc==2);
    std::ifstream input(argv[1]);
    const std::string bytes((std::istreambuf_iterator<char>(input)),{});
    const auto doc=decode(bytes);
    assert(doc.nodes.size()==4);
    assert(doc.reference.w==1280&&doc.reference.h==800&&doc.auto_scale);
    const auto& icon=doc.nodes[1];const auto& gauge=doc.nodes[2];const auto& solid=doc.nodes[3];
    assert(icon.token=="icon.cpu"&&icon.icon_rotation==90&&icon.icon_flip_x&&!icon.icon_flip_y);
    assert(gauge.indicator.shape==IndicatorShape::RadialSegments&&gauge.indicator.segment_count==12);
    assert(gauge.indicator.gradient_colors==(std::vector<std::string>{"FF0000","00FF00","0000FF"}));
    assert(gauge.indicator.gradient_reverse&&gauge.indicator.thresholds.size()==1);
    assert(solid.indicator.gradient_colors.empty());
    for(const auto& bad:{std::string("3 1 FF0000 00FF00 ZZZZZZ"),std::string("4 1 FF0000 00FF00 0000FF"),std::string("3 2 FF0000 00FF00 0000FF")}){
        std::string corrupt=bytes;const std::string valid="3 1 FF0000 00FF00 0000FF";
        const auto at=corrupt.find(valid);assert(at!=std::string::npos);corrupt.replace(at,valid.size(),bad);
        bool rejected=false;try{decode(corrupt);}catch(const std::invalid_argument&){rejected=true;}assert(rejected);
    }
}
