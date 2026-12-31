# Overlay editor (0.4.6)
The left panel is a fixed-width region with three persistent tabs. The right-hand preview remains fixed while the left body scrolls. A / touch on an element opens its inspector. LB/RB cycles the tabs (Alt+Left/Right when using a keyboard). B returns from the inspector, creation form or global settings before closing the editor.

- **Elements**: expandable groups, preview selection, visibility, reorder, plus Add element. The root group remains editable. X opens the add picker with separate readings, icons, indicators and groups.
- **Edit**: Size & position, Style and Data expose only settings applicable to the selected item. Scale/resize and action controls are accessible independently; Y retains move/scale behavior. A group can be edited directly or expanded in Elements.
- **Overlay**: Position (eight supported anchors, offsets, snap and smart guides), Appearance (background), Typography (font settings and metric colors). Preview, undo/redo, save and apply remain accessible.

All editable groups use free placement. Legacy layouts migrate from measured positions when opened; their saved originals are untouched until Apply or Save.

The interface retains existing Claw Metrics visual tokens, avoids nested card/accordion stacks, and uses the project's existing native Decky controls.

## Design audit
Reviewed Unslop AGENTS.md and Skill; used Unslop CLI 2.1.2. The original scoped Studio.tsx + extracted studio-css.ts CSS achieved 76/C with 28 findings. After reorganizing and using semantic CSS tokens, the scoped audit achieved 100/A+ (no findings). This does **not** certify the rest of the application or actual handheld accessibility. Existing frontend components have separate longstanding findings. Actual Chromium fixtures exercise the fixed preview, layout transport, resize and navigation at different sizes; SteamOS controller mapping still requires hardware validation.
