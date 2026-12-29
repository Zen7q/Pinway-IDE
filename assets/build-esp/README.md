# ESP Breadboard illustrations

Existing SVG/Fritzing graphics, imported without redrawing the boards. Sources are pinned to commits. Adaptations: names/coordinates, common power nets, underside-only contact overlays omitted where marked, inert contact anchors for Wokwi. Source licenses apply to the individual graphics, not unrelated Pinway code.

- [ESP32 DevKit V1 — WROOM-32 (30-pin)](https://github.com/wokwi/wokwi-elements/blob/5178c0cc1b455719fdf562169293797e29d73dac/src/esp32-devkit-v1-element.ts) — Wokwi contributors; MIT.
- [ESP32-DevKitC V4 — WROOM-32 (38-pin)](https://github.com/elma-iot/ELMA-IoT/blob/f1dc9ab5be9dcb2095e22c31ea6d21a25da5ae83/Docs/svg.breadboard.ESP32%20DevKitc%20V4_ce08f31c35c5981bbe852cf0263a676b_3_breadboard.svg) — Murat Atasoy, Adil Yildiz; ELMA-IoT distribution; MIT.
- [ESP32-C3-DevKitC-02 (30-pin)](https://github.com/mkjanke/Fritzing-Parts/blob/6e7f8b1c2a83cf98eb58b2f2921323fd4170c986/ESP32-C3-DevkitC/ESP32-C3-DevKitC-02.fzpz) — Werner Rothschopf (modified to ESP32-C3-DevKitC-02 by MJ); GPL-3.0-only (illustration only; source SVG included).
- [ESP32-C3 SuperMini (16-pin)](https://github.com/elma-iot/ELMA-IoT/blob/f1dc9ab5be9dcb2095e22c31ea6d21a25da5ae83/Docs/svg.breadboard.esp32-c3-super-mini-tht_1_breadboard.svg) — Peter Van Epp (vanepp in forums); MIT.
- [ESP32-S3-DevKitC-1 (44-pin)](https://github.com/langhua/fritzing-parts-langhua/blob/64f6403198e37004590309bb4e55e73263c60725/fzpz/ESP32-S3-DevKitC-1.fzpz) — Shi Jinghai; CC-BY-SA-3.0.
- [ESP32-S3 SuperMini (18-pin)](https://github.com/elma-iot/ELMA-IoT/blob/f1dc9ab5be9dcb2095e22c31ea6d21a25da5ae83/web/esp32-s3-supermini-breadboard.svg) — Peter Van Epp (vanepp in forums); MIT.
- [Seeed Studio XIAO ESP32C3](https://github.com/Seeed-Studio/fritzing_parts/blob/aec4c5d84a93a3ecac34c1e2fb5de92975d1ddcc/XIAO%20Boards/Seeed%20Studio%20XIAO%20ESP32C3.fzpz) — GOKUX; CC-BY-SA-4.0.
- [Seeed Studio XIAO ESP32S3](https://github.com/Seeed-Studio/fritzing_parts/blob/aec4c5d84a93a3ecac34c1e2fb5de92975d1ddcc/XIAO%20Boards/Seeed%20Studio%20XIAO%20ESP32S3.fzpz) — GOKUX; CC-BY-SA-4.0.
- [Seeed Studio XIAO ESP32C6](https://github.com/Seeed-Studio/fritzing_parts/blob/aec4c5d84a93a3ecac34c1e2fb5de92975d1ddcc/XIAO%20Boards/Seeed%20Studio%20XIAO%20ESP32C6.fzpz) — GOKUX; CC-BY-SA-4.0.
- [Seeed Studio XIAO ESP32C5](https://github.com/Seeed-Studio/fritzing_parts/blob/aec4c5d84a93a3ecac34c1e2fb5de92975d1ddcc/XIAO%20Boards/Seeed%20Studio%20XIAO%20ESP32C5.fzpz) — GOKUX; CC-BY-SA-4.0.

C3 DevKitC-02 uses a detailed existing Fritzing illustration by Werner Rothschopf, modified by MJ. Pinway rescales it to the existing component dimensions and maps existing contact IDs to the illustrated pads. Catalog previews and newly placed ESP boards use a USB-up orientation; existing placements retain their saved rotations.

Pinway presentation: non-Seeed ESP illustrations use shared matte black PCB shades, neutral metal/plastic and muted brass tones at render time (src/designer/esp-palette.mjs). Original SVG geometry, labels, component details, lighting geometry and pin anchors are preserved. Originally blue, red or other colored PCB finishes retain their colors. Seeed illustrations are not recolored.
