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

inline bool verified(std::uint32_t before, std::uint32_t after, Status status) {
    // Includes unsigned wrap, but rejects reset/jump, zero/test/no Present,
    // a stale/mismatched SDK status and impossible disabled interpolation.
    return status.enabled <= 1 && status.result >= 0 &&
           status.frames >= 1 && status.frames <= 4 &&
           after-before == status.frames && (status.enabled || status.frames == 1);
}
}
