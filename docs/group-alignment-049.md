# Group alignment and spacing (0.4.9)

In Free Layout, check the boxes next to two or more visible and unlocked groups within one parent. The Align button appears automatically. Checkboxes remain available without a separate selection mode. Select Clear or Back to return to ordinary editing.

Align objects: left, horizontal centers, right, top, vertical centers and bottom relative to the selected groups' bounding box. Distribute spacing: choose horizontal and/or vertical gaps in logical pixels and apply each independently; the first group in that axis stays fixed and the rest follow in their existing spatial order. Group sizes are measured from the real preview, independent of zoom. Fractional rendered sizes round to the nearest supported integer position. Out-of-range positions reject the whole operation rather than clamping some groups.

Each command commits one undo step. There is no snap during alignment; existing Grid/Snap are unchanged. Only direct siblings are eligible together to avoid double movement across nested coordinate systems. A locked group cannot be selected; locked descendants still follow a movable group without altering their local coordinates. Visibility, other groups, renderer transport and saved layout schema are unaffected. Selection is editor-only.

Geometry tests cover each direction, unequal dimensions, independent spacing, missing/invalid selection, coordinate bounds and locked descendants. Headless Chromium exercises actual checkboxes, measured geometry, contextual toolbar and undo/redo. Physical handheld navigation remains unverified.
