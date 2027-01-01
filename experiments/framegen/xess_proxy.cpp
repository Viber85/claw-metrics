// Optional telemetry observer for Intel XeSS-FG's public DX12 API.
// All untouched exports tail-forward to the original DLL by exact ordinal.
// No swapchain vtable mutation, no GPU resources, no timing injection.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <dxgi.h>
#include <cstdint>
#include <cwchar>
#include "xess_observer.h"

namespace {
using namespace claw_xess;
using Result = std::int32_t;
using Context = void*;
constexpr Result missing = -1000;
HMODULE self = nullptr, original = nullptr;
INIT_ONCE api_once = INIT_ONCE_STATIC_INIT, relay_once = INIT_ONCE_STATIC_INIT;
SRWLOCK lock = SRWLOCK_INIT;
Wire* relay = nullptr;
HANDLE relay_owner = nullptr;
Context observed = nullptr;
IDXGISwapChain* chain = nullptr;
UINT previous_count = 0;
bool baseline = false, distinct_id = false, ambiguous = false;
std::uint32_t prior_id = 0, prior_enabled = 2;
constexpr GUID swapchain_iid = {0x310d36a0,0xd2e7,0x4c0a,{0xaa,0x04,0x6a,0x9d,0x23,0xb8,0x88,0x6a}};

BOOL CALLBACK load_original(PINIT_ONCE, PVOID, PVOID*) {
    wchar_t path[1024]{};
    auto length = GetModuleFileNameW(self, path, 1024);
    if (!length || length == 1024) return TRUE;
    wchar_t* name = std::wcsrchr(path, L'\\');
    if (!name || _wcsicmp(name+1, L"libxess_fg.dll")) return TRUE;
    constexpr wchar_t suffix[] = L".claw-original.dll";
    if (length < 4 || length-4+sizeof(suffix)/sizeof(wchar_t)>1024) return TRUE;
    std::wmemcpy(path+length-4,suffix,sizeof(suffix)/sizeof(wchar_t));
    original=LoadLibraryW(path);
    return TRUE;
}
template<class F> F api(const char* name) {
    InitOnceExecuteOnce(&api_once, load_original, nullptr, nullptr);
    return original ? reinterpret_cast<F>(GetProcAddress(original,name)) : nullptr;
}

BOOL CALLBACK open_relay(PINIT_ONCE, PVOID, PVOID*) {
    wchar_t path[1024] = L"Z:";
    const auto len=GetEnvironmentVariableW(L"CLAW_XESS_FILE",path+2,1022);
    if (!len || len>=1022 || path[2]!=L'/') return TRUE;
    // A launcher path is shared by descendants. A session-local mutex keeps
    // two independent Windows processes from writing the same ring.
    const auto* basename=std::wcsrchr(path+2,L'/');
    if(!basename || std::wcslen(basename+1)!=13 || std::wcsncmp(basename+1,L"xess.",5))return TRUE;
    wchar_t owner[64]=L"Local\\BetterOverlayXeSS-";
    std::wcscat(owner,basename+1);
    relay_owner=CreateMutexW(nullptr,FALSE,owner);
    if(!relay_owner || GetLastError()==ERROR_ALREADY_EXISTS) {
        if(relay_owner)CloseHandle(relay_owner);
        relay_owner=nullptr;
        return TRUE;
    }
    for (auto* c=path+2;*c;++c) if (*c==L'/') *c=L'\\';
    HANDLE file=CreateFileW(path,GENERIC_READ|GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_WRITE,
                          nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr);
    if(file==INVALID_HANDLE_VALUE) return TRUE;
    LARGE_INTEGER size{};
    if(GetFileSizeEx(file,&size) && size.QuadPart==sizeof(Wire)){
        const HANDLE map=CreateFileMappingW(file,nullptr,PAGE_READWRITE,0,0,nullptr);
        if(map){
            relay=static_cast<Wire*>(MapViewOfFile(map,FILE_MAP_WRITE,0,0,sizeof(Wire)));
            CloseHandle(map);
        }
    }
    CloseHandle(file);
    return TRUE;
}
void publish(Status status) {
    if (!relay) return;
    FILETIME clock;
    GetSystemTimePreciseAsFileTime(&clock);
    const auto ticks=(std::uint64_t(clock.dwHighDateTime)<<32)|clock.dwLowDateTime;
    constexpr std::uint64_t epoch=116444736000000000ULL;
    auto* guard=reinterpret_cast<volatile LONG*>(&relay->guard);
    InterlockedIncrement(guard);
    relay->marker=magic;
    const auto seq=relay->last;
    relay->events[seq%capacity]={(ticks-epoch)*100,seq+1,status.frames,status.enabled};
    relay->last=seq+1;
    InterlockedIncrement(guard);
}
void reset_wire(){
    if(!relay)return;
    auto* guard=reinterpret_cast<volatile LONG*>(&relay->guard);
    InterlockedIncrement(guard); relay->marker=0;relay->last=0;InterlockedIncrement(guard);
}
void drop_chain(){
    if(chain) chain->Release();
    chain=nullptr;observed=nullptr;baseline=false;distinct_id=false;prior_enabled=2;
    reset_wire();
}
void capture(Context ctx,std::uint32_t next_id) {
    // Only the context whose public swapchain pointer was observed; do not
    // conflate multiple swapchains or count SetPresentId twice.
    if(!relay || ambiguous || !chain || ctx!=observed) return;
    UINT count=0;
    if(FAILED(chain->GetLastPresentCount(&count))) { baseline=false;reset_wire();return; }
    if(!baseline){previous_count=count;baseline=true;return;}
    if(!distinct_id || next_id==prior_id) return;
    using Fn=Result(*)(Context,Status*);
    static const auto get=api<Fn>("xefgSwapChainGetLastPresentStatus");
    Status status{};
    const auto old=previous_count;
    previous_count=count;
    if(get && get(ctx,&status)==0 && verified(old,count,status)) publish(status);
    else if(count!=old) reset_wire(); // skipped/ambiguous groups cannot bias counts
}
}
extern "C" BOOL WINAPI DllMain(HMODULE h,DWORD reason,LPVOID) {
    if(reason==DLL_PROCESS_ATTACH)self=h;
    else if(reason==DLL_PROCESS_DETACH) {if(relay) UnmapViewOfFile(relay);if(relay_owner) CloseHandle(relay_owner);}
    return TRUE;
}
extern "C" FARPROC xess_resolve(unsigned ordinal){
    InitOnceExecuteOnce(&api_once,load_original,nullptr,nullptr);
    return original ? GetProcAddress(original,MAKEINTRESOURCEA(ordinal)) : nullptr;
}
extern "C" std::int32_t observe_get_swapchain(Context ctx,REFIID iid,void** out){
    using Fn=Result(*)(Context,REFIID,void**);
    static const auto fn=api<Fn>("xefgSwapChainD3D12GetSwapChainPtr");
    if(!fn)return missing;
    const auto result=fn(ctx,iid,out);
    if(result!=0 || !out || !*out) return result;
    InitOnceExecuteOnce(&relay_once,open_relay,nullptr,nullptr);
    if(!relay)return result;
    // QueryInterface is the documented way to obtain the IDXGISwapChain base;
    // hold exactly one ordinary COM reference and release it before Destroy.
    IDXGISwapChain* next=nullptr;
    auto* unknown=static_cast<IUnknown*>(*out);
    if(FAILED(unknown->QueryInterface(swapchain_iid,reinterpret_cast<void**>(&next))) || !next) return result;
    AcquireSRWLockExclusive(&lock);
    if(ambiguous || (observed && observed!=ctx)) {
        ambiguous=true;drop_chain();next->Release();
    } else {
        if(chain==next) next->Release();
        else {drop_chain();chain=next;observed=ctx;}
    }
    ReleaseSRWLockExclusive(&lock);
    return result;
}
extern "C" std::int32_t observe_present_id(Context ctx,std::uint32_t id){
    using Fn=Result(*)(Context,std::uint32_t);
    static const auto fn=api<Fn>("xefgSwapChainSetPresentId");
    if(!fn)return missing;
    // Read last status before the application assigns the next present ID.
    // DXGI's delta must agree with the SDK's number of queued frames.
    AcquireSRWLockExclusive(&lock);
    capture(ctx,id);
    ReleaseSRWLockExclusive(&lock);
    const auto result=fn(ctx,id);
    AcquireSRWLockExclusive(&lock);
    if(ctx==observed){
        if(result==0){prior_id=id;distinct_id=true;}
        else{baseline=false;distinct_id=false;reset_wire();}
    }
    ReleaseSRWLockExclusive(&lock);
    return result;
}
extern "C" std::int32_t observe_enabled(Context ctx,std::uint32_t enable){
    using Fn=Result(*)(Context,std::uint32_t);
    static const auto fn=api<Fn>("xefgSwapChainSetEnabled");
    if(!fn)return missing;
    const auto result=fn(ctx,enable);
    AcquireSRWLockExclusive(&lock);
    if(result==0&&ctx==observed&&enable!=prior_enabled){prior_enabled=enable;baseline=false;distinct_id=false;reset_wire();}
    ReleaseSRWLockExclusive(&lock);
    return result;
}
extern "C" std::int32_t observe_destroy(Context ctx){
    using Fn=Result(*)(Context);
    static const auto fn=api<Fn>("xefgSwapChainDestroy");
    if(!fn)return missing;
    AcquireSRWLockExclusive(&lock);
    if(ctx==observed)drop_chain();
    ReleaseSRWLockExclusive(&lock);
    return fn(ctx);
}
