// Optional telemetry observer for Intel XeSS-FG's public DX12 API.
// All untouched exports tail-forward to the original DLL by exact ordinal.
// No swapchain vtable mutation, no GPU resources, no timing injection.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <dxgi.h>
#include <cstdint>
#include <cstddef>
#include <cwchar>
#include "xess_observer.h"

namespace {
using namespace claw_xess;
using Result = std::int32_t;
using Context = void*;
constexpr Result missing = -1000;
HMODULE self = nullptr, original = nullptr;
INIT_ONCE api_once = INIT_ONCE_STATIC_INIT, relay_once = INIT_ONCE_STATIC_INIT,
          diagnostic_once = INIT_ONCE_STATIC_INIT;
SRWLOCK lock = SRWLOCK_INIT, diagnostic_lock = SRWLOCK_INIT;
Wire* relay = nullptr;
Diagnostic* diagnostic = nullptr;
HANDLE relay_owner = nullptr, diagnostic_owner = nullptr;
Context observed = nullptr;
IDXGISwapChain* chain = nullptr;
UINT previous_count = 0;
bool baseline = false, assigned_id = false, ambiguous = false;
std::uint32_t prior_enabled = 2;
constexpr GUID swapchain_iid = {0x310d36a0,0xd2e7,0x4c0a,{0xaa,0x04,0x6a,0x9d,0x23,0xb8,0x88,0x6a}};

// Do not open files or load another module from DllMain. Initialize on the
// first exported API call, after the loader lock has been released.
bool session_path(wchar_t (&path)[1024],wchar_t (&session)[14],bool diagnostics) {
    path[0]=L'Z';path[1]=L':';
    const auto len=GetEnvironmentVariableW(L"CLAW_XESS_FILE",path+2,1022);
    if(!len || len>=1022 || path[2]!=L'/')return false;
    const auto* basename=std::wcsrchr(path+2,L'/');
    if(!basename || std::wcslen(basename+1)!=13 || std::wcsncmp(basename+1,L"xess.",5))return false;
    for(auto* c=basename+6;*c;++c)if(!((*c>=L'0'&&*c<=L'9')||(*c>=L'A'&&*c<=L'Z')||(*c>=L'a'&&*c<=L'z')))return false;
    constexpr wchar_t directory[]=L"/claw-framegen";
    const auto dir_len=sizeof(directory)/sizeof(wchar_t)-1;
    if(basename-(path+2)<static_cast<std::ptrdiff_t>(dir_len) ||
       std::wcsncmp(basename-dir_len,directory,dir_len))return false;
    std::wcscpy(session,basename+1);
    for(auto* c=path+2;*c;++c)if(*c==L'/')*c=L'\\';
    if(diagnostics){
        if(std::wcslen(path)+5>=1024)return false;
        std::wcscat(path,L".diag");
    }
    return true;
}

HANDLE session_owner(const wchar_t* prefix,const wchar_t* session,DWORD& error){
    wchar_t owner[64]{};
    std::wcscpy(owner,prefix);std::wcscat(owner,session);
    SetLastError(0);
    auto handle=CreateMutexW(nullptr,FALSE,owner);
    error=GetLastError();
    if(!handle || error==ERROR_ALREADY_EXISTS){if(handle)CloseHandle(handle);return nullptr;}
    error=0;
    return handle;
}

template<class T> T* map_existing(const wchar_t* path,RelayState& state,DWORD& error){
    error=0;
    HANDLE file=CreateFileW(path,GENERIC_READ|GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_WRITE,
                          nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr);
    if(file==INVALID_HANDLE_VALUE){state=relay_open_failed;error=GetLastError();return nullptr;}
    T* result=nullptr;
    LARGE_INTEGER size{};
    if(!GetFileSizeEx(file,&size)){state=relay_bad_size;error=GetLastError();}
    else if(size.QuadPart!=sizeof(T))state=relay_bad_size;
    else {
        const HANDLE map=CreateFileMappingW(file,nullptr,PAGE_READWRITE,0,0,nullptr);
        if(!map){state=relay_map_failed;error=GetLastError();}
        else{
            result=static_cast<T*>(MapViewOfFile(map,FILE_MAP_WRITE,0,0,sizeof(T)));
            state=result?relay_ready:relay_view_failed;
            if(!result)error=GetLastError();
            CloseHandle(map);
        }
    }
    CloseHandle(file);
    return result;
}

BOOL CALLBACK open_diagnostic(PINIT_ONCE,PVOID,PVOID*) {
    wchar_t path[1024]{},session[14]{};
    if(!session_path(path,session,true))return TRUE;
    DWORD error=0;
    diagnostic_owner=session_owner(L"Local\\BetterOverlayXeSSDiag-",session,error);
    if(!diagnostic_owner)return TRUE;
    RelayState state=relay_waiting;
    diagnostic=map_existing<Diagnostic>(path,state,error);
    return TRUE;
}

template<class F> void update_diagnostic(F fn){
    InitOnceExecuteOnce(&diagnostic_once,open_diagnostic,nullptr,nullptr);
    if(!diagnostic)return;
    AcquireSRWLockExclusive(&diagnostic_lock);
    auto* guard=reinterpret_cast<volatile LONG*>(&diagnostic->guard);
    InterlockedIncrement(guard);
    diagnostic->marker=diagnostic_magic;
    fn(*diagnostic);
    InterlockedIncrement(guard);
    ReleaseSRWLockExclusive(&diagnostic_lock);
}
void call_diagnostic(unsigned ordinal){
    update_diagnostic([=](Diagnostic& d){increment(d.calls);d.last_ordinal=ordinal;});
}
void original_diagnostic(OriginalState state,DWORD error){
    update_diagnostic([=](Diagnostic& d){d.original_state=state;d.original_error=error;});
}

BOOL CALLBACK load_original(PINIT_ONCE, PVOID, PVOID*) {
    // Resolve the running observer from its code address rather than relying
    // exclusively on DllMain state. Always load the verified sibling by an
    // absolute path and allow its own directory to satisfy SDK dependencies.
    HMODULE module=nullptr;
    if(!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS|GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            reinterpret_cast<LPCWSTR>(&load_original),&module))module=self;
    if(!module){original_diagnostic(original_path_error,GetLastError());return TRUE;}
    wchar_t path[1024]{};
    auto length=GetModuleFileNameW(module,path,1024);
    if(!length || length>=1024){original_diagnostic(original_path_error,GetLastError());return TRUE;}
    const wchar_t* name=std::wcsrchr(path,L'\\');
    const wchar_t* slash=std::wcsrchr(path,L'/');
    if(slash&&(!name||slash>name))name=slash;
    constexpr wchar_t suffix[]=L".claw-original.dll";
    if(!name || _wcsicmp(name+1,L"libxess_fg.dll") || length<4 ||
       length-4+sizeof(suffix)/sizeof(wchar_t)>1024){
        original_diagnostic(original_path_error,ERROR_INVALID_NAME);return TRUE;
    }
    std::wmemcpy(path+length-4,suffix,sizeof(suffix)/sizeof(wchar_t));
    auto candidate=LoadLibraryExW(path,nullptr,LOAD_WITH_ALTERED_SEARCH_PATH);
    if(!candidate){original_diagnostic(original_load_failed,GetLastError());return TRUE;}
    if(candidate==module){
        FreeLibrary(candidate);original_diagnostic(original_wrong_module,ERROR_INVALID_HANDLE);return TRUE;
    }
    // The absolute-path load may never masquerade as the observer itself.
    if(!GetProcAddress(candidate,"xefgSwapChainSetPresentId") ||
       !GetProcAddress(candidate,"xefgSwapChainGetLastPresentStatus")){
        FreeLibrary(candidate);original_diagnostic(original_wrong_module,ERROR_PROC_NOT_FOUND);return TRUE;
    }
    original=candidate;
    original_diagnostic(original_loaded,0);
    return TRUE;
}
template<class F> F api(const char* name) {
    InitOnceExecuteOnce(&api_once, load_original, nullptr, nullptr);
    return original ? reinterpret_cast<F>(GetProcAddress(original,name)) : nullptr;
}

