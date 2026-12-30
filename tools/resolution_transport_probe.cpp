#include "claw_modular_transport.h"
#include <cassert>
#include <fstream>
#include <iterator>
#include <iostream>
using namespace claw_modular;
static Document read(const char* path){
 std::ifstream f(path);return decode(std::string((std::istreambuf_iterator<char>(f)),{}));
}
int main(int argc,char**argv){
 if(argc!=4)return 2;
 const auto legacy=read(argv[1]),authored=read(argv[2]),disabled=read(argv[3]);
 assert(legacy.auto_scale&&legacy.reference.w==1920&&legacy.reference.h==1200);
 assert(authored.auto_scale&&authored.reference.w==1280&&authored.reference.h==800);
 assert(!disabled.auto_scale&&disabled.reference.w==1280&&disabled.reference.h==800);
 assert(std::abs(resolution_scale({1280,800},legacy.reference)-2.f/3.f)<.00001f);
 assert(resolution_scale({1920,1200},authored.reference)==1.5f);
 assert(std::abs(resolution_scale({1920,1080},authored.reference)-1.35f)<.00001f);
 assert(resolution_scale({1280,800},disabled.reference,disabled.auto_scale)==1.f);
 assert(authored.nodes.size()==legacy.nodes.size()&&disabled.nodes.size()==authored.nodes.size());
 assert(authored.nodes[0].id==legacy.nodes[0].id);
 // Invalid flag and design dimensions must fail before publication.
 std::ifstream f(argv[2]);std::string bytes((std::istreambuf_iterator<char>(f)),{});
 auto pos=bytes.find("1 1280 800\n");assert(pos!=std::string::npos);
 for(const std::string bad:{"2 1280 800\n","1 0 800\n","1 1280 199\n","1 1280.5 800\n"}){
  std::string invalid=bytes;invalid.replace(pos,11,bad);
  bool rejected=false;try{decode(invalid);}catch(const std::invalid_argument&){rejected=true;}assert(rejected);
 }
 std::cout<<"PASS native legacy resolution defaults, V14 authored dimensions, explicit off, uniform aspect fit and invalid metadata\n";
}
