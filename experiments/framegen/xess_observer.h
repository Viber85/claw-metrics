#pragma once
#include <cstdint>

// SDK status represents queued presents, not measured display times.
// One record is admitted only after the actual DXGI present counter confirms
// the previous SDK group's count. No generated timestamps are synthesized.
namespace claw_xess {
constexpr std::uint32_t magic = 0x31474658; // XFG1
constexpr unsigned capacity = 256;
struct Status { std::uint32_t frames; std::int32_t result; std::uint32_t enabled; };
struct Event {
    std::uint64_t at;
    std::uint64_t sequence;
    std::uint32_t count;
    std::uint32_t enabled;
};
struct Wire {
    std::uint32_t marker;
    std::uint32_t guard;
    std::uint64_t last;
    Event events[capacity];
};
static_assert(sizeof(Status) == 12);
static_assert(sizeof(Event) == 24);
static_assert(sizeof(Wire) == 6160);

// Independent, launcher-owned diagnostic mapping. A zero-filled diagnostic
// file means the DLL's exported entry points have not produced diagnostics;
// it is never an FPS sample. Counters saturate and carry no paths or metadata.
constexpr std::uint32_t diagnostic_magic = 0x31444758; // XGD1
// Keep these enums and the 96-byte wire in sync with framegen_setup.py.
enum OriginalState : std::uint32_t { original_waiting, original_loaded, original_path_error,
    original_load_failed, original_wrong_module };
enum RelayState : std::uint32_t { relay_waiting, relay_ready, relay_bad_env, relay_owned,
    relay_open_failed, relay_bad_size, relay_map_failed, relay_view_failed };
enum CaptureReason : std::uint32_t { capture_waiting, capture_no_relay, capture_ambiguous,
    capture_no_chain, capture_wrong_context, capture_count_failed, capture_baseline,
    capture_no_present, capture_status_failed, capture_mismatch, capture_invalid_status,
    capture_accepted, capture_enable_reset, capture_destroyed, capture_query_failed,
    capture_swapchain_failed };
struct Diagnostic {
    std::uint32_t marker, guard, calls, last_ordinal, original_state, original_error;
    std::uint32_t relay_state, relay_error, swapchain_calls; std::int32_t swapchain_result;
    std::uint32_t present_id_calls; std::int32_t present_id_result;
    std::uint32_t enable_calls; std::int32_t enable_result;
    std::uint32_t accepted, rejected, reason, delta, sdk_frames;
    std::int32_t sdk_return, sdk_interpolation; std::uint32_t sdk_enabled;
    std::int32_t count_result; std::uint32_t requested_enabled;
};
static_assert(sizeof(Diagnostic) == 96);
inline void increment(std::uint32_t& value){ if (value != UINT32_MAX) ++value; }
inline bool status_valid(Status status) {
    return status.enabled <= 1 && status.result >= 0 && status.frames >= 1 &&
           status.frames <= 4 && (status.enabled || status.frames == 1);
}
inline bool verified(std::uint32_t before, std::uint32_t after, Status status) {
    // Includes unsigned wrap, but rejects reset/jump, zero/test/no Present,
    // a stale/mismatched SDK status and impossible disabled interpolation.
    return status_valid(status) && after-before == status.frames;
}
}
