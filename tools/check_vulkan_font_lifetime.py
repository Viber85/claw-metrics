"""Reproduce the double-destroy using the actual pinned Vulkan teardown body.

Vulkan calls are mocked to check ownership, not GPU behavior. The test
extracts the production shutdown_swapchain_font after patching upstream.
"""
import argparse
from pathlib import Path
import subprocess
import tempfile

HARNESS = r'''
#include <cassert>
#include <cstdlib>
#include <cstdio>
#include <set>
#include <cstddef>
using Handle = unsigned long;
constexpr Handle VK_NULL_HANDLE = 0;
std::set<Handle> alive;
Handle counter=0;
Handle create(){auto id=++counter;alive.insert(id);return id;}
void release(Handle,Handle h,const void*){
   if(h==VK_NULL_HANDLE)return;
   if(alive.erase(h)!=1){std::fprintf(stderr,"DOUBLE DESTROY %lu\n",h);std::exit(42);}
}
struct device_data {
 Handle device=1;
 struct { decltype(&release) DestroyImageView=release, DestroyImage=release, FreeMemory=release, DestroyBuffer=release; } vtable;
};
struct swapchain_data {
 device_data* device;
 Handle font_image_view=0,font_image=0,font_mem=0,upload_font_buffer=0,upload_font_buffer_mem=0;
 bool font_uploaded=false;
};
void allocate_atlas(swapchain_data& s){
 s.font_image=create();s.font_image_view=create();s.font_mem=create();
}
void upload(swapchain_data& s){
 s.upload_font_buffer=create();s.upload_font_buffer_mem=create();s.font_uploaded=true;
}
'''
MAIN = r'''
int main(){
 device_data d;swapchain_data s{&d};
 allocate_atlas(s);upload(s); // visible native frame before Advanced lease
 shutdown_swapchain_font(&s);allocate_atlas(s); // first font/layout switch
 // No native vertices while Advanced is drawing, so no font upload occurs.
 shutdown_swapchain_font(&s);allocate_atlas(s); // second switch
 for(int i=0;i<24;i++){shutdown_swapchain_font(&s);allocate_atlas(s);}
 // Native fallback later returns, using a completely fresh upload allocation.
 upload(s);shutdown_swapchain_font(&s);
 if(!alive.empty())return 43;
 // Shutdown after an already-released atlas is a safe no-op.
 shutdown_swapchain_font(&s);
 if(s.font_uploaded||s.font_image||s.font_image_view||s.font_mem||s.upload_font_buffer||s.upload_font_buffer_mem)return 44;
 std::puts("PASS repeated Advanced font swaps without native upload, fallback upload, double teardown; no duplicate Vulkan destruction");
}
'''

def run(source, baseline=False):
    code = source.read_text()
    start = code.index('static void shutdown_swapchain_font(struct swapchain_data *data)\n{')
    end = code.index('\n}', start)+2
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'fixture.cpp'; binary=Path(d)/'fixture'
        path.write_text(HARNESS+code[start:end]+MAIN)
        subprocess.run(['g++','-std=c++17','-Wall','-Wextra','-Werror',str(path),'-o',str(binary)],check=True)
        result=subprocess.run([str(binary)],capture_output=True,text=True,timeout=10)
        if baseline:
            assert result.returncode==42 and 'DOUBLE DESTROY' in result.stderr, result
            print('BASELINE REPRODUCED: '+result.stderr.strip())
        else:
            assert result.returncode==0,result
            print(result.stdout.strip())

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('--baseline',action='store_true')
    a=p.parse_args();run(a.source,a.baseline)
