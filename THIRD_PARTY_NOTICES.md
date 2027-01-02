# Third-party notices
Claw Metrics original project code is licensed under GPL-3.0-only. This does not relicense third-party components; the copyright and license of each component remain applicable.

- MangoHud 0.8.1: original MIT license, copyright flightlessmango and contributors; see assets/MANGOHUD-LICENSE.txt. Native build scripts and modifications are provided in this repository; upstream https://github.com/flightlessmango/MangoHud/tree/v0.8.1 . The release tag's GitHub source archive and workflow describe how to rebuild the shipped binaries, including pinned dependencies.
- Claw Sans (modified DejaVu Sans): assets/FONT-LICENSE.txt.
- Barlow Semi Condensed and Inter: SIL Open Font License, bundled in assets/fonts/OFL.txt and assets/INTER-OFL.txt respectively.
- Decky, React, React Icons and other dependencies: respective upstream licenses and notices, as identified by package-lock.json; included notices in the release licenses/ directory. Decky API/UI (LGPL-2.1, used via Decky runtime), React and React DOM (MIT), tslib (Microsoft license), React Icons (MIT). Font Awesome Free 5 icons © Fonticons, Inc., CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/); colored/sized in UI. Feather icons © Cole Bemis, MIT (https://github.com/feathericons/feather/blob/master/LICENSE); styled in UI. Icons are imported through react-icons.
- Panel de Control (https://github.com/Hooandee/panel-de-control) inspired the free editor workflow. The Free Layout code in v0.4.1 is implemented in Claw Metrics' existing model and native geometry engine; it does not copy Panel de Control source files.

The Advanced renderer's Steam notification-composition discovery is adapted from Hooandee/Panel de Control (`src/platform/overGameComposition.tsx`, GPL-3.0; https://github.com/Hooandee/panel-de-control). This project retains the GPL-3.0-only license; the local telemetry bridge and rendering are Claw Metrics code.

The exact corresponding Claw Metrics code and build scripts for each release are available via its GitHub tag.

## Selected overlay fonts (v0.4.13)

Anybody, Georama, Archivo, Tomorrow, Victor Mono, Quantico, Bai Jamjuree, Science Gothic, Chakra Petch, Kanit, Red Hat Display, Atkinson Hyperlegible Next and Urbanist are distributed under their respective SIL Open Font Licenses. Their original notices and licenses are packaged as `assets/fonts/selected/<family>-OFL.txt`. Source files are obtained from the immutable Google Fonts tree identified in `tools/build_font_pack.py`; variable-derived static faces have distinct internal Claw names. The manifest records the original file and verified static TTF checksum for every face. The browser WOFF2 assets are derived from those same static TTF bytes.
