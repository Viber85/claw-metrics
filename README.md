# BetterOverlay

## v0.4.39 — Five font families and wider Reading picker

- Add Chakra Petch, Kanit, Red Hat Display, Atkinson Hyperlegible Next and Urbanist, each with four genuine weights in normal and italic (40 new faces). Use them globally or per text element; the same offline font assets power the editor, Advanced and native renderers.
- Reading opens in a wider, full-screen editor workspace with readable categories, larger targets, search, responsive scroll and keyboard/controller focus. Existing overlay settings, stored designs and native IDs remain compatible.
- Physical device testing remains necessary. Restart any running game before testing the rebuilt native renderer.

## v0.4.38 — XeSS queued FPS continuity

- Retain the last verified XeSS queued rate for up to 1.5 seconds during a known transient interruption of the same authenticated session; the measurement timestamp does not advance and no graph points are invented.
- Stop holding immediately on FG disable, session/identity change, failed attribution or a competing provider. The ordinary FPS counter is unchanged. Existing observer installations remain supported.
- Physical device testing remains necessary.

## v0.4.37 — Grouped Reading picker and Btrfs-aware XeSS detection

- Reading picker: eight categories, all 40 readings, global search, illustrative preview values and responsive touch/controller navigation.
- XeSS observer verification handles Btrfs subvolume versus superblock device identifiers while requiring the mapped process, full session identity and fresh SDK telemetry. No inferred display timings.
- Existing overlays, launcher and optional observer installations remain compatible. Physical game validation is still required.

## v0.4.36 — Selective style copying and XeSS detection

- Copy and paste compatible appearance settings across individual elements; select which properties to copy without changing metric identity, placement, size or content.
- Group style copying supports text appearance in addition to existing background and outline settings.
- Improved experimental XeSS FG runtime evidence and diagnostics; queued SDK counts are not physical display timing. Real on-device FPS display still needs validation.


## v0.4.35 — Decky identity and editor improvements

The Decky manifest name is now **BetterOverlay**. Existing Claw Metrics installations require a one-time migration: close games, back up `~/.config/ClawMetrics/`, uninstall Claw Metrics in Decky, then use Decky Developer → Install Plugin from URL with the branded ZIP. Do not install both identities simultaneously. Saved presets, overlay JSON files, settings, launch scripts and FG registries use the unchanged legacy configuration directory. Older updaters receive the legacy-identity compatibility ZIP, whose interface offers a migration path to the branded package. Both ZIPs use the identical source and assets, with separately compiled Decky manifest/RPC identities. Subsequent BetterOverlay updates use the branded asset.

- Editor preview uses triple-digit FPS; shared size controls replace duplicate graph/indicator/icon controls. Single-element alignment, equal-gap distribution and position-preserving group moves.
- Frametime and Generated Frame Graph support configurable gradients.
- Improved experimental XeSS FG observer initialization and diagnostics; genuine per-device runtime validation is still required.

## v0.4.34 — BetterOverlay

The former Claw Metrics now has a new display name, the approved 03C vector wordmark and standalone icon and a reorganized Decky QAM: Overlay, My overlays and Setup. Existing overlays, layout/editor files, launch options and in-place updates retain their original compatibility identifiers. **Upgrade existing installations normally**; do not uninstall or rename the old plugin directory. Decky Loader uses the legacy `Claw Metrics` manifest identity for safe replacement, and older installers use the `ClawMetrics-v*.zip` alias. The branded and compatibility downloads contain the same tested package. Existing data remains under `~/.config/ClawMetrics/`.

### XeSS Frame Generation (experimental on Proton)

- In a running game's QAM, open **Setup → Advanced → Generated Frames**.
  XeSS Super Resolution and XeSS FG library detection are distinct. A loaded
  DLL does not establish that upscaling or frame generation is active.
- **Check XeSS FG compatibility** identifies the game's library. Optional
  **Install XeSS FG telemetry observer** is explicit, reversible and waits
  for the game to close; it accepts only exact Intel SDK 2.1.0, 2.1.1 and
  3.0.2 DLL hashes and matching export names and ordinals.
  **Restore original Intel XeSS FG DLL** reverses the installation.
  Unknown or ambiguous versions remain unchanged.
- Launch again using the existing BetterOverlay launch command and toggle
  XeSS FG in the game. Add Game FPS, Generated FPS, Output FPS and Generated
  Frame Graph in the Advanced editor. SDK/DXGI-corroborated counts are queued
  frames, not proof of actual display or individual generated-frame timing.
  The graph uses generated FPS history (FPS axis), not fabricated frametimes.
  When only the library is detected, the optional user-selected Game/Output
  FPS basis and nominal multiplier 2–4 yield explicitly marked estimates.
  The app will not merge multiple FG providers or override verified FSR.
- Cross-compilation, exact PE exports, synthetic observer/rate and UI tests
  are automated. Physical Proton game compatibility is still experimental.
  Test offline/single-player first; do not install observers in games whose
  anti-cheat or integrity policy disallows DLL replacement.


## v0.4.33 — Multi-selection and precise grouping

- Select multiple metrics to add them to an existing group or create a new group while preserving their layout.
- Select a group on the canvas by its Layers name; the arrow independently expands/collapses it.
- Shared Move and Scale handles with optional Lock proportions, for a multi-object selection.
- Between outer objects distribution uses measured outer edges, including negative child offsets, preserving the true outer anchors.

Older updaters may show test.163.

## v0.4.32 — Live overlay switching stability

Fix Vulkan font resource ownership when loading different saved overlays
while Advanced is rendering. Consecutive atlas reloads without a native
draw/upload cannot destroy the same staging resources twice. Repeated
teardown and three live saved-overlay changes are tested with actual Vulkan
telemetry and native fallback. No layout or style format changes.
Restart the game after installing so the updated native libraries are loaded.
Older updaters may show test.162.

## v0.4.31 — Equal spacing between fixed outer objects

In Align → Distribute spacing, Between outer objects is now the default.
Select at least three sibling objects. The leftmost/rightmost or
topmost/bottommost objects remain fixed and the interior objects receive
equal edge-to-edge gaps, accounting for their measured widths/heights.
Only selected objects move; the other axis, dimensions and layer order
remain unchanged. Insufficient space is reported without moving anything.
Fixed gap retains numeric spacing and the optional Key object.
Older updaters may show test.161.

## v0.4.30 — Metric text width and key-object distribution

Edit → Style offers Text width (Reserved or Fit to content) and
Text alignment (Left, Center or Right) for text metrics. Existing overlays
retain the original reading reservation and inherited alignment by default.
Fit to content follows the actual reading, so the width can change with
the data; explicit padding, minimum width and text dimensions still apply.
These optional text treatments are rendered by Advanced, while Native
retains its legacy fallback.

In Align, select a Key object when distributing horizontal or vertical
spacing. Its position stays unchanged and only the other selected objects
are distributed in order from that anchor using the given gap. Select
objects inside the same parent. The existing no-key mode is retained. Older updaters may show test.160.

## v0.4.29 — Bazzite library and thumbnail hotfix

The desktop home alias (e.g. /home/claw → /var/home/claw on Bazzite)
is verified and resolved before creating the overlay/template library.
Symbolic links inside the library path remain blocked. Folder errors now
include an actionable reason. Existing settings and styles are retained.

Template and My Overlays editor cards keep the Decky focus button in a
separate 44px header above the actual thumbnail so an opaque Steam button
cannot conceal the preview. The named header is the single touch and
controller focus target. Older updaters may show test.159.

## v0.4.28 — Overlay library, template folders and gaming previews

Overlay editor → New → Templates separates horizontal and vertical previews.
The local template folders are created under the desktop user's
`~/.config/ClawMetrics/templates/horizontal/` and
`~/.config/ClawMetrics/templates/vertical/`. Copy portable Claw Metrics JSON
files to the corresponding folder, then open the gallery or press Refresh.
Existing factory templates remain available. Invalid files are skipped with
a status notice rather than applying or executing their contents. Single-file
Import JSON remains available through the overlay actions menu.

Saved My Overlays styles have individual JSON files under
`~/.config/ClawMetrics/overlays/`; existing named styles are migrated safely,
and settings retain the compatible style slots. Back up these files and
`settings.json` before manually changing them.

The group layer icon is a folder, the FPS icon is the selected segmented
tachometer (both renderers), and Cyberpunk, Fantasy, Racing replace the
Landscape preview. Dark, Light and Checkerboard remain. The three backgrounds
are original generated gameplay-inspired artwork, not actual game screenshots;
the images are only used by the preview, not injected into games.
Older updaters may show test.158.

## v0.4.27 — Text transform, touch canvas and layers

In Free Layout, text metrics and custom text can be stretched independently
in width and height with existing size controls and the canvas scale handle.
Lock proportions preserves the aspect ratio. The Advanced renderer supports
deformation, including gradient and outline, without altering the readings.
Pinch to zoom (up to 500%) and pan with two fingers; these gestures change
only the editor view, not the overlay. Existing zoom buttons and Fit to view remain.

Layers show distinct group rows, child counts, expandable groups, indentation
and tree connectors with independent elements retaining their stacking order.
Controller Move mode supports D-pad positioning and layer reordering. The
editor uses more vertical space and smaller controller hints. Duplicate
Add to group and Scale element buttons are removed; Data → Move to group,
the existing controls, and controller shortcuts remain.
Older updaters may show test.157.

## v0.4.26 — Touch gradients, text outlines and Free Layout

Gradient preview handles have larger touch hit areas, direct center, angle
and scale editing, and an independent aspect handle for Radial and Diamond.
Move, Rotate, Size/Sweep and Shape gestures work across the preview. Precise
numeric controls remain available. Edit → Style adds advanced background
gradients to groups, advanced text gradients for metric text, and true
glyph outlines for metrics and custom text (color and width, independent of
the element box outline). The Advanced renderer draws the artwork; existing
Native solid-color fallbacks remain available. Group opacity, corner radius,
skew and style copying work with gradients.

Free Layout is the only editing mode. Previously saved structured layouts
remain readable and are converted in the editable draft, preserving placement.
Existing overlays are not destructively overwritten during install.
Older updaters may show test.156.

## v0.4.25 — Advanced gradients, unified shapes and Color Picker

Custom Shapes now expose **Corner radius** for rectangles, triangles and
sharp path corners, **Skew** independently of rotation for useful shapes and
custom text, and **Line cap** (Flat/Round). New elements no longer need
separate Rounded Rectangle or Slanted presets. Existing saved shapes retain
their appearance; their legacy geometry remains editable.

Choose Gradient in Edit → Style and open the gradient editor. Five types
(Linear, Radial, Angle, Reflected, Diamond) support up to 16 independent color
and opacity stops each, move/insert/delete, midpoint, angle, scale, offsets,
reverse, repeat, smooth/linear interpolation and optional dithering. The
preview has direct gradient handles and precise numeric controls, with
built-in and locally saved custom presets. Done commits the gradient as one
layout edit; Cancel leaves the element unchanged. Custom shapes have
independent fill and stroke gradients; custom text and graphic indicators
support advanced gradients. Indicator thresholds still override gradients.
Legacy simple gradients are preserved until explicitly edited. Advanced
artwork gradients use a bounded cache; native indicators retain their
two-color fallback and the native artwork placeholder is unchanged.

The shared Color Picker now offers a touchable HSV field, hue bar, exact
HEX/RGB/HSV input, previous/new swatches, copy/paste, preview and local saved
and recent colors. Opacity remains a separate setting. Existing saved
RGB colors are represented exactly and not changed just by opening the picker.
Older updaters may show test.155.

## v0.4.24 — Custom shapes, text and vector editor

Under **Elements → Add element → Custom**, choose rectangle, rounded rectangle,
ellipse, triangle, line, slanted shape, Pen Tool or custom text. Shapes support
solid/gradient/no fill, opacity, outline, rotation and independent X/Y and size.
Text has its own content, chosen font, font size, weight/style, alignment,
letter spacing and opacity. Shapes and text are ordinary groupable elements.
**Edit → Edit nodes** converts a primitive to a vector path; Pen creates open or
closed paths. Drag/insert/delete vertices, choose corner/smooth/symmetric types,
drag Bézier handles or bend a segment. Snap and its configurable grid are
independent from grid visibility. Undo/redo in the path editor are local until
Done; normal layout undo then sees a single geometry change. Free-layout layer
lists show front to back; Arrange via Edit → More can move siblings directly
to the front or back. Custom artwork is Advanced-only. Native reserves a
transparent placeholder (height limited to its existing 240 px transport
range); existing readings remain usable. Existing overlays are not migrated
or replaced on install. The estimated FG graph no longer shows an intrusive
caption; its accessible unit remains FPS, estimated numeric readings retain ~.

Older updaters may show test.154.

## v0.4.23 — External FG estimates and automatic graph

**Generated Frames → Estimate external FG** (Advanced only, off by default)
stores a per-game and provider choice of whether the ordinary FPS counter is
measuring game or output FPS. In Fixed MAKO mode the applied nominal factor is
read from live status. Standalone LSFG-VK uses an explicitly selected
configuration/profile when identifiable, or the user's Fixed factor otherwise.
Because a loaded LSFG layer is not proof of generation, enabling estimates
asserts that the selected Fixed profile is running. Adaptive and Partitioned
MAKO are not estimated. Derived FPS values have a visible `~` prefix; actual
internal FSR classification always wins and sources are never summed.

