# Metric icons (v0.4.5)

Open the Overlay Editor, choose an existing group (or the overlay root), and
select **Add metric** / **Add to group**. The **Metric icons** gallery contains
15 original monoline symbols: FPS, CPU, GPU, RAM, VRAM, battery, clock, power
draw, TDP, temperature, fan speed, frametime, clock speed, voltage and swap.

Every icon is a separate node. It can sit beside, above or below a reading,
replace a text label, be duplicated, hidden or removed, and participate in
groups or Free Layout. The initial size is 22×22 physical pixels. In the
inspector use **Icon size (px)** (8–240), **Icon color**, and the existing
position, padding, background, visibility and outline controls. **Scale
element · Y** and corner/side handles work like other graphics; if a box is
rectangular the symbol is centered and retains its proportions. Apply or
save the layout as usual. Existing layouts are not modified automatically.

The default icon color follows the related metric palette. An explicit color
override is independent of the metric's number or label. Icons are presentation
elements, not sensors: the Advanced renderer draws SVG from a 24-unit viewBox
without inventing telemetry or embedding raster files. The Native renderer
draws the same original points with bounded round stroke primitives; shapes
do not depend on an icon font or a live sensor reading. The single source
of geometry is `src/modular/metric-icons.json`; `python
tools/generate_metric_icons.py --check` verifies the generated native header.

The document remains v1 and the native transport uses existing V6/V7/V8.
Older versions don't understand the new icon tokens, so keep v0.4.5 or
newer installed for icon-containing layouts. No new gauge or rule engine is
introduced in this release.