BOOL CALLBACK open_relay(PINIT_ONCE,PVOID,PVOID*) {
    wchar_t path[1024]{},session[14]{};
    RelayState state=relay_bad_env;
    DWORD error=0;
    if(session_path(path,session,false)){
        // A launcher path is shared by descendants. A session-local mutex
        // keeps independent Windows processes from writing the same ring.
        relay_owner=session_owner(L"Local\\BetterOverlayXeSS-",session,error);
        if(relay_owner)relay=map_existing<Wire>(path,state,error);
        else state=relay_owned;
    }
    update_diagnostic([=](Diagnostic& d){d.relay_state=state;d.relay_error=error;});
    return TRUE;
}
void publish(Status status){
    if(!relay)return;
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
    InterlockedIncrement(guard);relay->marker=0;relay->last=0;InterlockedIncrement(guard);
}
void drop_chain(){
    if(chain)chain->Release();
    chain=nullptr;observed=nullptr;baseline=false;assigned_id=false;prior_enabled=2;
    reset_wire();
}
void note_capture(CaptureReason reason,UINT delta=0,Status status={},Result sdk_return=0,
                  HRESULT count_result=0,bool rejected=false){
    update_diagnostic([=](Diagnostic& d){
        d.reason=reason;d.delta=delta;d.sdk_frames=status.frames;d.sdk_return=sdk_return;
        d.sdk_interpolation=status.result;d.sdk_enabled=status.enabled;d.count_result=count_result;
        if(reason==capture_accepted)increment(d.accepted);
        if(rejected)increment(d.rejected);
    });
}
void capture(Context ctx){
    // One observed context, one DXGI count delta, one valid SDK group. An
    // engine may re-use a Present ID, so the actual count delta, not the ID
    // change alone, prevents duplicate or invented events.
    if(!relay){note_capture(capture_no_relay);return;}
    if(ambiguous){note_capture(capture_ambiguous);return;}
    if(!chain){note_capture(capture_no_chain);return;}
    if(ctx!=observed){note_capture(capture_wrong_context);return;}
    UINT count=0;
    const HRESULT count_result=chain->GetLastPresentCount(&count);
    if(FAILED(count_result)){baseline=false;reset_wire();note_capture(capture_count_failed,0,{},0,count_result,true);return;}
    if(!baseline){previous_count=count;baseline=true;note_capture(capture_baseline);return;}
    const auto old=previous_count;
    previous_count=count;
    if(!assigned_id || count==old){note_capture(capture_no_present,count-old);return;}
    using Fn=Result(*)(Context,Status*);
    static const auto get=api<Fn>("xefgSwapChainGetLastPresentStatus");
    Status status{};
    const Result status_result=get?get(ctx,&status):missing;
    if(status_result!=0){reset_wire();note_capture(capture_status_failed,count-old,status,status_result,count_result,true);return;}
    if(!status_valid(status)){reset_wire();note_capture(capture_invalid_status,count-old,status,status_result,count_result,true);return;}
    if(!verified(old,count,status)){reset_wire();note_capture(capture_mismatch,count-old,status,status_result,count_result,true);return;}
    publish(status);
    note_capture(capture_accepted,count-old,status,status_result,count_result);
}
}
extern "C" BOOL WINAPI DllMain(HMODULE h,DWORD reason,LPVOID) {
    if(reason==DLL_PROCESS_ATTACH)self=h;
    else if(reason==DLL_PROCESS_DETACH){
        if(relay)UnmapViewOfFile(relay);
        if(relay_owner)CloseHandle(relay_owner);
        if(diagnostic)UnmapViewOfFile(diagnostic);
        if(diagnostic_owner)CloseHandle(diagnostic_owner);
    }
    return TRUE;
}
extern "C" FARPROC xess_resolve(unsigned ordinal){
    call_diagnostic(ordinal);
    InitOnceExecuteOnce(&api_once,load_original,nullptr,nullptr);
    return original?GetProcAddress(original,MAKEINTRESOURCEA(ordinal)):nullptr;
}
extern "C" std::int32_t observe_get_swapchain(Context ctx,REFIID iid,void** out){
    call_diagnostic(0);
    using Fn=Result(*)(Context,REFIID,void**);
    static const auto fn=api<Fn>("xefgSwapChainD3D12GetSwapChainPtr");
    const Result result=fn?fn(ctx,iid,out):missing;
    update_diagnostic([=](Diagnostic& d){increment(d.swapchain_calls);d.swapchain_result=result;});
    if(result<0 || !out || !*out){note_capture(capture_swapchain_failed);return result;}
    InitOnceExecuteOnce(&relay_once,open_relay,nullptr,nullptr);
    if(!relay){note_capture(capture_no_relay);return result;}
    // QueryInterface is the documented way to obtain the IDXGISwapChain base;
    // hold exactly one ordinary COM reference and release it before Destroy.
    IDXGISwapChain* next=nullptr;
    auto* unknown=static_cast<IUnknown*>(*out);
    const HRESULT queried=unknown->QueryInterface(swapchain_iid,reinterpret_cast<void**>(&next));
    if(FAILED(queried) || !next){note_capture(capture_query_failed,0,{},0,queried,true);return result;}
    AcquireSRWLockExclusive(&lock);
    if(ambiguous || (observed && observed!=ctx)){
        ambiguous=true;drop_chain();next->Release();note_capture(capture_ambiguous);
    }else{
        if(chain==next)next->Release();
        else{drop_chain();chain=next;observed=ctx;}
    }
    ReleaseSRWLockExclusive(&lock);
    return result;
}
extern "C" std::int32_t observe_present_id(Context ctx,std::uint32_t id){
    call_diagnostic(0);
    using Fn=Result(*)(Context,std::uint32_t);
    static const auto fn=api<Fn>("xefgSwapChainSetPresentId");
    if(!fn){update_diagnostic([](Diagnostic& d){increment(d.present_id_calls);d.present_id_result=missing;});return missing;}
    // Read last status before the application assigns the next present ID.
    // DXGI's delta must agree with the SDK's number of queued frames.
    AcquireSRWLockExclusive(&lock);
    capture(ctx);
    ReleaseSRWLockExclusive(&lock);
    const auto result=fn(ctx,id);
    AcquireSRWLockExclusive(&lock);
    if(ctx==observed){
        if(result>=0)assigned_id=true;
        else{baseline=false;assigned_id=false;reset_wire();}
    }
    ReleaseSRWLockExclusive(&lock);
    update_diagnostic([=](Diagnostic& d){increment(d.present_id_calls);d.present_id_result=result;});
    return result;
}
extern "C" std::int32_t observe_enabled(Context ctx,std::uint32_t enable){
    call_diagnostic(0);
    using Fn=Result(*)(Context,std::uint32_t);
    static const auto fn=api<Fn>("xefgSwapChainSetEnabled");
    const auto result=fn?fn(ctx,enable):missing;
    AcquireSRWLockExclusive(&lock);
    if(result>=0&&ctx==observed&&enable!=prior_enabled){prior_enabled=enable;baseline=false;assigned_id=false;reset_wire();note_capture(capture_enable_reset);}
    ReleaseSRWLockExclusive(&lock);
    update_diagnostic([=](Diagnostic& d){increment(d.enable_calls);d.enable_result=result;d.requested_enabled=enable;});
    return result;
}
extern "C" std::int32_t observe_destroy(Context ctx){
    call_diagnostic(0);
    using Fn=Result(*)(Context);
    static const auto fn=api<Fn>("xefgSwapChainDestroy");
    if(!fn)return missing;
    AcquireSRWLockExclusive(&lock);
    if(ctx==observed){drop_chain();note_capture(capture_destroyed);}
    ReleaseSRWLockExclusive(&lock);
    return fn(ctx);
}