The existing **Frame Gen graph** automatically chooses measured generated-frame
intervals when available; otherwise it shows estimated FG FPS
history from fresh measured-counter samples. No estimated frametimes are
fabricated. Fixed range has separate Maximum (ms) and Estimated max (FPS)
settings; the estimated history is samples, not individual frames. Native
fallback retains only its measured telemetry. Original MAKO and LSFG binaries
and game files remain unchanged. Older updaters may show test.153.

## v0.4.22 — Generated-only graph and external FG detection

The Frame Gen graph now shows measured intervals between consecutive generated
frames only. Advanced shares all graph presentation controls with the normal
graph, including style, thickness, history, smoothing, range and target line.
When classified telemetry is unavailable, the graph shows `--` rather than
estimated data. Existing layout element IDs and settings are preserved.

Automatic read-only detection recognizes MAKO and standalone LSFG-VK alongside
internal FSR. External source recognition does not itself measure generated
frames; unavailable measurements remain unavailable rather than being inferred
from multipliers. Older updaters may show test.152.

## v0.4.21 — Multi-element movement, frametime graph controls and FSR detection

**Edit → Size & position:** select multiple Free Layout groups and individual
readings, icons, separators or indicators, then move them with exact X/Y pixel
controls. Negative coordinates are supported. Relative spacing and group
membership are retained, and one position edit is one undo step. Align and
spacing distribution also accept eligible sibling elements.

**Edit → Style:** individual frametime and generated-frame graph presentation
controls for the Advanced renderer: line thickness, history length, vertical
scale, smoothing and optional target line. Existing layouts retain their
appearance unless edited; new graph templates use a more legible default.
The Native fallback continues to draw the original graph presentation.

**Generated Frames:** automatic read-only compatibility checks recognize the
split AMD frame-generation library and legacy combined FidelityFX DX12 library.
Installing or restoring the telemetry adapter still requires a deliberate
per-game action while the game is closed. Detection is not proof that frame
generation is enabled; classified metrics require actual observed frame data.

The release publishes only the exact tested candidate ZIP. Older updaters may
show test.151.

## v0.4.20 — Nine new editable overlay templates

Apex (without generated-frame metrics), Ivory, Ghost Rail, Caliber, Spectrum,
Whisper, Racing Stripe, Wave and Orbits join the existing templates. Each uses
real readings, editable groups, bundled fonts, icons and graphical indicators.
The editor shows a preview of every template before opening it. Saved overlays
also show individual sample previews in the main Decky quick-access menu.
Existing saved designs and the three previous templates are retained.

The release publishes the exact ZIP from a fully successful candidate test run.
Older updaters may show test.150.

## v0.4.19 — Saved overlay previews and styling

**My overlays** shows individual previews with sample readings, without applying
the saved design or contacting telemetry. Variable readings keep adequate
space as FPS reaches three digits or utilization reaches 100%.

The AC-connected status uses a monoline outline plug. **Edit → Style** supports
individual icon rotation and mirroring, and graphical indicators can use solid
colors or configurable gradients. Older updaters may show test.149.

## v0.4.18 — Resolution-aware overlay scaling and new templates

**Templates:** Signal Strip and Pulse place all telemetry in one horizontal row;
Precision Column is a compact vertical layout. Each template uses the bundled
fonts, metric icons and live indicators; all elements remain independently
editable. Blank overlays and personal saved designs are still available.

**Auto scale to resolution** is enabled by default. Turn it off in Overlay
settings to keep fixed pixel sizes. The overlay's geometry and typography are
scaled uniformly relative to the design reference (1280 × 800 for new templates;
1920 × 1200 fallback for legacy layouts without reference metadata) so proportions
do not change when the target resolution changes. Native follows the render surface; Advanced
follows the Steam UI composition viewport. Older updaters may show test.148.

## v0.4.17 — Precise layout and proportional scaling

Free Layout supports negative element X/Y coordinates and graphical dimensions
as small as one pixel. Move to group is under **Edit → Data**; existing metrics
can be moved to another group. The **Overlay → Position** controls remain
separate from the anchor picker. Editor canvas zoom reaches 500% independently
of in-game sizing.

Proportional scaling of the complete overlay preserves positions, spacing and
relative sizes of its nested groups and metrics. Existing saved layouts retain
their appearance until edited. Older updaters may show test.147 for this package.

## v0.4.0 — Graphite editor

Quick Access shows the overlay switch, backend status and a schematic preview with
sample readings. Use the three dots for JSON import/export or previous design,
and **Position** to move an active design. **Advanced → Diagnostics** includes
renderer checks. Launch commands are unchanged.

**Open editor** shows the design alongside collapsible sections. Focus a metric
to highlight it on the canvas. Metric icons retain their category colors. Use
the grip or Y on a row to reorder, then Done to confirm or B to cancel. A dot
indicates unapplied changes. Cycle through Landscape, Dark, Light and Grid for
contrast checks. The preview background never changes the in-game background.
Inter is bundled for the UI under the OFL (assets/INTER-OFL.txt).
Older updaters may show test.130 for the same package.

## v0.3.0-rc.9 — Fullscreen Overlay Editor

Choose **Open Editor** in Quick Access. **New** starts a template or blank draft.
**Metrics** lets you show, hide and reorder groups, or open a group to edit its
readings. Use **Layout** for the complete tree. Click a preview reading to edit it.
**Save style** stores a draft without activating it. **Apply layout** activates it.
The preview uses sample sensor values and a bundled landscape. Zoom and Fit to
view only affect the preview. Quick Access retains **Position** for live adjustments.

The previous renderer remains available internally for existing profiles until
a draft is applied. Your existing launch command stays the same. Older updaters
may display test.129 for this package.

## v0.3.0-rc.8 — Live editable overlay positioning

The existing Layout → Position controls now work with overlays created in the
Layout Builder. All eight anchors and X/Y offsets update the active document,
so reopening the editor reflects the same position. Moving the overlay does
not change its metrics, group structure or styling. Classic HUD settings and
saved style slots remain independent. Existing launch options are unchanged.

Older updaters may show `test.128` and report `0.3.0-rc.8` after installation.

## v0.3.0-rc.7 — Vulkan overlay for 32-bit games

Includes the modified Vulkan overlay for both 32-bit and 64-bit game processes.
This adds the missing renderer for 32-bit games using DXVK, including Red Faction
Guerrilla Re-Mars-tered. After installing, fully close and restart the game with
the existing Claw Metrics launch command.

**Advanced → Diagnostics → Check game renderer** now inspects the current game
and reports its 32-bit and 64-bit processes. A mapped library confirms loading.
The diagnostic does not claim that the HUD was drawn.

OpenGL injection continues to use the bundled 64-bit OpenGL renderer.
Older updaters may show `test.127` and report `0.3.0-rc.7` after installation.

## v0.3.0-rc.6 — More efficient settings saves

Rapid Layout and Background slider changes update the displayed value immediately
and save the latest value in short batches. The backend skips identical settings,
renderer configs and manifests. It still recreates missing files. The existing
Layout Builder Apply and Save Style actions keep their save order.

Older updater versions may show `test.126` during the update and report
`0.3.0-rc.6` after installation.

## v0.3.0-rc.5 — Check Frame Generation for the current game

1. Start a Steam or Non-Steam game. In Decky, open **Claw Metrics → Advanced →
   Generated Frames** and select **Check current game compatibility**.
2. If compatible FSR DX12 files are found, select **Enable generated frame
   metrics** and exit the game. Claw Metrics installs the adapter after exit.
3. Launch the game again with FSR Frame Generation enabled. Classic shows
   **Game FPS** and **Generated FPS** for the configured game. In Layout Builder
   add those metrics where you want them.

The check looks for the actual FSR module loaded by the game, with a fallback
to the Steam game files. If a launcher-based shortcut cannot be identified,
enable FSR Frame Generation inside the game and check again. Claw Metrics adds
its overlay command where Steam Launch Options can be updated safely.
If Steam does not accept the update, Activation shows the overlay command.

Use **Restore original AMD DLL** on the same card to reverse setup. The game
must be closed before its DLL can be changed. Older updater versions may show
`test.125` during the update and report `0.3.0-rc.5` after installation.

## v0.3.0-rc.1 — Frame Generation metrics

Use **Metrics → FPS** to enable **Game FPS**, **Generated FPS**, and **Output FPS**
in Classic, and **Metrics → Frametime → Frame Gen graph** for the original two-line graph.

In the current development build the Frame Gen graph shows only the measured interval between consecutive generated frames, with the same per-element style and presentation controls as the normal frametime graph in Advanced. When generated telemetry is absent, it shows `--` rather than estimated data.
In **Layout Builder**, add any of the four readings as independent elements.
Existing FPS and frametime readings are still available.

**Output** measures successful Vulkan present submissions. **Game** and **FG**
measure the rendered and interpolated frames identified by the FidelityFX UI
composition callback. The two frametime series share a two-second time axis.
They are measured at their respective software boundaries, so short-window
Game + FG readings may differ slightly from Output. The compositor can still
drop submissions before display. When a game provides no classification, the
HUD shows `--` for Game and FG and draws only the Output series.

The DX12 FidelityFX adapter forwards calls to the original AMD DLL and
observes its presentation callback. Automatic setup and restore have automated
coverage. Actual SteamOS game telemetry still needs on-device testing. XeSS
and DLSS require their own telemetry sources.

## v0.2.4-test.121 — Minimum reading width and four-sided padding

In the Layout Builder, **Appearance** offers separate left, right, top and bottom padding for the overlay, groups and individual elements. Each side starts from the corresponding saved X or Y padding when opening older layouts. Text readings also have **Minimum width** in pixels. A value of zero uses automatic sizing. To keep nearby metrics stationary as CPU Load changes digit count, set a width that fits the largest reading with the current font and scale. The reading can expand if it needs more space. Padding is applied outside the minimum text width.

These controls are shared by the plugin and DevLab. Restart any running game after installing to load the updated MangoHud renderer.

## v0.2.4-test.120 — Apply imported layouts with separate TDP elements

The native MangoHud renderer now accepts separate TDP label and reading elements. Opening a DevLab layout with a combined TDP element can split it in the editor, so the updated reader accepts both layouts that have already been saved with split TDP and older JSON exports. Restart a running game once after installing to load the updated renderer.

## v0.2.4-test.119 — Fix saved editor styles not appearing in running games

When a game started with Classic active, the native MangoHud layer did not register the modular layout file. Later saving an editor style and choosing **Apply layout** updated Decky configuration and the saved design, but the already-running game still used its old classic overlay. This looked like Apply had loaded an unrelated style.

The experimental native renderer now registers the modular layout source at game launch even when Classic is active. The backend writes a separate atomically updated `modular.layout.enabled` switch only for **Apply/layout-mode changes**. The native background worker watches the switch and the document every 250 ms; the render thread reads only an atomic bool and the immutable layout. **Save style** continues to persist a named draft without modifying the currently active renderer. Toggling Classic again hides the custom renderer without losing its layout.

**Important:** On installing test.119, fully restart the running game **once** so it loads the upgraded native library. Subsequent Apply actions can activate the saved design in a running game using the modified Claw Metrics renderer; if the game is using stock MangoHud or another launch command, this feature cannot control it. Sensor availability may still depend on initial game configuration.

## v0.2.4-test.118 — Practical zoom and one-click duplication

The Layout Builder starts with **100% zoom**, which has the exact same visual scale as the previous release's maximum 100%; the new scale range is **100–200%** in 10% increments. This is preview-only and does not change any saved metric size or overlay position.

Use **Duplicate reading** to copy a selected metric with its font, color, scale, X/Y padding, outline and other settings. Use **Duplicate group** to clone an entire group, including all nested readings/groups and their settings. The duplicate is inserted immediately after the original and becomes selected. Clones use independent IDs, preserve existing saved styles through Apply or Save style, support Undo/Redo, and respect the 96-element cap.

## v0.2.4-test.117 — SteamOS safe-area fix for the editor

In Game Mode, the SteamOS status bar can overlay the top of a routed Decky plugin page. The Builder now receives a **56 px top-only safe inset** from its SteamOS route. This inset is applied **inside the existing fixed-height page**, keeping Save style, Apply layout, and Cancel fixed at the previous bottom position and preventing top-preview clipping. The separate DevLab/browser Builder uses zero additional inset. No overlay anchor positions, zoom, per-element padding, styling, or stored layout coordinates are changed.

## v0.2.4-test.116 — Conditional preview scrolling and separate TDP controls

Preview content now matches the actual scaled overlay bounds rather than always allocating the entire 1280×800 virtual screen. It uses a small 10 px UI-only gutter. Scrollbars appear only when required; left, center and right anchors are represented relative to visible preview edges.

TDP is now represented by a group with **TDP label** and **TDP reading** elements, each with its own color, font weight, scale and padding controls. Legacy combined `tdp.value` is preserved for existing exports and automatically split into two nodes when opened in the Builder. Existing classic TDP color/font preferences remain the defaults for the new nodes.

## v0.2.4-test.115 — Compact scrollable preview

