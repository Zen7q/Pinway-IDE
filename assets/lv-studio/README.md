# Pinway Display engine

Offline Rust/WebAssembly build of LV Studio 0.8.2, adapted for Pinway. The source
revision and executable resource hashes are recorded in source.json. LV Studio
and LVGL retain MIT licenses; see LICENSE, THIRD_PARTY.md and notices/.
Upstream source: https://github.com/georgewoodall82/lv-studio .

Pinway supplies the editor theme and accent and connects Save/Export to the
project. The local bridge bundles the document, imported images and fonts.
`.pinway/display-lvgl.json` is included in portable `.pw` projects. Generated
files appear in `src/pinway_lvgl`. User event implementations are preserved;
modified generated files produce a conflict instead of being overwritten.

Rebuild with the wasm32-unknown-unknown Rust target, wasm-bindgen-cli 0.2.130
and wasi-sdk 35 installed:

```
WASI_SDK=/absolute/path/to/wasi-sdk node scripts/build-lv-studio.mjs
```

Source adaptation: scripts/lv-studio-pinway.patch. The editor runs locally
without a service or remote page. Old layouts remain in Classic editor and are
not automatically converted into LVGL widgets.

Generated UI code needs the matching LVGL 9 library and initialized display/input
drivers. Call ui_init() after creating the LVGL display. The generated README
lists required configuration. Run previews locally and does not control a board.
