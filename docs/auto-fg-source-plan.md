# Auto FG Source (detection implemented; measurement roadmap)

Treat availability, activation, measurement and selection as separate states. The existing v0.4.21 internal FSR adapter detects candidates automatically, but installing/replacing a DLL is explicitly approved per game while closed; never automate that modification merely because a game is detected.

* Internal FSR: use the existing classified callback/relay, checked app and process identity, freshness, and real classified events. Confirm active only from telemetry rather than a DLL's presence.
* MAKO (including MAKO's LSFG model): read the installed renderer's existing runtime status records, validating ownership, pid/start ticks, game identity, freshness and applied (not just requested) state/model. A loaded layer is not proof of active interpolation. Status is not measured frame telemetry. Prefer an upstream supported per-frame timestamp/counter interface; otherwise use independently verified instrumentation at the source and output boundaries. Do not copy upstream code or alter game DLLs.
* Standalone LSFG-VK: discover its loaded layer, app/session and effective runtime status. Layer presence alone means detected, not active. The official v2.1 docs report MangoHud Next output-inclusive FPS support, but real/generated separation and correct frametimes are still outstanding. Claw's bundled MangoHud 0.8.1 needs separate verified instrumentation. Do not compute generated frame metrics from requested multiplier.
* Auto selection defaults on, with manual source override. Select only a fresh verified source belonging to the active app/session; when multiple FG mechanisms run, report that explicitly rather than combining unrelated counters. Clear history when source/session changes. Unknown or stale measurement -> "--"; confirmed zero only if instrumentation proves generation is inactive. Display source/status in QAM. Game/Generated/Output FPS and generated-only graph consume the same measured source contract. Avoid extra Vulkan injection unless required and compatible; preserve performance and provide opt-out.

Acceptance: internal FSR toggled on/off (Wuchang and Clair Obscur have already passed on Ivo's MSI Claw A8), MAKO FG and MAKO's LSFG model on/off, standalone LSFG-VK active and configured-but-inactive, actual counts and timing vs source/output, game switches, stale/reused PID, missing plugin, concurrent FG sources and fallback. Test on hardware with Vulkan layer ordering and multiple refresh rates; do not claim support from mock telemetry alone.

References:
- https://github.com/eugeniosegala/MAKO/blob/main/plugin/docs/BACKEND-ARCHITECTURE.md
- https://github.com/eugeniosegala/MAKO/blob/main/plugin/py_modules/mako_plugin/runtime_state.py
- https://github.com/eugeniosegala/MAKO/blob/main/engine/docs/LAYER-CHAINING.md
- https://lsfg-vk.dev/docs/troubleshooting/performance-overlays/

## v0.4.22: external source detection (read-only)

The plugin now checks the running application's same-user processes every six
seconds, using the existing game-report lifecycle even if QAM is closed. It
recognizes standalone LSFG-VK 1.x (`liblsfg-vk.so`) and 2.x
(`liblsfg-vk-layer.so`, including `.x86.so`) via executable mappings. A
configured environment or installed library alone is insufficient. Standalone
status is **detected**, not confirmed active.

MAKO's `libmako-render.so` mapping and atomic schema-5 records provide the
applied backend and status; the record's filename, PID, start ticks, same-user
ownership, role, timestamp and held publisher lock are checked. MAKO only
publishes changes rather than a periodic heartbeat, so the exact live
process and held lifetime lock keep unchanged status valid; stale unlocked
records, recycled PIDs and unassociated Flatpak-namespace records cannot
confirm activation. The plugin recognizes MAKO's bundled model and LSFG
3.1/4.0 running inside MAKO as distinct from the standalone layer. Unknown,
transitioning or conflicting status remains unverified. It never writes
MAKO configuration, alters game DLLs or creates inferred frame telemetry.

QAM shows active/inactive/loaded status and measurement limits. A loaded
standalone layer, or multiple potential providers, is not proof of actual
concurrent generation. Existing internal adapter installation remains
explicit, and existing internal classified FPS/frametime metrics are unchanged.
External generated FPS and graph measurement require a later verified
instrumentation integration. This release's automatic detection does not
estimate external generated frames from a multiplier.

Sources:
- https://git.lsfg-vk.dev/lsfg-vk-archive/tree/CMakeLists.txt?h=v1.0.0
- https://git.lsfg-vk.dev/lsfg-vk/tree/lsfg-vk-layer/CMakeLists.txt
- https://github.com/eugeniosegala/MAKO/blob/main/engine/mako-render/src/runtime_status.cpp
- https://github.com/eugeniosegala/MAKO/blob/main/engine/mako-common/src/configuration/config.cpp
- https://github.com/eugeniosegala/MAKO/blob/main/engine/docs/RUNTIME-TRANSITIONS.md#context-records