The horizontal Layout Builder preview is shorter so the property editor has more vertical room. The preview shows the scaled game screen inside a separate 24 px UI safety margin; this margin is **not part of the overlay design**. Oversized screens can be inspected by scrolling in both axes with touch/pointer, scrollbars or arrow keys when the preview is focused. The editor's sticky footer and the test.114 Cancel-with-unsaved-changes guard are retained. Verify on the handheld that the top preview remains fully visible.

## v0.2.4-test.114 — Editor viewport, Cancel safety and tight readings

The routed Builder now reserves 80 px of the Steam/Decky viewport for platform navigation and fits the remaining space without clipping its footer. The preview height is reduced slightly to preserve property controls on the handheld. Scroll stays inside the preview and layout panels.

Cancel and the gamepad B shortcut check whether the draft differs from the original layout/appearance. If unchanged, they exit immediately. If edited, a dialog offers **Apply layout**, **Discard changes**, or **Keep editing**. Saving a named style is independent of applying the live overlay.

Individual readings use explicit X/Y padding only. Their hidden width reservation now follows the **current digit count**, using the widest zero/eight font shapes, instead of reserving three-digit temperatures or oversized RAM placeholders. Same-length readings remain stable; crossing a digit-count boundary expands naturally. Browser preview and native ImGui apply the same rule. Device confirmation remains required.

## v0.2.4-test.113 — JSON import file picker

**Import JSON** now opens Decky's file picker in file-selection mode with folders visible for navigation and a `.json` filter. Enter folders, then choose a JSON design file. Accidentally confirming a folder shows a helpful message rather than sending the folder path to the backend. Canceling the picker is silent. Import still opens a draft preview and does not overwrite the current layout until **Apply layout**.

The fix is limited to the plugin's picker. It does not change the shared Builder, native renderer, existing settings or DevLab design format. Frontend regression tests cover picker arguments, invalid folder selections and cancellation; SteamOS/Bazzite controller focus still requires device testing.

## Portable overlay designs (test.110)

Build a design in the browser DevLab, then use **Export JSON**. Transfer `claw-overlay-design.json` to the handheld. In Decky open Claw Metrics → Layout builder → **Import JSON**, choose the file, inspect the editor preview, then choose **Apply layout**. Cancel keeps the current design. **Previous design** restores the appearance saved before your last committed layout or appearance change. **Export design JSON** exports the device design for further browser editing; the plugin displays its absolute file path.

`claw-overlay-design` version 1 includes layout groups and readings, per-element spacing and font/color overrides, global font size/weight, colors, graph style, labels, units, background and opacity. It excludes telemetry, device paths, launch commands, style slots and operational settings. Imported defaults are explicit so designs render consistently across devices. Legacy `claw-modular-layout` v1 imports keep the device appearance. Files are limited to 1 MiB; unknown schemas/versions and invalid known fields are rejected before application.

The DevLab uses `src/modular/Builder.tsx` and `Hud.tsx`, with browser adapters under `devlab/`. Run `npm install`, `npm run build:devlab`; serve `devlab/public/`. Use Apply layout to save a browser draft, or Export JSON to save and download. Preview readings are simulated. Browser and fixture checks do not confirm SteamOS controller focus or live game injection.

# Claw Metrics v0.2.4-test.109 — Group corners and individual font weights

### Selected font families

Open **Overlay → Typography → Font family** (or **Colors & Font → Global**). In addition to the original Barlow Semi Condensed and Claw Sans, the following offline families are available: Anybody Condensed, Georama Condensed, Archivo Condensed, Tomorrow, Victor Mono, Quantico, Bai Jamjuree, Science Gothic, Chakra Petch, Kanit, Red Hat Display, Atkinson Hyperlegible Next and Urbanist. The selection applies to the whole overlay; individual groups and elements retain independent weight overrides.

Light, Regular, SemiBold and Bold are real font cuts. Quantico offers only Regular and Bold, so its Light and SemiBold selections use those available faces respectively. Twelve selected families supply true italics; Science Gothic uses its designer-supplied −10° variable slant. Barlow's established normal faces and existing layouts are unchanged. Font settings are included in saved styles and portable designs; the game runtime only installs/loads the selected family/style. Font assets are generated from the pinned Google Fonts revision with the included OFL licenses. No runtime network access is required.

Select a group in the editor and open **Appearance → Corner radius** to choose 0–1000 px, including a pill shape. Its background and outline follow the same curve. Overlay retains its existing global Corner radius control.

**Style → Background skew (°)** tilts only the selected group’s background and border from −20° to +20°. Text, icons, gauges and graphs remain upright; group positioning, snapping, resizing and selection use the original rectangular box. The default 0° restores the original appearance. This is included in Copy/Paste Style and portable overlay designs, and works in both renderers. The root overlay remains a rectangular canvas; allow a little extra side padding or spacing for skewed group edges near the screen boundary. Nonzero skew uses the V11 native transport; older documents keep their previous V6–V10 representation.

**Appearance → Font weight** applies to a group or individual text reading: Automatic, Light, Regular, Semibold or Bold. An individual override wins over its group; the nearest group override wins over plugin token/global settings. Automatic restores inheritance. Duplicate instances of one metric can use different font weights. These choices use the bundled font; the control explains when that font is disabled. Graphs and separators do not display an ineffective font control.

Both options persist through Undo/Redo, Apply, JSON export/import and saved styles shared with the main menu. Existing layouts retain automatic font styling and their native group corner defaults. Native transport V5 retains readers for V1–V4. Restart the game after installing. Tests include mixed-font browser/ImGui geometry, rounded group fills/outlines and actual glyph UVs for independent duplicate readings. Handheld appearance/controller navigation still need device confirmation.

# Claw Metrics v0.2.4-test.108 — Preview/native padding parity

The editor preview now measures the bundled fonts using the same ascent/descent scale as ImGui, rather than the CSS em square. This fixes padded RAM/VRAM cards appearing equal to CPU/GPU cards in the editor but wider after Apply. Kerning and ligatures are disabled in the preview to match native glyph advances. Tight FPS SVG bounds follow the same scale. Both renderers reserve the larger eight/zero digit reference (zero is wider in Barlow), keeping card widths stable when live clocks or memory readings change. The preview uses the maximum of those references and live text, and no longer add the browser’s inherited inline line height to padded metrics.

A real Chrome/ImGui geometry check covers 24 layouts with padding on memory readings, four font weights, three font sizes, nested element scales and normal/superscript units. Existing styles keep their stored padding values. If a style was aligned using the old inaccurate preview, reopen it and adjust that padding once using the corrected preview. Native layout settings retain their meaning. Handheld appearance still requires device confirmation.

# Claw Metrics v0.2.4-test.107 — Editor groups and controller navigation

Group names in the editor's **Elements** tree are automatically bold; child readings use regular weight. This only changes the editor tree typography.

The editor now registers Steam navigation rows and columns for its panels and controls. Left/right can move between Elements and the properties panel, and between controls in a row; up/down moves within each column. Both preview orientations and the Save style form use the same navigation hierarchy. Up/down moves between Zoom and Layout controls so the native zoom slider can keep using left/right to change its value. Sliders and dropdowns retain their native controller handling. Mock tests verify the component hierarchy and selection behavior; actual controller navigation and QAM stability still need handheld confirmation.

# Claw Metrics v0.2.4-test.100 — Graph color override and size controls

Frametime graphs in the editor now hide **Element scale** because their dimensions use **Graph width** and **Graph height**. **Graph color** is retained through Apply and saved styles and now takes priority over the plugin graph palette in the native renderer, including fills and layered styles. **Use plugin color** restores inheritance. Existing saved overrides are honored without recreating the layout.

# Claw Metrics v0.2.4-test.99 — Save styles inside the editor

The editor footer now has **Save style** with **New style** and existing named slots shared with Colors & Fonts. Saves include the current draft layout and appearance. They do not close the editor or publish live renderer files; Cancel keeps an explicitly saved style and Apply activates the current layout. Enter in name fields stays local instead of dismissing the fullscreen editor. Includes snapshot, save/retry, persistence and modal-event regressions; handheld keyboard/controller confirmation remains necessary.

# Claw Metrics v0.2.4-test.98 — Independent TDP label and value styles

**Colors & Fonts → TDP** now provides separate **Label** and **Value (W)** controls. Each has its own color and font weight; the unit follows the value. The original token IDs and saved overrides are retained. Classic horizontal/vertical HUDs draw separate text items. Existing modular TDP elements keep their layout and use independently styled title/value runs; explicit editor node colors retain priority.

# Claw Metrics v0.2.4-test.97 — Classic superscript label alignment

Superscript units now keep category labels and metric numbers on their normal baseline. Only the smaller unit uses a raised baseline; toggling it does not change row height. Keeps the spacing fixes from test.96. CI compares real glyph geometry in both unit modes and at FPS 100/200%; handheld appearance still needs confirmation.

## v0.2.4-test.96 — Classic spacing and FPS summary alignment

Classic horizontal readings now use equal-width digit cells for the digits actually displayed. Oversized placeholders no longer insert invisible extra digits between metrics. Fixed-fit table columns preserve the configured internal and group gaps; the outside background retains its largest measured width until settings or styles change. AVG and 1% LOW use the same vertical centering as CPU/GPU, including an enlarged main FPS number. Existing fonts, colors, units, padding and saved settings are retained.

## v0.2.4-test.95 — Classic HUD overlay options

The classic Horizontal and Vertical HUDs now expose **Superscript units** under **Layout → Size & appearance**, **Horizontal / Vertical group spacing** under **Layout → Spacing**, and **Center left / Center right** under **Layout → Position**. These use the existing classic renderer without a Layout Builder document. Horizontal group spacing adds space between table groups independently of internal value gaps and column padding. Existing settings keep a zero additional gap. Center anchors follow the measured HUD height; Y=0 centers vertically, negative Y moves up and positive Y moves down. Custom renderer controls are disabled when the native bundle is unavailable. Normal and superscript readings retain per-token fonts, colors and text outlines.

## v0.2.4-test.94 — Center left and Center right

In **Layout builder → Position on screen → Anchor**, choose **Center left** or **Center right** to center the overlay vertically against either screen edge. Horizontal offset sets the inward margin. Vertical offset from center accepts negative (up) and positive (down) values; selecting a center anchor from a top/bottom anchor starts at zero. Centering follows the measured overlay height when fonts, groups or layout change. Existing six anchor IDs and saved layouts are preserved.

## v0.2.4-test.93 — Consistent units and group spacing

Numbers and units now use the same explicit gap in normal and superscript modular overlays, including W, GiB, MHz, ms, temperatures and percentages. The preview and native renderer share the same spacing rule.

Select a group such as **CPU** or **GPU** in Layout builder, then open **Group spacing**. **Horizontal / Vertical spacing to sibling groups** adjusts the containing row or column and applies to all its children. **Spacing inside group** adjusts its readings independently. Select the containing group to change its direction. Saved layouts keep their existing gaps; Apply saves the draft and Cancel discards it.

## v0.2.4-test.92 — Superscript units in the editable overlay

In Layout builder, select **Overlay → Appearance** and toggle **Superscript units** to draw temperature, frequency, memory, frametime, power and percentage units smaller and raised. The sample preview updates immediately; **Apply layout** saves the choice with the current style. Existing layouts stay in normal text until enabled. The same choice is restored when loading a saved style. This applies to the editable modular overlay, while the classic renderer retains its existing labels. Native rendering and gamepad behavior still need a handheld test.

## v0.2.4-test.91 — One launch command for Vulkan and OpenGL (experimental)

The existing `~/claw-metrics %command%` command now requests the isolated Vulkan layer and, when the packaged 64-bit OpenGL libraries are present, preloads the Claw OpenGL shim. Both paths use the same saved HUD configuration. Missing OpenGL files leave the existing Vulkan launch behavior intact. OpenGL is new and must be tested in an actual game; the GLX CI smoke test only checks loading and a stable process.

In Brotato on Bazzite 45, keep the same launch option, fully restart the game, then use **Advanced → Diagnostics → Check game renderer**. The new OpenGL counts distinguish a propagated launch request from the modified GL library actually loading. If the game does not render the HUD, remove the launch option to return to normal game startup and report the diagnostic counts. The QAM editor exit issue still needs on-device verification.

## v0.2.4-test.75 — Horizontal / Vertical starter templates

Layout → Layout builder now offers exactly two editable starting templates: **Horizontal** and **Vertical**. Selecting either shows a confirmation before replacing the active modular layout. Open Layout builder to modify groups and individual readings, then Apply or Cancel. Export JSON to back up custom edits. Existing classic horizontal/vertical renderers remain as a fallback using the "Use editable renderer (test)" switch. Color/font/sensor controls remain separate.

Note: Templates are initial JSON layouts, not a promise of pixel-perfect equivalence with the original native classic renderer. Device-level Vulkan/Proton performance and behavior are **not verified**. The Decky plugin name stays Claw Metrics until Better Overlay branding is migrated consistently.

## v0.2.4-test.74 — DevLab Layout Builder

Open **Layout → Modular layout → Open Layout builder**. Select a group or reading in the tree (or sample preview), then edit its properties. Add, move, reorder or delete elements; Undo/Redo applies to the draft. **Apply layout** saves the complete layout; **Cancel** keeps the existing one. Preset selection and JSON import/export remain in the QAM.

