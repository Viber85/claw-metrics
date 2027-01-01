#include "../experiments/framegen/xess_observer.h"
#include <cassert>
#include <limits>
#include <iostream>

int main(){
    using namespace claw_xess;
    assert(verified(100,102,{2,0,1})); // one game + one generated
    assert(verified(100,104,{4,0,1}));
    assert(verified(100,101,{1,0,0}));
    assert(verified(100,101,{1,3,1})); // interpolation skipped, accepted group still known
    assert(!verified(100,100,{2,0,1})); // no Present or test, never duplicate
    assert(!verified(100,103,{2,0,1})); // multiple calls, stale status
    assert(!verified(100,102,{2,-7,1})); // SDK error
    assert(!verified(100,102,{2,0,0})); // disabled contradictory
    assert(!verified(100,102,{2,0,2}));
    assert(!verified(100,105,{5,0,1}));
    assert(!verified(100,0,{1,0,0})); // reset cannot masquerade as wrap
    assert(verified(std::numeric_limits<std::uint32_t>::max(),1,{2,0,1}));
    std::cout<<"XeSS accepted-group verification passed; no timestamp synthesis\n";
}
