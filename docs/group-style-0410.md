# Copy and paste group styles (0.4.10)

1. Select a non-root group in Edit, open Style, change the properties you want, and choose Copy style.
2. The Elements list displays the clipboard source. Check one or several destination groups; choose Paste style. While the style clipboard is active, style targets can include position-locked or structured groups, but Align is still available only for unlocked visible siblings in a free parent.
3. Choose exactly the properties to transfer or Select all. Background color, background opacity, corner radius, outline enable/color/thickness/opacity and font weight are independent. Unset values restore automatic/inherited defaults; opacity alone is visible only on a group with a background fill. Group font weight is supported by both renderers; individual reading colors remain their own properties.
4. The preview changes without committing. Apply to N groups commits a single undo step; Cancel or Back returns to the selected list without changes. Geometry/position data, child contents, IDs, visibility and locks are not transferred. Save/apply the layout normally. Clear copied style exits the temporary clipboard. The copy is a snapshot, not a live link.

Both existing transform handles now show a 22px surface and 12px glyph, half their former visual size. The pointer target remains 44px and uses the existing nonoverlapping placement algorithm, including at the screen edges.

The clipboard and the preview are editor-only. No renderer protocol, native compiler input or layout schema is changed. Browser coverage checks the actual shared editor, interactive preview/cancel, one-step undo/redo, all properties and locked target geometry. Physical SteamOS touch/controller validation is still required.