This is adapted to native Decky controls. The HTML preview uses sample values and is not a native renderer screenshot. Handheld navigation, keyboard behavior and modal sizing need on-device verification. The test.73 renderer and launch command are unchanged.

# Claw Metrics v0.2.4-test.60 — Layout slider safe margins

Finishes the sizing improvement from test.59 for Decky's narrow Quick Access
Menu. Every Layout slider now has **10px internal left padding and 14px
internal right padding**, measured inside a responsive border-box wrapper.
The slider width automatically shrinks to the remaining inner space. No
fixed track width, negative margins or clipping are added.

The label and value align on their first text baseline; long labels still
wrap and numeric values remain fully visible. The native SteamOS SliderField
keeps its normal thumb range, controller focus and stepping behavior.

Changes are confined to Layout's UI CSS. No changes to MangoHud, Horizontal
or Vertical rendering, metric settings, graphs or stored styles.

Verify Layout → Size & appearance and Layout → Spacing on MSI Claw,
especially the leftmost and rightmost thumb position at the extremes.
The label, entire track, slider thumb and value should stay inside the
rounded card and have a comfortable visual gap from each side.

---

# Claw Metrics v0.2.4-test.59 — QAM slider width fix

Fixes the truncated numeric values and labels in Layout's Size & appearance,
Spacing, Position and Frametime graph cards. All 15 sliders have a shared
reusable, responsive wrapper with a dedicated label/value heading.

- Current numeric values always render in a 48px-minimum column instead of
  SteamOS's ellipsized inline label/value layout.
- Long titles wrap inside their own flexible column.
- The slider track uses the actual width of the inset card. The previous
  arbitrary 330px cap and overlapping margin are removed.
- Native SteamOS SliderField remains for D-pad focus, value adjustment,
  min/max and disabled states. Thumbs are not hidden or clipped.
- No changes to MangoHud, overlay rendering, graph styles or stored settings.

On-device test: open Layout > Size & appearance / Spacing, confirm full
numbers at minimum and maximum on Text size, Background opacity,
Vertical HUD width, Metric value gap and Vertical category gap. Verify
D-pad adjustment and maximum thumb position without clipping.

---

# Claw Metrics v0.2.4-test.58 — Smooth Curve & Dual Layer (native Vertical)

Adds two true native frametime renderer styles with their own icons and
controller-friendly tiles under **Layout → Frametime graph**:

- **Smooth Curve** (ID 4): bounded Catmull-Rom interpolation of 48 real
  frametime samples (four subsegments each). It does not fabricate or erase
  actual measurements and avoids overshooting sampled endpoint values.
- **Dual Layer** (ID 5): the same smoothed foreground plus a second,
  five-sample rolling trend line and a translucent local-variation ribbon.
  Distinct from the existing **Line + fill** which fills to the baseline.

**Both Horizontal and Vertical** offer all six graph modes and icon buttons.
Their selections are independent: Horizontal defaults to Line, and Vertical
defaults to Smooth Curve on new installs. The horizontal native renderer also
uses real samples for Smooth Curve and Dual Layer. Existing saved vertical profiles
that had an earlier graph style are migrated without changing their choice.

The native Vertical Graph Height default is **44 px** (previously 28 px),
and the slider extends to **120 px** (previously 72). Custom old heights,
including 28 px, are preserved; use the slider or Reset Layout to adopt
the larger default.

The original four graph modes and existing saved styles remain available.
Other rendering, vertical wrapping, metric spacing, and TDP/DRAW are unchanged.
Only the horizontal graph renderer gains these two additional draw modes.

**Device testing:** fully exit/relaunch the game, select Smooth Curve then
Dual Layer, check both icons/graphs, then verify the independent horizontal
selection and a custom saved style. CI success checks compilation only;
the actual on-screen visuals require MSI Claw validation.

---

# Claw Metrics v0.2.4-test.57 — Vertical Category Spacing

Adds **Vertical category gap (px)** under Layout → Spacing, range 0–20 px
(default 6 px). This adjusts additional ImGui table cell Y padding for
individual metric rows (FPS, GPU, CPU, RAM, VRAM, Battery, TDP, DRAW, Time
and the frametime graph).

It controls the spacing BETWEEN categories, not CPU/GPU values or the
automatic second-line value wrapping within one category. Existing Metric
value gap, graph width/height, styles, positions and DRAW behavior remain
unchanged. Settings are saved in both Saved Styles and Reset Layout restores
the default. Older styles load with their original settings preserved.

The control only appears in the Vertical HUD orientation and uses our native
Claw MangoHud renderer. Stock fallback and horizontal display are unchanged.
Fully close/restart the game after saving new settings. Native build success
does not guarantee visual results on the MSI Claw.

---

# Claw Metrics v0.2.4-test.56 — Automatic Vertical Metric Wrapping

Vertical Stacked now checks the **available HUD width before each metric value**,
using the selected token font. When multiple CPU/GPU/VRAM submetrics no longer
fit on one line, the next complete value moves to a continuation line inside
the same group, aligned with the numeric values column. Units are measured
with their number (e.g., 2532MHz, 3.1W or 4.0GiB) so they are not separated.

- The HUD width stays fixed; continuation lines grow only that group's height.
- Row separators remain between metric groups, not between wrapped values.
- The setting is automatic in native Vertical Stacked, with no extra toggle.
- Horizontal behavior, group ordering, saved styles, graph options and
  charging DRAW `--` behavior are unchanged.
- Stock MangoHud's fallback vertical display is untouched.

**Test in game after a complete restart:** enable GPU Junction, Core Clock,
Power and Voltage plus CPU Temp, Clock and Power. Check that overflow readings
appear on a second line inside their group and do not escape the right edge.
Also check text at 12 and 28 px and manual widths 160 and 260 px. CI checks
compilation but only on-device testing confirms final geometry.

---

# Claw Metrics v0.2.4-test.55 — Vertical Graph Dimensions & FPS Polish

The native two-column Vertical Stacked HUD gains three independent settings:
- **Metric value gap** 0–16 px (default 8 px) to space CPU/GPU values without
  altering horizontal Inner gap.
- **Vertical graph width**: Automatic (full available HUD width, default),
  or 80–420 px capped safely at the actual available width.
- **Vertical graph height**: 16–72 px (default 28 px), for all four native
  real-sample frametime graph styles.

The vertical FPS label and frametime text are now centered against the
selected oversized FPS number via its real font height. Horizontal FPS
centering code and its drawing behavior are preserved. Row separators are
slightly muted again. All settings are saved in both styles, and old styles
are backwards compatible. DRAW remains read-only and shows -- on AC power.

Close and restart the game to reload the native Vulkan library and HUD
configuration. Compile/test success does not establish the appearance on
MSI Claw; confirm it with on-device screenshots, including FPS scale 100,
150 and 200, and graph widths smaller than the HUD.

---

# Claw Metrics v0.2.4-test.54 — Vertical Exec Rows and FPS Scaling

Fixes the visibly overlapping TDP and DRAW strings in the native two-column
Vertical Stacked layout. Each host-supplied exec metric now uses its own row,
with the original label in the left column and its current value in the right
column. Custom token colors remain available. Native row divider opacity is
reduced while the four adaptive frametime graph styles are preserved.

Layout > Size & appearance > FPS value scale (100–200%) is now enabled in
vertical mode. It uses the existing dedicated FPS font from the Claw native
renderer; other metric font sizes stay unchanged. Close/restart a game after
switching HUD settings; visually confirm fit for large FPS sizes.

This release is experimental. It cannot force CPU/GPU temperatures or clocks
to display if their individual Metrics switches are disabled, and in-game
visual verification is still required.

---

# Claw Metrics v0.2.4-test.53 — Vertical Layout Polish

The native Vertical Stacked renderer now uses normal-sized sensor units
(MHz, W and GiB) and read-only TDP/DRAW values rather than small fonts.
Its frametime graph uses real samples, an adaptive amplitude range, a
muted fill and four styles (Line, Filled area, Bars, Dual), now selectable
in Layout. The existing Within-group gap slider is enabled in Vertical
mode, and row borders have been made less prominent.

The custom graph width and FPS-only scaling remain disabled in Vertical.
Horizontal mode keeps its existing native renderer behavior, and the
stock MangoHud vertical fallback is unchanged.

This ZIP is a native-build-tested preview, not yet validated in a running
game on an MSI Claw. Close and restart the game after upgrading.

---

# Claw Metrics v0.2.4-test.52 — Vertical Stacked native preview

This version develops the separate Vertical Stacked renderer. With the
bundled Claw MangoHud 0.8.1 library it uses two-column metric rows,
a prominent FPS header and a real-sample frametime graph footer.

The native auto-width is based on font size and starts at 260 pixels.
Manual width remains 160–420 pixels. Horizontal rendering and saved
orientation preferences are not changed. If the custom renderer is
unavailable, stock MangoHud retains its three-column vertical layout.

This is a native-build-tested preview; the real MSI Claw A8 game
appearance still requires validation. The FPS-only scale, inline
spacing toggle and graph-style controls intentionally remain disabled
in vertical mode until tested vertical implementations exist.

---

# Claw Metrics v0.2.4-test.51 — vertical HUD width

This isolated development version extends the native vertical preview from test.50.
Under **Layout → Size & appearance** choose **Automatic vertical width** (default)
or set a fixed width from 160 to 420 pixels. MangoHud v0.8.1 supports its
vertical `width` setting without modifying the Vulkan renderer. Horizontal
configuration ignores this preference and remains unchanged. Both saved style
slots store it; old styles retain their existing behavior. Restart the running
game to apply layout changes.

The native vertical renderer still needs device validation. FPS-only scaling,
custom inline gaps, and all horizontal graph-style behaviors are not yet
implemented for vertical mode; disabled controls remain available in horizontal.

---

# Claw Metrics v0.2.4-test.42 — popravak GitHub provjere ažuriranja

U test.41 pritisak na **Advanced → Provjeri novu verziju** mogao je završiti
generičkom porukom **Python Exception**. Provjera se oslanjala samo na
Python `urllib`, a Decky je sakrivao stvarnu poruku pogreške.

**Novo u test.42:** provjera najprije šalje HTTPS zahtjev preko vlastitog
Decky Loader mrežnog API-ja (`utilities/http_request`). Python backend
zatim provjerava službeni GitHub release, točan naziv ZIP-a, HTTPS adresu
iz našeg repozitorija, SHA-256 i numeričku verziju. Ako je Deckyjev HTTPS
zahtjev nedostupan, Python pokušava rezervnu provjeru. U oba slučaja
mrežne pogreške vraćaju se kao čitljiv status, a ne neobrađena iznimka.

Instalacija i dalje zahtijeva potvrdu korisnika i koristi Deckyjev sustav
za provjeru checksum-a i ponovno učitavanje plugina. Nikakve automatske
instalacije ni promjene Vulkan renderera nisu uvedene.

**Instalacija:** ručno instaliraj test.42 kao ZIP. Nakon toga u Advanced
pritisni **Provjeri novu verziju**. Ako je test.42 trenutno najnoviji,
trebala bi se pojaviti poruka da nema novijeg izdanja. Kad kasnije
objavimo noviju verziju, trebali bi se pojaviti opis i instalacijski
prozor. Provjeru na samom MSI Clawu još treba potvrditi.

---

# Claw Metrics v0.2.4-test.41 — popravak zasivljenih kontrola

U test.40 nova datoteka `updates.py` bila je zapakirana u korijensku mapu
plugina. Decky Loader izvršava `main.py` preko `spec_from_file_location`
i za dodatne module koristi isključivo mapu `py_modules/`. Zato uvoz
`from updates import check_github_update` nije uspijevao, Python backend
se nije učitao, a cijelo Decky sučelje ostalo je zasivljeno. Overlay je
ostao prikazan iz posljednje spremljene konfiguracije preko zasebnog
Vulkan procesa.

**Popravak:** test.41 sadrži `py_modules/updates.py`. Automatski test
pokreće `main.py` na isti izolirani način kao Decky Loader te potvrđuje
da se backend može učitati. Test također reproducira neuspješan slučaj
kad se `updates.py` nalazi samo u korijenu.

**Kako popraviti:** instaliraj ZIP test.41 ručno iz Decky instalacije jer
test.40 backend ne može izvršavati tipku za ažuriranje. Decky obično sam
ponovno učita plugin, a ako je potrebno restartaj samo Decky Loader.
Nemoj brisati `~/.config/ClawMetrics/settings.json`: postojeći stilovi
i postavke ostaju. Launcher i nativni renderer ne mijenjaju se.

---

# Claw Metrics v0.2.4-test.40 — ažuriranja iz GitHub Releasesa

