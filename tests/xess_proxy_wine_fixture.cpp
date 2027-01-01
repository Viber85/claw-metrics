// Optional real PE-loader smoke fixture. Build as a tiny mock Intel DLL with
// -DBUILD_ORIGINAL and as a separate consumer without that define. No GPU.
#define WIN32_LEAN_AND_MEAN
#define CINTERFACE
#define COBJMACROS
#include <windows.h>
#include <dxgi.h>
#include <cassert>
#include <cstdio>
#include "../experiments/framegen/xess_observer.h"
using namespace claw_xess;
constexpr GUID fixture_iid={0x310d36a0,0xd2e7,0x4c0a,{0xaa,0x04,0x6a,0x9d,0x23,0xb8,0x88,0x6a}};
#ifdef BUILD_ORIGINAL
namespace {
UINT count=100;
UINT enabled=1;
ULONG refs=1;
IDXGISwapChain chain{};
IDXGISwapChainVtbl table{};
HRESULT STDMETHODCALLTYPE query(IDXGISwapChain* object,REFIID,void** out){if(!out)return E_POINTER;*out=object;++refs;return S_OK;}
ULONG STDMETHODCALLTYPE addref(IDXGISwapChain*){return ++refs;}
ULONG STDMETHODCALLTYPE release(IDXGISwapChain*){return --refs;}
HRESULT STDMETHODCALLTYPE present(IDXGISwapChain*,UINT,UINT){count+=enabled?2:1;return S_OK;}
HRESULT STDMETHODCALLTYPE get_count(IDXGISwapChain*,UINT* out){*out=count;return S_OK;}
}
extern "C" int fixture_ordinal(){return 4242;}
extern "C" std::int32_t xefgSwapChainD3D12GetSwapChainPtr(void*,REFIID,void** out){
    table.QueryInterface=query;table.AddRef=addref;table.Release=release;
    table.Present=present;table.GetLastPresentCount=get_count;chain.lpVtbl=&table;
    *out=&chain;return 0;
}
extern "C" std::int32_t xefgSwapChainSetPresentId(void*,UINT){return 0;}
extern "C" std::int32_t xefgSwapChainGetLastPresentStatus(void*,Status* s){*s={enabled?2U:1U,0,enabled};return 0;}
extern "C" std::int32_t xefgSwapChainSetEnabled(void*,UINT n){enabled=n;return 0;}
extern "C" std::int32_t xefgSwapChainDestroy(void*){return 0;}
#else
int main(int argc,char** argv){
    if(argc!=3)return 1;
    const bool expect_load_failure=argv[2][0]=='L';
    const bool expect_original_failure=argv[2][0]=='O';
    HMODULE dll=LoadLibraryA(argv[1]);
    if(expect_load_failure){
        if(dll){std::printf("Unexpected old adapter loaded\n");return 2;}
        std::printf("Old PE dependency load failure: %lu\n",(unsigned long)GetLastError());
        return GetLastError()==ERROR_MOD_NOT_FOUND?0:3;
    }
    if(!dll){std::printf("Load failed: %lu\n",(unsigned long)GetLastError());return 4;}
    auto ordinal=reinterpret_cast<int(*)()>(GetProcAddress(dll,MAKEINTRESOURCEA(1)));
    assert(ordinal);
    if(expect_original_failure){assert(ordinal()==-1000);return 0;}
    assert(ordinal()==4242);
    assert(GetModuleHandleW(L"libxess_fg.claw-original.dll"));
    auto get=reinterpret_cast<std::int32_t(*)(void*,REFIID,void**)>(GetProcAddress(dll,"xefgSwapChainD3D12GetSwapChainPtr"));
    auto set=reinterpret_cast<std::int32_t(*)(void*,UINT)>(GetProcAddress(dll,"xefgSwapChainSetPresentId"));
    auto enable=reinterpret_cast<std::int32_t(*)(void*,UINT)>(GetProcAddress(dll,"xefgSwapChainSetEnabled"));
    assert(get&&set&&enable);
    auto context=reinterpret_cast<void*>(1);
    IDXGISwapChain* swapchain=nullptr;
    assert(!get(context,fixture_iid,reinterpret_cast<void**>(&swapchain))&&swapchain);
    assert(!enable(context,1));
    assert(!set(context,7)); // baseline
    assert(!IDXGISwapChain_Present(swapchain,0,0));
    assert(!set(context,7)); // actual count delta verifies group even when ID repeats
    assert(!set(context,7)); // duplicate call with no Present does not create an event
    assert(!IDXGISwapChain_Present(swapchain,0,0));
    assert(!IDXGISwapChain_Present(swapchain,0,0));
    assert(!set(context,8)); // delta 4, SDK group 2 -> reject/reset
    for(UINT i=0;i<42;++i){
        assert(!IDXGISwapChain_Present(swapchain,0,0));
        assert(!set(context,9+i));
        Sleep(10);
    }
    std::printf("Actual PE forwarding and mock DXGI/SDK groups succeeded\n");
    return 0;
}
#endif
