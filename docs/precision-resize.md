# Precision resizing (v0.4.4)

Select a visible reading or a group in the Overlay Editor. Eight handles remain
the same physical size regardless of preview zoom. Corner dragging preserves
the aspect ratio; side dragging resizes the layout box on that axis (graph or
separator dimensions, group offsets and reading minimum widths). Text
glyphs are **never** stretched independently; a reading's intrinsic size,
numeric layout limits and integer rounding can constrain the requested box.

In Free Layout, resize edges snap to neighboring edges/centers if Snap is on.
West/north handles keep the opposite edge fixed within the signed placement
bounds. Previously saved structured layouts are measured and migrated to free
placement before editing.

In the element inspector choose **Scale element · Y**, or press Y. Enter
width/height in physical pixels (use the corresponding Set button), or a
percentage relative to the starting size. Lock aspect ratio is on initially.
D-pad adjusts requested size by one pixel; X switches between adjustment and
focus navigation. Y confirms; B cancels. Touch users can use the dedicated
increment buttons. Cancel is non-destructive; a confirmed transform is one
undo step. The actual rendered bounding size is displayed for constrained
values. Apply layout saves the document as before.

Group scale modifies the inheritable font size once and recurses over explicit
graph/separator dimensions, padding and free child coordinates. Graphs from
legacy layouts preserve their measured width as an explicit editable size. A proportional resize stops at document bounds. Per-node font
scale is now 50–300%; Native and Advanced share v1 layout geometry and the
existing V8/V7/V6 transport. This release adds no raster enlargement to the HUD.
Older installed builds support up to 250%, so use the new release for layouts
with larger scales. Existing saved layouts do not change unless edited.

Tests include the browser editor pointer and keyboard paths, persistent
geometry, one-step undo/redo/cancel, schema & native validation, and all prior
native/Advanced live renderer checks. SteamOS controller focus and real
handheld performance still need real-device testing.