U **Advanced → Ažuriranja s GitHuba** odaberi **Provjeri novu verziju**. Plugin
provjerava numeričke testne verzije u repozitoriju
[ikorljan-droid/claw-metrics](https://github.com/ikorljan-droid/claw-metrics/releases).
Ako je dostupna nova verzija, otvara se SteamOS prozor s brojem verzije,
opisom promjena i tipkom **Instaliraj**. Instalaciju moraš izričito potvrditi.

Instalacija koristi vlastiti instalacijski mehanizam Decky Loadera
(`utilities/install_plugin` s tipom UPDATE). ZIP adresa mora točno
odgovarati izdanju s GitHuba; SHA-256 se preuzima iz službenog release
metapodatka i Decky ga provjerava. Plugin sam ne zamjenjuje svoje datoteke.
Decky obično sam ponovno učita plugin nakon ažuriranja; ako to izostane,
učitaj ga ponovno u Decky Settings → Plugins, odnosno ponovno pokreni
Decky Loader. Ponovno pokreni **igru** ako je u njoj još učitan stari Vulkan
renderer. Cijeli SteamOS ili MSI Claw nije potrebno restartati samo radi
ažuriranja.

Ako Decky instalacijski API nije dostupan, prikazuje se ručna ZIP poveznica
za Decky Settings → Developer → Install Plugin from URL. Offline provjera
jasno prijavljuje pogrešku. Nijedno ažuriranje ne pokreće se automatski.
Instalirana verzija čita se iz ugrađenog `package.json` (od ovog izdanja
ispravno postavljen na 0.2.4-test.40).

**Activation** je skraćen na provjereni kratki Steam launcher. Standardna
i duga rezervna komanda premještene su u Advanced. Prethodni stilovi,
metrike i native layout/fps/frametime popravci ostaju.

---

# Claw Metrics v0.2.4-test.30 — vratiti visinu i veličinu fonta iz test.28

Ispravak regresije nastale u test.29: prilikom stabilizacije širine brojeva dodatni ImGui BeginGroup/EndGroup/Dummy elementi promijenili su izračun visine i optički smanjili tekst u odnosu na povećanu traku, čak kada je dodatni gornji/donji padding 0.

U test.30 stabilna brojčana polja više ne stvaraju dodatne ImGui elemente. Originalni RenderOutlinedText crta slova potpuno jednako kao prije, a kod ImGui::ItemSize povećava se samo **horizontalna širina** rezerviranog brojčanog polja. Druga koordinata ItemSize, tekst i pozicija ostaju netaknuti. Time visina trake, font i margine trebaju izgledati kao u provjerenom test.28.

Brojevi CPU/GPU (8%→10%→100%), FPS, temperature, frekvencije, W, memorija i sat i dalje imaju rezerviranu širinu i ne bi trebali izazivati vodoravno podrhtavanje. Centriranje uzima u obzir i njihove nevidljive horizontalne krajeve, ali ne dodaje prazan gornji i donji padding.

Provjera na MSI Claw A8: postaviti padding gore/dolje na 0, usporediti visinu trake i veličinu teksta s test.28 te promatrati stabilnost trake pri promjenama brojki. Automatski build nije zamjena za vizualni test na uređaju.

---
# Claw Metrics v0.2.4-test.29 — stabilna širina brojčanih podataka

Popravak mikro-pomicanja horizontalno centriranog HUD-a tijekom igre kada se CPU, GPU ili druge metrike mijenjaju između jedne, dvije ili tri znamenke.

Modificirani MangoHud 0.8.1 sada u našem jednorednom prikazu dodjeljuje **fiksne unutarnje slotove brojčanim vrijednostima**: FPS i frametime, CPU/GPU opterećenje i temperaturu, frekvencije i potrošnju, VRAM/RAM, bateriju, sat i TDP/DRAW. Font i boja svakog elementa ostaju nepromijenjeni. Rezervirana širina odgovara uobičajenom najdužem prikazu te uključuje male kompenzacije za širinu glifova.

Slot se rezervira pomoću ImGui group + invisible Dummy nakon ispisane vrijednosti; time sljedeći element počinje na istoj poziciji. Mehanizam automatskog centriranja iz test.28 uz stvarno nacrtane piksele u obzir uzima i **rezervirani desni rub** nevidljivog polja, čime crna traka zadržava stabilnu širinu bez rastezanja prazne tablice.

Nema dodatnog razmaka između kategorija, niti promjena grafova A/B/C/F, zadržanih stilova, promjenjivog FPS fonta, plavog fokusa kartica ili CPU/GPU/TDP/DRAW očitavanja. Jedinstveni fontovi i korisnička podešavanja margina ostaju kao prije.

Uvjet: tipičan raspon vrijednosti (FPS do tri znamenke, opterećenje do 100%, do četiri znamenke za frekvencije). Neočekivano velike vrijednosti i eventualna promjena aktivnih metrika mogu i dalje promijeniti širinu overlaya. Testirati uređaj na 8% → 10%, 9% → 100% CPU/GPU, te 99 → 100 FPS.

---
# Claw Metrics v0.2.4-test.28 — ispravak horizontalnog centriranja

Na Clawu je prijavljeno da uključivanje opcije Centriraj horizontalno produljuje crnu traku do desnog ruba, umjesto da smjesti cijeli overlay na sredinu.

Uzrok u native rendereru: mjerenje širine na temelju ImGui::GetItemRectMax može obuhvatiti praznu širinu tablice. Sada se tijekom crtanja pojedine metrike mjeri desni rub stvarno iscrtane geometrije teksta i grafa (ImDrawList::VtxBuffer). Izračunat desni rub uz korisnikov bočni padding postaje širina samog prozora. Ta širina se ograničava širinom zaslona, a kompaktni HUD pozicionira se na sredinu.

Kad je automatsko centriranje isključeno, ručni X pomak ostaje kako je bio postavljen. Ostaju isti FPS skaliranje i vertikalno poravnanje, grafovi A/B/C/F, fokus kartica i CPU/GPU/TDP/DRAW očitavanja.

Provjera: uključiti centriranje, mijenjati uključene metrike, veličinu FPS-a i širinu grafa. Cijeli sadržaj s crnom pozadinom treba ostati jednako udaljen od lijevog i desnog ruba, bez praznog repa.

---
# Claw Metrics v0.2.4-test.27 — plavo isticanje fokusa kartica

- Sve glavne kartice (Overlay, Layout, Metrics, Colors & Font, Activation i Advanced) osvijetljene su istom plavom pozadinom kad su otvorene ili u fokusu kontrolera.
- Uklonjeni su bijeli obrubi, dodatni unutarnji selection ring i bijeli sjaj. Fokus ostaje vidljiv kroz svjetliju pozadinu, svjetliju ikonu, tirkizni lijevi rub i vrlo blag plavi sjaj.
- Otvorena kartica ostaje vizualno aktivna kada fokus ode na drugu karticu. Nema promjena u ponašanju navigacije i otvaranja sekcija.
- Podržani su standardni DOM fokus i Steam/Decky gpfocus. Postojeći FPS scale od 100% do 200%, vertikalno poravnanje, A/B/C/F frametime grafovi, stilovi te CPU/GPU, TDP i DRAW ostaju nepromijenjeni.
- Potreban je test Game Mode fokusa na MSI Claw A8.

---
# Claw Metrics v0.2.4-test.26 — FPS skala i fokus kontrolera

- FPS broj koristi font rasteriziran na 200% prilikom pokretanja igre. Native ImGui Scale potom prilagođava veličinu za 100, 110, 120 ... 190 i 200%, umjesto da veličina ovisi o početnoj vrijednosti pri gradnji font atlasa. Samo FPS broj je povećan; drugi fontovi ostaju isti. Skup FPS znamenki smanjuje trošak atlasa.
- Vertikalno poravnanje koristi stvarnu visinu nakon primjene ImFont::Scale, pa ostali elementi ostaju centrirani prema prikazanom FPS broju.
- Svih šest glavnih kartica u Decky izborniku sada pokazuje tanak bijeli outline dok ih kontroler fokusira, čak i kad su zatvorene. Fokus je odvojen od stila trenutno otvorene sekcije. Podržani su standardni DOM fokus i Steamova klasa gpfocus.
- Spremljeni stilovi, grafovi A/B/C/F, CPU/GPU, TDP i DRAW su sačuvani. Za pouzdano učitavanje nove konfiguracije ili fontova ponovno pokreni igru.
- Dodani su regresijski testovi za svih 11 vrijednosti FPS skale i fokus zatvorenih kartica.

---

# Claw Metrics v0.2.4-test.25 — vertikalno centriranje uz povećani FPS

- Pri FPS veličini iznad 100%, sve ostale metrike, FPS oznaka, frametime (ms) i frametime graf centriraju se vertikalno uz povećani FPS broj. Računa se stvarna visina fonta iz MangoHud/ImGui font atlasa, a ne pretpostavljena visina; primjenjuje se nakon raspoređivanja elemenata u stupce tako da podržava promjenu redoslijeda.
- Sam povećani FPS broj ostaje u originalnoj poziciji. Na 100% ili kada povećani font nije učitan svi elementi ostaju na postojećem položaju. Ne mijenjaju se ostali fontovi, horizontalni položaj ili razmaci.
- Nema promjena na Z2 Extreme CPU/GPU potrošnji, aktivnom TDP profilu, DRAW-u, četiri A/B/C/F stila grafa, ikonama odabira, spremanju Stil 1/Stil 2 ili ostalim korisničkim opcijama.
- Izmjena vrijedi za modificirani Vulkan renderer. Potrebna je provjera prikaza na stvarnom MSI Claw A8 pri 100%, 150% i 200% FPS veličine.

---

# Claw Metrics v0.2.4-test.24 — četverostruki frametime graf

Layout → **Tip frametime grafa**: A Ispuna, B Linijski graf, C Histogram, F Linija + blaga ispuna. Zadano je B, dosadašnji prikaz. Koriste se stvarni frametime podaci i postojeća boja grafa. Odabir se sprema u Stil 1 i Stil 2. Izmjena djeluje u našem modificiranom Vulkan rendereru nakon ponovnog pokretanja igre, bez promjena na CPU/GPU, TDP, DRAW, FPS veličini ili centriranju.

---

# Claw Metrics v0.2.4-test.23 — FPS broj & automatsko horizontalno centriranje

- FPS broj ima zasebni slider od 100% do 200% s korakom od 10% i prikaz veličine u Layout panelu. Ostali tekst i metrike ostaju nepromijenjeni. Modificirani MangoHud učitava dodatne FPS fontove i koristi samo jedan povećani font pri iscrtavanju FPS broja.
- Pill opcija **Centriraj horizontalno** centrira cijeli HUD red prema širini ekrana i izračunatoj širini reda iz prethodnog framea (umjesto MangoHudovog problematičnog top-center načina). Uključena opcija zasivljuje X slider; isključena ga vraća na prethodno spremljenu vrijednost s korakom od 1 px. Y pomak ostaje neovisan.
- FPS scale i centriranje spremaju se u Stil 1 i Stil 2, uz ostale parametre. Početne postavke su FPS 100% i centriranje isključeno, tako da nema promjena na postojećem izgledu dok korisnik ne uključi opcije.
- Očitavanje CPU/GPU potrošnje iz AMD `gpu_metrics` 3.0 na Claw A8, TDP aktivne igre, DRAW i postojeće boje/fontovi ostaju kao u test.22.
- Nova veličina fonta i poravnanje zahtijevaju pokretanje igre s modificiranim Vulkan rendererom te ponovno pokretanje igre nakon promjene.

---

# Claw Metrics v0.2.4-test.22 — Z2 Extreme CPU/GPU power telemetry

MSI Claw A8 user confirmed `gpu_metrics` starts with `8 1 3 0`: structure size 264 bytes (0x108), format revision **3**, content revision **0**. The pinned MangoHud 0.8.1 rejected this format and fell back to GPU sysfs, making CPU 0.0 W and GPU power potentially reflect whole APU power.

- Backport the AMDGPU `gpu_metrics_v3_0` layout (from MangoHud 0.8.2) to **our existing modified MangoHud 0.8.1**, checking exact 264-byte structure size, format and read length.
- GPU W comes from v3 `average_gfx_power` (mW); the CPU/APU remainder comes from `max(0, average_apu_power - average_gfx_power)` (mW), matching upstream's verified Z2 Extreme fix (flightlessmango/MangoHud#1851, November 2025).
- CPU power calculation is an upstream-defined APU remainder, not independently measured silicon CPU rail. No direct device wattage accuracy claim until Game Mode validation.
- Retains per-game Panel de Control TDP readback (test.19), DRAW behavior, QAM styles, editable labels, condensed fonts and selected group border (test.21). No changes to power limits.

Source: https://github.com/flightlessmango/MangoHud/issues/1851

---

# Claw Metrics v0.2.4-test.21 — selected group border / style action icons

- Draw the selected main group's white outline directly **over** the section header, with a positioned, pointer-transparent ring; keep a CSS `!important` outline on Decky's button, rather than relying on the outer card border that did not appear reliably in SteamOS Game Mode. The ring persists when focus moves into the group's controls, and has no effect on click or gamepad input.
- The two compact style slots now have explicit **Play** icons for Učitaj and **Download-to-tray** icons for Spremi, matching the approved visual proposal. Action labels stay centered and their buttons use responsive `minmax(0,1fr)` widths.
- Retain all working test.20 UI behavior and the verified per-game Panel de Control TDP + DRAW monitoring from test.19, with no sensor or renderer changes.

---

# Claw Metrics v0.2.4-test.20 — compact styles & selected section

- Two saved appearance presets in Colors & Font → MOJI STILOVI; each fits within Decky's narrow Quick Access Menu. Each card offers only **Učitaj** and **Spremi**. Style 3 is no longer offered or read into current settings.
- Under the style description, the currently loaded style is clearly displayed; modified current settings are marked *izmijenjen*. Save/load behavior still persists all typography, colors, layout, and spacing options.
- A persistent white outline marks the currently expanded main category (Overlay, Layout, Metrics, Colors & Font, Activation, Advanced).
- No changes to per-game Panel de Control TDP readback, DRAW, native MangoHud 0.8.1 renderer or the SteamOS rename keyboard.
- Unit tests, TypeScript, native renderer build, and full ZIP packaging are checked by Actions. Hardware Game Mode validation is still required.

---

# Claw Metrics v0.2.4-test.19 — per-game Panel de Control TDP

- Read-only TDP fallback now follows the foreground Steam game (including PDC's stable non-Steam `ns:` identifiers) even while the Decky menu is closed. It uses the game's PL1 or the global PL1 when the game follows global. Auto TDP and explicit Steam-owned profiles do not claim a fixed PDC setpoint. All fallback readings are explicitly unverified as hardware readings.
- Context is refreshed every 3 seconds and expires after 25 seconds; on game change the old TDP is cleared until the new one is read. No TDP writes. Advanced has per-source diagnostics.
- Build includes the same patched MangoHud v0.8.1 Vulkan renderer and the offline Barlow fonts as test.17. Overlay and keyboard remain unchanged.

---

# Claw Metrics v0.2.4-test.18 — dijagnostika TDP-a

Advanced → Provjeri TDP očitanje sada prikazuje stanje zasebnih izvora: MSI firmware, RyzenAdj i konfigurirani Panel de Control (globalni limit, Auto TDP, različiti profili igara). Rezultati ne otkrivaju ID-eve igara. Nijedna TDP vrijednost se ne mijenja. Ovaj build služi utvrđivanju zašto se TDP ne očitava; ne tvrdi da je očitanje na SteamOS-u riješeno. Ostale izmjene test.17 ostaju iste.

---

# Claw Metrics v0.2.4-test.17 — TDP configured setpoint and normal text size

- TDP probes RyzenAdj from the real Decky plugin directory **Panel de Control/bin/ryzenadj** (with spaces), checks additional installed locations, and reads a valid STAPM row even when an unrelated RyzenAdj probe exits nonzero.
- If hardware readback is blocked by official SteamOS, it can read Panel de Control's persisted **configured global TDP** from `tdp_profiles.json` (read-only). The Advanced screen reports that a configured setpoint is **not hardware verified**. It refuses that fallback for Auto TDP and conflicting per-game overrides.
- The native 1-line HUD now renders TDP and DRAW at the same normal font size as other metric groups; each retains its own token color and font-weight overrides.
- No power limits are written. DRAW continues to show measured system battery discharge, not an APU-only estimate. Test.16 SteamOS TextField keyboard fix and compact layout are included.
- This version requires device validation on official SteamOS. A running game reporting no TDP can mean no usable hardware readback and no unambiguous configured PDC profile.

---

# Claw Metrics v0.2.4-test.16 — SteamOS virtual keyboard fix (experimental)

The Rename Metric modal now uses Decky's Steam-native `TextField` rather than a raw browser `<input>`. In Game Mode, highlight "Naziv stavke" and press A to invoke the SteamOS text keyboard. The built-in focus behavior is used rather than DOM `autoFocus` or unsupported keyboard APIs. Renaming stays limited to 24 characters; Confirm, Cancel, and Restore Default keep their prior behavior.

The test.15 compact three-column layout and the existing custom MangoHud/TDP/DRAW renderer are unchanged.

This was compiled/tested in CI. Game Mode virtual keyboard behavior on MSI Claw A8 must be confirmed on the handheld.

---

# Claw Metrics v0.2.4-test.15 — Decky Game Mode compact UI

UI-only prerelease based on v0.2.4-test.14 (official SteamOS, MSI Claw A8 Z2 Extreme).

- **Colors & Font:** style categories and global colors now display in 3 columns with reduced 13–15px icons and smaller padding, so 11 categories and all colors fit a narrow Decky Quick Access Menu.
- **Metrics:** enabled metrics appear as compact 3-column cards. Selecting a card reveals its original edit, reorder, hide and per-submetric toggle actions in a full-width details panel below. Disabled metrics return via compact "ADD ELEMENT" tiles. Renaming, state persistence and gamepad focus are retained.
- Font-weight options use a compact 2x2 grid to prevent overflow. Saved style slots and advanced style controls remain present.
- No changes to the modified MangoHud Vulkan renderer, Decky Python backend, TDP read-only sampling or battery DRAW telemetry. Existing launch option stays the same.

The layout must be checked on the actual SteamOS Decky panel. If any focus or functionality regression occurs, reinstall test.14 from its release.

---

# Claw Metrics v0.2.4-test.14 — read-only TDP and DRAW

- Optional **TDP** metric: sustained APU limit from `ryzenadj -i` STAPM readback on official SteamOS or MSI firmware PL1 if exposed. Never invokes writes and never guesses an unavailable limit. Displays `TDP --` if neither source is readable.
- **DRAW** remains whole-device battery-discharge telemetry from battery sensors, not APU power. DRAW becomes `--` while charging or on AC because total wall draw cannot be reliably derived from the battery sensor.
- Both are separate groups in Metrics, independently ordered and colored in Colors & Font. TDP starts off for existing installs: enable with **Metrics → ADD ELEMENT → TDP**; position it as desired near DRAW.
- Advanced → Provjeri TDP očitanje reports the current source. If kernel blocks RyzenAdj information, the display cannot promise a number.
- Read-only sensor sampling runs on the Decky backend, not inside games. The native modified Vulkan MangoHud renderer and test.13 layout are preserved.

Linux/CI checks do not prove hardware TDP readback or Proton behavior. SteamOS MSI Claw A8 verification needed. Roll back to test.13 if anything regresses.

---

# Claw Metrics v0.2.4-test.13 — Claw DevLab sync (experimental)

Source: `ikorljan-droid/claw-devlab` main commit `9acb36c6ab1b3e3d3a866f6dc09ff0eaf548431e` (2026-10-31).

Imports the current DevLab Decky QAM UI: named metrics, global font weight clearing manual overrides, palette changes clearing related manual colors, separate Clock/DRAW/Values categories, active style marker, and full visual style presets including font size, position, padding and spacing.

The backend now normalizes/persists the new settings and migrates older color/preset configurations. Native modified MangoHud keeps its Vulkan renderer, implements custom RAM/VRAM/Battery labels and maps the Clock and DRAW appearance independently; FPS/CPU/GPU labels use existing MangoHud config parameters. DRAW is still host-sampled battery discharge, not APU TDP.

**Compatibility:** This is a separate prerelease, not a change to SteamOS MangoHud. The overlay is an opt-in experiment with the same short Steam launch option as test.12. Native Game Mode/Proton results must be checked on the MSI Claw A8; browser preview and CI alone do not establish compatibility. Use test.12 to roll back.

---

# v0.2.4-test.12 — stability only

The short launcher now publishes executable content atomically and avoids rewriting itself when already valid. If the renderer library, Vulkan manifest or custom HUD configuration is missing during an update, it launches the game normally without the custom HUD. It does not try to inject or fix an incompatible present layer. No TDP additions, SteamOS native integrations or native renderer changes in this build.

---
# Claw Metrics v0.2.4-test.11 — short launcher for experimental Vulkan

This is a minimal follow-up to test.10. The custom Vulkan renderer, font atlas, metric styles and QAM visuals have not changed. A small POSIX shell launcher is now written automatically to the persistent user config directory at startup (and regenerated after settings updates), with executable permissions. The launcher exports **exactly the same** `VK_ADD_LAYER_PATH`, `VK_INSTANCE_LAYERS`, `DISABLE_MANGOHUD` and `MANGOHUD_CONFIGFILE` variables as the long experimental command, then uses `exec "$@"` to start the Steam game without changing its arguments or exit status.

**Use:** Open **Activation**, copy **Kratka testna komanda**, and paste it into the Steam Launch Options for a selected game. The command is an absolute path such as `/home/deck/.config/ClawMetrics/claw-metrics %command%`; this avoids relying on an uncertain Game Mode `PATH` and remains valid when Decky updates the plugin files. The old full-length experimental command remains available behind **Prikaži dugu rezervnu komandu**, and the standard stock MangoHud command is unchanged.

This does not automatically inject the overlay into every game. It is still **opt-in 64-bit Vulkan experimental support**; check **Provjeri koristi li igra eksperimentalni renderer** while playing. If a game fails to launch, revert its Steam Launch Options to the previous working command. Tests in GitHub Actions verify POSIX-shell delegation, environment variables, paths with whitespace/quotes, executable permissions and fallback. Actual SteamOS Game Mode/Proton compatibility still requires an on-device test.

---

# Claw Metrics v0.2.4-test.10 — individual typography and persistent QAM navigation

This experimental build preserves the exact QAM design from v0.2.4-test.9: dark blue cards, cyan active border, purple inactive accents, and six collapsible sections. The existing one-row Claw Metrics overlay, Vulkan launch method, Barlow Semi Condensed fonts, metrics and slider settings remain unchanged by default.

## Navigation correction

Decky can remount the React plugin panel when a setting is saved. The expanded QAM section, current metric submenu, and selected Colors & Font category now survive a remount while the plugin remains loaded. The Colors & Font tab does not jump back to Metrics after every edit.

## Colors & Font

Within the existing **Colors & Font** accordion there are compact tabs:
- **Global**: current default font, separator/label/value colors, FPS Bold toggle, three independent style-preset slots
- **FPS**: FPS label, FPS number and frametime in ms
- **CPU**: label, load, temperature, clock, power
- **GPU**: label, load, temperature, clock, power, junction, fan and voltage (where supported)
- **RAM**: label and GiB usage
- **VRAM**: label, usage, temperature and clock
- **Battery**: label, percent/icon, remaining time and watts
- **Clock**: time value

Each supported text token has a font-weight action that cycles **Global → Light → Regular → SemiBold → Bold → Global**. The same token may optionally override its inherited text color via the opaque-only HSL picker; **Vrati** removes that override. Text defaults to **Global**, preserving the user-tested look until deliberately changed. The three style slots each save/reload the complete palette and weight overrides.

### Native renderer

New experimental MangoHud configuration keys `claw_weight_map` (one character per token) and `claw_color_map` (opaque hex RGB or inherit for each token) drive actual ImGui font push/pop and token colors in the custom **64-bit Vulkan** renderer. The four bundled Barlow font weights are loaded into the font atlas. No changes are made to system MangoHud, Panel de Control, or the stable v0.2.3 release. DRAW (battery discharge read from an external command) and native frametime graph plotting use the existing **global** text/graph controls, not individual text-font overrides.

On-game font weight changes might need a game restart if the font atlas has not refreshed. Color changes should follow the existing live settings path. This release requires on-device verification before declaring these new renderer paths stable.

## Suggested Claw smoke test

Install as a test over the Decky plugin. Open **Colors & Font → CPU**, change `Temperatura` to SemiBold and its color, and verify the CPU temperature changes without affecting load, clock or GPU. Then open **GPU**, change the temperature to Light and check it stays open during save. Finally save Style 1, make a change and restore Style 1. Confirm that all metrics remain on one row and unchanged when overrides return to Global. If the game fails to start or text disappears, return to the previous working v0.2.4-test.9 package.

---

# Claw Metrics v0.2.4-test.9 — grouped QAM redesign

**UI-only changes based on the user-tested v0.2.4-test.8 native renderer.** All existing overlay functionality, the one-line HUD, fonts, metric preferences, colors, copyable launch commands and diagnostic functions are retained.

The Decky QAM now displays six controller-accessible, collapsible icon cards. Only one top-level card opens at once; **Metrics** opens by default:

1. **Overlay** — enable/disable and backend status
2. **Layout** — x/y position, text size, graph width, padding, separation and compact presets
3. **Metrics** — metric visibility, in-group switches, reorder buttons, hide/restore groups
4. **Colors & Font** — fully opaque HSL color picker, reset palette, Barlow Semi Condensed Light / Regular / SemiBold / Bold and FPS Bold
5. **Activation** — Steam launch options and one-click copying for normal/experimental Vulkan commands
6. **Advanced** — renderer diagnostics, unavailable TDP readback notice, battery DRAW notes and reconnect

The cards are styled with a restrained dark blue background, cyan accents for the open card and purple accents when collapsed; icons use packaged react-icons (no network dependency). Each heading is a Decky `DialogButton` for gamepad focus and selection.

No new backend calls, new sensors, live overlay renderer changes, TDP integrations, OS modifications or launch command changes were introduced by this UI update. Users can return to v0.2.4-test.8 directly if the QAM layout does not work well on their MSI Claw A8.

## Suggested smoke test on MSI Claw

Open the Decky plugin, switch between each card and verify only the chosen card is expanded. In **Metrics**, reorder CPU/GPU and change a sensor toggle, then restore it. Under **Colors & Font**, change a separator color and switch Regular/SemiBold. Under **Activation**, check that the experimental launch option can still be copied. Finally, make sure the in-game HUD remains on one line, with no changes to the saved profile.

---

# Claw Metrics v0.2.4-test.8 — four offline font weights and alpha-safe colors

This test build retains the working v0.2.4-test.7 Vulkan renderer, single-row overlay, all sensors, all spacing controls and separate separator-color configuration.

**Font weights**: Barlow Semi Condensed Light 300, Regular 400, SemiBold 600, Bold 700. The user-provided four files were inspected to verify the intended font family and weight variants. The release build fetches corresponding licensed official Google Fonts binaries at an immutable revision, validates Git blob hashes, and includes their OFL license in the plugin assets. They are the same family and weights but not guaranteed byte-identical to the four supplied files. The actual installed MSI Claw requires **no internet for font loading**. The plugin installs them from its assets on startup and verifies them. Existing settings are preserved and normal font preference defaults to Regular; FPS may use real Bold separately. Previous Claw Sans remains as a fallback if packaged assets are missing or damaged.

**Color picker fix:** The built-in Decky picker exposed an Alpha slider although the plugin only stores 24-bit RGB. A custom QAM picker now offers only Hue, Saturation and Lightness and always uses fully opaque color. This avoids the unused alpha control implicated in the game's crash report; its safety in live games still needs confirmation on the user's MSI Claw.

**Testing:** Install the new ZIP through Decky and restart Decky. Confirm the Font status shows Barlow Semi Condensed available, then switch between all four weights. Keep the experimental Vulkan launch command used in test.7, or copy the new one from Activation if it changed. While a game runs, test red separator, blue VRAM, and verify other metrics remain stable with the alpha-free picker. If a game crashes or font is missing, restore the last working v0.2.4-test.7.

The existing system MangoHud, stable v0.2.3, and Panel de Control are unchanged.

---

# Claw Metrics v0.2.4-test.7 — separator color and Barlow Semi Condensed

Based on the user-tested v0.2.4-test.6 renderer. The existing single row, metrics, color controls, and spacing options are preserved.

**Fixed**: Separators used a 24-bit RGB configuration color directly as an ImGui draw-list color. Draw-list colors require packed RGBA with an opaque alpha channel. The native fix converts the configured RGB to `IM_COL32(r,g,b,255)`, so separator and VRAM colors remain independent.

**Font**: Replaces the primary Claw Sans look with the slightly narrower, legible **Barlow Semi Condensed** family. QAM Appearance offers Light (300), Regular (400), Bold (700). The FPS Bold option uses the actual Bold font at the same point size, rather than faux-bold, when available. If fonts are unavailable, the existing Claw Sans and faux-bold remain safe fallbacks.

To avoid shipping font files directly, the Decky backend downloads the three weights on initial startup from an immutable Google Fonts revision and verifies the canonical Git blob hash of each file. **Internet access is required on first install.** Once downloaded, the fonts are cached locally and work offline. If Google Fonts is unreachable, the original font remains in use; restarting Decky online retries. Source and license:
- https://github.com/google/fonts/tree/89f5431ff0db41bd2fe3f7ba21a723a01622428b/ofl/barlowsemicondensed
- https://github.com/google/fonts/blob/89f5431ff0db41bd2fe3f7ba21a723a01622428b/ofl/barlowsemicondensed/OFL.txt (SIL Open Font License 1.1)

**Test**: Install the v0.2.4-test.7 ZIP. Restart Decky once online. The QAM Appearance font status should say Barlow Semi Condensed available. Start a 64-bit Vulkan game with the experimental launch command, check renderer ACTIVE, then compare Light/Regular/Bold; restart the game if the font doesn't reload. Next, change separators to red and VRAM label to green. Confirm only separators change. Toggle FPS bold; font size must stay unchanged. Stable v0.2.3 and user-confirmed v0.2.4-test.6 remain published and unchanged.

---

# Claw Metrics v0.2.4-test.6 — gamepad color editor

Based on the verified working `v0.2.4-test.5` layout. Keeps the one-line overlay, inner spacing controls, bold FPS, the explicit Vulkan launch path, and all sensor options.

## What's new

The **BOJE / COLORS** section in Decky QAM includes a controller-operated color picker (hue, saturation, lightness) for:
- Numeric values / clock / DRAW (shared `text_color`)
- Vertical separators between categories (**independent** from VRAM)
- FPS label and FPS number (separate controls)
- CPU, GPU, RAM, VRAM and BATT category labels
- Frametime graph

The existing defaults are kept as the initial palette. Values are saved as six-digit RGB colors, validated in Python, and applied to both MangoHud configs. `Vrati zadane boje` resets **only** the colors.

**Technical compatibility:** stock MangoHud 0.8.1 draws separators with `params.vram_color`. The experimental native patch changes that to a new `horizontal_separator_color` parameter, making independent separator customization work; stock MangoHud will still tie separator color to VRAM. This test is for our **experimental Vulkan** launch command.

## Test

Install the Decky ZIP, restart Decky if needed, launch a 64-bit Vulkan game with the experimental command, and confirm renderer status **AKTIVNO**. In QAM, open **BOJE / COLORS**, choose a color, move the HSL sliders and confirm. The game overlay should update without restarting, as in the preceding test. Try separator bright red and VRAM label green to verify the colors are independent; then restore default colors. Changes outside a running game are persisted for next launch.

If color changes do not refresh automatically in your game, re-open the overlay or restart that game. Do not change system MangoHud, OS files or Panel de Control settings.

**Status:** compiled in CI, not yet device-tested for the color editor. The confirmed functional prior `v0.2.4-test.5` release remains available.

---

# Claw Metrics v0.2.4-test.5 — uniform spacing across ALL metric groups

Built from the working `v0.2.3` baseline; retains the working experimental Vulkan layer integration confirmed on the MSI Claw in v0.2.4-test.3.

Changes compared with test.4:
- The **FPS** label, number and frametime in ms now use one group with equal interior spacing.
- **RAM**, **VRAM** and **BATT** use the same single-cell layout as the now-working CPU and GPU blocks.
- **DRAW** and **time** are already single-text cells; their inter-group spacing is controlled by existing horizontal gap settings.
- The numeric FPS value is drawn with additional left/right strokes (+/-1.1 px and +1.8 px) without increasing font size. This is faux-bold, not a distinct bold font. The prior +0.8 px stroke was too subtle.
- All functionality remains in **one horizontal line**. Existing QAM sliders and normal MangoHud fallback are preserved.

## How to compare
Install the ZIP in Decky, use the newly copied experimental Vulkan launch command, keep the SteamOS overlay disabled. Confirm renderer diagnostic `AKTIVNO`. Turn on `Jednaki razmaci: FPS, CPU, GPU, RAM, VRAM, BATT`; adjust `Razmak unutar grupa` to 3–5 px; toggle `Podebljani FPS broj` and compare just the numerical FPS. Changes should appear live as in the last hardware test. If text clips or any metric disappears, turn off the compact setting or restore v0.2.3 command.

This version has **not** been device-tested. GitHub compilation passing is not sufficient proof of on-device behavior.

---

# Claw Metrics v0.2.4-test.4 — uniform inline CPU/GPU + bold FPS

This experimental version changes **only the custom renderer**. It retains one single horizontal row, all existing metrics, and the known-working Vulkan launch integration from test.3.

- The CPU/GPU sections use the same adjustable **inner gap** between label, load, temperature, clock and power. They are no longer separate right-aligned four-character-wide table cells.
- `Razmak unutar CPU/GPU (px)` (0–16 px, default 4 px) controls that gap.
- `CPU/GPU vrijednosti u jednom redu` toggles the custom layout on/off for comparison.
- `Podebljani FPS broj` makes the **numeric FPS** slightly bolder by drawing an additional subpixel stroke. **Font size does not change.** This is faux-bold, not a separate bold font.
- The old experimental FPS* diagnostic was removed in v0.4.11. The default label is FPS; custom labels remain supported.
- The four previous spacing controls remain. Stock MangoHud and Panel de Control are left unchanged.

## Test steps

Install this version and use the **experimental Vulkan 64-bit launch command** in a single game. Keep the built-in SteamOS performance overlay off. While the game runs, verify `AKTIVNO` under renderer diagnostics. Compare CPU/GPU with `CPU/GPU vrijednosti u jednom redu` off/on; adjust `Razmak unutar CPU/GPU` between 2 and 10 px. Toggle `Podebljani FPS broj` to compare. Other metrics should stay in the same single top row.

This native change is CI compiled but has **not** been tested yet on your MSI Claw hardware. Keep the working v0.2.3 for rollback.

---

# Claw Metrics v0.2.4-test.3 — Vulkan layer diagnostic

The previous test reported NIJE AKTIVNO on MSI Claw A8 / official SteamOS despite using the experimental launch command. This release is a **diagnostic experiment, not a confirmed fix**.

Changes:
- Custom Vulkan explicit layer uses a **unique layer name** `VK_LAYER_CLAW_METRICS_overlay_x86_64`, rather than colliding with system MangoHud.
- Install a discoverable but inactive-by-default JSON manifest at `~/.local/share/vulkan/explicit_layer.d/ClawMetrics.test3.x86_64.json`. The manifest does not automatically load the layer for other games; it needs the launch option. This is a user-level file, not a modification of Valve's OS files.
- Launch command requests the custom layer and sets `DISABLE_MANGOHUD=1` to prevent interference from system MangoHud.
- Diagnostics scan process library mappings and selected environment variables. No process command lines, passwords, or raw environment strings are shown.
- Existing stock v0.2.3 configuration stays unchanged; use its original launch command to revert.

**Testing:** Install v0.2.4-test.3 ZIP, restart Decky, copy the newly generated EXPERIMENTAL launch command (do not reuse the command from test.2), replace all launch options for one 64-bit Vulkan game, and relaunch the game. While running, select **Provjeri koristi li igra eksperimentalni renderer**. Read the counts:
- `native` > 0: our library was loaded.
- `zahtjev za slojem` > 0 and `native` = 0: environment reached a process but the library did not load.
- `testni config` > 0 but `zahtjev za slojem` = 0: game got config but not Vulkan request.
- Both zero: command may not have reached game, or process inspection is restricted. Do not claim a specific cause without more data.
- `manifest` = NE: on-disk manifest was not created/accessible.

The Vulkan layer has been compiled in CI, but its behavior with Proton/Steam Runtime on MSI Claw still requires hardware confirmation.

---

# Claw Metrics v0.2.4-test.2 (experimental SteamOS Vulkan injection)

**This is NOT a stable replacement for v0.2.3.**

The v0.2.4-test.1 layer was generated with implicit-layer enable/disable fields but was searched through `VK_LAYER_PATH` (an explicit layer path), so QAM controls could save values without the customized library actually loading. v0.2.4-test.2 removes those implicit fields and uses an explicitly requested Vulkan layer with `VK_ADD_LAYER_PATH` to avoid overriding other system layer search paths.

**How to test**: install the test.2 ZIP through Decky, restart Decky, enable the game-specific experimental launch option from the QAM *Activation* section, and fully restart a **64-bit Vulkan game**. Do not append the old `mangohud %command%` command. Keep SteamOS performance overlay off. Set graph width to 80, then 180 (or change gap) and restart the game between tests. If a value changes visually, the experimental renderer is working.

Two diagnostics:
- Older builds used `FPS*` as an experimental-config diagnostic. Starting with v0.4.11 the normal default is `FPS`; use the runtime diagnostics to verify the modified library.
- With the game running, open QAM and press **Provjeri koristi li igra eksperimentalni renderer**. Only `AKTIVNO` means the modified `native64/libMangoHud.so` was found in the process map.

If it shows `NIJE AKTIVNO`, this might be due to the game using a 32-bit Vulkan runtime, a sandboxed path, or another layer taking precedence. If the game refuses to start, replace the launch option with the original v0.2.3 command. The stable MangoHud and Panel de Control are not changed.

## Original v0.2.3 documentation

# Claw Metrics v0.2.3

Decky QAM controls for MSI Claw A8 Z2 Extreme on official SteamOS. Generates a per-game MangoHud profile; the launch option remains necessary.

## Appearance

Content-width horizontal row with a rounded translucent dark background and manual X/Y placement. Configuration uses horizontal_stretch=0, position=top-left and explicit offset_x/offset_y. Native top-center's horizontal branch ignores offset_x, so manual placement deliberately uses top-left. X/Y are measured from the left/top edges, not as offsets from the center. Existing top-margin settings migrate to Y; default X is 8 px.

Extra vertical padding is expressed in pixels and mapped to cellpadding_y using the font size, so its effect is independent of the chosen text size. MangoHud still adds its fixed 5 px window padding. Horizontal window padding is hard-coded in this renderer and is not exposed as a working control. Keep hud_compact=0 to prevent the battery-time overwrite bug.

A licensed DejaVu Sans subset, renamed Claw Sans, ships in assets/ClawSans.ttf.gz.b64. The backend decodes it into ~/.config/ClawMetrics/ClawSans.ttf, makes it readable (0644), and verifies its SHA-256. Both font_file settings point to that profile location. There is no fontconfig or host /usr font dependency. QAM shows whether the actual installed bytes passed validation. Attribution/license ships in assets/FONT-LICENSE.txt.

The appearance preset uses 18 px text, 80% background, 10 px corner radius, X=8/Y=8 and 8 px extra vertical padding. Old size/opacity preferences are preserved until the preset button is pressed. Colors follow the supplied reference: green FPS/graph, cyan CPU, green GPU, purple RAM and pink VRAM. The font is similar to the concept, not an exact identification of its font. Separate oversized FPS, exact icon-plus-percentage combination and exact mockup proportions are not supported by this renderer.

## Elements menu

Expand groups, switch individual metrics, move visible groups using arrows, hide with × and restore with Add Element. Order and options survive restarts. CPU/GPU load are the Always metrics within each enabled group. Nine supported GPU fields are exposed rather than inventing unseen entries from the photograph's 13-option list. Available sensors depend on the hardware. VRAM clock/temperature render in the VRAM block and require both GPU and VRAM enabled. Frametime milliseconds belong to the FPS block; the graph can be moved separately. Battery icon and percentage are alternative render modes.

## DRAW and TDP

The Decky host samples battery discharge power every two seconds and writes readable draw.txt. MangoHud reads that text with cat; games do not need Python. Values use power_now, or current_now × voltage_now with sysfs unit conversion. While charging or without a valid sensor, DRAW -- is shown rather than charging watts mislabeled as total device consumption. The task is cancelled on unload. CPU/GPU watts remain separate sensors. Applied TDP readback from Panel de Control is still unavailable; no fake value or power-limit write is made.

## Installation

Install ClawMetrics-v0.2.3.zip from Releases, restart Decky Loader to install the font and regenerate the profile, then restart the game. Launch options do not change. Select Primijeni izgled prijedloga for the reference-style preset. Keep the system performance overlay disabled to avoid duplication.

## Verification and limits

CI runs Python regressions (migration, order sanitization/persistence, submetrics, compact-mode safeguard, font checksum/readability, background task lifecycle and discharge-power units), TypeScript checking, frontend build and ZIP content/version checks.

CI also compiles a headless ImGui 1.89.9 probe, the ImGui version pinned by MangoHud v0.8.1. It uses the same window positioning, table-sizing, text-drawing, rounding and battery-column traversal with fixture metrics. Manual coordinates must match the configured X/Y, increasing padding must increase the background height, labels must fit, and the installed font must have proportional glyph advances. Downloaded source files are hash-verified. Locally run: python tools/check_native_layout.py, or supply --imgui-dir with the pinned sources.

The fixture covers default and reduced rows, explicit X/Y movement, zero/default/maximum vertical padding and a compact preset at 1280 px. A manual-position reset restores X=8/Y=8 without changing other options. The compact-preset button is explicitly labeled Uži red: manji font i bez MHz. It uses a 12 px font, X=8/Y=8, 4 px extra vertical padding, and disables CPU/GPU clock submetrics to retain headroom at 1280 px. Other submetric preferences are preserved. This is a local renderer check, not a Vulkan injection or device screenshot. Native controller focus, actual game sandbox access, exact SteamOS MangoHud version and device visual appearance still require the Claw. Different metric values, lower game resolutions, larger fonts or excessive sensors can exceed screen width; reduce text size/options in that case. No automatic font shrinking is claimed. Moving a row cannot make a row that is wider than the game fit; use the compact preset or disable optional sensors in that case. Independent FPS size would require changes to the native renderer, not another config slider.

### Crash Session Recorder (test.61)

Recording starts automatically when the backend detects the exact Claw Metrics
native library mapped in a process. Detection runs every five seconds, even
with QAM closed. Three consecutive checks without the library finish the
session as `overlay_unloaded`; restricted process inspection does not end it.
A launch command or installed library alone does not trigger recording.
After reboot, the old interrupted session is retained; a new session starts
when the overlay loads again. This detects library loading, not proof that a
frame was drawn, and cannot record freezes occurring before that detection.

**Advanced → Diagnostics** still offers manual start/stop and ZIP export.
Manual stop pauses auto recording until the overlay has closed. A normal
plugin unload (including Decky restart/update) is labelled `plugin_unloaded`.

The ZIP is saved under `~/.config/ClawMetrics/diagnostics/`; its full path appears
in Diagnostics. Open Desktop Mode, copy that ZIP and attach it for analysis.
No report is uploaded automatically. Reports include the recorded OS/kernel,
overlay settings at start and last sample, game IDs, available AMD GPU/battery
readings, memory, system load and bounded journal extracts. FPS is not sampled.
Missing sensors are empty values; CPU/GPU power are not interchangeable with
battery draw. Logs are filtered to the session's boot and time window. Previous
boot logs may be missing if the OS does not persist its journal; this feature
does not change journald configuration. Common credentials, IPv4 addresses and
home usernames are redacted, but review the report before sharing it.

Telemetry is flushed and fsynced every five seconds. A hard freeze can lose the
last samples. Up to five sessions are retained with an 8 MiB telemetry limit per
session; starting a sixth deletes the oldest session and its exported ZIP.
`interrupted` means an unclean end (power loss, killed backend or reboot), not
proof of an overlay crash. Compare otherwise similar sessions with the overlay
enabled and disabled. SteamOS, Bazzite and other systemd Linux variants use the
same recorder; sensor and journal availability still need device testing.

### Pending test.62: live style reload and journal export

The file watcher now signals a pending reload; configuration parsing runs at a
render-thread frame boundary. Upstream parsing changes global HUD element lists,
so locking only the final parameter assignment allowed those lists to change
while they were being drawn. Vulkan font refresh now runs before ImGui NewFrame,
rather than first rebuilding the atlas after that frame's draw data was created.
The original notifier fails the thread-boundary regression; the corrected watcher
passes 24 atomic file replacements with AddressSanitizer/UBSan (leak detection is
disabled in the restricted test process). This test uses real inotify and native
notifier code with a stub parser. It does not execute the game's Vulkan rendering
or prove the cause of the reported game crash. Device confirmation remains needed.

Journal export normalizes stored UUID boot IDs to 32 hexadecimal characters.
Reports now include journal success/exit status and mark filtered logs unavailable
when collection fails, rather than incorrectly suggesting there were no errors.

### test.64: additional FPS and memory readings

In **Metrics → FPS**, enable **Average FPS** and **1% low FPS**. Statistics use
presented frame times in a rolling 60-second window, capped at 30,000 frames per
swapchain. Average FPS is frame count divided by total frame time; 1% low is the
reciprocal of the mean duration of the slowest ceil(1% × frame count) frames.
The low value shows `--` until 100 samples exist and recalculates at most twice
per second. Long stalls remain included. Counters restart with a new swapchain
or after both FPS statistics are disabled. These are presented-frame statistics,
not a measurement of input latency or a separate count of generated frames.

In **Metrics → RAM**, enable **Game RAM** and **SWAP**. GAME is the resident
memory of the process hosting the injected overlay (GiB), not the total memory
of every Wine/Proton process. SWAP is the system-wide used swap amount; zero is
valid. A failed process-memory read shows `--`.

All four are off by default, saved per style, and available in horizontal and
vertical Claw layouts. Individual colors and font weights are under Colors &
Font → FPS/RAM. The options require the bundled native renderer; the stock
fallback stays unchanged. The primary FPS number alone retains FPS scaling.

### test.67: overlay backgrounds and charcoal plugin theme

**Colors & Font → Background** provides a solid RGB color or a linear/radial
multistop gradient, with 2–8 editable colors and stop positions. Linear mode has
an angle control; radial mode has center X/Y and spread controls. Background
opacity uses the same existing opacity setting. New styles store background
settings; legacy styles without a background leave the current choice intact.
Solid mode remains available in stock MangoHud; gradients require the bundled
Claw renderer. Rounded corners follow Layout and gradient sampling uses pixel
space, keeping radial gradients circular on wide HUDs.

The plugin UI uses charcoal surfaces, subtle borders, light icons and blue
active controls. Existing HUD metric colors are preserved. Software Vulkan
validation covers gradient vertex colors, opacity and live layout changes;
physical-device visuals and controller navigation remain separate checks.

### test.69: background outline and slider sizing

Background now includes **Outline**, with an RGB color, 1–6 px width and
independent opacity. It follows rounded corners, stays inside the HUD rectangle
and remains visible with a 0% background fill. Outline settings are stored with
the background in each saved style; existing styles default to outline off.

Background controls reuse the Layout slider's PanelSectionRow and safe inset
wrapper. The shared native SliderField explicitly requests `layout="below"`
and `childrenContainerWidth="max"`, so the empty native label cannot leave a
fixed inline control column wider than a nested card. Control-group widths and
box sizing are constrained consistently. The frontend test checks that API
contract and endpoint callbacks; actual SteamOS control geometry/navigation
still requires device verification.

### test.70: one report export action

Diagnostics shows a single **Export Crash Report** button plus the date, state
and sample count of the latest ended session. A currently recording session is
excluded; the prior ended session can still be exported while a new game runs.
The status list is refreshed immediately before export to pick the latest
available session. Older sessions remain retained on disk without repeating
export buttons. If only the first active recording exists, stop it before
exporting. Recording, retention and report contents are unchanged.


### test.71: compatibility evidence and independent logs

Crash reports now query GPU, Decky/Steam helper and warning logs independently within the recorded boot and session window. Each query has its own 2500-line / 512 KiB output bound and collection status. General RGB floods no longer displace the dedicated query results. Logs remain bounded and may be incomplete.

`compatibility.json` records read-only device model, OS, architecture, DRM driver, named hwmon channels and battery-node availability at session start. It excludes serial numbers and does not modify hardware, TDP, OS or renderer settings. Missing nodes are unavailable, not zero. Discovery does not certify sensor accuracy or support. Old sessions explicitly report missing inventory. Legion Go 1 / Bazzite 44 is a test target, not yet device-verified.


### test.72: shorter Steam launch option

Activation now copies `~/claw-metrics %command%`. A create-only symlink in the detected user's home points to the existing persistent launcher, preserving its environment, argument forwarding and missing-assets fallback. No PATH or fixed username is required. Steam must expand `~` to the same user's home; verify this on each OS. Existing launch options remain valid. Existing files and foreign symlinks at that name are never replaced; Activation falls back to the old absolute path when the alias is unavailable.


### test.73: first installable modular overlay preview

After installing, fully restart each running game once to load the new native library. Keep your current launch command. Open **Layout → Modular layout · preview** and choose **Two rows** or **Graph focus**. The **Use modular layout** switch returns to the classic renderer. New installs/old profiles stay classic until you choose a modular layout.

Import **Export layout** JSON from the existing DevLab editor using **Import DevLab JSON**. Decky also edits the screen anchor/offset and each group's row/column direction, visibility, scale, gap and padding. Detailed element selection, nesting and reordering are authored in DevLab; this first Decky editor is not a drag-and-drop canvas. Export returns the latest document shown in the UI. Settings retain the complete document; an automatic `modular-layout-backup.json` copy is kept in the plugin's user config folder. JSON imports are bounded and validated before replacing settings.

Saved styles include modular mode and its document. Older styles restore classic mode without destroying the currently retained modular document. Fonts, token colors, global solid/linear/radial background, opacity, rounding and outline use the existing appearance controls. Node color/background overrides remain supported. Filled area is opaque, line + fill remains translucent, and all six graph shapes are supported. Numeric slots reserve width so changing readings do not continuously resize panels. Graph histories are resampled to at most 64 points per graph. Only the first selected GPU is used; battery icons are not a separate modular token in v1.

In modular mode the tree owns visibility and geometry; classic metric/position/padding controls do not rearrange it. The generated profile enables sources required by visible tree elements. Missing sources show `--`; TDP/DRAW shell error text cannot expand the HUD. The loader publishes complete immutable documents between frames. Invalid or partially written files keep the last valid native document. Vulkan draw commands honor ImGui vertex offsets for large layouts.

Validation: backend/style migration and strict JSON tests, mocked Decky callbacks, browser width checks at 350 px, hash-verified ImGui fixtures with the packaged Barlow font at 1280x800 and 1920x1080, legacy software-Vulkan regression tests and modular software-Vulkan transitions, font reload, gradients/outlines, all graph modes and a >64K-vertex document. These checks do not certify handheld rendering, gamepad navigation or hardware readings. The native release pipeline and ZIP-content checks must pass before this prerelease is offered for download.

## License and Free Layout (v0.4.1)

Claw Metrics original code is GPL-3.0-only; see [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md). Third-party licenses remain unchanged.

Free placement is now the only editing mode. Open the fullscreen editor to edit groups and individual readings directly; every group uses explicit X/Y positions. Imported or previously saved structured layouts are measured with their actual bundled fonts and converted to free positions in the editor draft, including hidden nested groups and fitted graph widths. The original saved layout stays intact until Apply or Save. Existing active legacy layouts still render through the compatibility reader. The overlay anchor and appearance are preserved during migration; blank overlays start transparent, and factory templates retain their authored background.

Use **Overlay → Position** for the anchor and overlay offset, and switch **Snap / smart guides** on or off. Select an element and use **Edit → Size & position** for element X/Y, or drag its move handle. Y → D-pad moves by 1 px, then Y confirms / B cancels. Layers follow sibling order, Backward / Forward; Move to group and Add group preserve the tree. The **Align** tool distributes selected free elements without changing the layout mode. Apply saves the editable document; restart the game after updating when required.


### Individual metric typography
In the Overlay editor, choose a text metric → Edit → Style → Font family. Each bundled family is displayed at 24px in its actual selected regular, italic or slant cut. Use global font restores the overlay default; Font style independently selects Normal, Italic/Slant or Use global style. Barlow has only the bundled normal cut. Local weight remains independent. Saved layouts, styles and both renderers preserve the choice.
