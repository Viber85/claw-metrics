# Free Layout touch editing · 0.4.8

Select a metric or group by tapping it or using Elements. Two 44 CSS-pixel handles are positioned outside the selected bounds and kept inside the viewport: Move (four arrows) and Scale (diagonal arrows). Only handles begin transforms. A selected free element's exact X/Y inputs or D-pad nudges remain unsnapped. Scale adjusts width and height independently unless Lock proportions is selected; text glyphs retain their intrinsic proportions. The Y transform mode and precise numeric dialog remain available.

Grid and Snap in the preview footer are independent. The eight logical-pixel grid follows the selected group's content origin and highlights every fourth grid line. At very low zoom minor spacing is coarsened visually; snap still uses the eight-pixel logical grid and nearby smart guides.

Hold either numeric stepper for repeated one-step adjustments; release, cancel, blur, unmount and reaching an endpoint stop the repeat. A short tap is exactly one step. The controller's OK press/release events use the same repeat mechanism.

Lock position & size in Size & position prevents direct moves, reparenting and scale of that element. It remains selectable and can be unlocked; a parent group's movement still carries all its children. The optional boolean is saved with the layout and presets and is omitted from native transport. Renderer geometry and data are unchanged.

Validation: real Chromium selection, two handles, hit area, grid/snap independence, move/resize, lock and parent movement, hold/cancel/release, undo/redo; pure geometry/metadata tests; scoped Unslop audit. Actual SteamOS controller mapping and physical touch remain for handheld testing.
