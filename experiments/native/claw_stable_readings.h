#pragma once
#include <string>
#include <map>
namespace claw_modular {
// Match src/modular/stable-readings.ts. These authored sample widths infer
// whether a legacy free-layout sibling was intentionally overlapping.
inline std::string free_reading_envelope(const std::string& token,const std::string& value,bool sample){
    static const std::map<std::string,std::pair<const char*,const char*>> refs={
        {"fps.value",{"84","888"}},
        {"fps.ms",{"11.9 ms","88.8 ms"}},
        {"fps.average",{"AVG 81","AVG 888"}},
        {"fps.low1",{"1% LOW 62","1% LOW 888"}},
        {"fps.game",{"GAME 42","GAME 888"}},
        {"fps.generated",{"FG 42","FG 888"}},
        {"fps.output",{"OUT 84","OUT 888"}},
        {"cpu.load",{"36%","888%"}},
        {"cpu.temp",{"54°C","888°C"}},
        {"cpu.clock",{"3500 MHz","8888 MHz"}},
        {"cpu.power",{"8.6 W","88.8 W"}},
        {"gpu.load",{"72%","888%"}},
        {"gpu.temp",{"52°C","888°C"}},
        {"gpu.clock",{"1750 MHz","8888 MHz"}},
        {"gpu.power",{"12.4 W","88.8 W"}},
        {"gpu.junction",{"68°C","888°C"}},
        {"gpu.fan",{"2800 RPM","8888 RPM"}},
        {"gpu.voltage",{"850 mV","8888 mV"}},
        {"ram.value",{"12.6 GiB","88.8 GiB"}},
        {"ram.game",{"GAME 3.2 GiB","GAME 88.8 GiB"}},
        {"ram.swap",{"SWAP 0.4 GiB","SWAP 88.8 GiB"}},
        {"vram.value",{"7.4 GiB","88.8 GiB"}},
        {"vram.temp",{"58°C","888°C"}},
        {"vram.clock",{"900 MHz","8888 MHz"}},
        {"battery.value",{"79%","888%"}},
        {"battery.time",{"02:15","88:88"}},
        {"battery.power",{"DRAW 27 W","DRAW 88 W"}},
        {"tdp.value",{"28 W","88 W"}},
        {"tdp.reading",{"28 W","88 W"}},
        {"time.value",{"22:15","88:88"}},
    };
    const auto found=refs.find(token);if(found==refs.end())return value;
    std::string result=sample?found->second.first:found->second.second;
    const auto unit=result.find("°C");
    if(unit!=std::string::npos&&value.find("°F")!=std::string::npos)result.replace(unit,3,"°F");
    if(token=="gpu.fan"&&value.find("% FAN")!=std::string::npos)result=sample?"72% FAN":"888% FAN";
    if(token=="battery.power"){
        auto end=value.find_first_of("0123456789-");
        auto label=value.substr(0,end);
        while(!label.empty()&&label.back()==' ')label.pop_back();
        if(!label.empty()&&label!="--")result.replace(0,4,label);
    }
    return result;
}
inline bool stable_reading(const std::string& token){return free_reading_envelope(token,"__unmapped__",false)!="__unmapped__";}
}
