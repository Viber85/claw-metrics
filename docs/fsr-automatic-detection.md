# Automatic FSR compatibility detection

The Steam running-app lifecycle reports the game ID even when Quick Access is
closed. The backend checks it on launch (with bounded startup retries if
Proton has not loaded its modules yet), preferring actual same-user process
mappings and falling back to the identified Steam/Non-Steam installation.
Open **Advanced → Generated Frames** for status or to check again manually.

Detected library families:

- `amd_fidelityfx_framegeneration_dx12.dll`: split Frame Generation API.
- `amd_fidelityfx_dx12.dll`: combined DX12 API used by FSR 3.1, including
  Wuchang-style installs. A compatible export table is required.
- `amd_fidelityfx_upscaler_dx12.dll`: upscaling only, never modified.

AMD's SDK source confirms that the older combined DX12 library included
upscaling and frame interpolation, and that its five public API functions,
frame-generation configuration and presentation callback descriptors match the
ABI wrapped by our adapter. References (pinned SDK 1.1.3):

- [Build targets and linked providers](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/v1.1.3/ffx-api/CMakeLists.txt)
- [Public API entry points](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/v1.1.3/ffx-api/include/ffx_api/ffx_api.h)
- [Frame Generation callback and configuration descriptors](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/v1.1.3/ffx-api/include/ffx_api/ffx_framegeneration.h)
- [Resource layout](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/v1.1.3/ffx-api/include/ffx_api/ffx_api_types.h)
- [SDK 2.x split-library explanation](https://github.com/GPUOpen-LibrariesAndSDKs/FidelityFX-SDK/blob/main/Kits/FidelityFX/docs/getting-started/ffx-api.md)

The helper verifies the actual PE64 DLL's complete export surface and ordinal
bindings against the packaged adapter. Unknown exports, names or ordinals,
multiple possible FG targets, invalid files, or unrecognized prior Claw
adapter markers are not automatically installed over. The same adapter
resolves the appropriate original backup based on its loaded DLL basename;
there is no arbitrary renamed upscaler-only substitution.

**Detection never modifies a game.** The player explicitly enables generated
frame metrics or restores the original DLL; the change waits for the game to
close and retains its own original backup. Installed/loaded FSR libraries
alone do not prove that the game supports or currently uses frame generation.
Game FPS and Generated FPS only come from observed classified callbacks;
availability depends on the game using the supported callback API. Unavailable
data remains unavailable, never estimated from the FPS multiplier.

These checks cover PE parsing, synthetic combined/split/upscaler libraries,
same-user live mappings, bounded detection, explicit setup and restore,
ordinal mismatch and unsafe replacement refusal, and the mocked Decky UI.
The actual Wuchang binary/game on MSI Claw A8 has not been available for
hardware verification.
